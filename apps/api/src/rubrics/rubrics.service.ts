import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { TenantDbService } from '../database/tenant-db.service.js';
import {
  RUBRIC_APPLIES_TO,
  RubricsAddLevelAndCategoryDto,
  RubricsImportCsvDto,
  RubricsPrintDto,
  RubricsSaveScreenPreferenceDto,
  RubricsSelectFromPiDto,
  RubricsUpdateFullDto,
  RubricsUpdateSettingsDto,
  RubricsUpsertCriterionDto,
  RubricsUpsertLevelDto,
  RubricsUpsertProjectTypeDto,
  RubricsUpsertRubricDto,
  RubricsUpsertTemplateDto,
} from './dto/rubrics.dto.js';

const DEFAULT_LEVELS = [
  { name: 'Exemplary', score: '4.00', seq: 1 },
  { name: 'Proficient', score: '3.00', seq: 2 },
  { name: 'Developing', score: '2.00', seq: 3 },
  { name: 'Beginning', score: '1.00', seq: 4 },
];

@Injectable()
export class RubricsService {
  constructor(private readonly tenantDb: TenantDbService) {}

  // =========================================================================
  // SHARED DECIMAL, DATE/TIME (Asia/Kolkata DD/MM/YYYY), CSV & JOB HELPERS
  // =========================================================================

  formatIstDateTime(val: Date | string | null | undefined): string | null {
    if (!val) return null;
    const d = val instanceof Date ? val : new Date(val);
    if (Number.isNaN(d.getTime())) return null;
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(d);
    const map: Record<string, string> = {};
    for (const p of parts) map[p.type] = p.value;
    return `${map.day}/${map.month}/${map.year}, ${map.hour}:${map.minute}:${map.second}`;
  }

