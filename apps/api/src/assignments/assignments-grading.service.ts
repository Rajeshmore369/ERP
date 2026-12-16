import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { TenantDbService } from '../database/tenant-db.service.js';
import { AssignmentsService } from './assignments.service.js';
import {
  SUBMISSION_STATUSES,
  AsgnAssignStudentsDto,
  AsgnGradeSubmissionDto,
  AsgnImportCsvDto,
  AsgnRequestChangeDto,
  AsgnStudentSubmitDto,
  AsgnUnassignStudentsDto,
  AsgnUpsertSubmissionDto,
} from './dto/assignments.dto.js';

@Injectable()
export class AssignmentsGradingService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly core: AssignmentsService
  ) {}

  // =========================================================================
  // 1. TYPE C OBJECTIVE AUTO-EVALUATION HELPER
  // =========================================================================

  scoreObjectiveResponse(qtype: string, answerKey: any, rawAnswer: any, maxMarks: string | number): string {
    const full = this.core.formatDecimal2(maxMarks, '1.00');
    if (rawAnswer === null || rawAnswer === undefined || String(rawAnswer).trim() === '') return '0.00';

    const keyObj =
      answerKey && typeof answerKey === 'object' && !Array.isArray(answerKey)
        ? answerKey
        : { correct: answerKey };
    const t = String(qtype || '').toLowerCase();

    if (t === 'mcq_single') {
      const exp = String(keyObj.correct ?? '').trim().toUpperCase();
      const act = String(rawAnswer).trim().toUpperCase();
      return exp && exp === act ? full : '0.00';
    }
    if (t === 'mcq_multi') {
      const expArr = Array.isArray(keyObj.correct)
        ? keyObj.correct
        : String(keyObj.correct ?? '')
            .split(/[|;,]/)
            .filter(Boolean);
      const actArr = Array.isArray(rawAnswer)
        ? rawAnswer
        : String(rawAnswer ?? '')
            .split(/[|;,]/)
            .filter(Boolean);
      const expSet = Array.from(new Set(expArr.map((x: any) => String(x).trim().toUpperCase()).filter(Boolean))).sort();
      const actSet = Array.from(new Set(actArr.map((x: any) => String(x).trim().toUpperCase()).filter(Boolean))).sort();
      return expSet.length > 0 && expSet.length === actSet.length && expSet.every((v, i) => v === actSet[i])
        ? full
        : '0.00';
    }
    if (t === 'true_false') {
      const norm = (v: any) => ['true', '1', 't', 'yes'].includes(String(v).trim().toLowerCase());
      return norm(keyObj.correct) === norm(rawAnswer) ? full : '0.00';
    }
    if (t === 'one_word') {
      const expWord = String(keyObj.text ?? keyObj.correct ?? '').trim().toLowerCase();
      const actWord = String(rawAnswer).trim().toLowerCase();
      return expWord && expWord === actWord ? full : '0.00';
    }
    if (t === 'numeric') {
      const target = Number(keyObj.numeric ?? keyObj.correct);
      const actual = Number(String(rawAnswer).trim());
      const tol = Math.abs(Number(keyObj.tolerance ?? 0));
      return Number.isFinite(target) && Number.isFinite(actual) && Math.abs(actual - target) <= tol + 1e-9
        ? full
        : '0.00';
    }
    return '0.00';
  }

  private extractAnswerMap(answersPayload: any): Record<string, any> {
    if (!answersPayload || typeof answersPayload !== 'object') return {};
    if (Array.isArray(answersPayload)) {
      const out: Record<string, any> = {};
      for (const it of answersPayload) {
        if (it?.question_id !== undefined) out[String(it.question_id)] = it.answer ?? it.response ?? '';
      }
      return out;
    }
    if (Array.isArray(answersPayload.items)) {
      const out: Record<string, any> = {};
      for (const it of answersPayload.items) {
        if (it?.question_id !== undefined) out[String(it.question_id)] = it.answer ?? it.response ?? '';
      }
      return out;
    }
    return answersPayload;
  }

  // =========================================================================
  // 2. ASSIGN / UNASSIGN STUDENTS + STUDENT SEARCH & STATUS FILTERING
  // =========================================================================

  async listEligibleStudents(assignmentId: string, q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const aRes = await query(
        `SELECT a.id, a.offering_id, co.section_id
         FROM assignment a
         JOIN course_offering co ON co.id = a.offering_id
         WHERE a.id = $1`,
        [Number(assignmentId)]
      );
      if (aRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Assignment Not Found', code: 'ASSIGNMENT_NOT_FOUND', message: `Assignment '${assignmentId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      const search = q.search && String(q.search).trim() ? `%${String(q.search).trim()}%` : null;
      const statusFilter = q.status && q.status !== 'all' ? String(q.status) : null;
      const sectionId =
        q.section_id && q.section_id !== 'all'
          ? Number(q.section_id)
          : aRes.rows[0].section_id
          ? Number(aRes.rows[0].section_id)
          : null;

      const rowsRes = await query(
        `SELECT st.id::text AS student_id, st.admission_no, st.roll_no,
                COALESCE(st.erp_id, 'ERP-' || st.id::text) AS erp_id,
                COALESCE(st.prn, st.enrollment_no, 'PRN-' || st.admission_no) AS prn,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS student_name,
                sec.id::text AS section_id, sec.name AS section_name,
                sub.id::text AS submission_id,
                COALESCE(sub.status, 'not_assigned') AS submission_status,
                sub.marks::text, sub.grade, sub.learner_level, sub.feedback
         FROM student st
         JOIN person p ON p.id = st.person_id
         LEFT JOIN LATERAL (
           SELECT section_id FROM student_enrollment WHERE student_id = st.id ORDER BY id DESC LIMIT 1
         ) se ON true
         LEFT JOIN section sec ON sec.id = se.section_id
         LEFT JOIN assignment_submission sub ON sub.assignment_id = $1 AND sub.student_id = st.id
         WHERE st.status = 'active'
           AND ($2::bigint IS NULL OR se.section_id = $2 OR sub.id IS NOT NULL)
           AND ($3::text IS NULL OR COALESCE(sub.status, 'not_assigned') = $3)
           AND (
             $4::text IS NULL
             OR TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) ILIKE $4
             OR COALESCE(st.erp_id, 'ERP-' || st.id::text) ILIKE $4
             OR COALESCE(st.prn, st.enrollment_no, 'PRN-' || st.admission_no) ILIKE $4
             OR COALESCE(st.roll_no, '') ILIKE $4
             OR COALESCE(st.admission_no, '') ILIKE $4
           )
         ORDER BY st.roll_no ASC NULLS LAST, st.id ASC
         LIMIT 250`,
        [Number(assignmentId), sectionId, statusFilter, search]
      );

      return { data: rowsRes.rows, total: rowsRes.rows.length };
    });
  }

  async assignToStudents(assignmentId: string, dto: AsgnAssignStudentsDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const aRes = await query(
        `SELECT a.id, a.grading_closed, a.status, co.section_id
         FROM assignment a
         JOIN course_offering co ON co.id = a.offering_id
         WHERE a.id = $1`,
        [Number(assignmentId)]
      );
      if (aRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Assignment Not Found', code: 'ASSIGNMENT_NOT_FOUND', message: `Assignment '${assignmentId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      if (aRes.rows[0].grading_closed) {
        throw new HttpException(
          {
            title: 'Grading Closed — Assignment Locked',
            code: 'GRADING_CLOSED_MARKS_LOCKED',
            message: 'Cannot assign students after grading has been closed.',
          },
          HttpStatus.CONFLICT
        );
      }

      const targetStudentIds = new Set<number>();
      for (const sid of dto.student_ids || []) {
        const n = Number(sid);
        if (Number.isFinite(n) && n > 0) targetStudentIds.add(n);
      }

      const secId =
        dto.section_id !== undefined && dto.section_id !== null && String(dto.section_id) !== ''
          ? Number(dto.section_id)
          : dto.assign_all_section_students && aRes.rows[0].section_id
          ? Number(aRes.rows[0].section_id)
          : null;

      if (secId) {
        const secStu = await query(
          `SELECT student_id FROM student_enrollment WHERE section_id = $1 AND status = 'active'`,
          [secId]
        );
        for (const r of secStu.rows) targetStudentIds.add(Number(r.student_id));
      }

      if (targetStudentIds.size === 0) {
        throw new HttpException(
          {
            title: 'No Students Selected',
            code: 'NO_STUDENTS_SELECTED',
            message: 'Select at least one student or a section with enrolled students.',
          },
          HttpStatus.BAD_REQUEST
        );
      }

      let assignedCount = 0;
      for (const stuId of targetStudentIds) {
        const stCheck = await query(`SELECT id FROM student WHERE id = $1`, [stuId]);
        if (stCheck.rows.length === 0) {
          throw new HttpException(
            { title: 'Student Not Found', code: 'STUDENT_NOT_FOUND', message: `Student '${stuId}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        await query(
          `INSERT INTO assignment_submission (assignment_id, student_id, status)
           VALUES ($1, $2, 'assigned')
           ON CONFLICT (assignment_id, student_id)
           DO UPDATE SET status = CASE WHEN assignment_submission.status = 'unassigned' THEN 'assigned' ELSE assignment_submission.status END`,
          [Number(assignmentId), stuId]
        );
        assignedCount++;
      }

      if (aRes.rows[0].status === 'draft') {
        await query(`UPDATE assignment SET status = 'assigned' WHERE id = $1`, [Number(assignmentId)]);
      }

      return { assignment_id: String(assignmentId), assigned_count: assignedCount, status: 'assigned' };
    });
  }

  async unassignStudents(assignmentId: string, dto: AsgnUnassignStudentsDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const aRes = await query(`SELECT id, grading_closed FROM assignment WHERE id = $1`, [Number(assignmentId)]);
      if (aRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Assignment Not Found', code: 'ASSIGNMENT_NOT_FOUND', message: `Assignment '${assignmentId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      if (aRes.rows[0].grading_closed) {
        throw new HttpException(
          {
            title: 'Grading Closed — Assignment Locked',
            code: 'GRADING_CLOSED_MARKS_LOCKED',
            message: 'Cannot unassign students after grading has been closed.',
          },
          HttpStatus.CONFLICT
        );
      }

      const ids = (dto.student_ids || []).map((x) => Number(x)).filter((n) => Number.isFinite(n) && n > 0);
      if (ids.length === 0) return { unassigned_count: 0 };

      const upd = await query(
        `UPDATE assignment_submission
         SET status = 'unassigned'
         WHERE assignment_id = $1 AND student_id = ANY($2::bigint[])
         RETURNING id::text`,
        [Number(assignmentId), ids]
      );
      return { assignment_id: String(assignmentId), unassigned_count: upd.rows.length };
    });
  }

  // =========================================================================
  // 3. SUBMISSIONS CRUD, GRADING (WITH TYPE-C SAVE & PREV/NEXT), REQUEST CHANGE
  // =========================================================================

  async listSubmissions(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.core.parsePagination(q);
      const assignmentId = q.assignment_id && q.assignment_id !== 'all' ? Number(q.assignment_id) : null;
      const studentId = q.student_id && q.student_id !== 'all' ? Number(q.student_id) : null;
      const aType =
        q.assignment_type && q.assignment_type !== 'all' ? String(q.assignment_type).toUpperCase() : null;
      const status =
        q.status && q.status !== 'all' && (SUBMISSION_STATUSES as readonly string[]).includes(String(q.status))
          ? String(q.status)
          : null;
      const learnerLevel = q.learner_level && q.learner_level !== 'all' ? String(q.learner_level) : null;
      const search = q.search && String(q.search).trim() ? `%${String(q.search).trim()}%` : null;

      const whereSql = `
        WHERE ($1::bigint IS NULL OR s.assignment_id = $1)
          AND ($2::bigint IS NULL OR s.student_id = $2)
          AND ($3::text IS NULL OR a.assignment_type = $3)
          AND ($4::text IS NULL OR s.status = $4)
          AND ($5::text IS NULL OR LOWER(COALESCE(s.learner_level, '')) LIKE '%' || LOWER($5) || '%')
          AND (
            $6::text IS NULL
            OR a.title ILIKE $6
            OR TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) ILIKE $6
            OR COALESCE(st.erp_id, '') ILIKE $6
            OR COALESCE(st.prn, '') ILIKE $6
            OR COALESCE(st.roll_no, '') ILIKE $6
            OR COALESCE(st.admission_no, '') ILIKE $6
          )
      `;
      const params = [assignmentId, studentId, aType, status, learnerLevel, search];

      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM assignment_submission s
         JOIN assignment a ON a.id = s.assignment_id
         JOIN student st ON st.id = s.student_id
         JOIN person p ON p.id = st.person_id
         ${whereSql}`,
        params
      );

      const rowsRes = await query(
        `SELECT s.id::text, s.assignment_id::text, a.title AS assignment_title,
                a.assignment_type, a.max_marks::text, a.grading_closed,
                c.code AS course_code, c.title AS course_title,
                s.student_id::text, st.admission_no, st.roll_no,
                COALESCE(st.erp_id, 'ERP-' || st.id::text) AS erp_id,
                COALESCE(st.prn, st.enrollment_no, 'PRN-' || st.admission_no) AS prn,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS student_name,
                s.file_ids, s.answers, s.submitted_at, s.status,
                s.marks::text, s.grade, s.learner_level, s.feedback,
                s.graded_by::text, s.graded_at,
                (SELECT COALESCE(array_agg(sf.file_name), ARRAY[]::text[])
                 FROM stored_file sf
                 WHERE s.file_ids IS NOT NULL AND sf.id = ANY(s.file_ids)) AS file_names
         FROM assignment_submission s
         JOIN assignment a ON a.id = s.assignment_id
         JOIN course_offering co ON co.id = a.offering_id
         JOIN course c ON c.id = co.course_id
         JOIN student st ON st.id = s.student_id
         JOIN person p ON p.id = st.person_id
         ${whereSql}
         ORDER BY st.roll_no ASC NULLS LAST, s.id ASC
         LIMIT $7 OFFSET $8`,
        [...params, limit, offset]
      );

      const total = countRes.rows[0]?.total || 0;
      const rows = rowsRes.rows.map((r: any, idx: number, arr: any[]) => ({
        ...r,
        submitted_at_ist: this.core.formatIstDateTime(r.submitted_at),
        graded_at_ist: this.core.formatIstDateTime(r.graded_at),
        prev_submission_id: idx > 0 ? arr[idx - 1].id : null,
        next_submission_id: idx < arr.length - 1 ? arr[idx + 1].id : null,
      }));

      return {
        data: rows,
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      };
    });
  }

  async exportSubmissionsCsv(q: Record<string, any> = {}, user?: any) {
    const listed = await this.listSubmissions({ ...q, page: 1, limit: 250 });
    const lines = [
      'submission_id,assignment_title,assignment_type,course_code,student_name,erp_id,prn,roll_no,status,marks,max_marks,grade,learner_level,feedback,submitted_at_ist',
    ];
    for (const r of listed.data) {
      lines.push(
        [
          r.id,
          r.assignment_title,
          r.assignment_type,
          r.course_code,
          r.student_name,
          r.erp_id,
          r.prn,
          r.roll_no,
          r.status,
          r.marks,
          r.max_marks,
          r.grade,
          r.learner_level,
          r.feedback,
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
        'assignment_submissions',
        'csv',
        q,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { ...exp, total: listed.data.length, csv };
    });
  }

  getSubmissionsImportTemplate(): string {
    return [
      'assignment_id,erp_id,marks,feedback',
      '1,ERP-CSE-001,18.00,"Strong implementation and tight complexity derivation."',
    ].join('\n');
  }

  async importSubmissionsGradesCsv(dto: AsgnImportCsvDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const { rows } = this.core.parseCsvWithHeaders(dto.csv);
      const errors: Array<{ row: number; field?: string; message: string }> = [];
      let okRows = 0;
      const empId = await this.core.resolveEmployeeForUserInTx(query, user);

      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const rowNo = i + 2;
        const asgnId = Number(r.assignment_id || dto.assignment_id || 0);
        if (!asgnId) {
          errors.push({ row: rowNo, field: 'assignment_id', message: 'assignment_id is required.' });
          continue;
        }
        const aRes = await query(`SELECT id, offering_id, max_marks, grading_closed FROM assignment WHERE id = $1`, [
          asgnId,
        ]);
        if (aRes.rows.length === 0) {
          errors.push({ row: rowNo, field: 'assignment_id', message: `Assignment '${asgnId}' not found.` });
          continue;
        }
        if (aRes.rows[0].grading_closed) {
          errors.push({ row: rowNo, field: 'assignment_id', message: 'GRADING_CLOSED_MARKS_LOCKED: Grading is closed.' });
          continue;
        }

        const ident = (r.erp_id || r.prn || r.admission_no || '').trim();
        const stRes = await query(
          `SELECT id FROM student
           WHERE LOWER(COALESCE(erp_id, '')) = LOWER($1)
              OR LOWER(COALESCE(prn, '')) = LOWER($1)
              OR LOWER(COALESCE(admission_no, '')) = LOWER($1)
           LIMIT 1`,
          [ident]
        );
        if (stRes.rows.length === 0) {
          errors.push({ row: rowNo, field: 'erp_id', message: `Student '${ident}' not found.` });
          continue;
        }

        let marks = '0.00';
        try {
          marks = this.core.formatDecimal2(r.marks, '0.00');
        } catch {
          errors.push({ row: rowNo, field: 'marks', message: `Invalid marks '${r.marks}'.` });
          continue;
        }

        const maxMarks = aRes.rows[0].max_marks || '20.00';
        const pct = this.core.computePercentage2(marks, maxMarks);
        const rule = await this.core.getActiveRuleForOfferingInTx(query, aRes.rows[0].offering_id);
        const classified = this.core.classifyMultiLevelPerformance(pct, rule.levels);

        await query(
          `INSERT INTO assignment_submission (assignment_id, student_id, status, marks, grade, learner_level, feedback, graded_by, graded_at)
           VALUES ($1, $2, 'graded', $3::numeric, $4, $5, $6, $7, now())
           ON CONFLICT (assignment_id, student_id)
           DO UPDATE SET
             status = 'graded',
             marks = EXCLUDED.marks,
             grade = EXCLUDED.grade,
             learner_level = EXCLUDED.learner_level,
             feedback = COALESCE(EXCLUDED.feedback, assignment_submission.feedback),
             graded_by = EXCLUDED.graded_by,
             graded_at = now()`,
          [asgnId, Number(stRes.rows[0].id), marks, classified.grade, classified.label, r.feedback || null, empId]
        );
        okRows++;
      }

      const jobId = await this.core.recordImportJobInTx(
        query,
        'assignment_submission_grades',
        dto.csv,
        rows.length,
        okRows,
        errors,
        user?.userId
      );
      return {
        import_job_id: jobId,
        total_rows: rows.length,
        ok_rows: okRows,
        error_rows: errors.length,
        errors,
      };
    });
  }

  async getSubmission(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT s.id::text, s.assignment_id::text, a.title AS assignment_title,
                a.assignment_type, a.max_marks::text, a.grading_closed, a.offering_id::text,
                c.code AS course_code, c.title AS course_title,
                s.student_id::text, st.admission_no, st.roll_no,
                COALESCE(st.erp_id, 'ERP-' || st.id::text) AS erp_id,
                COALESCE(st.prn, st.enrollment_no, 'PRN-' || st.admission_no) AS prn,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS student_name,
                s.file_ids, s.answers, s.submitted_at, s.status,
                s.marks::text, s.grade, s.learner_level, s.feedback,
                s.graded_by::text, s.graded_at
         FROM assignment_submission s
         JOIN assignment a ON a.id = s.assignment_id
         JOIN course_offering co ON co.id = a.offering_id
         JOIN course c ON c.id = co.course_id
         JOIN student st ON st.id = s.student_id
         JOIN person p ON p.id = st.person_id
         WHERE s.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Submission Not Found', code: 'SUBMISSION_NOT_FOUND', message: `Submission '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const sub = res.rows[0];

      let files: any[] = [];
      if (Array.isArray(sub.file_ids) && sub.file_ids.length > 0) {
        const fRes = await query(
          `SELECT id::text, file_name, mime_type, size_bytes, storage_key
           FROM stored_file
           WHERE id = ANY($1::bigint[])`,
          [sub.file_ids.map((x: any) => Number(x))]
        );
        files = fRes.rows;
      }

      const qRes = await query(
        `SELECT aq.seq, aq.question_id::text, aq.marks::text AS max_marks,
                qu.qtype, qu.body, qu.options, qu.answer_key, qu.explanation
         FROM assignment_question aq
         JOIN question qu ON qu.id = aq.question_id
         WHERE aq.assignment_id = $1
         ORDER BY aq.seq ASC`,
        [Number(sub.assignment_id)]
      );

      const ansMap = this.extractAnswerMap(sub.answers);
      let suggestedTypeCScaled = 0n;
      const questionBreakdown = qRes.rows.map((q: any) => {
        const stuAns = ansMap[q.question_id] ?? null;
        const autoMarks = this.scoreObjectiveResponse(q.qtype, q.answer_key, stuAns, q.max_marks);
        suggestedTypeCScaled += this.core.toScaledHundredths(autoMarks, '0.00');
        return {
          ...q,
          student_answer: stuAns,
          auto_suggested_marks: autoMarks,
        };
      });

      // Compute Prev / Next submission IDs within the same assignment for Type-C Save & Previous / Save & Next
      const siblingsRes = await query(
        `SELECT s2.id::text
         FROM assignment_submission s2
         JOIN student st2 ON st2.id = s2.student_id
         WHERE s2.assignment_id = $1 AND s2.status <> 'unassigned'
         ORDER BY st2.roll_no ASC NULLS LAST, s2.id ASC`,
        [Number(sub.assignment_id)]
      );
      const sibIds = siblingsRes.rows.map((r: any) => String(r.id));
      const curPos = sibIds.indexOf(String(sub.id));

      return {
        ...(sub as Record<string, any>),
        id: String(sub.id),
        submitted_at_ist: this.core.formatIstDateTime(sub.submitted_at),
        graded_at_ist: this.core.formatIstDateTime(sub.graded_at),
        files,
        question_breakdown: questionBreakdown,
        auto_suggested_total_marks: this.core.fromScaledHundredths(suggestedTypeCScaled),
        prev_submission_id: curPos > 0 ? sibIds[curPos - 1] : null,
        next_submission_id: curPos >= 0 && curPos < sibIds.length - 1 ? sibIds[curPos + 1] : null,
        position_index: curPos >= 0 ? curPos + 1 : 1,
        total_siblings: sibIds.length,
      };
    });
  }

  async upsertSubmission(dto: AsgnUpsertSubmissionDto, user?: any, id?: string) {
    const savedId = await this.tenantDb.execute(async ({ query }) => {
      const asgnId = Number(dto.assignment_id);
      const aRes = await query(`SELECT id, grading_closed FROM assignment WHERE id = $1`, [asgnId]);
      if (aRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Assignment Not Found', code: 'ASSIGNMENT_NOT_FOUND', message: `Assignment '${dto.assignment_id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      if (aRes.rows[0].grading_closed) {
        throw new HttpException(
          {
            title: 'Grading Closed — Marks Locked',
            code: 'GRADING_CLOSED_MARKS_LOCKED',
            message: 'Closing grading locks marks and prevents modifying submissions.',
          },
          HttpStatus.CONFLICT
        );
      }

      const fileIds = Array.isArray(dto.file_ids) ? dto.file_ids.map((x) => Number(x)) : null;
      const marks =
        dto.marks !== undefined && dto.marks !== null && String(dto.marks) !== ''
          ? this.core.formatDecimal2(dto.marks, '0.00')
          : null;
      const empId = marks !== null ? await this.core.resolveEmployeeForUserInTx(query, user) : null;

      if (id) {
        const cur = await query(`SELECT id FROM assignment_submission WHERE id = $1`, [Number(id)]);
        if (cur.rows.length === 0) {
          throw new HttpException(
            { title: 'Submission Not Found', code: 'SUBMISSION_NOT_FOUND', message: `Submission '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        await query(
          `UPDATE assignment_submission
           SET file_ids = COALESCE($1::bigint[], file_ids),
               answers = COALESCE($2::jsonb, answers),
               status = COALESCE($3, status),
               marks = COALESCE($4::numeric, marks),
               grade = COALESCE($5, grade),
               learner_level = COALESCE($6, learner_level),
               feedback = COALESCE($7, feedback),
               graded_by = COALESCE($8, graded_by),
               graded_at = CASE WHEN $4::numeric IS NOT NULL THEN now() ELSE graded_at END
           WHERE id = $9`,
          [
            fileIds,
            dto.answers !== undefined ? JSON.stringify(dto.answers) : null,
            dto.status || null,
            marks,
            dto.grade ?? null,
            dto.learner_level ?? null,
            dto.feedback ?? null,
            empId,
            Number(id),
          ]
        );
        return id;
      }

      const ins = await query(
        `INSERT INTO assignment_submission (
           assignment_id, student_id, file_ids, answers, status, marks, grade, learner_level, feedback, graded_by
         )
         VALUES ($1, $2, $3::bigint[], $4::jsonb, $5, $6::numeric, $7, $8, $9, $10)
         ON CONFLICT (assignment_id, student_id)
         DO UPDATE SET
           file_ids = COALESCE(EXCLUDED.file_ids, assignment_submission.file_ids),
           answers = COALESCE(EXCLUDED.answers, assignment_submission.answers),
           status = EXCLUDED.status,
           marks = COALESCE(EXCLUDED.marks, assignment_submission.marks),
           feedback = COALESCE(EXCLUDED.feedback, assignment_submission.feedback)
         RETURNING id::text`,
        [
          asgnId,
          Number(dto.student_id),
          fileIds,
          dto.answers !== undefined ? JSON.stringify(dto.answers) : null,
          dto.status || 'assigned',
          marks,
          dto.grade ?? null,
          dto.learner_level ?? null,
          dto.feedback ?? null,
          empId,
        ]
      );
      return ins.rows[0].id as string;
    });
    return this.getSubmission(savedId);
  }

  /**
   * Grades a Type A, Type B, or Type C submission, classifies multi-level learner status,
   * enforces Business Rule 1 (Closing grading locks marks), and supports
   * Save & Previous / Save & Next Navigation for Type-C Assignment Grading.
   */
  async gradeSubmission(submissionId: string, dto: AsgnGradeSubmissionDto, user?: any) {
    await this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT s.id, s.assignment_id, s.answers,
                a.offering_id, a.assignment_type, a.max_marks::text, a.grading_closed
         FROM assignment_submission s
         JOIN assignment a ON a.id = s.assignment_id
         WHERE s.id = $1`,
        [Number(submissionId)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Submission Not Found', code: 'SUBMISSION_NOT_FOUND', message: `Submission '${submissionId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const sub = res.rows[0];

      if (sub.grading_closed) {
        throw new HttpException(
          {
            title: 'Grading Closed — Marks Locked',
            code: 'GRADING_CLOSED_MARKS_LOCKED',
            message: 'Closing grading locks marks. Reopen grading before modifying marks or feedback.',
          },
          HttpStatus.CONFLICT
        );
      }

      let finalMarksStr = '';
      if (
        (dto.auto_score_type_c || dto.marks === undefined || dto.marks === null || String(dto.marks).trim() === '') &&
        sub.assignment_type === 'C'
      ) {
        const qRes = await query(
          `SELECT aq.question_id::text, aq.marks::text AS max_marks, qu.qtype, qu.answer_key
           FROM assignment_question aq
           JOIN question qu ON qu.id = aq.question_id
           WHERE aq.assignment_id = $1`,
          [Number(sub.assignment_id)]
        );
        const ansMap = this.extractAnswerMap(sub.answers);
        let sumScaled = 0n;
        for (const q of qRes.rows) {
          const itemM = this.scoreObjectiveResponse(q.qtype, q.answer_key, ansMap[q.question_id], q.max_marks);
          sumScaled += this.core.toScaledHundredths(itemM, '0.00');
        }
        finalMarksStr = this.core.fromScaledHundredths(sumScaled);
      } else {
        if (dto.marks === undefined || dto.marks === null || String(dto.marks).trim() === '') {
          throw new HttpException(
            { title: 'Marks Required', code: 'MARKS_REQUIRED', message: 'Provide marks to grade this submission.' },
            HttpStatus.BAD_REQUEST
          );
        }
        finalMarksStr = this.core.formatDecimal2(dto.marks, '0.00');
      }

      const maxMarksStr = sub.max_marks || '20.00';
      const marksScaled = this.core.toScaledHundredths(finalMarksStr, '0.00');
      const maxScaled = this.core.toScaledHundredths(maxMarksStr, '20.00');
      if (marksScaled < 0n || (maxScaled > 0n && marksScaled > maxScaled)) {
        throw new HttpException(
          {
            title: 'Marks Out of Range',
            code: 'MARKS_EXCEED_MAX',
            message: `Marks '${finalMarksStr}' must be between 0.00 and '${maxMarksStr}'.`,
          },
          HttpStatus.BAD_REQUEST
        );
      }

      const pct = this.core.computePercentage2(marksScaled, maxScaled);
      const rule = await this.core.getActiveRuleForOfferingInTx(query, sub.offering_id);
      const classified = this.core.classifyMultiLevelPerformance(pct, rule.levels);
      const empId = await this.core.resolveEmployeeForUserInTx(query, user);

      await query(
        `UPDATE assignment_submission
         SET status = 'graded',
             marks = $1::numeric,
             grade = $2,
             learner_level = $3,
             feedback = COALESCE($4, feedback),
             graded_by = $5,
             graded_at = now()
         WHERE id = $6`,
        [
          finalMarksStr,
          dto.grade || classified.grade,
          dto.learner_level || classified.label,
          dto.feedback !== undefined ? dto.feedback : null,
          empId,
          Number(submissionId),
        ]
      );
    });

    const graded = await this.getSubmission(submissionId);
    const navTargetId =
      dto.navigate === 'previous'
        ? graded.prev_submission_id
        : dto.navigate === 'next'
        ? graded.next_submission_id
        : graded.id;

    return {
      ...graded,
      navigate_requested: dto.navigate || 'stay',
      navigate_to_submission_id: navTargetId || graded.id,
    };
  }

  /**
   * Business Rule 2: A change request reopens ONE submission for the student.
   */
  async requestChangeOnSubmission(submissionId: string, dto: AsgnRequestChangeDto) {
    await this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT s.id, s.assignment_id, s.student_id, a.grading_closed
         FROM assignment_submission s
         JOIN assignment a ON a.id = s.assignment_id
         WHERE s.id = $1`,
        [Number(submissionId)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Submission Not Found', code: 'SUBMISSION_NOT_FOUND', message: `Submission '${submissionId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      if (res.rows[0].grading_closed) {
        throw new HttpException(
          {
            title: 'Grading Closed — Marks Locked',
            code: 'GRADING_CLOSED_MARKS_LOCKED',
            message: 'Cannot request a change once grading is closed.',
          },
          HttpStatus.CONFLICT
        );
      }

      // Reopen ONLY this single submission row
      await query(
        `UPDATE assignment_submission
         SET status = 'change_requested',
             feedback = $1
         WHERE id = $2`,
        [dto.feedback.trim(), Number(submissionId)]
      );
    });
    return this.getSubmission(submissionId);
  }

  async deleteSubmission(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const cur = await query(
        `SELECT s.id, a.grading_closed
         FROM assignment_submission s
         JOIN assignment a ON a.id = s.assignment_id
         WHERE s.id = $1`,
        [Number(id)]
      );
      if (cur.rows.length === 0) {
        throw new HttpException(
          { title: 'Submission Not Found', code: 'SUBMISSION_NOT_FOUND', message: `Submission '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      if (cur.rows[0].grading_closed) {
        throw new HttpException(
          {
            title: 'Grading Closed — Marks Locked',
            code: 'GRADING_CLOSED_MARKS_LOCKED',
            message: 'Cannot delete a submission after grading is closed.',
          },
          HttpStatus.CONFLICT
        );
      }
      await query(`DELETE FROM assignment_submission WHERE id = $1`, [Number(id)]);
      return { deleted: true, id: String(id) };
    });
  }

  // =========================================================================
  // 4. STUDENT WEB & STUDENT APP PORTAL (Type A, B, C + Remarks Visibility)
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

    const fallback = await query(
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
    if (fallback.rows[0]) return fallback.rows[0];

    throw new HttpException(
      { title: 'Student Not Found', code: 'STUDENT_NOT_FOUND', message: 'No active student profile found.' },
      HttpStatus.NOT_FOUND
    );
  }

  async getStudentPortal(q: Record<string, any> = {}, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const student = await this.resolveStudentInTx(query, user, q.student_id);
      const stuId = Number(student.id);

      const secRes = await query(
        `SELECT section_id FROM student_enrollment WHERE student_id = $1 AND status = 'active'`,
        [stuId]
      );
      const sectionIds = secRes.rows.map((r: any) => Number(r.section_id));

      const itemsRes = await query(
        `SELECT a.id::text AS assignment_id, a.parent_id::text, pa.title AS parent_title,
                a.assignment_type, a.title, a.instructions,
                a.file_id::text, sf.file_name AS reference_file_name,
                a.max_marks::text, a.due_at, a.is_remedial, a.grading_closed, a.status AS assignment_status,
                c.id::text AS course_id, c.code AS course_code, c.title AS course_title,
                t.id::text AS term_id, t.name AS term_name,
                sub.id::text AS submission_id,
                COALESCE(sub.status, 'assigned') AS submission_status,
                sub.file_ids, sub.answers, sub.submitted_at,
                sub.marks::text, sub.grade, sub.learner_level, sub.feedback, sub.graded_at,
                (SELECT COUNT(*)::int FROM assignment_question aq WHERE aq.assignment_id = a.id) AS questions_count,
                (SELECT COALESCE(array_agg(sf2.file_name), ARRAY[]::text[])
                 FROM stored_file sf2
                 WHERE sub.file_ids IS NOT NULL AND sf2.id = ANY(sub.file_ids)) AS submitted_file_names
         FROM assignment a
         JOIN course_offering co ON co.id = a.offering_id
         JOIN course c ON c.id = co.course_id
         JOIN term t ON t.id = co.term_id
         LEFT JOIN assignment pa ON pa.id = a.parent_id
         LEFT JOIN stored_file sf ON sf.id = a.file_id
         LEFT JOIN assignment_submission sub ON sub.assignment_id = a.id AND sub.student_id = $1
         WHERE a.status IN ('assigned', 'closed')
           AND COALESCE(sub.status, 'assigned') <> 'unassigned'
           AND (
             sub.id IS NOT NULL
             OR (Cardinality($2::bigint[]) > 0 AND co.section_id = ANY($2::bigint[]))
           )
         ORDER BY a.id DESC`,
        [stuId, sectionIds]
      );

      const assignments = itemsRes.rows.map((r: any) => {
        const canSubmit =
          !r.grading_closed && (r.submission_status === 'assigned' || r.submission_status === 'change_requested');
        return {
          ...r,
          can_submit: canSubmit,
          has_remarks: Boolean(r.feedback && String(r.feedback).trim().length > 0),
          remarks_text: r.feedback || null,
          due_at_ist: this.core.formatIstDateTime(r.due_at),
          submitted_at_ist: this.core.formatIstDateTime(r.submitted_at),
          graded_at_ist: this.core.formatIstDateTime(r.graded_at),
        };
      });

      return {
        student,
        overview: {
          total_assignments: assignments.length,
          type_a_count: assignments.filter((a: any) => a.assignment_type === 'A').length,
          type_b_count: assignments.filter((a: any) => a.assignment_type === 'B').length,
          type_c_count: assignments.filter((a: any) => a.assignment_type === 'C').length,
          pending_to_submit: assignments.filter((a: any) => a.submission_status === 'assigned').length,
          change_requested_count: assignments.filter((a: any) => a.submission_status === 'change_requested').length,
          submitted_count: assignments.filter((a: any) => a.submission_status === 'submitted').length,
          graded_count: assignments.filter((a: any) => a.submission_status === 'graded').length,
          with_remarks_count: assignments.filter((a: any) => a.has_remarks).length,
        },
        assignments,
        type_a_assignments: assignments.filter((a: any) => a.assignment_type === 'A'),
        type_b_assignments: assignments.filter((a: any) => a.assignment_type === 'B'),
        type_c_assignments: assignments.filter((a: any) => a.assignment_type === 'C'),
      };
    });
  }

  async getStudentAssignmentDetails(assignmentId: string, q: Record<string, any> = {}, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const student = await this.resolveStudentInTx(query, user, q.student_id);
      const asgn = await this.core.getAssignmentInTx(query, assignmentId);

      const subRes = await query(
        `SELECT id::text, file_ids, answers, submitted_at, status,
                marks::text, grade, learner_level, feedback, graded_at
         FROM assignment_submission
         WHERE assignment_id = $1 AND student_id = $2`,
        [Number(assignmentId), Number(student.id)]
      );
      const sub = subRes.rows[0] || null;
      const isGraded = sub?.status === 'graded';

      // Never leak Type C objective answer_key before submission is graded!
      const safeQuestions = (asgn.questions || []).map((qu: any) => ({
        seq: qu.seq,
        question_id: qu.question_id,
        marks: qu.marks,
        qtype: qu.qtype,
        body: qu.body,
        options: qu.options,
        co_code: qu.co_code,
        bloom_level: qu.bloom_level,
        ...(isGraded ? { answer_key: qu.answer_key, explanation: qu.explanation } : {}),
      }));

      let submittedFiles: any[] = [];
      if (sub && Array.isArray(sub.file_ids) && sub.file_ids.length > 0) {
        const fRes = await query(
          `SELECT id::text, file_name, mime_type, size_bytes FROM stored_file WHERE id = ANY($1::bigint[])`,
          [sub.file_ids.map((x: any) => Number(x))]
        );
        submittedFiles = fRes.rows;
      }

      const subStatus = sub?.status || 'assigned';
      return {
        student,
        assignment: {
          id: asgn.id,
          parent_id: asgn.parent_id,
          parent_title: asgn.parent_title,
          assignment_type: asgn.assignment_type,
          title: asgn.title,
          instructions: asgn.instructions,
          file_id: asgn.file_id,
          file_name: asgn.file_name,
          max_marks: asgn.max_marks,
          due_at_ist: asgn.due_at_ist,
          is_remedial: asgn.is_remedial,
          grading_closed: asgn.grading_closed,
          course_code: asgn.course_code,
          course_title: asgn.course_title,
          term_name: asgn.term_name,
        },
        questions: safeQuestions,
        submission: sub
          ? {
              ...sub,
              submitted_at_ist: this.core.formatIstDateTime(sub.submitted_at),
              graded_at_ist: this.core.formatIstDateTime(sub.graded_at),
              submitted_files: submittedFiles,
              remarks_text: sub.feedback || null,
            }
          : null,
        can_submit: !asgn.grading_closed && (subStatus === 'assigned' || subStatus === 'change_requested'),
      };
    });
  }

  /**
   * Submits student work for Type A (files), Type B (descriptive), or Type C (objective).
   * Enforces:
   * - Business Rule 1: Closing grading locks marks & blocks edits (409 GRADING_CLOSED_MARKS_LOCKED).
   * - Business Rule 2: Once submitted/graded, locked unless reopened by a change request (status === 'change_requested').
   */
  async submitStudentAssignment(assignmentId: string, dto: AsgnStudentSubmitDto, user?: any) {
    const savedSubmissionId = await this.tenantDb.execute(async ({ query }) => {
      const student = await this.resolveStudentInTx(query, user, dto.student_id);
      const stuId = Number(student.id);

      const aRes = await query(
        `SELECT id, assignment_type, grading_closed, status
         FROM assignment
         WHERE id = $1`,
        [Number(assignmentId)]
      );
      if (aRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Assignment Not Found', code: 'ASSIGNMENT_NOT_FOUND', message: `Assignment '${assignmentId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      if (aRes.rows[0].grading_closed) {
        throw new HttpException(
          {
            title: 'Grading Closed — Marks Locked',
            code: 'GRADING_CLOSED_MARKS_LOCKED',
            message: 'Grading is closed for this assignment; submissions are locked.',
          },
          HttpStatus.CONFLICT
        );
      }

      const existingSub = await query(
        `SELECT id, status, file_ids FROM assignment_submission WHERE assignment_id = $1 AND student_id = $2`,
        [Number(assignmentId), stuId]
      );

      if (existingSub.rows[0]) {
        const curStatus = existingSub.rows[0].status;
        if (curStatus === 'unassigned') {
          throw new HttpException(
            {
              title: 'Assignment Unassigned',
              code: 'ASSIGNMENT_UNASSIGNED',
              message: 'You have been unassigned from this assignment.',
            },
            HttpStatus.FORBIDDEN
          );
        }
        if (curStatus === 'submitted' || curStatus === 'graded') {
          throw new HttpException(
            {
              title: 'Submission Already Locked',
              code: 'SUBMISSION_ALREADY_SUBMITTED',
              message: 'Submission is locked after submit unless faculty requests a change.',
            },
            HttpStatus.CONFLICT
          );
        }
      }

      const fileIds: number[] = Array.isArray(dto.file_ids)
        ? dto.file_ids.map((x) => Number(x)).filter((n) => Number.isFinite(n) && n > 0)
        : [];

      if (dto.uploaded_file_name) {
        const uid = user?.userId ? Number(user.userId) : null;
        const sf = await query(
          `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
           VALUES ($1, $2, 'application/pdf', 41600, $3) RETURNING id`,
          [`assignments/submissions/${Date.now()}_${dto.uploaded_file_name.trim()}`, dto.uploaded_file_name.trim(), uid]
        );
        fileIds.push(Number(sf.rows[0].id));
      }

      const ins = await query(
        `INSERT INTO assignment_submission (
           assignment_id, student_id, file_ids, answers, submitted_at, status
         )
         VALUES ($1, $2, $3::bigint[], $4::jsonb, now(), 'submitted')
         ON CONFLICT (assignment_id, student_id)
         DO UPDATE SET
           file_ids = CASE WHEN Cardinality(EXCLUDED.file_ids) > 0 THEN EXCLUDED.file_ids ELSE assignment_submission.file_ids END,
           answers = COALESCE(EXCLUDED.answers, assignment_submission.answers),
           submitted_at = now(),
           status = 'submitted'
         RETURNING id::text`,
        [
          Number(assignmentId),
          stuId,
          fileIds,
          dto.answers !== undefined ? JSON.stringify(dto.answers) : null,
        ]
      );
      return ins.rows[0].id as string;
    });

    return this.getSubmission(savedSubmissionId);
  }
}
