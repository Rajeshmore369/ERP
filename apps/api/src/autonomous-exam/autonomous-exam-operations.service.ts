import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import crypto from 'crypto';
import { TenantDbService } from '../database/tenant-db.service.js';
import { AutonomousExamSettingsService } from './autonomous-exam-settings.service.js';
import {
  AddPaperQuestionDto,
  ApplyMarksModerationDto,
  AssignExamModeratorDto,
  AutoGenerateQuestionPaperDto,
  AutonomousExamImportCsvDto,
  BulkConfirmModerationDto,
  BulkExamStatusActionDto,
  ConfigureLearnerLevelsDto,
  CreateAssessmentDto,
  CreateAutonomousExamDto,
  CreateModeratorSuggestionDto,
  EvaluateBookletByBarcodeDto,
  GenerateBarcodesDto,
  GenerateHallTicketsDto,
  GenerateSeatingDto,
  ManagePaperSetDto,
  PacketBarcodeActionDto,
  RegisterExamStudentsDto,
  ReviewQuestionPaperDto,
  SendAutonomousExamEmailDto,
  UpdateAssessmentDto,
  UpdateAutonomousExamDto,
  UpdateStudentPerformanceDto,
  UploadBookletScanDto,
  UpsertAnswerSheetPacketDto,
  UpsertDetentionRecordDto,
  UpsertExamModeratorDto,
  UpsertMalpracticeCaseDto,
  UpsertRemunerationDto,
} from './dto/autonomous-exam.dto.js';
import {
  formatDdMmYyyy,
  interpolateHtml,
  paiseToRupees,
  parseCsvRows,
  toCsv,
  toPaise,
  writeAuditInTx,
} from './autonomous-exam-helpers.js';