  formatDdMmYyyy(val: Date | string | null | undefined): string | null {
    if (!val) return null;
    if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val.trim())) {
      const [y, m, d] = val.trim().split('-');
      return `${d}/${m}/${y}`;
    }
    const dt = val instanceof Date ? val : new Date(val);
    if (Number.isNaN(dt.getTime())) return null;
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).formatToParts(dt);
    const map: Record<string, string> = {};
    for (const p of parts) map[p.type] = p.value;
    return `${map.day}/${map.month}/${map.year}`;
  }

  toIsoDateOnly(val: Date | string | null | undefined): string | null {
    if (!val) return null;
    if (typeof val === 'string') {
      const s = val.trim();
      if (!s) return null;
      if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
      if (/^\d{2}\/\d{2}\/\d{4}$/.test(s)) {
        const [d, m, y] = s.split('/');
        return `${y}-${m}-${d}`;
      }
    }
    const dt = val instanceof Date ? val : new Date(val);
    if (Number.isNaN(dt.getTime())) return null;
    return dt.toISOString().slice(0, 10);
  }

  /**
   * Exact integer-cents (2 decimal places) parser & formatter — avoids floating point drift.
   */
  parseScaledHundredths(raw: unknown, fieldName = 'value'): bigint {
    const str = String(raw ?? '').trim();
    if (!/^-?\d+(\.\d{1,4})?$/.test(str)) {
      throw new HttpException(
        {
          title: 'Invalid Numeric Value',
          code: 'INVALID_DECIMAL_VALUE',
          message: `Invalid numeric value '${raw}' for ${fieldName}.`,
        },
        HttpStatus.BAD_REQUEST
      );
    }
    const neg = str.startsWith('-');
    const clean = neg ? str.slice(1) : str;
    const [whole, frac = ''] = clean.split('.');
    const padded = (frac + '0000').slice(0, 4);
    const tenThousandths = BigInt(whole) * 10000n + BigInt(padded);
    // Round half-up to hundredths
    const rounded = (tenThousandths + 50n) / 100n;
    return neg ? -rounded : rounded;
  }

  formatHundredths(val: bigint): string {
    const neg = val < 0n;
    const abs = neg ? -val : val;
    const whole = abs / 100n;
    const frac = String(abs % 100n).padStart(2, '0');
    return `${neg ? '-' : ''}${whole.toString()}.${frac}`;
  }

  formatDecimal2(raw: unknown, fallback = '0.00'): string {
    if (raw === null || raw === undefined || String(raw).trim() === '') return fallback;
    return this.formatHundredths(this.parseScaledHundredths(raw));
  }

  escapeCsv(val: unknown): string {
    if (val === null || val === undefined) return '';
    const s = String(val);
    if (/[",\r\n]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  }

  parseCsvLine(line: string): string[] {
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
      const row: Record<string, string> = {};
      headers.forEach((h, idx) => {
        row[h] = cols[idx] ?? '';
      });
      rows.push(row);
    }
    return { headers, rows };
  }

  parsePagination(q: Record<string, any>) {
    const page = Math.max(1, Number(q.page) || 1);
    const limit = Math.min(250, Math.max(1, Number(q.limit) || 25));
    const offset = (page - 1) * limit;
    return { page, limit, offset };
  }

  async resolveEmployeeForUserInTx(query: any, user?: any): Promise<number | null> {
    if (!user?.userId) return null;
    const res = await query(
      `SELECT e.id
       FROM app_user u
       JOIN employee e ON e.person_id = u.person_id
       WHERE u.id = $1
       LIMIT 1`,
      [Number(user.userId)]
    );
    return res.rows[0]?.id ? Number(res.rows[0].id) : null;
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
    const storageKey = `exports/rubrics/${fileName}`;

    const fileRes = await query(
      `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
       VALUES ($1, $2, $3, $4, $5) RETURNING id::text`,
      [storageKey, fileName, mime, payloadBytes.byteLength, uid]
    );
    const fileId = fileRes.rows[0].id;

    const jobRes = await query(
      `INSERT INTO export_job (module_code, report_code, format, filters, status, file_id, created_by)
       VALUES ('rubrics', $1, $2, $3::jsonb, 'done', $4, $5) RETURNING id::text`,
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
      [`imports/rubrics/${fileName}`, fileName, buf.byteLength, uid]
    );
    const status = errors.length > 0 && okRows === 0 ? 'failed' : 'done';
    const jobRes = await query(
      `INSERT INTO import_job (module_code, entity, file_id, status, total_rows, ok_rows, error_rows, errors, created_by, finished_at)
       VALUES ('rubrics', $1, $2, $3, $4, $5, $6, $7::jsonb, $8, now())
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
         WHERE id = $1 AND module_code = 'rubrics'`,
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
      const lines = ['row,field,message'];
      for (const e of errs) {
        lines.push([e.row ?? '', e.field ?? '', e.message ?? ''].map((v) => this.escapeCsv(v)).join(','));
      }
      return lines.join('\n');
    });
  }

  // =========================================================================
  // VALIDATION: 500 CHARACTER LIMIT FOR RUBRICS TITLE
  // =========================================================================

  validateRubricTitle(rawTitle: unknown): string {
    const title = typeof rawTitle === 'string' ? rawTitle.trim() : '';
    if (!title) {
      throw new HttpException(
        {
          title: 'Rubric Title Required',
          code: 'RUBRIC_TITLE_REQUIRED',
          message: 'Rubric title cannot be empty.',
        },
        HttpStatus.BAD_REQUEST
      );
    }
    if (title.length > 500) {
      throw new HttpException(
        {
          title: 'Rubric Title Exceeds 500 Characters',
          code: 'RUBRIC_TITLE_TOO_LONG',
          message: `Rubric title cannot exceed 500 characters (received ${title.length} characters).`,
        },
        HttpStatus.BAD_REQUEST
      );
    }
    return title;
  }

  validateRubricCode(rawCode: unknown): string {
    const code = typeof rawCode === 'string' ? rawCode.trim() : '';
    if (!code) {
      throw new HttpException(
        {
          title: 'Rubric Code Required',
          code: 'RUBRIC_CODE_REQUIRED',
          message: 'Rubric code is required.',
        },
        HttpStatus.BAD_REQUEST
      );
    }
    if (code.length > 80) {
      throw new HttpException(
        {
          title: 'Rubric Code Too Long',
          code: 'RUBRIC_CODE_TOO_LONG',
          message: 'Rubric code cannot exceed 80 characters.',
        },
        HttpStatus.BAD_REQUEST
      );
    }
    return code;
  }

  // =========================================================================
  // 1. DASHBOARD: RUBRICS OVERVIEW & LOOKUPS
  // =========================================================================

  async ensureDefaultProjectTypesInTx(query: any) {
    const existing = await query(
      `SELECT COUNT(*)::int AS cnt FROM lookup_value WHERE list_code = 'project_type'`
    );
    if ((existing.rows[0]?.cnt || 0) > 0) return;

    const defaults = [
      { code: 'capstone_major', label: 'Major / Capstone Project', order: 1, kind: 'project' },
      { code: 'mini_project', label: 'Mini Project', order: 2, kind: 'project' },
      { code: 'industry_sponsored', label: 'Industry-Sponsored Project', order: 3, kind: 'project' },
      { code: 'in_house_research', label: 'In-House Research & Publication Project', order: 4, kind: 'project' },
      { code: 'interdisciplinary', label: 'Interdisciplinary Innovation Project', order: 5, kind: 'project' },
      { code: 'product_prototype', label: 'Product Prototype & System Build', order: 6, kind: 'project' },
      { code: 'community_social', label: 'Community Engagement & Societal Project', order: 7, kind: 'project' },
      { code: 'technical_seminar', label: 'Technical Seminar & Literature Review', order: 8, kind: 'seminar' },
      { code: 'industrial_internship', label: 'Summer / Industrial Internship', order: 9, kind: 'internship' },
      { code: 'dissertation_thesis', label: 'Dissertation / Thesis', order: 10, kind: 'project' },
    ];
    for (const pt of defaults) {
      await query(
        `INSERT INTO lookup_value (list_code, code, label, sort_order, is_active, meta)
         VALUES ('project_type', $1, $2, $3, true, $4::jsonb)
         ON CONFLICT DO NOTHING`,
        [pt.code, pt.label, pt.order, JSON.stringify({ default_kind: pt.kind })]
      );
    }
  }

  async ensureDefaultTemplatesInTx(query: any, userId?: number | null) {
    const existing = await query(
      `SELECT * FROM document_template WHERE module_code = 'rubrics' AND is_active = true ORDER BY is_default DESC, id ASC`
    );
    if (existing.rows.length > 0) return existing.rows[0];

    const ins = await query(
      `INSERT INTO document_template (
         module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
       )
       VALUES (
         'rubrics', 'course_file', 'Official Full-Content Rubric Assessment Matrix Template',
         'A4', 'landscape',
         jsonb_build_object(
           'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}})</h2><h3 style="white-space:pre-wrap;word-break:break-word;">{{report_title}}</h3><p style="font-size:12px;color:#5D676E;">{{report_meta}}</p></header>',
           'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Campus ERP Rubrics &amp; Projects — Full Content Output | Printed {{printed_timestamp}}</footer>'
         ),
         '<div style="white-space:normal;word-break:break-word;overflow:visible;">{{summary_html}}<hr style="margin:12px 0;"/>{{content_html}}</div>',
         ARRAY['institute_name','institute_code','report_title','report_meta','summary_html','content_html','printed_timestamp'],
         true, true, $1
       )
       RETURNING *`,
      [userId || null]
    );
    return ins.rows[0];
  }

  async getOverview(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      await this.ensureDefaultProjectTypesInTx(query);
      await this.ensureDefaultTemplatesInTx(query, null);

      const rubKpi = await query(
        `SELECT
           COUNT(*)::int AS total_rubrics,
           COUNT(*) FILTER (WHERE applies_to = 'project')::int AS project_rubrics_count,
           COUNT(*) FILTER (WHERE applies_to = 'seminar')::int AS seminar_rubrics_count,
           COUNT(*) FILTER (WHERE applies_to = 'internship')::int AS internship_rubrics_count,
           COUNT(*) FILTER (WHERE applies_to = 'assignment')::int AS assignment_rubrics_count
         FROM rubric`
      );

      const lvlCritKpi = await query(
        `SELECT
           (SELECT COUNT(*)::int FROM rubric_level) AS total_levels,
           (SELECT COUNT(*)::int FROM rubric_criterion) AS total_criteria,
           (SELECT COUNT(*)::int FROM rubric_criterion WHERE pi_id IS NOT NULL) AS pi_linked_criteria_count,
           (SELECT COUNT(*)::int FROM rubric_criterion WHERE pi_id IS NULL) AS custom_criteria_count`
      );

      const workFilter: string[] = [];
      const workParams: any[] = [];
      if (q.offering_id) {
        workParams.push(Number(q.offering_id));
        workFilter.push(`sw.offering_id = $${workParams.length}`);
      }
      if (q.department_id) {
        workParams.push(Number(q.department_id));
        workFilter.push(`c.department_id = $${workParams.length}`);
      }
      const workWhere = workFilter.length > 0 ? `WHERE ${workFilter.join(' AND ')}` : '';

      const workKpi = await query(
        `SELECT
           COUNT(DISTINCT sw.id)::int AS total_projects,
           COUNT(DISTINCT sw.id) FILTER (WHERE sw.kind = 'project')::int AS projects_kind_count,
           COUNT(DISTINCT sw.id) FILTER (WHERE sw.kind = 'seminar')::int AS seminars_kind_count,
           COUNT(DISTINCT sw.id) FILTER (WHERE sw.kind = 'internship')::int AS internships_kind_count,
           (
             SELECT COUNT(*)::int
             FROM student_work_member swm
             JOIN student_work sw2 ON sw2.id = swm.work_id
             LEFT JOIN course_offering co2 ON co2.id = sw2.offering_id
             LEFT JOIN course c2 ON c2.id = co2.course_id
             ${workWhere.replace(/\bsw\./g, 'sw2.').replace(/\bc\./g, 'c2.')}
           ) AS total_attendees,
           (
             SELECT COUNT(DISTINCT (rs.work_id, rs.student_id))::int
             FROM rubric_score rs
             JOIN student_work sw3 ON sw3.id = rs.work_id
             LEFT JOIN course_offering co3 ON co3.id = sw3.offering_id
             LEFT JOIN course c3 ON c3.id = co3.course_id
             ${workWhere.replace(/\bsw\./g, 'sw3.').replace(/\bc\./g, 'c3.')}
           ) AS evaluated_attendee_slots
         FROM student_work sw
         LEFT JOIN course_offering co ON co.id = sw.offering_id
         LEFT JOIN course c ON c.id = co.course_id
         ${workWhere}`,
        workParams
      );

      // Compute average score percentage across evaluated scores using exact decimal SQL
      const avgPctRes = await query(
        `SELECT
           COALESCE(
             ROUND(
               AVG(
                 CASE
                   WHEN max_lvl.max_score > 0 THEN (rs.score::numeric * 100.0) / max_lvl.max_score
                   ELSE NULL
                 END
               ),
               2
             ),
             0
           )::text AS avg_score_pct,
           COUNT(*)::int AS total_criterion_evaluations
         FROM rubric_score rs
         JOIN rubric_criterion rc ON rc.id = rs.criterion_id
         LEFT JOIN LATERAL (
           SELECT MAX(rl.score) AS max_score
           FROM rubric_level rl
           WHERE rl.rubric_id = rc.rubric_id
         ) max_lvl ON true`
      );

      const byTypeRes = await query(
        `SELECT
           lv.id::text AS project_type_id,
           lv.code,
           lv.label,
           lv.is_active,
           COUNT(sw.id)::int AS projects_count
         FROM lookup_value lv
         LEFT JOIN student_work sw ON sw.project_type_id = lv.id
         WHERE lv.list_code = 'project_type'
         GROUP BY lv.id, lv.code, lv.label, lv.is_active, lv.sort_order
         ORDER BY lv.sort_order ASC, lv.id ASC`
      );

      const recentEvalsRes = await query(
        `SELECT
           sw.id::text AS work_id,
           sw.title AS project_title,
           sw.kind,
           lv.label AS project_type_label,
           st.id::text AS student_id,
           st.admission_no,
           st.roll_no,
           CONCAT_WS(' ', p.first_name, p.last_name) AS student_name,
           COUNT(rs.criterion_id)::int AS criteria_evaluated,
           SUM(rs.score)::int AS raw_score_sum,
           COALESCE(
             ROUND(
               AVG(
                 CASE WHEN ml.max_score > 0 THEN (rs.score::numeric * 100.0) / ml.max_score ELSE 0 END
               ),
               2
             ),
             0
           )::text AS score_pct,
           MAX(CONCAT_WS(' ', ep.first_name, ep.last_name)) AS assessor_name
         FROM rubric_score rs
         JOIN student_work sw ON sw.id = rs.work_id
         LEFT JOIN lookup_value lv ON lv.id = sw.project_type_id
         JOIN student st ON st.id = rs.student_id
         JOIN person p ON p.id = st.person_id
         JOIN rubric_criterion rc ON rc.id = rs.criterion_id
         LEFT JOIN LATERAL (
           SELECT MAX(rl.score) AS max_score FROM rubric_level rl WHERE rl.rubric_id = rc.rubric_id
         ) ml ON true
         LEFT JOIN employee emp ON emp.id = rs.assessor_id
         LEFT JOIN person ep ON ep.id = emp.person_id
         GROUP BY sw.id, sw.title, sw.kind, lv.label, st.id, st.admission_no, st.roll_no, p.first_name, p.last_name
         ORDER BY sw.id DESC, st.id ASC
         LIMIT 10`
      );

      // Lookups bundle for forms, pickers & filters (sequential queries on transaction client)
      const ayRes = await query(
        `SELECT id::text, label, is_current FROM academic_year ORDER BY is_current DESC, id DESC`
      );
      const deptRes = await query(
        `SELECT id::text, code, name FROM department WHERE is_active = true ORDER BY code ASC`
      );
      const progRes = await query(
        `SELECT p.id::text, p.department_id::text, d.code AS department_code, p.code, p.name, p.level
         FROM program p
         JOIN department d ON d.id = p.department_id
         WHERE p.is_active = true
         ORDER BY p.code ASC`
      );
      const termRes = await query(
        `SELECT t.id::text, t.name, t.seq, ay.label AS academic_year_label
         FROM term t
         JOIN academic_year ay ON ay.id = t.academic_year_id
         ORDER BY ay.is_current DESC, t.seq ASC`
      );
      const courseRes = await query(
        `SELECT c.id::text, c.department_id::text, d.code AS department_code, c.code, c.title, c.credits::text
         FROM course c
         JOIN department d ON d.id = c.department_id
         ORDER BY c.code ASC`
      );
      const offRes = await query(
        `SELECT co.id::text, co.course_id::text, c.code AS course_code, c.title AS course_title,
                c.department_id::text, d.code AS department_code,
                t.id::text AS term_id, t.name AS term_name, ay.label AS academic_year_label,
                sec.id::text AS section_id, sec.name AS section_name, co.status
         FROM course_offering co
         JOIN course c ON c.id = co.course_id
         JOIN department d ON d.id = c.department_id
         JOIN term t ON t.id = co.term_id
         JOIN academic_year ay ON ay.id = t.academic_year_id
         LEFT JOIN section sec ON sec.id = co.section_id
         ORDER BY co.id DESC`
      );
      const guideRes = await query(
        `SELECT e.id::text, e.employee_code, e.designation, e.department_id::text,
                d.code AS department_code,
                CONCAT_WS(' ', p.first_name, p.last_name) AS full_name
         FROM employee e
         JOIN person p ON p.id = e.person_id
         LEFT JOIN department d ON d.id = e.department_id
         WHERE e.left_on IS NULL
         ORDER BY p.first_name ASC, e.id ASC`
      );
      const stuRes = await query(
        `SELECT st.id::text, st.admission_no, st.roll_no, st.erp_id, st.prn,
                CONCAT_WS(' ', p.first_name, p.last_name) AS full_name
         FROM student st
         JOIN person p ON p.id = st.person_id
         WHERE st.status = 'active'
         ORDER BY st.id ASC
         LIMIT 200`
      );
      const piRes = await query(
        `SELECT pi.id::text, pi.po_id::text, pi.competency_id::text, pi.code, pi.statement,
                po.code AS po_code, po.kind AS po_kind, po.statement AS po_statement,
                prog.id::text AS program_id, prog.code AS program_code,
                comp.code AS competency_code, comp.statement AS competency_statement
         FROM performance_indicator pi
         JOIN program_outcome po ON po.id = pi.po_id
         JOIN program prog ON prog.id = po.program_id
         LEFT JOIN competency comp ON comp.id = pi.competency_id
         ORDER BY prog.code ASC, po.code ASC, pi.code ASC`
      );
      const projTypesRes = await query(
        `SELECT id::text, code, label, sort_order, is_active, meta
         FROM lookup_value
         WHERE list_code = 'project_type'
         ORDER BY sort_order ASC, id ASC`
      );
      const rubSummaryRes = await query(
        `SELECT r.id::text, r.code, r.title, r.applies_to,
                (SELECT COUNT(*)::int FROM rubric_level rl WHERE rl.rubric_id = r.id) AS levels_count,
                (SELECT COUNT(*)::int FROM rubric_criterion rc WHERE rc.rubric_id = r.id) AS criteria_count,
                COALESCE(
                  (SELECT MAX(rl.score) FROM rubric_level rl WHERE rl.rubric_id = r.id),
                  0
                )::text AS max_level_score
         FROM rubric r
         ORDER BY r.id DESC`
      );
      const tmplRes = await query(
        `SELECT id::text, name, kind, orientation, is_default
         FROM document_template
         WHERE module_code = 'rubrics' AND is_active = true
         ORDER BY is_default DESC, id ASC`
      );

      const totalAttendees = workKpi.rows[0]?.total_attendees || 0;
      const evaluatedSlots = workKpi.rows[0]?.evaluated_attendee_slots || 0;

      return {
        kpis: {
          total_rubrics: rubKpi.rows[0]?.total_rubrics || 0,
          project_rubrics_count: rubKpi.rows[0]?.project_rubrics_count || 0,
          seminar_rubrics_count: rubKpi.rows[0]?.seminar_rubrics_count || 0,
          internship_rubrics_count: rubKpi.rows[0]?.internship_rubrics_count || 0,
          assignment_rubrics_count: rubKpi.rows[0]?.assignment_rubrics_count || 0,
          total_levels: lvlCritKpi.rows[0]?.total_levels || 0,
          total_criteria: lvlCritKpi.rows[0]?.total_criteria || 0,
          pi_linked_criteria_count: lvlCritKpi.rows[0]?.pi_linked_criteria_count || 0,
          custom_criteria_count: lvlCritKpi.rows[0]?.custom_criteria_count || 0,
          total_projects: workKpi.rows[0]?.total_projects || 0,
          projects_kind_count: workKpi.rows[0]?.projects_kind_count || 0,
          seminars_kind_count: workKpi.rows[0]?.seminars_kind_count || 0,
          internships_kind_count: workKpi.rows[0]?.internships_kind_count || 0,
          total_project_types: projTypesRes.rows.filter((r: any) => r.is_active).length,
          total_attendees: totalAttendees,
          evaluated_attendees: evaluatedSlots,
          pending_attendees: Math.max(0, totalAttendees - evaluatedSlots),
          total_criterion_evaluations: avgPctRes.rows[0]?.total_criterion_evaluations || 0,
          average_score_pct: this.formatDecimal2(avgPctRes.rows[0]?.avg_score_pct, '0.00'),
        },
        projects_by_type: byTypeRes.rows,
        recent_evaluations: recentEvalsRes.rows,
        lookups: {
          academic_years: ayRes.rows,
          departments: deptRes.rows,
          programs: progRes.rows,
          terms: termRes.rows,
          courses: courseRes.rows,
          offerings: offRes.rows,
          faculty_guides: guideRes.rows,
          students: stuRes.rows,
          performance_indicators: piRes.rows,
          project_types: projTypesRes.rows,
          rubrics: rubSummaryRes.rows,
          templates: tmplRes.rows,
        },
      };
    });
  }

  // =========================================================================
  // 2. RUBRICS MANAGEMENT (rubric, rubric_level, rubric_criterion)
  // =========================================================================

  buildNormalizedScale(
    levels: Array<Record<string, any>>,
    rawScale?: Array<Record<string, any>>
  ): Array<{ seq: number; score: number; label: string; desc: string }> {
    const ordered = [...levels].sort((a, b) => Number(a.seq) - Number(b.seq));
    const existingByLabel = new Map<string, Record<string, any>>();
    const existingBySeq = new Map<number, Record<string, any>>();
    const existingByScore = new Map<number, Record<string, any>>();

    if (Array.isArray(rawScale)) {
      rawScale.forEach((cell, idx) => {
        if (!cell || typeof cell !== 'object') return;
        const lbl = String(cell.label || cell.name || '').trim().toLowerCase();
        if (lbl) existingByLabel.set(lbl, cell);
        const sq = Number(cell.seq || idx + 1);
        if (!Number.isNaN(sq)) existingBySeq.set(sq, cell);
        const sc = Math.round(Number(cell.score));
        if (!Number.isNaN(sc)) existingByScore.set(sc, cell);
      });
    }

    if (ordered.length === 0) {
      if (Array.isArray(rawScale) && rawScale.length > 0) {
        return rawScale.map((cell, idx) => ({
          seq: Number(cell.seq || idx + 1),
          score: Math.round(Number(cell.score ?? Math.max(1, rawScale.length - idx))),
          label: String(cell.label || cell.name || `Level ${idx + 1}`).trim(),
          desc: String(cell.desc ?? cell.description ?? '').trim(),
        }));
      }
      return DEFAULT_LEVELS.map((l) => ({
        seq: l.seq,
        score: Math.round(Number(l.score)),
        label: l.name,
        desc: `${l.name} performance level (${l.score} pts)`,
      }));
    }

    return ordered.map((lvl, idx) => {
      const lvlName = String(lvl.name || `Level ${idx + 1}`).trim();
      const scoreInt = Math.round(Number(lvl.score));
      const matched =
        existingByLabel.get(lvlName.toLowerCase()) ||
        existingBySeq.get(Number(lvl.seq || idx + 1)) ||
        existingByScore.get(scoreInt);
      return {
        seq: Number(lvl.seq || idx + 1),
        score: scoreInt,
        label: lvlName,
        desc:
          matched && typeof (matched.desc ?? matched.description) === 'string'
            ? String(matched.desc ?? matched.description)
            : `${lvlName} (${scoreInt} pts)`,
      };
    });
  }

  async getRubricInTx(query: any, id: string | number) {
    const rubRes = await query(
      `SELECT r.id::text, r.code, r.title, r.applies_to
       FROM rubric r
       WHERE r.id = $1`,
      [Number(id)]
    );
    if (rubRes.rows.length === 0) {
      throw new HttpException(
        { title: 'Rubric Not Found', code: 'RUBRIC_NOT_FOUND', message: `Rubric '${id}' not found.` },
        HttpStatus.NOT_FOUND
      );
    }
    const rub = rubRes.rows[0];

    const lvlRes = await query(
      `SELECT id::text, rubric_id::text, name, score::text, seq
       FROM rubric_level
       WHERE rubric_id = $1
       ORDER BY seq ASC, score DESC, id ASC`,
      [Number(id)]
    );

    const critRes = await query(
      `SELECT rc.id::text, rc.rubric_id::text, rc.pi_id::text, rc.title, rc.scale,
              pi.code AS pi_code, pi.statement AS pi_statement,
              po.code AS po_code, po.kind AS po_kind, po.statement AS po_statement,
              prog.code AS program_code,
              comp.code AS competency_code,
              (SELECT COUNT(*)::int FROM rubric_score rs WHERE rs.criterion_id = rc.id) AS evaluations_count
       FROM rubric_criterion rc
       LEFT JOIN performance_indicator pi ON pi.id = rc.pi_id
       LEFT JOIN program_outcome po ON po.id = pi.po_id
       LEFT JOIN program prog ON prog.id = po.program_id
       LEFT JOIN competency comp ON comp.id = pi.competency_id
       WHERE rc.rubric_id = $1
       ORDER BY rc.id ASC`,
      [Number(id)]
    );

    const linkedProjRes = await query(
      `SELECT COUNT(*)::int AS cnt
       FROM student_work sw
       WHERE jsonb_typeof(sw.rubric_weightage->'rubrics') = 'array'
         AND EXISTS (
           SELECT 1
           FROM jsonb_array_elements(sw.rubric_weightage->'rubrics') AS elem
           WHERE (elem->>'rubric_id') = $1
         )`,
      [String(id)]
    );

    const maxLevelScoreHundredths = lvlRes.rows.reduce((acc: bigint, l: any) => {
      const val = this.parseScaledHundredths(l.score || '0');
      return val > acc ? val : acc;
    }, 0n);

    const maxTotalHundredths = maxLevelScoreHundredths * BigInt(critRes.rows.length);
    const totalEvals = critRes.rows.reduce((sum: number, c: any) => sum + Number(c.evaluations_count || 0), 0);

    return {
      ...rub,
      title_length: rub.title.length,
      levels: lvlRes.rows,
      criteria: critRes.rows.map((c: any) => ({
        ...c,
        category_type: c.pi_id ? 'performance_indicator' : 'custom',
        scale: Array.isArray(c.scale) ? c.scale : [],
      })),
      levels_count: lvlRes.rows.length,
      criteria_count: critRes.rows.length,
      pi_criteria_count: critRes.rows.filter((c: any) => c.pi_id !== null).length,
      custom_criteria_count: critRes.rows.filter((c: any) => c.pi_id === null).length,
      max_level_score: this.formatHundredths(maxLevelScoreHundredths),
      max_total_score: this.formatHundredths(maxTotalHundredths),
      linked_projects_count: linkedProjRes.rows[0]?.cnt || 0,
      evaluations_count: totalEvals,
    };
  }

  async getRubric(id: string) {
    return this.tenantDb.execute(async ({ query }) => this.getRubricInTx(query, id));
  }

  async listRubrics(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const conds: string[] = [];
      const params: any[] = [];

      if (q.applies_to && q.applies_to !== 'all') {
        params.push(String(q.applies_to));
        conds.push(`r.applies_to = $${params.length}`);
      }
      if (q.has_pi === 'true') {
        conds.push(`EXISTS (SELECT 1 FROM rubric_criterion rc WHERE rc.rubric_id = r.id AND rc.pi_id IS NOT NULL)`);
      } else if (q.has_pi === 'false') {
        conds.push(`NOT EXISTS (SELECT 1 FROM rubric_criterion rc WHERE rc.rubric_id = r.id AND rc.pi_id IS NOT NULL)`);
      }
      if (q.search && String(q.search).trim()) {
        params.push(`%${String(q.search).trim()}%`);
        const p = `$${params.length}`;
        conds.push(
          `(r.code ILIKE ${p} OR r.title ILIKE ${p} OR EXISTS (
             SELECT 1 FROM rubric_criterion rc
             LEFT JOIN performance_indicator pi ON pi.id = rc.pi_id
             WHERE rc.rubric_id = r.id AND (rc.title ILIKE ${p} OR pi.code ILIKE ${p} OR pi.statement ILIKE ${p})
           ))`
        );
      }

      const whereSql = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
      const sortMap: Record<string, string> = {
        code: 'r.code',
        title: 'r.title',
        applies_to: 'r.applies_to',
        id: 'r.id',
      };
      const sortCol = sortMap[String(q.sort_by || 'id')] || 'r.id';
      const sortDir = String(q.sort_dir || 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';

      const cntRes = await query(`SELECT COUNT(*)::int AS total FROM rubric r ${whereSql}`, params);
      const total = cntRes.rows[0]?.total || 0;

      const listRes = await query(
        `SELECT
           r.id::text,
           r.code,
           r.title,
           r.applies_to,
           (SELECT COUNT(*)::int FROM rubric_level rl WHERE rl.rubric_id = r.id) AS levels_count,
           (SELECT COUNT(*)::int FROM rubric_criterion rc WHERE rc.rubric_id = r.id) AS criteria_count,
           (SELECT COUNT(*)::int FROM rubric_criterion rc WHERE rc.rubric_id = r.id AND rc.pi_id IS NOT NULL) AS pi_criteria_count,
           (SELECT COUNT(*)::int FROM rubric_criterion rc WHERE rc.rubric_id = r.id AND rc.pi_id IS NULL) AS custom_criteria_count,
           COALESCE((SELECT MAX(rl.score) FROM rubric_level rl WHERE rl.rubric_id = r.id), 0)::text AS max_level_score,
           (
             SELECT COUNT(*)::int
             FROM student_work sw
             WHERE jsonb_typeof(sw.rubric_weightage->'rubrics') = 'array'
               AND EXISTS (
                 SELECT 1 FROM jsonb_array_elements(sw.rubric_weightage->'rubrics') AS elem
                 WHERE (elem->>'rubric_id') = r.id::text
               )
           ) AS linked_projects_count,
           (
             SELECT COUNT(*)::int
             FROM rubric_score rs
             JOIN rubric_criterion rc2 ON rc2.id = rs.criterion_id
             WHERE rc2.rubric_id = r.id
           ) AS evaluations_count
         FROM rubric r
         ${whereSql}
         ORDER BY ${sortCol} ${sortDir}, r.id DESC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      );

      const data = listRes.rows.map((r: any) => {
        const maxLvl = this.parseScaledHundredths(r.max_level_score || '0');
        const maxTotal = maxLvl * BigInt(Number(r.criteria_count || 0));
        return {
          ...r,
          title_length: String(r.title || '').length,
          max_total_score: this.formatHundredths(maxTotal),
        };
      });

      return {
        data,
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      };
    });
  }

  async upsertRubric(dto: RubricsUpsertRubricDto, id?: string) {
    const code = this.validateRubricCode(dto.code);
    const title = this.validateRubricTitle(dto.title);
    if (!(RUBRIC_APPLIES_TO as readonly string[]).includes(dto.applies_to)) {
      throw new HttpException(
        {
          title: 'Invalid Applies-To Target',
          code: 'INVALID_RUBRIC_APPLIES_TO',
          message: `applies_to must be one of: ${RUBRIC_APPLIES_TO.join(', ')}.`,
        },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      const dupCheck = await query(
        `SELECT id FROM rubric WHERE lower(code) = lower($1) AND ($2::bigint IS NULL OR id <> $2)`,
        [code, id ? Number(id) : null]
      );
      if (dupCheck.rows.length > 0) {
        throw new HttpException(
          {
            title: 'Duplicate Rubric Code',
            code: 'RUBRIC_CODE_EXISTS',
            message: `A rubric with code '${code}' already exists in this institution.`,
          },
          HttpStatus.CONFLICT
        );
      }

      let rubricId: string;
      if (id) {
        const upd = await query(
          `UPDATE rubric
           SET code = $1, title = $2, applies_to = $3
           WHERE id = $4
           RETURNING id::text`,
          [code, title, dto.applies_to, Number(id)]
        );
        if (upd.rows.length === 0) {
          throw new HttpException(
            { title: 'Rubric Not Found', code: 'RUBRIC_NOT_FOUND', message: `Rubric '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        rubricId = upd.rows[0].id;
      } else {
        const ins = await query(
          `INSERT INTO rubric (code, title, applies_to)
           VALUES ($1, $2, $3)
           RETURNING id::text`,
          [code, title, dto.applies_to]
        );
        rubricId = ins.rows[0].id;
      }

      if (Array.isArray(dto.levels) || Array.isArray(dto.criteria)) {
        await this.syncLevelsAndCriteriaInTx(query, Number(rubricId), dto.levels, dto.criteria);
      } else if (!id) {
        // Seed sensible 4-tier levels on initial creation if levels array not explicitly passed
        for (const dl of DEFAULT_LEVELS) {
          await query(
            `INSERT INTO rubric_level (rubric_id, name, score, seq)
             VALUES ($1, $2, $3::numeric, $4)`,
            [Number(rubricId), dl.name, dl.score, dl.seq]
          );
        }
      }

      return this.getRubricInTx(query, rubricId);
    });
  }

  private async syncLevelsAndCriteriaInTx(
    query: any,
    rubricId: number,
    levelsInput?: Array<Record<string, any>>,
    criteriaInput?: Array<Record<string, any>>
  ) {
    let activeLevels: Array<Record<string, any>> = [];

    if (Array.isArray(levelsInput)) {
      const existingLvlRes = await query(
        `SELECT id::text FROM rubric_level WHERE rubric_id = $1`,
        [rubricId]
      );
      const existingIds = new Set<string>(existingLvlRes.rows.map((r: any) => String(r.id)));
      const keptIds = new Set<string>();

      for (let i = 0; i < levelsInput.length; i++) {
        const l = levelsInput[i];
        const name = String(l.name || '').trim();
        if (!name) {
          throw new HttpException(
            { title: 'Level Name Required', code: 'LEVEL_NAME_REQUIRED', message: `Rubric level #${i + 1} requires a name.` },
            HttpStatus.BAD_REQUEST
          );
        }
        const score = this.formatDecimal2(l.score ?? Math.max(1, levelsInput.length - i));
        if (this.parseScaledHundredths(score) < 0n) {
          throw new HttpException(
            { title: 'Invalid Level Score', code: 'LEVEL_SCORE_NEGATIVE', message: 'Rubric level score cannot be negative.' },
            HttpStatus.BAD_REQUEST
          );
        }
        const seq = Number(l.seq || i + 1);

        if (l.id && existingIds.has(String(l.id))) {
          await query(
            `UPDATE rubric_level SET name = $1, score = $2::numeric, seq = $3 WHERE id = $4 AND rubric_id = $5`,
            [name, score, seq, Number(l.id), rubricId]
          );
          keptIds.add(String(l.id));
          activeLevels.push({ id: String(l.id), name, score, seq });
        } else {
          const insL = await query(
            `INSERT INTO rubric_level (rubric_id, name, score, seq)
             VALUES ($1, $2, $3::numeric, $4)
             RETURNING id::text`,
            [rubricId, name, score, seq]
          );
          keptIds.add(insL.rows[0].id);
          activeLevels.push({ id: insL.rows[0].id, name, score, seq });
        }
      }

      for (const oldId of existingIds) {
        if (!keptIds.has(oldId)) {
          await query(`DELETE FROM rubric_level WHERE id = $1 AND rubric_id = $2`, [Number(oldId), rubricId]);
        }
      }
    } else {
      const curLvls = await query(
        `SELECT id::text, name, score::text, seq FROM rubric_level WHERE rubric_id = $1 ORDER BY seq ASC, id ASC`,
        [rubricId]
      );
      activeLevels = curLvls.rows;
    }

    if (Array.isArray(criteriaInput)) {
      const existingCritRes = await query(
        `SELECT id::text FROM rubric_criterion WHERE rubric_id = $1`,
        [rubricId]
      );
      const existingCritIds = new Set<string>(existingCritRes.rows.map((r: any) => String(r.id)));
      const keptCritIds = new Set<string>();

      for (let i = 0; i < criteriaInput.length; i++) {
        const c = criteriaInput[i];
        const cTitle = String(c.title || '').trim();
        if (!cTitle) {
          throw new HttpException(
            {
              title: 'Criterion Title Required',
              code: 'CRITERION_TITLE_REQUIRED',
              message: `Rubric category/criterion #${i + 1} requires a title.`,
            },
            HttpStatus.BAD_REQUEST
          );
        }
        const piId = c.pi_id !== null && c.pi_id !== undefined && String(c.pi_id).trim() !== '' ? Number(c.pi_id) : null;
        if (piId !== null) {
          const piCheck = await query(`SELECT id FROM performance_indicator WHERE id = $1`, [piId]);
          if (piCheck.rows.length === 0) {
            throw new HttpException(
              {
                title: 'Performance Indicator Not Found',
                code: 'PI_NOT_FOUND',
                message: `Performance indicator '${piId}' not found.`,
              },
              HttpStatus.NOT_FOUND
            );
          }
        }
        const normalizedScale = this.buildNormalizedScale(activeLevels, c.scale);

        if (c.id && existingCritIds.has(String(c.id))) {
          await query(
            `UPDATE rubric_criterion
             SET pi_id = $1, title = $2, scale = $3::jsonb
             WHERE id = $4 AND rubric_id = $5`,
            [piId, cTitle, JSON.stringify(normalizedScale), Number(c.id), rubricId]
          );
          keptCritIds.add(String(c.id));
        } else {
          const insC = await query(
            `INSERT INTO rubric_criterion (rubric_id, pi_id, title, scale)
             VALUES ($1, $2, $3, $4::jsonb)
             RETURNING id::text`,
            [rubricId, piId, cTitle, JSON.stringify(normalizedScale)]
          );
          keptCritIds.add(insC.rows[0].id);
        }
      }

      for (const oldCritId of existingCritIds) {
        if (!keptCritIds.has(oldCritId)) {
          const hasScores = await query(
            `SELECT COUNT(*)::int AS cnt FROM rubric_score WHERE criterion_id = $1`,
            [Number(oldCritId)]
          );
          if ((hasScores.rows[0]?.cnt || 0) > 0) {
            throw new HttpException(
              {
                title: 'Criterion Has Evaluations',
                code: 'CRITERION_IN_USE',
                message: `Cannot remove criterion '${oldCritId}' because student evaluations are already recorded against it.`,
              },
              HttpStatus.CONFLICT
            );
          }
          await query(`DELETE FROM rubric_criterion WHERE id = $1 AND rubric_id = $2`, [
            Number(oldCritId),
            rubricId,
          ]);
        }
      }
    } else if (Array.isArray(levelsInput) && activeLevels.length > 0) {
      // Keep existing criteria scale labels/scores synchronized when levels are updated
      const curCrits = await query(
        `SELECT id, scale FROM rubric_criterion WHERE rubric_id = $1`,
        [rubricId]
      );
      for (const cr of curCrits.rows) {
        const synced = this.buildNormalizedScale(activeLevels, Array.isArray(cr.scale) ? cr.scale : []);
        await query(`UPDATE rubric_criterion SET scale = $1::jsonb WHERE id = $2`, [
          JSON.stringify(synced),
          cr.id,
        ]);
      }
    }
  }

  async updateRubricFull(id: string, dto: RubricsUpdateFullDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const existing = await this.getRubricInTx(query, id);
      const code = dto.code !== undefined ? this.validateRubricCode(dto.code) : existing.code;
      const title = dto.title !== undefined ? this.validateRubricTitle(dto.title) : existing.title;
      const appliesTo = dto.applies_to ?? existing.applies_to;

      const dupCheck = await query(
        `SELECT id FROM rubric WHERE lower(code) = lower($1) AND id <> $2`,
        [code, Number(id)]
      );
      if (dupCheck.rows.length > 0) {
        throw new HttpException(
          {
            title: 'Duplicate Rubric Code',
            code: 'RUBRIC_CODE_EXISTS',
            message: `A rubric with code '${code}' already exists in this institution.`,
          },
          HttpStatus.CONFLICT
        );
      }

      await query(
        `UPDATE rubric SET code = $1, title = $2, applies_to = $3 WHERE id = $4`,
        [code, title, appliesTo, Number(id)]
      );

      await this.syncLevelsAndCriteriaInTx(query, Number(id), dto.levels, dto.criteria);
      return this.getRubricInTx(query, id);
    });
  }

  async addLevelAndCategory(rubricId: string, dto: RubricsAddLevelAndCategoryDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const existing = await this.getRubricInTx(query, rubricId);
      const rId = Number(existing.id);

      if (dto.level) {
        const lName = String(dto.level.name || '').trim();
        if (!lName) {
          throw new HttpException(
            { title: 'Level Name Required', code: 'LEVEL_NAME_REQUIRED', message: 'Level name is required.' },
            HttpStatus.BAD_REQUEST
          );
        }
        const score = this.formatDecimal2(dto.level.score ?? '1.00');
        const seq = Number(dto.level.seq || existing.levels.length + 1);
        await query(
          `INSERT INTO rubric_level (rubric_id, name, score, seq)
           VALUES ($1, $2, $3::numeric, $4)`,
          [rId, lName, score, seq]
        );
      }

      const refreshedLvls = await query(
        `SELECT id::text, name, score::text, seq FROM rubric_level WHERE rubric_id = $1 ORDER BY seq ASC, id ASC`,
        [rId]
      );

      // Sync existing criteria scales when a new level is added
      if (dto.level) {
        const curCrits = await query(`SELECT id, scale FROM rubric_criterion WHERE rubric_id = $1`, [rId]);
        for (const cr of curCrits.rows) {
          const synced = this.buildNormalizedScale(refreshedLvls.rows, cr.scale);
          await query(`UPDATE rubric_criterion SET scale = $1::jsonb WHERE id = $2`, [
            JSON.stringify(synced),
            cr.id,
          ]);
        }
      }

      if (dto.category) {
        const cTitle = String(dto.category.title || '').trim();
        if (!cTitle) {
          throw new HttpException(
            { title: 'Category Title Required', code: 'CRITERION_TITLE_REQUIRED', message: 'Category title is required.' },
            HttpStatus.BAD_REQUEST
          );
        }
        const piId =
          dto.category.pi_id !== null &&
          dto.category.pi_id !== undefined &&
          String(dto.category.pi_id).trim() !== ''
            ? Number(dto.category.pi_id)
            : null;
        if (piId !== null) {
          const piCheck = await query(`SELECT id FROM performance_indicator WHERE id = $1`, [piId]);
          if (piCheck.rows.length === 0) {
            throw new HttpException(
              { title: 'Performance Indicator Not Found', code: 'PI_NOT_FOUND', message: `Performance indicator '${piId}' not found.` },
              HttpStatus.NOT_FOUND
            );
          }
        }
        const scale = this.buildNormalizedScale(refreshedLvls.rows, dto.category.scale);
        await query(
          `INSERT INTO rubric_criterion (rubric_id, pi_id, title, scale)
           VALUES ($1, $2, $3, $4::jsonb)`,
          [rId, piId, cTitle, JSON.stringify(scale)]
        );
      }

      return this.getRubricInTx(query, rubricId);
    });
  }

  async deleteRubric(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const existing = await this.getRubricInTx(query, id);
      if (existing.evaluations_count > 0) {
        throw new HttpException(
          {
            title: 'Rubric In Use By Student Evaluations',
            code: 'RUBRIC_IN_USE',
            message: `Cannot delete rubric '${existing.code}' because ${existing.evaluations_count} student evaluation score(s) exist against its criteria.`,
          },
          HttpStatus.CONFLICT
        );
      }

      // Remove from student_work.rubric_weightage if un-evaluated project referenced it
      const linkedWorks = await query(
        `SELECT id, rubric_weightage
         FROM student_work
         WHERE jsonb_typeof(rubric_weightage->'rubrics') = 'array'`
      );
      for (const sw of linkedWorks.rows) {
        const arr: any[] = sw.rubric_weightage?.rubrics || [];
        const filtered = arr.filter((x) => String(x.rubric_id) !== String(id));
        if (filtered.length !== arr.length) {
          await query(
            `UPDATE student_work SET rubric_weightage = $1::jsonb WHERE id = $2`,
            [JSON.stringify({ ...(sw.rubric_weightage || {}), rubrics: filtered }), sw.id]
          );
        }
      }

      await query(`DELETE FROM rubric WHERE id = $1`, [Number(id)]);
      return { deleted: true, id: String(id), code: existing.code };
    });
  }

  getRubricsImportTemplate(): string {
    return [
      'code,title,applies_to,levels,custom_categories',
      'RUB-PROJ-101,"Major Software Design & Verification Rubric",project,"Exemplary:4|Proficient:3|Developing:2|Beginning:1","Architecture & Design|Automated Test Coverage|Technical Documentation"',
      'RUB-SEM-102,"Postgraduate Research Seminar Rubric",seminar,"Excellent:5|Good:3|Fair:1","Literature Review Synthesis|Oral Presentation & Q&A"',
    ].join('\n');
  }

  async importRubricsCsv(dto: RubricsImportCsvDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const { rows } = this.parseCsvWithHeaders(dto.csv);
      const errors: Array<{ row: number; field?: string; message: string }> = [];
      let okRows = 0;

      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const rowNo = i + 2;
        const code = (r.code || '').trim();
        if (!code) {
          errors.push({ row: rowNo, field: 'code', message: 'code is required.' });
          continue;
        }
        const title = (r.title || '').trim();
        if (!title) {
          errors.push({ row: rowNo, field: 'title', message: 'title is required.' });
          continue;
        }
        if (title.length > 500) {
          errors.push({
            row: rowNo,
            field: 'title',
            message: `title exceeds 500 character limit (${title.length} chars).`,
          });
          continue;
        }
        const appliesTo = (r.applies_to || '').trim().toLowerCase();
        if (!(RUBRIC_APPLIES_TO as readonly string[]).includes(appliesTo)) {
          errors.push({
            row: rowNo,
            field: 'applies_to',
            message: `Invalid applies_to '${r.applies_to}' (must be project, seminar, internship, or assignment).`,
          });
          continue;
        }

        const dup = await query(`SELECT id FROM rubric WHERE lower(code) = lower($1)`, [code]);
        let rubricId: number;
        if (dup.rows.length > 0) {
          rubricId = Number(dup.rows[0].id);
          await query(`UPDATE rubric SET title = $1, applies_to = $2 WHERE id = $3`, [
            title,
            appliesTo,
            rubricId,
          ]);
        } else {
          const ins = await query(
            `INSERT INTO rubric (code, title, applies_to) VALUES ($1, $2, $3) RETURNING id`,
            [code, title, appliesTo]
          );
          rubricId = Number(ins.rows[0].id);
        }

        // Parse optional levels column e.g. "Exemplary:4|Proficient:3|Developing:2|Beginning:1"
        const parsedLevels: Array<{ name: string; score: string; seq: number }> = [];
        if (r.levels && r.levels.trim()) {
          const parts = r.levels.split('|').map((s) => s.trim()).filter(Boolean);
          let levelErr = false;
          for (let li = 0; li < parts.length; li++) {
            const [ln, ls] = parts[li].split(':').map((s) => s.trim());
            if (!ln || !ls || Number.isNaN(Number(ls))) {
              errors.push({ row: rowNo, field: 'levels', message: `Invalid level specification '${parts[li]}'.` });
              levelErr = true;
              break;
            }
            parsedLevels.push({ name: ln, score: this.formatDecimal2(ls), seq: li + 1 });
          }
          if (levelErr) continue;
        } else {
          DEFAULT_LEVELS.forEach((dl) => parsedLevels.push({ ...dl }));
        }

        await query(`DELETE FROM rubric_level WHERE rubric_id = $1`, [rubricId]);
        for (const pl of parsedLevels) {
          await query(
            `INSERT INTO rubric_level (rubric_id, name, score, seq) VALUES ($1, $2, $3::numeric, $4)`,
            [rubricId, pl.name, pl.score, pl.seq]
          );
        }

        if (r.custom_categories && r.custom_categories.trim()) {
          const cats = r.custom_categories.split('|').map((s) => s.trim()).filter(Boolean);
          for (const catTitle of cats) {
            const scale = this.buildNormalizedScale(parsedLevels);
            await query(
              `INSERT INTO rubric_criterion (rubric_id, pi_id, title, scale) VALUES ($1, NULL, $2, $3::jsonb)`,
              [rubricId, catTitle, JSON.stringify(scale)]
            );
          }
        }

        okRows++;
      }

      const jobId = await this.recordImportJobInTx(
        query,
        'rubric',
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

  async exportRubricsCsv(q: Record<string, any> = {}, user?: any) {
    const listed = await this.listRubrics({ ...q, page: 1, limit: 250 });
    const lines = [
      'rubric_id,code,title,applies_to,levels_count,criteria_count,pi_criteria_count,custom_criteria_count,max_level_score,max_total_score,linked_projects_count,evaluations_count',
    ];
    for (const r of listed.data) {
      lines.push(
        [
          r.id,
          r.code,
          r.title,
          r.applies_to,
          r.levels_count,
          r.criteria_count,
          r.pi_criteria_count,
          r.custom_criteria_count,
          r.max_level_score,
          r.max_total_score,
          r.linked_projects_count,
          r.evaluations_count,
        ]
          .map((v) => this.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    return this.tenantDb.execute(async ({ query }) => {
      const exp = await this.recordExportJobInTx(
        query,
        'rubrics_register',
        'csv',
        q,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { ...exp, total: listed.data.length, csv };
    });
  }

  // =========================================================================
  // 3. RUBRIC LEVELS (rubric_level)
  // =========================================================================

  async listLevels(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const conds: string[] = [];
      const params: any[] = [];

      if (q.rubric_id) {
        params.push(Number(q.rubric_id));
        conds.push(`rl.rubric_id = $${params.length}`);
      }
      if (q.search && String(q.search).trim()) {
        params.push(`%${String(q.search).trim()}%`);
        conds.push(`(rl.name ILIKE $${params.length} OR r.code ILIKE $${params.length} OR r.title ILIKE $${params.length})`);
      }

      const whereSql = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
      const cntRes = await query(
        `SELECT COUNT(*)::int AS total FROM rubric_level rl JOIN rubric r ON r.id = rl.rubric_id ${whereSql}`,
        params
      );
      const total = cntRes.rows[0]?.total || 0;

      const res = await query(
        `SELECT rl.id::text, rl.rubric_id::text, r.code AS rubric_code, r.title AS rubric_title,
                rl.name, rl.score::text, rl.seq
         FROM rubric_level rl
         JOIN rubric r ON r.id = rl.rubric_id
         ${whereSql}
         ORDER BY rl.rubric_id DESC, rl.seq ASC, rl.id ASC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      );

      return {
        data: res.rows,
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      };
    });
  }

  async getLevel(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT rl.id::text, rl.rubric_id::text, r.code AS rubric_code, r.title AS rubric_title,
                rl.name, rl.score::text, rl.seq
         FROM rubric_level rl
         JOIN rubric r ON r.id = rl.rubric_id
         WHERE rl.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Rubric Level Not Found', code: 'RUBRIC_LEVEL_NOT_FOUND', message: `Rubric level '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async upsertLevel(dto: RubricsUpsertLevelDto, id?: string) {
    const name = String(dto.name || '').trim();
    if (!name) {
      throw new HttpException(
        { title: 'Level Name Required', code: 'LEVEL_NAME_REQUIRED', message: 'Rubric level name is required.' },
        HttpStatus.BAD_REQUEST
      );
    }
    const score = this.formatDecimal2(dto.score);
    if (this.parseScaledHundredths(score) < 0n) {
      throw new HttpException(
        { title: 'Invalid Level Score', code: 'LEVEL_SCORE_NEGATIVE', message: 'Rubric level score cannot be negative.' },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      const rubricId = Number(dto.rubric_id);
      const rubCheck = await query(`SELECT id FROM rubric WHERE id = $1`, [rubricId]);
      if (rubCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Rubric Not Found', code: 'RUBRIC_NOT_FOUND', message: `Rubric '${dto.rubric_id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      let seq = dto.seq !== undefined ? Number(dto.seq) : 0;
      if (!seq) {
        const maxSeqRes = await query(
          `SELECT COALESCE(MAX(seq), 0)::int + 1 AS next_seq FROM rubric_level WHERE rubric_id = $1`,
          [rubricId]
        );
        seq = maxSeqRes.rows[0]?.next_seq || 1;
      }

      let levelRow: any;
      if (id) {
        const upd = await query(
          `UPDATE rubric_level
           SET rubric_id = $1, name = $2, score = $3::numeric, seq = $4
           WHERE id = $5
           RETURNING id::text, rubric_id::text, name, score::text, seq`,
          [rubricId, name, score, seq, Number(id)]
        );
        if (upd.rows.length === 0) {
          throw new HttpException(
            { title: 'Rubric Level Not Found', code: 'RUBRIC_LEVEL_NOT_FOUND', message: `Rubric level '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        levelRow = upd.rows[0];
      } else {
        const ins = await query(
          `INSERT INTO rubric_level (rubric_id, name, score, seq)
           VALUES ($1, $2, $3::numeric, $4)
           RETURNING id::text, rubric_id::text, name, score::text, seq`,
          [rubricId, name, score, seq]
        );
        levelRow = ins.rows[0];
      }

      // Sync existing criteria scales on this rubric
      const lvls = await query(
        `SELECT id::text, name, score::text, seq FROM rubric_level WHERE rubric_id = $1 ORDER BY seq ASC, id ASC`,
        [rubricId]
      );
      const crits = await query(`SELECT id, scale FROM rubric_criterion WHERE rubric_id = $1`, [rubricId]);
      for (const cr of crits.rows) {
        const synced = this.buildNormalizedScale(lvls.rows, cr.scale);
        await query(`UPDATE rubric_criterion SET scale = $1::jsonb WHERE id = $2`, [
          JSON.stringify(synced),
          cr.id,
        ]);
      }

      return levelRow;
    });
  }

  async deleteLevel(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(
        `DELETE FROM rubric_level WHERE id = $1 RETURNING id::text, rubric_id::text`,
        [Number(id)]
      );
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Rubric Level Not Found', code: 'RUBRIC_LEVEL_NOT_FOUND', message: `Rubric level '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const rubricId = Number(del.rows[0].rubric_id);
      const lvls = await query(
        `SELECT id::text, name, score::text, seq FROM rubric_level WHERE rubric_id = $1 ORDER BY seq ASC, id ASC`,
        [rubricId]
      );
      if (lvls.rows.length > 0) {
        const crits = await query(`SELECT id, scale FROM rubric_criterion WHERE rubric_id = $1`, [rubricId]);
        for (const cr of crits.rows) {
          const synced = this.buildNormalizedScale(lvls.rows, cr.scale);
          await query(`UPDATE rubric_criterion SET scale = $1::jsonb WHERE id = $2`, [
            JSON.stringify(synced),
            cr.id,
          ]);
        }
      }
      return { deleted: true, id: String(id) };
    });
  }

  async exportLevelsCsv(q: Record<string, any> = {}, user?: any) {
    const listed = await this.listLevels({ ...q, page: 1, limit: 250 });
    const lines = ['level_id,rubric_id,rubric_code,rubric_title,seq,name,score'];
    for (const l of listed.data) {
      lines.push(
        [l.id, l.rubric_id, l.rubric_code, l.rubric_title, l.seq, l.name, l.score]
          .map((v) => this.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    return this.tenantDb.execute(async ({ query }) => {
      const exp = await this.recordExportJobInTx(
        query,
        'rubric_levels_register',
        'csv',
        q,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { ...exp, total: listed.data.length, csv };
    });
  }

  // =========================================================================
  // 4. RUBRIC CRITERIA / CUSTOM CATEGORIES & SELECT FROM PERFORMANCE INDICATOR
  // =========================================================================

  async listPerformanceIndicators(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const conds: string[] = [];
      const params: any[] = [];

      if (q.program_id && q.program_id !== 'all') {
        params.push(Number(q.program_id));
        conds.push(`po.program_id = $${params.length}`);
      }
      if (q.po_id && q.po_id !== 'all') {
        params.push(Number(q.po_id));
        conds.push(`pi.po_id = $${params.length}`);
      }
      if (q.search && String(q.search).trim()) {
        params.push(`%${String(q.search).trim()}%`);
        const p = `$${params.length}`;
        conds.push(`(pi.code ILIKE ${p} OR pi.statement ILIKE ${p} OR po.code ILIKE ${p} OR comp.code ILIKE ${p})`);
      }

      const whereSql = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
      const res = await query(
        `SELECT pi.id::text, pi.po_id::text, pi.competency_id::text, pi.code, pi.statement,
                po.code AS po_code, po.kind AS po_kind, po.statement AS po_statement,
                prog.id::text AS program_id, prog.code AS program_code, prog.name AS program_name,
                comp.code AS competency_code, comp.statement AS competency_statement
         FROM performance_indicator pi
         JOIN program_outcome po ON po.id = pi.po_id
         JOIN program prog ON prog.id = po.program_id
         LEFT JOIN competency comp ON comp.id = pi.competency_id
         ${whereSql}
         ORDER BY prog.code ASC, po.code ASC, pi.code ASC`,
        params
      );
      return { data: res.rows, total: res.rows.length };
    });
  }

  async listCriteria(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const conds: string[] = [];
      const params: any[] = [];

      if (q.rubric_id) {
        params.push(Number(q.rubric_id));
        conds.push(`rc.rubric_id = $${params.length}`);
      }
      if (q.category_type === 'custom') {
        conds.push(`rc.pi_id IS NULL`);
      } else if (q.category_type === 'pi' || q.category_type === 'performance_indicator') {
        conds.push(`rc.pi_id IS NOT NULL`);
      }
      if (q.search && String(q.search).trim()) {
        params.push(`%${String(q.search).trim()}%`);
        const p = `$${params.length}`;
        conds.push(`(rc.title ILIKE ${p} OR r.code ILIKE ${p} OR pi.code ILIKE ${p} OR pi.statement ILIKE ${p})`);
      }

      const whereSql = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
      const cntRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM rubric_criterion rc
         JOIN rubric r ON r.id = rc.rubric_id
         LEFT JOIN performance_indicator pi ON pi.id = rc.pi_id
         ${whereSql}`,
        params
      );
      const total = cntRes.rows[0]?.total || 0;

      const res = await query(
        `SELECT rc.id::text, rc.rubric_id::text, r.code AS rubric_code, r.title AS rubric_title,
                rc.pi_id::text, rc.title, rc.scale,
                pi.code AS pi_code, pi.statement AS pi_statement,
                po.code AS po_code, po.kind AS po_kind,
                comp.code AS competency_code,
                (SELECT COUNT(*)::int FROM rubric_score rs WHERE rs.criterion_id = rc.id) AS evaluations_count
         FROM rubric_criterion rc
         JOIN rubric r ON r.id = rc.rubric_id
         LEFT JOIN performance_indicator pi ON pi.id = rc.pi_id
         LEFT JOIN program_outcome po ON po.id = pi.po_id
         LEFT JOIN competency comp ON comp.id = pi.competency_id
         ${whereSql}
         ORDER BY rc.rubric_id DESC, rc.id ASC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      );

      return {
        data: res.rows.map((c: any) => ({
          ...c,
          category_type: c.pi_id ? 'performance_indicator' : 'custom',
        })),
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      };
    });
  }

  async getCriterion(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT rc.id::text, rc.rubric_id::text, r.code AS rubric_code, r.title AS rubric_title,
                rc.pi_id::text, rc.title, rc.scale,
                pi.code AS pi_code, pi.statement AS pi_statement,
                po.code AS po_code, po.kind AS po_kind,
                comp.code AS competency_code
         FROM rubric_criterion rc
         JOIN rubric r ON r.id = rc.rubric_id
         LEFT JOIN performance_indicator pi ON pi.id = rc.pi_id
         LEFT JOIN program_outcome po ON po.id = pi.po_id
         LEFT JOIN competency comp ON comp.id = pi.competency_id
         WHERE rc.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Criterion Not Found', code: 'CRITERION_NOT_FOUND', message: `Rubric criterion '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return {
        ...res.rows[0],
        category_type: res.rows[0].pi_id ? 'performance_indicator' : 'custom',
      };
    });
  }

  async upsertCriterion(dto: RubricsUpsertCriterionDto, id?: string) {
    const cTitle = String(dto.title || '').trim();
    if (!cTitle) {
      throw new HttpException(
        { title: 'Criterion Title Required', code: 'CRITERION_TITLE_REQUIRED', message: 'Criterion title is required.' },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      const rubricId = Number(dto.rubric_id);
      const rubCheck = await query(`SELECT id FROM rubric WHERE id = $1`, [rubricId]);
      if (rubCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Rubric Not Found', code: 'RUBRIC_NOT_FOUND', message: `Rubric '${dto.rubric_id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      const piId =
        dto.pi_id !== null && dto.pi_id !== undefined && String(dto.pi_id).trim() !== ''
          ? Number(dto.pi_id)
          : null;
      if (piId !== null) {
        const piCheck = await query(`SELECT id FROM performance_indicator WHERE id = $1`, [piId]);
        if (piCheck.rows.length === 0) {
          throw new HttpException(
            { title: 'Performance Indicator Not Found', code: 'PI_NOT_FOUND', message: `Performance indicator '${piId}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
      }

      const lvls = await query(
        `SELECT id::text, name, score::text, seq FROM rubric_level WHERE rubric_id = $1 ORDER BY seq ASC, id ASC`,
        [rubricId]
      );
      const scale = this.buildNormalizedScale(lvls.rows, dto.scale);

      let targetId: string;
      if (id) {
        const upd = await query(
          `UPDATE rubric_criterion
           SET rubric_id = $1, pi_id = $2, title = $3, scale = $4::jsonb
           WHERE id = $5
           RETURNING id::text`,
          [rubricId, piId, cTitle, JSON.stringify(scale), Number(id)]
        );
        if (upd.rows.length === 0) {
          throw new HttpException(
            { title: 'Criterion Not Found', code: 'CRITERION_NOT_FOUND', message: `Rubric criterion '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        targetId = upd.rows[0].id;
      } else {
        const ins = await query(
          `INSERT INTO rubric_criterion (rubric_id, pi_id, title, scale)
           VALUES ($1, $2, $3, $4::jsonb)
           RETURNING id::text`,
          [rubricId, piId, cTitle, JSON.stringify(scale)]
        );
        targetId = ins.rows[0].id;
      }

      const fullRes = await query(
        `SELECT rc.id::text, rc.rubric_id::text, rc.pi_id::text, rc.title, rc.scale,
                pi.code AS pi_code, pi.statement AS pi_statement,
                po.code AS po_code, po.kind AS po_kind
         FROM rubric_criterion rc
         LEFT JOIN performance_indicator pi ON pi.id = rc.pi_id
         LEFT JOIN program_outcome po ON po.id = pi.po_id
         WHERE rc.id = $1`,
        [Number(targetId)]
      );
      return {
        ...fullRes.rows[0],
        category_type: fullRes.rows[0].pi_id ? 'performance_indicator' : 'custom',
      };
    });
  }

  async selectFromPerformanceIndicators(dto: RubricsSelectFromPiDto) {
    if (!Array.isArray(dto.pi_ids) || dto.pi_ids.length === 0) {
      throw new HttpException(
        {
          title: 'Performance Indicator Selection Required',
          code: 'PI_IDS_REQUIRED',
          message: 'Select at least one Performance Indicator.',
        },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      const rubricId = Number(dto.rubric_id);
      const rubCheck = await query(`SELECT id FROM rubric WHERE id = $1`, [rubricId]);
      if (rubCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Rubric Not Found', code: 'RUBRIC_NOT_FOUND', message: `Rubric '${dto.rubric_id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      const lvls = await query(
        `SELECT id::text, name, score::text, seq FROM rubric_level WHERE rubric_id = $1 ORDER BY seq ASC, id ASC`,
        [rubricId]
      );

      const addedIds: string[] = [];
      for (const rawPiId of dto.pi_ids) {
        const piRes = await query(
          `SELECT pi.id, pi.code, pi.statement, po.code AS po_code
           FROM performance_indicator pi
           JOIN program_outcome po ON po.id = pi.po_id
           WHERE pi.id = $1`,
          [Number(rawPiId)]
        );
        if (piRes.rows.length === 0) {
          throw new HttpException(
            {
              title: 'Performance Indicator Not Found',
              code: 'PI_NOT_FOUND',
              message: `Performance indicator '${rawPiId}' not found.`,
            },
            HttpStatus.NOT_FOUND
          );
        }
        const pi = piRes.rows[0];
        const title =
          dto.pi_ids.length === 1 && dto.custom_title?.trim()
            ? dto.custom_title.trim()
            : `[${pi.po_code} · PI ${pi.code}] ${pi.statement}`;

        const defaultDescs = lvls.rows.map((lvl: any) => ({
          seq: Number(lvl.seq),
          score: Math.round(Number(lvl.score)),
          label: lvl.name,
          desc: `${lvl.name} attainment of PI ${pi.code}: ${pi.statement}`,
        }));
        const scale = this.buildNormalizedScale(lvls.rows, dto.scale || defaultDescs);

        const ins = await query(
          `INSERT INTO rubric_criterion (rubric_id, pi_id, title, scale)
           VALUES ($1, $2, $3, $4::jsonb)
           RETURNING id::text`,
          [rubricId, Number(pi.id), title, JSON.stringify(scale)]
        );
        addedIds.push(ins.rows[0].id);
      }

      const rubric = await this.getRubricInTx(query, rubricId);
      return {
        added_criteria_ids: addedIds,
        added_count: addedIds.length,
        rubric,
      };
    });
  }

  async deleteCriterion(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const scoreCheck = await query(
        `SELECT COUNT(*)::int AS cnt FROM rubric_score WHERE criterion_id = $1`,
        [Number(id)]
      );
      if ((scoreCheck.rows[0]?.cnt || 0) > 0) {
        throw new HttpException(
          {
            title: 'Criterion Has Evaluations',
            code: 'CRITERION_IN_USE',
            message: `Cannot delete criterion '${id}' because student evaluations exist against it.`,
          },
          HttpStatus.CONFLICT
        );
      }
      const del = await query(`DELETE FROM rubric_criterion WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Criterion Not Found', code: 'CRITERION_NOT_FOUND', message: `Rubric criterion '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: String(id) };
    });
  }

  async exportCriteriaCsv(q: Record<string, any> = {}, user?: any) {
    const listed = await this.listCriteria({ ...q, page: 1, limit: 250 });
    const lines = [
      'criterion_id,rubric_id,rubric_code,category_type,pi_code,po_code,title,scale_levels_summary,evaluations_count',
    ];
    for (const c of listed.data) {
      const scaleSummary = Array.isArray(c.scale)
        ? c.scale.map((s: any) => `${s.label} (${s.score}): ${s.desc || ''}`).join(' | ')
        : '';
      lines.push(
        [
          c.id,
          c.rubric_id,
          c.rubric_code,
          c.category_type,
          c.pi_code || '',
          c.po_code || '',
          c.title,
          scaleSummary,
          c.evaluations_count,
        ]
          .map((v) => this.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    return this.tenantDb.execute(async ({ query }) => {
      const exp = await this.recordExportJobInTx(
        query,
        'rubric_criteria_register',
        'csv',
        q,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { ...exp, total: listed.data.length, csv };
    });
  }

  // =========================================================================
  // 5. NEW PROJECT TYPE OPTIONS (lookup_value: list_code = 'project_type')
  // =========================================================================

  async listProjectTypes(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      await this.ensureDefaultProjectTypesInTx(query);
      const onlyActive = q.include_inactive !== 'true';
      const res = await query(
        `SELECT lv.id::text, lv.code, lv.label, lv.sort_order, lv.is_active, lv.meta,
                (SELECT COUNT(*)::int FROM student_work sw WHERE sw.project_type_id = lv.id) AS projects_count
         FROM lookup_value lv
         WHERE lv.list_code = 'project_type'
           AND ($1::boolean = false OR lv.is_active = true)
         ORDER BY lv.sort_order ASC, lv.id ASC`,
        [onlyActive]
      );
      return { data: res.rows, total: res.rows.length };
    });
  }

  async upsertProjectType(dto: RubricsUpsertProjectTypeDto, id?: string) {
    const label = String(dto.label || '').trim();
    if (!label) {
      throw new HttpException(
        { title: 'Project Type Label Required', code: 'PROJECT_TYPE_LABEL_REQUIRED', message: 'Project type label is required.' },
        HttpStatus.BAD_REQUEST
      );
    }
    const code = (dto.code || label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')).slice(0, 80);

    return this.tenantDb.execute(async ({ query }) => {
      await this.ensureDefaultProjectTypesInTx(query);
      const meta = { default_kind: dto.default_kind || 'project' };

      if (id) {
        const upd = await query(
          `UPDATE lookup_value
           SET code = $1,
               label = $2,
               sort_order = COALESCE($3, sort_order),
               is_active = COALESCE($4, is_active),
               meta = $5::jsonb
           WHERE id = $6 AND list_code = 'project_type'
           RETURNING id::text, code, label, sort_order, is_active, meta`,
          [code, label, dto.sort_order ?? null, dto.is_active ?? null, JSON.stringify(meta), Number(id)]
        );
        if (upd.rows.length === 0) {
          throw new HttpException(
            { title: 'Project Type Not Found', code: 'PROJECT_TYPE_NOT_FOUND', message: `Project type '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        return upd.rows[0];
      }

      const nextOrd = await query(
        `SELECT COALESCE(MAX(sort_order), 0)::int + 1 AS next_order FROM lookup_value WHERE list_code = 'project_type'`
      );
      const ins = await query(
        `INSERT INTO lookup_value (list_code, code, label, sort_order, is_active, meta)
         VALUES ('project_type', $1, $2, $3, $4, $5::jsonb)
         ON CONFLICT (institution_id, list_code, label, parent_id)
         DO UPDATE SET code = EXCLUDED.code, is_active = EXCLUDED.is_active, meta = EXCLUDED.meta
         RETURNING id::text, code, label, sort_order, is_active, meta`,
        [code, label, dto.sort_order ?? nextOrd.rows[0].next_order, dto.is_active ?? true, JSON.stringify(meta)]
      );
      return ins.rows[0];
    });
  }

  async deleteProjectType(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const used = await query(`SELECT COUNT(*)::int AS cnt FROM student_work WHERE project_type_id = $1`, [Number(id)]);
      if ((used.rows[0]?.cnt || 0) > 0) {
        const deactivated = await query(
          `UPDATE lookup_value SET is_active = false WHERE id = $1 AND list_code = 'project_type' RETURNING id::text`,
          [Number(id)]
        );
        if (deactivated.rows.length === 0) {
          throw new HttpException(
            { title: 'Project Type Not Found', code: 'PROJECT_TYPE_NOT_FOUND', message: `Project type '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        return { deleted: false, deactivated: true, id: String(id) };
      }
      const del = await query(
        `DELETE FROM lookup_value WHERE id = $1 AND list_code = 'project_type' RETURNING id::text`,
        [Number(id)]
      );
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Project Type Not Found', code: 'PROJECT_TYPE_NOT_FOUND', message: `Project type '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, deactivated: false, id: String(id) };
    });
  }

  // =========================================================================
  // 6. SETTINGS, PREFERENCES, EDITABLE TEMPLATES & FULL-CONTENT PRINT PDF
  // =========================================================================

  async getSettingsBundle(user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      await this.ensureDefaultProjectTypesInTx(query);
      await this.ensureDefaultTemplatesInTx(query, user?.userId ? Number(user.userId) : null);

      const setRes = await query(
        `SELECT value FROM module_setting WHERE module_code = 'rubrics' AND key = 'general_settings'`
      );
      const defaults = {
        max_rubric_title_chars: 500,
        enforce_weightage_100_pct: true,
        default_scale_levels: 4,
        full_content_print_no_truncate: true,
      };
      const generalSettings = { ...defaults, ...(setRes.rows[0]?.value || {}) };

      const tmplRes = await query(
        `SELECT id::text, name, kind, page_size, orientation, layout, body_html, parameters, is_default
         FROM document_template
         WHERE module_code = 'rubrics' AND is_active = true
         ORDER BY is_default DESC, id ASC`
      );

      const ptRes = await query(
        `SELECT lv.id::text, lv.code, lv.label, lv.sort_order, lv.is_active, lv.meta,
                (SELECT COUNT(*)::int FROM student_work sw WHERE sw.project_type_id = lv.id) AS projects_count
         FROM lookup_value lv
         WHERE lv.list_code = 'project_type'
         ORDER BY lv.sort_order ASC, lv.id ASC`
      );

      let preferences: Record<string, any> = {};
      if (user?.userId) {
        const prefRes = await query(
          `SELECT screen, columns, filters, page_size
           FROM user_screen_preference
           WHERE user_id = $1 AND screen LIKE 'rubrics.%'`,
          [Number(user.userId)]
        );
        for (const p of prefRes.rows) {
          preferences[p.screen] = p;
        }
      }

      return {
        general_settings: generalSettings,
        project_types: ptRes.rows,
        templates: tmplRes.rows,
        preferences,
      };
    });
  }

  async updateSettings(dto: RubricsUpdateSettingsDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      const curRes = await query(
        `SELECT value FROM module_setting WHERE module_code = 'rubrics' AND key = 'general_settings'`
      );
      const nextVal = {
        max_rubric_title_chars: 500,
        enforce_weightage_100_pct: dto.enforce_weightage_100_pct ?? curRes.rows[0]?.value?.enforce_weightage_100_pct ?? true,
        default_scale_levels: dto.default_scale_levels ?? curRes.rows[0]?.value?.default_scale_levels ?? 4,
        full_content_print_no_truncate:
          dto.full_content_print_no_truncate ?? curRes.rows[0]?.value?.full_content_print_no_truncate ?? true,
      };

      await query(
        `INSERT INTO module_setting (module_code, key, value, updated_by, updated_at)
         VALUES ('rubrics', 'general_settings', $1::jsonb, $2, now())
         ON CONFLICT (institution_id, module_code, key)
         DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
        [JSON.stringify(nextVal), uid]
      );
      return nextVal;
    });
  }

  async saveScreenPreference(dto: RubricsSaveScreenPreferenceDto, user?: any) {
    if (!user?.userId) {
      throw new HttpException({ title: 'Unauthorized', code: 'UNAUTHORIZED', message: 'User required.' }, HttpStatus.UNAUTHORIZED);
    }
    return this.tenantDb.execute(async ({ query }) => {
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
          dto.screen,
          dto.columns ? JSON.stringify(dto.columns) : null,
          dto.filters ? JSON.stringify(dto.filters) : null,
          dto.page_size ?? null,
        ]
      );
      return res.rows[0];
    });
  }

  async upsertTemplate(dto: RubricsUpsertTemplateDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      if (dto.is_default) {
        await query(`UPDATE document_template SET is_default = false WHERE module_code = 'rubrics'`);
      }

      const layout = {
        header_html:
          dto.header_html ||
          '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}})</h2><h3 style="white-space:pre-wrap;word-break:break-word;">{{report_title}}</h3><p style="font-size:12px;color:#5D676E;">{{report_meta}}</p></header>',
        footer_html:
          dto.footer_html ||
          '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Campus ERP Rubrics &amp; Projects — Full Content Output | Printed {{printed_timestamp}}</footer>',
      };
      const defaultBody =
        '<div style="white-space:normal;word-break:break-word;overflow:visible;">{{summary_html}}<hr style="margin:12px 0;"/>{{content_html}}</div>';

      const allowedKinds = new Set(['course_file', 'result_report', 'student_report', 'other']);
      const kind = allowedKinds.has(dto.kind || '') ? dto.kind! : 'course_file';

      if (dto.id) {
        const upd = await query(
          `UPDATE document_template
           SET name = $1,
               kind = $2,
               orientation = COALESCE($3, orientation),
               layout = $4::jsonb,
               body_html = COALESCE($5, body_html),
               is_default = COALESCE($6, is_default)
           WHERE id = $7 AND module_code = 'rubrics'
           RETURNING id::text, name, kind, orientation, layout, body_html, is_default`,
          [
            dto.name.trim(),
            kind,
            dto.orientation || 'landscape',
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
           'rubrics', $1, $2, 'A4', $3, $4::jsonb, $5,
           ARRAY['institute_name','institute_code','report_title','report_meta','summary_html','content_html','printed_timestamp'],
           $6, true, $7
         )
         RETURNING id::text, name, kind, orientation, layout, body_html, is_default`,
        [
          kind,
          dto.name.trim(),
          dto.orientation || 'landscape',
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

  interpolate(template: string, vars: Record<string, string>): string {
    return (template || '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, k) => vars[k] ?? '');
  }

  /**
   * Builds a valid %PDF-1.4 document embedding ALL wrapped text lines without truncating
   * long 500-char rubric titles or multi-sentence criterion level descriptions
   * ("Rubrics Module – Full Content Print Output Fix").
   */
  buildFullContentPdfBuffer(renderedHtml: string, orientation = 'landscape'): Buffer {
    const plainText = (renderedHtml || '')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<\/(tr|p|div|h1|h2|h3|h4|li|header|footer)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/[ \t]+/g, ' ')
      .replace(/[()\\]/g, '')
      .trim();

    const rawLines = (plainText || 'Campus ERP Rubrics Full Content Document')
      .split(/\n+/)
      .map((l) => l.trim())
      .filter(Boolean);

    const lineWidth = orientation === 'landscape' ? 115 : 85;
    const wrapped: string[] = [];
    for (const rl of rawLines) {
      if (rl.length <= lineWidth) {
        wrapped.push(rl);
      } else {
        for (let pos = 0; pos < rl.length; pos += lineWidth) {
          wrapped.push(rl.slice(pos, pos + lineWidth));
        }
      }
    }

    const ops = ['BT /F1 9 Tf 12 TL 36 555 Td'];
    for (let i = 0; i < wrapped.length; i++) {
      ops.push(i === 0 ? `(${wrapped[i]}) Tj` : `T* (${wrapped[i]}) Tj`);
    }
    ops.push('ET');
    const streamContent = ops.join('\n');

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

  buildRubricMatrixFullHtml(rubric: any): { reportTitle: string; reportMeta: string; summaryHtml: string; contentHtml: string } {
    const levels: any[] = rubric.levels || [];
    const criteria: any[] = rubric.criteria || [];

    const reportTitle = `${this.escapeHtml(rubric.code)} — ${this.escapeHtml(rubric.title)}`;
    const reportMeta = `Applies To: ${this.escapeHtml(rubric.applies_to)} | Levels: ${levels.length} | Criteria: ${criteria.length} (${rubric.pi_criteria_count} PI-Linked, ${rubric.custom_criteria_count} Custom) | Max Total Score: ${this.escapeHtml(rubric.max_total_score)}`;

    const summaryHtml = `<div style="font-size:12px;line-height:1.5;white-space:pre-wrap;word-break:break-word;overflow-wrap:anywhere;"><strong>Full Rubric Title (${rubric.title.length}/500 chars):</strong> ${this.escapeHtml(rubric.title)}</div>`;

    const levelHeaders = levels
      .map(
        (l) =>
          `<th style="border:1px solid #23362F;padding:8px;background:#F4F6F3;text-align:left;vertical-align:top;word-break:break-word;overflow-wrap:anywhere;">${this.escapeHtml(
            l.name
          )} (${this.escapeHtml(l.score)} pts)</th>`
      )
      .join('');

    const rowsHtml = criteria
      .map((c, idx) => {
        const piBadge = c.pi_id
          ? `<div style="margin-top:4px;font-size:11px;color:#1E3A5F;white-space:pre-wrap;word-break:break-word;"><strong>PI ${this.escapeHtml(
              c.pi_code
            )} (${this.escapeHtml(c.po_code || 'PO')}):</strong> ${this.escapeHtml(c.pi_statement || '')}</div>`
          : `<div style="margin-top:4px;font-size:11px;color:#5D676E;">Custom Category</div>`;

        const scaleArr: any[] = Array.isArray(c.scale) ? c.scale : [];
        const levelCells =
          levels.length > 0
            ? levels
                .map((l) => {
                  const match =
                    scaleArr.find(
                      (s) =>
                        String(s.label || '').toLowerCase() === String(l.name || '').toLowerCase() ||
                        Number(s.seq) === Number(l.seq) ||
                        Math.round(Number(s.score)) === Math.round(Number(l.score))
                    ) || {};
                  return `<td style="border:1px solid #D5DBD7;padding:8px;vertical-align:top;white-space:pre-wrap;word-break:break-word;overflow-wrap:anywhere;overflow:visible;">${this.escapeHtml(
                    match.desc || ''
                  )}</td>`;
                })
                .join('')
            : scaleArr
                .map(
                  (s) =>
                    `<td style="border:1px solid #D5DBD7;padding:8px;vertical-align:top;white-space:pre-wrap;word-break:break-word;overflow-wrap:anywhere;overflow:visible;"><strong>${this.escapeHtml(
                      s.label
                    )} (${this.escapeHtml(s.score)}):</strong> ${this.escapeHtml(s.desc || '')}</td>`
                )
                .join('');

        return `<tr style="page-break-inside:avoid;"><td style="border:1px solid #D5DBD7;padding:8px;vertical-align:top;white-space:pre-wrap;word-break:break-word;overflow-wrap:anywhere;overflow:visible;"><strong>${
          idx + 1
        }. ${this.escapeHtml(c.title)}</strong>${piBadge}</td>${levelCells}</tr>`;
      })
      .join('');

    const contentHtml = `<style>
      .rubric-full-print-table { width: 100%; border-collapse: collapse; table-layout: auto; font-size: 12px; }
      .rubric-full-print-table th, .rubric-full-print-table td { white-space: pre-wrap; word-wrap: break-word; overflow-wrap: anywhere; overflow: visible; text-overflow: clip; }
      @media print { .rubric-full-print-table tr { page-break-inside: avoid; } }
    </style>
    <table class="rubric-full-print-table">
      <thead>
        <tr>
          <th style="border:1px solid #23362F;padding:8px;background:#F4F6F3;text-align:left;width:26%;">Category / Criterion &amp; Performance Indicator</th>
          ${levelHeaders}
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>`;

    return { reportTitle, reportMeta, summaryHtml, contentHtml };
  }
}
