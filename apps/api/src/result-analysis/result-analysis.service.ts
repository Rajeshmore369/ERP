import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { TenantDbService } from '../database/tenant-db.service.js';
import {
  RaAddAttachmentDto,
  RaAssignTemplateUsersDto,
  RaCopyExamDto,
  RaCopyExamQuestionsDto,
  RaImportCsvDto,
  RaSavePaperConfigDto,
  RaSaveScreenPreferenceDto,
  RaTemplateModuleItemDto,
  RaUpdateGeneralSettingsDto,
  RaUpsertColumnTypeDto,
  RaUpsertDocumentTemplateDto,
  RaUpsertExamModuleDto,
  RaUpsertExamModuleTemplateDto,
  RaUpsertLearnerRuleDto,
  RaUpsertPaperQuestionDto,
  RaUpsertPaperSetDto,
  RaUpsertQuestionDto,
} from './dto/result-analysis.dto.js';

@Injectable()
export class ResultAnalysisService {
  constructor(private readonly tenantDb: TenantDbService) {}

  // =========================================================================
  // DECIMAL, DATE (Asia/Kolkata DD/MM/YYYY) & CSV/PDF HELPERS
  // =========================================================================

  toBasisPoints(val: unknown): number {
    if (val === null || val === undefined || String(val).trim() === '') return 0;
    const str = String(val).trim();
    const neg = str.startsWith('-');
    const clean = str.replace(/^[+-]/, '');
    const [whole = '0', frac = ''] = clean.split('.');
    const w = parseInt(whole, 10);
    if (Number.isNaN(w)) return 0;
    const f = parseInt((frac + '00').slice(0, 2), 10) || 0;
    const bp = w * 100 + f;
    return neg ? -bp : bp;
  }

  fromBasisPoints(bp: number, roundOff?: number | null): string {
    if (roundOff === 0) {
      return String(Math.round(bp / 100));
    }
    if (roundOff === 1) {
      const tenths = Math.round(bp / 10);
      const sign = tenths < 0 ? '-' : '';
      const abs = Math.abs(tenths);
      return `${sign}${Math.floor(abs / 10)}.${abs % 10}`;
    }
    const rounded = Math.round(bp);
    const sign = rounded < 0 ? '-' : '';
    const abs = Math.abs(rounded);
    const whole = Math.floor(abs / 100);
    const frac = String(abs % 100).padStart(2, '0');
    return `${sign}${whole}.${frac}`;
  }

  formatDecimal2(val: unknown, fallback = '0.00'): string {
    if (val === null || val === undefined || String(val).trim() === '') return fallback;
    return this.fromBasisPoints(this.toBasisPoints(val));
  }

  formatMarksDisplay(val: unknown, withoutDecimal = false): string {
    const bp = this.toBasisPoints(val);
    if (withoutDecimal) {
      if (bp % 100 === 0) return String(Math.trunc(bp / 100));
      return String(Math.round(bp / 100));
    }
    return this.fromBasisPoints(bp);
  }

