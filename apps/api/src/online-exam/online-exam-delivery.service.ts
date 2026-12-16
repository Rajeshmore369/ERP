import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { TenantDbService } from '../database/tenant-db.service.js';
import { OnlineExamService } from './online-exam.service.js';
import {
  OE_ATTEMPT_STATUSES,
  OE_PROCTOR_KINDS,
  OeCreateRemedialAssignmentDto,
  OePrintDto,
  OeStudentSaveAnswerDto,
  OeStudentStartExamDto,
  OeStudentSubmitAttemptDto,
  OeUpsertExamAttemptDto,
  OeUpsertLearnerLevelRuleDto,
  OeUpsertProctorEventDto,
  OeUpsertQuestionScoreDto,
} from './dto/online-exam.dto.js';

export const OBJECTIVE_QTYPES = new Set(['mcq_single', 'mcq_multi', 'true_false', 'one_word', 'numeric']);

export const DEFAULT_LEARNER_LEVELS = [
  { name: 'slow', label: 'Slow Learner', min_pct: 0, max_pct: 40 },
  { name: 'average', label: 'Average Learner', min_pct: 40.01, max_pct: 74.99 },
  { name: 'advanced', label: 'Advanced Learner', min_pct: 75, max_pct: 100 },
];

@Injectable()
export class OnlineExamDeliveryService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly core: OnlineExamService
  ) {}

  // =========================================================================
  // 1. PURE OBJECTIVE AUTO-SCORING ENGINE (Business Rule 1)
  // =========================================================================

  isObjectiveQuestion(qtype: string): boolean {
    return OBJECTIVE_QTYPES.has(String(qtype || '').toLowerCase());
  }

  private extractAnswerValue(response: any): any {
    if (response === null || response === undefined) return null;
    if (typeof response === 'object' && !Array.isArray(response)) {
      if ('answer' in response) return response.answer;
      if ('selected' in response) return response.selected;
      if ('choice' in response) return response.choice;
      if ('text' in response) return response.text;
      if ('numeric' in response) return response.numeric;
      if ('value' in response) return response.value;
    }
    return response;
  }

  private normalizeBooleanToken(val: any): boolean | null {
    if (val === null || val === undefined || String(val).trim() === '') return null;
    if (typeof val === 'boolean') return val;
    const s = String(val).trim().toLowerCase();
    if (['true', '1', 't', 'yes'].includes(s)) return true;
    if (['false', '0', 'f', 'no'].includes(s)) return false;
    return null;
  }

  /**
   * Auto-scores an objective question response using exact decimal formatting.
   * Returns { isObjective, isAnswered, isCorrect, marks }.
   */
  scoreObjectiveQuestion(
    qtype: string,
    answerKey: any,
    response: any,
    questionMaxMarks: string | number
  ): { isObjective: boolean; isAnswered: boolean; isCorrect: boolean; marks: string } {
    const fullMarks = this.core.formatDecimal2(questionMaxMarks, '1.00');
    const normType = String(qtype || '').toLowerCase();

    if (!this.isObjectiveQuestion(normType)) {
      const rawAns = this.extractAnswerValue(response);
      const answered = rawAns !== null && rawAns !== undefined && String(rawAns).trim() !== '';
      return { isObjective: false, isAnswered: answered, isCorrect: false, marks: '0.00' };
    }

    const ansVal = this.extractAnswerValue(response);
    if (
      ansVal === null ||
      ansVal === undefined ||
      (typeof ansVal === 'string' && ansVal.trim() === '') ||
      (Array.isArray(ansVal) && ansVal.length === 0)
    ) {
      return { isObjective: true, isAnswered: false, isCorrect: false, marks: '0.00' };
    }

    const keyObj =
      answerKey && typeof answerKey === 'object' && !Array.isArray(answerKey)
        ? answerKey
        : { correct: answerKey };

    let isCorrect = false;

    if (normType === 'mcq_single') {
      const expected = String(keyObj.correct ?? '').trim().toUpperCase();
      const actual = String(ansVal).trim().toUpperCase();
      isCorrect = expected.length > 0 && actual === expected;
    } else if (normType === 'mcq_multi') {
      const rawExpected = Array.isArray(keyObj.correct)
        ? keyObj.correct
        : String(keyObj.correct ?? '')
            .split(/[|;,]/)
            .filter(Boolean);
      const rawActual = Array.isArray(ansVal)
        ? ansVal
        : String(ansVal ?? '')
            .split(/[|;,]/)
            .filter(Boolean);

      const expectedSet = Array.from(new Set(rawExpected.map((x: any) => String(x).trim().toUpperCase()).filter(Boolean))).sort();
      const actualSet = Array.from(new Set(rawActual.map((x: any) => String(x).trim().toUpperCase()).filter(Boolean))).sort();

      isCorrect =
        expectedSet.length > 0 &&
        expectedSet.length === actualSet.length &&
        expectedSet.every((v, idx) => v === actualSet[idx]);
    } else if (normType === 'true_false') {
      const expBool = this.normalizeBooleanToken(keyObj.correct);
      const actBool = this.normalizeBooleanToken(ansVal);
      isCorrect = expBool !== null && actBool !== null && expBool === actBool;
    } else if (normType === 'one_word') {
      const actualWord = String(ansVal).trim().toLowerCase().replace(/\s+/g, ' ');
      const candidates: string[] = [];
      if (keyObj.text !== undefined && keyObj.text !== null) candidates.push(String(keyObj.text));
      if (keyObj.correct !== undefined && keyObj.correct !== null) candidates.push(String(keyObj.correct));
      if (Array.isArray(keyObj.accepted)) {
        for (const a of keyObj.accepted) {
          if (a !== null && a !== undefined) candidates.push(String(a));
        }
      }
      const normCandidates = candidates
        .map((c) => c.trim().toLowerCase().replace(/\s+/g, ' '))
        .filter((c) => c.length > 0);
      isCorrect = actualWord.length > 0 && normCandidates.includes(actualWord);
    } else if (normType === 'numeric') {
      const targetRaw = keyObj.numeric !== undefined ? keyObj.numeric : keyObj.correct;
      const tolRaw = keyObj.tolerance !== undefined ? keyObj.tolerance : 0;
      const numTarget = Number(targetRaw);
      const numActual = Number(String(ansVal).trim());
      const numTol = Math.abs(Number(tolRaw) || 0);
      if (Number.isFinite(numTarget) && Number.isFinite(numActual)) {
        if (numTol === 0 && /^-?\d+(\.\d+)?$/.test(String(targetRaw).trim()) && /^-?\d+(\.\d+)?$/.test(String(ansVal).trim())) {
          isCorrect =
            this.core.toScaledHundredths(String(targetRaw).trim()) ===
            this.core.toScaledHundredths(String(ansVal).trim());
        } else {
          isCorrect = Math.abs(numActual - numTarget) <= numTol + 1e-9;
        }
      }
    }

    return {
      isObjective: true,
      isAnswered: true,
      isCorrect,
      marks: isCorrect ? fullMarks : '0.00',
    };
  }

  classifyLearnerLevel(pctStr: string, levelsInput?: any[]): { name: string; label: string } {
    const pct = Number(pctStr);
    const levels = Array.isArray(levelsInput) && levelsInput.length > 0 ? levelsInput : DEFAULT_LEARNER_LEVELS;

    for (const lv of levels) {
      const min = lv.min_pct !== undefined && lv.min_pct !== null ? Number(lv.min_pct) : 0;
      const max = lv.max_pct !== undefined && lv.max_pct !== null ? Number(lv.max_pct) : 100;
      if (pct >= min && pct <= max) {
        const rawName = String(lv.name || 'average').toLowerCase();
        return {
          name: rawName,
          label: lv.label || `${rawName.charAt(0).toUpperCase()}${rawName.slice(1)} Learner`,
        };
      }
    }

    if (pct <= 40) return { name: 'slow', label: 'Slow Learner' };
    if (pct >= 75) return { name: 'advanced', label: 'Advanced Learner' };
    return { name: 'average', label: 'Average Learner' };
  }

  // =========================================================================
  // 2. EXAM ATTEMPTS CRUD & EXPORT (table: exam_attempt)
  // =========================================================================

  async listExamAttempts(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.core.parsePagination(q);
      const examId = q.exam_id && q.exam_id !== 'all' ? Number(q.exam_id) : null;
      const paperId = q.paper_id && q.paper_id !== 'all' ? Number(q.paper_id) : null;
      const studentId = q.student_id && q.student_id !== 'all' ? Number(q.student_id) : null;
      const status =
        q.status && q.status !== 'all' && (OE_ATTEMPT_STATUSES as readonly string[]).includes(String(q.status))
          ? String(q.status)
          : null;
      const search = q.search && String(q.search).trim() ? `%${String(q.search).trim()}%` : null;

      const whereSql = `
        WHERE ($1::bigint IS NULL OR ep.exam_id = $1)
          AND ($2::bigint IS NULL OR att.paper_id = $2)
          AND ($3::bigint IS NULL OR att.student_id = $3)
          AND ($4::text IS NULL OR att.status = $4)
          AND (
            $5::text IS NULL
            OR e.name ILIKE $5
            OR COALESCE(st.erp_id, '') ILIKE $5
            OR COALESCE(st.prn, '') ILIKE $5
            OR COALESCE(st.roll_no, '') ILIKE $5
            OR COALESCE(st.admission_no, '') ILIKE $5
            OR TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) ILIKE $5
          )
      `;
      const params = [examId, paperId, studentId, status, search];

      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM exam_attempt att
         JOIN exam_paper ep ON ep.id = att.paper_id
         JOIN exam e ON e.id = ep.exam_id
         JOIN student st ON st.id = att.student_id
         JOIN person p ON p.id = st.person_id
         ${whereSql}`,
        params
      );

      const rowsRes = await query(
        `SELECT att.id::text, att.paper_id::text, ep.exam_id::text, e.name AS exam_name,
                c.code AS course_code, c.title AS course_title,
                att.set_id::text, ps.label AS set_label,
                att.student_id::text, st.admission_no, st.roll_no,
                COALESCE(st.erp_id, 'ERP-' || st.id::text) AS erp_id,
                COALESCE(st.prn, st.enrollment_no, 'PRN-' || st.admission_no) AS prn,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS student_name,
                att.status, att.started_at, att.submitted_at, att.client_info,
                att.total_marks::text, ep.max_marks::text, ep.pass_marks::text,
                (SELECT COUNT(*)::int FROM proctor_event pe WHERE pe.attempt_id = att.id) AS proctor_events_count
         FROM exam_attempt att
         JOIN exam_paper ep ON ep.id = att.paper_id
         JOIN exam e ON e.id = ep.exam_id
         JOIN course_offering co ON co.id = ep.offering_id
         JOIN course c ON c.id = co.course_id
         LEFT JOIN paper_set ps ON ps.id = att.set_id
         JOIN student st ON st.id = att.student_id
         JOIN person p ON p.id = st.person_id
         ${whereSql}
         ORDER BY att.id DESC
         LIMIT $6 OFFSET $7`,
        [...params, limit, offset]
      );

      const total = countRes.rows[0]?.total || 0;
      return {
        data: rowsRes.rows.map((r: any) => ({
          ...r,
          percentage:
            r.total_marks !== null && r.max_marks
              ? this.core.computePercentage2(r.total_marks, r.max_marks)
              : null,
          started_at_ist: this.core.formatIstDateTime(r.started_at),
          submitted_at_ist: this.core.formatIstDateTime(r.submitted_at),
        })),
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      };
    });
  }

  async exportExamAttemptsCsv(q: Record<string, any> = {}, user?: any) {
    const listed = await this.listExamAttempts({ ...q, page: 1, limit: 250 });
    const lines = [
      'attempt_id,exam_name,course_code,student_name,erp_id,prn,roll_no,set_label,status,total_marks,max_marks,percentage,proctor_events_count,submitted_at_ist',
    ];
    for (const r of listed.data) {
      lines.push(
        [
          r.id,
          r.exam_name,
          r.course_code,
          r.student_name,
          r.erp_id,
          r.prn,
          r.roll_no,
          r.set_label,
          r.status,
          r.total_marks,
          r.max_marks,
          r.percentage,
          r.proctor_events_count,
          r.submitted_at_ist,
        ]
          .map((v) => this.core.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    return this.tenantDb.execute(async ({ query }) => {
      const exp = await this.core.recordExportJobInTx(
        query,
        'online_exam_attempts',
        'csv',
        q,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { ...exp, total: listed.data.length, csv };
    });
  }

  async getExamAttempt(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT att.id::text, att.paper_id::text, ep.exam_id::text, e.name AS exam_name,
                att.set_id::text, ps.label AS set_label,
                att.student_id::text, st.admission_no, st.roll_no,
                COALESCE(st.erp_id, 'ERP-' || st.id::text) AS erp_id,
                COALESCE(st.prn, st.enrollment_no, 'PRN-' || st.admission_no) AS prn,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS student_name,
                att.status, att.started_at, att.submitted_at, att.client_info,
                att.total_marks::text, ep.max_marks::text, ep.pass_marks::text
         FROM exam_attempt att
         JOIN exam_paper ep ON ep.id = att.paper_id
         JOIN exam e ON e.id = ep.exam_id
         LEFT JOIN paper_set ps ON ps.id = att.set_id
         JOIN student st ON st.id = att.student_id
         JOIN person p ON p.id = st.person_id
         WHERE att.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Exam Attempt Not Found', code: 'EXAM_ATTEMPT_NOT_FOUND', message: `Attempt '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      const scoresRes = await query(
        `SELECT qs.attempt_id::text, qs.question_id::text, qs.response, qs.marks::text, qs.graded_by::text,
                qu.qtype, qu.body, qu.options, qu.answer_key, qu.explanation,
                COALESCE(pq.marks, qu.default_marks)::text AS max_question_marks,
                pq.seq
         FROM question_score qs
         JOIN question qu ON qu.id = qs.question_id
         LEFT JOIN paper_question pq ON pq.set_id = $2 AND pq.question_id = qs.question_id
         WHERE qs.attempt_id = $1
         ORDER BY COALESCE(pq.seq, 999) ASC, qs.question_id ASC`,
        [Number(id), res.rows[0].set_id ? Number(res.rows[0].set_id) : null]
      );

      const eventsRes = await query(
        `SELECT pe.id::text, pe.attempt_id::text, pe.kind, pe.snapshot_file_id::text, sf.file_name AS snapshot_file_name, pe.at
         FROM proctor_event pe
         LEFT JOIN stored_file sf ON sf.id = pe.snapshot_file_id
         WHERE pe.attempt_id = $1
         ORDER BY pe.at DESC, pe.id DESC`,
        [Number(id)]
      );

      return {
        ...res.rows[0],
        started_at_ist: this.core.formatIstDateTime(res.rows[0].started_at),
        submitted_at_ist: this.core.formatIstDateTime(res.rows[0].submitted_at),
        question_scores: scoresRes.rows,
        proctor_events: eventsRes.rows.map((e: any) => ({ ...e, at_ist: this.core.formatIstDateTime(e.at) })),
      };
    });
  }

  async upsertExamAttempt(dto: OeUpsertExamAttemptDto, id?: string) {
    const savedId = await this.tenantDb.execute(async ({ query }) => {
      const paperId = Number(dto.paper_id);
      const studentId = Number(dto.student_id);
      let setId = dto.set_id ? Number(dto.set_id) : null;
      if (!setId) {
        const sRes = await query(`SELECT id FROM paper_set WHERE paper_id = $1 ORDER BY id ASC LIMIT 1`, [paperId]);
        if (sRes.rows[0]) setId = Number(sRes.rows[0].id);
      }
      const totalMarks =
        dto.total_marks !== undefined && dto.total_marks !== null && String(dto.total_marks) !== ''
          ? this.core.formatDecimal2(dto.total_marks, '0.00')
          : null;

      if (id) {
        const cur = await query(`SELECT id FROM exam_attempt WHERE id = $1`, [Number(id)]);
        if (cur.rows.length === 0) {
          throw new HttpException(
            { title: 'Exam Attempt Not Found', code: 'EXAM_ATTEMPT_NOT_FOUND', message: `Attempt '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        await query(
          `UPDATE exam_attempt
           SET paper_id = $1,
               set_id = COALESCE($2, set_id),
               student_id = $3,
               status = COALESCE($4, status),
               started_at = COALESCE($5::timestamptz, started_at),
               submitted_at = COALESCE($6::timestamptz, submitted_at),
               client_info = COALESCE($7::jsonb, client_info),
               total_marks = COALESCE($8::numeric, total_marks)
           WHERE id = $9`,
          [
            paperId,
            setId,
            studentId,
            dto.status || null,
            dto.started_at || null,
            dto.submitted_at || null,
            dto.client_info ? JSON.stringify(dto.client_info) : null,
            totalMarks,
            Number(id),
          ]
        );
        return id;
      }

      const ins = await query(
        `INSERT INTO exam_attempt (paper_id, set_id, student_id, status, started_at, submitted_at, client_info, total_marks)
         VALUES ($1, $2, $3, $4, $5::timestamptz, $6::timestamptz, $7::jsonb, $8::numeric)
         ON CONFLICT (paper_id, student_id)
         DO UPDATE SET
           set_id = COALESCE(EXCLUDED.set_id, exam_attempt.set_id),
           status = EXCLUDED.status,
           total_marks = COALESCE(EXCLUDED.total_marks, exam_attempt.total_marks)
         RETURNING id::text`,
        [
          paperId,
          setId,
          studentId,
          dto.status || 'assigned',
          dto.started_at || null,
          dto.submitted_at || null,
          dto.client_info ? JSON.stringify(dto.client_info) : null,
          totalMarks,
        ]
      );
      return ins.rows[0].id as string;
    });
    return this.getExamAttempt(savedId);
  }

  async deleteExamAttempt(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`DELETE FROM exam_attempt WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Exam Attempt Not Found', code: 'EXAM_ATTEMPT_NOT_FOUND', message: `Attempt '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: String(id) };
    });
  }

  // =========================================================================
  // 3. QUESTION SCORES CRUD & EXPORT (table: question_score)
  // =========================================================================

  async listQuestionScores(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.core.parsePagination(q);
      const examId = q.exam_id && q.exam_id !== 'all' ? Number(q.exam_id) : null;
      const attemptId = q.attempt_id && q.attempt_id !== 'all' ? Number(q.attempt_id) : null;
      const questionId = q.question_id && q.question_id !== 'all' ? Number(q.question_id) : null;

      const whereSql = `
        WHERE ($1::bigint IS NULL OR ep.exam_id = $1)
          AND ($2::bigint IS NULL OR qs.attempt_id = $2)
          AND ($3::bigint IS NULL OR qs.question_id = $3)
      `;
      const params = [examId, attemptId, questionId];

      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM question_score qs
         JOIN exam_attempt att ON att.id = qs.attempt_id
         JOIN exam_paper ep ON ep.id = att.paper_id
         ${whereSql}`,
        params
      );

      const rowsRes = await query(
        `SELECT qs.attempt_id::text, qs.question_id::text, qs.response, qs.marks::text, qs.graded_by::text,
                qu.qtype, qu.body,
                att.student_id::text,
                COALESCE(st.erp_id, 'ERP-' || st.id::text) AS erp_id,
                COALESCE(st.prn, st.enrollment_no, 'PRN-' || st.admission_no) AS prn,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS student_name
         FROM question_score qs
         JOIN question qu ON qu.id = qs.question_id
         JOIN exam_attempt att ON att.id = qs.attempt_id
         JOIN exam_paper ep ON ep.id = att.paper_id
         JOIN student st ON st.id = att.student_id
         JOIN person p ON p.id = st.person_id
         ${whereSql}
         ORDER BY qs.attempt_id DESC, qs.question_id ASC
         LIMIT $4 OFFSET $5`,
        [...params, limit, offset]
      );

      const total = countRes.rows[0]?.total || 0;
      return {
        data: rowsRes.rows,
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      };
    });
  }

  async exportQuestionScoresCsv(q: Record<string, any> = {}, user?: any) {
    const listed = await this.listQuestionScores({ ...q, page: 1, limit: 250 });
    const lines = ['attempt_id,student_name,erp_id,prn,question_id,qtype,marks,response'];
    for (const r of listed.data) {
      lines.push(
        [r.attempt_id, r.student_name, r.erp_id, r.prn, r.question_id, r.qtype, r.marks, r.response]
          .map((v) => this.core.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    return this.tenantDb.execute(async ({ query }) => {
      const exp = await this.core.recordExportJobInTx(
        query,
        'online_exam_question_scores',
        'csv',
        q,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { ...exp, total: listed.data.length, csv };
    });
  }

  async getQuestionScore(attemptId: string, questionId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT qs.attempt_id::text, qs.question_id::text, qs.response, qs.marks::text, qs.graded_by::text,
                qu.qtype, qu.body
         FROM question_score qs
         JOIN question qu ON qu.id = qs.question_id
         WHERE qs.attempt_id = $1 AND qs.question_id = $2`,
        [Number(attemptId), Number(questionId)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Question Score Not Found',
            code: 'QUESTION_SCORE_NOT_FOUND',
            message: `Score for attempt '${attemptId}', question '${questionId}' not found.`,
          },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async upsertQuestionScore(dto: OeUpsertQuestionScoreDto, user?: any, paramAttemptId?: string, paramQuestionId?: string) {
    const keys = await this.tenantDb.execute(async ({ query }) => {
      const attemptId = Number(paramAttemptId || dto.attempt_id);
      const questionId = Number(paramQuestionId || dto.question_id);
      if (!attemptId || !questionId) {
        throw new HttpException(
          { title: 'Attempt and Question Required', code: 'SCORE_KEYS_REQUIRED', message: 'attempt_id and question_id are required.' },
          HttpStatus.BAD_REQUEST
        );
      }
      const attCheck = await query(`SELECT id, status FROM exam_attempt WHERE id = $1`, [attemptId]);
      if (attCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Exam Attempt Not Found', code: 'EXAM_ATTEMPT_NOT_FOUND', message: `Attempt '${attemptId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      let gradedBy = dto.graded_by ? Number(dto.graded_by) : null;
      if (!gradedBy && dto.marks !== undefined && dto.marks !== null && user?.personId) {
        const empRes = await query(`SELECT id FROM employee WHERE person_id = $1 LIMIT 1`, [Number(user.personId)]);
        if (empRes.rows[0]?.id) gradedBy = Number(empRes.rows[0].id);
      }

      const marks =
        dto.marks !== undefined && dto.marks !== null && String(dto.marks) !== ''
          ? this.core.formatDecimal2(dto.marks, '0.00')
          : null;

      await query(
        `INSERT INTO question_score (attempt_id, question_id, response, marks, graded_by)
         VALUES ($1, $2, $3::jsonb, $4::numeric, $5)
         ON CONFLICT (attempt_id, question_id)
         DO UPDATE SET
           response = COALESCE(EXCLUDED.response, question_score.response),
           marks = COALESCE(EXCLUDED.marks, question_score.marks),
           graded_by = COALESCE(EXCLUDED.graded_by, question_score.graded_by)`,
        [
          attemptId,
          questionId,
          dto.response !== undefined ? JSON.stringify(dto.response) : null,
          marks,
          gradedBy,
        ]
      );

      // Recompute total_marks on attempt if attempt has been submitted/graded or marks provided
      if (marks !== null || ['submitted', 'graded'].includes(attCheck.rows[0].status)) {
        const sumRes = await query(
          `SELECT COALESCE(SUM(marks), 0)::numeric(6,2)::text AS sum_marks,
                  COUNT(*) FILTER (WHERE marks IS NULL)::int AS ungraded_cnt
           FROM question_score
           WHERE attempt_id = $1`,
          [attemptId]
        );
        const newStatus =
          attCheck.rows[0].status === 'submitted' && Number(sumRes.rows[0]?.ungraded_cnt || 0) === 0
            ? 'graded'
            : attCheck.rows[0].status;
        await query(`UPDATE exam_attempt SET total_marks = $1::numeric, status = $2 WHERE id = $3`, [
          sumRes.rows[0].sum_marks,
          newStatus,
          attemptId,
        ]);
      }

      return { attemptId: String(attemptId), questionId: String(questionId) };
    });
    return this.getQuestionScore(keys.attemptId, keys.questionId);
  }

  async deleteQuestionScore(attemptId: string, questionId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `DELETE FROM question_score WHERE attempt_id = $1 AND question_id = $2 RETURNING attempt_id::text, question_id::text`,
        [Number(attemptId), Number(questionId)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Question Score Not Found', code: 'QUESTION_SCORE_NOT_FOUND', message: 'Question score not found.' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, attempt_id: String(attemptId), question_id: String(questionId) };
    });
  }

  // =========================================================================
  // 4. PROCTOR EVENTS CRUD & EXPORT (Business Rule 2: Logged, NEVER Auto-Fails!)
  // =========================================================================

  async listProctorEvents(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.core.parsePagination(q);
      const examId = q.exam_id && q.exam_id !== 'all' ? Number(q.exam_id) : null;
      const attemptId = q.attempt_id && q.attempt_id !== 'all' ? Number(q.attempt_id) : null;
      const kind =
        q.kind && q.kind !== 'all' && (OE_PROCTOR_KINDS as readonly string[]).includes(String(q.kind))
          ? String(q.kind)
          : null;
      const search = q.search && String(q.search).trim() ? `%${String(q.search).trim()}%` : null;

      const whereSql = `
        WHERE ($1::bigint IS NULL OR ep.exam_id = $1)
          AND ($2::bigint IS NULL OR pe.attempt_id = $2)
          AND ($3::text IS NULL OR pe.kind = $3)
          AND (
            $4::text IS NULL
            OR e.name ILIKE $4
            OR COALESCE(st.erp_id, '') ILIKE $4
            OR COALESCE(st.prn, '') ILIKE $4
            OR TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) ILIKE $4
          )
      `;
      const params = [examId, attemptId, kind, search];

      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM proctor_event pe
         JOIN exam_attempt att ON att.id = pe.attempt_id
         JOIN exam_paper ep ON ep.id = att.paper_id
         JOIN exam e ON e.id = ep.exam_id
         JOIN student st ON st.id = att.student_id
         JOIN person p ON p.id = st.person_id
         ${whereSql}`,
        params
      );

      const rowsRes = await query(
        `SELECT pe.id::text, pe.attempt_id::text, pe.kind, pe.snapshot_file_id::text,
                sf.file_name AS snapshot_file_name, pe.at,
                att.status AS attempt_status, att.total_marks::text,
                ep.exam_id::text, e.name AS exam_name,
                st.id::text AS student_id, st.roll_no,
                COALESCE(st.erp_id, 'ERP-' || st.id::text) AS erp_id,
                COALESCE(st.prn, st.enrollment_no, 'PRN-' || st.admission_no) AS prn,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS student_name
         FROM proctor_event pe
         JOIN exam_attempt att ON att.id = pe.attempt_id
         JOIN exam_paper ep ON ep.id = att.paper_id
         JOIN exam e ON e.id = ep.exam_id
         JOIN student st ON st.id = att.student_id
         JOIN person p ON p.id = st.person_id
         LEFT JOIN stored_file sf ON sf.id = pe.snapshot_file_id
         ${whereSql}
         ORDER BY pe.at DESC, pe.id DESC
         LIMIT $5 OFFSET $6`,
        [...params, limit, offset]
      );

      const total = countRes.rows[0]?.total || 0;
      return {
        data: rowsRes.rows.map((r: any) => ({
          ...r,
          at_ist: this.core.formatIstDateTime(r.at),
          auto_failed: false,
        })),
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      };
    });
  }

  async exportProctorEventsCsv(q: Record<string, any> = {}, user?: any) {
    const listed = await this.listProctorEvents({ ...q, page: 1, limit: 250 });
    const lines = ['event_id,exam_name,attempt_id,student_name,erp_id,prn,kind,attempt_status,at_ist'];
    for (const r of listed.data) {
      lines.push(
        [r.id, r.exam_name, r.attempt_id, r.student_name, r.erp_id, r.prn, r.kind, r.attempt_status, r.at_ist]
          .map((v) => this.core.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    return this.tenantDb.execute(async ({ query }) => {
      const exp = await this.core.recordExportJobInTx(
        query,
        'online_exam_proctor_events',
        'csv',
        q,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { ...exp, total: listed.data.length, csv };
    });
  }

  async getProctorEvent(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT pe.id::text, pe.attempt_id::text, pe.kind, pe.snapshot_file_id::text,
                sf.file_name AS snapshot_file_name, pe.at,
                att.status AS attempt_status, att.total_marks::text
         FROM proctor_event pe
         JOIN exam_attempt att ON att.id = pe.attempt_id
         LEFT JOIN stored_file sf ON sf.id = pe.snapshot_file_id
         WHERE pe.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Proctor Event Not Found', code: 'PROCTOR_EVENT_NOT_FOUND', message: `Proctor event '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return {
        ...res.rows[0],
        at_ist: this.core.formatIstDateTime(res.rows[0].at),
        auto_failed: false,
      };
    });
  }

  /**
   * Logs a proctoring event against an attempt.
   * Business Rule: Proctoring events are logged; they NEVER auto-fail a student,
   * NEVER terminate the attempt, and NEVER reduce marks.
   */
  async logProctorEvent(dto: OeUpsertProctorEventDto, user?: any, id?: string, overrideAttemptId?: string) {
    const saved = await this.tenantDb.execute(async ({ query }) => {
      const attemptId = Number(overrideAttemptId || dto.attempt_id);
      if (!attemptId && !id) {
        throw new HttpException(
          { title: 'Attempt Required', code: 'ATTEMPT_ID_REQUIRED', message: 'attempt_id is required.' },
          HttpStatus.BAD_REQUEST
        );
      }

      if (attemptId) {
        const attCheck = await query(`SELECT id, status, total_marks::text FROM exam_attempt WHERE id = $1`, [attemptId]);
        if (attCheck.rows.length === 0) {
          throw new HttpException(
            { title: 'Exam Attempt Not Found', code: 'EXAM_ATTEMPT_NOT_FOUND', message: `Attempt '${attemptId}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
      }

      let snapshotFileId =
        dto.snapshot_file_id !== undefined && dto.snapshot_file_id !== null && String(dto.snapshot_file_id) !== ''
          ? Number(dto.snapshot_file_id)
          : null;

      if (!snapshotFileId && dto.snapshot_file_name) {
        const uid = user?.userId ? Number(user.userId) : null;
        const sfIns = await query(
          `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
           VALUES ($1, $2, 'image/jpeg', 28400, $3) RETURNING id`,
          [`proctoring/snapshots/${Date.now()}_${dto.snapshot_file_name}`, dto.snapshot_file_name, uid]
        );
        snapshotFileId = Number(sfIns.rows[0].id);
      }

      if (id) {
        const cur = await query(`SELECT id, attempt_id FROM proctor_event WHERE id = $1`, [Number(id)]);
        if (cur.rows.length === 0) {
          throw new HttpException(
            { title: 'Proctor Event Not Found', code: 'PROCTOR_EVENT_NOT_FOUND', message: `Event '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        await query(
          `UPDATE proctor_event
           SET kind = $1,
               snapshot_file_id = COALESCE($2, snapshot_file_id)
           WHERE id = $3`,
          [dto.kind, snapshotFileId, Number(id)]
        );
        return { eventId: id, attAfter: null };
      }

      const ins = await query(
        `INSERT INTO proctor_event (attempt_id, kind, snapshot_file_id, at)
         VALUES ($1, $2, $3, COALESCE($4::timestamptz, now()))
         RETURNING id::text`,
        [attemptId, dto.kind, snapshotFileId, dto.at || null]
      );

      // Explicitly verify attempt status and marks remain untouched (never auto-failed)
      const attAfter = await query(
        `SELECT status, total_marks::text,
                (SELECT COUNT(*)::int FROM proctor_event WHERE attempt_id = $1) AS total_events
         FROM exam_attempt WHERE id = $1`,
        [attemptId]
      );

      return { eventId: ins.rows[0].id as string, attAfter: attAfter.rows[0] || null };
    });

    const ev = await this.getProctorEvent(saved.eventId);
    if (!saved.attAfter) return ev;
    return {
      ...ev,
      attempt_status: saved.attAfter.status,
      attempt_total_marks: saved.attAfter.total_marks,
      attempt_proctor_event_count: saved.attAfter.total_events || 1,
      auto_failed: false,
    };
  }

  async deleteProctorEvent(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`DELETE FROM proctor_event WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Proctor Event Not Found', code: 'PROCTOR_EVENT_NOT_FOUND', message: `Proctor event '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: String(id) };
    });
  }

  // =========================================================================
  // 5. LEARNER LEVEL RULES CRUD & EXPORT (table: learner_level_rule)
  // =========================================================================

  async listLearnerLevelRules(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.core.parsePagination(q);
      const offeringId = q.offering_id && q.offering_id !== 'all' ? Number(q.offering_id) : null;

      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM learner_level_rule llr
         WHERE llr.module_code = 'online_exam'
           AND ($1::bigint IS NULL OR llr.offering_id = $1)`,
        [offeringId]
      );

      const rowsRes = await query(
        `SELECT llr.id::text, llr.module_code, llr.offering_id::text,
                c.code AS course_code, c.title AS course_title, t.name AS term_name,
                llr.levels, llr.remedial_assignment
         FROM learner_level_rule llr
         LEFT JOIN course_offering co ON co.id = llr.offering_id
         LEFT JOIN course c ON c.id = co.course_id
         LEFT JOIN term t ON t.id = co.term_id
         WHERE llr.module_code = 'online_exam'
           AND ($1::bigint IS NULL OR llr.offering_id = $1)
         ORDER BY llr.id DESC
         LIMIT $2 OFFSET $3`,
        [offeringId, limit, offset]
      );

      const total = countRes.rows[0]?.total || 0;
      return {
        data: rowsRes.rows,
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      };
    });
  }

  async exportLearnerLevelRulesCsv(q: Record<string, any> = {}, user?: any) {
    const listed = await this.listLearnerLevelRules({ ...q, page: 1, limit: 250 });
    const lines = ['rule_id,module_code,course_code,term_name,remedial_assignment,levels'];
    for (const r of listed.data) {
      lines.push(
        [r.id, r.module_code, r.course_code || 'Institution Default', r.term_name || 'All', r.remedial_assignment, r.levels]
          .map((v) => this.core.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    return this.tenantDb.execute(async ({ query }) => {
      const exp = await this.core.recordExportJobInTx(
        query,
        'online_exam_learner_level_rules',
        'csv',
        q,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { ...exp, total: listed.data.length, csv };
    });
  }

  async getLearnerLevelRule(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT llr.id::text, llr.module_code, llr.offering_id::text,
                c.code AS course_code, c.title AS course_title,
                llr.levels, llr.remedial_assignment
         FROM learner_level_rule llr
         LEFT JOIN course_offering co ON co.id = llr.offering_id
         LEFT JOIN course c ON c.id = co.course_id
         WHERE llr.id = $1 AND llr.module_code = 'online_exam'`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Learner Level Rule Not Found', code: 'LEARNER_RULE_NOT_FOUND', message: `Rule '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async upsertLearnerLevelRule(dto: OeUpsertLearnerLevelRuleDto, id?: string) {
    const savedId = await this.tenantDb.execute(async ({ query }) => {
      const offeringId =
        dto.offering_id !== undefined && dto.offering_id !== null && String(dto.offering_id) !== ''
          ? Number(dto.offering_id)
          : null;
      if (offeringId !== null) {
        const offCheck = await query(`SELECT id FROM course_offering WHERE id = $1`, [offeringId]);
        if (offCheck.rows.length === 0) {
          throw new HttpException(
            { title: 'Offering Not Found', code: 'OFFERING_NOT_FOUND', message: `Offering '${offeringId}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
      }

      const levels = Array.isArray(dto.levels) && dto.levels.length > 0 ? dto.levels : DEFAULT_LEARNER_LEVELS;

      if (id) {
        const cur = await query(`SELECT id FROM learner_level_rule WHERE id = $1 AND module_code = 'online_exam'`, [
          Number(id),
        ]);
        if (cur.rows.length === 0) {
          throw new HttpException(
            { title: 'Learner Level Rule Not Found', code: 'LEARNER_RULE_NOT_FOUND', message: `Rule '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        await query(
          `UPDATE learner_level_rule
           SET offering_id = $1,
               levels = $2::jsonb,
               remedial_assignment = COALESCE($3, remedial_assignment)
           WHERE id = $4`,
          [offeringId, JSON.stringify(levels), dto.remedial_assignment ?? null, Number(id)]
        );
        return id;
      }

      const ins = await query(
        `INSERT INTO learner_level_rule (module_code, offering_id, levels, remedial_assignment)
         VALUES ('online_exam', $1, $2::jsonb, $3)
         RETURNING id::text`,
        [offeringId, JSON.stringify(levels), dto.remedial_assignment ?? true]
      );
      return ins.rows[0].id as string;
    });
    return this.getLearnerLevelRule(savedId);
  }

  async deleteLearnerLevelRule(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `DELETE FROM learner_level_rule WHERE id = $1 AND module_code = 'online_exam' RETURNING id::text`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Learner Level Rule Not Found', code: 'LEARNER_RULE_NOT_FOUND', message: `Rule '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: String(id) };
    });
  }

  // =========================================================================
  // 6. RESULT ANALYSIS DASHBOARD & REMEDIAL LEARNING WORKFLOW
  // =========================================================================

  async getResultAnalysis(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const bloomMap = await this.core.getBloomLabelMapInTx(query);
      let examId = q.exam_id && q.exam_id !== 'all' ? Number(q.exam_id) : null;

      if (!examId) {
        const latestRes = await query(
          `SELECT e.id
           FROM exam e
           LEFT JOIN exam_paper ep ON ep.exam_id = e.id
           LEFT JOIN exam_attempt att ON att.paper_id = ep.id
           WHERE e.mode = 'online'
           GROUP BY e.id
           ORDER BY COUNT(att.id) DESC, e.id DESC
           LIMIT 1`
        );
        if (latestRes.rows[0]?.id) {
          examId = Number(latestRes.rows[0].id);
        }
      }

      if (!examId) {
        return {
          exam: null,
          rule: { levels: DEFAULT_LEARNER_LEVELS, remedial_assignment: true },
          kpis: {
            total_attempts: 0,
            completed_attempts: 0,
            average_score: '0.00',
            average_percentage: '0.00',
            pass_count: 0,
            fail_count: 0,
            pass_percentage: '0.00',
            slow_learners_count: 0,
            average_learners_count: 0,
            advanced_learners_count: 0,
          },
          student_performance: [],
          question_wise_analysis: [],
          learner_groups: { slow: [], average: [], advanced: [] },
          remedial_assignments: [],
        };
      }

      const exam = await this.core.getExamInTx(query, String(examId));
      const paperId = exam.primary_paper?.id ? Number(exam.primary_paper.id) : null;
      const maxMarksStr = exam.primary_paper?.max_marks || '20.00';
      const passMarksStr =
        exam.primary_paper?.pass_marks ||
        this.core.fromScaledHundredths((this.core.toScaledHundredths(maxMarksStr) * 40n) / 100n);

      // Resolve applicable learner_level_rule
      const ruleRes = await query(
        `SELECT id::text, module_code, offering_id::text, levels, remedial_assignment
         FROM learner_level_rule
         WHERE module_code = 'online_exam'
           AND (offering_id = $1 OR offering_id IS NULL)
         ORDER BY CASE WHEN offering_id = $1 THEN 0 ELSE 1 END, id DESC
         LIMIT 1`,
        [exam.offering_id ? Number(exam.offering_id) : null]
      );
      const activeRule = ruleRes.rows[0] || {
        id: null,
        module_code: 'online_exam',
        offering_id: exam.offering_id,
        levels: DEFAULT_LEARNER_LEVELS,
        remedial_assignment: true,
      };

      // 1. Student Performance
      let studentPerformance: any[] = [];
      if (paperId) {
        const attRes = await query(
          `SELECT att.id::text AS attempt_id, att.student_id::text,
                  st.admission_no, st.roll_no,
                  COALESCE(st.erp_id, 'ERP-' || st.id::text) AS erp_id,
                  COALESCE(st.prn, st.enrollment_no, 'PRN-' || st.admission_no) AS prn,
                  TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS student_name,
                  sec.name AS section_name,
                  ps.label AS set_label,
                  att.status, att.started_at, att.submitted_at,
                  COALESCE(att.total_marks, 0)::numeric(6,2)::text AS obtained_marks,
                  (SELECT COUNT(*)::int FROM proctor_event pe WHERE pe.attempt_id = att.id) AS proctor_events_count
           FROM exam_attempt att
           JOIN student st ON st.id = att.student_id
           JOIN person p ON p.id = st.person_id
           LEFT JOIN paper_set ps ON ps.id = att.set_id
           LEFT JOIN LATERAL (
             SELECT section_id FROM student_enrollment WHERE student_id = st.id ORDER BY id DESC LIMIT 1
           ) se ON true
           LEFT JOIN section sec ON sec.id = se.section_id
           WHERE att.paper_id = $1
           ORDER BY COALESCE(att.total_marks, -1) DESC, st.roll_no ASC NULLS LAST`,
          [paperId]
        );

        const passScaled = this.core.toScaledHundredths(passMarksStr, '0.00');
        studentPerformance = attRes.rows.map((r: any) => {
          const isCompleted = r.status === 'submitted' || r.status === 'graded';
          const obtScaled = this.core.toScaledHundredths(r.obtained_marks, '0.00');
          const pct = isCompleted ? this.core.computePercentage2(obtScaled, maxMarksStr) : '0.00';
          const level = isCompleted
            ? this.classifyLearnerLevel(pct, activeRule.levels)
            : { name: 'pending', label: 'Not Submitted' };
          const isPass = isCompleted && obtScaled >= passScaled;

          return {
            ...r,
            max_marks: maxMarksStr,
            pass_marks: passMarksStr,
            percentage: pct,
            is_pass: isPass,
            result_label: !isCompleted ? 'Pending' : isPass ? 'Pass' : 'Needs Improvement',
            learner_level: level.name,
            learner_level_label: level.label,
            needs_remedial: isCompleted && level.name === 'slow' && Boolean(activeRule.remedial_assignment),
            started_at_ist: this.core.formatIstDateTime(r.started_at),
            submitted_at_ist: this.core.formatIstDateTime(r.submitted_at),
          };
        });
      }

      // 2. Question-wise Analysis
      let questionWiseAnalysis: any[] = [];
      if (paperId) {
        const completedAttemptsCount = studentPerformance.filter(
          (s) => s.status === 'submitted' || s.status === 'graded'
        ).length;

        const qStatsRes = await query(
          `WITH distinct_paper_questions AS (
             SELECT DISTINCT ON (pq.question_id)
               pq.question_id, pq.seq, pq.marks
             FROM paper_question pq
             JOIN paper_set ps ON ps.id = pq.set_id
             WHERE ps.paper_id = $1
             ORDER BY pq.question_id, ps.id ASC
           )
           SELECT dpq.question_id::text, dpq.seq, dpq.marks::text AS max_marks,
                  qu.qtype, qu.body, qu.bloom_level,
                  co.code AS co_code, pi.code AS pi_code,
                  COUNT(qs.attempt_id) FILTER (WHERE att.status IN ('submitted','graded') AND qs.response IS NOT NULL)::int AS attempted_count,
                  COUNT(qs.attempt_id) FILTER (WHERE att.status IN ('submitted','graded') AND COALESCE(qs.marks, 0) >= dpq.marks)::int AS correct_count,
                  COUNT(qs.attempt_id) FILTER (WHERE att.status IN ('submitted','graded') AND qs.response IS NOT NULL AND COALESCE(qs.marks, 0) < dpq.marks)::int AS incorrect_count,
                  COALESCE(AVG(COALESCE(qs.marks, 0)) FILTER (WHERE att.status IN ('submitted','graded')), 0)::numeric(6,2)::text AS average_marks
           FROM distinct_paper_questions dpq
           JOIN question qu ON qu.id = dpq.question_id
           LEFT JOIN course_outcome co ON co.id = qu.co_id
           LEFT JOIN performance_indicator pi ON pi.id = qu.pi_id
           LEFT JOIN exam_attempt att ON att.paper_id = $1 AND att.status IN ('submitted','graded')
           LEFT JOIN question_score qs ON qs.attempt_id = att.id AND qs.question_id = dpq.question_id
           GROUP BY dpq.question_id, dpq.seq, dpq.marks, qu.qtype, qu.body, qu.bloom_level, co.code, pi.code
           ORDER BY dpq.seq ASC, dpq.question_id ASC`,
          [paperId]
        );

        questionWiseAnalysis = qStatsRes.rows.map((r: any) => {
          const unattempted = Math.max(0, completedAttemptsCount - Number(r.attempted_count || 0));
          const accuracyPct =
            completedAttemptsCount > 0 ? this.core.computePercentage2(r.correct_count, completedAttemptsCount) : '0.00';
          const accNum = Number(accuracyPct);
          return {
            ...r,
            bloom_label: r.bloom_level ? bloomMap[r.bloom_level] || `L${r.bloom_level}` : null,
            completed_attempts: completedAttemptsCount,
            unattempted_count: unattempted,
            accuracy_pct: accuracyPct,
            difficulty_insight:
              accNum >= 75 ? 'High Facility' : accNum >= 45 ? 'Moderate Facility' : 'Challenging — Review Concept',
          };
        });
      }

      // 3. Learner Level Groups & Remedial Assignments
      const completedStudents = studentPerformance.filter((s) => s.status === 'submitted' || s.status === 'graded');
      const slowLearners = completedStudents.filter((s) => s.learner_level === 'slow');
      const averageLearners = completedStudents.filter((s) => s.learner_level === 'average');
      const advancedLearners = completedStudents.filter((s) => s.learner_level === 'advanced');

      let sumObtScaled = 0n;
      let sumPctScaled = 0n;
      for (const s of completedStudents) {
        sumObtScaled += this.core.toScaledHundredths(s.obtained_marks, '0.00');
        sumPctScaled += this.core.toScaledHundredths(s.percentage, '0.00');
      }
      const compCount = BigInt(completedStudents.length);
      const avgScore = compCount > 0n ? this.core.fromScaledHundredths(sumObtScaled / compCount) : '0.00';
      const avgPct = compCount > 0n ? this.core.fromScaledHundredths(sumPctScaled / compCount) : '0.00';
      const passCount = completedStudents.filter((s) => s.is_pass).length;

      const remedialRes = await query(
        `SELECT ea.id::text AS assignment_id, e.id::text AS remedial_exam_id, e.name AS remedial_exam_name,
                e.status AS exam_status, ea.student_id::text,
                COALESCE(st.erp_id, 'ERP-' || st.id::text) AS erp_id,
                COALESCE(st.prn, st.enrollment_no, 'PRN-' || st.admission_no) AS prn,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS student_name,
                ea.opens_at, ea.closes_at,
                att.status AS remedial_attempt_status, att.total_marks::text AS remedial_marks, ep.max_marks::text
         FROM exam_assignment ea
         JOIN exam e ON e.id = ea.exam_id
         LEFT JOIN exam_paper ep ON ep.exam_id = e.id
         LEFT JOIN student st ON st.id = ea.student_id
         LEFT JOIN person p ON p.id = st.person_id
         LEFT JOIN exam_attempt att ON att.paper_id = ep.id AND att.student_id = ea.student_id
         WHERE e.mode = 'online'
           AND e.category = 'assignment'
           AND ($1::bigint IS NULL OR e.offering_id = $1)
         ORDER BY ea.id DESC
         LIMIT 50`,
        [exam.offering_id ? Number(exam.offering_id) : null]
      );

      return {
        exam: {
          id: exam.id,
          name: exam.name,
          course_code: exam.course_code,
          course_title: exam.course_title,
          term_name: exam.term_name,
          offering_id: exam.offering_id,
          max_marks: maxMarksStr,
          pass_marks: passMarksStr,
          proctoring: exam.proctoring,
          show_result_to_students: exam.show_result_to_students,
        },
        rule: activeRule,
        kpis: {
          total_attempts: studentPerformance.length,
          completed_attempts: completedStudents.length,
          average_score: avgScore,
          average_percentage: avgPct,
          pass_count: passCount,
          fail_count: completedStudents.length - passCount,
          pass_percentage:
            completedStudents.length > 0 ? this.core.computePercentage2(passCount, completedStudents.length) : '0.00',
          slow_learners_count: slowLearners.length,
          average_learners_count: averageLearners.length,
          advanced_learners_count: advancedLearners.length,
        },
        student_performance: studentPerformance,
        question_wise_analysis: questionWiseAnalysis,
        learner_groups: {
          slow: slowLearners,
          average: averageLearners,
          advanced: advancedLearners,
        },
        remedial_assignments: remedialRes.rows.map((r: any) => ({
          ...r,
          opens_at_ist: this.core.formatIstDateTime(r.opens_at),
          closes_at_ist: this.core.formatIstDateTime(r.closes_at),
        })),
      };
    });
  }

  /**
   * Assignment-Based Remedial Learning in Online Exam Module:
   * Identifies slow learners from a source exam (via learner_level_rule) and assigns
   * a remedial online assignment exam to them via exam_assignment.
   */
  async createRemedialAssignment(dto: OeCreateRemedialAssignmentDto, user?: any) {
    const analysis = await this.getResultAnalysis({ exam_id: dto.source_exam_id });
    if (!analysis.exam) {
      throw new HttpException(
        { title: 'Source Exam Not Found', code: 'EXAM_NOT_FOUND', message: `Exam '${dto.source_exam_id}' not found.` },
        HttpStatus.NOT_FOUND
      );
    }

    let targetStudentIds: number[] = [];
    if (Array.isArray(dto.student_ids) && dto.student_ids.length > 0) {
      targetStudentIds = dto.student_ids.map((x) => Number(x)).filter((n) => Number.isFinite(n) && n > 0);
    } else if (dto.max_pct_override !== undefined && dto.max_pct_override !== null) {
      targetStudentIds = analysis.student_performance
        .filter(
          (s: any) =>
            (s.status === 'submitted' || s.status === 'graded') && Number(s.percentage) <= Number(dto.max_pct_override)
        )
        .map((s: any) => Number(s.student_id));
    } else {
      targetStudentIds = analysis.learner_groups.slow.map((s: any) => Number(s.student_id));
    }

    if (targetStudentIds.length === 0) {
      throw new HttpException(
        {
          title: 'No Slow Learners Found',
          code: 'NO_SLOW_LEARNERS_FOR_REMEDIAL',
          message: 'No slow learners matched the threshold for remedial assignment.',
        },
        HttpStatus.BAD_REQUEST
      );
    }

    let remedialExamId = dto.remedial_exam_id ? String(dto.remedial_exam_id) : '';
    if (!remedialExamId) {
      const copied = await this.core.copyExam(
        String(dto.source_exam_id),
        {
          name: dto.remedial_title?.trim() || `Remedial Online Assignment — ${analysis.exam.name}`,
        },
        user
      );
      remedialExamId = copied.id;
      await this.tenantDb.execute(async ({ query }) => {
        await query(
          `UPDATE exam
           SET category = 'assignment',
               mode = 'online',
               status = 'published',
               show_result_to_students = true
           WHERE id = $1`,
          [Number(remedialExamId)]
        );
      });
    }

    // Ensure learner_level_rule has remedial_assignment = true for this offering
    await this.tenantDb.execute(async ({ query }) => {
      if (analysis.rule?.id) {
        await query(`UPDATE learner_level_rule SET remedial_assignment = true WHERE id = $1`, [
          Number(analysis.rule.id),
        ]);
      } else if (analysis.exam?.offering_id) {
        await query(
          `INSERT INTO learner_level_rule (module_code, offering_id, levels, remedial_assignment)
           VALUES ('online_exam', $1, $2::jsonb, true)`,
          [Number(analysis.exam.offering_id), JSON.stringify(DEFAULT_LEARNER_LEVELS)]
        );
      }
    });

    const assignRes = await this.core.upsertExamAssignment({
      exam_id: remedialExamId,
      student_ids: targetStudentIds,
      opens_at: dto.opens_at || new Date().toISOString(),
      closes_at: dto.closes_at || new Date(Date.now() + 14 * 86400000).toISOString(),
    });

    return {
      source_exam_id: String(dto.source_exam_id),
      remedial_exam_id: remedialExamId,
      assigned_slow_learner_ids: targetStudentIds.map(String),
      assigned_count: targetStudentIds.length,
      assignment_result: assignRes,
    };
  }

  /**
   * Consolidated 360-degree Details Page Dossier for an Online Exam
   */
  async getFullExamDetailsDossier(examId: string) {
    const [preview, assignDashboard, resultAnalysis] = await Promise.all([
      this.core.previewExamQuestionPaper(examId),
      this.core.getAssignExamDashboard(examId),
      this.getResultAnalysis({ exam_id: examId }),
    ]);

    return {
      exam: resultAnalysis.exam,
      paper_blueprint: {
        paper: preview.paper,
        available_sets: preview.available_sets,
        question_count: preview.question_count,
        allocated_marks: preview.allocated_marks,
        co_marks_breakdown: preview.co_marks_breakdown,
        bloom_marks_breakdown: preview.bloom_marks_breakdown,
        questions: preview.questions,
      },
      assignment_and_proctoring: {
        proctoring_enabled: assignDashboard.proctoring_enabled,
        proctoring_policy_note: assignDashboard.proctoring_policy_note,
        proctoring_config: assignDashboard.proctoring_config,
        student_summary: assignDashboard.student_summary,
        assignment_rules: assignDashboard.assignment_rules,
        students_preview: assignDashboard.students.slice(0, 25),
      },
      result_and_learner_analysis: {
        rule: resultAnalysis.rule,
        kpis: resultAnalysis.kpis,
        question_wise_analysis: resultAnalysis.question_wise_analysis,
        remedial_assignments: resultAnalysis.remedial_assignments,
      },
    };
  }

  async printOnlineExamDocument(dto: OePrintDto, user?: any) {
    const printType = dto.print_type || 'question_paper';
    let examId = dto.exam_id ? String(dto.exam_id) : '';
    if (!examId) {
      const exams = await this.core.listExams({ limit: 1 });
      if (exams.data[0]) examId = exams.data[0].id;
    }
    if (!examId) {
      throw new HttpException(
        { title: 'Exam Not Found', code: 'EXAM_NOT_FOUND', message: 'No online exam found to print.' },
        HttpStatus.NOT_FOUND
      );
    }

    if (printType === 'result_analysis') {
      const ra = await this.getResultAnalysis({ exam_id: examId });
      const title = `${this.core.escapeHtml(ra.exam?.course_code)} — ${this.core.escapeHtml(ra.exam?.name)} (Result & Learner Level Analysis)`;
      const meta = `Term: ${this.core.escapeHtml(ra.exam?.term_name)} | Max Marks: ${this.core.escapeHtml(
        ra.exam?.max_marks
      )} | Completed: ${ra.kpis.completed_attempts} | Pass %: ${ra.kpis.pass_percentage}%`;
      const summaryHtml = `<section style="background:#F4F6F3;padding:8px 12px;border-radius:4px;font-size:12px;"><strong>Avg Score:</strong> ${ra.kpis.average_score} (${ra.kpis.average_percentage}%) | <strong>Slow Learners:</strong> ${ra.kpis.slow_learners_count} | <strong>Average Learners:</strong> ${ra.kpis.average_learners_count} | <strong>Advanced Learners:</strong> ${ra.kpis.advanced_learners_count}</section>`;
      const rowsHtml = ra.student_performance
        .map(
          (s: any) =>
            `<tr><td>${this.core.escapeHtml(s.erp_id)}</td><td>${this.core.escapeHtml(s.prn)}</td><td>${this.core.escapeHtml(
              s.student_name
            )}</td><td>${this.core.escapeHtml(s.obtained_marks)} / ${this.core.escapeHtml(
              s.max_marks
            )}</td><td>${this.core.escapeHtml(s.percentage)}%</td><td>${this.core.escapeHtml(
              s.learner_level_label
            )}</td><td>${s.proctor_events_count}</td></tr>`
        )
        .join('');
      const contentHtml = `<table border="1" cellpadding="5" cellspacing="0" style="width:100%;border-collapse:collapse;font-size:12px;"><thead><tr><th>ERP ID</th><th>PRN</th><th>Student</th><th>Marks</th><th>%</th><th>Learner Level</th><th>Proctor Logs</th></tr></thead><tbody>${rowsHtml}</tbody></table>`;
      return this.core.renderTemplateAndRecordPdf(dto, title, meta, summaryHtml, contentHtml, user);
    }

    const preview = await this.core.previewExamQuestionPaper(examId, dto.set_id ? String(dto.set_id) : undefined);
    const title = `${this.core.escapeHtml(preview.course_code)} — ${this.core.escapeHtml(preview.exam_name)} (Set ${this.core.escapeHtml(
      preview.selected_set?.label || 'A'
    )})`;
    const meta = `Term: ${this.core.escapeHtml(preview.term_name)} | Duration: ${
      preview.paper?.duration_min ?? 45
    } mins | Max Marks: ${this.core.escapeHtml(preview.paper?.max_marks)} | Pass Marks: ${this.core.escapeHtml(
      preview.paper?.pass_marks || 'N/A'
    )}`;
    const coSummary = preview.co_marks_breakdown.map((c: any) => `${this.core.escapeHtml(c.co_code)}: ${c.marks}M`).join(' | ');
    const blSummary = preview.bloom_marks_breakdown
      .map((b: any) => `${this.core.escapeHtml(b.bloom_label)}: ${b.marks}M`)
      .join(' | ');
    const summaryHtml =
      dto.include_obe_tags !== false
        ? `<section style="background:#F4F6F3;padding:8px 12px;border-radius:4px;font-size:12px;"><div><strong>CO Blueprint:</strong> ${
            coSummary || 'N/A'
          }</div><div><strong>Bloom Blueprint:</strong> ${blSummary || 'N/A'}</div></section>`
        : '';

    const qHtml = preview.questions
      .map((q: any) => {
        const tags =
          dto.include_obe_tags !== false
            ? ` <span style="font-size:11px;color:#5D676E;">[${this.core.escapeHtml(q.co_code || 'CO')} | ${this.core.escapeHtml(
                q.bloom_label || 'Bloom'
              )}]</span>`
            : '';
        const opts =
          Array.isArray(q.options) && q.options.length > 0
            ? `<ol type="A" style="margin:4px 0 4px 20px;">${q.options
                .map((o: any) => `<li>${this.core.escapeHtml(o.text || o.label || String(o))}</li>`)
                .join('')}</ol>`
            : '';
        const ans = dto.include_answer_key
          ? `<div style="font-size:12px;color:#1F7A4D;"><strong>Answer Key:</strong> ${this.core.escapeHtml(
              JSON.stringify(q.answer_key)
            )}</div>`
          : '';
        return `<div style="margin-bottom:10px;"><div><strong>Q${q.seq}.</strong> ${this.core.escapeHtml(
          q.body
        )}${tags} <strong style="float:right;">(${q.marks} Marks)</strong></div>${opts}${ans}</div>`;
      })
      .join('');

    return this.core.renderTemplateAndRecordPdf(dto, title, meta, summaryHtml, qHtml, user);
  }

  // =========================================================================
  // 7. STUDENT WEB & STUDENT APP PORTAL (Overview, Semesters/Courses, Solve Exam)
  // =========================================================================

  private async resolveStudentInTx(query: any, user?: any, explicitStudentId?: string | number | null) {
    if (explicitStudentId) {
      const sRes = await query(
        `SELECT st.id::text, st.admission_no, st.roll_no,
                COALESCE(st.erp_id, 'ERP-' || st.id::text) AS erp_id,
                COALESCE(st.prn, st.enrollment_no, 'PRN-' || st.admission_no) AS prn,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS full_name
         FROM student st
         JOIN person p ON p.id = st.person_id
         WHERE st.id = $1`,
        [Number(explicitStudentId)]
      );
      if (sRes.rows[0]) return sRes.rows[0];
    }

    if (user?.personId) {
      const sRes = await query(
        `SELECT st.id::text, st.admission_no, st.roll_no,
                COALESCE(st.erp_id, 'ERP-' || st.id::text) AS erp_id,
                COALESCE(st.prn, st.enrollment_no, 'PRN-' || st.admission_no) AS prn,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS full_name
         FROM student st
         JOIN person p ON p.id = st.person_id
         WHERE st.person_id = $1
         LIMIT 1`,
        [Number(user.personId)]
      );
      if (sRes.rows[0]) return sRes.rows[0];

      // Guardian / Parent login viewing child's account
      const gRes = await query(
        `SELECT st.id::text, st.admission_no, st.roll_no,
                COALESCE(st.erp_id, 'ERP-' || st.id::text) AS erp_id,
                COALESCE(st.prn, st.enrollment_no, 'PRN-' || st.admission_no) AS prn,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS full_name
         FROM guardian g
         JOIN student st ON st.id = g.student_id
         JOIN person p ON p.id = st.person_id
         WHERE g.person_id = $1
         ORDER BY st.id ASC
         LIMIT 1`,
        [Number(user.personId)]
      );
      if (gRes.rows[0]) return gRes.rows[0];
    }

    // Fallback for admin previewing Student Web / Student App screen
    const fallbackRes = await query(
      `SELECT st.id::text, st.admission_no, st.roll_no,
              COALESCE(st.erp_id, 'ERP-' || st.id::text) AS erp_id,
              COALESCE(st.prn, st.enrollment_no, 'PRN-' || st.admission_no) AS prn,
              TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS full_name
       FROM student st
       JOIN person p ON p.id = st.person_id
       WHERE st.status = 'active'
       ORDER BY st.id ASC
       LIMIT 1`
    );
    if (fallbackRes.rows[0]) return fallbackRes.rows[0];

    throw new HttpException(
      { title: 'Student Profile Not Found', code: 'STUDENT_NOT_FOUND', message: 'No active student profile found.' },
      HttpStatus.NOT_FOUND
    );
  }

  async getStudentPortal(q: Record<string, any> = {}, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const student = await this.resolveStudentInTx(query, user, q.student_id);
      const stuId = Number(student.id);

      const secRes = await query(
        `SELECT se.section_id, sec.name AS section_name, sec.term_id, t.name AS term_name
         FROM student_enrollment se
         JOIN section sec ON sec.id = se.section_id
         JOIN term t ON t.id = sec.term_id
         WHERE se.student_id = $1 AND se.status = 'active'`,
        [stuId]
      );
      const sectionIds = secRes.rows.map((r: any) => Number(r.section_id));

      const examsRes = await query(
        `SELECT DISTINCT ON (e.id)
                e.id::text AS exam_id, e.name AS exam_name, e.category, e.scheme, e.status AS exam_status,
                e.proctoring, e.show_result_to_students, e.requires_model_answer,
                e.term_id::text, t.name AS term_name, t.seq AS term_seq, ay.label AS academic_year_label,
                co.id::text AS offering_id, c.id::text AS course_id, c.code AS course_code, c.title AS course_title,
                ep.id::text AS paper_id, ep.starts_at, ep.duration_min,
                ep.max_marks::text, ep.pass_marks::text, ep.settings,
                ea.opens_at, ea.closes_at,
                (SELECT COUNT(*)::int
                 FROM paper_question pq
                 JOIN paper_set ps ON ps.id = pq.set_id
                 WHERE ps.paper_id = ep.id
                 LIMIT 1) AS total_paper_questions,
                att.id::text AS attempt_id, COALESCE(att.status, 'not_started') AS attempt_status,
                att.started_at, att.submitted_at, att.total_marks::text
         FROM exam e
         JOIN term t ON t.id = e.term_id
         JOIN academic_year ay ON ay.id = t.academic_year_id
         JOIN exam_paper ep ON ep.exam_id = e.id
         JOIN course_offering co ON co.id = COALESCE(e.offering_id, ep.offering_id)
         JOIN course c ON c.id = co.course_id
         LEFT JOIN exam_assignment ea ON ea.exam_id = e.id
           AND (ea.student_id = $1 OR (Cardinality($2::bigint[]) > 0 AND ea.section_id = ANY($2::bigint[])))
         LEFT JOIN exam_attempt att ON att.paper_id = ep.id AND att.student_id = $1
         WHERE e.mode = 'online'
           AND e.status IN ('scheduled', 'live', 'published', 'locked')
           AND (ea.id IS NOT NULL OR att.id IS NOT NULL)
         ORDER BY e.id DESC, ea.student_id NULLS LAST`,
        [stuId, sectionIds]
      );

      const assessments = examsRes.rows.map((r: any) => {
        const isCompleted = r.attempt_status === 'submitted' || r.attempt_status === 'graded';
        const canShowScore = isCompleted && Boolean(r.show_result_to_students);
        const pct =
          canShowScore && r.total_marks !== null && r.max_marks
            ? this.core.computePercentage2(r.total_marks, r.max_marks)
            : null;
        return {
          ...r,
          is_remedial: r.category === 'assignment' || /remedial/i.test(r.exam_name || ''),
          can_solve: !isCompleted && ['live', 'published', 'scheduled'].includes(r.exam_status),
          obtained_marks: canShowScore ? r.total_marks : null,
          percentage: pct,
          learner_level: pct ? this.classifyLearnerLevel(pct).label : null,
          starts_at_ist: this.core.formatIstDateTime(r.starts_at),
          opens_at_ist: this.core.formatIstDateTime(r.opens_at),
          closes_at_ist: this.core.formatIstDateTime(r.closes_at),
          submitted_at_ist: this.core.formatIstDateTime(r.submitted_at),
        };
      });

      // Group Semesters and Courses for Student App
      const semesterMap = new Map<string, any>();
      for (const a of assessments) {
        if (!semesterMap.has(a.term_id)) {
          semesterMap.set(a.term_id, {
            term_id: a.term_id,
            term_name: a.term_name,
            academic_year_label: a.academic_year_label,
            courses: new Map<string, any>(),
          });
        }
        const sem = semesterMap.get(a.term_id);
        if (!sem.courses.has(a.course_id)) {
          sem.courses.set(a.course_id, {
            course_id: a.course_id,
            course_code: a.course_code,
            course_title: a.course_title,
            offering_id: a.offering_id,
            total_exams: 0,
            completed_exams: 0,
            pending_exams: 0,
          });
        }
        const crs = sem.courses.get(a.course_id);
        crs.total_exams += 1;
        if (a.attempt_status === 'submitted' || a.attempt_status === 'graded') {
          crs.completed_exams += 1;
        } else {
          crs.pending_exams += 1;
        }
      }

      const semesters = Array.from(semesterMap.values()).map((s) => ({
        term_id: s.term_id,
        term_name: s.term_name,
        academic_year_label: s.academic_year_label,
        courses: Array.from(s.courses.values()),
      }));

      const completedWithScores = assessments.filter((a: any) => a.percentage !== null);
      let avgPct = '0.00';
      if (completedWithScores.length > 0) {
        let sum = 0n;
        for (const c of completedWithScores) sum += this.core.toScaledHundredths(c.percentage, '0.00');
        avgPct = this.core.fromScaledHundredths(sum / BigInt(completedWithScores.length));
      }

      return {
        student: {
          ...student,
          section_name: secRes.rows[0]?.section_name || null,
        },
        overview: {
          total_assigned: assessments.length,
          available_to_solve: assessments.filter((a: any) => a.can_solve).length,
          completed_count: assessments.filter((a: any) => a.attempt_status === 'submitted' || a.attempt_status === 'graded')
            .length,
          remedial_count: assessments.filter((a: any) => a.is_remedial).length,
          average_percentage: avgPct,
        },
        semesters,
        assessments,
      };
    });
  }

  async getStudentExamDetails(examId: string, q: Record<string, any> = {}, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const student = await this.resolveStudentInTx(query, user, q.student_id);
      const exam = await this.core.getExamInTx(query, examId);
      const paper = exam.primary_paper;
      if (!paper) {
        throw new HttpException(
          { title: 'Exam Paper Missing', code: 'EXAM_PAPER_NOT_FOUND', message: 'Online exam has no configured paper.' },
          HttpStatus.NOT_FOUND
        );
      }

      const attRes = await query(
        `SELECT id::text, set_id::text, status, started_at, submitted_at, total_marks::text
         FROM exam_attempt
         WHERE paper_id = $1 AND student_id = $2`,
        [Number(paper.id), Number(student.id)]
      );
      const attempt = attRes.rows[0] || null;
      const isCompleted = attempt && (attempt.status === 'submitted' || attempt.status === 'graded');

      let reviewQuestions: any[] = [];
      let proctorLogs: any[] = [];
      if (isCompleted && exam.show_result_to_students) {
        const setId = attempt.set_id ? Number(attempt.set_id) : Number(exam.paper_sets[0]?.id || 0);
        const revRes = await query(
          `SELECT pq.seq, pq.question_id::text, pq.marks::text AS max_marks,
                  qu.qtype, qu.body, qu.options, qu.answer_key, qu.explanation,
                  qs.response, COALESCE(qs.marks, 0)::numeric(5,2)::text AS awarded_marks
           FROM paper_question pq
           JOIN question qu ON qu.id = pq.question_id
           LEFT JOIN question_score qs ON qs.attempt_id = $1 AND qs.question_id = pq.question_id
           WHERE pq.set_id = $2
           ORDER BY pq.seq ASC`,
          [Number(attempt.id), setId]
        );
        reviewQuestions = revRes.rows;

        const peRes = await query(
          `SELECT id::text, kind, at FROM proctor_event WHERE attempt_id = $1 ORDER BY at ASC`,
          [Number(attempt.id)]
        );
        proctorLogs = peRes.rows.map((p: any) => ({ ...p, at_ist: this.core.formatIstDateTime(p.at) }));
      }

      const firstSetCnt = exam.paper_sets[0]?.question_count || 0;

      return {
        student,
        exam: {
          id: exam.id,
          name: exam.name,
          category: exam.category,
          scheme: exam.scheme,
          status: exam.status,
          course_code: exam.course_code,
          course_title: exam.course_title,
          term_name: exam.term_name,
          proctoring: exam.proctoring,
          show_result_to_students: exam.show_result_to_students,
          requires_model_answer: exam.requires_model_answer,
          duration_min: paper.duration_min,
          max_marks: paper.max_marks,
          pass_marks: paper.pass_marks,
          starts_at_ist: paper.starts_at_ist,
          question_count: firstSetCnt,
          instructions:
            paper.settings?.instructions ||
            'Read each question carefully. Objective questions are auto-scored immediately upon submission.',
          block_mobile: Boolean(paper.settings?.block_mobile),
        },
        attempt: attempt
          ? {
              ...attempt,
              total_marks: isCompleted && exam.show_result_to_students ? attempt.total_marks : null,
              percentage:
                isCompleted && exam.show_result_to_students && attempt.total_marks !== null
                  ? this.core.computePercentage2(attempt.total_marks, paper.max_marks)
                  : null,
              started_at_ist: this.core.formatIstDateTime(attempt.started_at),
              submitted_at_ist: this.core.formatIstDateTime(attempt.submitted_at),
            }
          : null,
        review_questions: reviewQuestions,
        proctor_events: proctorLogs,
      };
    });
  }

  private deterministicShuffle<T>(items: T[], seedNum: number): T[] {
    const arr = [...items];
    let s = Math.abs(seedNum) + 17;
    for (let i = arr.length - 1; i > 0; i--) {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      const j = s % (i + 1);
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  async startStudentExam(examId: string, dto: OeStudentStartExamDto = {}, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const student = await this.resolveStudentInTx(query, user, dto.student_id);
      const exam = await this.core.getExamInTx(query, examId);
      const paper = exam.primary_paper;
      if (!paper || exam.paper_sets.length === 0) {
        throw new HttpException(
          { title: 'Exam Not Ready', code: 'EXAM_PAPER_NOT_READY', message: 'Online exam paper has no question set.' },
          HttpStatus.CONFLICT
        );
      }

      if (dto.is_mobile && paper.settings?.block_mobile) {
        throw new HttpException(
          {
            title: 'Mobile Solving Restricted',
            code: 'MOBILE_DEVICE_BLOCKED',
            message: 'This online exam requires a desktop/laptop browser as configured by the institution.',
          },
          HttpStatus.FORBIDDEN
        );
      }

      const existingAtt = await query(
        `SELECT id::text, set_id::text, status, started_at, submitted_at
         FROM exam_attempt
         WHERE paper_id = $1 AND student_id = $2`,
        [Number(paper.id), Number(student.id)]
      );

      if (existingAtt.rows[0] && ['submitted', 'graded'].includes(existingAtt.rows[0].status)) {
        throw new HttpException(
          {
            title: 'Exam Already Submitted',
            code: 'ATTEMPT_ALREADY_SUBMITTED',
            message: 'You have already submitted this online exam.',
          },
          HttpStatus.CONFLICT
        );
      }

      const chosenSet = exam.paper_sets[Number(student.id) % exam.paper_sets.length];
      let attemptId = '';
      let activeSetId = Number(chosenSet.id);
      let startedAt: any = null;

      if (existingAtt.rows[0]) {
        attemptId = existingAtt.rows[0].id;
        activeSetId = existingAtt.rows[0].set_id ? Number(existingAtt.rows[0].set_id) : activeSetId;
        const upd = await query(
          `UPDATE exam_attempt
           SET status = 'in_progress',
               set_id = $1,
               started_at = COALESCE(started_at, now()),
               client_info = COALESCE($2::jsonb, client_info)
           WHERE id = $3
           RETURNING started_at`,
          [activeSetId, dto.client_info ? JSON.stringify(dto.client_info) : null, Number(attemptId)]
        );
        startedAt = upd.rows[0].started_at;
      } else {
        const ins = await query(
          `INSERT INTO exam_attempt (paper_id, set_id, student_id, status, started_at, client_info)
           VALUES ($1, $2, $3, 'in_progress', now(), $4::jsonb)
           RETURNING id::text, started_at`,
          [
            Number(paper.id),
            activeSetId,
            Number(student.id),
            JSON.stringify(dto.client_info || { source: dto.is_mobile ? 'student_app' : 'student_web' }),
          ]
        );
        attemptId = ins.rows[0].id;
        startedAt = ins.rows[0].started_at;
      }

      // Fetch questions WITHOUT answer_key or explanation!
      const qRes = await query(
        `SELECT pq.seq, pq.question_id::text, pq.marks::text,
                qu.qtype, qu.body, qu.options, qu.image_file_id::text, qu.image_px,
                COALESCE((qu.answer_key->>'shuffle_answers')::boolean, false) AS question_shuffle_answers,
                qs.response AS saved_response
         FROM paper_question pq
         JOIN question qu ON qu.id = pq.question_id
         LEFT JOIN question_score qs ON qs.attempt_id = $1 AND qs.question_id = pq.question_id
         WHERE pq.set_id = $2
         ORDER BY pq.seq ASC`,
        [Number(attemptId), activeSetId]
      );

      const paperShuffleAnswers = Boolean(paper.settings?.shuffle_answers);
      const paperShuffleQuestions = Boolean(paper.settings?.shuffle_questions);

      let sanitizedQuestions = qRes.rows.map((q: any) => {
        let opts = Array.isArray(q.options) ? [...q.options] : q.options;
        if (
          Array.isArray(opts) &&
          opts.length > 2 &&
          (Boolean(q.question_shuffle_answers) || paperShuffleAnswers)
        ) {
          opts = this.deterministicShuffle(opts, Number(attemptId) * 31 + Number(q.question_id));
        }
        return {
          seq: q.seq,
          question_id: q.question_id,
          qtype: q.qtype,
          body: q.body,
          options: opts,
          marks: q.marks,
          image_file_id: q.image_file_id,
          image_px: q.image_px,
          saved_response: q.saved_response ?? null,
        };
      });

      if (paperShuffleQuestions && sanitizedQuestions.length > 1) {
        sanitizedQuestions = this.deterministicShuffle(sanitizedQuestions, Number(attemptId)).map((item, idx) => ({
          ...item,
          display_no: idx + 1,
        }));
      } else {
        sanitizedQuestions = sanitizedQuestions.map((item, idx) => ({
          ...item,
          display_no: idx + 1,
        }));
      }

      return {
        attempt_id: attemptId,
        exam_id: exam.id,
        exam_name: exam.name,
        paper_id: paper.id,
        set_id: String(activeSetId),
        student,
        status: 'in_progress',
        proctoring: exam.proctoring,
        duration_min: paper.duration_min ?? 45,
        max_marks: paper.max_marks,
        started_at: startedAt,
        started_at_ist: this.core.formatIstDateTime(startedAt),
        questions: sanitizedQuestions,
      };
    });
  }

  async saveStudentAnswer(attemptId: string, dto: OeStudentSaveAnswerDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const attRes = await query(`SELECT id, status FROM exam_attempt WHERE id = $1`, [Number(attemptId)]);
      if (attRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Exam Attempt Not Found', code: 'EXAM_ATTEMPT_NOT_FOUND', message: `Attempt '${attemptId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      if (['submitted', 'graded'].includes(attRes.rows[0].status)) {
        throw new HttpException(
          {
            title: 'Attempt Already Submitted',
            code: 'ATTEMPT_ALREADY_SUBMITTED',
            message: 'Cannot modify answers after submitting the exam.',
          },
          HttpStatus.CONFLICT
        );
      }

      const items: Array<{ question_id: string | number; response: any }> = [];
      if (Array.isArray(dto.answers) && dto.answers.length > 0) {
        items.push(...dto.answers);
      } else if (dto.question_id !== undefined) {
        items.push({ question_id: dto.question_id, response: dto.response });
      }

      for (const item of items) {
        await query(
          `INSERT INTO question_score (attempt_id, question_id, response)
           VALUES ($1, $2, $3::jsonb)
           ON CONFLICT (attempt_id, question_id)
           DO UPDATE SET response = EXCLUDED.response`,
          [Number(attemptId), Number(item.question_id), JSON.stringify(item.response ?? null)]
        );
      }

      return { saved_count: items.length, attempt_id: String(attemptId), status: attRes.rows[0].status };
    });
  }

  /**
   * Submits an online exam attempt and immediately auto-scores all objective answers!
   * Business Rule 1: Objective answers are auto-scored on submit.
   * Business Rule 2: Any logged proctor_event rows NEVER auto-fail or deduct marks.
   */
  async submitStudentAttempt(attemptId: string, dto: OeStudentSubmitAttemptDto = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const attRes = await query(
        `SELECT att.id, att.paper_id, att.set_id, att.student_id, att.status,
                ep.exam_id, ep.max_marks::text, ep.pass_marks::text,
                e.name AS exam_name, e.show_result_to_students
         FROM exam_attempt att
         JOIN exam_paper ep ON ep.id = att.paper_id
         JOIN exam e ON e.id = ep.exam_id
         WHERE att.id = $1`,
        [Number(attemptId)]
      );
      if (attRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Exam Attempt Not Found', code: 'EXAM_ATTEMPT_NOT_FOUND', message: `Attempt '${attemptId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const att = attRes.rows[0];
      if (['submitted', 'graded'].includes(att.status)) {
        throw new HttpException(
          {
            title: 'Attempt Already Submitted',
            code: 'ATTEMPT_ALREADY_SUBMITTED',
            message: 'This exam attempt has already been submitted.',
          },
          HttpStatus.CONFLICT
        );
      }

      // Persist any final answers sent in the submit payload
      if (Array.isArray(dto.answers) && dto.answers.length > 0) {
        for (const item of dto.answers) {
          await query(
            `INSERT INTO question_score (attempt_id, question_id, response)
             VALUES ($1, $2, $3::jsonb)
             ON CONFLICT (attempt_id, question_id)
             DO UPDATE SET response = EXCLUDED.response`,
            [Number(attemptId), Number(item.question_id), JSON.stringify(item.response ?? null)]
          );
        }
      }

      let setId = att.set_id ? Number(att.set_id) : null;
      if (!setId) {
        const sRes = await query(`SELECT id FROM paper_set WHERE paper_id = $1 ORDER BY id ASC LIMIT 1`, [
          Number(att.paper_id),
        ]);
        if (sRes.rows[0]) setId = Number(sRes.rows[0].id);
      }

      const paperQuestionsRes = await query(
        `SELECT pq.question_id, pq.seq, pq.marks::text,
                qu.qtype, qu.answer_key,
                qs.response, qs.marks AS existing_marks
         FROM paper_question pq
         JOIN question qu ON qu.id = pq.question_id
         LEFT JOIN question_score qs ON qs.attempt_id = $1 AND qs.question_id = pq.question_id
         WHERE pq.set_id = $2
         ORDER BY pq.seq ASC`,
        [Number(attemptId), setId]
      );

      let totalScaled = 0n;
      let hasManualSubjective = false;
      const scoredItems: any[] = [];

      for (const pq of paperQuestionsRes.rows) {
        if (this.isObjectiveQuestion(pq.qtype)) {
          const outcome = this.scoreObjectiveQuestion(pq.qtype, pq.answer_key, pq.response, pq.marks);
          totalScaled += this.core.toScaledHundredths(outcome.marks, '0.00');
          await query(
            `INSERT INTO question_score (attempt_id, question_id, response, marks)
             VALUES ($1, $2, $3::jsonb, $4::numeric)
             ON CONFLICT (attempt_id, question_id)
             DO UPDATE SET marks = EXCLUDED.marks`,
            [Number(attemptId), Number(pq.question_id), JSON.stringify(pq.response ?? null), outcome.marks]
          );
          scoredItems.push({
            question_id: String(pq.question_id),
            seq: pq.seq,
            qtype: pq.qtype,
            max_marks: pq.marks,
            awarded_marks: outcome.marks,
            is_correct: outcome.isCorrect,
            auto_scored: true,
          });
        } else {
          hasManualSubjective = true;
          if (pq.existing_marks !== null && pq.existing_marks !== undefined) {
            totalScaled += this.core.toScaledHundredths(String(pq.existing_marks), '0.00');
          }
          scoredItems.push({
            question_id: String(pq.question_id),
            seq: pq.seq,
            qtype: pq.qtype,
            max_marks: pq.marks,
            awarded_marks: pq.existing_marks !== null ? String(pq.existing_marks) : null,
            is_correct: null,
            auto_scored: false,
          });
        }
      }

      const finalTotalMarks = this.core.fromScaledHundredths(totalScaled);
      const finalStatus = hasManualSubjective ? 'submitted' : 'graded';

      const updRes = await query(
        `UPDATE exam_attempt
         SET status = $1,
             submitted_at = now(),
             total_marks = $2::numeric,
             client_info = COALESCE(client_info, '{}'::jsonb) || COALESCE($3::jsonb, '{}'::jsonb)
         WHERE id = $4
         RETURNING id::text, status, submitted_at, total_marks::text`,
        [
          finalStatus,
          finalTotalMarks,
          dto.client_info ? JSON.stringify(dto.client_info) : null,
          Number(attemptId),
        ]
      );

      const proctorCountRes = await query(
        `SELECT COUNT(*)::int AS cnt FROM proctor_event WHERE attempt_id = $1`,
        [Number(attemptId)]
      );

      const passMarksStr =
        att.pass_marks || this.core.fromScaledHundredths((this.core.toScaledHundredths(att.max_marks) * 40n) / 100n);
      const isPass = totalScaled >= this.core.toScaledHundredths(passMarksStr, '0.00');
      const pct = this.core.computePercentage2(totalScaled, att.max_marks);

      return {
        attempt_id: updRes.rows[0].id,
        exam_id: String(att.exam_id),
        exam_name: att.exam_name,
        status: updRes.rows[0].status,
        submitted_at_ist: this.core.formatIstDateTime(updRes.rows[0].submitted_at),
        auto_scored: true,
        auto_failed_by_proctoring: false,
        proctor_events_logged: proctorCountRes.rows[0]?.cnt || 0,
        total_marks: att.show_result_to_students ? finalTotalMarks : null,
        scored_total_marks: finalTotalMarks,
        max_marks: att.max_marks,
        pass_marks: passMarksStr,
        percentage: att.show_result_to_students ? pct : null,
        is_pass: att.show_result_to_students ? isPass : null,
        learner_level: att.show_result_to_students ? this.classifyLearnerLevel(pct).label : null,
        questions_summary: att.show_result_to_students ? scoredItems : undefined,
      };
    });
  }

  // =========================================================================
  // 8. FACULTY APP PORTAL (Mobile App Enhancement for Faculty)
  // =========================================================================

  async getFacultyPortal(q: Record<string, any> = {}, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      let facultyInfo: any = null;
      if (user?.personId) {
        const empRes = await query(
          `SELECT emp.id::text, emp.employee_code, emp.designation,
                  TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS full_name,
                  d.code AS department_code
           FROM employee emp
           JOIN person p ON p.id = emp.person_id
           LEFT JOIN department d ON d.id = emp.department_id
           WHERE emp.person_id = $1
           LIMIT 1`,
          [Number(user.personId)]
        );
        facultyInfo = empRes.rows[0] || null;
      }

      const examsRes = await query(
        `SELECT e.id::text, e.name, e.category, e.scheme, e.status,
                e.proctoring, e.show_result_to_students,
                t.name AS term_name, ay.label AS academic_year_label,
                c.code AS course_code, c.title AS course_title,
                sec.name AS section_name,
                ep.id::text AS paper_id, ep.starts_at, ep.duration_min,
                ep.max_marks::text, ep.pass_marks::text,
                (SELECT COUNT(*)::int
                 FROM paper_question pq
                 JOIN paper_set ps ON ps.id = pq.set_id
                 WHERE ps.paper_id = ep.id) AS question_count,
                (SELECT COUNT(*)::int FROM exam_attempt att WHERE att.paper_id = ep.id) AS total_attempts,
                (SELECT COUNT(*)::int FROM exam_attempt att WHERE att.paper_id = ep.id AND att.status = 'in_progress') AS live_attempts,
                (SELECT COUNT(*)::int FROM exam_attempt att WHERE att.paper_id = ep.id AND att.status IN ('submitted','graded')) AS completed_attempts,
                (SELECT COUNT(*)::int
                 FROM proctor_event pe
                 JOIN exam_attempt att ON att.id = pe.attempt_id
                 WHERE att.paper_id = ep.id) AS proctor_events_count
         FROM exam e
         JOIN term t ON t.id = e.term_id
         JOIN academic_year ay ON ay.id = t.academic_year_id
         LEFT JOIN LATERAL (
           SELECT * FROM exam_paper WHERE exam_id = e.id ORDER BY id ASC LIMIT 1
         ) ep ON true
         LEFT JOIN course_offering co ON co.id = COALESCE(e.offering_id, ep.offering_id)
         LEFT JOIN course c ON c.id = co.course_id
         LEFT JOIN section sec ON sec.id = co.section_id
         WHERE e.mode = 'online'
         ORDER BY e.id DESC
         LIMIT 50`
      );

      return {
        faculty: facultyInfo || {
          full_name: user?.displayName || 'Course Faculty',
          designation: 'Faculty',
        },
        summary: {
          total_online_exams: examsRes.rows.length,
          live_or_published: examsRes.rows.filter((e: any) => ['live', 'published'].includes(e.status)).length,
          total_completed_attempts: examsRes.rows.reduce(
            (acc: number, e: any) => acc + Number(e.completed_attempts || 0),
            0
          ),
          total_proctor_events: examsRes.rows.reduce(
            (acc: number, e: any) => acc + Number(e.proctor_events_count || 0),
            0
          ),
        },
        exams: examsRes.rows.map((e: any) => ({
          ...e,
          starts_at_ist: this.core.formatIstDateTime(e.starts_at),
        })),
      };
    });
  }

  async getFacultyExamDetails(examId: string) {
    return this.getFullExamDetailsDossier(examId);
  }
}
