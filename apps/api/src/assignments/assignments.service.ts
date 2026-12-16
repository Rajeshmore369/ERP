import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { TenantDbService } from '../database/tenant-db.service.js';
import {
  ASGN_QUESTION_TYPES,
  ASSIGNMENT_STATUSES,
  ASSIGNMENT_TYPES,
  AsgnCopyAssignmentDto,
  AsgnCreateSubAssignmentDto,
  AsgnImportCsvDto,
  AsgnPrintDto,
  AsgnSaveScreenPreferenceDto,
  AsgnUpdateAssignmentQuestionDto,
  AsgnUpdateSettingsDto,
  AsgnUploadFileDto,
  AsgnUpsertAssignmentDto,
  AsgnUpsertAssignmentQuestionDto,
  AsgnUpsertLearnerLevelRuleDto,
  AsgnUpsertTemplateDto,
} from './dto/assignments.dto.js';

export const DEFAULT_MULTI_LEARNER_LEVELS = [
  { name: 'slow', label: 'Slow Learner', min_pct: 0, max_pct: 39.99, grade: 'D', needs_remedial: true },
  { name: 'developing', label: 'Developing Learner', min_pct: 40, max_pct: 59.99, grade: 'C', needs_remedial: false },
  { name: 'proficient', label: 'Proficient Learner', min_pct: 60, max_pct: 74.99, grade: 'B', needs_remedial: false },
  { name: 'advanced', label: 'Advanced Learner', min_pct: 75, max_pct: 89.99, grade: 'A', needs_remedial: false },
  { name: 'exemplary', label: 'Exemplary / Honours Learner', min_pct: 90, max_pct: 100, grade: 'O', needs_remedial: false },
];

@Injectable()
export class AssignmentsService {
  constructor(private readonly tenantDb: TenantDbService) {}

  // =========================================================================
  // 1. EXACT DECIMAL ARITHMETIC, IST FORMATTING, CSV & EXPORT/IMPORT HELPERS
  // =========================================================================

  toScaledHundredths(val: string | number | null | undefined, fallback = '0.00'): bigint {
    const raw =
      val === null || val === undefined || String(val).trim() === '' ? fallback : String(val).trim();
    if (!/^-?\d+(\.\d+)?$/.test(raw)) {
      throw new HttpException(
        {
          title: 'Invalid Decimal Value',
          code: 'INVALID_DECIMAL_MARKS',
          message: `Value '${raw}' must be a valid decimal number.`,
        },
        HttpStatus.BAD_REQUEST
      );
    }
    const [wholePart, fracPart = ''] = raw.split('.');
    const negative = wholePart.startsWith('-');
    const absWhole = BigInt(negative ? wholePart.slice(1) || '0' : wholePart || '0');
    const padded3 = (fracPart + '000').slice(0, 3);
    let scaled = absWhole * 100n + BigInt(padded3.slice(0, 2));
    if (Number(padded3[2]) >= 5) {
      scaled += 1n;
    }
    return negative && scaled > 0n ? -scaled : scaled;
  }

  fromScaledHundredths(scaled: bigint): string {
    const neg = scaled < 0n;
    const abs = neg ? -scaled : scaled;
    const whole = (abs / 100n).toString();
    const frac = (abs % 100n).toString().padStart(2, '0');
    return `${neg ? '-' : ''}${whole}.${frac}`;
  }

  formatDecimal2(val: string | number | null | undefined, fallback = '10.00'): string {
    return this.fromScaledHundredths(this.toScaledHundredths(val, fallback));
  }

  computePercentage2(numerator: string | number | bigint, denominator: string | number | bigint): string {
    const numScaled = typeof numerator === 'bigint' ? numerator : this.toScaledHundredths(numerator, '0.00');
    const denScaled = typeof denominator === 'bigint' ? denominator : this.toScaledHundredths(denominator, '0.00');
    if (denScaled <= 0n) return '0.00';
    const times = numScaled * 10000n;
    const half = denScaled / 2n;
    const pctScaled = times >= 0n ? (times + half) / denScaled : (times - half) / denScaled;
    return this.fromScaledHundredths(pctScaled);
  }

  classifyMultiLevelPerformance(
    pctStr: string,
    levelsInput?: any[]
  ): { name: string; label: string; grade: string; needs_remedial: boolean } {
    const pct = Number(pctStr);
    const levels =
      Array.isArray(levelsInput) && levelsInput.length > 0 ? levelsInput : DEFAULT_MULTI_LEARNER_LEVELS;

    for (const lv of levels) {
      const min = lv.min_pct !== undefined && lv.min_pct !== null ? Number(lv.min_pct) : 0;
      const max = lv.max_pct !== undefined && lv.max_pct !== null ? Number(lv.max_pct) : 100;
      if (pct >= min && pct <= max + 1e-6) {
        const rawName = String(lv.name || 'proficient').toLowerCase();
        return {
          name: rawName,
          label: lv.label || `${rawName.charAt(0).toUpperCase()}${rawName.slice(1)} Learner`,
          grade: lv.grade || (pct >= 75 ? 'A' : pct >= 60 ? 'B' : pct >= 40 ? 'C' : 'D'),
          needs_remedial: lv.needs_remedial !== undefined ? Boolean(lv.needs_remedial) : rawName === 'slow',
        };
      }
    }

    if (pct < 40) return { name: 'slow', label: 'Slow Learner', grade: 'D', needs_remedial: true };
    if (pct >= 90) return { name: 'exemplary', label: 'Exemplary / Honours Learner', grade: 'O', needs_remedial: false };
    if (pct >= 75) return { name: 'advanced', label: 'Advanced Learner', grade: 'A', needs_remedial: false };
    if (pct >= 60) return { name: 'proficient', label: 'Proficient Learner', grade: 'B', needs_remedial: false };
    return { name: 'developing', label: 'Developing Learner', grade: 'C', needs_remedial: false };
  }

  formatIstDateTime(value: string | Date | null | undefined): string | null {
    if (!value) return null;
    const d = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(d);
  }