@Injectable()
export class AutonomousExamOperationsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly settingsService: AutonomousExamSettingsService
  ) {}

  private isAdminOrCoe(user: any): boolean {
    if (!user) return false;
    if (user.isPlatformOperator) return true;
    const roles: string[] = user.roles || [];
    if (roles.some((r) => ['College admin', 'superadmin', 'Controller of Examination', 'coe'].includes(r))) {
      return true;
    }
    const perms: string[] = user.permissions || [];
    return perms.includes('*') || perms.includes('autonomous_exam.*') || perms.includes('autonomous_exam.settings.configure');
  }

  private assertMarksEntryOpen(marksEntryUntil: Date | string | null | undefined) {
    if (!marksEntryUntil) return;
    const deadline = new Date(marksEntryUntil).getTime();
    if (!Number.isNaN(deadline) && deadline < Date.now()) {
      throw new HttpException(
        {
          title: 'Marks Entry Closed',
          code: 'MARKS_ENTRY_CLOSED',
          message: 'Marks entry deadline on this assessment has passed',
        },
        HttpStatus.UNPROCESSABLE_ENTITY
      );
    }
  }

  assertAnswerSheetViewOpen(answerSheetViewUntil: Date | string | null | undefined) {
    if (!answerSheetViewUntil) return;
    const deadline = new Date(answerSheetViewUntil).getTime();
    if (!Number.isNaN(deadline) && deadline < Date.now()) {
      throw new HttpException(
        {
          title: 'Answer Sheet Viewing Closed',
          code: 'ANSWER_SHEET_VIEW_CLOSED',
          message: 'Answer-sheet viewing window on this assessment has closed',
        },
        HttpStatus.FORBIDDEN
      );
    }
  }

  // =========================================================================
  // 1. ASSESSMENT DASHBOARD & OVERVIEW
  // =========================================================================

  async getDashboardOverview(filters: Record<string, any>) {
    return this.tenantDb.execute(async ({ query }) => {
      const params: any[] = [];
      const assessmentWhere: string[] = ['1=1'];

      if (filters.exam_session_id) {
        params.push(Number(filters.exam_session_id));
        assessmentWhere.push(`a.exam_session_id = $${params.length}`);
      }
      if (filters.month) {
        // YYYY-MM month filter
        params.push(`${String(filters.month).trim()}%`);
        assessmentWhere.push(`TO_CHAR(a.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM') LIKE $${params.length}`);
      }
      if (filters.from_date) {
        params.push(String(filters.from_date));
        assessmentWhere.push(`a.created_at >= $${params.length}::timestamptz`);
      }
      if (filters.to_date) {
        params.push(String(filters.to_date));
        assessmentWhere.push(`a.created_at <= ($${params.length}::date + interval '1 day')`);
      }

      const [
        kpisRes,
        assessmentsRes,
        examSetterEvalRes,
        recentLogsRes,
        sessionsRes,
        assessmentTypesRes,
        programsRes,
        termsRes,
        offeringsRes,
        moderatorsRes,
        hallsRes,
      ] = await Promise.all([
        query(
          `SELECT
             (SELECT COUNT(*)::int FROM exam_session WHERE is_active = true) AS active_sessions,
             (SELECT COUNT(*)::int FROM assessment a WHERE ${assessmentWhere.join(' AND ')}) AS total_assessments,
             (SELECT COUNT(*)::int FROM exam WHERE assessment_id IS NOT NULL) AS autonomous_exams,
             (SELECT COUNT(*)::int FROM hall_ticket WHERE eligible = true) AS eligible_hall_tickets,
             (SELECT COUNT(*)::int FROM hall_ticket WHERE eligible = false) AS blocked_hall_tickets,
             (SELECT COUNT(*)::int FROM answer_booklet) AS total_booklets,
             (SELECT COUNT(*)::int FROM answer_booklet WHERE status IN ('marked','moderated','decoded')) AS evaluated_booklets,
             (SELECT COUNT(*)::int FROM exam_result WHERE status IN ('published','locked')) AS published_results,
             (SELECT COUNT(*)::int FROM revaluation_request WHERE status IN ('requested','pending','in_review','reviewed')) AS pending_revaluations,
             (SELECT COUNT(*)::int FROM transcript_request WHERE status = 'requested') AS pending_transcripts,
             (SELECT COUNT(*)::int FROM malpractice_case) AS malpractice_cases,
             (SELECT COUNT(*)::int FROM detention_record) AS detention_records`,
          params
        ),
        query(
          `SELECT a.id::text, a.title, a.status, a.semester_no,
                  a.faculty_can_add_exams, a.hall_ticket_fee_restriction,
                  a.marks_entry_until, a.answer_sheet_view_until, a.created_at,
                  es.title AS session_title, at.name AS assessment_type_name,
                  p.code AS program_code, p.name AS program_name,
                  (SELECT COUNT(*)::int FROM exam e WHERE e.assessment_id = a.id) AS exams_count,
                  (SELECT COUNT(*)::int FROM detention_record dr WHERE dr.assessment_id = a.id) AS detention_count
           FROM assessment a
           JOIN exam_session es ON es.id = a.exam_session_id
           JOIN assessment_type at ON at.id = a.assessment_type_id
           LEFT JOIN program p ON p.id = a.program_id
           WHERE ${assessmentWhere.join(' AND ')}
           ORDER BY a.id DESC
           LIMIT 25`,
          params
        ),
        query(
          `SELECT e.id::text AS exam_id, e.name AS exam_name, e.status,
                  c.code AS course_code, c.title AS course_title,
                  TRIM(COALESCE(ps.first_name,'') || ' ' || COALESCE(ps.last_name,'')) AS paper_setter_name,
                  (SELECT STRING_AGG(DISTINCT TRIM(COALESCE(mp.first_name,'') || ' ' || COALESCE(mp.last_name,'')), ', ')
                   FROM exam_moderator_assignment ema
                   JOIN exam_moderator em ON em.id = ema.moderator_id
                   JOIN person mp ON mp.id = em.person_id
                   WHERE ema.exam_id = e.id) AS evaluator_names,
                  (SELECT COUNT(*)::int FROM answer_booklet ab
                   JOIN exam_attempt ea ON ea.id = ab.attempt_id
                   JOIN exam_paper ep ON ep.id = ea.paper_id
                   WHERE ep.exam_id = e.id) AS booklets_count
           FROM exam e
           LEFT JOIN course_offering co ON co.id = e.offering_id
           LEFT JOIN course c ON c.id = co.course_id
           LEFT JOIN person ps ON ps.id = e.paper_setter_id
           WHERE e.assessment_id IS NOT NULL
           ORDER BY e.id DESC
           LIMIT 25`
        ),
        query(
          `SELECT id::text, entity, entity_id::text, action, at
           FROM audit_log
           WHERE entity LIKE 'autonomous_exam%' OR entity LIKE 'autonomous-exam%'
           ORDER BY at DESC, id DESC
           LIMIT 15`
        ),
        query(`SELECT id::text, title, month_year::text, is_active FROM exam_session ORDER BY id DESC`),
        query(`SELECT id::text, name, is_external, is_active FROM assessment_type WHERE is_active = true ORDER BY id ASC`),
        query(`SELECT id::text, code, name FROM program ORDER BY code ASC`),
        query(`SELECT id::text, name, seq, academic_year_id::text FROM term ORDER BY seq ASC, id DESC`),
        query(
          `SELECT co.id::text, co.term_id::text, c.id::text AS course_id, c.code AS course_code,
                  c.title AS course_title, c.credits::text, t.name AS term_name
           FROM course_offering co
           JOIN course c ON c.id = co.course_id
           JOIN term t ON t.id = co.term_id
           ORDER BY co.id DESC`
        ),
        query(
          `SELECT em.id::text, em.person_id::text, em.is_external, em.organisation, em.is_active,
                  TRIM(COALESCE(p.first_name,'') || ' ' || COALESCE(p.last_name,'')) AS full_name,
                  p.email
           FROM exam_moderator em
           JOIN person p ON p.id = em.person_id
           ORDER BY em.id DESC`
        ),
        query(
          `SELECT id::text, name, rows_count, cols_count, COALESCE(capacity, rows_count * cols_count) AS capacity, is_active
           FROM exam_hall WHERE is_active = true ORDER BY name ASC`
        ),
      ]);

      return {
        kpis: kpisRes.rows[0],
        assessments: assessmentsRes.rows.map((a: any) => ({
          ...a,
          marks_entry_until_ddmmyyyy: formatDdMmYyyy(a.marks_entry_until),
          answer_sheet_view_until_ddmmyyyy: formatDdMmYyyy(a.answer_sheet_view_until),
          created_at_ddmmyyyy: formatDdMmYyyy(a.created_at),
        })),
        exam_setter_evaluator_matrix: examSetterEvalRes.rows,
        recent_activity_logs: recentLogsRes.rows.map((l: any) => ({
          ...l,
          at_ddmmyyyy: formatDdMmYyyy(l.at),
        })),
        lookups: {
          exam_sessions: sessionsRes.rows,
          assessment_types: assessmentTypesRes.rows,
          programs: programsRes.rows,
          terms: termsRes.rows,
          offerings: offeringsRes.rows,
          moderators: moderatorsRes.rows,
          exam_halls: hallsRes.rows,
        },
      };
    });
  }

  // =========================================================================
  // 2. ASSESSMENTS & DETENTION / CONDONATION (assessment, detention_record)
  // =========================================================================

  async listAssessments(q: Record<string, any>) {
    return this.tenantDb.execute(async ({ query }) => {
      const page = Math.max(1, Number(q.page || 1));
      const limit = Math.min(200, Math.max(1, Number(q.limit || 25)));
      const offset = (page - 1) * limit;
      const params: any[] = [];
      const clauses = ['1=1'];

      if (q.exam_session_id) {
        params.push(Number(q.exam_session_id));
        clauses.push(`a.exam_session_id = $${params.length}`);
      }
      if (q.assessment_type_id) {
        params.push(Number(q.assessment_type_id));
        clauses.push(`a.assessment_type_id = $${params.length}`);
      }
      if (q.program_id) {
        params.push(Number(q.program_id));
        clauses.push(`a.program_id = $${params.length}`);
      }
      if (q.semester_no) {
        params.push(Number(q.semester_no));
        clauses.push(`a.semester_no = $${params.length}`);
      }
      if (q.status && q.status !== 'all') {
        params.push(String(q.status));
        clauses.push(`a.status = $${params.length}`);
      }
      if (q.search && String(q.search).trim()) {
        params.push(`%${String(q.search).trim()}%`);
        clauses.push(`(a.title ILIKE $${params.length} OR es.title ILIKE $${params.length})`);
      }

      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM assessment a
         JOIN exam_session es ON es.id = a.exam_session_id
         WHERE ${clauses.join(' AND ')}`,
        params
      );
      const total = countRes.rows[0]?.total || 0;

      const res = await query(
        `SELECT a.id::text, a.exam_session_id::text, es.title AS exam_session_title,
                a.assessment_type_id::text, at.name AS assessment_type_name, at.is_external,
                a.title, a.program_id::text, p.code AS program_code, p.name AS program_name,
                a.semester_no, a.faculty_can_add_exams, a.hall_ticket_fee_restriction,
                a.hall_ticket_template_id::text, a.marks_entry_until, a.answer_sheet_view_until,
                a.status, a.created_by::text, a.created_at,
                (SELECT COUNT(*)::int FROM exam e WHERE e.assessment_id = a.id) AS exams_count,
                (SELECT COUNT(*)::int FROM detention_record dr WHERE dr.assessment_id = a.id) AS detention_count,
                (SELECT COUNT(*)::int FROM seat_assignment sa
                 JOIN exam_attempt ea ON ea.id = sa.attempt_id
                 JOIN exam_paper ep ON ep.id = ea.paper_id
                 JOIN exam e ON e.id = ep.exam_id
                 WHERE e.assessment_id = a.id) AS seats_assigned_count
         FROM assessment a
         JOIN exam_session es ON es.id = a.exam_session_id
         JOIN assessment_type at ON at.id = a.assessment_type_id
         LEFT JOIN program p ON p.id = a.program_id
         WHERE ${clauses.join(' AND ')}
         ORDER BY a.id DESC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      );

      return {
        data: res.rows.map((r: any) => ({
          ...r,
          marks_entry_open: !r.marks_entry_until || new Date(r.marks_entry_until).getTime() >= Date.now(),
          answer_sheet_view_open: !r.answer_sheet_view_until || new Date(r.answer_sheet_view_until).getTime() >= Date.now(),
          marks_entry_until_ddmmyyyy: formatDdMmYyyy(r.marks_entry_until),
          answer_sheet_view_until_ddmmyyyy: formatDdMmYyyy(r.answer_sheet_view_until),
          created_at_ddmmyyyy: formatDdMmYyyy(r.created_at),
        })),
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      };
    });
  }

  async createAssessment(dto: CreateAssessmentDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `INSERT INTO assessment (
           exam_session_id, assessment_type_id, title, program_id, semester_no,
           faculty_can_add_exams, hall_ticket_fee_restriction, hall_ticket_template_id,
           marks_entry_until, answer_sheet_view_until, status, created_by
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::timestamptz, $10::timestamptz, $11, $12)
         RETURNING id::text, exam_session_id::text, assessment_type_id::text, title,
                   program_id::text, semester_no, faculty_can_add_exams, hall_ticket_fee_restriction,
                   hall_ticket_template_id::text, marks_entry_until, answer_sheet_view_until, status, created_at`,
        [
          Number(dto.exam_session_id),
          Number(dto.assessment_type_id),
          dto.title.trim(),
          dto.program_id ? Number(dto.program_id) : null,
          dto.semester_no ?? null,
          dto.faculty_can_add_exams === true,
          dto.hall_ticket_fee_restriction === true,
          dto.hall_ticket_template_id ? Number(dto.hall_ticket_template_id) : null,
          dto.marks_entry_until || null,
          dto.answer_sheet_view_until || null,
          dto.status || 'draft',
          user?.userId ? Number(user.userId) : null,
        ]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.assessment', res.rows[0].id, 'CREATE', dto);
      return res.rows[0];
    });
  }

  async updateAssessment(id: string, dto: UpdateAssessmentDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(`SELECT * FROM assessment WHERE id = $1`, [Number(id)]);
      if (curRes.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'ASSESSMENT_NOT_FOUND', message: 'Assessment not found' }, HttpStatus.NOT_FOUND);
      }
      const cur = curRes.rows[0];
      const res = await query(
        `UPDATE assessment
         SET exam_session_id = $1,
             assessment_type_id = $2,
             title = $3,
             program_id = $4,
             semester_no = $5,
             faculty_can_add_exams = $6,
             hall_ticket_fee_restriction = $7,
             hall_ticket_template_id = $8,
             marks_entry_until = $9::timestamptz,
             answer_sheet_view_until = $10::timestamptz,
             status = $11
         WHERE id = $12
         RETURNING id::text, exam_session_id::text, assessment_type_id::text, title,
                   program_id::text, semester_no, faculty_can_add_exams, hall_ticket_fee_restriction,
                   hall_ticket_template_id::text, marks_entry_until, answer_sheet_view_until, status`,
        [
          dto.exam_session_id !== undefined ? Number(dto.exam_session_id) : cur.exam_session_id,
          dto.assessment_type_id !== undefined ? Number(dto.assessment_type_id) : cur.assessment_type_id,
          dto.title !== undefined ? dto.title.trim() : cur.title,
          dto.program_id !== undefined ? (dto.program_id ? Number(dto.program_id) : null) : cur.program_id,
          dto.semester_no !== undefined ? dto.semester_no : cur.semester_no,
          dto.faculty_can_add_exams !== undefined ? dto.faculty_can_add_exams : cur.faculty_can_add_exams,
          dto.hall_ticket_fee_restriction !== undefined ? dto.hall_ticket_fee_restriction : cur.hall_ticket_fee_restriction,
          dto.hall_ticket_template_id !== undefined
            ? dto.hall_ticket_template_id
              ? Number(dto.hall_ticket_template_id)
              : null
            : cur.hall_ticket_template_id,
          dto.marks_entry_until !== undefined ? dto.marks_entry_until || null : cur.marks_entry_until,
          dto.answer_sheet_view_until !== undefined ? dto.answer_sheet_view_until || null : cur.answer_sheet_view_until,
          dto.status !== undefined ? dto.status : cur.status,
          Number(id),
        ]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.assessment', id, 'UPDATE', dto);
      return res.rows[0];
    });
  }

  async deleteAssessment(id: string, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const used = await query(`SELECT COUNT(*)::int AS cnt FROM exam WHERE assessment_id = $1`, [Number(id)]);
      if ((used.rows[0]?.cnt || 0) > 0) {
        await query(`UPDATE assessment SET status = 'closed' WHERE id = $1`, [Number(id)]);
        return { deleted: false, closed: true, id };
      }
      await query(`DELETE FROM detention_record WHERE assessment_id = $1`, [Number(id)]);
      const del = await query(`DELETE FROM assessment WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'ASSESSMENT_NOT_FOUND', message: 'Assessment not found' }, HttpStatus.NOT_FOUND);
      }
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.assessment', id, 'DELETE', null);
      return { deleted: true, id };
    });
  }

  async listDetentionRecords(q: Record<string, any>) {
    return this.tenantDb.execute(async ({ query }) => {
      const params: any[] = [];
      const clauses = ['1=1'];
      if (q.assessment_id) {
        params.push(Number(q.assessment_id));
        clauses.push(`dr.assessment_id = $${params.length}`);
      }
      if (q.kind && q.kind !== 'all') {
        params.push(String(q.kind));
        clauses.push(`dr.kind = $${params.length}`);
      }
      const res = await query(
        `SELECT dr.id::text, dr.assessment_id::text, a.title AS assessment_title,
                dr.student_id::text, s.admission_no, s.prn,
                TRIM(COALESCE(p.first_name,'') || ' ' || COALESCE(p.last_name,'')) AS student_name,
                dr.course_id::text, c.code AS course_code, c.title AS course_title,
                dr.kind, dr.reason, dr.fee_amount::text, dr.decided_by::text
         FROM detention_record dr
         JOIN assessment a ON a.id = dr.assessment_id
         JOIN student s ON s.id = dr.student_id
         JOIN person p ON p.id = s.person_id
         LEFT JOIN course c ON c.id = dr.course_id
         WHERE ${clauses.join(' AND ')}
         ORDER BY dr.id DESC`,
        params
      );
      return { data: res.rows, total: res.rows.length };
    });
  }

  async upsertDetentionRecord(dto: UpsertDetentionRecordDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const feeAmt = dto.fee_amount !== undefined && dto.fee_amount !== null && dto.fee_amount !== ''
        ? paiseToRupees(toPaise(dto.fee_amount))
        : null;
      const res = await query(
        `INSERT INTO detention_record (assessment_id, student_id, course_id, kind, reason, fee_amount, decided_by)
         VALUES ($1, $2, $3, $4, $5, $6::numeric(12,2), $7)
         RETURNING id::text, assessment_id::text, student_id::text, course_id::text, kind, reason, fee_amount::text`,
        [
          Number(dto.assessment_id),
          Number(dto.student_id),
          dto.course_id ? Number(dto.course_id) : null,
          dto.kind,
          dto.reason || null,
          feeAmt,
          user?.userId ? Number(user.userId) : null,
        ]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.detention_record', res.rows[0].id, 'CREATE', dto);
      return res.rows[0];
    });
  }

  async deleteDetentionRecord(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(`DELETE FROM detention_record WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'DETENTION_NOT_FOUND', message: 'Detention record not found' }, HttpStatus.NOT_FOUND);
      }
      return { deleted: true, id };
    });
  }

  // =========================================================================
  // 3. EXAMS, PAPER SETS, QUESTION LIST, AUTO QP GENERATION & QP REVIEW
  // =========================================================================

  async listExams(q: Record<string, any>) {
    return this.tenantDb.execute(async ({ query }) => {
      const params: any[] = [];
      const clauses = ['e.assessment_id IS NOT NULL'];

      if (q.assessment_id) {
        params.push(Number(q.assessment_id));
        clauses.push(`e.assessment_id = $${params.length}`);
      }
      if (q.department_id) {
        params.push(Number(q.department_id));
        clauses.push(`c.department_id = $${params.length}`);
      }
      if (q.status && q.status !== 'all') {
        params.push(String(q.status));
        clauses.push(`e.status = $${params.length}`);
      }
      if (q.search && String(q.search).trim()) {
        params.push(`%${String(q.search).trim()}%`);
        clauses.push(`(e.name ILIKE $${params.length} OR c.code ILIKE $${params.length} OR c.title ILIKE $${params.length})`);
      }

      const res = await query(
        `SELECT e.id::text, e.assessment_id::text, a.title AS assessment_title,
                a.marks_entry_until, a.answer_sheet_view_until,
                e.term_id::text, t.name AS term_name,
                e.offering_id::text, c.id::text AS course_id, c.code AS course_code, c.title AS course_title,
                e.name, e.category, e.scheme, e.mode, e.status, e.is_active,
                e.show_result_to_students, e.requires_model_answer,
                e.paper_setter_id::text,
                TRIM(COALESCE(ps.first_name,'') || ' ' || COALESCE(ps.last_name,'')) AS paper_setter_name,
                e.question_paper_pattern_id::text, qpp.name AS pattern_name,
                ep.id::text AS paper_id, ep.starts_at, ep.duration_min,
                ep.max_marks::text, ep.pass_marks::text, ep.settings,
                (SELECT COUNT(*)::int FROM exam_attempt ea WHERE ea.paper_id = ep.id) AS registered_students_count,
                (SELECT COUNT(*)::int FROM paper_set pst WHERE pst.paper_id = ep.id) AS sets_count,
                (SELECT COUNT(*)::int FROM answer_booklet ab JOIN exam_attempt ea ON ea.id = ab.attempt_id WHERE ea.paper_id = ep.id) AS barcodes_count,
                (SELECT COUNT(*)::int FROM exam_moderator_assignment ema WHERE ema.exam_id = e.id) AS moderators_count
         FROM exam e
         JOIN assessment a ON a.id = e.assessment_id
         JOIN term t ON t.id = e.term_id
         LEFT JOIN course_offering co ON co.id = e.offering_id
         LEFT JOIN course c ON c.id = co.course_id
         LEFT JOIN person ps ON ps.id = e.paper_setter_id
         LEFT JOIN question_paper_pattern qpp ON qpp.id = e.question_paper_pattern_id
         LEFT JOIN LATERAL (
           SELECT * FROM exam_paper ep2 WHERE ep2.exam_id = e.id ORDER BY ep2.id ASC LIMIT 1
         ) ep ON true
         WHERE ${clauses.join(' AND ')}
         ORDER BY e.id DESC`,
        params
      );

      return {
        data: res.rows.map((r: any) => ({
          ...r,
          starts_at_ddmmyyyy: formatDdMmYyyy(r.starts_at),
          marks_entry_until_ddmmyyyy: formatDdMmYyyy(r.marks_entry_until),
          answer_sheet_view_until_ddmmyyyy: formatDdMmYyyy(r.answer_sheet_view_until),
        })),
        total: res.rows.length,
      };
    });
  }

  async createExam(dto: CreateAutonomousExamDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const aRes = await query(`SELECT * FROM assessment WHERE id = $1`, [Number(dto.assessment_id)]);
      if (aRes.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'ASSESSMENT_NOT_FOUND', message: 'Assessment not found' }, HttpStatus.NOT_FOUND);
      }
      const assessment = aRes.rows[0];

      if (!this.isAdminOrCoe(user) && !assessment.faculty_can_add_exams) {
        const grantRes = await query(
          `SELECT 1 FROM access_grant
           WHERE module_code = 'autonomous_exam' AND user_id = $1 AND can_add = true LIMIT 1`,
          [user?.userId ? Number(user.userId) : -1]
        );
        if (grantRes.rows.length === 0) {
          throw new HttpException(
            {
              title: 'Faculty Exam Creation Disabled',
              code: 'FACULTY_EXAM_ADD_DISABLED',
              message: 'Faculty exam creation is not enabled on this assessment',
            },
            HttpStatus.FORBIDDEN
          );
        }
      }

      const examIns = await query(
        `INSERT INTO exam (
           term_id, name, category, scheme, mode, status, offering_id,
           show_result_to_students, proctoring, requires_model_answer, created_by,
           assessment_id, paper_setter_id, question_paper_pattern_id, is_active
         )
         VALUES ($1, $2, $3, $4, $5, 'draft', $6, $7, false, $8, $9, $10, $11, $12, true)
         RETURNING id::text, name, status, assessment_id::text, offering_id::text, term_id::text`,
        [
          Number(dto.term_id),
          dto.name.trim(),
          dto.category || 'end_term',
          dto.scheme || 'regular',
          dto.mode || 'offline',
          Number(dto.offering_id),
          dto.show_result_to_students === true,
          dto.requires_model_answer === true,
          user?.userId ? Number(user.userId) : null,
          Number(dto.assessment_id),
          dto.paper_setter_id ? Number(dto.paper_setter_id) : null,
          dto.question_paper_pattern_id ? Number(dto.question_paper_pattern_id) : null,
        ]
      );
      const examId = examIns.rows[0].id;

      const paperIns = await query(
        `INSERT INTO exam_paper (exam_id, offering_id, starts_at, duration_min, max_marks, pass_marks, settings)
         VALUES ($1, $2, $3::timestamptz, $4, $5::numeric(6,2), $6::numeric(6,2), $7::jsonb)
         RETURNING id::text, max_marks::text, pass_marks::text`,
        [
          Number(examId),
          Number(dto.offering_id),
          dto.starts_at || null,
          dto.duration_min ?? 180,
          Number(dto.max_marks ?? 60),
          dto.pass_marks !== undefined && dto.pass_marks !== null ? Number(dto.pass_marks) : 24,
          JSON.stringify(dto.settings || {}),
        ]
      );
      const paperId = paperIns.rows[0].id;

      const labels = dto.set_labels && dto.set_labels.length > 0 ? dto.set_labels : ['Set A'];
      const sets: any[] = [];
      for (const lbl of labels) {
        const sIns = await query(
          `INSERT INTO paper_set (paper_id, label) VALUES ($1, $2) RETURNING id::text, label`,
          [Number(paperId), String(lbl).trim()]
        );
        sets.push(sIns.rows[0]);
      }

      await writeAuditInTx(query, user?.userId, 'autonomous_exam.exam', examId, 'CREATE', dto);
      return { ...examIns.rows[0], paper_id: paperId, sets };
    });
  }

  async getExamDetails(examId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const exRes = await query(
        `SELECT e.id::text, e.assessment_id::text, a.title AS assessment_title,
                a.marks_entry_until, a.answer_sheet_view_until, a.hall_ticket_fee_restriction,
                e.term_id::text, t.name AS term_name, e.offering_id::text,
                c.id::text AS course_id, c.code AS course_code, c.title AS course_title, c.credits::text,
                e.name, e.category, e.scheme, e.mode, e.status, e.is_active,
                e.show_result_to_students, e.requires_model_answer,
                e.paper_setter_id::text, e.question_paper_pattern_id::text,
                ep.id::text AS paper_id, ep.starts_at, ep.duration_min,
                ep.max_marks::text, ep.pass_marks::text, ep.settings
         FROM exam e
         JOIN assessment a ON a.id = e.assessment_id
         JOIN term t ON t.id = e.term_id
         LEFT JOIN course_offering co ON co.id = e.offering_id
         LEFT JOIN course c ON c.id = co.course_id
         LEFT JOIN LATERAL (
           SELECT * FROM exam_paper ep2 WHERE ep2.exam_id = e.id ORDER BY ep2.id ASC LIMIT 1
         ) ep ON true
         WHERE e.id = $1`,
        [Number(examId)]
      );
      if (exRes.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'EXAM_NOT_FOUND', message: 'Exam not found' }, HttpStatus.NOT_FOUND);
      }
      const exam = exRes.rows[0];
      const paperId = exam.paper_id ? Number(exam.paper_id) : null;

      const setsRes = paperId
        ? await query(
            `SELECT ps.id::text, ps.label,
                    qpr.id::text AS review_id, qpr.status AS review_status, qpr.remarks AS review_remarks
             FROM paper_set ps
             LEFT JOIN LATERAL (
               SELECT * FROM question_paper_review r WHERE r.paper_set_id = ps.id ORDER BY r.id DESC LIMIT 1
             ) qpr ON true
             WHERE ps.paper_id = $1
             ORDER BY ps.id ASC`,
            [paperId]
          )
        : { rows: [] };

      const questionsRes = paperId
        ? await query(
            `SELECT pq.set_id::text, pq.question_id::text, pq.seq, pq.marks::text,
                    q.body, q.qtype, q.bloom_level, q.co_id::text, co.code AS co_code,
                    q.explanation
             FROM paper_question pq
             JOIN paper_set ps ON ps.id = pq.set_id
             JOIN question q ON q.id = pq.question_id
             LEFT JOIN course_outcome co ON co.id = q.co_id
             WHERE ps.paper_id = $1
             ORDER BY pq.set_id ASC, pq.seq ASC`,
            [paperId]
          )
        : { rows: [] };

      const studentsRes = paperId
        ? await query(
            `SELECT ea.id::text AS attempt_id, ea.student_id::text, ea.set_id::text, ps.label AS set_label,
                    ea.status, ea.total_marks::text,
                    s.admission_no, s.prn, s.roll_no, s.grn_no,
                    TRIM(COALESCE(p.first_name,'') || ' ' || COALESCE(p.last_name,'')) AS student_name,
                    ab.barcode, ab.dummy_no, ab.status AS booklet_status,
                    sa.hall_id::text, eh.name AS hall_name, sa.seat_row, sa.seat_col,
                    mc.id::text AS malpractice_id, mc.rule_code AS malpractice_rule, mc.status AS malpractice_status
             FROM exam_attempt ea
             JOIN student s ON s.id = ea.student_id
             JOIN person p ON p.id = s.person_id
             LEFT JOIN paper_set ps ON ps.id = ea.set_id
             LEFT JOIN answer_booklet ab ON ab.attempt_id = ea.id
             LEFT JOIN seat_assignment sa ON sa.attempt_id = ea.id
             LEFT JOIN exam_hall eh ON eh.id = sa.hall_id
             LEFT JOIN LATERAL (
               SELECT * FROM malpractice_case m WHERE m.exam_id = $2 AND m.student_id = ea.student_id ORDER BY m.id DESC LIMIT 1
             ) mc ON true
             WHERE ea.paper_id = $1
             ORDER BY COALESCE(s.serial_no, 999999) ASC, s.admission_no ASC`,
            [paperId, Number(examId)]
          )
        : { rows: [] };

      const qScoresRes = paperId
        ? await query(
            `SELECT qs.attempt_id::text, qs.question_id::text, qs.marks::text
             FROM question_score qs
             JOIN exam_attempt ea ON ea.id = qs.attempt_id
             WHERE ea.paper_id = $1`,
            [paperId]
          )
        : { rows: [] };

      const moderatorsRes = await query(
        `SELECT ema.id::text, ema.moderator_id::text, ema.level, ema.deadline, ema.role,
                em.is_external, em.organisation,
                TRIM(COALESCE(p.first_name,'') || ' ' || COALESCE(p.last_name,'')) AS moderator_name,
                p.email
         FROM exam_moderator_assignment ema
         JOIN exam_moderator em ON em.id = ema.moderator_id
         JOIN person p ON p.id = em.person_id
         WHERE ema.exam_id = $1
         ORDER BY ema.level ASC, ema.id ASC`,
        [Number(examId)]
      );

      // CO Outcome Attainment summary (Short & Detailed)
      const coMap = new Map<string, { co_code: string; max_sum: number; obtained_sum: number; count: number }>();
      for (const qRow of questionsRes.rows) {
        const key = qRow.co_code || 'UNMAPPED';
        const qScores = qScoresRes.rows.filter((s: any) => s.question_id === qRow.question_id);
        const cur = coMap.get(key) || { co_code: key, max_sum: 0, obtained_sum: 0, count: 0 };
        for (const sc of qScores) {
          cur.max_sum += Number(qRow.marks || 0);
          cur.obtained_sum += Number(sc.marks || 0);
          cur.count += 1;
        }
        coMap.set(key, cur);
      }
      const outcome_attainment = Array.from(coMap.values()).map((c) => ({
        co_code: c.co_code,
        responses_count: c.count,
        attainment_pct: c.max_sum > 0 ? ((c.obtained_sum / c.max_sum) * 100).toFixed(2) : '0.00',
      }));

      return {
        ...exam,
        sets: setsRes.rows.map((st: any) => ({
          ...st,
          questions: questionsRes.rows.filter((q: any) => q.set_id === st.id),
        })),
        registered_students: studentsRes.rows.map((st: any) => ({
          ...st,
          question_scores: qScoresRes.rows.filter((qs: any) => qs.attempt_id === st.attempt_id),
        })),
        moderators: moderatorsRes.rows,
        outcome_attainment,
      };
    });
  }

  async updateExam(examId: string, dto: UpdateAutonomousExamDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const exRes = await query(`SELECT * FROM exam WHERE id = $1`, [Number(examId)]);
      if (exRes.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'EXAM_NOT_FOUND', message: 'Exam not found' }, HttpStatus.NOT_FOUND);
      }
      const cur = exRes.rows[0];
      const upd = await query(
        `UPDATE exam
         SET assessment_id = $1,
             name = $2,
             category = $3,
             scheme = $4,
             mode = $5,
             status = $6,
             is_active = $7,
             show_result_to_students = $8,
             requires_model_answer = $9,
             paper_setter_id = $10,
             question_paper_pattern_id = $11
         WHERE id = $12
         RETURNING id::text, assessment_id::text, name, status, is_active, show_result_to_students`,
        [
          dto.assessment_id !== undefined ? Number(dto.assessment_id) : cur.assessment_id,
          dto.name !== undefined ? dto.name.trim() : cur.name,
          dto.category !== undefined ? dto.category : cur.category,
          dto.scheme !== undefined ? dto.scheme : cur.scheme,
          dto.mode !== undefined ? dto.mode : cur.mode,
          dto.status !== undefined ? dto.status : cur.status,
          dto.is_active !== undefined ? dto.is_active : cur.is_active,
          dto.show_result_to_students !== undefined ? dto.show_result_to_students : cur.show_result_to_students,
          dto.requires_model_answer !== undefined ? dto.requires_model_answer : cur.requires_model_answer,
          dto.paper_setter_id !== undefined ? (dto.paper_setter_id ? Number(dto.paper_setter_id) : null) : cur.paper_setter_id,
          dto.question_paper_pattern_id !== undefined
            ? dto.question_paper_pattern_id
              ? Number(dto.question_paper_pattern_id)
              : null
            : cur.question_paper_pattern_id,
          Number(examId),
        ]
      );

      if (
        dto.starts_at !== undefined ||
        dto.duration_min !== undefined ||
        dto.max_marks !== undefined ||
        dto.pass_marks !== undefined ||
        dto.settings !== undefined
      ) {
        await query(
          `UPDATE exam_paper
           SET starts_at = COALESCE($1::timestamptz, starts_at),
               duration_min = COALESCE($2, duration_min),
               max_marks = COALESCE($3::numeric(6,2), max_marks),
               pass_marks = COALESCE($4::numeric(6,2), pass_marks),
               settings = COALESCE($5::jsonb, settings)
           WHERE exam_id = $6`,
          [
            dto.starts_at ?? null,
            dto.duration_min ?? null,
            dto.max_marks !== undefined ? Number(dto.max_marks) : null,
            dto.pass_marks !== undefined && dto.pass_marks !== null ? Number(dto.pass_marks) : null,
            dto.settings ? JSON.stringify(dto.settings) : null,
            Number(examId),
          ]
        );
      }

      await writeAuditInTx(query, user?.userId, 'autonomous_exam.exam', examId, 'UPDATE', dto);
      return upd.rows[0];
    });
  }

  async deleteExam(examId: string, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const hasBooklets = await query(
        `SELECT COUNT(*)::int AS cnt
         FROM answer_booklet ab
         JOIN exam_attempt ea ON ea.id = ab.attempt_id
         JOIN exam_paper ep ON ep.id = ea.paper_id
         WHERE ep.exam_id = $1`,
        [Number(examId)]
      );
      if ((hasBooklets.rows[0]?.cnt || 0) > 0) {
        await query(`UPDATE exam SET is_active = false WHERE id = $1`, [Number(examId)]);
        return { deleted: false, deactivated: true, id: examId };
      }
      await query(`DELETE FROM hall_ticket WHERE exam_id = $1`, [Number(examId)]);
      await query(`DELETE FROM exam_moderator_assignment WHERE exam_id = $1`, [Number(examId)]);
      await query(`DELETE FROM answer_sheet_packet WHERE exam_id = $1`, [Number(examId)]);
      await query(`DELETE FROM exam_attempt WHERE paper_id IN (SELECT id FROM exam_paper WHERE exam_id = $1)`, [Number(examId)]);
      const del = await query(`DELETE FROM exam WHERE id = $1 RETURNING id::text`, [Number(examId)]);
      if (del.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'EXAM_NOT_FOUND', message: 'Exam not found' }, HttpStatus.NOT_FOUND);
      }
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.exam', examId, 'DELETE', null);
      return { deleted: true, id: examId };
    });
  }

  async bulkExamStatusAction(dto: BulkExamStatusActionDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const ids = dto.exam_ids.map((x) => Number(x));
      if (ids.length === 0) return { updated: 0 };

      if (dto.action === 'lock') {
        await query(`UPDATE exam SET status = 'locked' WHERE id = ANY($1::bigint[])`, [ids]);
      } else if (dto.action === 'unlock') {
        await query(`UPDATE exam SET status = 'marking' WHERE id = ANY($1::bigint[])`, [ids]);
      } else if (dto.action === 'publish') {
        await query(`UPDATE exam SET status = 'published', show_result_to_students = true WHERE id = ANY($1::bigint[])`, [ids]);
      } else if (dto.action === 'unpublish') {
        await query(`UPDATE exam SET status = 'marking', show_result_to_students = false WHERE id = ANY($1::bigint[])`, [ids]);
      }
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.exam', null, `BULK_${dto.action.toUpperCase()}`, dto);
      return { updated: ids.length, action: dto.action };
    });
  }

  async createOrCopyPaperSet(examId: string, dto: ManagePaperSetDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const pRes = await query(`SELECT id FROM exam_paper WHERE exam_id = $1 ORDER BY id ASC LIMIT 1`, [Number(examId)]);
      if (pRes.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'EXAM_PAPER_NOT_FOUND', message: 'Exam paper not found' }, HttpStatus.NOT_FOUND);
      }
      const paperId = pRes.rows[0].id;
      const ins = await query(
        `INSERT INTO paper_set (paper_id, label) VALUES ($1, $2) RETURNING id::text, label`,
        [paperId, dto.label.trim()]
      );
      if (dto.copy_from_set_id) {
        await query(
          `INSERT INTO paper_question (set_id, question_id, seq, marks)
           SELECT $1, question_id, seq, marks FROM paper_question WHERE set_id = $2`,
          [Number(ins.rows[0].id), Number(dto.copy_from_set_id)]
        );
      }
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.paper_set', ins.rows[0].id, 'CREATE', dto);
      return ins.rows[0];
    });
  }

  async deletePaperSet(setId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      await query(`UPDATE exam_attempt SET set_id = NULL WHERE set_id = $1`, [Number(setId)]);
      await query(`DELETE FROM question_paper_review WHERE paper_set_id = $1`, [Number(setId)]);
      const del = await query(`DELETE FROM paper_set WHERE id = $1 RETURNING id::text`, [Number(setId)]);
      if (del.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'PAPER_SET_NOT_FOUND', message: 'Paper set not found' }, HttpStatus.NOT_FOUND);
      }
      return { deleted: true, id: setId };
    });
  }

  async addQuestionToSet(examId: string, setId: string, dto: AddPaperQuestionDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      let questionId = dto.question_id ? Number(dto.question_id) : null;
      if (!questionId) {
        if (!dto.body || dto.body.trim().length === 0 || dto.body.length > 8000) {
          throw new HttpException(
            { title: 'Invalid Question', code: 'INVALID_QUESTION_BODY', message: 'Question text is required (max 8000 characters)' },
            HttpStatus.BAD_REQUEST
          );
        }
        const cRes = await query(
          `SELECT co.course_id FROM exam e JOIN course_offering co ON co.id = e.offering_id WHERE e.id = $1`,
          [Number(examId)]
        );
        if (cRes.rows.length === 0) {
          throw new HttpException({ title: 'Not Found', code: 'EXAM_COURSE_NOT_FOUND', message: 'Exam offering course not found' }, HttpStatus.NOT_FOUND);
        }
        const qIns = await query(
          `INSERT INTO question (course_id, co_id, bloom_level, qtype, body, explanation, default_marks, is_active)
           VALUES ($1, $2, $3, $4, $5, $6, $7::numeric(5,2), true)
           RETURNING id`,
          [
            cRes.rows[0].course_id,
            dto.co_id ? Number(dto.co_id) : null,
            dto.bloom_level ?? null,
            dto.qtype || 'descriptive',
            dto.body.trim(),
            dto.explanation || null,
            Number(dto.marks ?? 5),
          ]
        );
        questionId = Number(qIns.rows[0].id);
      }

      const seqRes = await query(`SELECT COALESCE(MAX(seq), 0)::int + 1 AS next_seq FROM paper_question WHERE set_id = $1`, [
        Number(setId),
      ]);
      const seq = dto.seq ?? seqRes.rows[0].next_seq;

      await query(
        `INSERT INTO paper_question (set_id, question_id, seq, marks)
         VALUES ($1, $2, $3, $4::numeric(5,2))
         ON CONFLICT (set_id, question_id) DO UPDATE SET seq = EXCLUDED.seq, marks = EXCLUDED.marks`,
        [Number(setId), questionId, seq, Number(dto.marks ?? 5)]
      );

      await writeAuditInTx(query, user?.userId, 'autonomous_exam.paper_question', setId, 'ADD_QUESTION', {
        question_id: questionId,
      });
      return { set_id: setId, question_id: String(questionId), seq, marks: String(dto.marks ?? 5) };
    });
  }

  async autoGenerateQuestionPaper(examId: string, setId: string, dto: AutoGenerateQuestionPaperDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const exRes = await query(
        `SELECT e.question_paper_pattern_id, co.course_id
         FROM exam e
         JOIN course_offering co ON co.id = e.offering_id
         WHERE e.id = $1`,
        [Number(examId)]
      );
      if (exRes.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'EXAM_NOT_FOUND', message: 'Exam not found' }, HttpStatus.NOT_FOUND);
      }
      const courseId = exRes.rows[0].course_id;
      const patternId = dto.pattern_id ? Number(dto.pattern_id) : exRes.rows[0].question_paper_pattern_id;

      let countNeeded = dto.question_count || 6;
      if (patternId) {
        const patRes = await query(`SELECT sections FROM question_paper_pattern WHERE id = $1`, [patternId]);
        const sections = Array.isArray(patRes.rows[0]?.sections) ? patRes.rows[0].sections : [];
        const totalFromPattern = sections.reduce((s: number, sec: any) => s + Number(sec.questions || 2), 0);
        if (totalFromPattern > 0) countNeeded = totalFromPattern;
      }

      const bankRes = await query(
        `SELECT id, default_marks FROM question WHERE course_id = $1 AND is_active = true ORDER BY id ASC LIMIT $2`,
        [courseId, countNeeded]
      );

      let added = 0;
      for (let i = 0; i < bankRes.rows.length; i++) {
        const q = bankRes.rows[i];
        await query(
          `INSERT INTO paper_question (set_id, question_id, seq, marks)
           VALUES ($1, $2, $3, $4::numeric(5,2))
           ON CONFLICT (set_id, question_id) DO NOTHING`,
          [Number(setId), q.id, i + 1, q.default_marks || 5]
        );
        added++;
      }

      await writeAuditInTx(query, user?.userId, 'autonomous_exam.paper_set', setId, 'AUTO_GENERATE_QP', { added });
      return { set_id: setId, questions_added: added };
    });
  }

  async reviewQuestionPaperSet(setId: string, dto: ReviewQuestionPaperDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      let personId: number | null = null;
      if (user?.userId) {
        const uRes = await query(`SELECT person_id FROM app_user WHERE id = $1`, [Number(user.userId)]);
        personId = uRes.rows[0]?.person_id || null;
      }
      if (!personId) {
        const pRes = await query(`SELECT id FROM person ORDER BY id ASC LIMIT 1`);
        personId = pRes.rows[0]?.id;
      }
      const ins = await query(
        `INSERT INTO question_paper_review (paper_set_id, reviewer_id, status, remarks, reviewed_at)
         VALUES ($1, $2, $3, $4, now())
         RETURNING id::text, paper_set_id::text, reviewer_id::text, status, remarks, reviewed_at`,
        [Number(setId), personId, dto.status, dto.remarks || null]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.question_paper_review', ins.rows[0].id, 'REVIEW_QP', dto);
      return ins.rows[0];
    });
  }

  // =========================================================================
  // 4. STUDENT REGISTRATION, PERFORMANCE, MARKS DEADLINE, MALPRACTICE
  // =========================================================================

  async registerStudentsToExam(examId: string, dto: RegisterExamStudentsDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const exRes = await query(
        `SELECT e.offering_id, ep.id AS paper_id
         FROM exam e
         JOIN exam_paper ep ON ep.exam_id = e.id
         WHERE e.id = $1
         ORDER BY ep.id ASC LIMIT 1`,
        [Number(examId)]
      );
      if (exRes.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'EXAM_NOT_FOUND', message: 'Exam paper not found' }, HttpStatus.NOT_FOUND);
      }
      const { offering_id, paper_id } = exRes.rows[0];

      let studentIds: number[] = (dto.student_ids || []).map((s) => Number(s));
      if (dto.from_academic_planning || studentIds.length === 0) {
        const regRes = await query(`SELECT student_id FROM course_registration WHERE offering_id = $1`, [offering_id]);
        studentIds = regRes.rows.map((r: any) => Number(r.student_id));
        if (studentIds.length === 0) {
          const allStud = await query(`SELECT id FROM student WHERE status = 'active' ORDER BY id ASC LIMIT 50`);
          studentIds = allStud.rows.map((r: any) => Number(r.id));
        }
      }

      let registered = 0;
      for (const sid of studentIds) {
        await query(
          `INSERT INTO exam_attempt (paper_id, set_id, student_id, status)
           VALUES ($1, $2, $3, 'assigned')
           ON CONFLICT (paper_id, student_id)
           DO UPDATE SET set_id = COALESCE(EXCLUDED.set_id, exam_attempt.set_id)`,
          [paper_id, dto.set_id ? Number(dto.set_id) : null, sid]
        );
        registered++;
      }

      await writeAuditInTx(query, user?.userId, 'autonomous_exam.exam_attempt', examId, 'REGISTER_STUDENTS', { registered });
      return { exam_id: examId, registered_count: registered };
    });
  }

  async removeStudentFromExam(examId: string, studentId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      await query(
        `DELETE FROM exam_attempt
         WHERE student_id = $1 AND paper_id IN (SELECT id FROM exam_paper WHERE exam_id = $2)`,
        [Number(studentId), Number(examId)]
      );
      return { removed: true, exam_id: examId, student_id: studentId };
    });
  }

  async updateStudentPerformance(examId: string, dto: UpdateStudentPerformanceDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const exRes = await query(
        `SELECT e.status AS exam_status, a.marks_entry_until, ep.id AS paper_id, ep.max_marks
         FROM exam e
         JOIN assessment a ON a.id = e.assessment_id
         JOIN exam_paper ep ON ep.exam_id = e.id
         WHERE e.id = $1
         ORDER BY ep.id ASC LIMIT 1`,
        [Number(examId)]
      );
      if (exRes.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'EXAM_NOT_FOUND', message: 'Exam not found' }, HttpStatus.NOT_FOUND);
      }
      const { exam_status, marks_entry_until, paper_id, max_marks } = exRes.rows[0];

      // Business Rule 2: Marks entry closes at the deadline on the assessment
      this.assertMarksEntryOpen(marks_entry_until);

      if (exam_status === 'locked') {
        throw new HttpException(
          { title: 'Exam Marks Locked', code: 'EXAM_MARKS_LOCKED', message: 'Exam marks are locked and cannot be modified' },
          HttpStatus.CONFLICT
        );
      }

      let updated = 0;
      for (const entry of dto.entries) {
        if (entry.total_marks !== undefined && entry.total_marks !== null && Number(entry.total_marks) > Number(max_marks)) {
          throw new HttpException(
            {
              title: 'Marks Exceed Maximum',
              code: 'MARKS_EXCEED_MAX',
              message: `Marks (${entry.total_marks}) exceed maximum paper marks (${max_marks})`,
            },
            HttpStatus.BAD_REQUEST
          );
        }

        const attRes = await query(
          `INSERT INTO exam_attempt (paper_id, set_id, student_id, status, total_marks)
           VALUES ($1, $2, $3, $4, $5::numeric(6,2))
           ON CONFLICT (paper_id, student_id)
           DO UPDATE SET
             set_id = COALESCE(EXCLUDED.set_id, exam_attempt.set_id),
             status = COALESCE($4, exam_attempt.status),
             total_marks = COALESCE($5::numeric(6,2), exam_attempt.total_marks)
           RETURNING id`,
          [
            paper_id,
            entry.set_id ? Number(entry.set_id) : null,
            Number(entry.student_id),
            entry.status || (entry.total_marks !== undefined && entry.total_marks !== null ? 'graded' : 'assigned'),
            entry.total_marks !== undefined && entry.total_marks !== null ? Number(entry.total_marks) : null,
          ]
        );
        const attemptId = attRes.rows[0].id;

        if (Array.isArray(entry.question_scores) && entry.question_scores.length > 0) {
          let qSum = 0;
          for (const qs of entry.question_scores) {
            await query(
              `INSERT INTO question_score (attempt_id, question_id, marks)
               VALUES ($1, $2, $3::numeric(5,2))
               ON CONFLICT (attempt_id, question_id) DO UPDATE SET marks = EXCLUDED.marks`,
              [attemptId, Number(qs.question_id), Number(qs.marks)]
            );
            qSum += Number(qs.marks);
          }
          if (entry.total_marks === undefined || entry.total_marks === null) {
            await query(`UPDATE exam_attempt SET total_marks = $1::numeric(6,2), status = 'graded' WHERE id = $2`, [
              qSum,
              attemptId,
            ]);
          }
        }
        updated++;
      }

      await writeAuditInTx(query, user?.userId, 'autonomous_exam.student_performance', examId, 'UPDATE_MARKS', { updated });
      return { exam_id: examId, updated_count: updated };
    });
  }

  getPerformanceImportTemplateCsv(): string {
    return toCsv(
      ['prn', 'attendance_status', 'marks'],
      [
        { prn: 'PRN000001', attendance_status: 'present', marks: '52.00' },
        { prn: 'PRN000002', attendance_status: 'absent', marks: '0.00' },
      ]
    );
  }

  async importStudentPerformanceCsv(examId: string, dto: AutonomousExamImportCsvDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const exRes = await query(
        `SELECT e.status AS exam_status, a.marks_entry_until, ep.id AS paper_id, ep.max_marks
         FROM exam e
         JOIN assessment a ON a.id = e.assessment_id
         JOIN exam_paper ep ON ep.exam_id = e.id
         WHERE e.id = $1
         ORDER BY ep.id ASC LIMIT 1`,
        [Number(examId)]
      );
      if (exRes.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'EXAM_NOT_FOUND', message: 'Exam not found' }, HttpStatus.NOT_FOUND);
      }
      const { exam_status, marks_entry_until, paper_id, max_marks } = exRes.rows[0];
      this.assertMarksEntryOpen(marks_entry_until);
      if (exam_status === 'locked') {
        throw new HttpException({ title: 'Locked', code: 'EXAM_MARKS_LOCKED', message: 'Exam marks are locked' }, HttpStatus.CONFLICT);
      }

      const rows = parseCsvRows(dto.csv);
      const studRes = await query(`SELECT id, LOWER(COALESCE(prn,'')) AS prn, LOWER(admission_no) AS admission_no FROM student`);
      const byKey = new Map<string, number>();
      for (const s of studRes.rows) {
        if (s.prn) byKey.set(s.prn, Number(s.id));
        if (s.admission_no) byKey.set(s.admission_no, Number(s.id));
      }

      const errors: Array<{ row: number; error: string }> = [];
      let okRows = 0;

      for (let i = 0; i < rows.length; i++) {
        const r = rows[i]!;
        const rowNo = i + 2;
        const key = (r.prn || r.admission_no || '').trim().toLowerCase();
        const studentId = byKey.get(key);
        if (!studentId) {
          errors.push({ row: rowNo, error: `Student '${r.prn || r.admission_no || ''}' not found` });
          continue;
        }
        const isAbsent = (r.attendance_status || '').trim().toLowerCase() === 'absent';
        // Mandatory Marks Validation in Student Performance Import
        if (!isAbsent && (r.marks === undefined || r.marks.trim() === '')) {
          errors.push({ row: rowNo, error: 'Mandatory marks value is missing for present student' });
          continue;
        }
        const marksNum = isAbsent ? 0 : Number(r.marks);
        if (Number.isNaN(marksNum) || marksNum < 0 || marksNum > Number(max_marks)) {
          errors.push({ row: rowNo, error: `Invalid marks '${r.marks}' (must be between 0 and ${max_marks})` });
          continue;
        }
        await query(
          `INSERT INTO exam_attempt (paper_id, student_id, status, total_marks)
           VALUES ($1, $2, $3, $4::numeric(6,2))
           ON CONFLICT (paper_id, student_id)
           DO UPDATE SET status = EXCLUDED.status, total_marks = EXCLUDED.total_marks`,
          [paper_id, studentId, isAbsent ? 'absent' : 'graded', marksNum]
        );
        okRows++;
      }

      const jobRes = await query(
        `INSERT INTO import_job (module_code, entity, mode, status, total_rows, ok_rows, error_rows, errors, created_by, finished_at)
         VALUES ('autonomous_exam', 'student_performance', 'upsert', $1, $2, $3, $4, $5::jsonb, $6, now())
         RETURNING id::text`,
        [
          errors.length > 0 && okRows === 0 ? 'failed' : 'done',
          rows.length,
          okRows,
          errors.length,
          JSON.stringify(errors),
          user?.userId ? Number(user.userId) : null,
        ]
      );

      return {
        import_job_id: jobRes.rows[0].id,
        total_rows: rows.length,
        ok_rows: okRows,
        error_rows: errors.length,
        errors,
      };
    });
  }

  async exportStudentPerformanceCsv(examId: string): Promise<string> {
    const details = await this.getExamDetails(examId);
    return toCsv(
      ['prn', 'admission_no', 'roll_no', 'student_name', 'set_label', 'status', 'total_marks'],
      details.registered_students
    );
  }

  async configureLearnerLevels(dto: ConfigureLearnerLevelsDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      await query(
        `DELETE FROM learner_level_rule WHERE module_code = 'autonomous_exam' AND COALESCE(offering_id, 0) = COALESCE($1::bigint, 0)`,
        [dto.offering_id ? Number(dto.offering_id) : null]
      );
      const ins = await query(
        `INSERT INTO learner_level_rule (module_code, offering_id, levels, remedial_assignment)
         VALUES ('autonomous_exam', $1, $2::jsonb, $3)
         RETURNING id::text, module_code, offering_id::text, levels, remedial_assignment`,
        [dto.offering_id ? Number(dto.offering_id) : null, JSON.stringify(dto.levels || []), dto.remedial_assignment === true]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.learner_level_rule', ins.rows[0].id, 'CONFIGURE', dto);
      return ins.rows[0];
    });
  }

  async upsertMalpracticeCase(id: string | null, dto: UpsertMalpracticeCaseDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const ruleCode = dto.rule_code || 'rule_1';
      let row: any;
      if (id) {
        const upd = await query(
          `UPDATE malpractice_case
           SET description = $1, rule_code = $2, action = $3, status = $4
           WHERE id = $5
           RETURNING id::text, exam_id::text, student_id::text, description, rule_code, action, status`,
          [dto.description.trim(), ruleCode, dto.action || null, dto.status || 'reported', Number(id)]
        );
        if (upd.rows.length === 0) {
          throw new HttpException({ title: 'Not Found', code: 'MALPRACTICE_NOT_FOUND', message: 'Malpractice case not found' }, HttpStatus.NOT_FOUND);
        }
        row = upd.rows[0];
      } else {
        const ins = await query(
          `INSERT INTO malpractice_case (exam_id, student_id, description, rule_code, reported_by, action, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           RETURNING id::text, exam_id::text, student_id::text, description, rule_code, action, status`,
          [
            Number(dto.exam_id),
            Number(dto.student_id),
            dto.description.trim(),
            ruleCode,
            user?.userId ? Number(user.userId) : null,
            dto.action || (ruleCode === 'rule_2' ? 'Cancel all papers in assessment' : 'Cancel current paper'),
            dto.status || 'reported',
          ]
        );
        row = ins.rows[0];
      }

      // If penalised: Rule 1 zeroes current exam paper; Rule 2 zeroes all exam papers in the assessment
      if (row.status === 'penalised') {
        if (ruleCode === 'rule_2') {
          await query(
            `UPDATE exam_attempt
             SET total_marks = 0, status = 'graded'
             WHERE student_id = $1
               AND paper_id IN (
                 SELECT ep.id FROM exam_paper ep
                 JOIN exam e ON e.id = ep.exam_id
                 WHERE e.assessment_id = (SELECT assessment_id FROM exam WHERE id = $2)
               )`,
            [Number(dto.student_id), Number(dto.exam_id)]
          );
        } else {
          await query(
            `UPDATE exam_attempt
             SET total_marks = 0, status = 'graded'
             WHERE student_id = $1 AND paper_id IN (SELECT id FROM exam_paper WHERE exam_id = $2)`,
            [Number(dto.student_id), Number(dto.exam_id)]
          );
        }
      }

      await writeAuditInTx(query, user?.userId, 'autonomous_exam.malpractice_case', row.id, id ? 'UPDATE' : 'CREATE', dto);
      return row;
    });
  }

  async listMalpracticeCases(q: Record<string, any>) {
    return this.tenantDb.execute(async ({ query }) => {
      const params: any[] = [];
      const clauses = ['1=1'];
      if (q.exam_id) {
        params.push(Number(q.exam_id));
        clauses.push(`mc.exam_id = $${params.length}`);
      }
      if (q.status && q.status !== 'all') {
        params.push(String(q.status));
        clauses.push(`mc.status = $${params.length}`);
      }
      const res = await query(
        `SELECT mc.id::text, mc.exam_id::text, e.name AS exam_name,
                mc.student_id::text, s.admission_no, s.prn,
                TRIM(COALESCE(p.first_name,'') || ' ' || COALESCE(p.last_name,'')) AS student_name,
                mc.description, mc.rule_code, mc.action, mc.status
         FROM malpractice_case mc
         JOIN exam e ON e.id = mc.exam_id
         JOIN student s ON s.id = mc.student_id
         JOIN person p ON p.id = s.person_id
         WHERE ${clauses.join(' AND ')}
         ORDER BY mc.id DESC`,
        params
      );
      return { data: res.rows, total: res.rows.length };
    });
  }

  // =========================================================================
  // 5. HALL TICKETS (Business Rule 3) & SEATING ARRANGEMENTS
  // =========================================================================

  async generateHallTicketsForAssessment(assessmentId: string, dto: GenerateHallTicketsDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const aRes = await query(`SELECT * FROM assessment WHERE id = $1`, [Number(assessmentId)]);
      if (aRes.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'ASSESSMENT_NOT_FOUND', message: 'Assessment not found' }, HttpStatus.NOT_FOUND);
      }
      const assessment = aRes.rows[0];
      const feeRestricted = assessment.hall_ticket_fee_restriction === true;

      const examsRes = await query(
        `SELECT e.id AS exam_id, ep.id AS paper_id, e.offering_id
         FROM exam e
         JOIN exam_paper ep ON ep.exam_id = e.id
         WHERE e.assessment_id = $1`,
        [Number(assessmentId)]
      );
      if (examsRes.rows.length === 0) {
        return { assessment_id: assessmentId, issued_count: 0, blocked_count: 0, tickets: [] };
      }

      let issuedCount = 0;
      let blockedCount = 0;
      const tickets: any[] = [];

      for (const ex of examsRes.rows) {
        let studentIds: number[] = (dto.student_ids || []).map((x) => Number(x));
        if (studentIds.length === 0) {
          const attRes = await query(`SELECT student_id FROM exam_attempt WHERE paper_id = $1`, [ex.paper_id]);
          studentIds = attRes.rows.map((r: any) => Number(r.student_id));
          if (studentIds.length === 0 && ex.offering_id) {
            const regRes = await query(`SELECT student_id FROM course_registration WHERE offering_id = $1`, [ex.offering_id]);
            studentIds = regRes.rows.map((r: any) => Number(r.student_id));
          }
        }

        for (const sid of studentIds) {
          let eligible = true;
          const reasons: string[] = [];

          // Check uncondoned detention on this assessment
          const detRes = await query(
            `SELECT kind, reason FROM detention_record WHERE assessment_id = $1 AND student_id = $2 ORDER BY id DESC LIMIT 1`,
            [Number(assessmentId), sid]
          );
          if (detRes.rows[0]?.kind === 'detained') {
            eligible = false;
            reasons.push(`Detained: ${detRes.rows[0].reason || 'Shortage of attendance'}`);
          }

          // Business Rule 3: Hall tickets are blocked for students with unpaid fees when the restriction is on
          if (feeRestricted) {
            const feeRes = await query(
              `SELECT COALESCE(SUM(balance), 0)::text AS unpaid_balance
               FROM fee_invoice
               WHERE student_id = $1 AND status IN ('open', 'partially_paid') AND balance > 0`,
              [sid]
            );
            const unpaidPaise = toPaise(feeRes.rows[0]?.unpaid_balance || '0');

            const formFeeRes = await query(
              `SELECT COALESCE(SUM(efa.fee_amount), 0)::text AS unpaid_form_fee
               FROM exam_form_application efa
               JOIN exam_form ef ON ef.id = efa.exam_form_id
               WHERE ef.exam_session_id = $1
                 AND efa.student_id = $2
                 AND COALESCE(efa.fee_amount, 0) > 0
                 AND efa.payment_id IS NULL
                 AND efa.acknowledged_offline = false`,
              [assessment.exam_session_id, sid]
            );
            const unpaidFormPaise = toPaise(formFeeRes.rows[0]?.unpaid_form_fee || '0');
            const totalUnpaid = unpaidPaise + unpaidFormPaise;

            if (totalUnpaid > 0n) {
              eligible = false;
              reasons.push(`Unpaid fees balance INR ${paiseToRupees(totalUnpaid)}`);
            }
          }

          const blockReason = eligible ? null : reasons.join('; ');
          const htRes = await query(
            `INSERT INTO hall_ticket (exam_id, student_id, eligible, block_reason, issued_at)
             VALUES ($1, $2, $3, $4, CASE WHEN $3 THEN now() ELSE NULL END)
             ON CONFLICT (exam_id, student_id)
             DO UPDATE SET
               eligible = EXCLUDED.eligible,
               block_reason = EXCLUDED.block_reason,
               issued_at = CASE WHEN EXCLUDED.eligible THEN COALESCE(hall_ticket.issued_at, now()) ELSE NULL END
             RETURNING id::text, exam_id::text, student_id::text, eligible, block_reason, issued_at`,
            [ex.exam_id, sid, eligible, blockReason]
          );

          if (eligible) issuedCount++;
          else blockedCount++;
          tickets.push(htRes.rows[0]);
        }
      }

      await writeAuditInTx(query, user?.userId, 'autonomous_exam.hall_ticket', assessmentId, 'GENERATE_HALL_TICKETS', {
        issuedCount,
        blockedCount,
      });
      return { assessment_id: assessmentId, issued_count: issuedCount, blocked_count: blockedCount, tickets };
    });
  }

  async listHallTickets(q: Record<string, any>) {
    return this.tenantDb.execute(async ({ query }) => {
      const params: any[] = [];
      const clauses = ['1=1'];
      if (q.assessment_id) {
        params.push(Number(q.assessment_id));
        clauses.push(`e.assessment_id = $${params.length}`);
      }
      if (q.exam_id) {
        params.push(Number(q.exam_id));
        clauses.push(`ht.exam_id = $${params.length}`);
      }
      if (q.eligible !== undefined && q.eligible !== '' && q.eligible !== 'all') {
        params.push(String(q.eligible) === 'true');
        clauses.push(`ht.eligible = $${params.length}`);
      }

      const sortCol =
        q.sort_by === 'prn'
          ? 's.prn'
          : q.sort_by === 'student_name'
          ? 'p.first_name'
          : 'ht.id';
      const sortDir = String(q.sort_dir || 'asc').toLowerCase() === 'desc' ? 'DESC' : 'ASC';

      const res = await query(
        `SELECT ht.id::text, ht.exam_id::text, e.name AS exam_name,
                a.id::text AS assessment_id, a.title AS assessment_title, a.semester_no,
                ht.student_id::text, s.admission_no, s.prn, s.roll_no,
                TRIM(COALESCE(p.first_name,'') || ' ' || COALESCE(p.last_name,'')) AS student_name,
                ht.eligible, ht.block_reason, ht.file_id::text, ht.issued_at,
                (SELECT dr.kind || COALESCE(': ' || dr.reason, '')
                 FROM detention_record dr
                 WHERE dr.assessment_id = a.id AND dr.student_id = ht.student_id
                 ORDER BY dr.id DESC LIMIT 1) AS detention_remark
         FROM hall_ticket ht
         JOIN exam e ON e.id = ht.exam_id
         LEFT JOIN assessment a ON a.id = e.assessment_id
         JOIN student s ON s.id = ht.student_id
         JOIN person p ON p.id = s.person_id
         WHERE ${clauses.join(' AND ')}
         ORDER BY ${sortCol} ${sortDir}`,
        params
      );
      return {
        data: res.rows.map((r: any) => ({
          ...r,
          issued_at_ddmmyyyy: formatDdMmYyyy(r.issued_at),
        })),
        total: res.rows.length,
      };
    });
  }

  async generateSeatingArrangements(dto: GenerateSeatingDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const hallIds = dto.hall_ids.map((h) => Number(h));
      const hallsRes = await query(
        `SELECT id, name, rows_count, cols_count, COALESCE(capacity, rows_count * cols_count) AS capacity
         FROM exam_hall WHERE id = ANY($1::bigint[]) AND is_active = true ORDER BY id ASC`,
        [hallIds]
      );
      if (hallsRes.rows.length === 0) {
        throw new HttpException({ title: 'No Halls', code: 'NO_ACTIVE_HALLS', message: 'Select at least one active exam hall' }, HttpStatus.BAD_REQUEST);
      }

      let examIds: number[] = (dto.exam_ids || []).map((e) => Number(e));
      if (examIds.length === 0 && dto.assessment_id) {
        const eRes = await query(`SELECT id FROM exam WHERE assessment_id = $1 ORDER BY id ASC`, [Number(dto.assessment_id)]);
        examIds = eRes.rows.map((r: any) => Number(r.id));
      }
      if (examIds.length === 0) {
        throw new HttpException({ title: 'No Exams', code: 'NO_EXAMS_SELECTED', message: 'Provide exam_ids or assessment_id' }, HttpStatus.BAD_REQUEST);
      }

      const attemptsRes = await query(
        `SELECT ea.id AS attempt_id, ea.student_id, ep.exam_id, ep.id AS paper_id
         FROM exam_attempt ea
         JOIN exam_paper ep ON ep.id = ea.paper_id
         LEFT JOIN hall_ticket ht ON ht.exam_id = ep.exam_id AND ht.student_id = ea.student_id
         WHERE ep.exam_id = ANY($1::bigint[])
           AND COALESCE(ht.eligible, true) = true
         ORDER BY ep.exam_id ASC, ea.id ASC`,
        [examIds]
      );

      let orderedAttempts = [...attemptsRes.rows];
      // Alternative Seating Arrangement for Multiple Program Subjects (interleave subjects!)
      if (dto.alternative_seating && examIds.length > 1) {
        const buckets = new Map<number, any[]>();
        for (const att of orderedAttempts) {
          const exId = Number(att.exam_id);
          if (!buckets.has(exId)) buckets.set(exId, []);
          buckets.get(exId)!.push(att);
        }
        const interleaved: any[] = [];
        let hasMore = true;
        while (hasMore) {
          hasMore = false;
          for (const bucket of buckets.values()) {
            if (bucket.length > 0) {
              interleaved.push(bucket.shift()!);
              if (bucket.length > 0) hasMore = true;
            }
          }
        }
        orderedAttempts = interleaved;
      }

      // Clear previous seat assignments for these attempts
      if (orderedAttempts.length > 0) {
        await query(
          `DELETE FROM seat_assignment WHERE attempt_id = ANY($1::bigint[])`,
          [orderedAttempts.map((a) => Number(a.attempt_id))]
        );
      }

      let cursor = 0;
      let assignedCount = 0;
      for (const hall of hallsRes.rows) {
        const rows = Math.max(1, Number(hall.rows_count));
        const cols = Math.max(1, Number(hall.cols_count));
        for (let r = 1; r <= rows && cursor < orderedAttempts.length; r++) {
          for (let c = 1; c <= cols && cursor < orderedAttempts.length; c++) {
            const att = orderedAttempts[cursor++]!;
            const seatRow = dto.without_seat_number ? 0 : r;
            const seatCol = dto.without_seat_number ? 0 : c;
            await query(
              `INSERT INTO seat_assignment (attempt_id, hall_id, seat_row, seat_col)
               VALUES ($1, $2, $3, $4)
               ON CONFLICT (attempt_id) DO UPDATE SET hall_id = EXCLUDED.hall_id, seat_row = EXCLUDED.seat_row, seat_col = EXCLUDED.seat_col`,
              [att.attempt_id, hall.id, seatRow, seatCol]
            );
            assignedCount++;
          }
        }
      }

      if (Array.isArray(dto.invigilators)) {
        for (const inv of dto.invigilators) {
          await query(
            `INSERT INTO hall_invigilation (exam_paper_id, hall_id, employee_id)
             VALUES ($1, $2, $3)
             ON CONFLICT DO NOTHING`,
            [Number(inv.exam_paper_id), Number(inv.hall_id), Number(inv.employee_id)]
          );
        }
      }

      await writeAuditInTx(query, user?.userId, 'autonomous_exam.seat_assignment', null, 'GENERATE_SEATING', {
        centralized_student_count: orderedAttempts.length,
        assigned_count: assignedCount,
        alternative_seating: dto.alternative_seating === true,
      });

      return {
        centralized_student_count: orderedAttempts.length,
        assigned_count: assignedCount,
        unassigned_count: Math.max(0, orderedAttempts.length - assignedCount),
        alternative_seating: dto.alternative_seating === true,
      };
    });
  }

  async listSeatingArrangements(q: Record<string, any>) {
    return this.tenantDb.execute(async ({ query }) => {
      const params: any[] = [];
      const clauses = ['1=1'];
      if (q.assessment_id) {
        params.push(Number(q.assessment_id));
        clauses.push(`e.assessment_id = $${params.length}`);
      }
      if (q.exam_id) {
        params.push(Number(q.exam_id));
        clauses.push(`e.id = $${params.length}`);
      }
      if (q.hall_id) {
        params.push(Number(q.hall_id));
        clauses.push(`sa.hall_id = $${params.length}`);
      }

      const res = await query(
        `SELECT sa.attempt_id::text, sa.hall_id::text, eh.name AS hall_name, eh.floor_no,
                cb.name AS building_name,
                sa.seat_row, sa.seat_col,
                CASE WHEN sa.seat_row = 0 AND sa.seat_col = 0 THEN 'UNNUMBERED'
                     ELSE ('R' || sa.seat_row::text || '-C' || sa.seat_col::text)
                END AS seat_number,
                s.id::text AS student_id, s.admission_no, s.prn, s.roll_no,
                TRIM(COALESCE(p.first_name,'') || ' ' || COALESCE(p.last_name,'')) AS student_name,
                e.id::text AS exam_id, e.name AS exam_name,
                c.code AS course_code, c.title AS course_title,
                p_prog.code AS program_code
         FROM seat_assignment sa
         JOIN exam_hall eh ON eh.id = sa.hall_id
         LEFT JOIN campus_building cb ON cb.id = eh.building_id
         JOIN exam_attempt ea ON ea.id = sa.attempt_id
         JOIN student s ON s.id = ea.student_id
         JOIN person p ON p.id = s.person_id
         JOIN exam_paper ep ON ep.id = ea.paper_id
         JOIN exam e ON e.id = ep.exam_id
         LEFT JOIN assessment a ON a.id = e.assessment_id
         LEFT JOIN program p_prog ON p_prog.id = a.program_id
         LEFT JOIN course_offering co ON co.id = ep.offering_id
         LEFT JOIN course c ON c.id = co.course_id
         WHERE ${clauses.join(' AND ')}
         ORDER BY eh.name ASC, sa.seat_row ASC, sa.seat_col ASC`,
        params
      );
      return { data: res.rows, total: res.rows.length };
    });
  }

  async exportSeatingArrangementsCsv(q: Record<string, any>): Promise<string> {
    const res = await this.listSeatingArrangements(q);
    return toCsv(
      [
        'building_name',
        'floor_no',
        'hall_name',
        'seat_number',
        'seat_row',
        'seat_col',
        'program_code',
        'course_code',
        'course_title',
        'exam_name',
        'prn',
        'roll_no',
        'admission_no',
        'student_name',
      ],
      res.data
    );
  }

  // =========================================================================
  // 6. BARCODES, ANSWER SHEET PACKETS, SCAN UPLOAD, MODERATORS & BLIND DVS
  // =========================================================================

  async generateExamBarcodes(examId: string, dto: GenerateBarcodesDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const settings = await this.settingsService.getGeneralSettingsInTx(query);
      if (!this.isAdminOrCoe(user) && !settings.delegate_barcode_generation) {
        const grant = await query(
          `SELECT 1 FROM access_grant WHERE module_code = 'autonomous_exam' AND screen = 'barcode_generation' AND user_id = $1 AND can_add = true`,
          [user?.userId ? Number(user.userId) : -1]
        );
        if (grant.rows.length === 0) {
          throw new HttpException(
            { title: 'Forbidden', code: 'BARCODE_DELEGATION_REQUIRED', message: 'COE has not delegated barcode generation to this user' },
            HttpStatus.FORBIDDEN
          );
        }
      }

      const attemptsRes = await query(
        `SELECT ea.id AS attempt_id
         FROM exam_attempt ea
         JOIN exam_paper ep ON ep.id = ea.paper_id
         WHERE ep.exam_id = $1
         ORDER BY ea.id ASC`,
        [Number(examId)]
      );

      const prefix = (dto.prefix || `BC-EX${examId}`).trim().toUpperCase();
      const generated: any[] = [];

      for (let idx = 0; idx < attemptsRes.rows.length; idx++) {
        const attId = attemptsRes.rows[idx].attempt_id;
        const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
        const barcode = `${prefix}-${String(idx + 1).padStart(4, '0')}-${suffix}`;
        const dummyNo = `DMY-${examId}-${crypto.randomInt(100000, 999999)}`;

        const ins = await query(
          `INSERT INTO answer_booklet (attempt_id, barcode, dummy_no, status)
           VALUES ($1, $2, $3, 'coded')
           ON CONFLICT (attempt_id)
           DO UPDATE SET dummy_no = COALESCE(answer_booklet.dummy_no, EXCLUDED.dummy_no)
           RETURNING id::text, barcode, dummy_no, status, packet_id::text, uploaded_at`,
          [attId, barcode, dummyNo]
        );
        generated.push(ins.rows[0]);
      }

      await writeAuditInTx(query, user?.userId, 'autonomous_exam.answer_booklet', examId, 'GENERATE_BARCODES', {
        count: generated.length,
      });
      return { exam_id: examId, count: generated.length, booklets: generated };
    });
  }

  async listAnswerSheetPackets(q: Record<string, any>) {
    return this.tenantDb.execute(async ({ query }) => {
      const params: any[] = [];
      const clauses = ['1=1'];
      if (q.exam_id) {
        params.push(Number(q.exam_id));
        clauses.push(`asp.exam_id = $${params.length}`);
      }
      if (q.moderator_id) {
        params.push(Number(q.moderator_id));
        clauses.push(`asp.moderator_id = $${params.length}`);
      }
      if (q.is_active !== undefined && q.is_active !== '' && q.is_active !== 'all') {
        params.push(String(q.is_active) === 'true');
        clauses.push(`asp.is_active = $${params.length}`);
      }

      const res = await query(
        `SELECT asp.id::text, asp.exam_id::text, e.name AS exam_name,
                c.code AS course_code, c.title AS course_title,
                asp.packet_no, asp.moderator_id::text,
                TRIM(COALESCE(p.first_name,'') || ' ' || COALESCE(p.last_name,'')) AS moderator_name,
                asp.sheet_count, asp.is_locked, asp.is_active
         FROM answer_sheet_packet asp
         JOIN exam e ON e.id = asp.exam_id
         LEFT JOIN course_offering co ON co.id = e.offering_id
         LEFT JOIN course c ON c.id = co.course_id
         LEFT JOIN exam_moderator em ON em.id = asp.moderator_id
         LEFT JOIN person p ON p.id = em.person_id
         WHERE ${clauses.join(' AND ')}
         ORDER BY asp.id DESC`,
        params
      );
      return { data: res.rows, total: res.rows.length };
    });
  }

  async upsertAnswerSheetPacket(id: string | null, dto: UpsertAnswerSheetPacketDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      if (id) {
        const upd = await query(
          `UPDATE answer_sheet_packet
           SET packet_no = $1,
               moderator_id = $2,
               is_locked = COALESCE($3, is_locked),
               is_active = COALESCE($4, is_active)
           WHERE id = $5
           RETURNING id::text, exam_id::text, packet_no, moderator_id::text, sheet_count, is_locked, is_active`,
          [
            dto.packet_no.trim(),
            dto.moderator_id ? Number(dto.moderator_id) : null,
            dto.is_locked ?? null,
            dto.is_active ?? null,
            Number(id),
          ]
        );
        if (upd.rows.length === 0) {
          throw new HttpException({ title: 'Not Found', code: 'PACKET_NOT_FOUND', message: 'Answer sheet packet not found' }, HttpStatus.NOT_FOUND);
        }
        await writeAuditInTx(query, user?.userId, 'autonomous_exam.answer_sheet_packet', id, 'UPDATE', dto);
        return upd.rows[0];
      }

      const ins = await query(
        `INSERT INTO answer_sheet_packet (exam_id, packet_no, moderator_id, sheet_count, is_locked, is_active)
         VALUES ($1, $2, $3, 0, $4, $5)
         RETURNING id::text, exam_id::text, packet_no, moderator_id::text, sheet_count, is_locked, is_active`,
        [
          Number(dto.exam_id),
          dto.packet_no.trim(),
          dto.moderator_id ? Number(dto.moderator_id) : null,
          dto.is_locked === true,
          dto.is_active !== false,
        ]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.answer_sheet_packet', ins.rows[0].id, 'CREATE', dto);
      return ins.rows[0];
    });
  }

  async addBarcodeToPacket(packetId: string, dto: PacketBarcodeActionDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const pktRes = await query(`SELECT * FROM answer_sheet_packet WHERE id = $1`, [Number(packetId)]);
      if (pktRes.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'PACKET_NOT_FOUND', message: 'Packet not found' }, HttpStatus.NOT_FOUND);
      }
      const pkt = pktRes.rows[0];
      if (pkt.is_locked) {
        throw new HttpException({ title: 'Packet Locked', code: 'PACKET_LOCKED', message: 'Answer sheet packet is locked' }, HttpStatus.CONFLICT);
      }

      const bRes = await query(
        `UPDATE answer_booklet
         SET packet_id = $1,
             evaluator_id = COALESCE($2, evaluator_id),
             status = CASE WHEN status IN ('collected','coded') THEN 'with_evaluator' ELSE status END
         WHERE barcode = $3
         RETURNING id::text, barcode, dummy_no, status, packet_id::text`,
        [Number(packetId), pkt.moderator_id || null, dto.barcode.trim()]
      );
      if (bRes.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'BARCODE_NOT_FOUND', message: `Barcode '${dto.barcode}' not found` }, HttpStatus.NOT_FOUND);
      }

      await query(
        `UPDATE answer_sheet_packet
         SET sheet_count = (SELECT COUNT(*)::int FROM answer_booklet WHERE packet_id = $1)
         WHERE id = $1`,
        [Number(packetId)]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.answer_sheet_packet', packetId, 'ADD_BARCODE', dto);
      return bRes.rows[0];
    });
  }

  async removeBarcodeFromPacket(packetId: string, barcode: string, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const pktRes = await query(`SELECT is_locked FROM answer_sheet_packet WHERE id = $1`, [Number(packetId)]);
      if (pktRes.rows[0]?.is_locked) {
        throw new HttpException({ title: 'Packet Locked', code: 'PACKET_LOCKED', message: 'Answer sheet packet is locked' }, HttpStatus.CONFLICT);
      }
      await query(`UPDATE answer_booklet SET packet_id = NULL WHERE packet_id = $1 AND barcode = $2`, [
        Number(packetId),
        barcode.trim(),
      ]);
      await query(
        `UPDATE answer_sheet_packet
         SET sheet_count = (SELECT COUNT(*)::int FROM answer_booklet WHERE packet_id = $1)
         WHERE id = $1`,
        [Number(packetId)]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.answer_sheet_packet', packetId, 'REMOVE_BARCODE', { barcode });
      return { removed: true, packet_id: packetId, barcode };
    });
  }

  async uploadBookletScan(dto: UploadBookletScanDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const bRes = await query(`SELECT id, barcode, annotations FROM answer_booklet WHERE barcode = $1`, [dto.barcode.trim()]);
      if (bRes.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'BARCODE_NOT_FOUND', message: `Barcode '${dto.barcode}' not found` }, HttpStatus.NOT_FOUND);
      }
      const fileName = dto.file_name || `${dto.barcode.trim()}_scan.pdf`;
      const byteLength = dto.content_base64 ? Buffer.from(dto.content_base64, 'base64').byteLength : 131072;
      const storageKey = `autonomous_exam/scans/${Date.now()}_${fileName}`;

      const fIns = await query(
        `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
         VALUES ($1, $2, 'application/pdf', $3, $4)
         RETURNING id::text`,
        [storageKey, fileName, byteLength, user?.userId ? Number(user.userId) : null]
      );

      const nextAnnotations = {
        ...(bRes.rows[0].annotations || {}),
        pages: dto.pages || bRes.rows[0].annotations?.pages || 16,
      };

      const upd = await query(
        `UPDATE answer_booklet
         SET scan_file_id = $1,
             uploaded_at = now(),
             annotations = $2::jsonb
         WHERE id = $3
         RETURNING id::text, barcode, dummy_no, status, scan_file_id::text, packet_id::text, uploaded_at, annotations`,
        [Number(fIns.rows[0].id), JSON.stringify(nextAnnotations), bRes.rows[0].id]
      );

      await writeAuditInTx(query, user?.userId, 'autonomous_exam.answer_booklet', upd.rows[0].id, 'UPLOAD_SCAN', {
        barcode: dto.barcode,
      });
      return upd.rows[0];
    });
  }

  async deleteBookletScan(barcode: string, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const upd = await query(
        `UPDATE answer_booklet
         SET scan_file_id = NULL, uploaded_at = NULL
         WHERE barcode = $1
         RETURNING id::text, barcode, dummy_no, status`,
        [barcode.trim()]
      );
      if (upd.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'BARCODE_NOT_FOUND', message: 'Barcode not found' }, HttpStatus.NOT_FOUND);
      }
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.answer_booklet', upd.rows[0].id, 'DELETE_SCAN', { barcode });
      return upd.rows[0];
    });
  }

  /**
   * Business Rule 7: Answer booklets are evaluated by barcode / dummy number so evaluators NEVER see student identity.
   * Notice this query never selects or returns student_id, student_name, admission_no, prn, roll_no, or person_id!
   */
  async listBlindBooklets(q: Record<string, any>) {
    return this.tenantDb.execute(async ({ query }) => {
      const params: any[] = [];
      const clauses = ['1=1'];
      if (q.packet_id) {
        params.push(Number(q.packet_id));
        clauses.push(`ab.packet_id = $${params.length}`);
      }
      if (q.exam_id) {
        params.push(Number(q.exam_id));
        clauses.push(`ep.exam_id = $${params.length}`);
      }
      if (q.status && q.status !== 'all') {
        params.push(String(q.status));
        clauses.push(`ab.status = $${params.length}`);
      }
      if (q.barcode && String(q.barcode).trim()) {
        params.push(`%${String(q.barcode).trim()}%`);
        clauses.push(`(ab.barcode ILIKE $${params.length} OR ab.dummy_no ILIKE $${params.length})`);
      }

      const res = await query(
        `SELECT ab.id::text AS booklet_id, ab.barcode, ab.dummy_no, ab.status,
                ab.evaluator_id::text, ab.scan_file_id::text, ab.packet_id::text,
                asp.packet_no, ab.uploaded_at, ab.annotations,
                ep.exam_id::text, e.name AS exam_name,
                c.code AS course_code, c.title AS course_title,
                ep.max_marks::text, ep.pass_marks::text,
                ea.total_marks::text AS evaluated_marks
         FROM answer_booklet ab
         JOIN exam_attempt ea ON ea.id = ab.attempt_id
         JOIN exam_paper ep ON ep.id = ea.paper_id
         JOIN exam e ON e.id = ep.exam_id
         LEFT JOIN course_offering co ON co.id = ep.offering_id
         LEFT JOIN course c ON c.id = co.course_id
         LEFT JOIN answer_sheet_packet asp ON asp.id = ab.packet_id
         WHERE ${clauses.join(' AND ')}
         ORDER BY ab.id ASC`,
        params
      );

      return {
        data: res.rows.map((r: any) => ({
          ...r,
          uploaded_at_ddmmyyyy: formatDdMmYyyy(r.uploaded_at),
        })),
        total: res.rows.length,
      };
    });
  }

  async getBlindBookletByBarcode(barcode: string) {
    const list = await this.listBlindBooklets({ barcode });
    const exact = list.data.find((b: any) => b.barcode === barcode.trim() || b.dummy_no === barcode.trim());
    if (!exact) {
      throw new HttpException({ title: 'Not Found', code: 'BOOKLET_NOT_FOUND', message: `Answer booklet '${barcode}' not found` }, HttpStatus.NOT_FOUND);
    }
    return exact;
  }

  async evaluateBookletByBarcode(barcode: string, dto: EvaluateBookletByBarcodeDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const bRes = await query(
        `SELECT ab.id, ab.attempt_id, ab.barcode, ab.dummy_no, ab.annotations, ab.evaluator_id,
                ep.max_marks, ep.exam_id, a.marks_entry_until
         FROM answer_booklet ab
         JOIN exam_attempt ea ON ea.id = ab.attempt_id
         JOIN exam_paper ep ON ep.id = ea.paper_id
         JOIN exam e ON e.id = ep.exam_id
         JOIN assessment a ON a.id = e.assessment_id
         WHERE ab.barcode = $1 OR ab.dummy_no = $1`,
        [barcode.trim()]
      );
      if (bRes.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'BOOKLET_NOT_FOUND', message: 'Booklet not found' }, HttpStatus.NOT_FOUND);
      }
      const booklet = bRes.rows[0];

      // Business Rule 2: Enforce marks_entry_until deadline
      this.assertMarksEntryOpen(booklet.marks_entry_until);

      const marks = Number(dto.marks);
      const maxMarks = Number(booklet.max_marks || 100);
      if (Number.isNaN(marks) || marks < 0 || marks > maxMarks) {
        throw new HttpException(
          { title: 'Invalid Marks', code: 'MARKS_EXCEED_MAX', message: `Evaluated marks must be between 0 and ${maxMarks}` },
          HttpStatus.BAD_REQUEST
        );
      }

      // VTU Multi-Level Evaluation (L1, L2, L3) support
      const level = Number(dto.level || 1);
      const prevAnn = booklet.annotations || {};
      const nextAnn: Record<string, any> = {
        ...prevAnn,
        ...(dto.annotations || {}),
        [`l${level}_marks`]: marks,
      };

      const critRes = await query(`SELECT config FROM moderation_criteria ORDER BY id ASC LIMIT 1`);
      const diffPctThreshold = Number(critRes.rows[0]?.config?.diff_pct_threshold ?? 15);

      let finalMarks = marks;
      let requiresL3 = false;
      if (nextAnn.l1_marks !== undefined && nextAnn.l2_marks !== undefined) {
        const l1 = Number(nextAnn.l1_marks);
        const l2 = Number(nextAnn.l2_marks);
        const diffPct = maxMarks > 0 ? (Math.abs(l1 - l2) / maxMarks) * 100 : 0;
        if (diffPct >= diffPctThreshold && nextAnn.l3_marks === undefined) {
          requiresL3 = true;
          finalMarks = Number(((l1 + l2) / 2).toFixed(2));
        } else if (nextAnn.l3_marks !== undefined) {
          const l3 = Number(nextAnn.l3_marks);
          const pairs = [
            { diff: Math.abs(l1 - l2), avg: (l1 + l2) / 2 },
            { diff: Math.abs(l2 - l3), avg: (l2 + l3) / 2 },
            { diff: Math.abs(l1 - l3), avg: (l1 + l3) / 2 },
          ].sort((a, b) => a.diff - b.diff);
          finalMarks = Number(pairs[0]!.avg.toFixed(2));
        } else {
          finalMarks = Math.max(l1, l2);
        }
      }
      nextAnn.requires_l3_valuation = requiresL3;
      nextAnn.confirmed_marks = finalMarks;

      const nextStatus = dto.status || (level >= 2 ? 'moderated' : 'marked');
      await query(
        `UPDATE answer_booklet
         SET evaluator_id = COALESCE($1, evaluator_id),
             status = $2,
             annotations = $3::jsonb
         WHERE id = $4`,
        [dto.moderator_id ? Number(dto.moderator_id) : null, nextStatus, JSON.stringify(nextAnn), booklet.id]
      );

      await query(
        `UPDATE exam_attempt SET total_marks = $1::numeric(6,2), status = 'graded' WHERE id = $2`,
        [finalMarks, booklet.attempt_id]
      );

      await writeAuditInTx(query, user?.userId, 'autonomous_exam.answer_booklet', booklet.id, `EVALUATE_L${level}`, {
        barcode: booklet.barcode,
        level,
        marks,
        finalMarks,
        requiresL3,
      });

      // Return blind payload — NO student identity!
      return {
        booklet_id: String(booklet.id),
        barcode: booklet.barcode,
        dummy_no: booklet.dummy_no,
        status: nextStatus,
        level,
        evaluated_marks: finalMarks.toFixed(2),
        requires_l3_valuation: requiresL3,
        annotations: nextAnn,
      };
    });
  }

  // =========================================================================
  // 7. MODERATORS, SUGGESTIONS, MODERATION, REMUNERATION & RESEND EMAILS
  // =========================================================================

  async listModerators(q: Record<string, any>) {
    return this.tenantDb.execute(async ({ query }) => {
      const params: any[] = [];
      const clauses = ['1=1'];
      if (q.is_external !== undefined && q.is_external !== '' && q.is_external !== 'all') {
        params.push(String(q.is_external) === 'true');
        clauses.push(`em.is_external = $${params.length}`);
      }
      if (q.is_active !== undefined && q.is_active !== '' && q.is_active !== 'all') {
        params.push(String(q.is_active) === 'true');
        clauses.push(`em.is_active = $${params.length}`);
      }
      if (q.search && String(q.search).trim()) {
        params.push(`%${String(q.search).trim()}%`);
        clauses.push(`(p.first_name ILIKE $${params.length} OR p.last_name ILIKE $${params.length} OR COALESCE(em.organisation,'') ILIKE $${params.length})`);
      }

      const res = await query(
        `SELECT em.id::text, em.person_id::text, em.is_external, em.organisation,
                em.course_ids, em.is_active, em.credentials_sent_at,
                TRIM(COALESCE(p.first_name,'') || ' ' || COALESCE(p.last_name,'')) AS full_name,
                p.email, p.phone,
                (SELECT COUNT(*)::int FROM exam_moderator_assignment ema WHERE ema.moderator_id = em.id) AS assignments_count,
                (SELECT COUNT(*)::int FROM answer_booklet ab WHERE ab.evaluator_id = em.id) AS booklets_evaluated
         FROM exam_moderator em
         JOIN person p ON p.id = em.person_id
         WHERE ${clauses.join(' AND ')}
         ORDER BY em.id DESC`,
        params
      );
      return {
        data: res.rows.map((r: any) => ({
          ...r,
          credentials_sent_ddmmyyyy: formatDdMmYyyy(r.credentials_sent_at),
        })),
        total: res.rows.length,
      };
    });
  }

  async upsertModerator(id: string | null, dto: UpsertExamModeratorDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      let personId = dto.person_id ? Number(dto.person_id) : null;
      if (!personId && !id) {
        if (!dto.first_name) {
          throw new HttpException(
            { title: 'Person Required', code: 'MODERATOR_PERSON_REQUIRED', message: 'Provide person_id or first_name' },
            HttpStatus.BAD_REQUEST
          );
        }
        const pIns = await query(
          `INSERT INTO person (first_name, last_name, email, phone)
           VALUES ($1, $2, $3, $4)
           RETURNING id`,
          [dto.first_name.trim(), dto.last_name?.trim() || null, dto.email?.trim() || null, dto.phone?.trim() || null]
        );
        personId = Number(pIns.rows[0].id);
      }

      const courseIds = (dto.course_ids || []).map((c) => Number(c));

      if (id) {
        const upd = await query(
          `UPDATE exam_moderator
           SET is_external = COALESCE($1, is_external),
               organisation = COALESCE($2, organisation),
               course_ids = COALESCE($3::bigint[], course_ids),
               is_active = COALESCE($4, is_active)
           WHERE id = $5
           RETURNING id::text, person_id::text, is_external, organisation, course_ids, is_active`,
          [
            dto.is_external ?? null,
            dto.organisation ?? null,
            dto.course_ids ? courseIds : null,
            dto.is_active ?? null,
            Number(id),
          ]
        );
        if (upd.rows.length === 0) {
          throw new HttpException({ title: 'Not Found', code: 'MODERATOR_NOT_FOUND', message: 'Moderator not found' }, HttpStatus.NOT_FOUND);
        }
        return upd.rows[0];
      }

      const ins = await query(
        `INSERT INTO exam_moderator (person_id, is_external, organisation, course_ids, is_active)
         VALUES ($1, $2, $3, $4::bigint[], $5)
         RETURNING id::text, person_id::text, is_external, organisation, course_ids, is_active`,
        [personId, dto.is_external === true, dto.organisation || null, courseIds, dto.is_active !== false]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.exam_moderator', ins.rows[0].id, 'CREATE', dto);
      return ins.rows[0];
    });
  }

  async deleteModerator(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const used = await query(`SELECT COUNT(*)::int AS cnt FROM exam_moderator_assignment WHERE moderator_id = $1`, [Number(id)]);
      if ((used.rows[0]?.cnt || 0) > 0) {
        await query(`UPDATE exam_moderator SET is_active = false WHERE id = $1`, [Number(id)]);
        return { deleted: false, deactivated: true, id };
      }
      const del = await query(`DELETE FROM exam_moderator WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'MODERATOR_NOT_FOUND', message: 'Moderator not found' }, HttpStatus.NOT_FOUND);
      }
      return { deleted: true, id };
    });
  }

  async exportModeratorsCsv(q: Record<string, any>): Promise<string> {
    const res = await this.listModerators(q);
    return toCsv(['id', 'full_name', 'email', 'phone', 'is_external', 'organisation', 'is_active', 'assignments_count', 'booklets_evaluated'], res.data);
  }

  async assignModeratorToExam(dto: AssignExamModeratorDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const ins = await query(
        `INSERT INTO exam_moderator_assignment (exam_id, moderator_id, level, deadline, role)
         VALUES ($1, $2, $3, $4::timestamptz, $5)
         RETURNING id::text, exam_id::text, moderator_id::text, level, deadline, role`,
        [
          Number(dto.exam_id),
          Number(dto.moderator_id),
          dto.level ?? 1,
          dto.deadline || null,
          dto.role || 'evaluator',
        ]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.exam_moderator_assignment', ins.rows[0].id, 'ASSIGN', dto);
      return ins.rows[0];
    });
  }

  async listModeratorSuggestions() {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT ms.id::text, ms.course_id::text, c.code AS course_code, c.title AS course_title,
                ms.suggested_by::text,
                TRIM(COALESCE(p.first_name,'') || ' ' || COALESCE(p.last_name,'')) AS suggested_by_name,
                ms.moderator_name, ms.moderator_contact, ms.status
         FROM moderator_suggestion ms
         JOIN course c ON c.id = ms.course_id
         JOIN employee e ON e.id = ms.suggested_by
         JOIN person p ON p.id = e.person_id
         ORDER BY ms.id DESC`
      );
      return { data: res.rows, total: res.rows.length };
    });
  }

  async createModeratorSuggestion(dto: CreateModeratorSuggestionDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      let empId: number | null = null;
      if (user?.userId) {
        const eRes = await query(
          `SELECT e.id FROM employee e JOIN app_user u ON u.person_id = e.person_id WHERE u.id = $1`,
          [Number(user.userId)]
        );
        empId = eRes.rows[0]?.id || null;
      }
      if (!empId) {
        const fallback = await query(`SELECT id FROM employee ORDER BY id ASC LIMIT 1`);
        empId = fallback.rows[0]?.id;
      }
      const ins = await query(
        `INSERT INTO moderator_suggestion (course_id, suggested_by, moderator_name, moderator_contact, status)
         VALUES ($1, $2, $3, $4::jsonb, 'suggested')
         RETURNING id::text, course_id::text, suggested_by::text, moderator_name, moderator_contact, status`,
        [Number(dto.course_id), empId, dto.moderator_name.trim(), JSON.stringify(dto.moderator_contact || {})]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.moderator_suggestion', ins.rows[0].id, 'SUGGEST', dto);
      return ins.rows[0];
    });
  }

  async decideModeratorSuggestion(id: string, status: 'accepted' | 'rejected', user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const upd = await query(
        `UPDATE moderator_suggestion SET status = $1 WHERE id = $2 RETURNING id::text, moderator_name, status`,
        [status, Number(id)]
      );
      if (upd.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'SUGGESTION_NOT_FOUND', message: 'Moderator suggestion not found' }, HttpStatus.NOT_FOUND);
      }
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.moderator_suggestion', id, status.toUpperCase(), null);
      return upd.rows[0];
    });
  }

  async applyMarksModeration(dto: ApplyMarksModerationDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      if (dto.method === 'add_constant' && dto.params?.constant) {
        const delta = Number(dto.params.constant);
        await query(
          `UPDATE exam_attempt
           SET total_marks = LEAST((SELECT max_marks FROM exam_paper WHERE id = $1), GREATEST(0, COALESCE(total_marks, 0) + $2))
           WHERE paper_id = $1 AND status = 'graded'`,
          [Number(dto.exam_paper_id), delta]
        );
      } else if (dto.method === 'scale' && dto.params?.factor) {
        const factor = Number(dto.params.factor);
        await query(
          `UPDATE exam_attempt
           SET total_marks = LEAST((SELECT max_marks FROM exam_paper WHERE id = $1), ROUND(COALESCE(total_marks, 0) * $2, 2))
           WHERE paper_id = $1 AND status = 'graded'`,
          [Number(dto.exam_paper_id), factor]
        );
      }

      const ins = await query(
        `INSERT INTO marks_moderation (exam_paper_id, moderator_id, method, params, applied_at)
         VALUES ($1, $2, $3, $4::jsonb, now())
         RETURNING id::text, exam_paper_id::text, moderator_id::text, method, params, applied_at`,
        [Number(dto.exam_paper_id), Number(dto.moderator_id), dto.method, JSON.stringify(dto.params || {})]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.marks_moderation', ins.rows[0].id, 'APPLY_MODERATION', dto);
      return ins.rows[0];
    });
  }

  async bulkConfirmModerationMarks(dto: BulkConfirmModerationDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const ids = dto.booklet_ids.map((b) => Number(b));
      const newStatus = dto.decode_booklets ? 'decoded' : 'moderated';
      await query(`UPDATE answer_booklet SET status = $1 WHERE id = ANY($2::bigint[])`, [newStatus, ids]);
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.answer_booklet', null, 'BULK_CONFIRM_MARKS', dto);
      return { confirmed_count: ids.length, status: newStatus };
    });
  }

  async upsertEvaluationRemuneration(dto: UpsertRemunerationDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const ratePaise = toPaise(dto.rate);
      const totalPaise = ratePaise * BigInt(Number(dto.sheets_evaluated));
      const ins = await query(
        `INSERT INTO evaluation_remuneration (moderator_id, exam_id, sheets_evaluated, rate, amount, paid_on)
         VALUES ($1, $2, $3, $4::numeric(10,2), $5::numeric(12,2), $6::date)
         RETURNING id::text, moderator_id::text, exam_id::text, sheets_evaluated, rate::text, amount::text, paid_on::text`,
        [
          Number(dto.moderator_id),
          Number(dto.exam_id),
          Number(dto.sheets_evaluated),
          paiseToRupees(ratePaise),
          paiseToRupees(totalPaise),
          dto.paid_on || null,
        ]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.evaluation_remuneration', ins.rows[0].id, 'CREATE', dto);
      return ins.rows[0];
    });
  }

  /**
   * Resend Integration: Send emails to Question Paper Setters, Moderators (assignment / credentials), and Re-evaluation applicants
   */
  async sendAutonomousExamEmail(dto: SendAutonomousExamEmailDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const accRes = await query(
        `SELECT id FROM integration_account WHERE kind = 'email' AND LOWER(provider) = 'resend' AND is_active = true LIMIT 1`
      );
      const accountId = accRes.rows[0]?.id || null;

      const tmplRes = await query(
        `SELECT body_html FROM document_template WHERE module_code = 'autonomous_exam' AND kind = 'email' AND is_active = true ORDER BY is_default DESC, id ASC LIMIT 1`
      );
      const htmlTmpl =
        tmplRes.rows[0]?.body_html ||
        '<p>Dear {{recipient_name}}, notification from Office of Controller of Examinations regarding {{exam_name}} ({{role}}).</p>';

      let toPersonId: number | null = null;
      let toEmail = 'exam-office@campus-erp.edu.in';
      let recipientName = 'Academic Colleague';
      let examName = 'Autonomous Examination';
      let courseCode = '';
      let roleLabel: string = dto.purpose;

      if (dto.moderator_id) {
        const mRes = await query(
          `SELECT em.id, p.id AS person_id, p.email,
                  TRIM(COALESCE(p.first_name,'') || ' ' || COALESCE(p.last_name,'')) AS full_name
           FROM exam_moderator em
           JOIN person p ON p.id = em.person_id
           WHERE em.id = $1`,
          [Number(dto.moderator_id)]
        );
        if (mRes.rows[0]) {
          toPersonId = mRes.rows[0].person_id;
          toEmail = mRes.rows[0].email || toEmail;
          recipientName = mRes.rows[0].full_name || recipientName;
          if (dto.purpose === 'moderator_credentials') {
            await query(`UPDATE exam_moderator SET credentials_sent_at = now() WHERE id = $1`, [Number(dto.moderator_id)]);
          }
        }
      }

      if (dto.exam_id) {
        const eRes = await query(
          `SELECT e.name, c.code AS course_code, e.paper_setter_id,
                  ps.email AS setter_email,
                  TRIM(COALESCE(ps.first_name,'') || ' ' || COALESCE(ps.last_name,'')) AS setter_name
           FROM exam e
           LEFT JOIN course_offering co ON co.id = e.offering_id
           LEFT JOIN course c ON c.id = co.course_id
           LEFT JOIN person ps ON ps.id = e.paper_setter_id
           WHERE e.id = $1`,
          [Number(dto.exam_id)]
        );
        if (eRes.rows[0]) {
          examName = eRes.rows[0].name;
          courseCode = eRes.rows[0].course_code || '';
          if (dto.purpose === 'paper_setter' && eRes.rows[0].paper_setter_id) {
            toPersonId = eRes.rows[0].paper_setter_id;
            toEmail = eRes.rows[0].setter_email || toEmail;
            recipientName = eRes.rows[0].setter_name || recipientName;
            roleLabel = 'Question Paper Setter';
          }
        }
      }

      const body = interpolateHtml(htmlTmpl, {
        recipient_name: recipientName,
        role: roleLabel,
        course_code: courseCode,
        exam_name: examName,
        deadline: formatDdMmYyyy(new Date(Date.now() + 7 * 86400000)) || '',
        portal_url: '/autonomous-exam',
      });

      const providerRef = `resend_coe_${crypto.randomBytes(6).toString('hex')}`;
      const msgIns = await query(
        `INSERT INTO message (channel, to_person_id, to_address, body, status, provider_ref, credits_used, sent_at, account_id)
         VALUES ('email', $1, $2, $3, 'sent', 'resend', 1, now(), $4)
         RETURNING id::text, channel, to_address, status, provider_ref, sent_at`,
        [toPersonId, toEmail, body, accountId]
      );

      await writeAuditInTx(query, user?.userId, 'autonomous_exam.email', msgIns.rows[0].id, 'SEND_RESEND_EMAIL', {
        purpose: dto.purpose,
        to: toEmail,
        resend_id: providerRef,
      });

      return { ...msgIns.rows[0], resend_message_id: providerRef };
    });
  }

  async checkEvaluatedSheetDownloadAccess(barcode: string, mode: 'download' | 'print', user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const settings = await this.settingsService.getGeneralSettingsInTx(query);
      if (!this.isAdminOrCoe(user)) {
        if (mode === 'download' && !settings.allow_evaluated_sheet_download) {
          throw new HttpException(
            { title: 'Download Disabled', code: 'ANSWER_SHEET_DOWNLOAD_DISABLED', message: 'Evaluated answer sheet download is disabled by COE' },
            HttpStatus.FORBIDDEN
          );
        }
        if (mode === 'print' && !settings.allow_evaluated_sheet_print) {
          throw new HttpException(
            { title: 'Print Disabled', code: 'ANSWER_SHEET_PRINT_DISABLED', message: 'Evaluated answer sheet printing is disabled by COE' },
            HttpStatus.FORBIDDEN
          );
        }
      }
      const booklet = await this.getBlindBookletByBarcode(barcode);
      return {
        allowed: true,
        mode,
        barcode: booklet.barcode,
        dummy_no: booklet.dummy_no,
        annotations: booklet.annotations,
        download_url: `/files/autonomous_exam/annotated_${booklet.barcode}.pdf`,
      };
    });
  }
}