  formatIstDateTime(ts: unknown): string | null {
    if (!ts) return null;
    const d = ts instanceof Date ? ts : new Date(String(ts));
    if (Number.isNaN(d.getTime())) return null;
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

  formatIstDate(ts: unknown): string | null {
    if (!ts) return null;
    const d = ts instanceof Date ? ts : new Date(String(ts));
    if (Number.isNaN(d.getTime())) return null;
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(d);
  }

  parseCsvLines(csvText: string): Array<Record<string, string>> {
    const lines = (csvText || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (lines.length < 2) return [];
    const splitRow = (line: string): string[] => {
      const out: string[] = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') {
            cur += '"';
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (ch === ',' && !inQuotes) {
          out.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      out.push(cur.trim());
      return out;
    };
    const headers = splitRow(lines[0]).map((h) => h.trim());
    const rows: Array<Record<string, string>> = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = splitRow(lines[i]);
      const obj: Record<string, string> = {};
      headers.forEach((h, idx) => {
        obj[h] = cols[idx] ?? '';
      });
      rows.push(obj);
    }
    return rows;
  }

  csvEscape(val: unknown): string {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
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

  buildPdfBuffer(renderedHtml: string, orientation = 'portrait'): Buffer {
    const plainText = (renderedHtml || '')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 1800)
      .replace(/[()\\]/g, '');

    const streamContent = `BT /F1 10 Tf 36 760 Td (${plainText || 'Campus ERP Result Analysis Document'}) Tj ET`;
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
    return res.rows[0] ? Number(res.rows[0].id) : null;
  }

  async recordImportJobInTx(
    query: any,
    entity: string,
    csvText: string,
    mode: 'insert' | 'update' | 'upsert',
    totalRows: number,
    okRows: number,
    errors: Array<{ row: number; field?: string; message: string }>,
    userId?: string | number
  ) {
    const uid = userId ? Number(userId) : null;
    const buf = Buffer.from(csvText || '', 'utf8');
    const sf = await query(
      `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
       VALUES ($1, $2, 'text/csv', $3, $4) RETURNING id`,
      [`imports/result_analysis/${entity}_${Date.now()}.csv`, `${entity}_import.csv`, buf.byteLength, uid]
    );
    const status = errors.length > 0 && okRows === 0 ? 'failed' : 'done';
    const ij = await query(
      `INSERT INTO import_job (
         module_code, entity, file_id, mode, status,
         total_rows, ok_rows, error_rows, errors, created_by, finished_at
       )
       VALUES ('result_analysis', $1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, now())
       RETURNING id::text`,
      [entity, sf.rows[0].id, mode, status, totalRows, okRows, errors.length, JSON.stringify(errors), uid]
    );
    const errorCsv =
      errors.length > 0
        ? ['row,field,error_message', ...errors.map((e) => `${e.row},${this.csvEscape(e.field || '')},${this.csvEscape(e.message)}`)].join(
            '\n'
          )
        : null;
    return {
      import_job_id: ij.rows[0].id as string,
      status,
      total_rows: totalRows,
      ok_rows: okRows,
      error_rows: errors.length,
      errors,
      error_csv: errorCsv,
    };
  }

  async recordExportJobInTx(
    query: any,
    reportCode: string,
    format: 'csv' | 'xlsx' | 'pdf',
    filters: Record<string, any>,
    content: Buffer | string,
    userId?: string | number
  ) {
    const uid = userId ? Number(userId) : null;
    const buf = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf8');
    const mime =
      format === 'pdf'
        ? 'application/pdf'
        : format === 'xlsx'
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        : 'text/csv';
    const sf = await query(
      `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
       VALUES ($1, $2, $3, $4, $5) RETURNING id::text`,
      [`exports/result_analysis/${reportCode}_${Date.now()}.${format}`, `${reportCode}.${format}`, mime, buf.byteLength, uid]
    );
    const ej = await query(
      `INSERT INTO export_job (module_code, report_code, format, filters, status, file_id, created_by)
       VALUES ('result_analysis', $1, $2, $3::jsonb, 'done', $4, $5)
       RETURNING id::text`,
      [reportCode, format, JSON.stringify(filters || {}), Number(sf.rows[0].id), uid]
    );
    return { export_job_id: ej.rows[0].id as string, file_id: sf.rows[0].id as string };
  }

  async ensureDefaultTemplateInTx(query: any, kind: 'question_paper' | 'result_report', userId?: number | null) {
    const existing = await query(
      `SELECT *
       FROM document_template
       WHERE module_code = 'result_analysis' AND kind = $1 AND is_active = true
       ORDER BY is_default DESC, id ASC
       LIMIT 1`,
      [kind]
    );
    if (existing.rows[0]) return existing.rows[0];

    const isQp = kind === 'question_paper';
    const ins = await query(
      `INSERT INTO document_template (
         module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
       )
       VALUES (
         'result_analysis', $1, $2, 'A4', $3,
         jsonb_build_object(
           'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}})</h2><h3>{{report_title}}</h3><p style="font-size:12px;color:#5D676E;">{{report_meta}}</p></header>',
           'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Campus ERP Result Analysis | Printed {{printed_timestamp}}</footer>'
         ),
         '<div>{{summary_html}}<hr style="margin:12px 0;"/>{{content_html}}</div>',
         ARRAY['institute_name','institute_code','report_title','report_meta','summary_html','content_html','printed_timestamp'],
         true, true, $4
       )
       RETURNING *`,
      [
        kind,
        isQp
          ? 'Generalized Internal Exam Question Paper Template'
          : 'Official Result Sheet, Mark Sheet & Attainment Report Template',
        isQp ? 'portrait' : 'landscape',
        userId || null,
      ]
    );
    return ins.rows[0];
  }

  // =========================================================================
  // 1. OVERVIEW, GROUP LIST, COURSE LIST & ADMIN TOP 3 RANK HOLDERS
  // =========================================================================

  async getOverview(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const offParams: any[] = [];
      const offWhere: string[] = ['1=1'];
      if (q.department_id) {
        offParams.push(Number(q.department_id));
        offWhere.push(`c.department_id = $${offParams.length}`);
      }
      if (q.program_id) {
        offParams.push(Number(q.program_id));
        offWhere.push(`b.program_id = $${offParams.length}`);
      }
      if (q.term_id) {
        offParams.push(Number(q.term_id));
        offWhere.push(`co.term_id = $${offParams.length}`);
      }
      if (q.section_id) {
        offParams.push(Number(q.section_id));
        offWhere.push(`co.section_id = $${offParams.length}`);
      }
      if (q.faculty_employee_id) {
        offParams.push(Number(q.faculty_employee_id));
        offWhere.push(
          `EXISTS (SELECT 1 FROM offering_faculty ofac WHERE ofac.offering_id = co.id AND ofac.employee_id = $${offParams.length})`
        );
      }
      if (q.search) {
        offParams.push(`%${String(q.search).trim()}%`);
        offWhere.push(`(c.code ILIKE $${offParams.length} OR c.title ILIKE $${offParams.length})`);
      }

      // Course List
      const courseListRes = await query(
        `SELECT
           co.id::text AS offering_id,
           co.status AS offering_status,
           c.id::text AS course_id,
           c.code AS course_code,
           c.title AS course_title,
           c.course_kind,
           c.credits::text,
           d.id::text AS department_id,
           d.code AS department_code,
           d.name AS department_name,
           t.id::text AS term_id,
           t.name AS term_name,
           ay.label AS academic_year_label,
           sec.id::text AS section_id,
           sec.name AS section_name,
           b.id::text AS batch_id,
           p.id::text AS program_id,
           p.code AS program_code,
           p.name AS program_name,
           (
             SELECT COALESCE(string_agg(DISTINCT CONCAT(fp.first_name, ' ', fp.last_name), ', '), 'Unassigned')
             FROM offering_faculty ofac
             JOIN employee fe ON fe.id = ofac.employee_id
             JOIN person fp ON fp.id = fe.person_id
             WHERE ofac.offering_id = co.id
           ) AS faculty_names,
           (SELECT COUNT(*)::int FROM exam e WHERE e.offering_id = co.id) AS exams_count,
           (SELECT COUNT(*)::int FROM exam e WHERE e.offering_id = co.id AND e.status = 'published') AS published_exams_count,
           (SELECT COUNT(*)::int FROM result_sheet rs WHERE rs.offering_id = co.id) AS result_sheets_count,
           (SELECT COUNT(*)::int FROM result_sheet rs WHERE rs.offering_id = co.id AND rs.published_at IS NOT NULL) AS published_sheets_count,
           (SELECT MAX(rs.last_marks_update_at) FROM result_sheet rs WHERE rs.offering_id = co.id) AS last_marks_update_at
         FROM course_offering co
         JOIN course c ON c.id = co.course_id
         JOIN department d ON d.id = c.department_id
         JOIN term t ON t.id = co.term_id
         JOIN academic_year ay ON ay.id = t.academic_year_id
         LEFT JOIN section sec ON sec.id = co.section_id
         LEFT JOIN batch b ON b.id = sec.batch_id
         LEFT JOIN program p ON p.id = b.program_id
         WHERE ${offWhere.join(' AND ')}
         ORDER BY t.seq ASC, c.code ASC, co.id ASC`,
        offParams
      );

      // Group List (per section / academic group)
      const groupListRes = await query(
        `SELECT
           sec.id::text AS section_id,
           sec.name AS section_name,
           t.id::text AS term_id,
           t.name AS term_name,
           ay.label AS academic_year_label,
           p.id::text AS program_id,
           p.code AS program_code,
           p.name AS program_name,
           d.id::text AS department_id,
           d.code AS department_code,
           d.name AS department_name,
           (SELECT COUNT(*)::int FROM student_enrollment se WHERE se.section_id = sec.id AND se.status = 'active') AS student_count,
           (SELECT COUNT(*)::int FROM course_offering co WHERE co.section_id = sec.id) AS offerings_count,
           (
             SELECT COUNT(*)::int
             FROM exam e
             JOIN course_offering co ON co.id = e.offering_id
             WHERE co.section_id = sec.id
           ) AS exams_count,
           (
             SELECT COUNT(*)::int
             FROM result_sheet rs
             JOIN course_offering co ON co.id = rs.offering_id
             WHERE co.section_id = sec.id AND rs.published_at IS NOT NULL
           ) AS published_result_sheets
         FROM section sec
         JOIN term t ON t.id = sec.term_id
         JOIN academic_year ay ON ay.id = t.academic_year_id
         JOIN batch b ON b.id = sec.batch_id
         JOIN program p ON p.id = b.program_id
         JOIN department d ON d.id = p.department_id
         ORDER BY t.seq ASC, p.code ASC, sec.name ASC`
      );

      // KPIs
      const kpiRes = await query(
        `SELECT
           (SELECT COUNT(*)::int FROM course_offering) AS total_offerings,
           (SELECT COUNT(*)::int FROM exam) AS total_exams,
           (SELECT COUNT(*)::int FROM exam WHERE status = 'published') AS published_exams,
           (SELECT COUNT(*)::int FROM result_sheet) AS total_result_sheets,
           (SELECT COUNT(*)::int FROM result_sheet WHERE published_at IS NOT NULL) AS published_result_sheets,
           (SELECT COUNT(*)::int FROM result_update_request WHERE status = 'pending') AS pending_update_requests,
           (SELECT COUNT(*)::int FROM exam_module_template WHERE is_active = true) AS active_templates,
           (
             SELECT COALESCE(ROUND(AVG(value), 2), 0)::text
             FROM attainment_result
             WHERE outcome_type = 'CO' AND method = 'final'
           ) AS avg_co_attainment`
      );

      // Admin Dashboard Top 3 Rank Holders (aggregated across graded attempts on matching offerings)
      const rankParams: any[] = [];
      const rankWhere: string[] = [`ea.status = 'graded'`, `ea.total_marks IS NOT NULL`, `ep.max_marks > 0`];
      if (q.department_id) {
        rankParams.push(Number(q.department_id));
        rankWhere.push(`c.department_id = $${rankParams.length}`);
      }
      if (q.term_id) {
        rankParams.push(Number(q.term_id));
        rankWhere.push(`co.term_id = $${rankParams.length}`);
      }
      if (q.section_id) {
        rankParams.push(Number(q.section_id));
        rankWhere.push(`co.section_id = $${rankParams.length}`);
      }
      if (q.program_id) {
        rankParams.push(Number(q.program_id));
        rankWhere.push(`b.program_id = $${rankParams.length}`);
      }

      const rankRes = await query(
        `SELECT
           s.id::text AS student_id,
           CONCAT(sp.first_name, ' ', sp.last_name) AS student_name,
           COALESCE(s.erp_id, s.admission_no) AS erp_id,
           COALESCE(s.prn, s.enrollment_no, '-') AS prn,
           COALESCE(s.roll_no, '-') AS roll_no,
           COALESCE(sec.name, '-') AS section_name,
           COALESCE(p.code, d.code) AS program_code,
           COUNT(DISTINCT ep.id)::int AS exams_appeared,
           SUM(ea.total_marks)::numeric(10,2)::text AS obtained_marks,
           SUM(ep.max_marks)::numeric(10,2)::text AS max_marks,
           ROUND((SUM(ea.total_marks) / NULLIF(SUM(ep.max_marks), 0)) * 100, 2)::text AS percentage
         FROM exam_attempt ea
         JOIN exam_paper ep ON ep.id = ea.paper_id
         JOIN course_offering co ON co.id = ep.offering_id
         JOIN course c ON c.id = co.course_id
         JOIN department d ON d.id = c.department_id
         JOIN student s ON s.id = ea.student_id
         JOIN person sp ON sp.id = s.person_id
         LEFT JOIN section sec ON sec.id = co.section_id
         LEFT JOIN batch b ON b.id = sec.batch_id
         LEFT JOIN program p ON p.id = b.program_id
         WHERE ${rankWhere.join(' AND ')}
         GROUP BY s.id, sp.first_name, sp.last_name, s.erp_id, s.admission_no, s.prn, s.enrollment_no, s.roll_no, sec.name, p.code, d.code
         ORDER BY (SUM(ea.total_marks) / NULLIF(SUM(ep.max_marks), 0)) DESC, SUM(ea.total_marks) DESC, s.id ASC
         LIMIT 3`,
        rankParams
      );

      // Pass percentage KPI across graded attempts
      const passRes = await query(
        `SELECT
           COUNT(*)::int AS graded_attempts,
           COUNT(*) FILTER (WHERE ea.total_marks >= COALESCE(ep.pass_marks, ep.max_marks * 0.4))::int AS passed_attempts
         FROM exam_attempt ea
         JOIN exam_paper ep ON ep.id = ea.paper_id
         WHERE ea.status = 'graded' AND ea.total_marks IS NOT NULL`
      );
      const gradedCnt = passRes.rows[0]?.graded_attempts || 0;
      const passedCnt = passRes.rows[0]?.passed_attempts || 0;
      const overallPassPct = gradedCnt > 0 ? this.fromBasisPoints(Math.round((passedCnt * 10000) / gradedCnt)) : '0.00';

      // Master Lookups (sequential on transaction client)
      const depts = await query(`SELECT id::text, code, name FROM department ORDER BY code ASC`);
      const progs = await query(`SELECT id::text, department_id::text, code, name FROM program WHERE is_active = true ORDER BY code ASC`);
      const terms = await query(
        `SELECT t.id::text, t.name, t.seq, ay.label AS academic_year_label
         FROM term t JOIN academic_year ay ON ay.id = t.academic_year_id
         ORDER BY ay.id DESC, t.seq ASC`
      );
      const secs = await query(
        `SELECT sec.id::text, sec.name, t.name AS term_name, p.code AS program_code
         FROM section sec
         JOIN term t ON t.id = sec.term_id
         JOIN batch b ON b.id = sec.batch_id
         JOIN program p ON p.id = b.program_id
         ORDER BY sec.id ASC`
      );
      const courses = await query(`SELECT id::text, department_id::text, code, title, course_kind, credits::text FROM course ORDER BY code ASC`);
      const users = await query(
        `SELECT u.id::text, u.username, CONCAT(p.first_name, ' ', p.last_name) AS full_name, e.id::text AS employee_id
         FROM app_user u
         JOIN person p ON p.id = u.person_id
         LEFT JOIN employee e ON e.person_id = p.id
         WHERE u.status = 'active'
         ORDER BY p.first_name ASC, u.id ASC`
      );
      const templates = await query(`SELECT id::text, name, modules, is_active FROM exam_module_template ORDER BY id DESC`);
      const colTypes = await query(
        `SELECT id::text, code, label, sort_order, is_active, meta
         FROM lookup_value
         WHERE list_code = 'result_analysis_column_type'
         ORDER BY sort_order ASC, id ASC`
      );
      const rules = await query(
        `SELECT id::text, module_code, offering_id::text, levels, remedial_assignment
         FROM learner_level_rule
         WHERE module_code = 'result_analysis'
         ORDER BY id DESC`
      );
      const cos = await query(`SELECT id::text, course_id::text, code, statement, bloom_level, target_pct::text FROM course_outcome ORDER BY course_id ASC, code ASC`);
      const pos = await query(`SELECT id::text, program_id::text, code, kind, statement FROM program_outcome WHERE is_active = true ORDER BY program_id ASC, code ASC`);
      const units = await query(`SELECT id::text, course_id::text, seq, title FROM syllabus_unit ORDER BY course_id ASC, seq ASC`);
      const emps = await query(
        `SELECT e.id::text, e.employee_code, CONCAT(p.first_name, ' ', p.last_name) AS full_name, e.department_id::text
         FROM employee e JOIN person p ON p.id = e.person_id
         ORDER BY p.first_name ASC`
      );

      return {
        kpis: {
          ...kpiRes.rows[0],
          overall_pass_percentage: overallPassPct,
        },
        top_rank_holders: rankRes.rows.map((r: any, idx: number) => ({
          rank: idx + 1,
          ...r,
        })),
        group_list: groupListRes.rows,
        course_list: courseListRes.rows.map((r: any) => ({
          ...r,
          last_marks_update_at_ist: this.formatIstDateTime(r.last_marks_update_at),
        })),
        lookups: {
          departments: depts.rows,
          programs: progs.rows,
          terms: terms.rows,
          sections: secs.rows,
          courses: courses.rows,
          offerings: courseListRes.rows.map((r: any) => ({
            id: r.offering_id,
            course_id: r.course_id,
            course_code: r.course_code,
            course_title: r.course_title,
            course_kind: r.course_kind,
            term_id: r.term_id,
            term_name: r.term_name,
            section_id: r.section_id,
            section_name: r.section_name,
          })),
          users: users.rows,
          employees: emps.rows,
          templates: templates.rows,
          column_types: colTypes.rows,
          learner_level_rules: rules.rows,
          course_outcomes: cos.rows,
          program_outcomes: pos.rows,
          syllabus_units: units.rows,
        },
      };
    });
  }

  // =========================================================================
  // 2. INTERNAL EXAM MODULES (exam + exam_paper + paper_set)
  // =========================================================================

  private buildExamFilterWhere(q: Record<string, any>) {
    const params: any[] = [];
    const where: string[] = ['1=1'];

    if (q.offering_id) {
      params.push(Number(q.offering_id));
      where.push(`COALESCE(e.offering_id, ep.offering_id) = $${params.length}`);
    }
    if (q.term_id) {
      params.push(Number(q.term_id));
      where.push(`e.term_id = $${params.length}`);
    }
    if (q.course_id) {
      params.push(Number(q.course_id));
      where.push(`co.course_id = $${params.length}`);
    }
    if (q.department_id) {
      params.push(Number(q.department_id));
      where.push(`c.department_id = $${params.length}`);
    }
    if (q.category) {
      params.push(String(q.category));
      where.push(`e.category = $${params.length}`);
    }
    if (q.status) {
      params.push(String(q.status));
      where.push(`e.status = $${params.length}`);
    }
    if (q.mode) {
      params.push(String(q.mode));
      where.push(`e.mode = $${params.length}`);
    }
    if (q.subject_kind) {
      params.push(String(q.subject_kind));
      where.push(`COALESCE(ep.settings->>'subject_kind', c.course_kind, 'theory') = $${params.length}`);
    }
    if (q.is_active !== undefined && q.is_active !== '' && q.is_active !== 'all') {
      const wantActive = String(q.is_active) === 'true';
      params.push(wantActive);
      where.push(`COALESCE((ep.settings->>'is_active')::boolean, true) = $${params.length}`);
    }
    if (q.search) {
      params.push(`%${String(q.search).trim()}%`);
      where.push(
        `(e.name ILIKE $${params.length} OR c.code ILIKE $${params.length} OR c.title ILIKE $${params.length})`
      );
    }
    return { params, where };
  }