  escapeCsv(val: unknown): string {
    if (val === null || val === undefined) return '';
    const s = typeof val === 'object' ? JSON.stringify(val) : String(val);
    if (/[",\r\n]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  }

  private parseCsvLine(line: string): string[] {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQuotes) {
        if (ch === '"' && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          cur += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  }

  parseCsvWithHeaders(csv: string): { headers: string[]; rows: Array<Record<string, string>> } {
    const lines = (csv || '')
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .split('\n')
      .filter((l) => l.trim().length > 0);
    if (lines.length === 0) return { headers: [], rows: [] };
    const headers = this.parseCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
    const rows: Array<Record<string, string>> = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = this.parseCsvLine(lines[i]);
      const obj: Record<string, string> = {};
      headers.forEach((h, idx) => {
        obj[h] = cols[idx] ?? '';
      });
      rows.push(obj);
    }
    return { headers, rows };
  }

  parsePagination(q: Record<string, any>) {
    const page = Math.max(1, Number(q.page) || 1);
    const limit = Math.min(250, Math.max(1, Number(q.limit) || 25));
    const offset = (page - 1) * limit;
    return { page, limit, offset };
  }

  async recordExportJobInTx(
    query: any,
    reportCode: string,
    format: 'csv' | 'pdf',
    filters: Record<string, any>,
    payloadBytes: Buffer,
    userId?: string | number | null
  ) {
    const uid = userId ? Number(userId) : null;
    const ext = format === 'pdf' ? 'pdf' : 'csv';
    const mime = format === 'pdf' ? 'application/pdf' : 'text/csv';
    const fileName = `${reportCode}_${Date.now()}.${ext}`;
    const storageKey = `exports/assignments/${fileName}`;

    const fileRes = await query(
      `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
       VALUES ($1, $2, $3, $4, $5) RETURNING id::text`,
      [storageKey, fileName, mime, payloadBytes.byteLength, uid]
    );
    const fileId = fileRes.rows[0].id;

    const jobRes = await query(
      `INSERT INTO export_job (module_code, report_code, format, filters, status, file_id, created_by)
       VALUES ('assignments', $1, $2, $3::jsonb, 'done', $4, $5) RETURNING id::text`,
      [reportCode, format, JSON.stringify(filters || {}), Number(fileId), uid]
    );

    return { export_job_id: jobRes.rows[0].id, file_id: fileId, file_name: fileName };
  }

  async recordImportJobInTx(
    query: any,
    entity: string,
    csv: string,
    totalRows: number,
    okRows: number,
    errors: Array<{ row: number; field?: string; message: string }>,
    userId?: string | number | null
  ) {
    const uid = userId ? Number(userId) : null;
    const buf = Buffer.from(csv || '', 'utf8');
    const fileName = `import_${entity}_${Date.now()}.csv`;
    const fileRes = await query(
      `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
       VALUES ($1, $2, 'text/csv', $3, $4) RETURNING id::text`,
      [`imports/assignments/${fileName}`, fileName, buf.byteLength, uid]
    );
    const status = errors.length > 0 && okRows === 0 ? 'failed' : 'done';
    const jobRes = await query(
      `INSERT INTO import_job (module_code, entity, file_id, status, total_rows, ok_rows, error_rows, errors, created_by, finished_at)
       VALUES ('assignments', $1, $2, $3, $4, $5, $6, $7::jsonb, $8, now())
       RETURNING id::text`,
      [entity, Number(fileRes.rows[0].id), status, totalRows, okRows, errors.length, JSON.stringify(errors), uid]
    );
    return jobRes.rows[0].id as string;
  }

  async getImportJobErrorsCsv(jobId: string): Promise<string> {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT id::text, entity, status, total_rows, ok_rows, error_rows, errors
         FROM import_job
         WHERE id = $1 AND module_code = 'assignments'`,
        [Number(jobId)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Import Job Not Found', code: 'IMPORT_JOB_NOT_FOUND', message: `Import job '${jobId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const errs: Array<{ row?: number; field?: string; message?: string }> = Array.isArray(res.rows[0].errors)
        ? res.rows[0].errors
        : [];
      const lines = ['row_number,field,error_message'];
      for (const e of errs) {
        lines.push([this.escapeCsv(e.row ?? ''), this.escapeCsv(e.field ?? ''), this.escapeCsv(e.message ?? '')].join(','));
      }
      return lines.join('\n');
    });
  }

  async resolveEmployeeForUserInTx(query: any, user?: any): Promise<number | null> {
    if (!user?.personId) return null;
    const empRes = await query(`SELECT id FROM employee WHERE person_id = $1 LIMIT 1`, [Number(user.personId)]);
    return empRes.rows[0]?.id ? Number(empRes.rows[0].id) : null;
  }

  async getActiveRuleForOfferingInTx(query: any, offeringId: number | string | null) {
    const offNum = offeringId ? Number(offeringId) : null;
    const ruleRes = await query(
      `SELECT id::text, module_code, offering_id::text, levels, remedial_assignment
       FROM learner_level_rule
       WHERE module_code = 'assignments'
         AND (offering_id = $1 OR offering_id IS NULL)
       ORDER BY CASE WHEN offering_id = $1 THEN 0 ELSE 1 END, id DESC
       LIMIT 1`,
      [offNum]
    );
    return (
      ruleRes.rows[0] || {
        id: null,
        module_code: 'assignments',
        offering_id: offNum ? String(offNum) : null,
        levels: DEFAULT_MULTI_LEARNER_LEVELS,
        remedial_assignment: true,
      }
    );
  }

  // =========================================================================
  // 2. SUBJECT LIST & ASSIGNMENT OVERVIEW (Sub-module 1 & 2)
  // =========================================================================

  async getOverview(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const deptId = q.department_id && q.department_id !== 'all' ? Number(q.department_id) : null;
      const termId = q.term_id && q.term_id !== 'all' ? Number(q.term_id) : null;
      const courseId = q.course_id && q.course_id !== 'all' ? Number(q.course_id) : null;

      const kpiRes = await query(
        `SELECT
           COUNT(a.id)::int AS total_assignments,
           COUNT(a.id) FILTER (WHERE a.parent_id IS NULL AND a.assignment_type = 'A')::int AS type_a_count,
           COUNT(a.id) FILTER (WHERE a.parent_id IS NULL AND a.assignment_type = 'B')::int AS type_b_count,
           COUNT(a.id) FILTER (WHERE a.parent_id IS NULL AND a.assignment_type = 'C')::int AS type_c_count,
           COUNT(a.id) FILTER (WHERE a.parent_id IS NOT NULL)::int AS sub_assignments_count,
           COUNT(a.id) FILTER (WHERE a.grading_closed = true)::int AS grading_closed_count,
           COUNT(a.id) FILTER (WHERE a.is_remedial = true)::int AS remedial_count
         FROM assignment a
         JOIN course_offering co ON co.id = a.offering_id
         JOIN course c ON c.id = co.course_id
         WHERE ($1::bigint IS NULL OR c.department_id = $1)
           AND ($2::bigint IS NULL OR co.term_id = $2)
           AND ($3::bigint IS NULL OR co.course_id = $3)`,
        [deptId, termId, courseId]
      );

      const subKpiRes = await query(
        `SELECT
           COUNT(s.id)::int AS total_submissions,
           COUNT(s.id) FILTER (WHERE s.status = 'assigned')::int AS assigned_pending_count,
           COUNT(s.id) FILTER (WHERE s.status = 'submitted')::int AS submitted_awaiting_grading,
           COUNT(s.id) FILTER (WHERE s.status = 'change_requested')::int AS change_requested_count,
           COUNT(s.id) FILTER (WHERE s.status = 'graded')::int AS graded_count,
           COUNT(s.id) FILTER (WHERE s.status = 'unassigned')::int AS unassigned_count
         FROM assignment_submission s
         JOIN assignment a ON a.id = s.assignment_id
         JOIN course_offering co ON co.id = a.offering_id
         JOIN course c ON c.id = co.course_id
         WHERE ($1::bigint IS NULL OR c.department_id = $1)
           AND ($2::bigint IS NULL OR co.term_id = $2)
           AND ($3::bigint IS NULL OR co.course_id = $3)`,
        [deptId, termId, courseId]
      );

      const subjectListRes = await query(
        `SELECT co.id::text AS offering_id,
                c.id::text AS course_id, c.code AS course_code, c.title AS course_title,
                c.credits::text, c.course_kind,
                d.id::text AS department_id, d.code AS department_code,
                t.id::text AS term_id, t.name AS term_name, ay.label AS academic_year_label,
                sec.id::text AS section_id, sec.name AS section_name,
                COUNT(DISTINCT a.id) FILTER (WHERE a.parent_id IS NULL)::int AS main_assignments_count,
                COUNT(DISTINCT a.id) FILTER (WHERE a.assignment_type = 'A' AND a.parent_id IS NULL)::int AS type_a_count,
                COUNT(DISTINCT a.id) FILTER (WHERE a.assignment_type = 'B' AND a.parent_id IS NULL)::int AS type_b_count,
                COUNT(DISTINCT a.id) FILTER (WHERE a.assignment_type = 'C' AND a.parent_id IS NULL)::int AS type_c_count,
                COUNT(DISTINCT a.id) FILTER (WHERE a.parent_id IS NOT NULL)::int AS sub_assignments_count,
                COUNT(s.id) FILTER (WHERE s.status IN ('submitted', 'graded'))::int AS received_submissions,
                COUNT(s.id) FILTER (WHERE s.status = 'graded')::int AS graded_submissions
         FROM course_offering co
         JOIN course c ON c.id = co.course_id
         JOIN department d ON d.id = c.department_id
         JOIN term t ON t.id = co.term_id
         JOIN academic_year ay ON ay.id = t.academic_year_id
         LEFT JOIN section sec ON sec.id = co.section_id
         LEFT JOIN assignment a ON a.offering_id = co.id
         LEFT JOIN assignment_submission s ON s.assignment_id = a.id
         WHERE ($1::bigint IS NULL OR c.department_id = $1)
           AND ($2::bigint IS NULL OR co.term_id = $2)
           AND ($3::bigint IS NULL OR co.course_id = $3)
         GROUP BY co.id, c.id, d.id, t.id, ay.id, sec.id
         ORDER BY c.code ASC, co.id DESC`,
        [deptId, termId, courseId]
      );

      const deptsRes = await query(`SELECT id::text, code, name FROM department ORDER BY code ASC`);
      const termsRes = await query(
        `SELECT t.id::text, t.name, t.seq, ay.label AS academic_year_label
         FROM term t
         JOIN academic_year ay ON ay.id = t.academic_year_id
         ORDER BY ay.starts_on DESC, t.seq ASC`
      );
      const coursesRes = await query(
        `SELECT c.id::text, c.department_id::text, d.code AS department_code, c.code, c.title
         FROM course c
         JOIN department d ON d.id = c.department_id
         ORDER BY c.code ASC`
      );
      const offeringsRes = await query(
        `SELECT co.id::text, co.course_id::text, c.code AS course_code, c.title AS course_title,
                c.department_id::text, d.code AS department_code,
                co.term_id::text, t.name AS term_name, ay.label AS academic_year_label,
                co.section_id::text, sec.name AS section_name
         FROM course_offering co
         JOIN course c ON c.id = co.course_id
         JOIN department d ON d.id = c.department_id
         JOIN term t ON t.id = co.term_id
         JOIN academic_year ay ON ay.id = t.academic_year_id
         LEFT JOIN section sec ON sec.id = co.section_id
         ORDER BY co.id DESC`
      );
      const sectionsRes = await query(
        `SELECT s.id::text, s.name, t.name AS term_name,
                (SELECT COUNT(*)::int FROM student_enrollment se WHERE se.section_id = s.id AND se.status = 'active') AS student_count
         FROM section s
         JOIN term t ON t.id = s.term_id
         ORDER BY s.name ASC`
      );
      const studentsRes = await query(
        `SELECT st.id::text, st.admission_no, st.roll_no,
                COALESCE(st.erp_id, 'ERP-' || st.id::text) AS erp_id,
                COALESCE(st.prn, st.enrollment_no, 'PRN-' || st.admission_no) AS prn,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS full_name,
                se.section_id::text, sec.name AS section_name
         FROM student st
         JOIN person p ON p.id = st.person_id
         LEFT JOIN LATERAL (
           SELECT section_id FROM student_enrollment WHERE student_id = st.id ORDER BY id DESC LIMIT 1
         ) se ON true
         LEFT JOIN section sec ON sec.id = se.section_id
         WHERE st.status = 'active'
         ORDER BY st.roll_no ASC NULLS LAST, st.id ASC
         LIMIT 250`
      );
      const questionsRes = await query(
        `SELECT qu.id::text, qu.course_id::text, c.code AS course_code, qu.qtype, qu.body,
                qu.default_marks::text, qu.bloom_level, co.code AS co_code
         FROM question qu
         JOIN course c ON c.id = qu.course_id
         LEFT JOIN course_outcome co ON co.id = qu.co_id
         WHERE qu.is_active = true
         ORDER BY qu.id DESC
         LIMIT 100`
      );
      const rulesRes = await query(
        `SELECT llr.id::text, llr.module_code, llr.offering_id::text,
                c.code AS course_code, c.title AS course_title,
                llr.levels, llr.remedial_assignment
         FROM learner_level_rule llr
         LEFT JOIN course_offering co ON co.id = llr.offering_id
         LEFT JOIN course c ON c.id = co.course_id
         WHERE llr.module_code = 'assignments'
         ORDER BY llr.id DESC`
      );

      return {
        kpis: {
          ...(kpiRes.rows[0] || {}),
          ...(subKpiRes.rows[0] || {}),
        },
        subject_list: subjectListRes.rows,
        lookups: {
          departments: deptsRes.rows,
          terms: termsRes.rows,
          courses: coursesRes.rows,
          offerings: offeringsRes.rows,
          sections: sectionsRes.rows,
          students: studentsRes.rows,
          questions: questionsRes.rows,
          learner_level_rules: rulesRes.rows,
        },
      };
    });
  }

  // =========================================================================
  // 3. ASSIGNMENTS & SUB-ASSIGNMENTS CRUD, FILE UPLOAD, COPY & CLOSE GRADING
  // =========================================================================

  async uploadFile(dto: AsgnUploadFileDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      const key = `assignments/files/${Date.now()}_${dto.file_name.trim()}`;
      const ins = await query(
        `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id::text, storage_key, file_name, mime_type, size_bytes`,
        [key, dto.file_name.trim(), dto.mime_type || 'application/pdf', dto.size_bytes ?? 48200, uid]
      );
      return ins.rows[0];
    });
  }

  private buildAssignmentFilters(q: Record<string, any>) {
    const deptId = q.department_id && q.department_id !== 'all' ? Number(q.department_id) : null;
    const termId = q.term_id && q.term_id !== 'all' ? Number(q.term_id) : null;
    const courseId = q.course_id && q.course_id !== 'all' ? Number(q.course_id) : null;
    const offeringId = q.offering_id && q.offering_id !== 'all' ? Number(q.offering_id) : null;
    const aType =
      q.assignment_type &&
      q.assignment_type !== 'all' &&
      (ASSIGNMENT_TYPES as readonly string[]).includes(String(q.assignment_type).toUpperCase())
        ? String(q.assignment_type).toUpperCase()
        : null;
    const status =
      q.status && q.status !== 'all' && (ASSIGNMENT_STATUSES as readonly string[]).includes(String(q.status))
        ? String(q.status)
        : null;
    const parentId = q.parent_id && q.parent_id !== 'all' ? Number(q.parent_id) : null;
    const onlySub = q.only_sub_assignments === 'true';
    const onlyMain = q.only_parents === 'true';
    const gradingClosed = q.grading_closed === 'true' ? true : q.grading_closed === 'false' ? false : null;
    const isRemedial = q.is_remedial === 'true' ? true : q.is_remedial === 'false' ? false : null;
    const search = q.search && String(q.search).trim() ? `%${String(q.search).trim()}%` : null;

    const whereSql = `
      WHERE ($1::bigint IS NULL OR c.department_id = $1)
        AND ($2::bigint IS NULL OR co.term_id = $2)
        AND ($3::bigint IS NULL OR co.course_id = $3)
        AND ($4::bigint IS NULL OR a.offering_id = $4)
        AND ($5::text IS NULL OR a.assignment_type = $5)
        AND ($6::text IS NULL OR a.status = $6)
        AND ($7::bigint IS NULL OR a.parent_id = $7)
        AND ($8::boolean = false OR a.parent_id IS NOT NULL)
        AND ($9::boolean = false OR a.parent_id IS NULL)
        AND ($10::boolean IS NULL OR a.grading_closed = $10)
        AND ($11::boolean IS NULL OR a.is_remedial = $11)
        AND (
          $12::text IS NULL
          OR a.title ILIKE $12
          OR COALESCE(a.instructions, '') ILIKE $12
          OR c.code ILIKE $12
          OR c.title ILIKE $12
        )
    `;
    const params = [
      deptId,
      termId,
      courseId,
      offeringId,
      aType,
      status,
      parentId,
      onlySub,
      onlyMain,
      gradingClosed,
      isRemedial,
      search,
    ];
    return { whereSql, params };
  }

  async listAssignments(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const { whereSql, params } = this.buildAssignmentFilters(q);

      const sortMap: Record<string, string> = {
        id: 'a.id',
        title: 'a.title',
        assignment_type: 'a.assignment_type',
        due_at: 'a.due_at',
        max_marks: 'a.max_marks',
        status: 'a.status',
      };
      const sortCol = sortMap[String(q.sort_by || '')] || 'a.id';
      const sortDir = String(q.sort_dir || 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';

      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM assignment a
         JOIN course_offering co ON co.id = a.offering_id
         JOIN course c ON c.id = co.course_id
         ${whereSql}`,
        params
      );

      const rowsRes = await query(
        `SELECT a.id::text, a.offering_id::text, a.parent_id::text, pa.title AS parent_title,
                a.assignment_type, a.title, a.instructions,
                a.file_id::text, sf.file_name, sf.mime_type AS file_mime_type,
                a.max_marks::text, a.due_at, a.is_remedial, a.grading_closed, a.status,
                a.created_by::text, a.created_at,
                c.id::text AS course_id, c.code AS course_code, c.title AS course_title,
                c.department_id::text, d.code AS department_code,
                t.id::text AS term_id, t.name AS term_name,
                sec.id::text AS section_id, sec.name AS section_name,
                (SELECT COUNT(*)::int FROM assignment sub WHERE sub.parent_id = a.id) AS sub_assignments_count,
                (SELECT COUNT(*)::int FROM assignment_question aq WHERE aq.assignment_id = a.id) AS questions_count,
                (SELECT COUNT(*)::int FROM assignment_submission s WHERE s.assignment_id = a.id AND s.status <> 'unassigned') AS assigned_students_count,
                (SELECT COUNT(*)::int FROM assignment_submission s WHERE s.assignment_id = a.id AND s.status IN ('submitted', 'graded')) AS submitted_count,
                (SELECT COUNT(*)::int FROM assignment_submission s WHERE s.assignment_id = a.id AND s.status = 'change_requested') AS change_requested_count,
                (SELECT COUNT(*)::int FROM assignment_submission s WHERE s.assignment_id = a.id AND s.status = 'graded') AS graded_count
         FROM assignment a
         JOIN course_offering co ON co.id = a.offering_id
         JOIN course c ON c.id = co.course_id
         JOIN department d ON d.id = c.department_id
         JOIN term t ON t.id = co.term_id
         LEFT JOIN section sec ON sec.id = co.section_id
         LEFT JOIN assignment pa ON pa.id = a.parent_id
         LEFT JOIN stored_file sf ON sf.id = a.file_id
         ${whereSql}
         ORDER BY ${sortCol} ${sortDir} NULLS LAST, a.id DESC
         LIMIT $13 OFFSET $14`,
        [...params, limit, offset]
      );

      const total = countRes.rows[0]?.total || 0;
      return {
        data: rowsRes.rows.map((r: any) => ({
          ...r,
          due_at_ist: this.formatIstDateTime(r.due_at),
          created_at_ist: this.formatIstDateTime(r.created_at),
        })),
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      };
    });
  }

  async exportAssignmentsCsv(q: Record<string, any> = {}, user?: any) {
    const listed = await this.listAssignments({ ...q, page: 1, limit: 250 });
    const lines = [
      'assignment_id,assignment_type,title,parent_title,course_code,term_name,max_marks,status,grading_closed,is_remedial,questions_count,assigned_students_count,submitted_count,graded_count,due_at_ist',
    ];
    for (const r of listed.data) {
      lines.push(
        [
          r.id,
          r.assignment_type,
          r.title,
          r.parent_title,
          r.course_code,
          r.term_name,
          r.max_marks,
          r.status,
          r.grading_closed,
          r.is_remedial,
          r.questions_count,
          r.assigned_students_count,
          r.submitted_count,
          r.graded_count,
          r.due_at_ist,
        ]
          .map((v) => this.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    return this.tenantDb.execute(async ({ query }) => {
      const exp = await this.recordExportJobInTx(
        query,
        'assignments_register',
        'csv',
        q,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { ...exp, total: listed.data.length, csv };
    });
  }

  getAssignmentsImportTemplate(): string {
    return [
      'offering_id,assignment_type,title,instructions,max_marks,due_at,is_remedial,status',
      '1,A,"Type A Lab Report — Binary Heap Benchmarks","Upload PDF benchmark report and complexity plot.",20.00,2026-12-30T18:00:00Z,false,draft',
      '1,B,"Type B Descriptive Test — Recurrence Proofs","Answer all structured descriptive derivations.",15.00,2026-12-30T18:00:00Z,false,draft',
      '1,C,"Type C Objective Internal Quiz — Graph Algorithms","Select exact objective responses.",10.00,2026-12-30T18:00:00Z,false,draft',
    ].join('\n');
  }

  async importAssignmentsCsv(dto: AsgnImportCsvDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const { rows } = this.parseCsvWithHeaders(dto.csv);
      const errors: Array<{ row: number; field?: string; message: string }> = [];
      let okRows = 0;
      const empId = await this.resolveEmployeeForUserInTx(query, user);

      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const rowNo = i + 2;
        const offeringId = Number(r.offering_id || dto.offering_id || 0);
        if (!offeringId) {
          errors.push({ row: rowNo, field: 'offering_id', message: 'offering_id is required.' });
          continue;
        }
        const offCheck = await query(`SELECT id FROM course_offering WHERE id = $1`, [offeringId]);
        if (offCheck.rows.length === 0) {
          errors.push({ row: rowNo, field: 'offering_id', message: `Offering '${offeringId}' not found.` });
          continue;
        }
        const aType = (r.assignment_type || '').trim().toUpperCase();
        if (!(ASSIGNMENT_TYPES as readonly string[]).includes(aType)) {
          errors.push({ row: rowNo, field: 'assignment_type', message: `Invalid assignment_type '${r.assignment_type}' (must be A, B, or C).` });
          continue;
        }
        const title = (r.title || '').trim();
        if (!title) {
          errors.push({ row: rowNo, field: 'title', message: 'title is required.' });
          continue;
        }
        let maxMarks = '10.00';
        try {
          maxMarks = this.formatDecimal2(r.max_marks || '10.00', '10.00');
        } catch {
          errors.push({ row: rowNo, field: 'max_marks', message: `Invalid max_marks '${r.max_marks}'.` });
          continue;
        }
        const status = (ASSIGNMENT_STATUSES as readonly string[]).includes(r.status) ? r.status : 'draft';
        const isRemedial = String(r.is_remedial || '').toLowerCase() === 'true';

        await query(
          `INSERT INTO assignment (offering_id, assignment_type, title, instructions, max_marks, due_at, is_remedial, status, created_by)
           VALUES ($1, $2, $3, $4, $5::numeric, $6::timestamptz, $7, $8, $9)`,
          [offeringId, aType, title, r.instructions || null, maxMarks, r.due_at || null, isRemedial, status, empId]
        );
        okRows++;
      }

      const jobId = await this.recordImportJobInTx(
        query,
        'assignment',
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

  async getAssignmentInTx(query: any, id: string) {
    const res = await query(
      `SELECT a.id::text, a.offering_id::text, a.parent_id::text, pa.title AS parent_title,
              a.assignment_type, a.title, a.instructions,
              a.file_id::text, sf.file_name, sf.storage_key AS file_storage_key, sf.mime_type AS file_mime_type,
              a.max_marks::text, a.due_at, a.is_remedial, a.grading_closed, a.status,
              a.created_by::text, a.created_at,
              c.id::text AS course_id, c.code AS course_code, c.title AS course_title,
              c.department_id::text, d.code AS department_code,
              t.id::text AS term_id, t.name AS term_name,
              sec.id::text AS section_id, sec.name AS section_name
       FROM assignment a
       JOIN course_offering co ON co.id = a.offering_id
       JOIN course c ON c.id = co.course_id
       JOIN department d ON d.id = c.department_id
       JOIN term t ON t.id = co.term_id
       LEFT JOIN section sec ON sec.id = co.section_id
       LEFT JOIN assignment pa ON pa.id = a.parent_id
       LEFT JOIN stored_file sf ON sf.id = a.file_id
       WHERE a.id = $1`,
      [Number(id)]
    );
    if (res.rows.length === 0) {
      throw new HttpException(
        { title: 'Assignment Not Found', code: 'ASSIGNMENT_NOT_FOUND', message: `Assignment '${id}' not found.` },
        HttpStatus.NOT_FOUND
      );
    }
    const row = res.rows[0];

    const subRes = await query(
      `SELECT sub.id::text, sub.parent_id::text, sub.assignment_type, sub.title, sub.instructions,
              sub.file_id::text, sf.file_name, sub.max_marks::text, sub.due_at,
              sub.is_remedial, sub.grading_closed, sub.status,
              (SELECT COUNT(*)::int FROM assignment_submission s WHERE s.assignment_id = sub.id AND s.status <> 'unassigned') AS assigned_count,
              (SELECT COUNT(*)::int FROM assignment_submission s WHERE s.assignment_id = sub.id AND s.status = 'graded') AS graded_count
       FROM assignment sub
       LEFT JOIN stored_file sf ON sf.id = sub.file_id
       WHERE sub.parent_id = $1
       ORDER BY sub.id ASC`,
      [Number(id)]
    );

    const qRes = await query(
      `SELECT aq.assignment_id::text, aq.question_id::text, aq.seq, aq.marks::text,
              qu.qtype, qu.body, qu.options, qu.answer_key, qu.explanation,
              qu.bloom_level, co.code AS co_code, pi.code AS pi_code
       FROM assignment_question aq
       JOIN question qu ON qu.id = aq.question_id
       LEFT JOIN course_outcome co ON co.id = qu.co_id
       LEFT JOIN performance_indicator pi ON pi.id = qu.pi_id
       WHERE aq.assignment_id = $1
       ORDER BY aq.seq ASC, aq.question_id ASC`,
      [Number(id)]
    );

    const countsRes = await query(
      `SELECT
         COUNT(*)::int AS total_rows,
         COUNT(*) FILTER (WHERE status = 'assigned')::int AS assigned,
         COUNT(*) FILTER (WHERE status = 'submitted')::int AS submitted,
         COUNT(*) FILTER (WHERE status = 'change_requested')::int AS change_requested,
         COUNT(*) FILTER (WHERE status = 'graded')::int AS graded,
         COUNT(*) FILTER (WHERE status = 'unassigned')::int AS unassigned
       FROM assignment_submission
       WHERE assignment_id = $1`,
      [Number(id)]
    );

    const rule = await this.getActiveRuleForOfferingInTx(query, row.offering_id);

    return {
      ...row,
      due_at_ist: this.formatIstDateTime(row.due_at),
      created_at_ist: this.formatIstDateTime(row.created_at),
      sub_assignments: subRes.rows.map((s: any) => ({
        ...s,
        due_at_ist: this.formatIstDateTime(s.due_at),
      })),
      questions: qRes.rows,
      submission_counts: countsRes.rows[0] || {
        total_rows: 0,
        assigned: 0,
        submitted: 0,
        change_requested: 0,
        graded: 0,
        unassigned: 0,
      },
      learner_level_rule: rule,
    };
  }

  async getAssignment(id: string) {
    return this.tenantDb.execute(async ({ query }) => this.getAssignmentInTx(query, id));
  }

  async upsertAssignment(dto: AsgnUpsertAssignmentDto, user?: any, id?: string) {
    const savedId = await this.tenantDb.execute(async ({ query }) => {
      const offeringId = Number(dto.offering_id);
      const offCheck = await query(`SELECT id FROM course_offering WHERE id = $1`, [offeringId]);
      if (offCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Course Offering Not Found', code: 'OFFERING_NOT_FOUND', message: `Offering '${dto.offering_id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      const parentId =
        dto.parent_id !== undefined && dto.parent_id !== null && String(dto.parent_id) !== ''
          ? Number(dto.parent_id)
          : null;
      if (parentId !== null) {
        const pCheck = await query(`SELECT id FROM assignment WHERE id = $1`, [parentId]);
        if (pCheck.rows.length === 0) {
          throw new HttpException(
            { title: 'Parent Assignment Not Found', code: 'PARENT_ASSIGNMENT_NOT_FOUND', message: `Parent '${parentId}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
      }

      let fileId =
        dto.file_id !== undefined && dto.file_id !== null && String(dto.file_id) !== '' ? Number(dto.file_id) : null;
      if (!fileId && dto.file_name) {
        const uid = user?.userId ? Number(user.userId) : null;
        const sf = await query(
          `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
           VALUES ($1, $2, 'application/pdf', 52400, $3) RETURNING id`,
          [`assignments/type_a/${Date.now()}_${dto.file_name.trim()}`, dto.file_name.trim(), uid]
        );
        fileId = Number(sf.rows[0].id);
      }

      const maxMarks =
        dto.max_marks !== undefined && dto.max_marks !== null && String(dto.max_marks) !== ''
          ? this.formatDecimal2(dto.max_marks, '20.00')
          : '20.00';

      if (id) {
        const cur = await query(`SELECT id, file_id FROM assignment WHERE id = $1`, [Number(id)]);
        if (cur.rows.length === 0) {
          throw new HttpException(
            { title: 'Assignment Not Found', code: 'ASSIGNMENT_NOT_FOUND', message: `Assignment '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        await query(
          `UPDATE assignment
           SET offering_id = $1,
               parent_id = $2,
               assignment_type = $3,
               title = $4,
               instructions = $5,
               file_id = COALESCE($6, file_id),
               max_marks = $7::numeric,
               due_at = COALESCE($8::timestamptz, due_at),
               is_remedial = COALESCE($9, is_remedial),
               grading_closed = COALESCE($10, grading_closed),
               status = COALESCE($11, status)
           WHERE id = $12`,
          [
            offeringId,
            parentId,
            dto.assignment_type,
            dto.title.trim(),
            dto.instructions ?? null,
            fileId,
            maxMarks,
            dto.due_at || null,
            dto.is_remedial ?? null,
            dto.grading_closed ?? null,
            dto.status || null,
            Number(id),
          ]
        );
        return id;
      }

      const createdBy = dto.created_by ? Number(dto.created_by) : await this.resolveEmployeeForUserInTx(query, user);
      const ins = await query(
        `INSERT INTO assignment (
           offering_id, parent_id, assignment_type, title, instructions,
           file_id, max_marks, due_at, is_remedial, grading_closed, status, created_by
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7::numeric, $8::timestamptz, $9, $10, $11, $12)
         RETURNING id::text`,
        [
          offeringId,
          parentId,
          dto.assignment_type,
          dto.title.trim(),
          dto.instructions ?? null,
          fileId,
          maxMarks,
          dto.due_at || null,
          dto.is_remedial ?? false,
          dto.grading_closed ?? false,
          dto.status || 'draft',
          createdBy,
        ]
      );
      return ins.rows[0].id as string;
    });
    return this.getAssignment(savedId);
  }

  async createSubAssignment(parentId: string, dto: AsgnCreateSubAssignmentDto, user?: any) {
    const parent = await this.getAssignment(parentId);
    return this.upsertAssignment(
      {
        offering_id: parent.offering_id,
        parent_id: parentId,
        assignment_type: (dto.assignment_type || parent.assignment_type) as 'A' | 'B' | 'C',
        title: dto.title,
        instructions: dto.instructions ?? parent.instructions,
        file_id: dto.file_id,
        file_name: dto.file_name,
        max_marks: dto.max_marks ?? parent.max_marks,
        due_at: dto.due_at ?? parent.due_at,
        is_remedial: dto.is_remedial ?? parent.is_remedial,
        status: 'draft',
      },
      user
    );
  }

  async copyAssignment(id: string, dto: AsgnCopyAssignmentDto = {}, user?: any) {
    const newId = await this.tenantDb.execute(async ({ query }) => {
      const src = await query(`SELECT * FROM assignment WHERE id = $1`, [Number(id)]);
      if (src.rows.length === 0) {
        throw new HttpException(
          { title: 'Assignment Not Found', code: 'ASSIGNMENT_NOT_FOUND', message: `Assignment '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const s = src.rows[0];
      const empId = await this.resolveEmployeeForUserInTx(query, user);
      const targetOfferingId = dto.offering_id ? Number(dto.offering_id) : Number(s.offering_id);
      const copyTitle = (dto.title && dto.title.trim()) || `${s.title} (Copy)`;

      const ins = await query(
        `INSERT INTO assignment (
           offering_id, parent_id, assignment_type, title, instructions,
           file_id, max_marks, due_at, is_remedial, grading_closed, status, created_by
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::timestamptz, $9, false, 'draft', $10)
         RETURNING id::text`,
        [
          targetOfferingId,
          s.parent_id,
          s.assignment_type,
          copyTitle,
          s.instructions,
          s.file_id,
          s.max_marks,
          dto.due_at !== undefined ? dto.due_at : s.due_at,
          s.is_remedial,
          empId || s.created_by,
        ]
      );
      const copiedId = Number(ins.rows[0].id);

      await query(
        `INSERT INTO assignment_question (assignment_id, question_id, seq, marks)
         SELECT $1, question_id, seq, marks
         FROM assignment_question
         WHERE assignment_id = $2
         ORDER BY seq ASC`,
        [copiedId, Number(id)]
      );

      // Copy child sub-assignments if any
      const children = await query(`SELECT * FROM assignment WHERE parent_id = $1 ORDER BY id ASC`, [Number(id)]);
      for (const ch of children.rows) {
        const chIns = await query(
          `INSERT INTO assignment (
             offering_id, parent_id, assignment_type, title, instructions,
             file_id, max_marks, due_at, is_remedial, grading_closed, status, created_by
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, false, 'draft', $10)
           RETURNING id`,
          [
            targetOfferingId,
            copiedId,
            ch.assignment_type,
            ch.title,
            ch.instructions,
            ch.file_id,
            ch.max_marks,
            ch.due_at,
            ch.is_remedial,
            empId || ch.created_by,
          ]
        );
        await query(
          `INSERT INTO assignment_question (assignment_id, question_id, seq, marks)
           SELECT $1, question_id, seq, marks
           FROM assignment_question
           WHERE assignment_id = $2`,
          [Number(chIns.rows[0].id), Number(ch.id)]
        );
      }

      return String(copiedId);
    });
    return this.getAssignment(newId);
  }

  /**
   * Business Rule 1: Closing grading locks marks.
   */
  async setGradingClosed(id: string, closed: boolean) {
    await this.tenantDb.execute(async ({ query }) => {
      const cur = await query(`SELECT id, status FROM assignment WHERE id = $1`, [Number(id)]);
      if (cur.rows.length === 0) {
        throw new HttpException(
          { title: 'Assignment Not Found', code: 'ASSIGNMENT_NOT_FOUND', message: `Assignment '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const nextStatus = closed ? 'closed' : cur.rows[0].status === 'closed' ? 'assigned' : cur.rows[0].status;
      await query(`UPDATE assignment SET grading_closed = $1, status = $2 WHERE id = $3`, [
        closed,
        nextStatus,
        Number(id),
      ]);
    });
    return this.getAssignment(id);
  }

  async deleteAssignment(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const cur = await query(`SELECT id, grading_closed FROM assignment WHERE id = $1`, [Number(id)]);
      if (cur.rows.length === 0) {
        throw new HttpException(
          { title: 'Assignment Not Found', code: 'ASSIGNMENT_NOT_FOUND', message: `Assignment '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      if (cur.rows[0].grading_closed) {
        throw new HttpException(
          {
            title: 'Grading Closed Assignment Locked',
            code: 'GRADING_CLOSED_CANNOT_DELETE',
            message: 'Reopen grading before deleting a locked assignment.',
          },
          HttpStatus.CONFLICT
        );
      }
      // Delete sub-assignments first so self-FK parent_id never blocks deletion
      await query(`DELETE FROM assignment WHERE parent_id = $1`, [Number(id)]);
      await query(`DELETE FROM assignment WHERE id = $1`, [Number(id)]);
      return { deleted: true, id: String(id) };
    });
  }

  // =========================================================================
  // 4. ASSIGNMENT QUESTIONS (table: assignment_question for Type B & Type C)
  // =========================================================================

  async listAssignmentQuestions(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const assignmentId = q.assignment_id && q.assignment_id !== 'all' ? Number(q.assignment_id) : null;
      const aType =
        q.assignment_type && q.assignment_type !== 'all' ? String(q.assignment_type).toUpperCase() : null;
      const search = q.search && String(q.search).trim() ? `%${String(q.search).trim()}%` : null;

      const whereSql = `
        WHERE ($1::bigint IS NULL OR aq.assignment_id = $1)
          AND ($2::text IS NULL OR a.assignment_type = $2)
          AND ($3::text IS NULL OR qu.body ILIKE $3 OR a.title ILIKE $3)
      `;
      const params = [assignmentId, aType, search];

      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM assignment_question aq
         JOIN assignment a ON a.id = aq.assignment_id
         JOIN question qu ON qu.id = aq.question_id
         ${whereSql}`,
        params
      );

      const rowsRes = await query(
        `SELECT aq.assignment_id::text, a.title AS assignment_title, a.assignment_type,
                aq.question_id::text, aq.seq, aq.marks::text,
                qu.qtype, qu.body, qu.options, qu.answer_key, qu.explanation,
                qu.bloom_level, co.code AS co_code, pi.code AS pi_code
         FROM assignment_question aq
         JOIN assignment a ON a.id = aq.assignment_id
         JOIN question qu ON qu.id = aq.question_id
         LEFT JOIN course_outcome co ON co.id = qu.co_id
         LEFT JOIN performance_indicator pi ON pi.id = qu.pi_id
         ${whereSql}
         ORDER BY aq.assignment_id DESC, aq.seq ASC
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

  async exportAssignmentQuestionsCsv(q: Record<string, any> = {}, user?: any) {
    const listed = await this.listAssignmentQuestions({ ...q, page: 1, limit: 250 });
    const lines = ['assignment_id,assignment_title,assignment_type,seq,question_id,qtype,marks,co_code,bloom_level,body'];
    for (const r of listed.data) {
      lines.push(
        [
          r.assignment_id,
          r.assignment_title,
          r.assignment_type,
          r.seq,
          r.question_id,
          r.qtype,
          r.marks,
          r.co_code,
          r.bloom_level,
          r.body,
        ]
          .map((v) => this.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    return this.tenantDb.execute(async ({ query }) => {
      const exp = await this.recordExportJobInTx(
        query,
        'assignment_questions',
        'csv',
        q,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { ...exp, total: listed.data.length, csv };
    });
  }

  getAssignmentQuestionsImportTemplate(): string {
    return [
      'assignment_id,qtype,body,option_a,option_b,option_c,option_d,correct_answer,marks,bloom_level',
      '1,descriptive,"Prove that bottom-up binary heap construction runs in linear O(n) worst-case time.",,,,,"State height bound and sum geometric series.",5.00,4',
      '1,mcq_single,"What is the worst-case time complexity of AVL tree insertion?",O(log n),O(n),O(n log n),O(1),A,2.00,2',
    ].join('\n');
  }

  async importAssignmentQuestionsCsv(dto: AsgnImportCsvDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const { rows } = this.parseCsvWithHeaders(dto.csv);
      const errors: Array<{ row: number; field?: string; message: string }> = [];
      let okRows = 0;
      const empId = await this.resolveEmployeeForUserInTx(query, user);

      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const rowNo = i + 2;
        const asgnId = Number(r.assignment_id || dto.assignment_id || 0);
        if (!asgnId) {
          errors.push({ row: rowNo, field: 'assignment_id', message: 'assignment_id is required.' });
          continue;
        }
        const aRes = await query(
          `SELECT a.id, a.grading_closed, co.course_id
           FROM assignment a
           JOIN course_offering co ON co.id = a.offering_id
           WHERE a.id = $1`,
          [asgnId]
        );
        if (aRes.rows.length === 0) {
          errors.push({ row: rowNo, field: 'assignment_id', message: `Assignment '${asgnId}' not found.` });
          continue;
        }
        if (aRes.rows[0].grading_closed) {
          errors.push({ row: rowNo, field: 'assignment_id', message: 'Grading is closed for this assignment.' });
          continue;
        }
        const qtype = (r.qtype || 'descriptive').trim().toLowerCase();
        if (!(ASGN_QUESTION_TYPES as readonly string[]).includes(qtype)) {
          errors.push({ row: rowNo, field: 'qtype', message: `Invalid qtype '${r.qtype}'.` });
          continue;
        }
        const body = (r.body || '').trim();
        if (!body) {
          errors.push({ row: rowNo, field: 'body', message: 'body is required.' });
          continue;
        }
        let marks = '2.00';
        try {
          marks = this.formatDecimal2(r.marks || '2.00', '2.00');
        } catch {
          errors.push({ row: rowNo, field: 'marks', message: `Invalid marks '${r.marks}'.` });
          continue;
        }

        let options: any = null;
        let answerKey: any = {};
        const corr = (r.correct_answer || '').trim();
        if (qtype === 'mcq_single' || qtype === 'mcq_multi') {
          const opts: any[] = [];
          if (r.option_a) opts.push({ key: 'A', text: r.option_a });
          if (r.option_b) opts.push({ key: 'B', text: r.option_b });
          if (r.option_c) opts.push({ key: 'C', text: r.option_c });
          if (r.option_d) opts.push({ key: 'D', text: r.option_d });
          if (opts.length < 2) {
            errors.push({ row: rowNo, field: 'option_a', message: 'MCQ requires at least 2 options.' });
            continue;
          }
          options = opts;
          answerKey =
            qtype === 'mcq_single'
              ? { correct: corr.toUpperCase() || 'A' }
              : {
                  correct: corr
                    .split(/[|;,]/)
                    .map((x) => x.trim().toUpperCase())
                    .filter(Boolean),
                };
        } else if (qtype === 'true_false') {
          options = [
            { key: 'true', text: 'True' },
            { key: 'false', text: 'False' },
          ];
          answerKey = { correct: ['true', '1', 't', 'yes'].includes(corr.toLowerCase()) };
        } else if (qtype === 'one_word') {
          answerKey = { text: corr };
        } else if (qtype === 'numeric') {
          answerKey = { numeric: Number(corr || 0), tolerance: 0 };
        } else {
          answerKey = { rubric: corr || 'Descriptive grading rubric' };
        }

        const qIns = await query(
          `INSERT INTO question (course_id, bloom_level, qtype, body, options, answer_key, default_marks, created_by, is_active)
           VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7::numeric, $8, true)
           RETURNING id`,
          [
            Number(aRes.rows[0].course_id),
            r.bloom_level ? Number(r.bloom_level) : null,
            qtype,
            body,
            options ? JSON.stringify(options) : null,
            JSON.stringify(answerKey),
            marks,
            empId,
          ]
        );
        const seqRes = await query(
          `SELECT COALESCE(MAX(seq), 0)::int AS max_seq FROM assignment_question WHERE assignment_id = $1`,
          [asgnId]
        );
        await query(
          `INSERT INTO assignment_question (assignment_id, question_id, seq, marks)
           VALUES ($1, $2, $3, $4::numeric)`,
          [asgnId, Number(qIns.rows[0].id), Number(seqRes.rows[0]?.max_seq || 0) + 1, marks]
        );
        okRows++;
      }

      const jobId = await this.recordImportJobInTx(
        query,
        'assignment_question',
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

  async getAssignmentQuestion(assignmentId: string, questionId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT aq.assignment_id::text, aq.question_id::text, aq.seq, aq.marks::text,
                qu.qtype, qu.body, qu.options, qu.answer_key, qu.explanation, qu.bloom_level
         FROM assignment_question aq
         JOIN question qu ON qu.id = aq.question_id
         WHERE aq.assignment_id = $1 AND aq.question_id = $2`,
        [Number(assignmentId), Number(questionId)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Assignment Question Not Found',
            code: 'ASSIGNMENT_QUESTION_NOT_FOUND',
            message: `Question '${questionId}' not mapped to assignment '${assignmentId}'.`,
          },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async addAssignmentQuestions(dto: AsgnUpsertAssignmentQuestionDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const asgnId = Number(dto.assignment_id);
      const aRes = await query(
        `SELECT a.id, a.assignment_type, a.grading_closed, co.course_id
         FROM assignment a
         JOIN course_offering co ON co.id = a.offering_id
         WHERE a.id = $1`,
        [asgnId]
      );
      if (aRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Assignment Not Found', code: 'ASSIGNMENT_NOT_FOUND', message: `Assignment '${dto.assignment_id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      if (aRes.rows[0].grading_closed) {
        throw new HttpException(
          {
            title: 'Grading Closed',
            code: 'GRADING_CLOSED_MARKS_LOCKED',
            message: 'Cannot modify assignment questions after grading is closed.',
          },
          HttpStatus.CONFLICT
        );
      }

      const seqRes = await query(
        `SELECT COALESCE(MAX(seq), 0)::int AS max_seq FROM assignment_question WHERE assignment_id = $1`,
        [asgnId]
      );
      let nextSeq = dto.seq ?? Number(seqRes.rows[0]?.max_seq || 0) + 1;

      const targetQIds: number[] = [];
      if (Array.isArray(dto.question_ids) && dto.question_ids.length > 0) {
        for (const q of dto.question_ids) targetQIds.push(Number(q));
      } else if (dto.question_id !== undefined && dto.question_id !== null && String(dto.question_id) !== '') {
        targetQIds.push(Number(dto.question_id));
      } else if (dto.body) {
        // Create question inline for Type B (descriptive) or Type C (objective)
        const defaultQType =
          dto.qtype || (aRes.rows[0].assignment_type === 'B' ? 'descriptive' : 'mcq_single');
        const marks = this.formatDecimal2(dto.marks ?? '5.00', '5.00');
        const empId = await this.resolveEmployeeForUserInTx(query, user);

        let options = dto.options ?? null;
        if (defaultQType === 'true_false' && !Array.isArray(options)) {
          options = [
            { key: 'true', text: 'True' },
            { key: 'false', text: 'False' },
          ];
        }

        const qIns = await query(
          `INSERT INTO question (
             course_id, co_id, pi_id, bloom_level, qtype, body,
             options, answer_key, default_marks, created_by, explanation, is_active
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, $9::numeric, $10, $11, true)
           RETURNING id`,
          [
            Number(aRes.rows[0].course_id),
            dto.co_id ? Number(dto.co_id) : null,
            dto.pi_id ? Number(dto.pi_id) : null,
            dto.bloom_level ?? null,
            defaultQType,
            dto.body.trim(),
            options ? JSON.stringify(options) : null,
            dto.answer_key ? JSON.stringify(dto.answer_key) : null,
            marks,
            empId,
            dto.explanation ?? null,
          ]
        );
        targetQIds.push(Number(qIns.rows[0].id));
      } else {
        throw new HttpException(
          {
            title: 'Question Required',
            code: 'QUESTION_REQUIRED',
            message: 'Provide question_id, question_ids, or question body to create a new question.',
          },
          HttpStatus.BAD_REQUEST
        );
      }

      const added: any[] = [];
      for (const qId of targetQIds) {
        const qCheck = await query(`SELECT id, default_marks FROM question WHERE id = $1`, [qId]);
        if (qCheck.rows.length === 0) {
          throw new HttpException(
            { title: 'Question Not Found', code: 'QUESTION_NOT_FOUND', message: `Question '${qId}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        const marks =
          dto.marks !== undefined
            ? this.formatDecimal2(dto.marks, '5.00')
            : this.formatDecimal2(qCheck.rows[0].default_marks, '2.00');

        const ins = await query(
          `INSERT INTO assignment_question (assignment_id, question_id, seq, marks)
           VALUES ($1, $2, $3, $4::numeric)
           ON CONFLICT (assignment_id, question_id)
           DO UPDATE SET seq = EXCLUDED.seq, marks = EXCLUDED.marks
           RETURNING assignment_id::text, question_id::text, seq, marks::text`,
          [asgnId, qId, nextSeq++, marks]
        );
        added.push(ins.rows[0]);
      }

      return added.length === 1 ? added[0] : { added_count: added.length, items: added };
    });
  }

  async updateAssignmentQuestion(assignmentId: string, questionId: string, dto: AsgnUpdateAssignmentQuestionDto) {
    await this.tenantDb.execute(async ({ query }) => {
      const cur = await query(
        `SELECT aq.seq, aq.marks, a.grading_closed
         FROM assignment_question aq
         JOIN assignment a ON a.id = aq.assignment_id
         WHERE aq.assignment_id = $1 AND aq.question_id = $2`,
        [Number(assignmentId), Number(questionId)]
      );
      if (cur.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Assignment Question Not Found',
            code: 'ASSIGNMENT_QUESTION_NOT_FOUND',
            message: `Question '${questionId}' not found in assignment '${assignmentId}'.`,
          },
          HttpStatus.NOT_FOUND
        );
      }
      if (cur.rows[0].grading_closed) {
        throw new HttpException(
          {
            title: 'Grading Closed',
            code: 'GRADING_CLOSED_MARKS_LOCKED',
            message: 'Cannot edit assignment questions after grading is closed.',
          },
          HttpStatus.CONFLICT
        );
      }

      const marks = dto.marks !== undefined ? this.formatDecimal2(dto.marks, '2.00') : cur.rows[0].marks;
      const seq = dto.seq ?? cur.rows[0].seq;
      await query(
        `UPDATE assignment_question SET seq = $1, marks = $2::numeric WHERE assignment_id = $3 AND question_id = $4`,
        [seq, marks, Number(assignmentId), Number(questionId)]
      );

      if (dto.body !== undefined || dto.options !== undefined || dto.answer_key !== undefined) {
        await query(
          `UPDATE question
           SET body = COALESCE($1, body),
               options = COALESCE($2::jsonb, options),
               answer_key = COALESCE($3::jsonb, answer_key)
           WHERE id = $4`,
          [
            dto.body ? dto.body.trim() : null,
            dto.options !== undefined ? JSON.stringify(dto.options) : null,
            dto.answer_key !== undefined ? JSON.stringify(dto.answer_key) : null,
            Number(questionId),
          ]
        );
      }
    });
    return this.getAssignmentQuestion(assignmentId, questionId);
  }

  async removeAssignmentQuestion(assignmentId: string, questionId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const aCheck = await query(`SELECT grading_closed FROM assignment WHERE id = $1`, [Number(assignmentId)]);
      if (aCheck.rows[0]?.grading_closed) {
        throw new HttpException(
          {
            title: 'Grading Closed',
            code: 'GRADING_CLOSED_MARKS_LOCKED',
            message: 'Cannot delete assignment questions after grading is closed.',
          },
          HttpStatus.CONFLICT
        );
      }
      const res = await query(
        `DELETE FROM assignment_question
         WHERE assignment_id = $1 AND question_id = $2
         RETURNING assignment_id::text, question_id::text`,
        [Number(assignmentId), Number(questionId)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Assignment Question Not Found',
            code: 'ASSIGNMENT_QUESTION_NOT_FOUND',
            message: `Question '${questionId}' not found in assignment '${assignmentId}'.`,
          },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, assignment_id: String(assignmentId), question_id: String(questionId) };
    });
  }

  // =========================================================================
  // 5. ENHANCED MULTI-LEVEL LEARNER STATUS RULES (learner_level_rule)
  // =========================================================================

  async listLearnerLevelRules(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const offeringId = q.offering_id && q.offering_id !== 'all' ? Number(q.offering_id) : null;

      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM learner_level_rule llr
         WHERE llr.module_code = 'assignments'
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
         WHERE llr.module_code = 'assignments'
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
    const lines = ['rule_id,module_code,course_code,term_name,levels_count,remedial_assignment,levels_json'];
    for (const r of listed.data) {
      lines.push(
        [
          r.id,
          r.module_code,
          r.course_code || 'Institution Default',
          r.term_name || 'All',
          Array.isArray(r.levels) ? r.levels.length : 0,
          r.remedial_assignment,
          r.levels,
        ]
          .map((v) => this.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    return this.tenantDb.execute(async ({ query }) => {
      const exp = await this.recordExportJobInTx(
        query,
        'assignments_learner_level_rules',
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
         WHERE llr.id = $1 AND llr.module_code = 'assignments'`,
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

  async upsertLearnerLevelRule(dto: AsgnUpsertLearnerLevelRuleDto, id?: string) {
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
      const levels = Array.isArray(dto.levels) && dto.levels.length > 0 ? dto.levels : DEFAULT_MULTI_LEARNER_LEVELS;

      if (id) {
        const cur = await query(`SELECT id FROM learner_level_rule WHERE id = $1 AND module_code = 'assignments'`, [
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
         VALUES ('assignments', $1, $2::jsonb, $3)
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
        `DELETE FROM learner_level_rule WHERE id = $1 AND module_code = 'assignments' RETURNING id::text`,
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
  // 6. COURSE FILE ADMIN VIEW & TYPE A/B/C/SUB-ASSIGNMENT REPORTS
  // =========================================================================

  /**
   * Assignment Module – Admin Access to View Submitted Assignments via Course File
   */
  async getCourseFileSubmissionsView(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const offeringId = q.offering_id && q.offering_id !== 'all' ? Number(q.offering_id) : null;
      const courseId = q.course_id && q.course_id !== 'all' ? Number(q.course_id) : null;

      const assignmentsRes = await query(
        `SELECT a.id::text, a.offering_id::text, a.parent_id::text, pa.title AS parent_title,
                a.assignment_type, a.title, a.instructions, a.max_marks::text,
                a.due_at, a.is_remedial, a.grading_closed, a.status,
                sf.file_name AS reference_file_name,
                c.code AS course_code, c.title AS course_title,
                t.name AS term_name, sec.name AS section_name
         FROM assignment a
         JOIN course_offering co ON co.id = a.offering_id
         JOIN course c ON c.id = co.course_id
         JOIN term t ON t.id = co.term_id
         LEFT JOIN section sec ON sec.id = co.section_id
         LEFT JOIN assignment pa ON pa.id = a.parent_id
         LEFT JOIN stored_file sf ON sf.id = a.file_id
         WHERE ($1::bigint IS NULL OR a.offering_id = $1)
           AND ($2::bigint IS NULL OR co.course_id = $2)
         ORDER BY c.code ASC, a.id DESC`,
        [offeringId, courseId]
      );

      const submissionsRes = await query(
        `SELECT s.id::text AS submission_id, s.assignment_id::text,
                a.title AS assignment_title, a.assignment_type, a.max_marks::text,
                c.code AS course_code, c.title AS course_title,
                st.id::text AS student_id, st.roll_no,
                COALESCE(st.erp_id, 'ERP-' || st.id::text) AS erp_id,
                COALESCE(st.prn, st.enrollment_no, 'PRN-' || st.admission_no) AS prn,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS student_name,
                s.file_ids, s.answers, s.submitted_at, s.status,
                s.marks::text, s.grade, s.learner_level, s.feedback, s.graded_at,
                (SELECT COALESCE(array_agg(sf2.file_name), ARRAY[]::text[])
                 FROM stored_file sf2
                 WHERE s.file_ids IS NOT NULL AND sf2.id = ANY(s.file_ids)) AS submitted_file_names
         FROM assignment_submission s
         JOIN assignment a ON a.id = s.assignment_id
         JOIN course_offering co ON co.id = a.offering_id
         JOIN course c ON c.id = co.course_id
         JOIN student st ON st.id = s.student_id
         JOIN person p ON p.id = st.person_id
         WHERE s.status IN ('submitted', 'change_requested', 'graded')
           AND ($1::bigint IS NULL OR a.offering_id = $1)
           AND ($2::bigint IS NULL OR co.course_id = $2)
         ORDER BY s.submitted_at DESC NULLS LAST, s.id DESC
         LIMIT 200`,
        [offeringId, courseId]
      );

      return {
        assignments: assignmentsRes.rows.map((a: any) => ({
          ...a,
          due_at_ist: this.formatIstDateTime(a.due_at),
        })),
        submitted_evidence: submissionsRes.rows.map((s: any) => ({
          ...s,
          submitted_at_ist: this.formatIstDateTime(s.submitted_at),
          graded_at_ist: this.formatIstDateTime(s.graded_at),
        })),
      };
    });
  }

  /**
   * Reports across Assignment Sets (Sub-assignments), Type A, Type B, and Type C
   */
  async getReports(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const offeringId = q.offering_id && q.offering_id !== 'all' ? Number(q.offering_id) : null;
      const aType =
        q.assignment_type && q.assignment_type !== 'all' ? String(q.assignment_type).toUpperCase() : null;

      const byTypeRes = await query(
        `SELECT a.assignment_type,
                COUNT(DISTINCT a.id) FILTER (WHERE a.parent_id IS NULL)::int AS main_assignments,
                COUNT(DISTINCT a.id) FILTER (WHERE a.parent_id IS NOT NULL)::int AS sub_assignments,
                COUNT(s.id) FILTER (WHERE s.status <> 'unassigned')::int AS total_assigned_students,
                COUNT(s.id) FILTER (WHERE s.status IN ('submitted', 'graded'))::int AS total_submitted,
                COUNT(s.id) FILTER (WHERE s.status = 'change_requested')::int AS change_requested,
                COUNT(s.id) FILTER (WHERE s.status = 'graded')::int AS total_graded,
                COALESCE(AVG(s.marks) FILTER (WHERE s.status = 'graded'), 0)::numeric(6,2)::text AS average_marks
         FROM assignment a
         LEFT JOIN assignment_submission s ON s.assignment_id = a.id
         WHERE ($1::bigint IS NULL OR a.offering_id = $1)
           AND ($2::text IS NULL OR a.assignment_type = $2)
         GROUP BY a.assignment_type
         ORDER BY a.assignment_type ASC`,
        [offeringId, aType]
      );

      const subSetReportRes = await query(
        `SELECT pa.id::text AS parent_id, pa.title AS parent_title, pa.assignment_type AS parent_type,
                c.code AS course_code,
                COUNT(DISTINCT sub.id)::int AS sub_sets_count,
                COUNT(s.id) FILTER (WHERE s.status <> 'unassigned')::int AS sub_assigned_students,
                COUNT(s.id) FILTER (WHERE s.status = 'graded')::int AS sub_graded_students,
                COALESCE(AVG(s.marks) FILTER (WHERE s.status = 'graded'), 0)::numeric(6,2)::text AS sub_average_marks
         FROM assignment pa
         JOIN course_offering co ON co.id = pa.offering_id
         JOIN course c ON c.id = co.course_id
         JOIN assignment sub ON sub.parent_id = pa.id
         LEFT JOIN assignment_submission s ON s.assignment_id = sub.id
         WHERE ($1::bigint IS NULL OR pa.offering_id = $1)
         GROUP BY pa.id, c.id
         ORDER BY pa.id DESC`,
        [offeringId]
      );

      const learnerBreakdownRes = await query(
        `SELECT COALESCE(s.learner_level, 'Unclassified') AS learner_level,
                COALESCE(s.grade, '-') AS grade,
                COUNT(*)::int AS student_count
         FROM assignment_submission s
         JOIN assignment a ON a.id = s.assignment_id
         WHERE s.status = 'graded'
           AND ($1::bigint IS NULL OR a.offering_id = $1)
           AND ($2::text IS NULL OR a.assignment_type = $2)
         GROUP BY COALESCE(s.learner_level, 'Unclassified'), COALESCE(s.grade, '-')
         ORDER BY student_count DESC`,
        [offeringId, aType]
      );

      return {
        by_type_summary: byTypeRes.rows,
        assignment_sets_report: subSetReportRes.rows,
        learner_level_distribution: learnerBreakdownRes.rows,
      };
    });
  }

  // =========================================================================
  // 7. SETTINGS, SCREEN PREFERENCES & EDITABLE DOCUMENT TEMPLATES / WORKER PDF
  // =========================================================================

  private defaultSettings() {
    return {
      default_max_marks: '20.00',
      show_remarks_on_mobile_app: true,
      auto_score_type_c_on_submit: true,
      enable_course_file_admin_view: true,
    };
  }

  async ensureDefaultTemplateInTx(query: any, userId?: number | null) {
    const res = await query(
      `SELECT *
       FROM document_template
       WHERE module_code = 'assignments' AND is_active = true
       ORDER BY is_default DESC, id ASC
       LIMIT 1`
    );
    if (res.rows.length > 0) return res.rows[0];

    const ins = await query(
      `INSERT INTO document_template (
         module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
       )
       VALUES (
         'assignments', 'question_paper', 'Official Assignment & Internal Test Assessment Dossier',
         'A4', 'portrait',
         jsonb_build_object(
           'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}})</h2><h3>{{report_title}}</h3><p style="font-size:12px;color:#5D676E;">{{report_meta}}</p></header>',
           'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Campus ERP Assignments &amp; Internal Tests | Printed {{printed_timestamp}}</footer>'
         ),
         '<div>{{summary_html}}<hr style="margin:12px 0;"/>{{content_html}}</div>',
         ARRAY['institute_name','institute_code','report_title','report_meta','summary_html','content_html','printed_timestamp'],
         true, true, $1
       )
       RETURNING *`,
      [userId || null]
    );
    return ins.rows[0];
  }

  async getSettingsBundle(user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      await this.ensureDefaultTemplateInTx(query, uid);

      const genRes = await query(
        `SELECT value, updated_at FROM module_setting WHERE module_code = 'assignments' AND key = 'general_settings'`
      );
      const templatesRes = await query(
        `SELECT id::text, name, kind, page_size, orientation, layout, body_html, parameters, is_default
         FROM document_template
         WHERE module_code = 'assignments' AND is_active = true
         ORDER BY is_default DESC, id ASC`
      );

      let preferences: any[] = [];
      if (uid) {
        const prefRes = await query(
          `SELECT screen, columns, filters, page_size
           FROM user_screen_preference
           WHERE user_id = $1 AND screen LIKE 'assignments.%'`,
          [uid]
        );
        preferences = prefRes.rows;
      }

      return {
        general_settings: {
          ...this.defaultSettings(),
          ...(genRes.rows[0]?.value || {}),
        },
        updated_at_ist: this.formatIstDateTime(genRes.rows[0]?.updated_at),
        templates: templatesRes.rows,
        screen_preferences: preferences,
      };
    });
  }

  async updateSettings(dto: AsgnUpdateSettingsDto, user?: any) {
    await this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      const curRes = await query(
        `SELECT value FROM module_setting WHERE module_code = 'assignments' AND key = 'general_settings'`
      );
      const merged = {
        ...this.defaultSettings(),
        ...(curRes.rows[0]?.value || {}),
        ...(dto.default_max_marks !== undefined
          ? { default_max_marks: this.formatDecimal2(dto.default_max_marks, '20.00') }
          : {}),
        ...(dto.show_remarks_on_mobile_app !== undefined
          ? { show_remarks_on_mobile_app: dto.show_remarks_on_mobile_app }
          : {}),
        ...(dto.auto_score_type_c_on_submit !== undefined
          ? { auto_score_type_c_on_submit: dto.auto_score_type_c_on_submit }
          : {}),
        ...(dto.enable_course_file_admin_view !== undefined
          ? { enable_course_file_admin_view: dto.enable_course_file_admin_view }
          : {}),
      };

      await query(
        `INSERT INTO module_setting (module_code, key, value, updated_by, updated_at)
         VALUES ('assignments', 'general_settings', $1::jsonb, $2, now())
         ON CONFLICT (institution_id, module_code, key)
         DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
        [JSON.stringify(merged), uid]
      );
    });
    return this.getSettingsBundle(user);
  }

  async saveScreenPreference(dto: AsgnSaveScreenPreferenceDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      if (!user?.userId) {
        throw new HttpException(
          { title: 'User Required', code: 'USER_REQUIRED', message: 'Authenticated user required.' },
          HttpStatus.UNAUTHORIZED
        );
      }
      const screen = dto.screen.startsWith('assignments.') ? dto.screen : `assignments.${dto.screen}`;
      const res = await query(
        `INSERT INTO user_screen_preference (user_id, screen, columns, filters, page_size)
         VALUES ($1, $2, $3::jsonb, $4::jsonb, $5)
         ON CONFLICT (user_id, screen)
         DO UPDATE SET
           columns = COALESCE(EXCLUDED.columns, user_screen_preference.columns),
           filters = COALESCE(EXCLUDED.filters, user_screen_preference.filters),
           page_size = COALESCE(EXCLUDED.page_size, user_screen_preference.page_size)
         RETURNING screen, columns, filters, page_size`,
        [
          Number(user.userId),
          screen,
          dto.columns ? JSON.stringify(dto.columns) : null,
          dto.filters ? JSON.stringify(dto.filters) : null,
          dto.page_size ?? null,
        ]
      );
      return res.rows[0];
    });
  }

  async upsertTemplate(dto: AsgnUpsertTemplateDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      if (dto.is_default) {
        await query(`UPDATE document_template SET is_default = false WHERE module_code = 'assignments'`);
      }

      const layout = {
        header_html:
          dto.header_html ||
          '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}}) — {{report_title}}</h2><p>{{report_meta}}</p></header>',
        footer_html:
          dto.footer_html ||
          '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Campus ERP Assignments &amp; Internal Tests | Printed {{printed_timestamp}}</footer>',
      };
      const defaultBody = '<div>{{summary_html}}{{content_html}}</div>';

      if (dto.id) {
        const upd = await query(
          `UPDATE document_template
           SET name = $1,
               kind = COALESCE($2, kind),
               orientation = COALESCE($3, orientation),
               layout = $4::jsonb,
               body_html = COALESCE($5, body_html),
               is_default = COALESCE($6, is_default)
           WHERE id = $7 AND module_code = 'assignments'
           RETURNING id::text, name, kind, orientation, layout, body_html, is_default`,
          [
            dto.name.trim(),
            dto.kind || 'question_paper',
            dto.orientation || 'portrait',
            JSON.stringify(layout),
            dto.body_html || null,
            dto.is_default ?? true,
            Number(dto.id),
          ]
        );
        if (upd.rows.length === 0) {
          throw new HttpException(
            { title: 'Template Not Found', code: 'TEMPLATE_NOT_FOUND', message: `Template '${dto.id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        return upd.rows[0];
      }

      const ins = await query(
        `INSERT INTO document_template (
           module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
         )
         VALUES (
           'assignments', $1, $2, 'A4', $3, $4::jsonb, $5,
           ARRAY['institute_name','institute_code','report_title','report_meta','summary_html','content_html','printed_timestamp'],
           $6, true, $7
         )
         RETURNING id::text, name, kind, orientation, layout, body_html, is_default`,
        [
          dto.kind || 'question_paper',
          dto.name.trim(),
          dto.orientation || 'portrait',
          JSON.stringify(layout),
          dto.body_html || defaultBody,
          dto.is_default ?? true,
          uid,
        ]
      );
      return ins.rows[0];
    });
  }

  escapeHtml(val: unknown): string {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  private interpolate(template: string, vars: Record<string, string>): string {
    return (template || '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, k) => vars[k] ?? '');
  }

  buildPdfBuffer(renderedHtml: string, orientation = 'portrait'): Buffer {
    const plainText = (renderedHtml || '')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 1800)
      .replace(/[()\\]/g, '');

    const streamContent = `BT /F1 10 Tf 36 760 Td (${plainText || 'Campus ERP Assignment Document'}) Tj ET`;
    const pdfString = [
      '%PDF-1.4',
      '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
      '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
      `3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 ${
        orientation === 'landscape' ? '842 595' : '595 842'
      }] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj`,
      `4 0 obj << /Length ${Buffer.byteLength(streamContent, 'utf8')} >> stream\n${streamContent}\nendstream endobj`,
      '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
      'xref',
      '0 6',
      '0000000000 65535 f ',
      'trailer << /Root 1 0 R /Size 6 >>',
      'startxref',
      '0',
      '%%EOF',
    ].join('\n');
    return Buffer.from(pdfString, 'utf8');
  }

  async printDocument(dto: AsgnPrintDto, user?: any) {
    const printType = dto.print_type || 'type_a';
    let reportTitle = '';
    let reportMeta = '';
    let summaryHtml = '';
    let contentHtml = '';

    if (printType === 'course_file_register') {
      const cf = await this.getCourseFileSubmissionsView({ offering_id: dto.offering_id });
      reportTitle = 'Course File — Submitted Assignments & Internal Tests Register';
      reportMeta = `Assignments: ${cf.assignments.length} | Submitted Evidence Records: ${cf.submitted_evidence.length}`;
      summaryHtml = `<p>Accreditation &amp; Course File Audit Register</p>`;
      contentHtml = `<table border="1" cellpadding="5" cellspacing="0" style="width:100%;border-collapse:collapse;font-size:12px;"><thead><tr><th>Course</th><th>Assignment (Type)</th><th>Student (ERP ID)</th><th>Status</th><th>Marks</th><th>Learner Status</th></tr></thead><tbody>${cf.submitted_evidence
        .map(
          (s: any) =>
            `<tr><td>${this.escapeHtml(s.course_code)}</td><td>${this.escapeHtml(s.assignment_title)} (Type ${this.escapeHtml(
              s.assignment_type
            )})</td><td>${this.escapeHtml(s.student_name)} (${this.escapeHtml(s.erp_id)})</td><td>${this.escapeHtml(
              s.status
            )}</td><td>${this.escapeHtml(s.marks || '-')}/${this.escapeHtml(s.max_marks)}</td><td>${this.escapeHtml(
              s.learner_level || '-'
            )}</td></tr>`
        )
        .join('')}</tbody></table>`;
    } else if (printType === 'sub_assignments_report') {
      const rep = await this.getReports({ offering_id: dto.offering_id });
      reportTitle = 'Assignment Sets (Sub-assignments) & Multi-Level Performance Report';
      reportMeta = `Parent Sets: ${rep.assignment_sets_report.length}`;
      summaryHtml = `<div>${rep.by_type_summary
        .map(
          (t: any) =>
            `<strong>Type ${this.escapeHtml(t.assignment_type)}:</strong> ${t.main_assignments} main, ${t.sub_assignments} sub-sets, Avg ${this.escapeHtml(
              t.average_marks
            )}M`
        )
        .join(' | ')}</div>`;
      contentHtml = `<ul>${rep.assignment_sets_report
        .map(
          (r: any) =>
            `<li><strong>${this.escapeHtml(r.course_code)} — ${this.escapeHtml(r.parent_title)}</strong>: ${r.sub_sets_count} sub-assignments, ${r.sub_graded_students} graded (Avg ${this.escapeHtml(
              r.sub_average_marks
            )}M)</li>`
        )
        .join('')}</ul>`;
    } else {
      let targetId = dto.assignment_id ? String(dto.assignment_id) : '';
      if (!targetId) {
        const typeFilter = printType === 'type_b' ? 'B' : printType === 'type_c' ? 'C' : 'A';
        const listed = await this.listAssignments({ assignment_type: typeFilter, limit: 1 });
        if (listed.data[0]) targetId = listed.data[0].id;
        else {
          const anyListed = await this.listAssignments({ limit: 1 });
          if (anyListed.data[0]) targetId = anyListed.data[0].id;
        }
      }
      if (!targetId) {
        throw new HttpException(
          { title: 'Assignment Not Found', code: 'ASSIGNMENT_NOT_FOUND', message: 'No assignment available to print.' },
          HttpStatus.NOT_FOUND
        );
      }
      const asgn = await this.getAssignment(targetId);
      reportTitle = `${this.escapeHtml(asgn.course_code)} — ${this.escapeHtml(asgn.title)} (Type ${this.escapeHtml(
        asgn.assignment_type
      )})`;
      reportMeta = `Term: ${this.escapeHtml(asgn.term_name)} | Max Marks: ${this.escapeHtml(
        asgn.max_marks
      )} | Due: ${this.escapeHtml(asgn.due_at_ist || 'N/A')} | Grading Closed: ${asgn.grading_closed ? 'Yes' : 'No'}`;
      summaryHtml = `<div><p><strong>Instructions:</strong> ${this.escapeHtml(asgn.instructions || 'N/A')}</p>${
        asgn.file_name ? `<p><strong>Reference Attachment:</strong> ${this.escapeHtml(asgn.file_name)}</p>` : ''
      }</div>`;
      contentHtml =
        asgn.questions.length > 0
          ? `<ol>${asgn.questions
              .map(
                (q: any) =>
                  `<li><strong>[${this.escapeHtml(q.qtype)} · ${this.escapeHtml(q.marks)}M]</strong> ${this.escapeHtml(
                    q.body
                  )}${
                    dto.include_answer_key && q.answer_key
                      ? `<div style="color:#1F7A4D;font-size:11px;">Answer Key: ${this.escapeHtml(
                          JSON.stringify(q.answer_key)
                        )}</div>`
                      : ''
                  }</li>`
              )
              .join('')}</ol>`
          : `<p>Type ${this.escapeHtml(asgn.assignment_type)} submission brief (${asgn.sub_assignments.length} sub-assignments).</p>`;
    }

    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      let tmpl = await this.ensureDefaultTemplateInTx(query, uid);
      if (dto.template_id) {
        const tRes = await query(`SELECT * FROM document_template WHERE id = $1 AND module_code = 'assignments'`, [
          Number(dto.template_id),
        ]);
        if (tRes.rows[0]) tmpl = tRes.rows[0];
      }

      const instRes = await query(`SELECT code, name FROM institution WHERE id = app_current_institution()`);
      const vars = {
        institute_name: this.escapeHtml(instRes.rows[0]?.name || 'Campus ERP Institution'),
        institute_code: this.escapeHtml(instRes.rows[0]?.code || 'CAMPUS'),
        report_title: reportTitle,
        report_meta: reportMeta,
        summary_html: summaryHtml,
        content_html: contentHtml,
        printed_timestamp: this.formatIstDateTime(new Date()) || '',
      };

      const renderedHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>${this.interpolate(
        tmpl.layout?.header_html || '',
        vars
      )}${this.interpolate(tmpl.body_html || '', vars)}${this.interpolate(
        tmpl.layout?.footer_html || '',
        vars
      )}</body></html>`;

      const pdfBuf = this.buildPdfBuffer(renderedHtml, tmpl.orientation || 'portrait');
      const exp = await this.recordExportJobInTx(
        query,
        `print_assignments_${printType}`,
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
