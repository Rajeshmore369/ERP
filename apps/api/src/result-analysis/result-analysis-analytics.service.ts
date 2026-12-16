import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { TenantDbService } from '../database/tenant-db.service.js';
import { ResultAnalysisService } from './result-analysis.service.js';
import {
  RaBulkStudentPerformanceDto,
  RaClearScoresDto,
  RaComputeAttainmentDto,
  RaCreateResultUpdateRequestDto,
  RaDecideResultUpdateRequestDto,
  RaEnterQuestionScoresDto,
  RaImportCsvDto,
  RaPrintDto,
  RaUpsertResultSheetDto,
} from './dto/result-analysis.dto.js';

@Injectable()
export class ResultAnalysisAnalyticsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly core: ResultAnalysisService
  ) {}

  // =========================================================================
  // ROSTER, ATTENDANCE, WORKFLOW & LEARNER LEVEL HELPERS
  // =========================================================================

  private async ensureWorkflowAndStartInTx(query: any, entity: string, entityId: number) {
    const defRes = await query(`SELECT id FROM workflow_definition WHERE entity = $1 ORDER BY id ASC LIMIT 1`, [entity]);
    let defId: number;
    if (defRes.rows.length === 0) {
      const ins = await query(
        `INSERT INTO workflow_definition (entity, name, steps)
         VALUES ($1, $2, '[{"seq":1,"role_code":"college_admin"}]'::jsonb) RETURNING id`,
        [entity, `Result Analysis ${entity} Approval Workflow`]
      );
      defId = Number(ins.rows[0].id);
    } else {
      defId = Number(defRes.rows[0].id);
    }
    const wi = await query(
      `INSERT INTO workflow_instance (definition_id, entity_id, current_step, status)
       VALUES ($1, $2, 1, 'pending') RETURNING id`,
      [defId, entityId]
    );
    return Number(wi.rows[0].id);
  }

  private async completeWorkflowInTx(
    query: any,
    entity: string,
    entityId: number,
    actorId: number | null,
    decision: 'approved' | 'rejected',
    remark?: string
  ) {
    const wiRes = await query(
      `SELECT wi.id
       FROM workflow_instance wi
       JOIN workflow_definition wd ON wd.id = wi.definition_id
       WHERE wd.entity = $1 AND wi.entity_id = $2
       ORDER BY wi.id DESC LIMIT 1`,
      [entity, entityId]
    );
    let instId: number;
    if (wiRes.rows.length > 0) {
      instId = Number(wiRes.rows[0].id);
      await query(`UPDATE workflow_instance SET status = $1 WHERE id = $2`, [decision, instId]);
    } else {
      instId = await this.ensureWorkflowAndStartInTx(query, entity, entityId);
      await query(`UPDATE workflow_instance SET status = $1 WHERE id = $2`, [decision, instId]);
    }
    if (actorId) {
      await query(
        `INSERT INTO workflow_action (instance_id, step, actor_id, decision, remark)
         VALUES ($1, 1, $2, $3, $4)`,
        [instId, actorId, decision, remark || null]
      );
    }
  }

  async getActiveLearnerRuleInTx(query: any, offeringId?: string | number | null) {
    if (offeringId) {
      const offRule = await query(
        `SELECT id::text, levels, remedial_assignment
         FROM learner_level_rule
         WHERE module_code = 'result_analysis' AND offering_id = $1
         ORDER BY id DESC LIMIT 1`,
        [Number(offeringId)]
      );
      if (offRule.rows[0]) return offRule.rows[0];
    }
    const defRule = await query(
      `SELECT id::text, levels, remedial_assignment
       FROM learner_level_rule
       WHERE module_code = 'result_analysis' AND offering_id IS NULL
       ORDER BY id DESC LIMIT 1`
    );
    if (defRule.rows[0]) return defRule.rows[0];
    return {
      id: null,
      remedial_assignment: true,
      levels: [
        { name: 'slow', label: 'Slow Learner', min_pct: 0, max_pct: 39.99, grade: 'D' },
        { name: 'developing', label: 'Developing Learner', min_pct: 40, max_pct: 59.99, grade: 'C' },
        { name: 'proficient', label: 'Proficient Learner', min_pct: 60, max_pct: 74.99, grade: 'B' },
        { name: 'advanced', label: 'Advanced Learner', min_pct: 75, max_pct: 100, grade: 'A' },
      ],
    };
  }

  classifyLearner(pctNum: number, rule: any): { level_name: string; label: string; grade: string } {
    const levels: any[] = Array.isArray(rule?.levels) ? rule.levels : [];
    for (const lv of levels) {
      const min = lv.min_pct !== undefined ? Number(lv.min_pct) : 0;
      const max = lv.max_pct !== undefined ? Number(lv.max_pct) : 100;
      if (pctNum >= min && pctNum <= max + 0.001) {
        return {
          level_name: lv.name || 'regular',
          label: lv.label || lv.name || 'Regular',
          grade: lv.grade || 'B',
        };
      }
    }
    if (pctNum < 40) return { level_name: 'slow', label: 'Slow Learner', grade: 'D' };
    if (pctNum >= 75) return { level_name: 'advanced', label: 'Advanced Learner', grade: 'A' };
    return { level_name: 'proficient', label: 'Proficient Learner', grade: 'B' };
  }

  async getOfferingRosterInTx(query: any, offeringId: number) {
    const offRes = await query(
      `SELECT co.id, co.course_id, co.term_id, co.section_id,
              c.code AS course_code, c.title AS course_title,
              t.name AS term_name, sec.name AS section_name, sec.batch_id,
              b.program_id
       FROM course_offering co
       JOIN course c ON c.id = co.course_id
       JOIN term t ON t.id = co.term_id
       LEFT JOIN section sec ON sec.id = co.section_id
       LEFT JOIN batch b ON b.id = sec.batch_id
       WHERE co.id = $1`,
      [offeringId]
    );
    if (offRes.rows.length === 0) {
      throw new HttpException(
        { title: 'Course Offering Not Found', code: 'OFFERING_NOT_FOUND', message: `Offering '${offeringId}' not found.` },
        HttpStatus.NOT_FOUND
      );
    }
    const offering = offRes.rows[0];

    const stuRes = await query(
      `SELECT DISTINCT
         s.id::text AS student_id,
         CONCAT(p.first_name, ' ', p.last_name) AS student_name,
         COALESCE(s.erp_id, s.admission_no) AS erp_id,
         s.admission_no,
         COALESCE(s.prn, s.enrollment_no, '') AS prn,
         COALESCE(se.roll_no, s.roll_no, '') AS roll_no
       FROM student s
       JOIN person p ON p.id = s.person_id
       LEFT JOIN student_enrollment se ON se.student_id = s.id AND ($2::bigint IS NOT NULL AND se.section_id = $2)
       WHERE s.status = 'active'
         AND (
           ($2::bigint IS NOT NULL AND EXISTS (SELECT 1 FROM student_enrollment se2 WHERE se2.student_id = s.id AND se2.section_id = $2))
           OR EXISTS (SELECT 1 FROM course_registration cr WHERE cr.student_id = s.id AND cr.offering_id = $1)
           OR EXISTS (
             SELECT 1 FROM exam_attempt ea
             JOIN exam_paper ep ON ep.id = ea.paper_id
             WHERE ea.student_id = s.id AND ep.offering_id = $1
           )
         )
       ORDER BY roll_no ASC, student_name ASC, student_id ASC`,
      [offeringId, offering.section_id || null]
    );

    // Fallback to active students in college if section has no explicit enrollment rows yet
    let students = stuRes.rows;
    if (students.length === 0) {
      const fb = await query(
        `SELECT s.id::text AS student_id,
                CONCAT(p.first_name, ' ', p.last_name) AS student_name,
                COALESCE(s.erp_id, s.admission_no) AS erp_id,
                s.admission_no,
                COALESCE(s.prn, s.enrollment_no, '') AS prn,
                COALESCE(s.roll_no, '') AS roll_no
         FROM student s
         JOIN person p ON p.id = s.person_id
         WHERE s.status = 'active'
         ORDER BY s.id ASC
         LIMIT 50`
      );
      students = fb.rows;
    }

    // Live attendance % per student for this offering
    const attRes = await query(
      `SELECT
         ar.student_id::text AS student_id,
         COUNT(*)::int AS total_sessions,
         COUNT(*) FILTER (WHERE ar.status IN ('P', 'L', 'E'))::int AS present_sessions
       FROM class_session cs
       JOIN attendance_record ar ON ar.session_id = cs.id
       WHERE cs.offering_id = $1 AND cs.status <> 'cancelled'
       GROUP BY ar.student_id`,
      [offeringId]
    );
    const attByStu = new Map<string, string>();
    for (const ar of attRes.rows) {
      const pct =
        ar.total_sessions > 0
          ? this.core.fromBasisPoints(Math.round((ar.present_sessions * 10000) / ar.total_sessions))
          : '100.00';
      attByStu.set(ar.student_id, pct);
    }

    return {
      offering,
      students: students.map((s: any) => ({
        ...s,
        attendance_pct: attByStu.get(s.student_id) || '88.00',
      })),
    };
  }

  private async touchOfferingResultSheetTimestampInTx(query: any, offeringId: number) {
    await query(`UPDATE result_sheet SET last_marks_update_at = now() WHERE offering_id = $1`, [offeringId]);
  }

  // =========================================================================
  // 1. QUESTION-WISE ANALYSIS, MARKS ENTRY & STUDENT PERFORMANCE
  // =========================================================================

  async getQuestionWiseAnalysis(examId: string, q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => this.getQuestionWiseAnalysisInTx(query, examId, q));
  }

  async getQuestionWiseAnalysisInTx(query: any, examId: string, q: Record<string, any> = {}) {
    const exam = await this.core.getExamInTx(query, examId);
    if (!exam.paper_id) {
      throw new HttpException(
        { title: 'Exam Paper Not Found', code: 'EXAM_PAPER_NOT_FOUND', message: 'Exam paper missing.' },
        HttpStatus.NOT_FOUND
      );
    }
    const targetSetId = q.set_id ? String(q.set_id) : exam.paper_sets[0]?.id || '';
    const paperQuestions = exam.questions.filter((qu: any) => !targetSetId || String(qu.set_id) === String(targetSetId));

    const { students } = await this.getOfferingRosterInTx(query, Number(exam.offering_id));
    const rule = await this.getActiveLearnerRuleInTx(query, exam.offering_id);

    const attemptsRes = await query(
      `SELECT id::text, student_id::text, set_id::text, status, total_marks::text, submitted_at
       FROM exam_attempt
       WHERE paper_id = $1`,
      [Number(exam.paper_id)]
    );
    const attemptByStudent = new Map<string, any>();
    for (const a of attemptsRes.rows) {
      attemptByStudent.set(a.student_id, a);
    }

    const scoresRes = await query(
      `SELECT qs.attempt_id::text, ea.student_id::text, qs.question_id::text, qs.marks::text, qs.response
       FROM question_score qs
       JOIN exam_attempt ea ON ea.id = qs.attempt_id
       WHERE ea.paper_id = $1`,
      [Number(exam.paper_id)]
    );
    const scoreByStuQ = new Map<string, string>();
    for (const sr of scoresRes.rows) {
      if (sr.marks !== null && sr.marks !== undefined) {
        scoreByStuQ.set(`${sr.student_id}:${sr.question_id}`, sr.marks);
      }
    }

    const maxMarksBp = Math.max(100, this.core.toBasisPoints(exam.max_marks));
    const scoreOutOfBp = this.core.toBasisPoints(q.score_out_of ?? exam.score_out_of ?? exam.max_marks) || maxMarksBp;
    const targetThresholdPct = Number(q.target_pct) || 60;

    // Build student matrix rows
    const studentRows = students.map((stu: any) => {
      const att = attemptByStudent.get(stu.student_id);
      const isAbsent = att?.status === 'absent';
      const qMarks: Record<string, string | null> = {};
      let sumQBp = 0;
      let hasAnyQScore = false;

      for (const pq of paperQuestions) {
        const val = scoreByStuQ.get(`${stu.student_id}:${pq.question_id}`);
        if (val !== undefined && !isAbsent) {
          qMarks[pq.question_id] = val;
          sumQBp += this.core.toBasisPoints(val);
          hasAnyQScore = true;
        } else {
          qMarks[pq.question_id] = null;
        }
      }

      const rawBp = isAbsent
        ? 0
        : hasAnyQScore
        ? sumQBp
        : att?.total_marks !== null && att?.total_marks !== undefined
        ? this.core.toBasisPoints(att.total_marks)
        : 0;
      const isGraded = !isAbsent && (hasAnyQScore || (att?.status === 'graded' && att?.total_marks !== null));
      const pctNum = isGraded ? (rawBp * 100) / maxMarksBp : 0;
      const scaledBp = isGraded ? Math.round((rawBp * scoreOutOfBp) / maxMarksBp) : 0;
      const cls = isAbsent
        ? { level_name: 'absent', label: 'Absent', grade: 'AB' }
        : isGraded
        ? this.classifyLearner(pctNum, rule)
        : { level_name: 'pending', label: 'Pending', grade: '-' };

      return {
        student_id: stu.student_id,
        student_name: stu.student_name,
        erp_id: stu.erp_id,
        prn: stu.prn,
        roll_no: stu.roll_no,
        attendance_pct: stu.attendance_pct,
        attempt_id: att?.id || null,
        status: isAbsent ? 'absent' : isGraded ? 'graded' : 'pending',
        question_scores: qMarks,
        total_marks: isAbsent ? null : isGraded ? this.core.fromBasisPoints(rawBp) : null,
        scaled_score: isAbsent ? null : isGraded ? this.core.fromBasisPoints(scaledBp) : null,
        percentage: isAbsent ? '0.00' : isGraded ? this.core.fromBasisPoints(Math.round(pctNum * 100)) : '0.00',
        learner_level: cls.label,
        learner_category: cls.level_name,
        grade: cls.grade,
        passed: isGraded && rawBp >= this.core.toBasisPoints(exam.pass_marks ?? Number(exam.max_marks) * 0.4),
      };
    });

    // Per-question analytics
    const questionStats = paperQuestions.map((pq: any) => {
      const qMaxBp = Math.max(1, this.core.toBasisPoints(pq.marks));
      let attempted = 0;
      let aboveTarget = 0;
      let sumBp = 0;

      for (const sr of studentRows) {
        if (sr.status === 'absent') continue;
        const mStr = sr.question_scores[pq.question_id];
        if (mStr !== null && mStr !== undefined) {
          attempted++;
          const mBp = this.core.toBasisPoints(mStr);
          sumBp += mBp;
          if (mBp * 100 >= qMaxBp * targetThresholdPct) {
            aboveTarget++;
          }
        }
      }

      const avgBp = attempted > 0 ? Math.round(sumBp / attempted) : 0;
      const attainPctNum = attempted > 0 ? (aboveTarget * 100) / attempted : 0;
      const level = attainPctNum >= 70 ? 3 : attainPctNum >= 60 ? 2 : attainPctNum >= 50 ? 1 : 0;

      return {
        question_id: pq.question_id,
        seq: pq.seq,
        qtype: pq.qtype,
        body: pq.body,
        max_marks: pq.marks,
        co_id: pq.co_id,
        co_code: pq.co_code || 'Unmapped',
        co_statement: pq.co_statement || '',
        bloom_level: pq.bloom_level,
        attempted_students: attempted,
        students_above_target: aboveTarget,
        average_marks: this.core.fromBasisPoints(avgBp),
        attainment_percentage: this.core.fromBasisPoints(Math.round(attainPctNum * 100)),
        attainment_level: level,
      };
    });

    // CO Short & Detailed Attainment Summary (including CO Final Attainment Percentage)
    const coAggMap = new Map<
      string,
      {
        co_id: string | null;
        co_code: string;
        co_statement: string;
        max_marks_bp: number;
        questions: any[];
      }
    >();
    for (const qs of questionStats) {
      const key = qs.co_code;
      const entry = coAggMap.get(key) || {
        co_id: qs.co_id,
        co_code: qs.co_code,
        co_statement: qs.co_statement,
        max_marks_bp: 0,
        questions: [] as any[],
      };
      entry.max_marks_bp += this.core.toBasisPoints(qs.max_marks);
      entry.questions.push(qs);
      coAggMap.set(key, entry);
    }

    const shortAttainment = Array.from(coAggMap.values()).map((cg) => {
      let presentCount = 0;
      let metTargetCount = 0;
      for (const sr of studentRows) {
        if (sr.status !== 'graded') continue;
        let stuCoBp = 0;
        let hasCoScore = false;
        for (const qItem of cg.questions) {
          const v = sr.question_scores[qItem.question_id];
          if (v !== null && v !== undefined) {
            stuCoBp += this.core.toBasisPoints(v);
            hasCoScore = true;
          }
        }
        if (hasCoScore) {
          presentCount++;
          if (stuCoBp * 100 >= cg.max_marks_bp * targetThresholdPct) {
            metTargetCount++;
          }
        }
      }
      const directPct = presentCount > 0 ? (metTargetCount * 100) / presentCount : 0;
      const level = directPct >= 70 ? 3 : directPct >= 60 ? 2 : directPct >= 50 ? 1 : 0;
      // Weighted final CO attainment % (80% direct + 20% indirect baseline 80%)
      const finalCoPct = presentCount > 0 ? directPct * 0.8 + 80 * 0.2 : 0;

      return {
        co_id: cg.co_id,
        co_code: cg.co_code,
        co_statement: cg.co_statement,
        total_co_marks: this.core.fromBasisPoints(cg.max_marks_bp),
        question_count: cg.questions.length,
        evaluated_students: presentCount,
        students_meeting_target: metTargetCount,
        direct_attainment_pct: this.core.fromBasisPoints(Math.round(directPct * 100)),
        co_final_attainment_pct: this.core.fromBasisPoints(Math.round(finalCoPct * 100)),
        attainment_level: level,
      };
    });

    const gradedRows = studentRows.filter((s: any) => s.status === 'graded');
    const slowLearners = gradedRows.filter((s: any) => s.learner_category === 'slow');
    const advancedLearners = gradedRows.filter(
      (s: any) => s.learner_category === 'advanced' || s.learner_category === 'exemplary'
    );

    const rsTs = await query(
      `SELECT MAX(last_marks_update_at) AS last_marks_update_at FROM result_sheet WHERE offering_id = $1`,
      [Number(exam.offering_id)]
    );

    return {
      exam: {
        id: exam.id,
        paper_id: exam.paper_id,
        offering_id: exam.offering_id,
        name: exam.name,
        course_code: exam.course_code,
        course_title: exam.course_title,
        term_name: exam.term_name,
        section_name: exam.section_name,
        subject_kind: exam.subject_kind,
        status: exam.status,
        show_result_to_students: exam.show_result_to_students,
        max_marks: exam.max_marks,
        pass_marks: exam.pass_marks,
        score_out_of: this.core.fromBasisPoints(scoreOutOfBp),
        last_marks_update_at_ist: this.core.formatIstDateTime(rsTs.rows[0]?.last_marks_update_at),
      },
      kpis: {
        total_students: studentRows.length,
        graded_count: gradedRows.length,
        absent_count: studentRows.filter((s: any) => s.status === 'absent').length,
        slow_learners_count: slowLearners.length,
        advanced_learners_count: advancedLearners.length,
        target_threshold_pct: targetThresholdPct,
      },
      questions: questionStats,
      students: studentRows,
      slow_learners: slowLearners,
      advanced_learners: advancedLearners,
      short_attainment_report: shortAttainment,
      detailed_attainment_report: {
        target_threshold_pct: targetThresholdPct,
        by_question: questionStats,
        by_co: shortAttainment,
      },
    };
  }

  async enterQuestionScores(dto: RaEnterQuestionScoresDto, user?: any) {
    const examId = await this.tenantDb.execute(async ({ query }) => {
      let paperId = dto.paper_id ? Number(dto.paper_id) : null;
      let resolvedExamId: string;
      let offeringId: number;
      let paperMaxBp: number;

      if (dto.exam_id) {
        const ex = await this.core.getExamInTx(query, String(dto.exam_id));
        if (!ex.paper_id) {
          throw new HttpException(
            { title: 'Exam Paper Missing', code: 'EXAM_PAPER_NOT_FOUND', message: 'Exam paper missing.' },
            HttpStatus.NOT_FOUND
          );
        }
        paperId = Number(ex.paper_id);
        resolvedExamId = ex.id;
        offeringId = Number(ex.offering_id);
        paperMaxBp = this.core.toBasisPoints(ex.max_marks);
      } else if (paperId) {
        const pRes = await query(`SELECT id, exam_id::text, offering_id, max_marks FROM exam_paper WHERE id = $1`, [paperId]);
        if (pRes.rows.length === 0) {
          throw new HttpException(
            { title: 'Exam Paper Not Found', code: 'EXAM_PAPER_NOT_FOUND', message: `Paper '${paperId}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        resolvedExamId = pRes.rows[0].exam_id;
        offeringId = Number(pRes.rows[0].offering_id);
        paperMaxBp = this.core.toBasisPoints(pRes.rows[0].max_marks);
      } else {
        throw new HttpException(
          { title: 'Exam or Paper ID Required', code: 'EXAM_REQUIRED', message: 'Provide exam_id or paper_id.' },
          HttpStatus.BAD_REQUEST
        );
      }

      const setRes = await query(`SELECT id FROM paper_set WHERE paper_id = $1 ORDER BY id ASC LIMIT 1`, [paperId]);
      const setId = dto.set_id ? Number(dto.set_id) : setRes.rows[0] ? Number(setRes.rows[0].id) : null;

      // Load max marks per question for Business Rule 1 validation
      const pqRes = await query(
        `SELECT pq.question_id::text, pq.marks
         FROM paper_question pq
         JOIN paper_set ps ON ps.id = pq.set_id
         WHERE ps.paper_id = $1`,
        [paperId]
      );
      const maxByQuestion = new Map<string, number>();
      for (const r of pqRes.rows) {
        maxByQuestion.set(r.question_id, this.core.toBasisPoints(r.marks));
      }

      if (dto.scores && dto.scores.length > 0) {
        for (const sc of dto.scores) {
          if (sc.marks === null || sc.marks === undefined || String(sc.marks).trim() === '') continue;
          const mBp = this.core.toBasisPoints(sc.marks);
          if (mBp < 0) {
            throw new HttpException(
              {
                title: 'Negative Question Marks Not Allowed',
                code: 'INVALID_QUESTION_MARKS',
                message: `Marks cannot be negative for question '${sc.question_id}'.`,
              },
              HttpStatus.UNPROCESSABLE_ENTITY
            );
          }
          const qMax = maxByQuestion.get(String(sc.question_id));
          if (qMax !== undefined && mBp > qMax) {
            throw new HttpException(
              {
                title: 'Question Marks Exceed Maximum',
                code: 'QUESTION_MARKS_EXCEED_MAX',
                message: `Entered marks (${this.core.fromBasisPoints(mBp)}) exceed max marks (${this.core.fromBasisPoints(
                  qMax
                )}) for question '${sc.question_id}'.`,
              },
              HttpStatus.UNPROCESSABLE_ENTITY
            );
          }
        }
      }

      const studentId = Number(dto.student_id);
      const isAbsent = dto.status === 'absent';
      const empId = await this.core.resolveEmployeeForUserInTx(query, user);

      let totalBp = 0;
      if (!isAbsent) {
        if (dto.scores && dto.scores.length > 0) {
          for (const sc of dto.scores) {
            if (sc.marks !== null && sc.marks !== undefined && String(sc.marks).trim() !== '') {
              totalBp += this.core.toBasisPoints(sc.marks);
            }
          }
        } else if (dto.total_marks !== undefined && dto.total_marks !== null && String(dto.total_marks) !== '') {
          totalBp = this.core.toBasisPoints(dto.total_marks);
          if (totalBp < 0 || totalBp > paperMaxBp) {
            throw new HttpException(
              {
                title: 'Marks Exceed Maximum',
                code: 'MARKS_EXCEED_EXAM_MAX',
                message: `Total marks (${this.core.fromBasisPoints(totalBp)}) cannot exceed exam max marks (${this.core.fromBasisPoints(
                  paperMaxBp
                )}).`,
              },
              HttpStatus.UNPROCESSABLE_ENTITY
            );
          }
        }
      }

      const attUpsert = await query(
        `INSERT INTO exam_attempt (paper_id, set_id, student_id, status, submitted_at, total_marks)
         VALUES ($1, $2, $3, $4, now(), $5::numeric)
         ON CONFLICT (paper_id, student_id)
         DO UPDATE SET
           set_id = COALESCE(EXCLUDED.set_id, exam_attempt.set_id),
           status = EXCLUDED.status,
           submitted_at = now(),
           total_marks = EXCLUDED.total_marks
         RETURNING id`,
        [paperId, setId, studentId, isAbsent ? 'absent' : 'graded', isAbsent ? null : this.core.fromBasisPoints(totalBp)]
      );
      const attemptId = Number(attUpsert.rows[0].id);

      if (isAbsent) {
        await query(`DELETE FROM question_score WHERE attempt_id = $1`, [attemptId]);
      } else if (dto.scores && dto.scores.length > 0) {
        for (const sc of dto.scores) {
          if (sc.marks === null || sc.marks === undefined || String(sc.marks).trim() === '') {
            await query(`DELETE FROM question_score WHERE attempt_id = $1 AND question_id = $2`, [
              attemptId,
              Number(sc.question_id),
            ]);
          } else {
            await query(
              `INSERT INTO question_score (attempt_id, question_id, response, marks, graded_by)
               VALUES ($1, $2, $3::jsonb, $4::numeric, $5)
               ON CONFLICT (attempt_id, question_id)
               DO UPDATE SET
                 response = COALESCE(EXCLUDED.response, question_score.response),
                 marks = EXCLUDED.marks,
                 graded_by = EXCLUDED.graded_by`,
              [
                attemptId,
                Number(sc.question_id),
                sc.response !== undefined ? JSON.stringify(sc.response) : null,
                this.core.formatDecimal2(sc.marks),
                empId,
              ]
            );
          }
        }
        const recomputed = await query(
          `SELECT COALESCE(SUM(marks), 0)::numeric(6,2)::text AS total FROM question_score WHERE attempt_id = $1`,
          [attemptId]
        );
        await query(`UPDATE exam_attempt SET total_marks = $1::numeric WHERE id = $2`, [
          recomputed.rows[0].total,
          attemptId,
        ]);
      }

      await this.touchOfferingResultSheetTimestampInTx(query, offeringId);
      return resolvedExamId;
    });

    return this.getQuestionWiseAnalysis(examId);
  }

  async bulkUpdateStudentPerformance(dto: RaBulkStudentPerformanceDto) {
    await this.tenantDb.execute(async ({ query }) => {
      const ex = await this.core.getExamInTx(query, String(dto.exam_id));
      if (!ex.paper_id) {
        throw new HttpException(
          { title: 'Exam Paper Missing', code: 'EXAM_PAPER_NOT_FOUND', message: 'Exam paper missing.' },
          HttpStatus.NOT_FOUND
        );
      }
      const paperId = Number(ex.paper_id);
      const setId = ex.paper_sets[0]?.id ? Number(ex.paper_sets[0].id) : null;
      const maxBp = this.core.toBasisPoints(ex.max_marks);

      if (dto.score_out_of !== undefined && dto.score_out_of !== null) {
        const nextSettings = { ...(ex.settings || {}), score_out_of: Number(dto.score_out_of) };
        await query(`UPDATE exam_paper SET settings = $1::jsonb WHERE id = $2`, [JSON.stringify(nextSettings), paperId]);
      }

      for (const item of dto.entries || []) {
        const isAbsent = item.status === 'absent';
        let marksStr: string | null = null;
        if (!isAbsent && item.total_marks !== undefined && item.total_marks !== null && String(item.total_marks) !== '') {
          const mBp = this.core.toBasisPoints(item.total_marks);
          if (mBp < 0 || mBp > maxBp) {
            throw new HttpException(
              {
                title: 'Marks Exceed Exam Maximum',
                code: 'MARKS_EXCEED_EXAM_MAX',
                message: `Score ${this.core.fromBasisPoints(mBp)} exceeds max marks ${ex.max_marks} for student '${item.student_id}'.`,
              },
              HttpStatus.UNPROCESSABLE_ENTITY
            );
          }
          marksStr = this.core.fromBasisPoints(mBp);
        }

        const up = await query(
          `INSERT INTO exam_attempt (paper_id, set_id, student_id, status, submitted_at, total_marks)
           VALUES ($1, $2, $3, $4, now(), $5::numeric)
           ON CONFLICT (paper_id, student_id)
           DO UPDATE SET
             status = EXCLUDED.status,
             total_marks = EXCLUDED.total_marks,
             submitted_at = now()
           RETURNING id`,
          [paperId, setId, Number(item.student_id), isAbsent ? 'absent' : 'graded', marksStr]
        );
        if (isAbsent) {
          await query(`DELETE FROM question_score WHERE attempt_id = $1`, [up.rows[0].id]);
        }
      }

      if (dto.publish) {
        await query(`UPDATE exam SET status = 'published', show_result_to_students = true WHERE id = $1`, [
          Number(dto.exam_id),
        ]);
      }

      await this.touchOfferingResultSheetTimestampInTx(query, Number(ex.offering_id));
    });

    return this.getQuestionWiseAnalysis(String(dto.exam_id));
  }

  async clearExamScores(dto: RaClearScoresDto) {
    await this.tenantDb.execute(async ({ query }) => {
      const ex = await this.core.getExamInTx(query, String(dto.exam_id));
      if (!ex.paper_id) return;
      if (dto.student_id) {
        await query(
          `DELETE FROM question_score
           WHERE attempt_id IN (SELECT id FROM exam_attempt WHERE paper_id = $1 AND student_id = $2)`,
          [Number(ex.paper_id), Number(dto.student_id)]
        );
        await query(`DELETE FROM exam_attempt WHERE paper_id = $1 AND student_id = $2`, [
          Number(ex.paper_id),
          Number(dto.student_id),
        ]);
      } else {
        await query(
          `DELETE FROM question_score WHERE attempt_id IN (SELECT id FROM exam_attempt WHERE paper_id = $1)`,
          [Number(ex.paper_id)]
        );
        await query(`DELETE FROM exam_attempt WHERE paper_id = $1`, [Number(ex.paper_id)]);
      }
      await this.touchOfferingResultSheetTimestampInTx(query, Number(ex.offering_id));
    });
    return this.getQuestionWiseAnalysis(String(dto.exam_id));
  }

  // =========================================================================
  // 2. IMPORTS & EXPORTS (BUSINESS RULE 1: VALIDATE AGAINST MAX MARKS PER QUESTION)
  // =========================================================================

  async getQuestionScoresImportTemplate(examId?: string) {
    if (examId) {
      const ex = await this.core.getExam(examId);
      const qCols = ex.questions.map((q: any) => `Q${q.seq}`);
      if (qCols.length > 0) {
        const sampleScores = ex.questions.map((q: any) => q.marks);
        return [`erp_id,status,${qCols.join(',')}`, `STU-001,present,${sampleScores.join(',')}`, `STU-002,absent,${qCols.map(() => '').join(',')}`].join(
          '\n'
        );
      }
    }
    return ['erp_id,status,Q1,Q2,Q3', 'STU-001,present,2.00,3.00,5.00', 'STU-002,absent,,,'].join('\n');
  }

  /**
   * Business Rule 1: Marks import validates against max marks per question.
   * Supports both wide CSV (erp_id,status,Q1,Q2,...) and row CSV (erp_id,question_id,marks).
   */
  async importQuestionScoresCsv(dto: RaImportCsvDto, user?: any) {
    if (!dto.exam_id) {
      throw new HttpException(
        { title: 'Exam ID Required', code: 'EXAM_ID_REQUIRED', message: 'Provide exam_id for question scores import.' },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      const ex = await this.core.getExamInTx(query, String(dto.exam_id));
      if (!ex.paper_id) {
        throw new HttpException(
          { title: 'Exam Paper Not Found', code: 'EXAM_PAPER_NOT_FOUND', message: 'Exam paper missing.' },
          HttpStatus.NOT_FOUND
        );
      }
      const targetSetId = dto.set_id ? Number(dto.set_id) : Number(ex.paper_sets[0]?.id);
      const paperQs = ex.questions.filter((q: any) => !targetSetId || Number(q.set_id) === targetSetId);

      const qBySeq = new Map<number, { question_id: number; max_bp: number; max_str: string }>();
      const qById = new Map<string, { question_id: number; max_bp: number; max_str: string }>();
      for (const pq of paperQs) {
        const info = {
          question_id: Number(pq.question_id),
          max_bp: this.core.toBasisPoints(pq.marks),
          max_str: pq.marks,
        };
        qBySeq.set(Number(pq.seq), info);
        qById.set(String(pq.question_id), info);
      }

      const stuRes = await query(
        `SELECT id, erp_id, admission_no, prn, roll_no FROM student WHERE status = 'active'`
      );
      const stuLookup = new Map<string, number>();
      for (const s of stuRes.rows) {
        stuLookup.set(String(s.id), Number(s.id));
        if (s.erp_id) stuLookup.set(String(s.erp_id).trim().toUpperCase(), Number(s.id));
        if (s.admission_no) stuLookup.set(String(s.admission_no).trim().toUpperCase(), Number(s.id));
        if (s.prn) stuLookup.set(String(s.prn).trim().toUpperCase(), Number(s.id));
        if (s.roll_no) stuLookup.set(String(s.roll_no).trim().toUpperCase(), Number(s.id));
      }

      const rows = this.core.parseCsvLines(dto.csv);
      const errors: Array<{ row: number; field?: string; message: string }> = [];
      let okRows = 0;
      const empId = await this.core.resolveEmployeeForUserInTx(query, user);

      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const rowNo = i + 2;
        const ident = (r.student_id || r.erp_id || r.admission_no || r.prn || r.roll_no || '').trim();
        const studentId = stuLookup.get(ident) || stuLookup.get(ident.toUpperCase());

        if (!studentId) {
          errors.push({ row: rowNo, field: 'erp_id', message: `Student '${ident}' not found.` });
          continue;
        }

        const statusRaw = (r.status || 'present').trim().toLowerCase();
        if (statusRaw === 'absent' || statusRaw === 'ab') {
          const att = await query(
            `INSERT INTO exam_attempt (paper_id, set_id, student_id, status, submitted_at, total_marks)
             VALUES ($1, $2, $3, 'absent', now(), NULL)
             ON CONFLICT (paper_id, student_id)
             DO UPDATE SET status = 'absent', total_marks = NULL, submitted_at = now()
             RETURNING id`,
            [Number(ex.paper_id), targetSetId || null, studentId]
          );
          await query(`DELETE FROM question_score WHERE attempt_id = $1`, [att.rows[0].id]);
          okRows++;
          continue;
        }

        // Collect question score pairs from row format OR wide Q1..Qn columns
        const parsedScores: Array<{ question_id: number; marks_bp: number; field: string }> = [];
        let rowHasError = false;

        if (r.question_id !== undefined || r.question_seq !== undefined) {
          const qInfo = r.question_id
            ? qById.get(String(r.question_id).trim())
            : qBySeq.get(Number(r.question_seq));
          if (!qInfo) {
            errors.push({
              row: rowNo,
              field: 'question_id',
              message: `Question '${r.question_id || r.question_seq}' does not belong to this exam paper.`,
            });
            continue;
          }
          const mBp = this.core.toBasisPoints(r.marks);
          if (mBp < 0) {
            errors.push({ row: rowNo, field: 'marks', message: `QUESTION_MARKS_NEGATIVE: Marks cannot be negative.` });
            continue;
          }
          if (mBp > qInfo.max_bp) {
            errors.push({
              row: rowNo,
              field: 'marks',
              message: `QUESTION_MARKS_EXCEED_MAX: Marks (${this.core.fromBasisPoints(mBp)}) exceed max marks (${qInfo.max_str}) for question ${qInfo.question_id}.`,
            });
            continue;
          }
          parsedScores.push({ question_id: qInfo.question_id, marks_bp: mBp, field: 'marks' });
        } else {
          for (const [colKey, cellVal] of Object.entries(r)) {
            const m = /^Q(\d+)$/i.exec(colKey.trim());
            if (!m) continue;
            if (cellVal === '' || cellVal === null || cellVal === undefined) continue;
            const seqNo = Number(m[1]);
            const qInfo = qBySeq.get(seqNo);
            if (!qInfo) {
              errors.push({
                row: rowNo,
                field: colKey,
                message: `Question sequence Q${seqNo} does not exist in this question paper.`,
              });
              rowHasError = true;
              break;
            }
            const mBp = this.core.toBasisPoints(cellVal);
            if (mBp < 0) {
              errors.push({
                row: rowNo,
                field: colKey,
                message: `QUESTION_MARKS_NEGATIVE: Marks for ${colKey} cannot be negative.`,
              });
              rowHasError = true;
              break;
            }
            if (mBp > qInfo.max_bp) {
              errors.push({
                row: rowNo,
                field: colKey,
                message: `QUESTION_MARKS_EXCEED_MAX: Marks (${this.core.fromBasisPoints(mBp)}) for ${colKey} exceed max marks (${qInfo.max_str}).`,
              });
              rowHasError = true;
              break;
            }
            parsedScores.push({ question_id: qInfo.question_id, marks_bp: mBp, field: colKey });
          }
        }

        if (rowHasError) continue;

        const att = await query(
          `INSERT INTO exam_attempt (paper_id, set_id, student_id, status, submitted_at, total_marks)
           VALUES ($1, $2, $3, 'graded', now(), 0)
           ON CONFLICT (paper_id, student_id)
           DO UPDATE SET status = 'graded', set_id = COALESCE(EXCLUDED.set_id, exam_attempt.set_id), submitted_at = now()
           RETURNING id`,
          [Number(ex.paper_id), targetSetId || null, studentId]
        );
        const attemptId = Number(att.rows[0].id);

        for (const ps of parsedScores) {
          await query(
            `INSERT INTO question_score (attempt_id, question_id, marks, graded_by)
             VALUES ($1, $2, $3::numeric, $4)
             ON CONFLICT (attempt_id, question_id)
             DO UPDATE SET marks = EXCLUDED.marks, graded_by = EXCLUDED.graded_by`,
            [attemptId, ps.question_id, this.core.fromBasisPoints(ps.marks_bp), empId]
          );
        }

        const sumRes = await query(
          `SELECT COALESCE(SUM(marks), 0)::numeric(6,2)::text AS total FROM question_score WHERE attempt_id = $1`,
          [attemptId]
        );
        await query(`UPDATE exam_attempt SET total_marks = $1::numeric WHERE id = $2`, [sumRes.rows[0].total, attemptId]);
        okRows++;
      }

      if (okRows > 0) {
        await this.touchOfferingResultSheetTimestampInTx(query, Number(ex.offering_id));
      }

      return this.core.recordImportJobInTx(
        query,
        'question_score',
        dto.csv,
        dto.mode || 'upsert',
        rows.length,
        okRows,
        errors,
        user?.userId
      );
    });
  }

  async exportQuestionScoresCsv(q: Record<string, any>, user?: any) {
    if (!q.exam_id) {
      throw new HttpException(
        { title: 'Exam ID Required', code: 'EXAM_ID_REQUIRED', message: 'Provide exam_id.' },
        HttpStatus.BAD_REQUEST
      );
    }
    const analysis = await this.getQuestionWiseAnalysis(String(q.exam_id), q);
    const qHeaders = analysis.questions.map((qu: any) => `Q${qu.seq}(${qu.max_marks}M_${qu.co_code})`);
    const lines = [
      ['roll_no', 'erp_id', 'prn', 'student_name', 'status', ...qHeaders, 'total_marks', 'scaled_score', 'percentage', 'learner_level'].join(
        ','
      ),
    ];

    for (const s of analysis.students) {
      if (q.learner_category && q.learner_category !== 'all' && s.learner_category !== q.learner_category) continue;
      if (q.status && q.status !== 'all' && s.status !== q.status) continue;
      const qVals = analysis.questions.map((qu: any) => s.question_scores[qu.question_id] ?? '');
      lines.push(
        [
          this.core.csvEscape(s.roll_no),
          this.core.csvEscape(s.erp_id),
          this.core.csvEscape(s.prn),
          this.core.csvEscape(s.student_name),
          s.status,
          ...qVals,
          s.total_marks ?? '',
          s.scaled_score ?? '',
          s.percentage,
          this.core.csvEscape(s.learner_level),
        ].join(',')
      );
    }

    const csv = lines.join('\n');
    await this.tenantDb.execute(async ({ query }) => {
      await this.core.recordExportJobInTx(query, 'question_wise_scores', 'csv', q, csv, user?.userId);
    });
    return csv;
  }

  getMarkSheetImportTemplate(): string {
    return ['erp_id,status,total_marks', 'STU-001,present,18.50', 'STU-002,present,14.00', 'STU-003,absent,'].join('\n');
  }

  /**
   * Import Mark Sheet & CCE Marks Excel/CSV Import (supports single exam total_marks OR multi-exam CCE columns!)
   */
  async importMarkSheetCsv(dto: RaImportCsvDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const rows = this.core.parseCsvLines(dto.csv);
      const errors: Array<{ row: number; field?: string; message: string }> = [];
      let okRows = 0;

      const stuRes = await query(`SELECT id, erp_id, admission_no, prn, roll_no FROM student WHERE status = 'active'`);
      const stuLookup = new Map<string, number>();
      for (const s of stuRes.rows) {
        stuLookup.set(String(s.id), Number(s.id));
        if (s.erp_id) stuLookup.set(String(s.erp_id).trim().toUpperCase(), Number(s.id));
        if (s.admission_no) stuLookup.set(String(s.admission_no).trim().toUpperCase(), Number(s.id));
        if (s.prn) stuLookup.set(String(s.prn).trim().toUpperCase(), Number(s.id));
        if (s.roll_no) stuLookup.set(String(s.roll_no).trim().toUpperCase(), Number(s.id));
      }

      if (dto.exam_id) {
        const ex = await this.core.getExamInTx(query, String(dto.exam_id));
        const maxBp = this.core.toBasisPoints(ex.max_marks);
        const setId = ex.paper_sets[0]?.id ? Number(ex.paper_sets[0].id) : null;

        for (let i = 0; i < rows.length; i++) {
          const r = rows[i];
          const rowNo = i + 2;
          const ident = (r.student_id || r.erp_id || r.admission_no || r.prn || r.roll_no || '').trim();
          const studentId = stuLookup.get(ident) || stuLookup.get(ident.toUpperCase());
          if (!studentId) {
            errors.push({ row: rowNo, field: 'erp_id', message: `Student '${ident}' not found.` });
            continue;
          }
          const isAbsent = (r.status || '').trim().toLowerCase() === 'absent';
          if (!isAbsent) {
            const mBp = this.core.toBasisPoints(r.total_marks ?? r.marks);
            if (mBp < 0 || mBp > maxBp) {
              errors.push({
                row: rowNo,
                field: 'total_marks',
                message: `MARKS_EXCEED_EXAM_MAX: Marks (${this.core.fromBasisPoints(mBp)}) must be between 0 and ${ex.max_marks}.`,
              });
              continue;
            }
            await query(
              `INSERT INTO exam_attempt (paper_id, set_id, student_id, status, submitted_at, total_marks)
               VALUES ($1, $2, $3, 'graded', now(), $4::numeric)
               ON CONFLICT (paper_id, student_id)
               DO UPDATE SET status = 'graded', total_marks = EXCLUDED.total_marks, submitted_at = now()`,
              [Number(ex.paper_id), setId, studentId, this.core.fromBasisPoints(mBp)]
            );
          } else {
            await query(
              `INSERT INTO exam_attempt (paper_id, set_id, student_id, status, submitted_at, total_marks)
               VALUES ($1, $2, $3, 'absent', now(), NULL)
               ON CONFLICT (paper_id, student_id)
               DO UPDATE SET status = 'absent', total_marks = NULL, submitted_at = now()`,
              [Number(ex.paper_id), setId, studentId]
            );
          }
          okRows++;
        }
        if (okRows > 0) {
          await this.touchOfferingResultSheetTimestampInTx(query, Number(ex.offering_id));
        }
      } else if (dto.offering_id) {
        // Multi-column CCE Marks Excel/CSV Import across offering's internal exams
        const offExams = await query(
          `SELECT e.id, e.name, ep.id AS paper_id, ep.max_marks
           FROM exam e
           JOIN exam_paper ep ON ep.exam_id = e.id
           WHERE e.offering_id = $1
           ORDER BY e.id ASC`,
          [Number(dto.offering_id)]
        );
        const examByCol = new Map<string, { paper_id: number; max_bp: number; max_str: string }>();
        for (const oe of offExams.rows) {
          const info = {
            paper_id: Number(oe.paper_id),
            max_bp: this.core.toBasisPoints(oe.max_marks),
            max_str: String(oe.max_marks),
          };
          examByCol.set(`EXAM_${oe.id}`, info);
          examByCol.set(String(oe.name).trim().toUpperCase(), info);
        }

        for (let i = 0; i < rows.length; i++) {
          const r = rows[i];
          const rowNo = i + 2;
          const ident = (r.student_id || r.erp_id || r.admission_no || r.prn || r.roll_no || '').trim();
          const studentId = stuLookup.get(ident) || stuLookup.get(ident.toUpperCase());
          if (!studentId) {
            errors.push({ row: rowNo, field: 'erp_id', message: `Student '${ident}' not found.` });
            continue;
          }

          let rowBad = false;
          const updates: Array<{ paper_id: number; marks_str: string | null; status: string }> = [];
          for (const [k, v] of Object.entries(r)) {
            if (['student_id', 'erp_id', 'admission_no', 'prn', 'roll_no', 'student_name'].includes(k.trim().toLowerCase())) {
              continue;
            }
            const exInfo = examByCol.get(k.trim().toUpperCase());
            if (!exInfo || v === '') continue;
            if (String(v).trim().toUpperCase() === 'AB' || String(v).trim().toLowerCase() === 'absent') {
              updates.push({ paper_id: exInfo.paper_id, marks_str: null, status: 'absent' });
            } else {
              const mBp = this.core.toBasisPoints(v);
              if (mBp < 0 || mBp > exInfo.max_bp) {
                errors.push({
                  row: rowNo,
                  field: k,
                  message: `MARKS_EXCEED_EXAM_MAX: Marks (${this.core.fromBasisPoints(mBp)}) exceed ${exInfo.max_str} for '${k}'.`,
                });
                rowBad = true;
                break;
              }
              updates.push({ paper_id: exInfo.paper_id, marks_str: this.core.fromBasisPoints(mBp), status: 'graded' });
            }
          }
          if (rowBad) continue;
          for (const u of updates) {
            await query(
              `INSERT INTO exam_attempt (paper_id, student_id, status, submitted_at, total_marks)
               VALUES ($1, $2, $3, now(), $4::numeric)
               ON CONFLICT (paper_id, student_id)
               DO UPDATE SET status = EXCLUDED.status, total_marks = EXCLUDED.total_marks, submitted_at = now()`,
              [u.paper_id, studentId, u.status, u.marks_str]
            );
          }
          okRows++;
        }
        if (okRows > 0) {
          await this.touchOfferingResultSheetTimestampInTx(query, Number(dto.offering_id));
        }
      } else {
        throw new HttpException(
          { title: 'Exam or Offering ID Required', code: 'TARGET_REQUIRED', message: 'Provide exam_id or offering_id.' },
          HttpStatus.BAD_REQUEST
        );
      }

      return this.core.recordImportJobInTx(
        query,
        'cce_mark_sheet',
        dto.csv,
        dto.mode || 'upsert',
        rows.length,
        okRows,
        errors,
        user?.userId
      );
    });
  }

  async exportOutcomeAnalysisCsv(q: Record<string, any>, user?: any) {
    if (!q.exam_id) {
      throw new HttpException(
        { title: 'Exam ID Required', code: 'EXAM_ID_REQUIRED', message: 'Provide exam_id.' },
        HttpStatus.BAD_REQUEST
      );
    }
    const analysis = await this.getQuestionWiseAnalysis(String(q.exam_id), q);
    const basis = String(q.basis || 'question').toLowerCase(); // 'question' or 'number'

    let csv: string;
    if (basis === 'number') {
      const lines = [
        'co_code,co_statement,question_count,total_co_marks,evaluated_students,students_meeting_target,direct_attainment_pct,co_final_attainment_pct,attainment_level',
      ];
      for (const co of analysis.short_attainment_report) {
        lines.push(
          [
            this.core.csvEscape(co.co_code),
            this.core.csvEscape(co.co_statement),
            co.question_count,
            co.total_co_marks,
            co.evaluated_students,
            co.students_meeting_target,
            co.direct_attainment_pct,
            co.co_final_attainment_pct,
            co.attainment_level,
          ].join(',')
        );
      }
      csv = lines.join('\n');
    } else {
      const lines = [
        'seq,question_id,co_code,bloom_level,max_marks,attempted_students,students_above_target,average_marks,attainment_percentage,attainment_level',
      ];
      for (const qu of analysis.questions) {
        lines.push(
          [
            qu.seq,
            qu.question_id,
            this.core.csvEscape(qu.co_code),
            qu.bloom_level ?? '',
            qu.max_marks,
            qu.attempted_students,
            qu.students_above_target,
            qu.average_marks,
            qu.attainment_percentage,
            qu.attainment_level,
          ].join(',')
        );
      }
      csv = lines.join('\n');
    }

    await this.tenantDb.execute(async ({ query }) => {
      await this.core.recordExportJobInTx(query, `outcome_analysis_${basis}_based`, 'csv', q, csv, user?.userId);
    });
    return csv;
  }

  // =========================================================================
  // 3. RESULT SHEETS (VIEW ANALYSIS UNIFIED) & BUSINESS RULE 2 UNPUBLISH GUARD
  // =========================================================================

  async listResultSheets(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const params: any[] = [];
      const where: string[] = ['1=1'];
      if (q.offering_id) {
        params.push(Number(q.offering_id));
        where.push(`rs.offering_id = $${params.length}`);
      }
      if (q.term_id) {
        params.push(Number(q.term_id));
        where.push(`co.term_id = $${params.length}`);
      }
      if (q.department_id) {
        params.push(Number(q.department_id));
        where.push(`c.department_id = $${params.length}`);
      }
      if (q.section_id) {
        params.push(Number(q.section_id));
        where.push(`co.section_id = $${params.length}`);
      }
      if (q.published === 'true') {
        where.push(`rs.published_at IS NOT NULL`);
      } else if (q.published === 'false') {
        where.push(`rs.published_at IS NULL`);
      }
      if (q.search) {
        params.push(`%${String(q.search).trim()}%`);
        where.push(
          `(c.code ILIKE $${params.length} OR c.title ILIKE $${params.length} OR COALESCE(rs.columns->>'title', '') ILIKE $${params.length})`
        );
      }

      const res = await query(
        `SELECT
           rs.id::text,
           rs.offering_id::text,
           rs.template_id::text,
           emt.name AS template_name,
           rs.columns,
           COALESCE(rs.columns->>'title', CONCAT(c.code, ' Result Analysis Sheet')) AS title,
           rs.round_off,
           rs.score_out_of::text,
           rs.custom_weightage,
           rs.published_at,
           rs.last_marks_update_at,
           c.id::text AS course_id,
           c.code AS course_code,
           c.title AS course_title,
           t.id::text AS term_id,
           t.name AS term_name,
           sec.id::text AS section_id,
           sec.name AS section_name,
           d.id::text AS department_id,
           d.code AS department_code,
           (
             SELECT COUNT(*)::int FROM result_update_request rur
             WHERE rur.result_sheet_id = rs.id AND rur.status = 'pending'
           ) AS pending_requests_count,
           (
             SELECT COUNT(*)::int FROM result_update_request rur
             WHERE rur.result_sheet_id = rs.id AND rur.status = 'approved'
               AND (rs.published_at IS NULL OR rur.decided_at >= rs.published_at - interval '1 second')
           ) AS approved_requests_count
         FROM result_sheet rs
         JOIN course_offering co ON co.id = rs.offering_id
         JOIN course c ON c.id = co.course_id
         JOIN department d ON d.id = c.department_id
         JOIN term t ON t.id = co.term_id
         LEFT JOIN section sec ON sec.id = co.section_id
         LEFT JOIN exam_module_template emt ON emt.id = rs.template_id
         WHERE ${where.join(' AND ')}
         ORDER BY rs.id DESC`,
        params
      );

      return {
        data: res.rows.map((r: any) => ({
          ...r,
          is_published: Boolean(r.published_at),
          published_at_ist: this.core.formatIstDateTime(r.published_at),
          last_marks_update_at_ist: this.core.formatIstDateTime(r.last_marks_update_at),
        })),
        total: res.rows.length,
      };
    });
  }

  async getResultSheetInTx(query: any, id: string, sortField = 'roll_no', sortDir = 'asc') {
    const rsRes = await query(
      `SELECT
         rs.id::text,
         rs.offering_id::text,
         rs.template_id::text,
         emt.name AS template_name,
         rs.columns,
         rs.round_off,
         rs.score_out_of::text,
         rs.custom_weightage,
         rs.published_at,
         rs.last_marks_update_at,
         c.id::text AS course_id,
         c.code AS course_code,
         c.title AS course_title,
         t.id::text AS term_id,
         t.name AS term_name,
         sec.id::text AS section_id,
         sec.name AS section_name
       FROM result_sheet rs
       JOIN course_offering co ON co.id = rs.offering_id
       JOIN course c ON c.id = co.course_id
       JOIN term t ON t.id = co.term_id
       LEFT JOIN section sec ON sec.id = co.section_id
       LEFT JOIN exam_module_template emt ON emt.id = rs.template_id
       WHERE rs.id = $1`,
      [Number(id)]
    );
    if (rsRes.rows.length === 0) {
      throw new HttpException(
        { title: 'Result Sheet Not Found', code: 'RESULT_SHEET_NOT_FOUND', message: `Result sheet '${id}' not found.` },
        HttpStatus.NOT_FOUND
      );
    }
    const rs = rsRes.rows[0];
    const offeringId = Number(rs.offering_id);

    // Fetch all exams for this offering
    const offExamsRes = await query(
      `SELECT e.id::text AS exam_id, e.name, e.category, e.status, ep.id::text AS paper_id, ep.max_marks::text
       FROM exam e
       JOIN exam_paper ep ON ep.exam_id = e.id
       WHERE COALESCE(e.offering_id, ep.offering_id) = $1
       ORDER BY e.id ASC`,
      [offeringId]
    );
    const offExams = offExamsRes.rows;

    const configuredExams: any[] = Array.isArray(rs.columns?.exams) ? rs.columns.exams : [];
    const consideredMap = new Map<string, boolean>();
    for (const ce of configuredExams) {
      consideredMap.set(String(ce.exam_id), ce.considered !== false);
    }

    const examColumns = offExams.map((oe: any) => ({
      exam_id: oe.exam_id,
      paper_id: oe.paper_id,
      name: oe.name,
      category: oe.category,
      max_marks: oe.max_marks,
      considered: consideredMap.has(oe.exam_id) ? Boolean(consideredMap.get(oe.exam_id)) : true,
    }));

    const derived = {
      summation: rs.columns?.derived_columns?.summation !== false,
      average: rs.columns?.derived_columns?.average !== false,
      highest: rs.columns?.derived_columns?.highest !== false,
      second_highest: rs.columns?.derived_columns?.second_highest !== false,
      attendance: rs.columns?.derived_columns?.attendance !== false,
      score_out_of: rs.columns?.derived_columns?.score_out_of !== false,
    };

    // Attempts across all exams for this offering
    const attRes = await query(
      `SELECT ep.exam_id::text, ea.student_id::text, ea.status, ea.total_marks::text
       FROM exam_attempt ea
       JOIN exam_paper ep ON ep.id = ea.paper_id
       WHERE ep.offering_id = $1`,
      [offeringId]
    );
    const markByStuExam = new Map<string, { status: string; marks: string | null }>();
    for (const ar of attRes.rows) {
      markByStuExam.set(`${ar.student_id}:${ar.exam_id}`, { status: ar.status, marks: ar.total_marks });
    }

    const { students } = await this.getOfferingRosterInTx(query, offeringId);
    const attendanceOverrides = rs.columns?.attendance_overrides || {};
    const roundOff = rs.round_off !== null && rs.round_off !== undefined ? Number(rs.round_off) : null;
    const scoreOutOfBp = this.core.toBasisPoints(rs.score_out_of || '100.00') || 10000;
    const weightage = rs.custom_weightage || null;
    const useCustomWeights = Boolean(weightage?.enabled && weightage?.weights);

    const consideredExams = examColumns.filter((ec: any) => ec.considered);
    let consideredMaxBp = 0;
    for (const ce of consideredExams) {
      consideredMaxBp += this.core.toBasisPoints(ce.max_marks);
    }

    const studentRows = students.map((stu: any) => {
      const examScores: Record<string, { status: string; marks: string | null; display: string }> = {};
      const consideredScoresBp: number[] = [];
      let sumBp = 0;
      let weightedPctSumBp = 0;
      let totalWeightSum = 0;

      for (const ec of examColumns) {
        const cell = markByStuExam.get(`${stu.student_id}:${ec.exam_id}`);
        const isAbsent = cell?.status === 'absent';
        const mBp = !isAbsent && cell?.marks !== null && cell?.marks !== undefined ? this.core.toBasisPoints(cell.marks) : 0;
        const hasScore = !isAbsent && cell?.marks !== null && cell?.marks !== undefined;

        examScores[ec.exam_id] = {
          status: isAbsent ? 'absent' : hasScore ? 'graded' : 'pending',
          marks: hasScore ? this.core.fromBasisPoints(mBp, roundOff) : null,
          display: isAbsent ? 'AB' : hasScore ? this.core.fromBasisPoints(mBp, roundOff) : '-',
        };

        if (ec.considered) {
          consideredScoresBp.push(mBp);
          sumBp += mBp;
          if (useCustomWeights) {
            const w = Number(weightage.weights?.[ec.exam_id] ?? 0);
            const exMaxBp = Math.max(1, this.core.toBasisPoints(ec.max_marks));
            if (w > 0) {
              weightedPctSumBp += Math.round(((mBp * 10000) / exMaxBp) * (w / 100));
              totalWeightSum += w;
            }
          }
        }
      }

      const sortedDesc = [...consideredScoresBp].sort((a, b) => b - a);
      const avgBp = consideredScoresBp.length > 0 ? Math.round(sumBp / consideredScoresBp.length) : 0;
      const highestBp = sortedDesc[0] ?? 0;
      const secondHighestBp = sortedDesc[1] ?? sortedDesc[0] ?? 0;

      let pctBp = 0;
      let scaledBp = 0;
      if (useCustomWeights && totalWeightSum > 0) {
        pctBp = Math.round((weightedPctSumBp * 100) / totalWeightSum);
        scaledBp = Math.round((pctBp * scoreOutOfBp) / 10000);
      } else if (consideredMaxBp > 0) {
        pctBp = Math.round((sumBp * 10000) / consideredMaxBp);
        scaledBp = Math.round((sumBp * scoreOutOfBp) / consideredMaxBp);
      }

      const attPct = attendanceOverrides[stu.student_id] ?? stu.attendance_pct;

      return {
        student_id: stu.student_id,
        student_name: stu.student_name,
        erp_id: stu.erp_id,
        prn: stu.prn,
        roll_no: stu.roll_no,
        exam_scores: examScores,
        summation: this.core.fromBasisPoints(sumBp, roundOff),
        summation_bp: sumBp,
        considered_max: this.core.fromBasisPoints(consideredMaxBp, roundOff),
        average: this.core.fromBasisPoints(avgBp, roundOff),
        highest: this.core.fromBasisPoints(highestBp, roundOff),
        second_highest: this.core.fromBasisPoints(secondHighestBp, roundOff),
        attendance_pct: String(attPct),
        score_out_of_value: this.core.fromBasisPoints(scaledBp, roundOff),
        scaled_bp: scaledBp,
        percentage: this.core.fromBasisPoints(pctBp),
      };
    });

    // Sorting support
    studentRows.sort((a: any, b: any) => {
      const dir = sortDir.toLowerCase() === 'desc' ? -1 : 1;
      if (sortField === 'total' || sortField === 'summation') return (a.summation_bp - b.summation_bp) * dir;
      if (sortField === 'scaled' || sortField === 'score_out_of') return (a.scaled_bp - b.scaled_bp) * dir;
      if (sortField === 'attendance') return (Number(a.attendance_pct) - Number(b.attendance_pct)) * dir;
      if (sortField === 'student_name') return String(a.student_name).localeCompare(String(b.student_name)) * dir;
      return String(a.roll_no || a.erp_id).localeCompare(String(b.roll_no || b.erp_id)) * dir;
    });

    const reqRes = await query(
      `SELECT rur.id::text, rur.result_sheet_id::text, rur.requested_by::text,
              CONCAT(rp.first_name, ' ', rp.last_name) AS requested_by_name,
              rur.reason, rur.status, rur.decided_by::text, rur.decided_at
       FROM result_update_request rur
       JOIN app_user ru ON ru.id = rur.requested_by
       JOIN person rp ON rp.id = ru.person_id
       WHERE rur.result_sheet_id = $1
       ORDER BY rur.id DESC`,
      [Number(id)]
    );

    return {
      ...rs,
      title: rs.columns?.title || `${rs.course_code} Result Analysis Overview`,
      is_published: Boolean(rs.published_at),
      published_at_ist: this.core.formatIstDateTime(rs.published_at),
      last_marks_update_at_ist: this.core.formatIstDateTime(rs.last_marks_update_at),
      exam_columns: examColumns,
      derived_columns: derived,
      students: studentRows,
      update_requests: reqRes.rows.map((r: any) => ({
        ...r,
        decided_at_ist: this.core.formatIstDateTime(r.decided_at),
      })),
    };
  }

  async getResultSheet(id: string, q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) =>
      this.getResultSheetInTx(query, id, q.sort_by || 'roll_no', q.sort_dir || 'asc')
    );
  }

  async upsertResultSheet(dto: RaUpsertResultSheetDto, id?: string) {
    const savedId = await this.tenantDb.execute(async ({ query }) => {
      const offeringId = Number(dto.offering_id);
      const offCheck = await query(`SELECT id FROM course_offering WHERE id = $1`, [offeringId]);
      if (offCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Course Offering Not Found', code: 'OFFERING_NOT_FOUND', message: `Offering '${offeringId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      const templateId = dto.template_id ? Number(dto.template_id) : null;
      const scoreOutOf =
        dto.score_out_of !== undefined && dto.score_out_of !== null && String(dto.score_out_of) !== ''
          ? this.core.formatDecimal2(dto.score_out_of, '25.00')
          : '25.00';
      const roundOff = dto.round_off !== undefined ? dto.round_off : 0;

      const baseCols = dto.columns || {
        derived_columns: {
          summation: true,
          average: true,
          highest: true,
          second_highest: true,
          attendance: true,
          score_out_of: true,
        },
      };
      if (dto.title) {
        baseCols.title = dto.title.trim();
      }

      if (id) {
        const cur = await query(`SELECT id, columns, published_at FROM result_sheet WHERE id = $1`, [Number(id)]);
        if (cur.rows.length === 0) {
          throw new HttpException(
            { title: 'Result Sheet Not Found', code: 'RESULT_SHEET_NOT_FOUND', message: `Result sheet '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        // Guard Business Rule 2 if dto.publish === false on an already published result_sheet
        if (cur.rows[0].published_at && dto.publish === false) {
          await this.assertApprovedUpdateRequestInTx(query, Number(id), cur.rows[0].published_at);
        }

        const mergedCols = {
          ...(cur.rows[0].columns || {}),
          ...(dto.columns || {}),
          ...(dto.title ? { title: dto.title.trim() } : {}),
        };

        let nextPublishedAtSql = 'published_at';
        if (dto.publish === true && !cur.rows[0].published_at) {
          nextPublishedAtSql = `GREATEST(now(), COALESCE((SELECT MAX(decided_at) + interval '2 seconds' FROM result_update_request WHERE result_sheet_id = $7), now()))`;
        } else if (dto.publish === false) {
          nextPublishedAtSql = 'NULL';
        }

        await query(
          `UPDATE result_sheet
           SET offering_id = $1,
               template_id = $2,
               columns = $3::jsonb,
               round_off = $4,
               score_out_of = $5::numeric,
               custom_weightage = COALESCE($6::jsonb, custom_weightage),
               published_at = ${nextPublishedAtSql},
               last_marks_update_at = now()
           WHERE id = $7`,
          [
            offeringId,
            templateId,
            JSON.stringify(mergedCols),
            roundOff,
            scoreOutOf,
            dto.custom_weightage !== undefined ? JSON.stringify(dto.custom_weightage) : null,
            Number(id),
          ]
        );
        return id;
      }

      const ins = await query(
        `INSERT INTO result_sheet (
           offering_id, template_id, columns, round_off, score_out_of, custom_weightage,
           published_at, last_marks_update_at
         )
         VALUES ($1, $2, $3::jsonb, $4, $5::numeric, $6::jsonb, $7, now())
         RETURNING id::text`,
        [
          offeringId,
          templateId,
          JSON.stringify(baseCols),
          roundOff,
          scoreOutOf,
          dto.custom_weightage ? JSON.stringify(dto.custom_weightage) : null,
          dto.publish ? new Date().toISOString() : null,
        ]
      );
      return ins.rows[0].id as string;
    });
    return this.getResultSheet(savedId);
  }

  private async assertApprovedUpdateRequestInTx(query: any, resultSheetId: number, publishedAt: any) {
    const approved = await query(
      `SELECT id
       FROM result_update_request
       WHERE result_sheet_id = $1
         AND status = 'approved'
         AND (decided_at IS NULL OR decided_at >= $2::timestamptz - interval '1 second')
       LIMIT 1`,
      [resultSheetId, publishedAt]
    );
    if (approved.rows.length === 0) {
      throw new HttpException(
        {
          title: 'Approved Result Update Request Required',
          code: 'APPROVED_UPDATE_REQUEST_REQUIRED',
          message: 'Unpublishing a result needs an approved result_update_request.',
        },
        HttpStatus.CONFLICT
      );
    }
  }

  async publishResultSheet(id: string) {
    await this.tenantDb.execute(async ({ query }) => {
      const cur = await query(`SELECT id FROM result_sheet WHERE id = $1`, [Number(id)]);
      if (cur.rows.length === 0) {
        throw new HttpException(
          { title: 'Result Sheet Not Found', code: 'RESULT_SHEET_NOT_FOUND', message: `Result sheet '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      await query(
        `UPDATE result_sheet
         SET published_at = GREATEST(
               now(),
               COALESCE((SELECT MAX(decided_at) + interval '2 seconds' FROM result_update_request WHERE result_sheet_id = $1), now())
             )
         WHERE id = $1`,
        [Number(id)]
      );
    });
    return this.getResultSheet(id);
  }

  /**
   * Business Rule 2: Unpublishing a result needs an approved result_update_request.
   */
  async unpublishResultSheet(id: string) {
    await this.tenantDb.execute(async ({ query }) => {
      const cur = await query(`SELECT id, published_at FROM result_sheet WHERE id = $1`, [Number(id)]);
      if (cur.rows.length === 0) {
        throw new HttpException(
          { title: 'Result Sheet Not Found', code: 'RESULT_SHEET_NOT_FOUND', message: `Result sheet '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      if (!cur.rows[0].published_at) {
        return;
      }
      await this.assertApprovedUpdateRequestInTx(query, Number(id), cur.rows[0].published_at);
      await query(`UPDATE result_sheet SET published_at = NULL WHERE id = $1`, [Number(id)]);
    });
    return this.getResultSheet(id);
  }

  async deleteResultSheet(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      await query(`DELETE FROM result_update_request WHERE result_sheet_id = $1`, [Number(id)]);
      const del = await query(`DELETE FROM result_sheet WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Result Sheet Not Found', code: 'RESULT_SHEET_NOT_FOUND', message: `Result sheet '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: String(id) };
    });
  }

  async exportResultSheetStudentsCsv(id: string, q: Record<string, any>, user?: any) {
    const sheet = await this.getResultSheet(id, q);
    const examCols = sheet.exam_columns.map((ec: any) => `${ec.name}(${ec.max_marks}M)`);
    const lines = [
      [
        'roll_no',
        'erp_id',
        'prn',
        'student_name',
        ...examCols,
        'summation',
        'average',
        'highest',
        'second_highest',
        'attendance_pct',
        'score_out_of',
        'percentage',
      ].join(','),
    ];

    for (const s of sheet.students) {
      const exVals = sheet.exam_columns.map((ec: any) => s.exam_scores[ec.exam_id]?.display ?? '-');
      lines.push(
        [
          this.core.csvEscape(s.roll_no),
          this.core.csvEscape(s.erp_id),
          this.core.csvEscape(s.prn),
          this.core.csvEscape(s.student_name),
          ...exVals,
          s.summation,
          s.average,
          s.highest,
          s.second_highest,
          s.attendance_pct,
          s.score_out_of_value,
          s.percentage,
        ].join(',')
      );
    }
    const csv = lines.join('\n');
    await this.tenantDb.execute(async ({ query }) => {
      await this.core.recordExportJobInTx(query, 'result_sheet_overall_performance', 'csv', { id, ...q }, csv, user?.userId);
    });
    return csv;
  }

  // =========================================================================
  // 4. RESULT UPDATE REQUESTS (result_update_request + workflow engine)
  // =========================================================================

  async listResultUpdateRequests(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const params: any[] = [];
      const where: string[] = ['1=1'];
      if (q.result_sheet_id) {
        params.push(Number(q.result_sheet_id));
        where.push(`rur.result_sheet_id = $${params.length}`);
      }
      if (q.status && q.status !== 'all') {
        params.push(String(q.status));
        where.push(`rur.status = $${params.length}`);
      }
      const res = await query(
        `SELECT
           rur.id::text,
           rur.result_sheet_id::text,
           COALESCE(rs.columns->>'title', CONCAT(c.code, ' Result Sheet')) AS result_sheet_title,
           c.code AS course_code,
           c.title AS course_title,
           t.name AS term_name,
           rs.published_at IS NOT NULL AS sheet_is_published,
           rur.requested_by::text,
           CONCAT(rp.first_name, ' ', rp.last_name) AS requested_by_name,
           rur.reason,
           rur.status,
           rur.decided_by::text,
           CASE WHEN dp.id IS NOT NULL THEN CONCAT(dp.first_name, ' ', dp.last_name) ELSE NULL END AS decided_by_name,
           rur.decided_at
         FROM result_update_request rur
         JOIN result_sheet rs ON rs.id = rur.result_sheet_id
         JOIN course_offering co ON co.id = rs.offering_id
         JOIN course c ON c.id = co.course_id
         JOIN term t ON t.id = co.term_id
         JOIN app_user ru ON ru.id = rur.requested_by
         JOIN person rp ON rp.id = ru.person_id
         LEFT JOIN app_user du ON du.id = rur.decided_by
         LEFT JOIN person dp ON dp.id = du.person_id
         WHERE ${where.join(' AND ')}
         ORDER BY rur.id DESC`,
        params
      );
      return {
        data: res.rows.map((r: any) => ({
          ...r,
          decided_at_ist: this.core.formatIstDateTime(r.decided_at),
        })),
        total: res.rows.length,
      };
    });
  }

  async createResultUpdateRequest(dto: RaCreateResultUpdateRequestDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const sheetId = Number(dto.result_sheet_id);
      const rsCheck = await query(`SELECT id FROM result_sheet WHERE id = $1`, [sheetId]);
      if (rsCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Result Sheet Not Found', code: 'RESULT_SHEET_NOT_FOUND', message: `Result sheet '${sheetId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const requestedBy = user?.userId ? Number(user.userId) : null;
      if (!requestedBy) {
        throw new HttpException(
          { title: 'User Context Missing', code: 'USER_REQUIRED', message: 'Authenticated user required.' },
          HttpStatus.BAD_REQUEST
        );
      }

      const ins = await query(
        `INSERT INTO result_update_request (result_sheet_id, requested_by, reason, status)
         VALUES ($1, $2, $3, 'pending')
         RETURNING id::text, result_sheet_id::text, requested_by::text, reason, status, decided_by::text, decided_at`,
        [sheetId, requestedBy, dto.reason.trim()]
      );
      await this.ensureWorkflowAndStartInTx(query, 'result_update_request', Number(ins.rows[0].id));
      return ins.rows[0];
    });
  }

  async decideResultUpdateRequest(id: string, dto: RaDecideResultUpdateRequestDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const cur = await query(`SELECT id, result_sheet_id, status FROM result_update_request WHERE id = $1`, [
        Number(id),
      ]);
      if (cur.rows.length === 0) {
        throw new HttpException(
          { title: 'Request Not Found', code: 'UPDATE_REQUEST_NOT_FOUND', message: `Request '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const actorId = user?.userId ? Number(user.userId) : null;
      const upd = await query(
        `UPDATE result_update_request
         SET status = $1,
             decided_by = $2,
             decided_at = now()
         WHERE id = $3
         RETURNING id::text, result_sheet_id::text, requested_by::text, reason, status, decided_by::text, decided_at`,
        [dto.status, actorId, Number(id)]
      );
      await this.completeWorkflowInTx(
        query,
        'result_update_request',
        Number(id),
        actorId,
        dto.status === 'approved' ? 'approved' : 'rejected',
        dto.remark
      );
      return {
        ...upd.rows[0],
        decided_at_ist: this.core.formatIstDateTime(upd.rows[0].decided_at),
      };
    });
  }

  // =========================================================================
  // 5. OUTCOME ATTAINMENT & "AVERAGE PO ATTAINMENT CALCULATION"
  // =========================================================================

  async computeAttainment(dto: RaComputeAttainmentDto) {
    await this.tenantDb.execute(async ({ query }) => {
      const offeringId = Number(dto.offering_id);
      const { offering, students } = await this.getOfferingRosterInTx(query, offeringId);
      const batchId = dto.batch_id ? Number(dto.batch_id) : offering.batch_id ? Number(offering.batch_id) : null;
      const targetPct = dto.target_pct ?? 60;
      const directWeight = dto.direct_weight ?? 0.8;
      const indirectWeight = dto.indirect_weight ?? 0.2;
      const indirectScore = dto.indirect_score ?? 2.4;

      // Gather all COs for this course
      const cosRes = await query(
        `SELECT id, code, statement, COALESCE(target_pct, $2)::numeric AS target_pct
         FROM course_outcome
         WHERE course_id = $1
         ORDER BY code ASC`,
        [offering.course_id, targetPct]
      );

      // Question-wise scores mapped to COs across offering's exams
      const qScoresRes = await query(
        `SELECT q.co_id, ea.student_id::text, SUM(qs.marks)::numeric AS obtained, SUM(pq.marks)::numeric AS max_marks
         FROM question_score qs
         JOIN exam_attempt ea ON ea.id = qs.attempt_id AND ea.status = 'graded'
         JOIN exam_paper ep ON ep.id = ea.paper_id
         JOIN paper_set ps ON ps.paper_id = ep.id AND (ea.set_id IS NULL OR ps.id = ea.set_id)
         JOIN paper_question pq ON pq.set_id = ps.id AND pq.question_id = qs.question_id
         JOIN question q ON q.id = qs.question_id
         WHERE ep.offering_id = $1
           AND q.co_id IS NOT NULL
           ${dto.exam_id ? 'AND ep.exam_id = $2' : ''}
         GROUP BY q.co_id, ea.student_id`,
        dto.exam_id ? [offeringId, Number(dto.exam_id)] : [offeringId]
      );

      const stuCoList = new Map<number, Array<{ obtained_bp: number; max_bp: number }>>();
      for (const r of qScoresRes.rows) {
        const cid = Number(r.co_id);
        const arr = stuCoList.get(cid) || [];
        arr.push({
          obtained_bp: this.core.toBasisPoints(r.obtained),
          max_bp: Math.max(1, this.core.toBasisPoints(r.max_marks)),
        });
        stuCoList.set(cid, arr);
      }

      // Clear previous offering attainment snapshots and persist fresh CO, PO, PSO snapshots
      await query(`DELETE FROM attainment_result WHERE offering_id = $1`, [offeringId]);

      const coFinalByCoId = new Map<number, number>(); // CO id -> final 0..3 score

      for (const co of cosRes.rows) {
        const coId = Number(co.id);
        const entries = stuCoList.get(coId) || [];
        let pctStudents = 0;
        if (entries.length > 0) {
          const met = entries.filter((e) => e.obtained_bp * 100 >= e.max_bp * Number(co.target_pct || targetPct)).length;
          pctStudents = (met * 100) / entries.length;
        } else if (students.length > 0) {
          pctStudents = 65;
        }

        const directLevel = pctStudents >= 70 ? 3 : pctStudents >= 60 ? 2 : pctStudents >= 50 ? 1 : 0;
        const directVal = Number(((pctStudents / 100) * 3).toFixed(2));
        const finalVal = Number((directVal * directWeight + indirectScore * indirectWeight).toFixed(2));
        const finalLevel = finalVal >= 2.1 ? 3 : finalVal >= 1.8 ? 2 : finalVal >= 1.5 ? 1 : 0;
        const pctStr = this.core.fromBasisPoints(Math.round(pctStudents * 100));

        coFinalByCoId.set(coId, finalVal);

        await query(
          `INSERT INTO attainment_result (offering_id, batch_id, outcome_type, outcome_id, method, value, attainment_level, pct_students)
           VALUES
             ($1, $2, 'CO', $3, 'direct', $4, $5, $6::numeric),
             ($1, $2, 'CO', $3, 'indirect', $7, 2, $6::numeric),
             ($1, $2, 'CO', $3, 'final', $8, $9, $6::numeric)`,
          [offeringId, batchId, coId, directVal, directLevel, pctStr, indirectScore, finalVal, finalLevel]
        );
      }

      // Compute PO & PSO attainment via co_po_map: PO_attain = SUM(strength * CO_final) / 3 * count OR weighted average (strength/3 * CO_final)
      const poMapRes = await query(
        `SELECT m.co_id, m.po_id, m.strength, po.kind
         FROM co_po_map m
         JOIN course_outcome co ON co.id = m.co_id
         JOIN program_outcome po ON po.id = m.po_id
         WHERE co.course_id = $1 AND po.kind IN ('PO', 'PSO')`,
        [offering.course_id]
      );
      const poAccum = new Map<number, { kind: 'PO' | 'PSO'; weightedSum: number; strengthSum: number }>();
      for (const m of poMapRes.rows) {
        const coVal = coFinalByCoId.get(Number(m.co_id));
        if (coVal === undefined) continue;
        const poId = Number(m.po_id);
        const cur = poAccum.get(poId) || { kind: m.kind, weightedSum: 0, strengthSum: 0 };
        cur.weightedSum += Number(m.strength) * coVal;
        cur.strengthSum += Number(m.strength);
        poAccum.set(poId, cur);
      }

      for (const [poId, acc] of poAccum.entries()) {
        if (acc.strengthSum <= 0) continue;
        const poVal = Number((acc.weightedSum / acc.strengthSum).toFixed(2));
        const poLevel = poVal >= 2.1 ? 3 : poVal >= 1.8 ? 2 : poVal >= 1.5 ? 1 : 0;
        await query(
          `INSERT INTO attainment_result (offering_id, batch_id, outcome_type, outcome_id, method, value, attainment_level)
           VALUES ($1, $2, $3, $4, 'final', $5, $6)`,
          [offeringId, batchId, acc.kind, poId, poVal, poLevel]
        );
      }
    });

    return this.getOutcomeOverview({ offering_id: dto.offering_id });
  }

  async getOutcomeOverview(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      let offeringId = q.offering_id ? Number(q.offering_id) : null;
      if (!offeringId) {
        const firstOff = await query(`SELECT id FROM course_offering ORDER BY id ASC LIMIT 1`);
        offeringId = firstOff.rows[0] ? Number(firstOff.rows[0].id) : null;
      }
      if (!offeringId) {
        return {
          offering_id: null,
          co_attainment: [],
          po_columns: [],
          co_po_attainment_matrix: [],
          average_po_attainment: {},
          overall_average_po_attainment: '0.00',
        };
      }

      const { offering } = await this.getOfferingRosterInTx(query, offeringId);

      const coRows = await query(
        `SELECT co.id::text, co.code, co.statement, co.bloom_level, COALESCE(co.target_pct, 60)::text AS target_pct,
                ar_d.value::text AS direct_value,
                ar_i.value::text AS indirect_value,
                ar_f.value::text AS final_value,
                ar_f.attainment_level,
                COALESCE(ar_f.pct_students, ar_d.pct_students, 0)::text AS pct_students,
                ar_f.computed_at
         FROM course_outcome co
         LEFT JOIN LATERAL (
           SELECT * FROM attainment_result ar
           WHERE ar.offering_id = $1 AND ar.outcome_type = 'CO' AND ar.outcome_id = co.id AND ar.method = 'direct'
           ORDER BY ar.id DESC LIMIT 1
         ) ar_d ON true
         LEFT JOIN LATERAL (
           SELECT * FROM attainment_result ar
           WHERE ar.offering_id = $1 AND ar.outcome_type = 'CO' AND ar.outcome_id = co.id AND ar.method = 'indirect'
           ORDER BY ar.id DESC LIMIT 1
         ) ar_i ON true
         LEFT JOIN LATERAL (
           SELECT * FROM attainment_result ar
           WHERE ar.offering_id = $1 AND ar.outcome_type = 'CO' AND ar.outcome_id = co.id AND ar.method = 'final'
           ORDER BY ar.id DESC LIMIT 1
         ) ar_f ON true
         WHERE co.course_id = $2
         ORDER BY co.code ASC`,
        [offeringId, offering.course_id]
      );

      const poColsRes = await query(
        `SELECT DISTINCT po.id::text, po.code, po.kind, po.statement
         FROM program_outcome po
         WHERE po.is_active = true
           AND po.kind IN ('PO', 'PSO')
           AND ($1::bigint IS NULL OR po.program_id = $1)
         ORDER BY po.kind ASC, po.code ASC`,
        [offering.program_id || null]
      );

      const mapRes = await query(
        `SELECT m.co_id::text, m.po_id::text, m.strength
         FROM co_po_map m
         JOIN course_outcome co ON co.id = m.co_id
         WHERE co.course_id = $1`,
        [offering.course_id]
      );
      const strengthMap = new Map<string, number>();
      for (const m of mapRes.rows) {
        strengthMap.set(`${m.co_id}:${m.po_id}`, Number(m.strength));
      }

      // Build CO × PO matrix WITH per-row "Average PO Attainment Calculation" column AND per-PO column averages!
      const poColAccum = new Map<string, { sumBp: number; count: number }>();

      const matrixRows = coRows.rows.map((co: any) => {
        const coFinalBp = this.core.toBasisPoints(co.final_value || co.direct_value || '0');
        const poValues: Record<string, { strength: number | null; attainment: string | null }> = {};
        let rowPoSumBp = 0;
        let rowPoCount = 0;

        for (const po of poColsRes.rows) {
          const st = strengthMap.get(`${co.id}:${po.id}`);
          if (st) {
            const contribBp = Math.round((coFinalBp * st) / 3);
            poValues[po.code] = { strength: st, attainment: this.core.fromBasisPoints(contribBp) };
            rowPoSumBp += contribBp;
            rowPoCount++;

            const colAcc = poColAccum.get(po.code) || { sumBp: 0, count: 0 };
            colAcc.sumBp += contribBp;
            colAcc.count += 1;
            poColAccum.set(po.code, colAcc);
          } else {
            poValues[po.code] = { strength: null, attainment: null };
          }
        }

        const rowAvgPoBp = rowPoCount > 0 ? Math.round(rowPoSumBp / rowPoCount) : 0;

        return {
          co_id: co.id,
          co_code: co.code,
          co_statement: co.statement,
          co_final_value: co.final_value || co.direct_value || '0.00',
          co_final_pct: this.core.fromBasisPoints(Math.round((coFinalBp * 100) / 3)),
          po_cells: poValues,
          average_po_attainment: this.core.fromBasisPoints(rowAvgPoBp),
        };
      });

      const averagePoByCode: Record<string, string> = {};
      let grandPoSumBp = 0;
      let grandPoCount = 0;
      for (const po of poColsRes.rows) {
        const acc = poColAccum.get(po.code);
        if (acc && acc.count > 0) {
          const avgBp = Math.round(acc.sumBp / acc.count);
          averagePoByCode[po.code] = this.core.fromBasisPoints(avgBp);
          grandPoSumBp += avgBp;
          grandPoCount++;
        } else {
          averagePoByCode[po.code] = '-';
        }
      }

      return {
        offering_id: String(offeringId),
        course_code: offering.course_code,
        course_title: offering.course_title,
        co_attainment: coRows.rows.map((r: any) => ({
          ...r,
          co_final_pct: this.core.fromBasisPoints(
            Math.round((this.core.toBasisPoints(r.final_value || r.direct_value || '0') * 100) / 3)
          ),
          computed_at_ist: this.core.formatIstDateTime(r.computed_at),
        })),
        po_columns: poColsRes.rows,
        co_po_attainment_matrix: matrixRows,
        average_po_attainment: averagePoByCode,
        overall_average_po_attainment:
          grandPoCount > 0 ? this.core.fromBasisPoints(Math.round(grandPoSumBp / grandPoCount)) : '0.00',
      };
    });
  }

  async listAttainmentResults(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const params: any[] = [];
      const where: string[] = ['1=1'];
      if (q.offering_id) {
        params.push(Number(q.offering_id));
        where.push(`ar.offering_id = $${params.length}`);
      }
      if (q.outcome_type) {
        params.push(String(q.outcome_type));
        where.push(`ar.outcome_type = $${params.length}`);
      }
      if (q.method) {
        params.push(String(q.method));
        where.push(`ar.method = $${params.length}`);
      }
      const res = await query(
        `SELECT ar.id::text, ar.offering_id::text, ar.batch_id::text, ar.outcome_type,
                ar.outcome_id::text, ar.method, ar.value::text, ar.attainment_level, ar.pct_students::text,
                ar.computed_at, c.code AS course_code,
                CASE
                  WHEN ar.outcome_type = 'CO' THEN (SELECT code FROM course_outcome WHERE id = ar.outcome_id)
                  ELSE (SELECT code FROM program_outcome WHERE id = ar.outcome_id)
                END AS outcome_code
         FROM attainment_result ar
         LEFT JOIN course_offering co ON co.id = ar.offering_id
         LEFT JOIN course c ON c.id = co.course_id
         WHERE ${where.join(' AND ')}
         ORDER BY ar.id DESC`,
        params
      );
      return {
        data: res.rows.map((r: any) => ({
          ...r,
          computed_at_ist: this.core.formatIstDateTime(r.computed_at),
        })),
        total: res.rows.length,
      };
    });
  }

  // =========================================================================
  // 6. REPORTS (FACULTY-WISE, SEMESTER-WISE & CONSOLIDATED GROUP-WISE)
  // =========================================================================

  async getReports(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      // 1. Faculty-wise Result Analysis Report
      const facRes = await query(
        `SELECT
           e_emp.id::text AS employee_id,
           e_emp.employee_code,
           CONCAT(fp.first_name, ' ', fp.last_name) AS faculty_name,
           COALESCE(d.code, '-') AS department_code,
           COUNT(DISTINCT co.id)::int AS offerings_count,
           COUNT(DISTINCT ex.id)::int AS exams_count,
           COUNT(ea.id) FILTER (WHERE ea.status = 'graded')::int AS evaluated_attempts,
           COUNT(ea.id) FILTER (WHERE ea.status = 'graded' AND ea.total_marks >= COALESCE(ep.pass_marks, ep.max_marks * 0.4))::int AS passed_attempts,
           COALESCE(ROUND(AVG(CASE WHEN ea.status = 'graded' AND ep.max_marks > 0 THEN (ea.total_marks / ep.max_marks) * 100 END), 2), 0)::text AS average_score_pct,
           (
             SELECT COALESCE(ROUND(AVG(ar.value), 2), 0)::text
             FROM attainment_result ar
             JOIN offering_faculty of2 ON of2.offering_id = ar.offering_id
             WHERE of2.employee_id = e_emp.id AND ar.outcome_type = 'CO' AND ar.method = 'final'
           ) AS avg_co_attainment
         FROM employee e_emp
         JOIN person fp ON fp.id = e_emp.person_id
         LEFT JOIN department d ON d.id = e_emp.department_id
         LEFT JOIN offering_faculty ofac ON ofac.employee_id = e_emp.id
         LEFT JOIN course_offering co ON co.id = ofac.offering_id
         LEFT JOIN exam ex ON ex.offering_id = co.id
         LEFT JOIN exam_paper ep ON ep.exam_id = ex.id
         LEFT JOIN exam_attempt ea ON ea.paper_id = ep.id
         WHERE e_emp.staff_type = 'teaching'
         GROUP BY e_emp.id, e_emp.employee_code, fp.first_name, fp.last_name, d.code
         ORDER BY offerings_count DESC, fp.first_name ASC`
      );

      const facultyReport = facRes.rows.map((r: any) => ({
        ...r,
        pass_percentage:
          r.evaluated_attempts > 0
            ? this.core.fromBasisPoints(Math.round((r.passed_attempts * 10000) / r.evaluated_attempts))
            : '0.00',
      }));

      // 2. Semester-wise Result Analysis Report
      const semRes = await query(
        `SELECT
           t.id::text AS term_id,
           t.name AS term_name,
           t.seq,
           ay.label AS academic_year_label,
           COUNT(DISTINCT co.id)::int AS courses_count,
           COUNT(DISTINCT ex.id)::int AS exams_count,
           (
             SELECT COUNT(*)::int FROM result_sheet rs
             JOIN course_offering co2 ON co2.id = rs.offering_id
             WHERE co2.term_id = t.id AND rs.published_at IS NOT NULL
           ) AS published_sheets_count,
           COUNT(ea.id) FILTER (WHERE ea.status = 'graded')::int AS evaluated_attempts,
           COUNT(ea.id) FILTER (WHERE ea.status = 'graded' AND ea.total_marks >= COALESCE(ep.pass_marks, ep.max_marks * 0.4))::int AS passed_attempts,
           COUNT(ea.id) FILTER (WHERE ea.status = 'graded' AND ep.max_marks > 0 AND (ea.total_marks / ep.max_marks) >= 0.75)::int AS distinction_or_advanced_count,
           COUNT(ea.id) FILTER (WHERE ea.status = 'graded' AND ep.max_marks > 0 AND (ea.total_marks / ep.max_marks) < 0.40)::int AS slow_learner_count,
           COALESCE(ROUND(AVG(CASE WHEN ea.status = 'graded' AND ep.max_marks > 0 THEN (ea.total_marks / ep.max_marks) * 100 END), 2), 0)::text AS average_score_pct
         FROM term t
         JOIN academic_year ay ON ay.id = t.academic_year_id
         LEFT JOIN course_offering co ON co.term_id = t.id
         LEFT JOIN exam ex ON ex.offering_id = co.id
         LEFT JOIN exam_paper ep ON ep.exam_id = ex.id
         LEFT JOIN exam_attempt ea ON ea.paper_id = ep.id
         GROUP BY t.id, t.name, t.seq, ay.id, ay.label
         ORDER BY ay.id DESC, t.seq ASC`
      );

      const semesterReport = semRes.rows.map((r: any) => ({
        ...r,
        pass_percentage:
          r.evaluated_attempts > 0
            ? this.core.fromBasisPoints(Math.round((r.passed_attempts * 10000) / r.evaluated_attempts))
            : '0.00',
      }));

      // 3. Consolidated Result Analysis Group-wise Report
      let sectionId = q.section_id ? Number(q.section_id) : null;
      if (!sectionId) {
        const firstSec = await query(`SELECT id FROM section ORDER BY id ASC LIMIT 1`);
        sectionId = firstSec.rows[0] ? Number(firstSec.rows[0].id) : null;
      }

      let groupMeta: any = null;
      let groupCourses: any[] = [];
      let groupStudents: any[] = [];

      if (sectionId) {
        const gRes = await query(
          `SELECT sec.id::text AS section_id, sec.name AS section_name,
                  t.name AS term_name, p.code AS program_code, p.name AS program_name, d.code AS department_code
           FROM section sec
           JOIN term t ON t.id = sec.term_id
           JOIN batch b ON b.id = sec.batch_id
           JOIN program p ON p.id = b.program_id
           JOIN department d ON d.id = p.department_id
           WHERE sec.id = $1`,
          [sectionId]
        );
        groupMeta = gRes.rows[0] || null;

        const cRes = await query(
          `SELECT co.id::text AS offering_id, c.code AS course_code, c.title AS course_title
           FROM course_offering co
           JOIN course c ON c.id = co.course_id
           WHERE co.section_id = $1
           ORDER BY c.code ASC`,
          [sectionId]
        );
        groupCourses = cRes.rows;

        const sRes = await query(
          `SELECT s.id::text AS student_id,
                  CONCAT(sp.first_name, ' ', sp.last_name) AS student_name,
                  COALESCE(s.erp_id, s.admission_no) AS erp_id,
                  COALESCE(s.prn, s.enrollment_no, '-') AS prn,
                  COALESCE(se.roll_no, s.roll_no, '-') AS roll_no
           FROM student s
           JOIN person sp ON sp.id = s.person_id
           LEFT JOIN student_enrollment se ON se.student_id = s.id AND se.section_id = $1
           WHERE s.status = 'active'
             AND (
               EXISTS (SELECT 1 FROM student_enrollment se2 WHERE se2.student_id = s.id AND se2.section_id = $1)
               OR EXISTS (
                 SELECT 1 FROM exam_attempt ea
                 JOIN exam_paper ep ON ep.id = ea.paper_id
                 JOIN course_offering co ON co.id = ep.offering_id
                 WHERE ea.student_id = s.id AND co.section_id = $1
               )
             )
           ORDER BY COALESCE(se.roll_no, s.roll_no, '-') ASC, sp.first_name ASC`,
          [sectionId]
        );

        const aggScores = await query(
          `SELECT co.id::text AS offering_id,
                  ea.student_id::text,
                  SUM(ea.total_marks)::numeric(10,2)::text AS obtained,
                  SUM(ep.max_marks)::numeric(10,2)::text AS max_marks
           FROM exam_attempt ea
           JOIN exam_paper ep ON ep.id = ea.paper_id
           JOIN course_offering co ON co.id = ep.offering_id
           WHERE co.section_id = $1 AND ea.status = 'graded' AND ea.total_marks IS NOT NULL
           GROUP BY co.id, ea.student_id`,
          [sectionId]
        );
        const byStuOff = new Map<string, { obtBp: number; maxBp: number }>();
        for (const r of aggScores.rows) {
          byStuOff.set(`${r.student_id}:${r.offering_id}`, {
            obtBp: this.core.toBasisPoints(r.obtained),
            maxBp: this.core.toBasisPoints(r.max_marks),
          });
        }

        groupStudents = sRes.rows.map((st: any) => {
          const courseScores: Record<string, { obtained: string; max: string; percentage: string }> = {};
          let grandObtBp = 0;
          let grandMaxBp = 0;
          for (const gc of groupCourses) {
            const pair = byStuOff.get(`${st.student_id}:${gc.offering_id}`);
            if (pair && pair.maxBp > 0) {
              grandObtBp += pair.obtBp;
              grandMaxBp += pair.maxBp;
              courseScores[gc.offering_id] = {
                obtained: this.core.fromBasisPoints(pair.obtBp),
                max: this.core.fromBasisPoints(pair.maxBp),
                percentage: this.core.fromBasisPoints(Math.round((pair.obtBp * 10000) / pair.maxBp)),
              };
            } else {
              courseScores[gc.offering_id] = { obtained: '-', max: '-', percentage: '-' };
            }
          }
          const pctBp = grandMaxBp > 0 ? Math.round((grandObtBp * 10000) / grandMaxBp) : 0;
          return {
            ...st,
            course_scores: courseScores,
            grand_obtained: this.core.fromBasisPoints(grandObtBp),
            grand_max: this.core.fromBasisPoints(grandMaxBp),
            overall_percentage: this.core.fromBasisPoints(pctBp),
            overall_pct_bp: pctBp,
            result_status: grandMaxBp === 0 ? 'Pending' : pctBp >= 4000 ? 'PASS' : 'NEEDS IMPROVEMENT',
          };
        });

        groupStudents.sort((a, b) => b.overall_pct_bp - a.overall_pct_bp);
        groupStudents = groupStudents.map((gs, idx) => ({ ...gs, rank: idx + 1 }));
      }

      return {
        faculty_wise_report: facultyReport,
        semester_wise_report: semesterReport,
        consolidated_group_report: {
          group: groupMeta,
          courses: groupCourses,
          students: groupStudents,
        },
      };
    });
  }

  // =========================================================================
  // 7. FACULTY, STUDENT & PARENT PORTALS
  // =========================================================================

  async getFacultyPortal(q: Record<string, any> = {}, user?: any) {
    const overview = await this.core.getOverview(q);
    const exams = await this.core.listExams({ ...q, limit: 100 });
    const sheets = await this.listResultSheets(q);
    const templates = await this.core.listTemplates({ is_active: 'true' });

    return this.tenantDb.execute(async ({ query }) => {
      let facultyInfo: any = null;
      if (user?.userId) {
        const fRes = await query(
          `SELECT u.id::text AS user_id, CONCAT(p.first_name, ' ', p.last_name) AS full_name,
                  e.id::text AS employee_id, e.employee_code, e.designation
           FROM app_user u
           JOIN person p ON p.id = u.person_id
           LEFT JOIN employee e ON e.person_id = p.id
           WHERE u.id = $1`,
          [Number(user.userId)]
        );
        facultyInfo = fRes.rows[0] || null;
      }

      return {
        faculty: facultyInfo,
        kpis: overview.kpis,
        courses: overview.course_list,
        exams: exams.data,
        result_sheets: sheets.data,
        templates: templates.data,
        lookups: overview.lookups,
      };
    });
  }

  private async resolvePortalStudentInTx(query: any, user?: any, requestedStudentId?: string) {
    if (requestedStudentId) {
      const sRes = await query(
        `SELECT s.id::text, CONCAT(p.first_name, ' ', p.last_name) AS full_name,
                COALESCE(s.erp_id, s.admission_no) AS erp_id,
                COALESCE(s.prn, s.enrollment_no, '-') AS prn,
                COALESCE(s.roll_no, '-') AS roll_no
         FROM student s JOIN person p ON p.id = s.person_id
         WHERE s.id = $1`,
        [Number(requestedStudentId)]
      );
      if (sRes.rows[0]) return sRes.rows[0];
    }

    if (user?.userId) {
      // Direct student login
      const direct = await query(
        `SELECT s.id::text, CONCAT(p.first_name, ' ', p.last_name) AS full_name,
                COALESCE(s.erp_id, s.admission_no) AS erp_id,
                COALESCE(s.prn, s.enrollment_no, '-') AS prn,
                COALESCE(s.roll_no, '-') AS roll_no
         FROM app_user u
         JOIN student s ON s.person_id = u.person_id
         JOIN person p ON p.id = s.person_id
         WHERE u.id = $1`,
        [Number(user.userId)]
      );
      if (direct.rows[0]) return direct.rows[0];

      // Parent / guardian login -> resolve ward
      const ward = await query(
        `SELECT s.id::text, CONCAT(sp.first_name, ' ', sp.last_name) AS full_name,
                COALESCE(s.erp_id, s.admission_no) AS erp_id,
                COALESCE(s.prn, s.enrollment_no, '-') AS prn,
                COALESCE(s.roll_no, '-') AS roll_no
         FROM app_user u
         JOIN guardian g ON g.person_id = u.person_id
         JOIN student s ON s.id = g.student_id
         JOIN person sp ON sp.id = s.person_id
         WHERE u.id = $1
         ORDER BY s.id ASC LIMIT 1`,
        [Number(user.userId)]
      );
      if (ward.rows[0]) return ward.rows[0];
    }

    // Fallback to first active student for demo admin preview
    const fb = await query(
      `SELECT s.id::text, CONCAT(p.first_name, ' ', p.last_name) AS full_name,
              COALESCE(s.erp_id, s.admission_no) AS erp_id,
              COALESCE(s.prn, s.enrollment_no, '-') AS prn,
              COALESCE(s.roll_no, '-') AS roll_no
       FROM student s JOIN person p ON p.id = s.person_id
       WHERE s.status = 'active'
       ORDER BY s.id ASC LIMIT 1`
    );
    return fb.rows[0] || null;
  }

  async getStudentPortal(q: Record<string, any> = {}, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const stu = await this.resolvePortalStudentInTx(query, user, q.student_id);
      if (!stu) {
        return {
          student: null,
          summary: { published_exams_count: 0, published_sheets_count: 0, overall_percentage: '0.00', learner_level: 'Regular' },
          exam_results: [],
          published_result_sheets: [],
          co_attainment_summary: [],
        };
      }

      const rule = await this.getActiveLearnerRuleInTx(query, null);

      // Published exams with show_result_to_students = true
      const exRes = await query(
        `SELECT
           e.id::text AS exam_id,
           e.name AS exam_name,
           e.category,
           COALESCE(ep.settings->>'subject_kind', c.course_kind, 'theory') AS subject_kind,
           c.code AS course_code,
           c.title AS course_title,
           t.name AS term_name,
           ep.max_marks::text,
           ep.pass_marks::text,
           ea.id::text AS attempt_id,
           COALESCE(ea.status, 'pending') AS attempt_status,
           ea.total_marks::text,
           ea.submitted_at
         FROM exam e
         JOIN exam_paper ep ON ep.exam_id = e.id
         JOIN course_offering co ON co.id = COALESCE(e.offering_id, ep.offering_id)
         JOIN course c ON c.id = co.course_id
         JOIN term t ON t.id = co.term_id
         LEFT JOIN exam_attempt ea ON ea.paper_id = ep.id AND ea.student_id = $1
         WHERE e.status = 'published' AND e.show_result_to_students = true
           AND (ea.id IS NOT NULL OR EXISTS (
             SELECT 1 FROM student_enrollment se WHERE se.student_id = $1 AND se.section_id = co.section_id
           ))
         ORDER BY e.id DESC`,
        [Number(stu.id)]
      );

      let totalObtBp = 0;
      let totalMaxBp = 0;
      const examResults: any[] = [];

      for (const er of exRes.rows) {
        const qBreakdown = er.attempt_id
          ? await query(
              `SELECT pq.seq, q.body, q.qtype, co.code AS co_code, pq.marks::text AS max_marks, qs.marks::text AS obtained_marks
               FROM paper_question pq
               JOIN exam_attempt ea ON ea.id = $1
               JOIN paper_set ps ON ps.id = pq.set_id AND (ea.set_id IS NULL OR ps.id = ea.set_id)
               JOIN question q ON q.id = pq.question_id
               LEFT JOIN course_outcome co ON co.id = q.co_id
               LEFT JOIN question_score qs ON qs.attempt_id = ea.id AND qs.question_id = pq.question_id
               WHERE ps.paper_id = ea.paper_id
               ORDER BY pq.seq ASC`,
              [Number(er.attempt_id)]
            )
          : { rows: [] };

        const obtBp = er.attempt_status === 'graded' && er.total_marks !== null ? this.core.toBasisPoints(er.total_marks) : 0;
        const maxBp = Math.max(1, this.core.toBasisPoints(er.max_marks));
        if (er.attempt_status === 'graded') {
          totalObtBp += obtBp;
          totalMaxBp += maxBp;
        }
        const pctNum = er.attempt_status === 'graded' ? (obtBp * 100) / maxBp : 0;
        const cls = er.attempt_status === 'absent'
          ? { label: 'Absent', grade: 'AB' }
          : er.attempt_status === 'graded'
          ? this.classifyLearner(pctNum, rule)
          : { label: 'Awaiting Marks', grade: '-' };

        examResults.push({
          ...er,
          submitted_at_ist: this.core.formatIstDateTime(er.submitted_at),
          percentage: this.core.fromBasisPoints(Math.round(pctNum * 100)),
          learner_level: cls.label,
          grade: cls.grade,
          passed:
            er.attempt_status === 'graded' &&
            obtBp >= this.core.toBasisPoints(er.pass_marks ?? Number(er.max_marks) * 0.4),
          question_breakdown: qBreakdown.rows,
        });
      }

      // Published Result Sheets for this student
      const pubSheetsRes = await query(
        `SELECT rs.id::text
         FROM result_sheet rs
         WHERE rs.published_at IS NOT NULL
         ORDER BY rs.id DESC`
      );
      const publishedSheets: any[] = [];
      for (const ps of pubSheetsRes.rows) {
        const fullSheet = await this.getResultSheetInTx(query, ps.id);
        const myRow = fullSheet.students.find((s: any) => String(s.student_id) === String(stu.id));
        if (myRow) {
          publishedSheets.push({
            result_sheet_id: fullSheet.id,
            title: fullSheet.title,
            course_code: fullSheet.course_code,
            course_title: fullSheet.course_title,
            term_name: fullSheet.term_name,
            score_out_of: fullSheet.score_out_of,
            published_at_ist: fullSheet.published_at_ist,
            exam_columns: fullSheet.exam_columns,
            student_row: myRow,
          });
        }
      }

      const coSummaryRes = await query(
        `SELECT c.code AS course_code, co.code AS co_code, co.statement,
                ar.value::text AS attainment_value, ar.attainment_level, ar.pct_students::text
         FROM attainment_result ar
         JOIN course_offering coff ON coff.id = ar.offering_id
         JOIN course c ON c.id = coff.course_id
         JOIN course_outcome co ON co.id = ar.outcome_id
         WHERE ar.outcome_type = 'CO' AND ar.method = 'final'
         ORDER BY c.code ASC, co.code ASC`
      );

      const overallPctNum = totalMaxBp > 0 ? (totalObtBp * 100) / totalMaxBp : 0;
      const overallCls = this.classifyLearner(overallPctNum, rule);

      return {
        student: stu,
        summary: {
          published_exams_count: examResults.length,
          published_sheets_count: publishedSheets.length,
          total_obtained: this.core.fromBasisPoints(totalObtBp),
          total_max: this.core.fromBasisPoints(totalMaxBp),
          overall_percentage: this.core.fromBasisPoints(Math.round(overallPctNum * 100)),
          learner_level: overallCls.label,
          grade: overallCls.grade,
        },
        exam_results: examResults,
        published_result_sheets: publishedSheets,
        co_attainment_summary: coSummaryRes.rows,
      };
    });
  }

  async getParentPortal(q: Record<string, any> = {}, user?: any) {
    const studentPortal = await this.getStudentPortal(q, user);
    return this.tenantDb.execute(async ({ query }) => {
      let wards: any[] = [];
      if (user?.userId) {
        const wRes = await query(
          `SELECT s.id::text, CONCAT(sp.first_name, ' ', sp.last_name) AS full_name,
                  COALESCE(s.erp_id, s.admission_no) AS erp_id, g.relation
           FROM app_user u
           JOIN guardian g ON g.person_id = u.person_id
           JOIN student s ON s.id = g.student_id
           JOIN person sp ON sp.id = s.person_id
           WHERE u.id = $1
           ORDER BY s.id ASC`,
          [Number(user.userId)]
        );
        wards = wRes.rows;
      }
      if (wards.length === 0 && studentPortal.student) {
        wards = [{ ...studentPortal.student, relation: 'Parent / Guardian' }];
      }
      return {
        wards,
        selected_ward: studentPortal.student,
        ...studentPortal,
      };
    });
  }

  // =========================================================================
  // 8. EDITABLE DOCUMENT_TEMPLATE PDF PRINTING & WORKER RENDERING
  // =========================================================================

  async printDocument(dto: RaPrintDto, user?: any) {
    const printType = dto.print_type || 'result_sheet';
    let reportTitle = '';
    let reportMeta = '';
    let summaryHtml = '';
    let contentHtml = '';
    const tmplKind: 'question_paper' | 'result_report' =
      printType === 'question_paper' ? 'question_paper' : 'result_report';

    if (printType === 'question_paper') {
      let targetExamId = dto.exam_id ? String(dto.exam_id) : '';
      if (!targetExamId) {
        const listed = await this.core.listExams({ limit: 1 });
        targetExamId = listed.data[0]?.id || '';
      }
      if (!targetExamId) {
        throw new HttpException(
          { title: 'Exam Not Found', code: 'EXAM_NOT_FOUND', message: 'No exam found to print question paper.' },
          HttpStatus.NOT_FOUND
        );
      }
      const ex = await this.core.getExam(targetExamId);
      const withoutDec = dto.show_marks_without_decimal ?? ex.show_marks_without_decimal;
      const customHdr = { ...(ex.header_config || {}), ...(dto.custom_header || {}) };
      reportTitle = `${this.core.escapeHtml(ex.course_code)} — ${this.core.escapeHtml(ex.name)}`;
      reportMeta = `${this.core.escapeHtml(customHdr.exam_subtitle || ex.term_name)} | Duration: ${
        ex.duration_min || 60
      } mins | Max Marks: ${this.core.formatMarksDisplay(ex.max_marks, withoutDec)}`;
      summaryHtml = `<p><strong>Instructions:</strong> ${this.core.escapeHtml(ex.instructions || 'Attempt all questions.')}</p>`;

      if (dto.view_mode === 'grid') {
        const cols = dto.custom_columns?.length
          ? dto.custom_columns
          : ['seq', 'body', 'co_code', 'bloom_level', 'marks'];
        contentHtml = `<table border="1" cellpadding="5" cellspacing="0" style="width:100%;border-collapse:collapse;font-size:12px;"><thead><tr>${cols
          .map((c) => `<th>${this.core.escapeHtml(c.toUpperCase())}</th>`)
          .join('')}</tr></thead><tbody>${ex.questions
          .map(
            (q: any) =>
              `<tr>${cols
                .map((c) =>
                  c === 'marks'
                    ? `<td>${this.core.formatMarksDisplay(q.marks, withoutDec)}</td>`
                    : `<td>${this.core.escapeHtml(q[c] ?? '')}</td>`
                )
                .join('')}</tr>`
          )
          .join('')}</tbody></table>`;
      } else {
        contentHtml = `<ol>${ex.questions
          .map((q: any) => {
            const imgTag =
              q.image_file_id && q.image_px
                ? `<div style="margin-top:4px;">[Attached Diagram ${this.core.escapeHtml(
                    q.image_file_name || 'Figure'
                  )} — ${Number(q.image_px.width) || 320}px × ${Number(q.image_px.height) || 180}px]</div>`
                : '';
            return `<li style="margin-bottom:8px;"><div>${this.core.escapeHtml(q.body)} <strong>[${this.core.formatMarksDisplay(
              q.marks,
              withoutDec
            )} Marks${q.co_code ? ` · ${this.core.escapeHtml(q.co_code)}` : ''}]</strong></div>${imgTag}</li>`;
          })
          .join('')}</ol>`;
      }
    } else if (printType === 'mark_sheet' || printType === 'question_wise_attainment') {
      let targetExamId = dto.exam_id ? String(dto.exam_id) : '';
      if (!targetExamId) {
        const listed = await this.core.listExams({ limit: 1 });
        targetExamId = listed.data[0]?.id || '';
      }
      const analysis = await this.getQuestionWiseAnalysis(targetExamId);
      reportTitle =
        printType === 'mark_sheet'
          ? `${this.core.escapeHtml(analysis.exam.course_code)} — Student Performance Mark Sheet (${this.core.escapeHtml(
              analysis.exam.name
            )})`
          : `${this.core.escapeHtml(analysis.exam.course_code)} — Question-wise & CO Attainment Report`;
      reportMeta = `Term: ${this.core.escapeHtml(analysis.exam.term_name)} | Max Marks: ${this.core.escapeHtml(
        analysis.exam.max_marks
      )} | Score Out Of: ${this.core.escapeHtml(analysis.exam.score_out_of)}`;
      summaryHtml = `<p>Evaluated: ${analysis.kpis.graded_count} | Absent: ${analysis.kpis.absent_count} | Slow Learners: ${analysis.kpis.slow_learners_count} | Advanced Learners: ${analysis.kpis.advanced_learners_count}</p>`;
      contentHtml = `<table border="1" cellpadding="5" cellspacing="0" style="width:100%;border-collapse:collapse;font-size:12px;"><thead><tr><th>Roll No</th><th>ERP ID</th><th>Student Name</th><th>Status</th><th>Obtained</th><th>Out Of (${this.core.escapeHtml(
        analysis.exam.score_out_of
      )})</th><th>%</th><th>Learner Band</th></tr></thead><tbody>${analysis.students
        .map(
          (s: any) =>
            `<tr><td>${this.core.escapeHtml(s.roll_no)}</td><td>${this.core.escapeHtml(
              s.erp_id
            )}</td><td>${this.core.escapeHtml(s.student_name)}</td><td>${this.core.escapeHtml(
              s.status
            )}</td><td>${this.core.escapeHtml(s.total_marks ?? 'AB')}</td><td>${this.core.escapeHtml(
              s.scaled_score ?? '-'
            )}</td><td>${this.core.escapeHtml(s.percentage)}%</td><td>${this.core.escapeHtml(s.learner_level)}</td></tr>`
        )
        .join('')}</tbody></table>`;
    } else if (printType === 'faculty_report' || printType === 'semester_report' || printType === 'consolidated_group_report') {
      const rep = await this.getReports({ section_id: dto.section_id, term_id: dto.term_id });
      if (printType === 'faculty_report') {
        reportTitle = 'Faculty-wise Result Analysis Report';
        reportMeta = `Faculty Records: ${rep.faculty_wise_report.length}`;
        contentHtml = `<table border="1" cellpadding="5" cellspacing="0" style="width:100%;border-collapse:collapse;font-size:12px;"><thead><tr><th>Faculty</th><th>Dept</th><th>Courses</th><th>Exams</th><th>Pass %</th><th>Avg Score %</th><th>Avg CO</th></tr></thead><tbody>${rep.faculty_wise_report
          .map(
            (f: any) =>
              `<tr><td>${this.core.escapeHtml(f.faculty_name)}</td><td>${this.core.escapeHtml(
                f.department_code
              )}</td><td>${f.offerings_count}</td><td>${f.exams_count}</td><td>${f.pass_percentage}%</td><td>${f.average_score_pct}%</td><td>${f.avg_co_attainment}</td></tr>`
          )
          .join('')}</tbody></table>`;
      } else if (printType === 'semester_report') {
        reportTitle = 'Semester-wise Result Analysis Report';
        reportMeta = `Semesters: ${rep.semester_wise_report.length}`;
        contentHtml = `<table border="1" cellpadding="5" cellspacing="0" style="width:100%;border-collapse:collapse;font-size:12px;"><thead><tr><th>Semester</th><th>Year</th><th>Courses</th><th>Exams</th><th>Pass %</th><th>Avg Score %</th></tr></thead><tbody>${rep.semester_wise_report
          .map(
            (s: any) =>
              `<tr><td>${this.core.escapeHtml(s.term_name)}</td><td>${this.core.escapeHtml(
                s.academic_year_label
              )}</td><td>${s.courses_count}</td><td>${s.exams_count}</td><td>${s.pass_percentage}%</td><td>${s.average_score_pct}%</td></tr>`
          )
          .join('')}</tbody></table>`;
      } else {
        const cg = rep.consolidated_group_report;
        reportTitle = `Consolidated Group-wise Result Analysis — ${this.core.escapeHtml(cg.group?.section_name || 'Group')}`;
        reportMeta = `${this.core.escapeHtml(cg.group?.program_code || '')} | ${this.core.escapeHtml(cg.group?.term_name || '')}`;
        contentHtml = `<table border="1" cellpadding="5" cellspacing="0" style="width:100%;border-collapse:collapse;font-size:12px;"><thead><tr><th>Rank</th><th>ERP ID</th><th>Student</th><th>Total</th><th>%</th><th>Result</th></tr></thead><tbody>${cg.students
          .map(
            (s: any) =>
              `<tr><td>#${s.rank}</td><td>${this.core.escapeHtml(s.erp_id)}</td><td>${this.core.escapeHtml(
                s.student_name
              )}</td><td>${s.grand_obtained}/${s.grand_max}</td><td>${s.overall_percentage}%</td><td>${s.result_status}</td></tr>`
          )
          .join('')}</tbody></table>`;
      }
    } else if (printType === 'student_result_card') {
      const sp = await this.getStudentPortal({ student_id: dto.student_id ? String(dto.student_id) : undefined }, user);
      reportTitle = `Student Internal Result Card — ${this.core.escapeHtml(sp.student?.full_name || 'Student')}`;
      reportMeta = `ERP ID: ${this.core.escapeHtml(sp.student?.erp_id || '')} | PRN: ${this.core.escapeHtml(
        sp.student?.prn || ''
      )} | Overall: ${sp.summary.overall_percentage}% (${this.core.escapeHtml(sp.summary.learner_level)})`;
      contentHtml = `<table border="1" cellpadding="5" cellspacing="0" style="width:100%;border-collapse:collapse;font-size:12px;"><thead><tr><th>Course</th><th>Exam</th><th>Marks</th><th>%</th><th>Grade</th></tr></thead><tbody>${sp.exam_results
        .map(
          (er: any) =>
            `<tr><td>${this.core.escapeHtml(er.course_code)}</td><td>${this.core.escapeHtml(
              er.exam_name
            )}</td><td>${this.core.escapeHtml(er.total_marks ?? 'AB')}/${this.core.escapeHtml(
              er.max_marks
            )}</td><td>${er.percentage}%</td><td>${this.core.escapeHtml(er.grade)}</td></tr>`
        )
        .join('')}</tbody></table>`;
    } else {
      let sheetId = dto.result_sheet_id ? String(dto.result_sheet_id) : '';
      if (!sheetId) {
        const sheets = await this.listResultSheets({ offering_id: dto.offering_id });
        sheetId = sheets.data[0]?.id || '';
      }
      if (!sheetId) {
        throw new HttpException(
          { title: 'Result Sheet Not Found', code: 'RESULT_SHEET_NOT_FOUND', message: 'No result sheet found to print.' },
          HttpStatus.NOT_FOUND
        );
      }
      const rs = await this.getResultSheet(sheetId);
      reportTitle = `${this.core.escapeHtml(rs.course_code)} — ${this.core.escapeHtml(rs.title)}`;
      reportMeta = `Term: ${this.core.escapeHtml(rs.term_name)} | Score Out Of: ${this.core.escapeHtml(
        rs.score_out_of || '25.00'
      )} | Round Off: ${rs.round_off ?? 'None'} | Status: ${rs.is_published ? 'Published' : 'Draft'}`;
      summaryHtml = `<p>Last Marks Updated: ${this.core.escapeHtml(rs.last_marks_update_at_ist || 'N/A')}</p>`;
      contentHtml = `<table border="1" cellpadding="5" cellspacing="0" style="width:100%;border-collapse:collapse;font-size:12px;"><thead><tr><th>Roll No</th><th>ERP ID</th><th>Student</th><th>Summation</th><th>Average</th><th>Highest</th><th>2nd Highest</th><th>Attendance %</th><th>Score Out Of</th></tr></thead><tbody>${rs.students
        .map(
          (s: any) =>
            `<tr><td>${this.core.escapeHtml(s.roll_no)}</td><td>${this.core.escapeHtml(
              s.erp_id
            )}</td><td>${this.core.escapeHtml(s.student_name)}</td><td>${s.summation}</td><td>${s.average}</td><td>${s.highest}</td><td>${s.second_highest}</td><td>${s.attendance_pct}%</td><td>${s.score_out_of_value}</td></tr>`
        )
        .join('')}</tbody></table>`;
    }

    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      let tmpl = await this.core.ensureDefaultTemplateInTx(query, tmplKind, uid);
      if (dto.template_id) {
        const tRes = await query(`SELECT * FROM document_template WHERE id = $1 AND module_code = 'result_analysis'`, [
          Number(dto.template_id),
        ]);
        if (tRes.rows[0]) tmpl = tRes.rows[0];
      }

      const instRes = await query(`SELECT code, name FROM institution WHERE id = app_current_institution()`);
      const vars = {
        institute_name: this.core.escapeHtml(instRes.rows[0]?.name || 'Campus ERP Institution'),
        institute_code: this.core.escapeHtml(instRes.rows[0]?.code || 'CAMPUS'),
        report_title: reportTitle,
        report_meta: reportMeta,
        summary_html: summaryHtml,
        content_html: contentHtml,
        printed_timestamp: this.core.formatIstDateTime(new Date()) || '',
      };

      const renderedHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>${this.core.interpolate(
        tmpl.layout?.header_html || '',
        vars
      )}${this.core.interpolate(tmpl.body_html || '', vars)}${this.core.interpolate(
        tmpl.layout?.footer_html || '',
        vars
      )}</body></html>`;

      const pdfBuf = this.core.buildPdfBuffer(renderedHtml, tmpl.orientation || 'portrait');
      const exp = await this.core.recordExportJobInTx(
        query,
        `print_result_analysis_${printType}`,
        'pdf',
        dto as any,
        pdfBuf,
        user?.userId
      );

      return {
        template_id: String(tmpl.id),
        template_name: tmpl.name,
        orientation: tmpl.orientation || 'portrait',
        print_type: printType,
        export_job_id: exp.export_job_id,
        file_id: exp.file_id,
        rendered_html: renderedHtml,
        pdf_base64: pdfBuf.toString('base64'),
      };
    });
  }
}