  async listExams(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { params, where } = this.buildExamFilterWhere(q);
      const page = Math.max(1, Number(q.page) || 1);
      const limit = Math.min(200, Math.max(1, Number(q.limit) || 25));
      const offset = (page - 1) * limit;

      const sortMap: Record<string, string> = {
        id: 'e.id',
        name: 'e.name',
        status: 'e.status',
        category: 'e.category',
        course_code: 'c.code',
        max_marks: 'ep.max_marks',
      };
      const sortCol = sortMap[String(q.sort_by)] || 'e.id';
      const sortDir = String(q.sort_dir).toLowerCase() === 'asc' ? 'ASC' : 'DESC';

      const countRes = await query(
        `SELECT COUNT(*)::int AS cnt
         FROM exam e
         LEFT JOIN LATERAL (
           SELECT * FROM exam_paper p WHERE p.exam_id = e.id ORDER BY p.id ASC LIMIT 1
         ) ep ON true
         LEFT JOIN course_offering co ON co.id = COALESCE(e.offering_id, ep.offering_id)
         LEFT JOIN course c ON c.id = co.course_id
         WHERE ${where.join(' AND ')}`,
        params
      );
      const total = countRes.rows[0]?.cnt || 0;

      const dataParams = [...params, limit, offset];
      const rowsRes = await query(
        `SELECT
           e.id::text,
           e.term_id::text,
           t.name AS term_name,
           e.name,
           e.category,
           e.scheme,
           e.mode,
           e.status,
           COALESCE(e.offering_id, ep.offering_id)::text AS offering_id,
           e.show_result_to_students,
           e.proctoring,
           e.requires_model_answer,
           e.created_by::text,
           e.question_paper_pattern_id::text,
           ep.id::text AS paper_id,
           ep.starts_at,
           ep.duration_min,
           COALESCE(ep.max_marks, 20)::text AS max_marks,
           ep.pass_marks::text,
           COALESCE(ep.settings, '{}'::jsonb) AS settings,
           COALESCE(ep.settings->>'subject_kind', c.course_kind, 'theory') AS subject_kind,
           COALESCE((ep.settings->>'is_active')::boolean, true) AS is_active,
           c.id::text AS course_id,
           c.code AS course_code,
           c.title AS course_title,
           d.id::text AS department_id,
           d.code AS department_code,
           sec.id::text AS section_id,
           sec.name AS section_name,
           (
             SELECT ps.id::text
             FROM paper_set ps
             WHERE ps.paper_id = ep.id
             ORDER BY ps.id ASC
             LIMIT 1
           ) AS primary_set_id,
           (
             SELECT COUNT(*)::int
             FROM paper_question pq
             JOIN paper_set ps ON ps.id = pq.set_id
             WHERE ps.paper_id = ep.id
           ) AS question_count,
           (
             SELECT COUNT(*)::int
             FROM exam_attempt ea
             WHERE ea.paper_id = ep.id AND ea.status = 'graded'
           ) AS graded_count,
           (
             SELECT COUNT(*)::int
             FROM exam_attempt ea
             WHERE ea.paper_id = ep.id AND ea.status = 'absent'
           ) AS absent_count
         FROM exam e
         JOIN term t ON t.id = e.term_id
         LEFT JOIN LATERAL (
           SELECT * FROM exam_paper p WHERE p.exam_id = e.id ORDER BY p.id ASC LIMIT 1
         ) ep ON true
         LEFT JOIN course_offering co ON co.id = COALESCE(e.offering_id, ep.offering_id)
         LEFT JOIN course c ON c.id = co.course_id
         LEFT JOIN department d ON d.id = c.department_id
         LEFT JOIN section sec ON sec.id = co.section_id
         WHERE ${where.join(' AND ')}
         ORDER BY ${sortCol} ${sortDir}, e.id DESC
         LIMIT $${dataParams.length - 1} OFFSET $${dataParams.length}`,
        dataParams
      );

      return {
        data: rowsRes.rows.map((r: any) => ({
          ...r,
          starts_at_ist: this.formatIstDateTime(r.starts_at),
          attachments: Array.isArray(r.settings?.attachments) ? r.settings.attachments : [],
        })),
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      };
    });
  }

  async getExamInTx(query: any, id: string) {
    const res = await query(
      `SELECT
         e.id::text,
         e.term_id::text,
         t.name AS term_name,
         e.name,
         e.category,
         e.scheme,
         e.mode,
         e.status,
         COALESCE(e.offering_id, ep.offering_id)::text AS offering_id,
         e.show_result_to_students,
         e.proctoring,
         e.requires_model_answer,
         e.created_by::text,
         e.assessment_id::text,
         e.paper_setter_id::text,
         e.question_paper_pattern_id::text,
         ep.id::text AS paper_id,
         ep.starts_at,
         ep.duration_min,
         COALESCE(ep.max_marks, 20)::text AS max_marks,
         ep.pass_marks::text,
         COALESCE(ep.settings, '{}'::jsonb) AS settings,
         COALESCE(ep.settings->>'subject_kind', c.course_kind, 'theory') AS subject_kind,
         COALESCE((ep.settings->>'is_active')::boolean, true) AS is_active,
         c.id::text AS course_id,
         c.code AS course_code,
         c.title AS course_title,
         c.credits::text,
         d.id::text AS department_id,
         d.code AS department_code,
         d.name AS department_name,
         sec.id::text AS section_id,
         sec.name AS section_name
       FROM exam e
       JOIN term t ON t.id = e.term_id
       LEFT JOIN LATERAL (
         SELECT * FROM exam_paper p WHERE p.exam_id = e.id ORDER BY p.id ASC LIMIT 1
       ) ep ON true
       LEFT JOIN course_offering co ON co.id = COALESCE(e.offering_id, ep.offering_id)
       LEFT JOIN course c ON c.id = co.course_id
       LEFT JOIN department d ON d.id = c.department_id
       LEFT JOIN section sec ON sec.id = co.section_id
       WHERE e.id = $1`,
      [Number(id)]
    );
    if (res.rows.length === 0) {
      throw new HttpException(
        { title: 'Exam Not Found', code: 'EXAM_NOT_FOUND', message: `Exam '${id}' not found.` },
        HttpStatus.NOT_FOUND
      );
    }
    const row = res.rows[0];

    let sets: any[] = [];
    let questions: any[] = [];
    if (row.paper_id) {
      const setsRes = await query(
        `SELECT id::text, paper_id::text, label
         FROM paper_set
         WHERE paper_id = $1
         ORDER BY id ASC`,
        [Number(row.paper_id)]
      );
      sets = setsRes.rows;

      const qRes = await query(
        `SELECT
           pq.set_id::text,
           ps.label AS set_label,
           pq.question_id::text,
           pq.seq,
           pq.marks::text,
           q.course_id::text,
           q.unit_id::text,
           su.title AS unit_title,
           q.co_id::text,
           co.code AS co_code,
           co.statement AS co_statement,
           q.pi_id::text,
           pi.code AS pi_code,
           q.bloom_level,
           q.qtype,
           q.body,
           q.options,
           q.answer_key,
           q.default_marks::text,
           q.difficulty,
           q.explanation,
           q.image_file_id::text,
           sf.file_name AS image_file_name,
           q.image_px,
           q.is_active
         FROM paper_question pq
         JOIN paper_set ps ON ps.id = pq.set_id
         JOIN question q ON q.id = pq.question_id
         LEFT JOIN syllabus_unit su ON su.id = q.unit_id
         LEFT JOIN course_outcome co ON co.id = q.co_id
         LEFT JOIN performance_indicator pi ON pi.id = q.pi_id
         LEFT JOIN stored_file sf ON sf.id = q.image_file_id
         WHERE ps.paper_id = $1
         ORDER BY ps.id ASC, pq.seq ASC, pq.question_id ASC`,
        [Number(row.paper_id)]
      );
      const qMeta = row.settings?.question_meta || {};
      questions = qRes.rows.map((qr: any) => ({
        ...qr,
        section_id: qMeta[qr.question_id]?.section_id || null,
        marks_without_decimal: this.formatMarksDisplay(qr.marks, true),
      }));
    }

    const attCounts = row.paper_id
      ? await query(
          `SELECT
             COUNT(*)::int AS total_attempts,
             COUNT(*) FILTER (WHERE status = 'graded')::int AS graded_count,
             COUNT(*) FILTER (WHERE status = 'absent')::int AS absent_count
           FROM exam_attempt
           WHERE paper_id = $1`,
          [Number(row.paper_id)]
        )
      : { rows: [{ total_attempts: 0, graded_count: 0, absent_count: 0 }] };

    const activities = [
      { step: 'Exam Module Created', completed: true },
      { step: 'Question Paper Configured', completed: questions.length > 0 },
      { step: 'Marks Entered', completed: (attCounts.rows[0]?.graded_count || 0) > 0 },
      { step: 'Result Published to Students', completed: row.status === 'published' && row.show_result_to_students },
    ];

    return {
      ...row,
      starts_at_ist: this.formatIstDateTime(row.starts_at),
      instructions: row.settings?.instructions || '',
      sections: Array.isArray(row.settings?.sections) ? row.settings.sections : [],
      header_config: row.settings?.header_config || {},
      attachments: Array.isArray(row.settings?.attachments) ? row.settings.attachments : [],
      show_marks_without_decimal: Boolean(row.settings?.show_marks_without_decimal),
      score_out_of: row.settings?.score_out_of ?? row.max_marks,
      paper_sets: sets,
      questions,
      attempt_summary: attCounts.rows[0],
      activities,
    };
  }

  async getExam(id: string) {
    return this.tenantDb.execute(async ({ query }) => this.getExamInTx(query, id));
  }

  async upsertExam(dto: RaUpsertExamModuleDto, user?: any, id?: string) {
    const savedId = await this.tenantDb.execute(async ({ query }) => {
      const offeringId = Number(dto.offering_id);
      const offRes = await query(
        `SELECT co.id, co.term_id, c.course_kind
         FROM course_offering co
         JOIN course c ON c.id = co.course_id
         WHERE co.id = $1`,
        [offeringId]
      );
      if (offRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Course Offering Not Found', code: 'OFFERING_NOT_FOUND', message: `Offering '${dto.offering_id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const termId = dto.term_id ? Number(dto.term_id) : Number(offRes.rows[0].term_id);
      const subjectKind =
        dto.subject_kind || (dto.category === 'practical' ? 'practical' : offRes.rows[0].course_kind === 'practical' ? 'practical' : 'theory');
      const category = dto.category || (subjectKind === 'practical' ? 'practical' : 'internal');
      const maxMarks = this.formatDecimal2(dto.max_marks ?? '20.00', '20.00');
      const passMarks =
        dto.pass_marks !== undefined && dto.pass_marks !== null && String(dto.pass_marks) !== ''
          ? this.formatDecimal2(dto.pass_marks, '8.00')
          : null;
      const uid = user?.userId ? Number(user.userId) : null;
      const qppId = dto.question_paper_pattern_id ? Number(dto.question_paper_pattern_id) : null;

      if (id) {
        const cur = await query(`SELECT id FROM exam WHERE id = $1`, [Number(id)]);
        if (cur.rows.length === 0) {
          throw new HttpException(
            { title: 'Exam Not Found', code: 'EXAM_NOT_FOUND', message: `Exam '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        await query(
          `UPDATE exam
           SET term_id = $1,
               offering_id = $2,
               name = $3,
               category = $4,
               scheme = COALESCE($5, scheme),
               mode = COALESCE($6, mode),
               status = COALESCE($7, status),
               show_result_to_students = COALESCE($8, show_result_to_students),
               question_paper_pattern_id = COALESCE($9, question_paper_pattern_id)
           WHERE id = $10`,
          [
            termId,
            offeringId,
            dto.name.trim(),
            category,
            dto.scheme || null,
            dto.mode || null,
            dto.status || null,
            dto.show_result_to_students ?? null,
            qppId,
            Number(id),
          ]
        );

        const pRes = await query(`SELECT id, settings FROM exam_paper WHERE exam_id = $1 ORDER BY id ASC LIMIT 1`, [
          Number(id),
        ]);
        if (pRes.rows[0]) {
          const prevSettings = pRes.rows[0].settings || {};
          const nextSettings = {
            ...prevSettings,
            subject_kind: dto.subject_kind ?? prevSettings.subject_kind ?? subjectKind,
            is_active: dto.is_active ?? prevSettings.is_active ?? true,
            ...(dto.score_out_of !== undefined ? { score_out_of: dto.score_out_of } : {}),
            ...(dto.show_marks_without_decimal !== undefined
              ? { show_marks_without_decimal: dto.show_marks_without_decimal }
              : {}),
            ...(dto.instructions !== undefined ? { instructions: dto.instructions } : {}),
            ...(dto.header_config !== undefined ? { header_config: dto.header_config } : {}),
            ...(dto.sections !== undefined ? { sections: dto.sections } : {}),
          };
          await query(
            `UPDATE exam_paper
             SET offering_id = $1,
                 starts_at = COALESCE($2::timestamptz, starts_at),
                 duration_min = COALESCE($3, duration_min),
                 max_marks = $4::numeric,
                 pass_marks = COALESCE($5::numeric, pass_marks),
                 settings = $6::jsonb
             WHERE id = $7`,
            [
              offeringId,
              dto.starts_at || null,
              dto.duration_min ?? null,
              maxMarks,
              passMarks,
              JSON.stringify(nextSettings),
              pRes.rows[0].id,
            ]
          );
        }
        return id;
      }

      const insExam = await query(
        `INSERT INTO exam (
           term_id, offering_id, name, category, scheme, mode, status,
           show_result_to_students, proctoring, requires_model_answer, created_by, question_paper_pattern_id
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, false, false, $9, $10)
         RETURNING id::text`,
        [
          termId,
          offeringId,
          dto.name.trim(),
          category,
          dto.scheme || 'regular',
          dto.mode || 'offline',
          dto.status || 'draft',
          dto.show_result_to_students ?? false,
          uid,
          qppId,
        ]
      );
      const examId = insExam.rows[0].id as string;

      const paperSettings = {
        subject_kind: subjectKind,
        is_active: dto.is_active ?? true,
        score_out_of: dto.score_out_of ?? Number(maxMarks),
        show_marks_without_decimal: dto.show_marks_without_decimal ?? true,
        instructions: dto.instructions || '',
        header_config: dto.header_config || {},
        sections: dto.sections || [],
        question_meta: {},
        attachments: [],
      };

      const insPaper = await query(
        `INSERT INTO exam_paper (exam_id, offering_id, starts_at, duration_min, max_marks, pass_marks, settings)
         VALUES ($1, $2, $3::timestamptz, $4, $5::numeric, $6::numeric, $7::jsonb)
         RETURNING id`,
        [
          Number(examId),
          offeringId,
          dto.starts_at || null,
          dto.duration_min ?? 60,
          maxMarks,
          passMarks,
          JSON.stringify(paperSettings),
        ]
      );

      await query(`INSERT INTO paper_set (paper_id, label) VALUES ($1, 'A')`, [insPaper.rows[0].id]);
      return examId;
    });
    return this.getExam(savedId);
  }

  async toggleExamActive(id: string, isActive?: boolean) {
    await this.tenantDb.execute(async ({ query }) => {
      const pRes = await query(`SELECT ep.id, ep.settings FROM exam e LEFT JOIN exam_paper ep ON ep.exam_id = e.id WHERE e.id = $1 LIMIT 1`, [
        Number(id),
      ]);
      if (pRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Exam Not Found', code: 'EXAM_NOT_FOUND', message: `Exam '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      if (pRes.rows[0].id) {
        const curSettings = pRes.rows[0].settings || {};
        const curActive = curSettings.is_active !== false;
        const nextActive = isActive !== undefined ? isActive : !curActive;
        const nextSettings = { ...curSettings, is_active: nextActive };
        await query(`UPDATE exam_paper SET settings = $1::jsonb WHERE id = $2`, [
          JSON.stringify(nextSettings),
          pRes.rows[0].id,
        ]);
      }
    });
    return this.getExam(id);
  }

  async deleteExam(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const cur = await query(`SELECT id FROM exam WHERE id = $1`, [Number(id)]);
      if (cur.rows.length === 0) {
        throw new HttpException(
          { title: 'Exam Not Found', code: 'EXAM_NOT_FOUND', message: `Exam '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      await query(`DELETE FROM question_score WHERE attempt_id IN (SELECT ea.id FROM exam_attempt ea JOIN exam_paper ep ON ep.id = ea.paper_id WHERE ep.exam_id = $1)`, [
        Number(id),
      ]);
      await query(`DELETE FROM exam_attempt WHERE paper_id IN (SELECT id FROM exam_paper WHERE exam_id = $1)`, [
        Number(id),
      ]);
      await query(`DELETE FROM exam WHERE id = $1`, [Number(id)]);
      return { deleted: true, id: String(id) };
    });
  }

  async copyExam(id: string, dto: RaCopyExamDto, user?: any) {
    const newId = await this.tenantDb.execute(async ({ query }) => {
      const src = await this.getExamInTx(query, id);
      const targetOfferingId = dto.target_offering_id ? Number(dto.target_offering_id) : Number(src.offering_id);
      const offRes = await query(`SELECT id, term_id FROM course_offering WHERE id = $1`, [targetOfferingId]);
      if (offRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Course Offering Not Found', code: 'OFFERING_NOT_FOUND', message: `Offering '${targetOfferingId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const uid = user?.userId ? Number(user.userId) : null;
      const newName = dto.name?.trim() || `${src.name} (Copy)`;

      const insExam = await query(
        `INSERT INTO exam (
           term_id, offering_id, name, category, scheme, mode, status,
           show_result_to_students, proctoring, requires_model_answer, created_by
         )
         VALUES ($1, $2, $3, $4, $5, $6, 'draft', false, $7, $8, $9)
         RETURNING id::text`,
        [
          offRes.rows[0].term_id,
          targetOfferingId,
          newName,
          src.category,
          src.scheme,
          src.mode,
          src.proctoring,
          src.requires_model_answer,
          uid,
        ]
      );
      const copiedExamId = insExam.rows[0].id as string;

      const insPaper = await query(
        `INSERT INTO exam_paper (exam_id, offering_id, duration_min, max_marks, pass_marks, settings)
         VALUES ($1, $2, $3, $4::numeric, $5::numeric, $6::jsonb)
         RETURNING id`,
        [
          Number(copiedExamId),
          targetOfferingId,
          src.duration_min,
          src.max_marks,
          src.pass_marks,
          JSON.stringify(src.settings || {}),
        ]
      );

      for (const ps of src.paper_sets.length > 0 ? src.paper_sets : [{ id: null, label: 'A' }]) {
        const newSet = await query(`INSERT INTO paper_set (paper_id, label) VALUES ($1, $2) RETURNING id`, [
          insPaper.rows[0].id,
          ps.label,
        ]);
        if (ps.id) {
          const setQs = src.questions.filter((q: any) => String(q.set_id) === String(ps.id));
          for (const qItem of setQs) {
            await query(
              `INSERT INTO paper_question (set_id, question_id, seq, marks)
               VALUES ($1, $2, $3, $4::numeric)
               ON CONFLICT (set_id, question_id) DO NOTHING`,
              [newSet.rows[0].id, Number(qItem.question_id), qItem.seq, qItem.marks]
            );
          }
        }
      }

      return copiedExamId;
    });
    return this.getExam(newId);
  }

  async copyExamQuestions(targetExamId: string, dto: RaCopyExamQuestionsDto) {
    await this.tenantDb.execute(async ({ query }) => {
      const target = await this.getExamInTx(query, targetExamId);
      const targetSetId = dto.target_set_id
        ? Number(dto.target_set_id)
        : target.paper_sets[0]?.id
        ? Number(target.paper_sets[0].id)
        : null;
      if (!targetSetId) {
        throw new HttpException(
          { title: 'Target Paper Set Missing', code: 'PAPER_SET_NOT_FOUND', message: 'Target exam has no paper set.' },
          HttpStatus.BAD_REQUEST
        );
      }

      let sourceSetId = dto.source_set_id ? Number(dto.source_set_id) : null;
      if (!sourceSetId && dto.source_exam_id) {
        const srcExam = await this.getExamInTx(query, String(dto.source_exam_id));
        sourceSetId = srcExam.paper_sets[0]?.id ? Number(srcExam.paper_sets[0].id) : null;
      }
      if (!sourceSetId) {
        throw new HttpException(
          { title: 'Source Exam or Paper Set Required', code: 'SOURCE_SET_REQUIRED', message: 'Provide source_exam_id or source_set_id.' },
          HttpStatus.BAD_REQUEST
        );
      }

      const srcQs = await query(
        `SELECT question_id, seq, marks FROM paper_question WHERE set_id = $1 ORDER BY seq ASC`,
        [sourceSetId]
      );
      const maxSeqRes = await query(`SELECT COALESCE(MAX(seq), 0)::int AS max_seq FROM paper_question WHERE set_id = $1`, [
        targetSetId,
      ]);
      let nextSeq = (maxSeqRes.rows[0]?.max_seq || 0) + 1;

      for (const sq of srcQs.rows) {
        await query(
          `INSERT INTO paper_question (set_id, question_id, seq, marks)
           VALUES ($1, $2, $3, $4::numeric)
           ON CONFLICT (set_id, question_id) DO UPDATE SET marks = EXCLUDED.marks`,
          [targetSetId, sq.question_id, nextSeq++, sq.marks]
        );
      }
    });
    return this.getExam(targetExamId);
  }

  async addAttachment(examId: string, dto: RaAddAttachmentDto, user?: any) {
    await this.tenantDb.execute(async ({ query }) => {
      const ex = await this.getExamInTx(query, examId);
      if (!ex.paper_id) {
        throw new HttpException(
          { title: 'Exam Paper Not Found', code: 'EXAM_PAPER_NOT_FOUND', message: 'Exam paper missing.' },
          HttpStatus.NOT_FOUND
        );
      }
      const uid = user?.userId ? Number(user.userId) : null;
      const sf = await query(
        `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
         VALUES ($1, $2, $3, $4, $5) RETURNING id::text`,
        [
          `result_analysis/attachments/${Date.now()}_${dto.file_name.trim()}`,
          dto.file_name.trim(),
          dto.mime_type || 'application/pdf',
          dto.size_bytes ?? 48200,
          uid,
        ]
      );
      const prevSettings = ex.settings || {};
      const prevAtt = Array.isArray(prevSettings.attachments) ? prevSettings.attachments : [];
      const nextSettings = {
        ...prevSettings,
        attachments: [
          ...prevAtt,
          {
            file_id: sf.rows[0].id,
            file_name: dto.file_name.trim(),
            uploaded_at_ist: this.formatIstDateTime(new Date()),
          },
        ],
      };
      await query(`UPDATE exam_paper SET settings = $1::jsonb WHERE id = $2`, [
        JSON.stringify(nextSettings),
        Number(ex.paper_id),
      ]);
    });
    return this.getExam(examId);
  }

  async exportExamsCsv(q: Record<string, any>, user?: any) {
    const listed = await this.listExams({ ...q, page: 1, limit: 200 });
    const header = 'exam_id,course_code,course_title,term_name,name,category,subject_kind,max_marks,pass_marks,question_count,graded_count,status,is_active';
    const lines = listed.data.map((r: any) =>
      [
        r.id,
        this.csvEscape(r.course_code),
        this.csvEscape(r.course_title),
        this.csvEscape(r.term_name),
        this.csvEscape(r.name),
        r.category,
        r.subject_kind,
        r.max_marks,
        r.pass_marks ?? '',
        r.question_count,
        r.graded_count,
        r.status,
        r.is_active,
      ].join(',')
    );
    const csv = [header, ...lines].join('\n');
    await this.tenantDb.execute(async ({ query }) => {
      await this.recordExportJobInTx(query, 'result_analysis_exams', 'csv', q, csv, user?.userId);
    });
    return csv;
  }

  // =========================================================================
  // 3. QUESTION PAPER BUILDER, QUESTION BANK, IMAGE PX & QUALITY REPORT
  // =========================================================================

  async listPaperSets(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const params: any[] = [];
      const where: string[] = ['1=1'];
      if (q.paper_id) {
        params.push(Number(q.paper_id));
        where.push(`ps.paper_id = $${params.length}`);
      }
      if (q.exam_id) {
        params.push(Number(q.exam_id));
        where.push(`ep.exam_id = $${params.length}`);
      }
      const res = await query(
        `SELECT ps.id::text, ps.paper_id::text, ps.label, ep.exam_id::text, e.name AS exam_name,
                (SELECT COUNT(*)::int FROM paper_question pq WHERE pq.set_id = ps.id) AS question_count,
                (SELECT COALESCE(SUM(pq.marks), 0)::text FROM paper_question pq WHERE pq.set_id = ps.id) AS total_marks
         FROM paper_set ps
         JOIN exam_paper ep ON ep.id = ps.paper_id
         JOIN exam e ON e.id = ep.exam_id
         WHERE ${where.join(' AND ')}
         ORDER BY ps.id ASC`,
        params
      );
      return { data: res.rows, total: res.rows.length };
    });
  }

  async upsertPaperSet(dto: RaUpsertPaperSetDto, id?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      if (id) {
        const upd = await query(
          `UPDATE paper_set SET label = $1 WHERE id = $2 RETURNING id::text, paper_id::text, label`,
          [dto.label.trim(), Number(id)]
        );
        if (upd.rows.length === 0) {
          throw new HttpException(
            { title: 'Paper Set Not Found', code: 'PAPER_SET_NOT_FOUND', message: `Paper set '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        return upd.rows[0];
      }
      const ins = await query(
        `INSERT INTO paper_set (paper_id, label) VALUES ($1, $2) RETURNING id::text, paper_id::text, label`,
        [Number(dto.paper_id), dto.label.trim()]
      );
      return ins.rows[0];
    });
  }

  async deletePaperSet(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(`DELETE FROM paper_set WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Paper Set Not Found', code: 'PAPER_SET_NOT_FOUND', message: `Paper set '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: String(id) };
    });
  }

  async savePaperConfig(examId: string, dto: RaSavePaperConfigDto) {
    await this.tenantDb.execute(async ({ query }) => {
      const ex = await this.getExamInTx(query, examId);
      if (!ex.paper_id) {
        throw new HttpException(
          { title: 'Exam Paper Not Found', code: 'EXAM_PAPER_NOT_FOUND', message: 'Exam paper missing.' },
          HttpStatus.NOT_FOUND
        );
      }
      const prev = ex.settings || {};
      const next = {
        ...prev,
        ...(dto.instructions !== undefined ? { instructions: dto.instructions } : {}),
        ...(dto.sections !== undefined
          ? {
              sections: dto.sections.map((s, idx) => ({
                id: s.id || `sec_${idx + 1}`,
                seq: s.seq ?? idx + 1,
                title: s.title,
                instructions: s.instructions || '',
              })),
            }
          : {}),
        ...(dto.header_config !== undefined ? { header_config: { ...(prev.header_config || {}), ...dto.header_config } } : {}),
        ...(dto.show_marks_without_decimal !== undefined
          ? { show_marks_without_decimal: dto.show_marks_without_decimal }
          : {}),
        ...(dto.score_out_of !== undefined ? { score_out_of: dto.score_out_of } : {}),
      };
      await query(`UPDATE exam_paper SET settings = $1::jsonb WHERE id = $2`, [
        JSON.stringify(next),
        Number(ex.paper_id),
      ]);
    });
    return this.getExam(examId);
  }

  async listQuestions(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const params: any[] = [];
      const where: string[] = ['1=1'];
      if (q.course_id) {
        params.push(Number(q.course_id));
        where.push(`qu.course_id = $${params.length}`);
      }
      if (q.co_id) {
        params.push(Number(q.co_id));
        where.push(`qu.co_id = $${params.length}`);
      }
      if (q.qtype) {
        params.push(String(q.qtype));
        where.push(`qu.qtype = $${params.length}`);
      }
      if (q.bloom_level) {
        params.push(Number(q.bloom_level));
        where.push(`qu.bloom_level = $${params.length}`);
      }
      if (q.is_active !== undefined && q.is_active !== '' && q.is_active !== 'all') {
        params.push(String(q.is_active) === 'true');
        where.push(`qu.is_active = $${params.length}`);
      }
      if (q.search) {
        params.push(`%${String(q.search).trim()}%`);
        where.push(`qu.body ILIKE $${params.length}`);
      }

      const page = Math.max(1, Number(q.page) || 1);
      const limit = Math.min(200, Math.max(1, Number(q.limit) || 50));
      const offset = (page - 1) * limit;

      const countRes = await query(`SELECT COUNT(*)::int AS cnt FROM question qu WHERE ${where.join(' AND ')}`, params);
      const total = countRes.rows[0]?.cnt || 0;

      const dataParams = [...params, limit, offset];
      const rows = await query(
        `SELECT
           qu.id::text,
           qu.course_id::text,
           c.code AS course_code,
           qu.unit_id::text,
           su.title AS unit_title,
           qu.co_id::text,
           co.code AS co_code,
           qu.pi_id::text,
           pi.code AS pi_code,
           qu.bloom_level,
           qu.qtype,
           qu.body,
           qu.options,
           qu.answer_key,
           qu.default_marks::text,
           qu.difficulty,
           qu.explanation,
           qu.image_file_id::text,
           sf.file_name AS image_file_name,
           qu.image_px,
           qu.is_active
         FROM question qu
         JOIN course c ON c.id = qu.course_id
         LEFT JOIN syllabus_unit su ON su.id = qu.unit_id
         LEFT JOIN course_outcome co ON co.id = qu.co_id
         LEFT JOIN performance_indicator pi ON pi.id = qu.pi_id
         LEFT JOIN stored_file sf ON sf.id = qu.image_file_id
         WHERE ${where.join(' AND ')}
         ORDER BY qu.id DESC
         LIMIT $${dataParams.length - 1} OFFSET $${dataParams.length}`,
        dataParams
      );

      return {
        data: rows.rows,
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      };
    });
  }

  async upsertQuestion(dto: RaUpsertQuestionDto, user?: any, id?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      const empId = await this.resolveEmployeeForUserInTx(query, user);

      let imgFileId = dto.image_file_id ? Number(dto.image_file_id) : null;
      if (!imgFileId && dto.image_file_name) {
        const sf = await query(
          `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
           VALUES ($1, $2, 'image/png', 42000, $3) RETURNING id`,
          [`result_analysis/question_images/${Date.now()}_${dto.image_file_name.trim()}`, dto.image_file_name.trim(), uid]
        );
        imgFileId = Number(sf.rows[0].id);
      }

      const defaultMarks = this.formatDecimal2(dto.default_marks ?? dto.marks ?? '2.00', '2.00');
      const imagePxJson = dto.image_px ? JSON.stringify(dto.image_px) : null;

      let questionId: string;
      if (id) {
        const upd = await query(
          `UPDATE question
           SET course_id = $1,
               unit_id = $2,
               co_id = $3,
               pi_id = $4,
               bloom_level = $5,
               qtype = $6,
               body = $7,
               options = $8::jsonb,
               answer_key = $9::jsonb,
               default_marks = $10::numeric,
               difficulty = $11,
               explanation = $12,
               image_file_id = COALESCE($13, image_file_id),
               image_px = COALESCE($14::jsonb, image_px),
               is_active = COALESCE($15, is_active)
           WHERE id = $16
           RETURNING id::text`,
          [
            Number(dto.course_id),
            dto.unit_id ? Number(dto.unit_id) : null,
            dto.co_id ? Number(dto.co_id) : null,
            dto.pi_id ? Number(dto.pi_id) : null,
            dto.bloom_level ?? null,
            dto.qtype,
            dto.body.trim(),
            dto.options !== undefined ? JSON.stringify(dto.options) : null,
            dto.answer_key !== undefined ? JSON.stringify(dto.answer_key) : null,
            defaultMarks,
            dto.difficulty ?? null,
            dto.explanation ?? null,
            imgFileId,
            imagePxJson,
            dto.is_active ?? null,
            Number(id),
          ]
        );
        if (upd.rows.length === 0) {
          throw new HttpException(
            { title: 'Question Not Found', code: 'QUESTION_NOT_FOUND', message: `Question '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        questionId = upd.rows[0].id;
      } else {
        const ins = await query(
          `INSERT INTO question (
             course_id, unit_id, co_id, pi_id, bloom_level, qtype, body, options, answer_key,
             default_marks, difficulty, created_by, explanation, image_file_id, image_px, is_active
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10::numeric, $11, $12, $13, $14, $15::jsonb, $16)
           RETURNING id::text`,
          [
            Number(dto.course_id),
            dto.unit_id ? Number(dto.unit_id) : null,
            dto.co_id ? Number(dto.co_id) : null,
            dto.pi_id ? Number(dto.pi_id) : null,
            dto.bloom_level ?? 2,
            dto.qtype,
            dto.body.trim(),
            dto.options !== undefined ? JSON.stringify(dto.options) : null,
            dto.answer_key !== undefined ? JSON.stringify(dto.answer_key) : null,
            defaultMarks,
            dto.difficulty ?? 2,
            empId,
            dto.explanation ?? null,
            imgFileId,
            imagePxJson,
            dto.is_active ?? true,
          ]
        );
        questionId = ins.rows[0].id;
      }

      if (dto.set_id) {
        const setId = Number(dto.set_id);
        let seq = dto.seq;
        if (!seq) {
          const seqRes = await query(`SELECT COALESCE(MAX(seq), 0)::int + 1 AS next_seq FROM paper_question WHERE set_id = $1`, [
            setId,
          ]);
          seq = seqRes.rows[0]?.next_seq || 1;
        }
        const marks = this.formatDecimal2(dto.marks ?? defaultMarks, defaultMarks);
        await query(
          `INSERT INTO paper_question (set_id, question_id, seq, marks)
           VALUES ($1, $2, $3, $4::numeric)
           ON CONFLICT (set_id, question_id) DO UPDATE SET seq = EXCLUDED.seq, marks = EXCLUDED.marks`,
          [setId, Number(questionId), seq, marks]
        );

        if (dto.section_id) {
          const epRes = await query(
            `SELECT ep.id, ep.settings FROM paper_set ps JOIN exam_paper ep ON ep.id = ps.paper_id WHERE ps.id = $1`,
            [setId]
          );
          if (epRes.rows[0]) {
            const st = epRes.rows[0].settings || {};
            const qm = { ...(st.question_meta || {}), [questionId]: { ...(st.question_meta?.[questionId] || {}), section_id: dto.section_id } };
            await query(`UPDATE exam_paper SET settings = $1::jsonb WHERE id = $2`, [
              JSON.stringify({ ...st, question_meta: qm }),
              epRes.rows[0].id,
            ]);
          }
        }
      }

      const fetched = await query(
        `SELECT qu.id::text, qu.course_id::text, qu.co_id::text, qu.bloom_level, qu.qtype, qu.body,
                qu.options, qu.answer_key, qu.default_marks::text, qu.difficulty, qu.explanation,
                qu.image_file_id::text, qu.image_px, qu.is_active
         FROM question qu WHERE qu.id = $1`,
        [Number(questionId)]
      );
      return fetched.rows[0];
    });
  }

  async deleteQuestion(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const usedInPub = await query(
        `SELECT 1
         FROM paper_question pq
         JOIN paper_set ps ON ps.id = pq.set_id
         JOIN exam_paper ep ON ep.id = ps.paper_id
         JOIN exam e ON e.id = ep.exam_id
         WHERE pq.question_id = $1 AND e.status = 'published'
         LIMIT 1`,
        [Number(id)]
      );
      if (usedInPub.rows.length > 0) {
        const soft = await query(`UPDATE question SET is_active = false WHERE id = $1 RETURNING id::text`, [Number(id)]);
        return { deleted: false, deactivated: true, id: soft.rows[0]?.id || String(id) };
      }
      const del = await query(`DELETE FROM question WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Question Not Found', code: 'QUESTION_NOT_FOUND', message: `Question '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: String(id) };
    });
  }

  async listPaperQuestions(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const params: any[] = [];
      const where: string[] = ['1=1'];
      if (q.set_id) {
        params.push(Number(q.set_id));
        where.push(`pq.set_id = $${params.length}`);
      }
      if (q.exam_id) {
        params.push(Number(q.exam_id));
        where.push(`ep.exam_id = $${params.length}`);
      }
      const res = await query(
        `SELECT
           pq.set_id::text,
           ps.label AS set_label,
           ep.exam_id::text,
           pq.question_id::text,
           pq.seq,
           pq.marks::text,
           qu.qtype,
           qu.body,
           qu.options,
           qu.answer_key,
           qu.bloom_level,
           qu.difficulty,
           qu.co_id::text,
           co.code AS co_code,
           qu.pi_id::text,
           pi.code AS pi_code,
           qu.unit_id::text,
           su.title AS unit_title,
           qu.image_file_id::text,
           sf.file_name AS image_file_name,
           qu.image_px
         FROM paper_question pq
         JOIN paper_set ps ON ps.id = pq.set_id
         JOIN exam_paper ep ON ep.id = ps.paper_id
         JOIN question qu ON qu.id = pq.question_id
         LEFT JOIN course_outcome co ON co.id = qu.co_id
         LEFT JOIN performance_indicator pi ON pi.id = qu.pi_id
         LEFT JOIN syllabus_unit su ON su.id = qu.unit_id
         LEFT JOIN stored_file sf ON sf.id = qu.image_file_id
         WHERE ${where.join(' AND ')}
         ORDER BY pq.set_id ASC, pq.seq ASC`,
        params
      );
      return { data: res.rows, total: res.rows.length };
    });
  }

  async upsertPaperQuestion(dto: RaUpsertPaperQuestionDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const setId = Number(dto.set_id);
      const questionId = Number(dto.question_id);
      const setCheck = await query(
        `SELECT ps.id, ep.id AS paper_id, ep.settings
         FROM paper_set ps
         JOIN exam_paper ep ON ep.id = ps.paper_id
         WHERE ps.id = $1`,
        [setId]
      );
      if (setCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Paper Set Not Found', code: 'PAPER_SET_NOT_FOUND', message: `Paper set '${dto.set_id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      // Edit Copied Questions in Exam Question Paper if inline overrides supplied
      if (
        dto.body !== undefined ||
        dto.options !== undefined ||
        dto.answer_key !== undefined ||
        dto.co_id !== undefined ||
        dto.bloom_level !== undefined ||
        dto.image_px !== undefined
      ) {
        await query(
          `UPDATE question
           SET body = COALESCE($1, body),
               options = COALESCE($2::jsonb, options),
               answer_key = COALESCE($3::jsonb, answer_key),
               co_id = COALESCE($4, co_id),
               bloom_level = COALESCE($5, bloom_level),
               image_px = COALESCE($6::jsonb, image_px)
           WHERE id = $7`,
          [
            dto.body ? dto.body.trim() : null,
            dto.options !== undefined ? JSON.stringify(dto.options) : null,
            dto.answer_key !== undefined ? JSON.stringify(dto.answer_key) : null,
            dto.co_id ? Number(dto.co_id) : null,
            dto.bloom_level ?? null,
            dto.image_px ? JSON.stringify(dto.image_px) : null,
            questionId,
          ]
        );
      }

      let seq = dto.seq;
      if (!seq) {
        const seqRes = await query(`SELECT COALESCE(MAX(seq), 0)::int + 1 AS next_seq FROM paper_question WHERE set_id = $1`, [
          setId,
        ]);
        seq = seqRes.rows[0]?.next_seq || 1;
      }
      const marks = this.formatDecimal2(dto.marks, '2.00');

      await query(
        `INSERT INTO paper_question (set_id, question_id, seq, marks)
         VALUES ($1, $2, $3, $4::numeric)
         ON CONFLICT (set_id, question_id) DO UPDATE SET seq = EXCLUDED.seq, marks = EXCLUDED.marks`,
        [setId, questionId, seq, marks]
      );

      if (dto.section_id !== undefined) {
        const st = setCheck.rows[0].settings || {};
        const qm = {
          ...(st.question_meta || {}),
          [String(questionId)]: { ...(st.question_meta?.[String(questionId)] || {}), section_id: dto.section_id || null },
        };
        await query(`UPDATE exam_paper SET settings = $1::jsonb WHERE id = $2`, [
          JSON.stringify({ ...st, question_meta: qm }),
          setCheck.rows[0].paper_id,
        ]);
      }

      return {
        set_id: String(setId),
        question_id: String(questionId),
        seq,
        marks,
        section_id: dto.section_id || null,
      };
    });
  }

  async deletePaperQuestion(setId: string, questionId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(`DELETE FROM paper_question WHERE set_id = $1 AND question_id = $2 RETURNING set_id::text`, [
        Number(setId),
        Number(questionId),
      ]);
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Paper Question Not Found', code: 'PAPER_QUESTION_NOT_FOUND', message: 'Mapping not found.' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, set_id: String(setId), question_id: String(questionId) };
    });
  }

  async getPaperQualityReport(examId: string, setId?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const ex = await this.getExamInTx(query, examId);
      const targetSetId = setId || ex.paper_sets[0]?.id || '';
      const qs = ex.questions.filter((q: any) => !targetSetId || String(q.set_id) === String(targetSetId));

      let totalBp = 0;
      const bloomMap = new Map<number, { level: number; label: string; question_count: number; marks_bp: number }>();
      const bloomLabels: Record<number, string> = {
        1: 'L1: Remember',
        2: 'L2: Understand',
        3: 'L3: Apply',
        4: 'L4: Analyze',
        5: 'L5: Evaluate',
        6: 'L6: Create',
      };
      for (let lv = 1; lv <= 6; lv++) {
        bloomMap.set(lv, { level: lv, label: bloomLabels[lv], question_count: 0, marks_bp: 0 });
      }

      const coMap = new Map<string, { co_code: string; question_count: number; marks_bp: number }>();
      const qtypeMap = new Map<string, { qtype: string; question_count: number; marks_bp: number }>();
      const diffMap = new Map<string, { band: string; question_count: number; marks_bp: number }>();

      for (const qItem of qs) {
        const mBp = this.toBasisPoints(qItem.marks);
        totalBp += mBp;

        const bl = Number(qItem.bloom_level) || 2;
        const bEntry = bloomMap.get(bl) || bloomMap.get(2)!;
        bEntry.question_count += 1;
        bEntry.marks_bp += mBp;

        const coKey = qItem.co_code || 'Unmapped';
        const cEntry = coMap.get(coKey) || { co_code: coKey, question_count: 0, marks_bp: 0 };
        cEntry.question_count += 1;
        cEntry.marks_bp += mBp;
        coMap.set(coKey, cEntry);

        const qtKey = qItem.qtype;
        const qtEntry = qtypeMap.get(qtKey) || { qtype: qtKey, question_count: 0, marks_bp: 0 };
        qtEntry.question_count += 1;
        qtEntry.marks_bp += mBp;
        qtypeMap.set(qtKey, qtEntry);

        const dNum = Number(qItem.difficulty) || 2;
        const band = dNum <= 1 ? 'Easy' : dNum >= 4 ? 'Hard / Analytical' : 'Moderate';
        const dEntry = diffMap.get(band) || { band, question_count: 0, marks_bp: 0 };
        dEntry.question_count += 1;
        dEntry.marks_bp += mBp;
        diffMap.set(band, dEntry);
      }

      const pct = (bp: number) => (totalBp > 0 ? this.fromBasisPoints(Math.round((bp * 10000) / totalBp)) : '0.00');
      const higherOrderBp =
        (bloomMap.get(3)?.marks_bp || 0) +
        (bloomMap.get(4)?.marks_bp || 0) +
        (bloomMap.get(5)?.marks_bp || 0) +
        (bloomMap.get(6)?.marks_bp || 0);

      return {
        exam_id: ex.id,
        exam_name: ex.name,
        course_code: ex.course_code,
        set_id: targetSetId,
        total_questions: qs.length,
        paper_max_marks: ex.max_marks,
        configured_questions_marks: this.fromBasisPoints(totalBp),
        higher_order_thinking_pct: pct(higherOrderBp),
        quality_index_label:
          totalBp > 0 && higherOrderBp * 100 >= totalBp * 50 ? 'Balanced OBE Higher-Order Paper' : 'Foundational Recall-Heavy Paper',
        bloom_distribution: Array.from(bloomMap.values()).map((b) => ({
          level: b.level,
          label: b.label,
          question_count: b.question_count,
          marks: this.fromBasisPoints(b.marks_bp),
          percentage: pct(b.marks_bp),
        })),
        co_coverage: Array.from(coMap.values()).map((c) => ({
          co_code: c.co_code,
          question_count: c.question_count,
          marks: this.fromBasisPoints(c.marks_bp),
          percentage: pct(c.marks_bp),
        })),
        question_type_mix: Array.from(qtypeMap.values()).map((t) => ({
          qtype: t.qtype,
          question_count: t.question_count,
          marks: this.fromBasisPoints(t.marks_bp),
          percentage: pct(t.marks_bp),
        })),
        difficulty_balance: Array.from(diffMap.values()).map((d) => ({
          band: d.band,
          question_count: d.question_count,
          marks: this.fromBasisPoints(d.marks_bp),
          percentage: pct(d.marks_bp),
        })),
      };
    });
  }

  getQuestionPaperImportTemplate(): string {
    return [
      'seq,qtype,body,marks,co_code,bloom_level,difficulty,option_a,option_b,option_c,option_d,answer,section_title',
      '1,mcq_single,"Time complexity of binary search on a sorted array of size n:",2.00,CO1,2,1,"O(log n)","O(n)","O(n log n)","O(1)",A,"Section A"',
      '2,true_false,"An AVL tree guarantees O(log n) worst-case lookup height.",2.00,CO1,1,1,,,,,true,"Section A"',
      '3,descriptive,"Derive Kruskal MST time complexity with Union-Find path compression.",6.00,CO2,4,3,,,,,"O(E log E)","Section B"',
    ].join('\n');
  }

  async importQuestionPaperCsv(dto: RaImportCsvDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      if (!dto.exam_id && !dto.set_id) {
        throw new HttpException(
          { title: 'Exam or Set Required', code: 'EXAM_REQUIRED', message: 'Provide exam_id or set_id for question paper import.' },
          HttpStatus.BAD_REQUEST
        );
      }

      let exam: any;
      let targetSetId: number;
      if (dto.exam_id) {
        exam = await this.getExamInTx(query, String(dto.exam_id));
        targetSetId = dto.set_id ? Number(dto.set_id) : Number(exam.paper_sets[0]?.id);
      } else {
        const sRes = await query(
          `SELECT ps.id, ep.exam_id FROM paper_set ps JOIN exam_paper ep ON ep.id = ps.paper_id WHERE ps.id = $1`,
          [Number(dto.set_id)]
        );
        if (sRes.rows.length === 0) {
          throw new HttpException(
            { title: 'Paper Set Not Found', code: 'PAPER_SET_NOT_FOUND', message: `Set '${dto.set_id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        targetSetId = Number(sRes.rows[0].id);
        exam = await this.getExamInTx(query, String(sRes.rows[0].exam_id));
      }

      const rows = this.parseCsvLines(dto.csv);
      const errors: Array<{ row: number; field?: string; message: string }> = [];
      let okRows = 0;

      const coLookupRes = await query(`SELECT id, code FROM course_outcome WHERE course_id = $1`, [Number(exam.course_id)]);
      const coByCode = new Map<string, number>();
      for (const cr of coLookupRes.rows) {
        coByCode.set(String(cr.code).trim().toUpperCase(), Number(cr.id));
      }

      const empId = await this.resolveEmployeeForUserInTx(query, user);
      const validQtypes = new Set([
        'mcq_single',
        'mcq_multi',
        'true_false',
        'one_word',
        'numeric',
        'descriptive',
        'file_upload',
      ]);

      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const rowNo = i + 2;
        const qtype = (r.qtype || 'descriptive').trim().toLowerCase();
        const body = (r.body || '').trim();
        const marksBp = this.toBasisPoints(r.marks || '1.00');

        if (!validQtypes.has(qtype)) {
          errors.push({ row: rowNo, field: 'qtype', message: `Invalid question type '${qtype}'.` });
          continue;
        }
        if (!body) {
          errors.push({ row: rowNo, field: 'body', message: 'Question body cannot be empty.' });
          continue;
        }
        if (marksBp <= 0) {
          errors.push({ row: rowNo, field: 'marks', message: 'Question marks must be greater than 0.' });
          continue;
        }

        const coId = r.co_code ? coByCode.get(r.co_code.trim().toUpperCase()) || null : null;
        const bloom = Math.min(6, Math.max(1, Number(r.bloom_level) || 2));
        const diff = Math.min(5, Math.max(1, Number(r.difficulty) || 2));

        let options: any = null;
        if (qtype === 'mcq_single' || qtype === 'mcq_multi') {
          options = [
            ...(r.option_a ? [{ key: 'A', text: r.option_a }] : []),
            ...(r.option_b ? [{ key: 'B', text: r.option_b }] : []),
            ...(r.option_c ? [{ key: 'C', text: r.option_c }] : []),
            ...(r.option_d ? [{ key: 'D', text: r.option_d }] : []),
          ];
        }
        const ansRaw = (r.answer || '').trim();
        const answerKey =
          qtype === 'mcq_multi'
            ? { answer: ansRaw.split(/[;|]/).map((s) => s.trim()).filter(Boolean) }
            : qtype === 'true_false'
            ? { answer: ansRaw.toLowerCase() !== 'false' }
            : ansRaw
            ? { answer: ansRaw }
            : null;

        const marksStr = this.fromBasisPoints(marksBp);
        const insQ = await query(
          `INSERT INTO question (
             course_id, co_id, bloom_level, qtype, body, options, answer_key, default_marks, difficulty, created_by, is_active
           )
           VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8::numeric, $9, $10, true)
           RETURNING id`,
          [
            Number(exam.course_id),
            coId,
            bloom,
            qtype,
            body,
            options ? JSON.stringify(options) : null,
            answerKey ? JSON.stringify(answerKey) : null,
            marksStr,
            diff,
            empId,
          ]
        );
        const seq = Number(r.seq) || i + 1;
        await query(
          `INSERT INTO paper_question (set_id, question_id, seq, marks)
           VALUES ($1, $2, $3, $4::numeric)
           ON CONFLICT (set_id, question_id) DO UPDATE SET seq = EXCLUDED.seq, marks = EXCLUDED.marks`,
          [targetSetId, insQ.rows[0].id, seq, marksStr]
        );
        okRows++;
      }

      return this.recordImportJobInTx(
        query,
        'question_paper_excel',
        dto.csv,
        dto.mode || 'upsert',
        rows.length,
        okRows,
        errors,
        user?.userId
      );
    });
  }

  async exportQuestionPaperCsv(q: Record<string, any>, user?: any) {
    if (!q.exam_id) {
      throw new HttpException(
        { title: 'Exam ID Required', code: 'EXAM_ID_REQUIRED', message: 'Provide exam_id to export question paper.' },
        HttpStatus.BAD_REQUEST
      );
    }
    const ex = await this.getExam(String(q.exam_id));
    const withoutDec = q.show_marks_without_decimal === 'true' || ex.show_marks_without_decimal;
    const requestedCols = q.columns
      ? String(q.columns)
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean)
      : ['seq', 'section', 'qtype', 'body', 'co_code', 'pi_code', 'bloom_level', 'unit_title', 'difficulty', 'marks'];

    const secTitleById = new Map<string, string>();
    for (const s of ex.sections || []) {
      secTitleById.set(String(s.id), s.title);
    }

    const lines = [requestedCols.join(',')];
    for (const qu of ex.questions) {
      const colVals = requestedCols.map((col) => {
        switch (col) {
          case 'seq':
            return qu.seq;
          case 'section':
            return this.csvEscape(secTitleById.get(String(qu.section_id)) || 'General');
          case 'qtype':
            return qu.qtype;
          case 'body':
            return this.csvEscape(qu.body);
          case 'co_code':
            return this.csvEscape(qu.co_code || '');
          case 'pi_code':
            return this.csvEscape(qu.pi_code || '');
          case 'bloom_level':
            return qu.bloom_level ?? '';
          case 'unit_title':
            return this.csvEscape(qu.unit_title || '');
          case 'difficulty':
            return qu.difficulty ?? '';
          case 'marks':
            return this.formatMarksDisplay(qu.marks, withoutDec);
          default:
            return this.csvEscape(qu[col] ?? '');
        }
      });
      lines.push(colVals.join(','));
    }

    const csv = lines.join('\n');
    await this.tenantDb.execute(async ({ query }) => {
      await this.recordExportJobInTx(query, 'question_paper_grid_export', 'csv', q, csv, user?.userId);
    });
    return csv;
  }

  // =========================================================================
  // 4. EXAM MONITORING, TEMPLATES, TEMPLATE USERS, COLUMN TYPES & SETTINGS
  // =========================================================================

  async listTemplates(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const params: any[] = [];
      const where: string[] = ['1=1'];
      if (q.is_active !== undefined && q.is_active !== '' && q.is_active !== 'all') {
        params.push(String(q.is_active) === 'true');
        where.push(`emt.is_active = $${params.length}`);
      }
      if (q.search) {
        params.push(`%${String(q.search).trim()}%`);
        where.push(`emt.name ILIKE $${params.length}`);
      }
      const res = await query(
        `SELECT
           emt.id::text,
           emt.name,
           emt.modules,
           emt.is_active,
           (SELECT COUNT(*)::int FROM exam_module_template_user emtu WHERE emtu.template_id = emt.id) AS assigned_users_count,
           (
             SELECT COALESCE(json_agg(json_build_object(
               'user_id', u.id::text,
               'username', u.username,
               'full_name', CONCAT(p.first_name, ' ', p.last_name)
             )), '[]'::json)
             FROM exam_module_template_user emtu
             JOIN app_user u ON u.id = emtu.user_id
             JOIN person p ON p.id = u.person_id
             WHERE emtu.template_id = emt.id
           ) AS assigned_users
         FROM exam_module_template emt
         WHERE ${where.join(' AND ')}
         ORDER BY emt.id DESC`,
        params
      );
      return { data: res.rows, total: res.rows.length };
    });
  }

  async getTemplate(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT emt.id::text, emt.name, emt.modules, emt.is_active
         FROM exam_module_template emt
         WHERE emt.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Template Not Found', code: 'TEMPLATE_NOT_FOUND', message: `Template '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const users = await query(
        `SELECT emtu.template_id::text, emtu.user_id::text, u.username,
                CONCAT(p.first_name, ' ', p.last_name) AS full_name
         FROM exam_module_template_user emtu
         JOIN app_user u ON u.id = emtu.user_id
         JOIN person p ON p.id = u.person_id
         WHERE emtu.template_id = $1
         ORDER BY p.first_name ASC`,
        [Number(id)]
      );
      return {
        ...res.rows[0],
        assigned_users: users.rows,
      };
    });
  }

  async upsertTemplate(dto: RaUpsertExamModuleTemplateDto, id?: string) {
    const savedId = await this.tenantDb.execute(async ({ query }) => {
      const normalizedModules = (dto.modules || []).map((m, idx) => ({
        id: m.id || `mod_${idx + 1}_${Date.now()}`,
        name: String(m.name || '').trim(),
        max: Number(m.max) || 20,
        kind: m.kind || 'theory',
        is_active: m.is_active !== false,
      }));
      if (id) {
        const upd = await query(
          `UPDATE exam_module_template
           SET name = $1,
               modules = $2::jsonb,
               is_active = COALESCE($3, is_active)
           WHERE id = $4
           RETURNING id::text`,
          [dto.name.trim(), JSON.stringify(normalizedModules), dto.is_active ?? null, Number(id)]
        );
        if (upd.rows.length === 0) {
          throw new HttpException(
            { title: 'Template Not Found', code: 'TEMPLATE_NOT_FOUND', message: `Template '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        return upd.rows[0].id as string;
      }
      const ins = await query(
        `INSERT INTO exam_module_template (name, modules, is_active)
         VALUES ($1, $2::jsonb, $3)
         RETURNING id::text`,
        [dto.name.trim(), JSON.stringify(normalizedModules), dto.is_active ?? true]
      );
      return ins.rows[0].id as string;
    });
    return this.getTemplate(savedId);
  }

  async toggleTemplateActive(id: string, isActive?: boolean) {
    await this.tenantDb.execute(async ({ query }) => {
      const cur = await query(`SELECT id, is_active FROM exam_module_template WHERE id = $1`, [Number(id)]);
      if (cur.rows.length === 0) {
        throw new HttpException(
          { title: 'Template Not Found', code: 'TEMPLATE_NOT_FOUND', message: `Template '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const nextVal = isActive !== undefined ? isActive : !cur.rows[0].is_active;
      await query(`UPDATE exam_module_template SET is_active = $1 WHERE id = $2`, [nextVal, Number(id)]);
    });
    return this.getTemplate(id);
  }

  async upsertTemplateModuleItem(templateId: string, dto: RaTemplateModuleItemDto) {
    await this.tenantDb.execute(async ({ query }) => {
      const cur = await query(`SELECT id, modules FROM exam_module_template WHERE id = $1`, [Number(templateId)]);
      if (cur.rows.length === 0) {
        throw new HttpException(
          { title: 'Template Not Found', code: 'TEMPLATE_NOT_FOUND', message: `Template '${templateId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const mods: any[] = Array.isArray(cur.rows[0].modules) ? [...cur.rows[0].modules] : [];
      if (dto.module_id) {
        const idx = mods.findIndex((m) => String(m.id) === String(dto.module_id));
        if (idx >= 0) {
          mods[idx] = {
            ...mods[idx],
            name: dto.name.trim(),
            max: Number(dto.max),
            kind: dto.kind || mods[idx].kind || 'theory',
            is_active: dto.is_active !== undefined ? dto.is_active : mods[idx].is_active !== false,
          };
        } else {
          mods.push({
            id: dto.module_id,
            name: dto.name.trim(),
            max: Number(dto.max),
            kind: dto.kind || 'theory',
            is_active: dto.is_active ?? true,
          });
        }
      } else {
        mods.push({
          id: `mod_${mods.length + 1}_${Date.now()}`,
          name: dto.name.trim(),
          max: Number(dto.max),
          kind: dto.kind || 'theory',
          is_active: dto.is_active ?? true,
        });
      }
      await query(`UPDATE exam_module_template SET modules = $1::jsonb WHERE id = $2`, [
        JSON.stringify(mods),
        Number(templateId),
      ]);
    });
    return this.getTemplate(templateId);
  }

  async deleteTemplateModuleItem(templateId: string, moduleId: string) {
    await this.tenantDb.execute(async ({ query }) => {
      const cur = await query(`SELECT id, modules FROM exam_module_template WHERE id = $1`, [Number(templateId)]);
      if (cur.rows.length === 0) {
        throw new HttpException(
          { title: 'Template Not Found', code: 'TEMPLATE_NOT_FOUND', message: `Template '${templateId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const mods = (Array.isArray(cur.rows[0].modules) ? cur.rows[0].modules : []).filter(
        (m: any) => String(m.id) !== String(moduleId)
      );
      await query(`UPDATE exam_module_template SET modules = $1::jsonb WHERE id = $2`, [
        JSON.stringify(mods),
        Number(templateId),
      ]);
    });
    return this.getTemplate(templateId);
  }

  async deleteTemplate(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      await query(`UPDATE result_sheet SET template_id = NULL WHERE template_id = $1`, [Number(id)]);
      const del = await query(`DELETE FROM exam_module_template WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Template Not Found', code: 'TEMPLATE_NOT_FOUND', message: `Template '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: String(id) };
    });
  }

  async listTemplateUsers(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const params: any[] = [];
      const where: string[] = ['1=1'];
      if (q.template_id) {
        params.push(Number(q.template_id));
        where.push(`emtu.template_id = $${params.length}`);
      }
      if (q.user_id) {
        params.push(Number(q.user_id));
        where.push(`emtu.user_id = $${params.length}`);
      }
      const res = await query(
        `SELECT
           emtu.template_id::text,
           emt.name AS template_name,
           emt.is_active AS template_is_active,
           emtu.user_id::text,
           u.username,
           CONCAT(p.first_name, ' ', p.last_name) AS full_name
         FROM exam_module_template_user emtu
         JOIN exam_module_template emt ON emt.id = emtu.template_id
         JOIN app_user u ON u.id = emtu.user_id
         JOIN person p ON p.id = u.person_id
         WHERE ${where.join(' AND ')}
         ORDER BY emt.id DESC, p.first_name ASC`,
        params
      );
      return { data: res.rows, total: res.rows.length };
    });
  }

  async assignTemplateUsers(dto: RaAssignTemplateUsersDto) {
    await this.tenantDb.execute(async ({ query }) => {
      const tmplId = Number(dto.template_id);
      const tCheck = await query(`SELECT id FROM exam_module_template WHERE id = $1`, [tmplId]);
      if (tCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Template Not Found', code: 'TEMPLATE_NOT_FOUND', message: `Template '${dto.template_id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      for (const uid of dto.user_ids || []) {
        await query(
          `INSERT INTO exam_module_template_user (template_id, user_id)
           VALUES ($1, $2)
           ON CONFLICT (template_id, user_id) DO NOTHING`,
          [tmplId, Number(uid)]
        );
      }
    });
    return this.getTemplate(String(dto.template_id));
  }

  async removeTemplateUser(templateId: string, userId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      await query(`DELETE FROM exam_module_template_user WHERE template_id = $1 AND user_id = $2`, [
        Number(templateId),
        Number(userId),
      ]);
      return { deleted: true, template_id: String(templateId), user_id: String(userId) };
    });
  }

  async getExamMonitoringOverview(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const templates = await this.listTemplates(q);
      const offeringsRes = await query(
        `SELECT
           co.id::text AS offering_id,
           c.code AS course_code,
           c.title AS course_title,
           t.name AS term_name,
           COALESCE(sec.name, '-') AS section_name,
           (
             SELECT COALESCE(string_agg(DISTINCT CONCAT(fp.first_name, ' ', fp.last_name), ', '), 'Unassigned')
             FROM offering_faculty ofac
             JOIN employee fe ON fe.id = ofac.employee_id
             JOIN person fp ON fp.id = fe.person_id
             WHERE ofac.offering_id = co.id
           ) AS faculty_names,
           (SELECT COUNT(*)::int FROM exam e WHERE e.offering_id = co.id) AS created_exams,
           (
             SELECT COUNT(DISTINCT ep.id)::int
             FROM exam e
             JOIN exam_paper ep ON ep.exam_id = e.id
             JOIN exam_attempt ea ON ea.paper_id = ep.id AND ea.status = 'graded'
             WHERE e.offering_id = co.id
           ) AS marks_entered_exams,
           (SELECT COUNT(*)::int FROM exam e WHERE e.offering_id = co.id AND e.status = 'published') AS published_exams,
           rs.id::text AS result_sheet_id,
           rs.template_id::text,
           emt.name AS template_name,
           COALESCE(jsonb_array_length(emt.modules), 0)::int AS expected_modules_count,
           rs.published_at,
           rs.last_marks_update_at
         FROM course_offering co
         JOIN course c ON c.id = co.course_id
         JOIN term t ON t.id = co.term_id
         LEFT JOIN section sec ON sec.id = co.section_id
         LEFT JOIN LATERAL (
           SELECT * FROM result_sheet r WHERE r.offering_id = co.id ORDER BY r.id DESC LIMIT 1
         ) rs ON true
         LEFT JOIN exam_module_template emt ON emt.id = rs.template_id
         ORDER BY c.code ASC`
      );

      return {
        templates: templates.data,
        monitoring_rows: offeringsRes.rows.map((r: any) => ({
          ...r,
          published_at_ist: this.formatIstDateTime(r.published_at),
          last_marks_update_at_ist: this.formatIstDateTime(r.last_marks_update_at),
          completion_pct:
            r.expected_modules_count > 0
              ? Math.min(100, Math.round((r.created_exams * 100) / r.expected_modules_count))
              : r.created_exams > 0
              ? 100
              : 0,
        })),
      };
    });
  }

  // Column Type Overview (lookup_value: result_analysis_column_type)
  async listColumnTypes() {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT id::text, code, label, sort_order, is_active, meta
         FROM lookup_value
         WHERE list_code = 'result_analysis_column_type'
         ORDER BY sort_order ASC, id ASC`
      );
      return { data: res.rows, total: res.rows.length };
    });
  }

  async upsertColumnType(dto: RaUpsertColumnTypeDto, id?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const code =
        dto.code?.trim() ||
        dto.label
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_|_$/g, '');
      if (id) {
        const upd = await query(
          `UPDATE lookup_value
           SET label = $1,
               code = COALESCE($2, code),
               is_active = COALESCE($3, is_active),
               sort_order = COALESCE($4, sort_order)
           WHERE id = $5 AND list_code = 'result_analysis_column_type'
           RETURNING id::text, code, label, sort_order, is_active`,
          [dto.label.trim(), dto.code ? code : null, dto.is_active ?? null, dto.sort_order ?? null, Number(id)]
        );
        if (upd.rows.length === 0) {
          throw new HttpException(
            { title: 'Column Type Not Found', code: 'COLUMN_TYPE_NOT_FOUND', message: `Column type '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        return upd.rows[0];
      }
      const ins = await query(
        `INSERT INTO lookup_value (list_code, code, label, sort_order, is_active, meta)
         VALUES ('result_analysis_column_type', $1, $2, $3, $4, $5::jsonb)
         RETURNING id::text, code, label, sort_order, is_active`,
        [code, dto.label.trim(), dto.sort_order ?? 10, dto.is_active ?? true, JSON.stringify({ custom: true })]
      );
      return ins.rows[0];
    });
  }

  // Slow/Advanced Learner Rules
  async listLearnerRules(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const params: any[] = [];
      const where: string[] = [`module_code = 'result_analysis'`];
      if (q.offering_id) {
        params.push(Number(q.offering_id));
        where.push(`offering_id = $${params.length}`);
      }
      const res = await query(
        `SELECT id::text, module_code, offering_id::text, levels, remedial_assignment
         FROM learner_level_rule
         WHERE ${where.join(' AND ')}
         ORDER BY id DESC`,
        params
      );
      return { data: res.rows, total: res.rows.length };
    });
  }

  async upsertLearnerRule(dto: RaUpsertLearnerRuleDto, id?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const offId = dto.offering_id ? Number(dto.offering_id) : null;
      if (id) {
        const upd = await query(
          `UPDATE learner_level_rule
           SET offering_id = $1,
               levels = $2::jsonb,
               remedial_assignment = COALESCE($3, remedial_assignment)
           WHERE id = $4 AND module_code = 'result_analysis'
           RETURNING id::text, module_code, offering_id::text, levels, remedial_assignment`,
          [offId, JSON.stringify(dto.levels), dto.remedial_assignment ?? null, Number(id)]
        );
        if (upd.rows.length === 0) {
          throw new HttpException(
            { title: 'Learner Rule Not Found', code: 'LEARNER_RULE_NOT_FOUND', message: `Rule '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        return upd.rows[0];
      }
      const ins = await query(
        `INSERT INTO learner_level_rule (module_code, offering_id, levels, remedial_assignment)
         VALUES ('result_analysis', $1, $2::jsonb, $3)
         RETURNING id::text, module_code, offering_id::text, levels, remedial_assignment`,
        [offId, JSON.stringify(dto.levels), dto.remedial_assignment ?? true]
      );
      return ins.rows[0];
    });
  }

  // Settings, Header/Footer Document Templates & Screen Preferences
  async getSettings(user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      await this.ensureDefaultTemplateInTx(query, 'question_paper', uid);
      await this.ensureDefaultTemplateInTx(query, 'result_report', uid);

      const msRes = await query(
        `SELECT value FROM module_setting WHERE module_code = 'result_analysis' AND key = 'general_settings'`
      );
      const docTmpls = await query(
        `SELECT id::text, kind, name, page_size, orientation, layout, body_html, is_default, is_active
         FROM document_template
         WHERE module_code = 'result_analysis'
         ORDER BY is_default DESC, id ASC`
      );
      const colTypes = await query(
        `SELECT id::text, code, label, sort_order, is_active
         FROM lookup_value
         WHERE list_code = 'result_analysis_column_type'
         ORDER BY sort_order ASC, id ASC`
      );
      const prefs = uid
        ? await query(
            `SELECT screen, columns, filters, page_size
             FROM user_screen_preference
             WHERE user_id = $1 AND screen LIKE 'result_analysis.%'`,
            [uid]
          )
        : { rows: [] };

      return {
        general_settings: msRes.rows[0]?.value || {
          default_score_out_of: '25.00',
          default_round_off: 0,
          show_marks_without_decimal_in_qp: true,
          co_target_threshold_pct: 60,
          direct_weight: 0.8,
          indirect_weight: 0.2,
        },
        document_templates: docTmpls.rows,
        column_types: colTypes.rows,
        screen_preferences: prefs.rows,
      };
    });
  }

  async updateGeneralSettings(dto: RaUpdateGeneralSettingsDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      const cur = await query(
        `SELECT value FROM module_setting WHERE module_code = 'result_analysis' AND key = 'general_settings'`
      );
      const merged = {
        default_score_out_of: '25.00',
        default_round_off: 0,
        show_marks_without_decimal_in_qp: true,
        co_target_threshold_pct: 60,
        direct_weight: 0.8,
        indirect_weight: 0.2,
        ...(cur.rows[0]?.value || {}),
        ...dto,
      };
      await query(
        `INSERT INTO module_setting (module_code, key, value, updated_by, updated_at)
         VALUES ('result_analysis', 'general_settings', $1::jsonb, $2, now())
         ON CONFLICT (institution_id, module_code, key)
         DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
        [JSON.stringify(merged), uid]
      );
      return merged;
    });
  }

  async upsertDocumentTemplate(dto: RaUpsertDocumentTemplateDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      const kind = dto.kind || 'result_report';
      if (dto.is_default) {
        await query(`UPDATE document_template SET is_default = false WHERE module_code = 'result_analysis' AND kind = $1`, [
          kind,
        ]);
      }

      const layout = {
        header_html:
          dto.header_html ||
          '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}})</h2><h3>{{report_title}}</h3><p>{{report_meta}}</p></header>',
        footer_html:
          dto.footer_html ||
          '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Campus ERP Result Analysis | Printed {{printed_timestamp}}</footer>',
      };
      const defaultBody = '<div>{{summary_html}}<hr style="margin:12px 0;"/>{{content_html}}</div>';

      if (dto.id) {
        const upd = await query(
          `UPDATE document_template
           SET name = $1,
               kind = $2,
               orientation = COALESCE($3, orientation),
               layout = $4::jsonb,
               body_html = COALESCE($5, body_html),
               is_default = COALESCE($6, is_default),
               is_active = COALESCE($7, is_active)
           WHERE id = $8 AND module_code = 'result_analysis'
           RETURNING id::text, kind, name, orientation, layout, body_html, is_default, is_active`,
          [
            dto.name.trim(),
            kind,
            dto.orientation || null,
            JSON.stringify(layout),
            dto.body_html || null,
            dto.is_default ?? null,
            dto.is_active ?? null,
            Number(dto.id),
          ]
        );
        if (upd.rows.length === 0) {
          throw new HttpException(
            { title: 'Document Template Not Found', code: 'TEMPLATE_NOT_FOUND', message: `Template '${dto.id}' not found.` },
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
           'result_analysis', $1, $2, 'A4', $3, $4::jsonb, $5,
           ARRAY['institute_name','institute_code','report_title','report_meta','summary_html','content_html','printed_timestamp'],
           $6, $7, $8
         )
         RETURNING id::text, kind, name, orientation, layout, body_html, is_default, is_active`,
        [
          kind,
          dto.name.trim(),
          dto.orientation || (kind === 'question_paper' ? 'portrait' : 'landscape'),
          JSON.stringify(layout),
          dto.body_html || defaultBody,
          dto.is_default ?? true,
          dto.is_active ?? true,
          uid,
        ]
      );
      return ins.rows[0];
    });
  }

  async saveScreenPreference(dto: RaSaveScreenPreferenceDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      if (!user?.userId) {
        return { screen: dto.screen, columns: dto.columns || [], filters: dto.filters || {}, page_size: dto.page_size || 25 };
      }
      const screen = dto.screen.startsWith('result_analysis.') ? dto.screen : `result_analysis.${dto.screen}`;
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
}
