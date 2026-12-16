import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { TenantDbService } from '../database/tenant-db.service.js';
import {
  CourseFileReportsService,
  DEFAULT_TERMINOLOGY,
  REPORT_CATALOG,
} from './course-file-reports.service.js';
import {
  COURSE_FILE_REPORT_CODES,
  CfCompleteCourseFileDto,
  CfConfigureStudentListTogglesDto,
  CfImportCsvDto,
  CfPrintDto,
  CfSaveScreenPreferenceDto,
  CfSwitchAttainmentReportModeDto,
  CfUpdateSettingsDto,
  CfUploadFileDto,
  CfUpsertCourseFileDto,
  CfUpsertDocTemplateDto,
  CfUpsertEntryDto,
  CfUpsertTemplateDto,
  CfUpsertTemplateItemDto,
  CfVerifyCourseFileDto,
} from './dto/course-file.dto.js';

@Injectable()
export class CourseFileService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly reports: CourseFileReportsService
  ) {}

  // =========================================================================
  // CSV, PAGINATION, IMPORT/EXPORT JOB, NUMBER SERIES & PDF HELPERS
  // =========================================================================

  escapeCsv(val: unknown): string {
    if (val === null || val === undefined) return '';
    const s = String(val);
    if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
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
    const storageKey = `exports/course_file/${fileName}`;

    const fileRes = await query(
      `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
       VALUES ($1, $2, $3, $4, $5) RETURNING id::text`,
      [storageKey, fileName, mime, payloadBytes.byteLength, uid]
    );
    const fileId = fileRes.rows[0].id;

    const jobRes = await query(
      `INSERT INTO export_job (module_code, report_code, format, filters, status, file_id, created_by)
       VALUES ('course_file', $1, $2, $3::jsonb, 'done', $4, $5) RETURNING id::text`,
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
      [`imports/course_file/${fileName}`, fileName, buf.byteLength, uid]
    );
    const status = errors.length > 0 && okRows === 0 ? 'failed' : 'done';
    const jobRes = await query(
      `INSERT INTO import_job (module_code, entity, file_id, status, total_rows, ok_rows, error_rows, errors, created_by, finished_at)
       VALUES ('course_file', $1, $2, $3, $4, $5, $6, $7::jsonb, $8, now())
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
         WHERE id = $1 AND module_code = 'course_file'`,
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

  private async nextCertificateNumberInTx(query: any): Promise<string> {
    const findRes = await query(
      `SELECT id, prefix, suffix, next_number, pad_to
       FROM number_series
       WHERE purpose = 'certificate' AND is_active = true
       ORDER BY id ASC
       LIMIT 1
       FOR UPDATE`
    );

    let currentVal = 1;
    let prefix = 'CFCC-';
    let suffix = '';
    let padTo = 5;

    if (findRes.rows.length === 0) {
      await query(
        `INSERT INTO number_series (purpose, name, prefix, suffix, next_number, pad_to, is_active)
         VALUES ('certificate', 'Course File Completion Certificate Series', 'CFCC-', '', 2, 5, true)`
      );
    } else {
      const row = findRes.rows[0];
      currentVal = Number(row.next_number || 1);
      prefix = row.prefix ?? 'CFCC-';
      suffix = row.suffix ?? '';
      padTo = Number(row.pad_to || 5);
      await query(`UPDATE number_series SET next_number = $1 WHERE id = $2`, [currentVal + 1, row.id]);
    }

    return `${prefix}${String(currentVal).padStart(padTo, '0')}${suffix}`;
  }

  private interpolate(template: string, vars: Record<string, string>): string {
    return (template || '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, k) => vars[k] ?? '');
  }

  buildPdfBuffer(renderedHtml: string, orientation = 'portrait'): Buffer {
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

    const rawLines = (plainText || 'Campus ERP Course File Document')
      .split(/\n+/)
      .map((l) => l.trim())
      .filter(Boolean);
    const width = orientation === 'landscape' ? 115 : 85;
    const wrapped: string[] = [];
    for (const rl of rawLines) {
      if (rl.length <= width) wrapped.push(rl);
      else {
        for (let p = 0; p < rl.length; p += width) wrapped.push(rl.slice(p, p + width));
      }
    }

    const ops = ['BT /F1 9 Tf 12 TL 36 780 Td'];
    wrapped.forEach((ln, idx) => {
      ops.push(idx === 0 ? `(${ln}) Tj` : `T* (${ln}) Tj`);
    });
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

  async ensureDefaultDocTemplatesInTx(query: any, userId?: number | null) {
    const existing = await query(
      `SELECT * FROM document_template WHERE module_code = 'course_file' AND is_active = true ORDER BY is_default DESC, id ASC`
    );
    const hasDossier = existing.rows.some((r: any) => r.kind === 'course_file');
    const hasCert = existing.rows.some((r: any) => r.kind === 'certificate');

    if (!hasDossier) {
      await query(
        `INSERT INTO document_template (
           module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
         )
         VALUES (
           'course_file', 'course_file', 'Official Consolidated Course File Dossier Template',
           'A4', 'portrait',
           jsonb_build_object(
             'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}})</h2><h3>{{report_title}}</h3><p style="font-size:12px;color:#1E3A5F;font-weight:600;">{{in_charge_line}}</p><p style="font-size:11px;color:#5D676E;">{{report_meta}}</p></header>',
             'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Campus ERP Course File Dossier (Section-Indexed; external attachment pagination preserved) | Printed {{printed_timestamp}}</footer>'
           ),
           '<div>{{summary_html}}<hr style="margin:12px 0;"/>{{content_html}}</div>',
           ARRAY['institute_name','institute_code','report_title','in_charge_line','report_meta','summary_html','content_html','printed_timestamp'],
           true, true, $1
         )`,
        [userId || null]
      );
    }

    if (!hasCert) {
      await query(
        `INSERT INTO document_template (
           module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
         )
         VALUES (
           'course_file', 'certificate', 'Course Work File Completion Certificate Template',
           'A4', 'landscape',
           jsonb_build_object(
             'header_html', '<header style="text-align:center;border-bottom:3px double #23362F;padding-bottom:10px;"><h1>{{institute_name}} ({{institute_code}})</h1><h2>{{certificate_heading}}</h2><p style="font-size:12px;color:#5D676E;">Certificate No: {{certificate_no}} | Date: {{completion_date}}</p></header>',
             'footer_html', '<footer style="margin-top:24px;border-top:1px solid #D5DBD7;padding-top:10px;display:flex;justify-content:space-between;font-size:11px;"><span>Course In-Charge Signature</span><span>Head of Department / IQAC Coordinator</span><span>Principal / Dean Academics</span></footer>'
           ),
           '<div style="padding:18px 12px;font-size:14px;line-height:1.7;">{{certificate_body_html}}</div>',
           ARRAY['institute_name','institute_code','certificate_heading','certificate_no','completion_date','in_charge_line','certificate_body_html','printed_timestamp'],
           false, true, $1
         )`,
        [userId || null]
      );
    }

    const refreshed = await query(
      `SELECT * FROM document_template WHERE module_code = 'course_file' AND is_active = true ORDER BY is_default DESC, id ASC`
    );
    return refreshed.rows;
  }

  // =========================================================================
  // 1. MODULE OVERVIEW
  // =========================================================================

  async getOverview(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      await this.ensureDefaultDocTemplatesInTx(query, null);
      const { general, terminology } = await this.reports.loadModuleConfigInTx(query);

      const cfFilter: string[] = [];
      const cfParams: any[] = [];
      if (q.department_id && q.department_id !== 'all') {
        cfParams.push(Number(q.department_id));
        cfFilter.push(`c.department_id = $${cfParams.length}`);
      }
      if (q.term_id && q.term_id !== 'all') {
        cfParams.push(Number(q.term_id));
        cfFilter.push(`co.term_id = $${cfParams.length}`);
      }
      const whereSql = cfFilter.length > 0 ? `WHERE ${cfFilter.join(' AND ')}` : '';

      const kpiRes = await query(
        `SELECT
           COUNT(cf.id)::int AS total_course_files,
           COUNT(cf.id) FILTER (WHERE cf.status = 'in_progress')::int AS in_progress_count,
           COUNT(cf.id) FILTER (WHERE cf.status = 'submitted')::int AS submitted_count,
           COUNT(cf.id) FILTER (WHERE cf.status = 'verified')::int AS verified_count,
           COUNT(cf.id) FILTER (WHERE cf.certificate_file_id IS NOT NULL)::int AS certificates_issued_count
         FROM course_file cf
         JOIN course_offering co ON co.id = cf.offering_id
         JOIN course c ON c.id = co.course_id
         ${whereSql}`,
        cfParams
      );

      const tmplKpiRes = await query(
        `SELECT
           (SELECT COUNT(*)::int FROM course_file_template WHERE is_active = true) AS active_templates_count,
           (SELECT COUNT(*)::int FROM course_file_template) AS total_templates_count,
           (SELECT COUNT(*)::int FROM course_file_template_item) AS total_template_items`
      );

      const ayRes = await query(
        `SELECT id::text, label, is_current FROM academic_year ORDER BY is_current DESC, id DESC`
      );
      const deptRes = await query(
        `SELECT id::text, code, name FROM department WHERE is_active = true ORDER BY code ASC`
      );
      const termRes = await query(
        `SELECT t.id::text, t.name, t.seq, ay.label AS academic_year_label
         FROM term t
         JOIN academic_year ay ON ay.id = t.academic_year_id
         ORDER BY ay.is_current DESC, t.seq ASC`
      );
      const offRes = await query(
        `SELECT co.id::text, co.course_id::text, c.code AS course_code, c.title AS course_title,
                d.id::text AS department_id, d.code AS department_code,
                t.id::text AS term_id, t.name AS term_name, ay.label AS academic_year_label,
                sec.name AS section_name
         FROM course_offering co
         JOIN course c ON c.id = co.course_id
         JOIN department d ON d.id = c.department_id
         JOIN term t ON t.id = co.term_id
         JOIN academic_year ay ON ay.id = t.academic_year_id
         LEFT JOIN section sec ON sec.id = co.section_id
         ORDER BY co.id DESC`
      );
      const facRes = await query(
        `SELECT e.id::text, e.employee_code, e.designation, d.code AS department_code,
                CONCAT_WS(' ', p.first_name, p.last_name) AS full_name
         FROM employee e
         JOIN person p ON p.id = e.person_id
         LEFT JOIN department d ON d.id = e.department_id
         WHERE e.left_on IS NULL
         ORDER BY p.first_name ASC, e.id ASC`
      );
      const tmplListRes = await query(
        `SELECT t.id::text, t.name, t.is_active,
                (SELECT COUNT(*)::int FROM course_file_template_item ti WHERE ti.template_id = t.id) AS items_count
         FROM course_file_template t
         ORDER BY t.is_active DESC, t.id DESC`
      );
      const docTmplRes = await query(
        `SELECT id::text, name, kind, orientation, is_default
         FROM document_template
         WHERE module_code = 'course_file' AND is_active = true
         ORDER BY is_default DESC, id ASC`
      );

      const totalFiles = kpiRes.rows[0]?.total_course_files || 0;
      const doneFiles = (kpiRes.rows[0]?.submitted_count || 0) + (kpiRes.rows[0]?.verified_count || 0);

      return {
        kpis: {
          total_course_files: totalFiles,
          in_progress_count: kpiRes.rows[0]?.in_progress_count || 0,
          submitted_count: kpiRes.rows[0]?.submitted_count || 0,
          verified_count: kpiRes.rows[0]?.verified_count || 0,
          certificates_issued_count: kpiRes.rows[0]?.certificates_issued_count || 0,
          active_templates_count: tmplKpiRes.rows[0]?.active_templates_count || 0,
          total_templates_count: tmplKpiRes.rows[0]?.total_templates_count || 0,
          total_template_items: tmplKpiRes.rows[0]?.total_template_items || 0,
          completion_rate_pct: totalFiles > 0 ? ((doneFiles * 100) / totalFiles).toFixed(2) : '0.00',
        },
        general_settings: general,
        terminology,
        page_numbering_notice: general.page_numbering_limitation_notice,
        report_catalog: REPORT_CATALOG,
        lookups: {
          academic_years: ayRes.rows,
          departments: deptRes.rows,
          terms: termRes.rows,
          offerings: offRes.rows,
          faculty: facRes.rows,
          templates: tmplListRes.rows,
          doc_templates: docTmplRes.rows,
        },
      };
    });
  }

  // =========================================================================
  // 2. TEMPLATE MANAGEMENT (course_file_template & course_file_template_item)
  // =========================================================================

  async getTemplateInTx(query: any, id: string | number) {
    const res = await query(
      `SELECT id::text, name, is_active,
              (SELECT COUNT(*)::int FROM course_file cf WHERE cf.template_id = course_file_template.id) AS course_files_count
       FROM course_file_template
       WHERE id = $1`,
      [Number(id)]
    );
    if (res.rows.length === 0) {
      throw new HttpException(
        { title: 'Template Not Found', code: 'COURSE_FILE_TEMPLATE_NOT_FOUND', message: `Template '${id}' not found.` },
        HttpStatus.NOT_FOUND
      );
    }
    const itemsRes = await query(
      `SELECT id::text, template_id::text, seq, title, report_code, columns, needs_upload
       FROM course_file_template_item
       WHERE template_id = $1
       ORDER BY seq ASC, id ASC`,
      [Number(id)]
    );

    return {
      ...res.rows[0],
      items_count: itemsRes.rows.length,
      generated_reports_count: itemsRes.rows.filter((i: any) => Boolean(i.report_code)).length,
      required_uploads_count: itemsRes.rows.filter((i: any) => i.needs_upload === true).length,
      items: itemsRes.rows.map((i: any) => ({
        ...i,
        columns: i.columns || {},
      })),
    };
  }

  async getTemplate(id: string) {
    return this.tenantDb.execute(async ({ query }) => this.getTemplateInTx(query, id));
  }

  async listTemplates(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const conds: string[] = [];
      const params: any[] = [];

      if (q.is_active === 'true' || q.is_active === 'false') {
        params.push(q.is_active === 'true');
        conds.push(`t.is_active = $${params.length}`);
      }
      if (q.search && String(q.search).trim()) {
        params.push(`%${String(q.search).trim()}%`);
        conds.push(`t.name ILIKE $${params.length}`);
      }

      const whereSql = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
      const cntRes = await query(`SELECT COUNT(*)::int AS total FROM course_file_template t ${whereSql}`, params);
      const total = cntRes.rows[0]?.total || 0;

      const listRes = await query(
        `SELECT
           t.id::text,
           t.name,
           t.is_active,
           (SELECT COUNT(*)::int FROM course_file_template_item ti WHERE ti.template_id = t.id) AS items_count,
           (SELECT COUNT(*)::int FROM course_file_template_item ti WHERE ti.template_id = t.id AND ti.report_code IS NOT NULL) AS generated_reports_count,
           (SELECT COUNT(*)::int FROM course_file_template_item ti WHERE ti.template_id = t.id AND ti.needs_upload = true) AS required_uploads_count,
           (SELECT COUNT(*)::int FROM course_file cf WHERE cf.template_id = t.id) AS course_files_count
         FROM course_file_template t
         ${whereSql}
         ORDER BY t.is_active DESC, t.id DESC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      );

      return {
        data: listRes.rows,
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      };
    });
  }

  async upsertTemplate(dto: CfUpsertTemplateDto, id?: string) {
    const name = String(dto.name || '').trim();
    if (!name) {
      throw new HttpException(
        { title: 'Template Name Required', code: 'TEMPLATE_NAME_REQUIRED', message: 'Template name is required.' },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      let templateId: string;
      if (id) {
        const upd = await query(
          `UPDATE course_file_template
           SET name = $1, is_active = COALESCE($2, is_active)
           WHERE id = $3
           RETURNING id::text`,
          [name, dto.is_active ?? null, Number(id)]
        );
        if (upd.rows.length === 0) {
          throw new HttpException(
            { title: 'Template Not Found', code: 'COURSE_FILE_TEMPLATE_NOT_FOUND', message: `Template '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        templateId = upd.rows[0].id;
      } else {
        const ins = await query(
          `INSERT INTO course_file_template (name, is_active)
           VALUES ($1, $2)
           RETURNING id::text`,
          [name, dto.is_active ?? true]
        );
        templateId = ins.rows[0].id;
      }

      if (Array.isArray(dto.items)) {
        const existingRes = await query(
          `SELECT id::text FROM course_file_template_item WHERE template_id = $1`,
          [Number(templateId)]
        );
        const existingIds = new Set<string>(existingRes.rows.map((r: any) => String(r.id)));
        const keptIds = new Set<string>();

        for (let i = 0; i < dto.items.length; i++) {
          const item = dto.items[i];
          const itemTitle = String(item.title || '').trim();
          if (!itemTitle) continue;
          const seq = Number(item.seq || i + 1);
          const reportCode = item.report_code ? String(item.report_code).trim() : null;
          if (reportCode && !(COURSE_FILE_REPORT_CODES as readonly string[]).includes(reportCode)) {
            throw new HttpException(
              {
                title: 'Invalid Report Code',
                code: 'INVALID_REPORT_CODE',
                message: `Unsupported report_code '${reportCode}'.`,
              },
              HttpStatus.BAD_REQUEST
            );
          }
          const needsUpload = Boolean(item.needs_upload ?? !reportCode);
          const cols = item.columns && typeof item.columns === 'object' ? item.columns : {};

          if (item.id && existingIds.has(String(item.id))) {
            await query(
              `UPDATE course_file_template_item
               SET seq = $1, title = $2, report_code = $3, columns = $4::jsonb, needs_upload = $5
               WHERE id = $6 AND template_id = $7`,
              [seq, itemTitle, reportCode, JSON.stringify(cols), needsUpload, Number(item.id), Number(templateId)]
            );
            keptIds.add(String(item.id));
          } else {
            const insItem = await query(
              `INSERT INTO course_file_template_item (template_id, seq, title, report_code, columns, needs_upload)
               VALUES ($1, $2, $3, $4, $5::jsonb, $6)
               RETURNING id::text`,
              [Number(templateId), seq, itemTitle, reportCode, JSON.stringify(cols), needsUpload]
            );
            keptIds.add(insItem.rows[0].id);
          }
        }

        for (const oldId of existingIds) {
          if (!keptIds.has(oldId)) {
            await query(`DELETE FROM course_file_entry WHERE item_id = $1`, [Number(oldId)]);
            await query(`DELETE FROM course_file_template_item WHERE id = $1 AND template_id = $2`, [
              Number(oldId),
              Number(templateId),
            ]);
          }
        }
      }

      return this.getTemplateInTx(query, templateId);
    });
  }

  async deleteTemplate(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const used = await query(`SELECT COUNT(*)::int AS cnt FROM course_file WHERE template_id = $1`, [
        Number(id),
      ]);
      if ((used.rows[0]?.cnt || 0) > 0) {
        const deact = await query(
          `UPDATE course_file_template SET is_active = false WHERE id = $1 RETURNING id::text, name`,
          [Number(id)]
        );
        if (deact.rows.length === 0) {
          throw new HttpException(
            { title: 'Template Not Found', code: 'COURSE_FILE_TEMPLATE_NOT_FOUND', message: `Template '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        return { deleted: false, deactivated: true, id: String(id) };
      }

      const del = await query(
        `DELETE FROM course_file_template WHERE id = $1 RETURNING id::text`,
        [Number(id)]
      );
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Template Not Found', code: 'COURSE_FILE_TEMPLATE_NOT_FOUND', message: `Template '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, deactivated: false, id: String(id) };
    });
  }

  getTemplatesImportTemplate(): string {
    return [
      'name,is_active,item_specs',
      '"Autonomous Semester Theory Course File Template",true,"1:Student List:student_list:false|2:Syllabus Coverage:syllabus_coverage:false|3:Signed Syllabus Upload::true"',
    ].join('\n');
  }

  async importTemplatesCsv(dto: CfImportCsvDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const { rows } = this.parseCsvWithHeaders(dto.csv);
      const errors: Array<{ row: number; field?: string; message: string }> = [];
      let okRows = 0;

      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const rowNo = i + 2;
        const name = (r.name || '').trim();
        if (!name) {
          errors.push({ row: rowNo, field: 'name', message: 'Template name is required.' });
          continue;
        }
        const isActive = String(r.is_active || 'true').toLowerCase() !== 'false';
        const parsedItems: Array<{ seq: number; title: string; report_code: string | null; needs_upload: boolean }> = [];
        let itemErr = false;

        if (r.item_specs && r.item_specs.trim()) {
          const parts = r.item_specs.split('|').map((s) => s.trim()).filter(Boolean);
          for (let idx = 0; idx < parts.length; idx++) {
            const [seqStr, itemTitle, repCode, upFlag] = parts[idx].split(':').map((s) => s.trim());
            if (!itemTitle) {
              errors.push({ row: rowNo, field: 'item_specs', message: `Invalid item specification '${parts[idx]}'.` });
              itemErr = true;
              break;
            }
            const rc = repCode || null;
            if (rc && !(COURSE_FILE_REPORT_CODES as readonly string[]).includes(rc)) {
              errors.push({ row: rowNo, field: 'item_specs', message: `Invalid report_code '${rc}'.` });
              itemErr = true;
              break;
            }
            parsedItems.push({
              seq: Number(seqStr) || idx + 1,
              title: itemTitle,
              report_code: rc,
              needs_upload: upFlag ? upFlag.toLowerCase() === 'true' : !rc,
            });
          }
        }
        if (itemErr) continue;

        const insT = await query(
          `INSERT INTO course_file_template (name, is_active) VALUES ($1, $2) RETURNING id`,
          [name, isActive]
        );
        const tid = Number(insT.rows[0].id);
        for (const pi of parsedItems) {
          const cat = REPORT_CATALOG.find((c) => c.code === pi.report_code);
          await query(
            `INSERT INTO course_file_template_item (template_id, seq, title, report_code, columns, needs_upload)
             VALUES ($1, $2, $3, $4, $5::jsonb, $6)`,
            [
              tid,
              pi.seq,
              pi.title,
              pi.report_code,
              JSON.stringify({ enabled_columns: cat?.default_columns || [] }),
              pi.needs_upload,
            ]
          );
        }
        okRows++;
      }

      const jobId = await this.recordImportJobInTx(
        query,
        'course_file_template',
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

  async exportTemplatesCsv(q: Record<string, any> = {}, user?: any) {
    const listed = await this.listTemplates({ ...q, page: 1, limit: 250 });
    const lines = [
      'template_id,name,is_active,items_count,generated_reports_count,required_uploads_count,course_files_count',
    ];
    for (const t of listed.data) {
      lines.push(
        [
          t.id,
          t.name,
          t.is_active,
          t.items_count,
          t.generated_reports_count,
          t.required_uploads_count,
          t.course_files_count,
        ]
          .map((v) => this.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    return this.tenantDb.execute(async ({ query }) => {
      const exp = await this.recordExportJobInTx(
        query,
        'course_file_templates_register',
        'csv',
        q,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { ...exp, total: listed.data.length, csv };
    });
  }

  // -------------------------------------------------------------------------
  // TEMPLATE ITEMS (course_file_template_item)
  // -------------------------------------------------------------------------

  async listTemplateItems(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const conds: string[] = [];
      const params: any[] = [];

      if (q.template_id) {
        params.push(Number(q.template_id));
        conds.push(`ti.template_id = $${params.length}`);
      }
      if (q.report_code) {
        params.push(String(q.report_code));
        conds.push(`ti.report_code = $${params.length}`);
      }
      if (q.needs_upload === 'true' || q.needs_upload === 'false') {
        params.push(q.needs_upload === 'true');
        conds.push(`ti.needs_upload = $${params.length}`);
      }
      if (q.search && String(q.search).trim()) {
        params.push(`%${String(q.search).trim()}%`);
        conds.push(`(ti.title ILIKE $${params.length} OR COALESCE(ti.report_code, '') ILIKE $${params.length})`);
      }

      const whereSql = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
      const cntRes = await query(
        `SELECT COUNT(*)::int AS total FROM course_file_template_item ti ${whereSql}`,
        params
      );
      const total = cntRes.rows[0]?.total || 0;

      const res = await query(
        `SELECT ti.id::text, ti.template_id::text, t.name AS template_name,
                ti.seq, ti.title, ti.report_code, ti.columns, ti.needs_upload
         FROM course_file_template_item ti
         JOIN course_file_template t ON t.id = ti.template_id
         ${whereSql}
         ORDER BY ti.template_id DESC, ti.seq ASC, ti.id ASC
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

  async getTemplateItem(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT ti.id::text, ti.template_id::text, t.name AS template_name,
                ti.seq, ti.title, ti.report_code, ti.columns, ti.needs_upload
         FROM course_file_template_item ti
         JOIN course_file_template t ON t.id = ti.template_id
         WHERE ti.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Template Item Not Found', code: 'TEMPLATE_ITEM_NOT_FOUND', message: `Template item '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async upsertTemplateItem(dto: CfUpsertTemplateItemDto, id?: string) {
    const title = String(dto.title || '').trim();
    if (!title) {
      throw new HttpException(
        { title: 'Item Title Required', code: 'ITEM_TITLE_REQUIRED', message: 'Template item title is required.' },
        HttpStatus.BAD_REQUEST
      );
    }
    const reportCode =
      dto.report_code !== null && dto.report_code !== undefined && String(dto.report_code).trim() !== ''
        ? String(dto.report_code).trim()
        : null;
    if (reportCode && !(COURSE_FILE_REPORT_CODES as readonly string[]).includes(reportCode)) {
      throw new HttpException(
        {
          title: 'Invalid Report Code',
          code: 'INVALID_REPORT_CODE',
          message: `Unsupported report_code '${reportCode}'.`,
        },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      const templateId = Number(dto.template_id);
      const tCheck = await query(`SELECT id FROM course_file_template WHERE id = $1`, [templateId]);
      if (tCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Template Not Found', code: 'COURSE_FILE_TEMPLATE_NOT_FOUND', message: `Template '${templateId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      let seq = dto.seq ? Number(dto.seq) : 0;
      if (!seq) {
        const nextSeq = await query(
          `SELECT COALESCE(MAX(seq), 0)::int + 1 AS next_seq FROM course_file_template_item WHERE template_id = $1`,
          [templateId]
        );
        seq = nextSeq.rows[0]?.next_seq || 1;
      }

      const cat = REPORT_CATALOG.find((c) => c.code === reportCode);
      const defaultCols = cat ? { enabled_columns: cat.default_columns } : {};
      const cols = dto.columns && typeof dto.columns === 'object' ? dto.columns : defaultCols;
      const needsUpload = dto.needs_upload !== undefined ? Boolean(dto.needs_upload) : !reportCode;

      if (id) {
        const upd = await query(
          `UPDATE course_file_template_item
           SET template_id = $1, seq = $2, title = $3, report_code = $4, columns = $5::jsonb, needs_upload = $6
           WHERE id = $7
           RETURNING id::text, template_id::text, seq, title, report_code, columns, needs_upload`,
          [templateId, seq, title, reportCode, JSON.stringify(cols), needsUpload, Number(id)]
        );
        if (upd.rows.length === 0) {
          throw new HttpException(
            { title: 'Template Item Not Found', code: 'TEMPLATE_ITEM_NOT_FOUND', message: `Template item '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        return upd.rows[0];
      }

      const ins = await query(
        `INSERT INTO course_file_template_item (template_id, seq, title, report_code, columns, needs_upload)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6)
         RETURNING id::text, template_id::text, seq, title, report_code, columns, needs_upload`,
        [templateId, seq, title, reportCode, JSON.stringify(cols), needsUpload]
      );
      return ins.rows[0];
    });
  }

  /**
   * Student List Report – Toggle-Based Column Control
   */
  async configureStudentListColumnToggles(itemId: string, dto: CfConfigureStudentListTogglesDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const cur = await query(
        `SELECT id, report_code, columns FROM course_file_template_item WHERE id = $1`,
        [Number(itemId)]
      );
      if (cur.rows.length === 0) {
        throw new HttpException(
          { title: 'Template Item Not Found', code: 'TEMPLATE_ITEM_NOT_FOUND', message: `Template item '${itemId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      const canonicalStudentOrder = [
        'roll_no',
        'admission_no',
        'erp_id',
        'prn',
        'student_name',
        'gender',
        'email',
        'phone',
        'section_name',
        'mentor_name',
        'enrollment_status',
      ];
      const enabledColumns = Object.entries(dto.toggles || {})
        .filter(([, on]) => Boolean(on))
        .map(([col]) => col)
        .sort((a, b) => {
          const ia = canonicalStudentOrder.indexOf(a);
          const ib = canonicalStudentOrder.indexOf(b);
          return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
        });

      if (enabledColumns.length === 0) {
        throw new HttpException(
          {
            title: 'At Least One Column Required',
            code: 'STUDENT_LIST_COLUMN_REQUIRED',
            message: 'Enable at least one column toggle for the Student List Report.',
          },
          HttpStatus.BAD_REQUEST
        );
      }

      const nextCols = {
        ...(cur.rows[0].columns || {}),
        toggles: dto.toggles,
        enabled_columns: enabledColumns,
      };

      const upd = await query(
        `UPDATE course_file_template_item
         SET columns = $1::jsonb
         WHERE id = $2
         RETURNING id::text, template_id::text, seq, title, report_code, columns, needs_upload`,
        [JSON.stringify(nextCols), Number(itemId)]
      );
      return upd.rows[0];
    });
  }

  /**
   * Course File Module – CO Attainment Report as Alternative to Outcome Attainment Report
   * + CO Attainment Report Parameter
   */
  async switchAttainmentReportMode(itemId: string, dto: CfSwitchAttainmentReportModeDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const cur = await query(
        `SELECT id, columns FROM course_file_template_item WHERE id = $1`,
        [Number(itemId)]
      );
      if (cur.rows.length === 0) {
        throw new HttpException(
          { title: 'Template Item Not Found', code: 'TEMPLATE_ITEM_NOT_FOUND', message: `Template item '${itemId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      const cat = REPORT_CATALOG.find((c) => c.code === dto.report_code);
      const nextCols = {
        ...(cur.rows[0].columns || {}),
        enabled_columns: cat?.default_columns || [],
        parameters: {
          ...(cur.rows[0].columns?.parameters || {}),
          use_as_alternative_to_outcome_attainment: dto.report_code === 'co_attainment',
          attainment_method: dto.attainment_method || 'all',
          target_level_threshold: dto.target_level_threshold ?? 2.0,
          show_gap_analysis: dto.show_gap_analysis ?? true,
        },
      };

      const nextTitle =
        dto.report_code === 'co_attainment'
          ? 'Course-wise CO Attainment Report (Alternative to Outcome Attainment)'
          : 'Outcome Attainment Report (CO + PO + PSO)';

      const upd = await query(
        `UPDATE course_file_template_item
         SET report_code = $1, title = $2, columns = $3::jsonb
         WHERE id = $4
         RETURNING id::text, template_id::text, seq, title, report_code, columns, needs_upload`,
        [dto.report_code, nextTitle, JSON.stringify(nextCols), Number(itemId)]
      );
      return upd.rows[0];
    });
  }

  async deleteTemplateItem(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      await query(`DELETE FROM course_file_entry WHERE item_id = $1`, [Number(id)]);
      const del = await query(
        `DELETE FROM course_file_template_item WHERE id = $1 RETURNING id::text, template_id::text`,
        [Number(id)]
      );
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Template Item Not Found', code: 'TEMPLATE_ITEM_NOT_FOUND', message: `Template item '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: String(id) };
    });
  }

  async exportTemplateItemsCsv(q: Record<string, any> = {}, user?: any) {
    const listed = await this.listTemplateItems({ ...q, page: 1, limit: 250 });
    const lines = ['item_id,template_id,template_name,seq,title,report_code,needs_upload,enabled_columns'];
    for (const ti of listed.data) {
      const cols = Array.isArray(ti.columns?.enabled_columns) ? ti.columns.enabled_columns.join('|') : '';
      lines.push(
        [ti.id, ti.template_id, ti.template_name, ti.seq, ti.title, ti.report_code || '', ti.needs_upload, cols]
          .map((v) => this.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    return this.tenantDb.execute(async ({ query }) => {
      const exp = await this.recordExportJobInTx(
        query,
        'course_file_template_items_register',
        'csv',
        q,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { ...exp, total: listed.data.length, csv };
    });
  }

  // =========================================================================
  // 3. COURSE FILES (course_file) & ENTRIES (course_file_entry)
  // =========================================================================

  async getCourseFileInTx(query: any, id: string | number) {
    const res = await query(
      `SELECT
         cf.id::text,
         cf.offering_id::text,
         cf.template_id::text,
         cf.in_charge_id::text,
         cf.status,
         cf.completed_at,
         cf.certificate_file_id::text,
         cert_sf.file_name AS certificate_file_name,
         t.name AS template_name,
         t.is_active AS template_is_active,
         c.id::text AS course_id,
         c.code AS course_code,
         c.title AS course_title,
         c.credits::text,
         d.id::text AS department_id,
         d.code AS department_code,
         d.name AS department_name,
         tm.id::text AS term_id,
         tm.name AS term_name,
         ay.label AS academic_year_label,
         sec.name AS section_name
       FROM course_file cf
       JOIN course_file_template t ON t.id = cf.template_id
       JOIN course_offering co ON co.id = cf.offering_id
       JOIN course c ON c.id = co.course_id
       JOIN department d ON d.id = c.department_id
       JOIN term tm ON tm.id = co.term_id
       JOIN academic_year ay ON ay.id = tm.academic_year_id
       LEFT JOIN section sec ON sec.id = co.section_id
       LEFT JOIN stored_file cert_sf ON cert_sf.id = cf.certificate_file_id
       WHERE cf.id = $1`,
      [Number(id)]
    );

    if (res.rows.length === 0) {
      throw new HttpException(
        { title: 'Course File Not Found', code: 'COURSE_FILE_NOT_FOUND', message: `Course file '${id}' not found.` },
        HttpStatus.NOT_FOUND
      );
    }

    const row = res.rows[0];
    const { general, terminology } = await this.reports.loadModuleConfigInTx(query);
    const inChargeDisplay = await this.reports.resolveInChargeDisplayInTx(
      query,
      Number(row.offering_id),
      row.in_charge_id ? Number(row.in_charge_id) : null,
      general,
      terminology
    );

    const itemsRes = await query(
      `SELECT
         ti.id::text AS item_id,
         ti.seq,
         ti.title,
         ti.report_code,
         ti.columns,
         ti.needs_upload,
         cfe.id::text AS entry_id,
         cfe.file_id::text,
         sf.file_name,
         sf.mime_type,
         sf.size_bytes,
         cfe.notes,
         cfe.updated_at
       FROM course_file_template_item ti
       LEFT JOIN course_file_entry cfe
         ON cfe.course_file_id = $1
        AND cfe.item_id = ti.id
       LEFT JOIN stored_file sf ON sf.id = cfe.file_id
       WHERE ti.template_id = $2
       ORDER BY ti.seq ASC, ti.id ASC`,
      [Number(id), Number(row.template_id)]
    );

    let satisfiedCount = 0;
    const missingItems: Array<{ item_id: string; seq: number; title: string }> = [];

    const checklistItems = itemsRes.rows.map((it: any) => {
      const requiresUpload = it.needs_upload === true || !it.report_code;
      const hasUpload = Boolean(it.file_id);
      const hasReport = !it.needs_upload && Boolean(it.report_code);
      const isSatisfied = requiresUpload ? hasUpload : hasReport || hasUpload;

      if (isSatisfied) satisfiedCount++;
      else missingItems.push({ item_id: it.item_id, seq: it.seq, title: it.title });

      return {
        item_id: it.item_id,
        seq: it.seq,
        title: it.title,
        report_code: it.report_code,
        columns: it.columns || {},
        needs_upload: it.needs_upload,
        entry_id: it.entry_id || null,
        file_id: it.file_id || null,
        file_name: it.file_name || null,
        mime_type: it.mime_type || null,
        size_bytes: it.size_bytes || null,
        notes: it.notes || null,
        updated_at_ist: this.reports.formatIstDateTime(it.updated_at),
        is_satisfied: isSatisfied,
        satisfaction_mode: hasUpload
          ? 'uploaded_file'
          : hasReport
          ? 'generated_report'
          : 'missing_required_upload',
      };
    });

    const totalItems = checklistItems.length;
    const readyToComplete = totalItems > 0 && missingItems.length === 0;

    return {
      ...row,
      completed_at_ist: this.reports.formatIstDateTime(row.completed_at),
      completed_on_display: this.reports.formatDdMmYyyy(row.completed_at),
      in_charge_display: inChargeDisplay,
      terminology,
      page_numbering_notice: general.page_numbering_limitation_notice,
      total_items_count: totalItems,
      satisfied_items_count: satisfiedCount,
      missing_items_count: missingItems.length,
      missing_items: missingItems,
      ready_to_complete: readyToComplete,
      completion_pct: totalItems > 0 ? ((satisfiedCount * 100) / totalItems).toFixed(2) : '0.00',
      checklist_items: checklistItems,
    };
  }

  async getCourseFile(id: string) {
    return this.tenantDb.execute(async ({ query }) => this.getCourseFileInTx(query, id));
  }

  async listCourseFiles(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const conds: string[] = [];
      const params: any[] = [];

      if (q.status && q.status !== 'all') {
        params.push(String(q.status));
        conds.push(`cf.status = $${params.length}`);
      }
      if (q.offering_id && q.offering_id !== 'all') {
        params.push(Number(q.offering_id));
        conds.push(`cf.offering_id = $${params.length}`);
      }
      if (q.template_id && q.template_id !== 'all') {
        params.push(Number(q.template_id));
        conds.push(`cf.template_id = $${params.length}`);
      }
      if (q.department_id && q.department_id !== 'all') {
        params.push(Number(q.department_id));
        conds.push(`c.department_id = $${params.length}`);
      }
      if (q.term_id && q.term_id !== 'all') {
        params.push(Number(q.term_id));
        conds.push(`co.term_id = $${params.length}`);
      }
      if (q.in_charge_id && q.in_charge_id !== 'all') {
        params.push(Number(q.in_charge_id));
        conds.push(`cf.in_charge_id = $${params.length}`);
      }
      if (q.search && String(q.search).trim()) {
        params.push(`%${String(q.search).trim()}%`);
        const p = `$${params.length}`;
        conds.push(
          `(c.code ILIKE ${p} OR c.title ILIKE ${p} OR t.name ILIKE ${p} OR COALESCE(CONCAT_WS(' ', ip.first_name, ip.last_name), '') ILIKE ${p})`
        );
      }

      const whereSql = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
      const cntRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM course_file cf
         JOIN course_file_template t ON t.id = cf.template_id
         JOIN course_offering co ON co.id = cf.offering_id
         JOIN course c ON c.id = co.course_id
         LEFT JOIN employee emp ON emp.id = cf.in_charge_id
         LEFT JOIN person ip ON ip.id = emp.person_id
         ${whereSql}`,
        params
      );
      const total = cntRes.rows[0]?.total || 0;

      const listRes = await query(
        `SELECT
           cf.id::text,
           cf.offering_id::text,
           cf.template_id::text,
           cf.in_charge_id::text,
           cf.status,
           cf.completed_at,
           cf.certificate_file_id::text,
           cert_sf.file_name AS certificate_file_name,
           t.name AS template_name,
           c.code AS course_code,
           c.title AS course_title,
           d.code AS department_code,
           tm.name AS term_name,
           ay.label AS academic_year_label,
           sec.name AS section_name,
           emp.employee_code AS in_charge_code,
           emp.designation AS in_charge_designation,
           CONCAT_WS(' ', ip.first_name, ip.last_name) AS in_charge_name,
           (SELECT COUNT(*)::int FROM course_file_template_item ti WHERE ti.template_id = cf.template_id) AS total_items_count,
           (
             SELECT COUNT(*)::int
             FROM course_file_template_item ti
             LEFT JOIN course_file_entry cfe ON cfe.course_file_id = cf.id AND cfe.item_id = ti.id
             WHERE ti.template_id = cf.template_id
               AND (
                 (ti.needs_upload = false AND ti.report_code IS NOT NULL)
                 OR cfe.file_id IS NOT NULL
               )
           ) AS satisfied_items_count
         FROM course_file cf
         JOIN course_file_template t ON t.id = cf.template_id
         JOIN course_offering co ON co.id = cf.offering_id
         JOIN course c ON c.id = co.course_id
         JOIN department d ON d.id = c.department_id
         JOIN term tm ON tm.id = co.term_id
         JOIN academic_year ay ON ay.id = tm.academic_year_id
         LEFT JOIN section sec ON sec.id = co.section_id
         LEFT JOIN employee emp ON emp.id = cf.in_charge_id
         LEFT JOIN person ip ON ip.id = emp.person_id
         LEFT JOIN stored_file cert_sf ON cert_sf.id = cf.certificate_file_id
         ${whereSql}
         ORDER BY cf.id DESC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      );

      const data = listRes.rows.map((r: any) => {
        const tot = Number(r.total_items_count || 0);
        const sat = Number(r.satisfied_items_count || 0);
        return {
          ...r,
          completed_on_display: this.reports.formatDdMmYyyy(r.completed_at),
          completion_pct: tot > 0 ? ((sat * 100) / tot).toFixed(2) : '0.00',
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

  async upsertCourseFile(dto: CfUpsertCourseFileDto, user?: any, id?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const offeringId = Number(dto.offering_id);
      const templateId = Number(dto.template_id);

      const offCheck = await query(`SELECT id FROM course_offering WHERE id = $1`, [offeringId]);
      if (offCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Course Offering Not Found', code: 'OFFERING_NOT_FOUND', message: `Offering '${offeringId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      const tmplCheck = await query(`SELECT id FROM course_file_template WHERE id = $1`, [templateId]);
      if (tmplCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Template Not Found', code: 'COURSE_FILE_TEMPLATE_NOT_FOUND', message: `Template '${templateId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      let inChargeId: number | null = null;
      if (dto.in_charge_id !== null && dto.in_charge_id !== undefined && String(dto.in_charge_id).trim() !== '') {
        const empCheck = await query(`SELECT id FROM employee WHERE id = $1`, [Number(dto.in_charge_id)]);
        if (empCheck.rows.length === 0) {
          throw new HttpException(
            { title: 'Employee Not Found', code: 'IN_CHARGE_NOT_FOUND', message: `Employee '${dto.in_charge_id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        inChargeId = Number(dto.in_charge_id);
      } else {
        inChargeId = await this.resolveEmployeeForUserInTx(query, user);
      }

      const dupCheck = await query(
        `SELECT id FROM course_file WHERE offering_id = $1 AND template_id = $2 AND ($3::bigint IS NULL OR id <> $3)`,
        [offeringId, templateId, id ? Number(id) : null]
      );
      if (dupCheck.rows.length > 0) {
        throw new HttpException(
          {
            title: 'Course File Already Exists',
            code: 'COURSE_FILE_ALREADY_EXISTS',
            message: 'A course file already exists for this course offering and template.',
          },
          HttpStatus.CONFLICT
        );
      }

      let cfId: string;
      if (id) {
        const upd = await query(
          `UPDATE course_file
           SET offering_id = $1, template_id = $2, in_charge_id = $3
           WHERE id = $4
           RETURNING id::text`,
          [offeringId, templateId, inChargeId, Number(id)]
        );
        if (upd.rows.length === 0) {
          throw new HttpException(
            { title: 'Course File Not Found', code: 'COURSE_FILE_NOT_FOUND', message: `Course file '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        cfId = upd.rows[0].id;
      } else {
        const ins = await query(
          `INSERT INTO course_file (offering_id, template_id, in_charge_id, status)
           VALUES ($1, $2, $3, 'in_progress')
           RETURNING id::text`,
          [offeringId, templateId, inChargeId]
        );
        cfId = ins.rows[0].id;
      }

      return this.getCourseFileInTx(query, cfId);
    });
  }

  async deleteCourseFile(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(`DELETE FROM course_file WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Course File Not Found', code: 'COURSE_FILE_NOT_FOUND', message: `Course file '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: String(id) };
    });
  }

  getCourseFilesImportTemplate(): string {
    return [
      'offering_id,template_id,in_charge_employee_code',
      '1,1,FAC-01',
    ].join('\n');
  }

  async importCourseFilesCsv(dto: CfImportCsvDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const { rows } = this.parseCsvWithHeaders(dto.csv);
      const errors: Array<{ row: number; field?: string; message: string }> = [];
      let okRows = 0;

      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const rowNo = i + 2;
        const offId = Number(r.offering_id || 0);
        const tmplId = Number(r.template_id || dto.template_id || 0);
        if (!offId) {
          errors.push({ row: rowNo, field: 'offering_id', message: 'offering_id is required.' });
          continue;
        }
        if (!tmplId) {
          errors.push({ row: rowNo, field: 'template_id', message: 'template_id is required.' });
          continue;
        }

        const oc = await query(`SELECT id FROM course_offering WHERE id = $1`, [offId]);
        if (oc.rows.length === 0) {
          errors.push({ row: rowNo, field: 'offering_id', message: `Offering '${offId}' not found.` });
          continue;
        }
        const tc = await query(`SELECT id FROM course_file_template WHERE id = $1`, [tmplId]);
        if (tc.rows.length === 0) {
          errors.push({ row: rowNo, field: 'template_id', message: `Template '${tmplId}' not found.` });
          continue;
        }

        let empId: number | null = null;
        if (r.in_charge_employee_code && r.in_charge_employee_code.trim()) {
          const ec = await query(`SELECT id FROM employee WHERE lower(employee_code) = lower($1)`, [
            r.in_charge_employee_code.trim(),
          ]);
          if (ec.rows.length === 0) {
            errors.push({
              row: rowNo,
              field: 'in_charge_employee_code',
              message: `Employee '${r.in_charge_employee_code}' not found.`,
            });
            continue;
          }
          empId = Number(ec.rows[0].id);
        }

        await query(
          `INSERT INTO course_file (offering_id, template_id, in_charge_id, status)
           VALUES ($1, $2, $3, 'in_progress')
           ON CONFLICT (offering_id, template_id)
           DO UPDATE SET in_charge_id = COALESCE(EXCLUDED.in_charge_id, course_file.in_charge_id)`,
          [offId, tmplId, empId]
        );
        okRows++;
      }

      const jobId = await this.recordImportJobInTx(
        query,
        'course_file',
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

  async exportCourseFilesCsv(q: Record<string, any> = {}, user?: any) {
    const listed = await this.listCourseFiles({ ...q, page: 1, limit: 250 });
    const lines = [
      'course_file_id,course_code,course_title,term_name,template_name,in_charge_name,status,satisfied_items_count,total_items_count,completion_pct,completed_on,certificate_file_name',
    ];
    for (const cf of listed.data) {
      lines.push(
        [
          cf.id,
          cf.course_code,
          cf.course_title,
          cf.term_name,
          cf.template_name,
          cf.in_charge_name || '',
          cf.status,
          cf.satisfied_items_count,
          cf.total_items_count,
          cf.completion_pct,
          cf.completed_on_display || '',
          cf.certificate_file_name || '',
        ]
          .map((v) => this.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    return this.tenantDb.execute(async ({ query }) => {
      const exp = await this.recordExportJobInTx(
        query,
        'course_files_register',
        'csv',
        q,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { ...exp, total: listed.data.length, csv };
    });
  }

  // -------------------------------------------------------------------------
  // GENERATED ITEM REPORT ENDPOINT
  // -------------------------------------------------------------------------

  async generateItemReport(courseFileId: string, itemId: string, queryOverrides: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const cfRes = await query(
        `SELECT cf.id, cf.offering_id, cf.template_id, cf.in_charge_id
         FROM course_file cf
         WHERE cf.id = $1`,
        [Number(courseFileId)]
      );
      if (cfRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Course File Not Found', code: 'COURSE_FILE_NOT_FOUND', message: `Course file '${courseFileId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const cf = cfRes.rows[0];

      const itemRes = await query(
        `SELECT id::text, seq, title, report_code, columns, needs_upload
         FROM course_file_template_item
         WHERE id = $1 AND template_id = $2`,
        [Number(itemId), Number(cf.template_id)]
      );
      if (itemRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Template Item Not Found', code: 'TEMPLATE_ITEM_NOT_FOUND', message: `Item '${itemId}' does not belong to course file '${courseFileId}'.` },
          HttpStatus.NOT_FOUND
        );
      }

      const item = itemRes.rows[0];
      if (!item.report_code) {
        throw new HttpException(
          {
            title: 'Manual Upload Item',
            code: 'ITEM_HAS_NO_GENERATED_REPORT',
            message: `Template item '${item.title}' is a manual upload item without a generated report_code.`,
          },
          HttpStatus.BAD_REQUEST
        );
      }

      return this.reports.generateReportInTx(query, {
        offeringId: Number(cf.offering_id),
        inChargeId: cf.in_charge_id ? Number(cf.in_charge_id) : null,
        reportCode: item.report_code,
        itemColumns: item.columns || {},
        queryOverrides,
      });
    });
  }

  // -------------------------------------------------------------------------
  // COURSE FILE ENTRIES & UPLOADS (course_file_entry, stored_file)
  // -------------------------------------------------------------------------

  async uploadFile(dto: CfUploadFileDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      const safeName = dto.file_name.trim();
      const storageKey = `uploads/course_file/${Date.now()}_${safeName}`;
      const res = await query(
        `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id::text, file_name, mime_type, size_bytes, storage_key`,
        [storageKey, safeName, dto.mime_type || 'application/pdf', dto.size_bytes ?? 65536, uid]
      );
      return res.rows[0];
    });
  }

  async listEntries(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const conds: string[] = [];
      const params: any[] = [];

      if (q.course_file_id) {
        params.push(Number(q.course_file_id));
        conds.push(`cfe.course_file_id = $${params.length}`);
      }
      if (q.item_id) {
        params.push(Number(q.item_id));
        conds.push(`cfe.item_id = $${params.length}`);
      }

      const whereSql = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
      const cntRes = await query(`SELECT COUNT(*)::int AS total FROM course_file_entry cfe ${whereSql}`, params);
      const total = cntRes.rows[0]?.total || 0;

      const res = await query(
        `SELECT
           cfe.id::text,
           cfe.course_file_id::text,
           cfe.item_id::text,
           ti.seq AS item_seq,
           ti.title AS item_title,
           cfe.file_id::text,
           sf.file_name,
           sf.mime_type,
           sf.size_bytes,
           cfe.notes,
           cfe.updated_at
         FROM course_file_entry cfe
         JOIN course_file_template_item ti ON ti.id = cfe.item_id
         LEFT JOIN stored_file sf ON sf.id = cfe.file_id
         ${whereSql}
         ORDER BY cfe.course_file_id DESC, ti.seq ASC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      );

      return {
        data: res.rows.map((r: any) => ({
          ...r,
          updated_at_ist: this.reports.formatIstDateTime(r.updated_at),
        })),
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      };
    });
  }

  async getEntry(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT cfe.id::text, cfe.course_file_id::text, cfe.item_id::text,
                ti.title AS item_title, cfe.file_id::text, sf.file_name, cfe.notes, cfe.updated_at
         FROM course_file_entry cfe
         JOIN course_file_template_item ti ON ti.id = cfe.item_id
         LEFT JOIN stored_file sf ON sf.id = cfe.file_id
         WHERE cfe.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Entry Not Found', code: 'COURSE_FILE_ENTRY_NOT_FOUND', message: `Entry '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async upsertEntry(dto: CfUpsertEntryDto, user?: any, id?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const cfId = Number(dto.course_file_id);
      const itemId = Number(dto.item_id);

      const cfRes = await query(`SELECT id, template_id FROM course_file WHERE id = $1`, [cfId]);
      if (cfRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Course File Not Found', code: 'COURSE_FILE_NOT_FOUND', message: `Course file '${cfId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      const itemRes = await query(
        `SELECT id FROM course_file_template_item WHERE id = $1 AND template_id = $2`,
        [itemId, Number(cfRes.rows[0].template_id)]
      );
      if (itemRes.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Template Item Not Found',
            code: 'TEMPLATE_ITEM_NOT_FOUND',
            message: `Template item '${itemId}' does not belong to course file '${cfId}'.`,
          },
          HttpStatus.NOT_FOUND
        );
      }

      let fileId: number | null =
        dto.file_id !== null && dto.file_id !== undefined && String(dto.file_id).trim() !== ''
          ? Number(dto.file_id)
          : null;

      if (!fileId && dto.file_name && dto.file_name.trim()) {
        const uid = user?.userId ? Number(user.userId) : null;
        const safeName = dto.file_name.trim();
        const insFile = await query(
          `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING id`,
          [
            `uploads/course_file/${cfId}_${itemId}_${Date.now()}_${safeName}`,
            safeName,
            dto.mime_type || 'application/pdf',
            dto.size_bytes ?? 74000,
            uid,
          ]
        );
        fileId = Number(insFile.rows[0].id);
      } else if (fileId !== null) {
        const fc = await query(`SELECT id FROM stored_file WHERE id = $1`, [fileId]);
        if (fc.rows.length === 0) {
          throw new HttpException(
            { title: 'Stored File Not Found', code: 'STORED_FILE_NOT_FOUND', message: `File '${fileId}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
      }

      if (id) {
        const upd = await query(
          `UPDATE course_file_entry
           SET file_id = COALESCE($1, file_id), notes = $2, updated_at = now()
           WHERE id = $3
           RETURNING id::text`,
          [fileId, dto.notes ?? null, Number(id)]
        );
        if (upd.rows.length === 0) {
          throw new HttpException(
            { title: 'Entry Not Found', code: 'COURSE_FILE_ENTRY_NOT_FOUND', message: `Entry '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
      } else {
        await query(
          `INSERT INTO course_file_entry (course_file_id, item_id, file_id, notes, updated_at)
           VALUES ($1, $2, $3, $4, now())
           ON CONFLICT (course_file_id, item_id)
           DO UPDATE SET
             file_id = COALESCE(EXCLUDED.file_id, course_file_entry.file_id),
             notes = COALESCE(EXCLUDED.notes, course_file_entry.notes),
             updated_at = now()`,
          [cfId, itemId, fileId, dto.notes ?? null]
        );
      }

      return this.getCourseFileInTx(query, cfId);
    });
  }

  async deleteEntry(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const entryRes = await query(
        `SELECT id, course_file_id FROM course_file_entry WHERE id = $1`,
        [Number(id)]
      );
      if (entryRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Entry Not Found', code: 'COURSE_FILE_ENTRY_NOT_FOUND', message: `Entry '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      // If deleting an entry from a completed file makes it incomplete, revert file to in_progress first
      const cfId = Number(entryRes.rows[0].course_file_id);
      await query(
        `UPDATE course_file
         SET status = 'in_progress', completed_at = NULL, certificate_file_id = NULL
         WHERE id = $1 AND status <> 'in_progress'`,
        [cfId]
      );

      await query(`DELETE FROM course_file_entry WHERE id = $1`, [Number(id)]);
      return { deleted: true, id: String(id), course_file_id: String(cfId) };
    });
  }

  async exportEntriesCsv(q: Record<string, any> = {}, user?: any) {
    const listed = await this.listEntries({ ...q, page: 1, limit: 250 });
    const lines = ['entry_id,course_file_id,item_seq,item_title,file_id,file_name,notes,updated_at_ist'];
    for (const e of listed.data) {
      lines.push(
        [e.id, e.course_file_id, e.item_seq, e.item_title, e.file_id || '', e.file_name || '', e.notes || '', e.updated_at_ist || '']
          .map((v) => this.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    return this.tenantDb.execute(async ({ query }) => {
      const exp = await this.recordExportJobInTx(
        query,
        'course_file_entries_register',
        'csv',
        q,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { ...exp, total: listed.data.length, csv };
    });
  }

  // =========================================================================
  // 4. BUSINESS RULE: COMPLETION & CERTIFICATE ISSUANCE + VERIFICATION
  // =========================================================================

  private async issueCertificateInTx(
    query: any,
    dossier: any,
    userId?: string | number | null,
    overrideTemplateId?: string | number
  ) {
    const uid = userId ? Number(userId) : null;
    const templates = await this.ensureDefaultDocTemplatesInTx(query, uid);
    let certTmpl =
      templates.find((t: any) => overrideTemplateId && String(t.id) === String(overrideTemplateId)) ||
      templates.find((t: any) => t.kind === 'certificate') ||
      templates[0];

    const certNo = await this.nextCertificateNumberInTx(query);
    const completionDate = this.reports.formatDdMmYyyy(new Date()) || '';
    const instRes = await query(`SELECT code, name FROM institution WHERE id = app_current_institution()`);
    const instName = this.reports.escapeHtml(instRes.rows[0]?.name || 'Campus ERP Institution');
    const instCode = this.reports.escapeHtml(instRes.rows[0]?.code || 'CAMPUS');
    const certHeading = this.reports.escapeHtml(
      dossier.terminology?.completion_certificate_label || 'Course Work File Completion Certificate'
    );

    const checklistSummaryHtml = `<p>This is to certify that <strong>${this.reports.escapeHtml(
      dossier.in_charge_display?.formatted_name || 'Assigned Faculty'
    )}</strong> has completed all <strong>${dossier.total_items_count}</strong> required academic reports and supporting evidence uploads prescribed under template <em>${this.reports.escapeHtml(
      dossier.template_name
    )}</em> for <strong>${this.reports.escapeHtml(dossier.course_code)} — ${this.reports.escapeHtml(
      dossier.course_title
    )}</strong> (${this.reports.escapeHtml(dossier.term_name)}, ${this.reports.escapeHtml(
      dossier.academic_year_label
    )}).</p>
    <ul style="font-size:12px;">${dossier.checklist_items
      .map(
        (ci: any) =>
          `<li>Section ${ci.seq}: ${this.reports.escapeHtml(ci.title)} — <strong>${
            ci.file_name
              ? `Uploaded (${this.reports.escapeHtml(ci.file_name)})`
              : `Generated Report (${this.reports.escapeHtml(ci.report_code)})`
          }</strong></li>`
      )
      .join('')}</ul>`;

    const vars = {
      institute_name: instName,
      institute_code: instCode,
      certificate_heading: certHeading,
      certificate_no: this.reports.escapeHtml(certNo),
      completion_date: this.reports.escapeHtml(completionDate),
      in_charge_line: this.reports.escapeHtml(dossier.in_charge_display?.formatted_header_line || ''),
      certificate_body_html: checklistSummaryHtml,
      printed_timestamp: this.reports.formatIstDateTime(new Date()) || '',
    };

    const renderedHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>${this.interpolate(
      certTmpl.layout?.header_html || '',
      vars
    )}${this.interpolate(certTmpl.body_html || '', vars)}${this.interpolate(
      certTmpl.layout?.footer_html || '',
      vars
    )}</body></html>`;

    const pdfBuf = this.buildPdfBuffer(renderedHtml, certTmpl.orientation || 'landscape');
    const fileName = `course_work_file_completion_certificate_${certNo}.pdf`;
    const fileRes = await query(
      `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
       VALUES ($1, $2, 'application/pdf', $3, $4)
       RETURNING id::text`,
      [`certificates/course_file/${fileName}`, fileName, pdfBuf.byteLength, uid]
    );
    const certFileId = fileRes.rows[0].id;

    const jobRes = await query(
      `INSERT INTO export_job (module_code, report_code, format, filters, status, file_id, created_by)
       VALUES ('course_file', 'course_work_file_completion_certificate', 'pdf', $1::jsonb, 'done', $2, $3)
       RETURNING id::text`,
      [JSON.stringify({ course_file_id: dossier.id, certificate_no: certNo }), Number(certFileId), uid]
    );

    return {
      certificate_no: certNo,
      certificate_file_id: certFileId,
      certificate_file_name: fileName,
      export_job_id: jobRes.rows[0].id,
      template_id: String(certTmpl.id),
      orientation: certTmpl.orientation || 'landscape',
      rendered_html: renderedHtml,
      pdf_base64: pdfBuf.toString('base64'),
    };
  }

  async completeCourseFile(id: string, dto: CfCompleteCourseFileDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const dossier = await this.getCourseFileInTx(query, id);

      if (dossier.total_items_count === 0) {
        throw new HttpException(
          {
            title: 'Course File Incomplete',
            code: 'COURSE_FILE_INCOMPLETE',
            message: 'Cannot complete a course file whose template has zero items configured.',
          },
          HttpStatus.BAD_REQUEST
        );
      }

      if (dossier.missing_items.length > 0) {
        const missingNames = dossier.missing_items.map((m: any) => m.title).join('; ');
        throw new HttpException(
          {
            title: 'Course File Incomplete',
            code: 'COURSE_FILE_INCOMPLETE',
            message: `Cannot complete course file until all required items have a report or upload. Missing: ${missingNames}`,
            missing_items: dossier.missing_items,
          },
          HttpStatus.BAD_REQUEST
        );
      }

      const issued = await this.issueCertificateInTx(
        query,
        dossier,
        user?.userId,
        dto.certificate_template_id
      );

      await query(
        `UPDATE course_file
         SET status = CASE WHEN status = 'verified' THEN 'verified' ELSE 'submitted' END,
             completed_at = COALESCE(completed_at, now()),
             certificate_file_id = $1
         WHERE id = $2`,
        [Number(issued.certificate_file_id), Number(id)]
      );

      const updated = await this.getCourseFileInTx(query, id);
      return {
        course_file: updated,
        certificate: issued,
      };
    });
  }

  async verifyCourseFile(id: string, dto: CfVerifyCourseFileDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const dossier = await this.getCourseFileInTx(query, id);
      const decision = dto.decision || 'verified';

      if (decision === 'in_progress') {
        await query(
          `UPDATE course_file
           SET status = 'in_progress', completed_at = NULL, certificate_file_id = NULL
           WHERE id = $1`,
          [Number(id)]
        );
        return { course_file: await this.getCourseFileInTx(query, id), certificate: null };
      }

      if (dossier.total_items_count === 0 || dossier.missing_items.length > 0) {
        throw new HttpException(
          {
            title: 'Course File Incomplete',
            code: 'COURSE_FILE_INCOMPLETE',
            message: 'Cannot verify an incomplete course file; required uploads are missing.',
            missing_items: dossier.missing_items,
          },
          HttpStatus.BAD_REQUEST
        );
      }

      let certInfo: any = null;
      let certFileId = dossier.certificate_file_id ? Number(dossier.certificate_file_id) : null;
      if (!certFileId) {
        certInfo = await this.issueCertificateInTx(query, dossier, user?.userId);
        certFileId = Number(certInfo.certificate_file_id);
      }

      await query(
        `UPDATE course_file
         SET status = 'verified',
             completed_at = COALESCE(completed_at, now()),
             certificate_file_id = $1
         WHERE id = $2`,
        [certFileId, Number(id)]
      );

      return {
        course_file: await this.getCourseFileInTx(query, id),
        certificate: certInfo,
      };
    });
  }

  // =========================================================================
  // 5. SETTINGS, TERMINOLOGY, PREFERENCES, TEMPLATES & PRINT PDF
  // =========================================================================

  async getSettingsBundle(user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const docTemplates = await this.ensureDefaultDocTemplatesInTx(
        query,
        user?.userId ? Number(user.userId) : null
      );
      const { general, terminology } = await this.reports.loadModuleConfigInTx(query);

      const preferences: Record<string, any> = {};
      if (user?.userId) {
        const prefRes = await query(
          `SELECT screen, columns, filters, page_size
           FROM user_screen_preference
           WHERE user_id = $1 AND screen LIKE 'course_file.%'`,
          [Number(user.userId)]
        );
        for (const p of prefRes.rows) {
          preferences[p.screen] = p;
        }
      }

      return {
        general_settings: general,
        terminology,
        page_numbering_notice: general.page_numbering_limitation_notice,
        report_catalog: REPORT_CATALOG,
        doc_templates: docTemplates.map((t: any) => ({
          id: String(t.id),
          name: t.name,
          kind: t.kind,
          orientation: t.orientation,
          layout: t.layout,
          body_html: t.body_html,
          is_default: t.is_default,
        })),
        preferences,
      };
    });
  }

  async updateSettings(dto: CfUpdateSettingsDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      const { general, terminology } = await this.reports.loadModuleConfigInTx(query);

      const nextGeneral = {
        ...general,
        in_charge_display_mode: dto.in_charge_display_mode ?? general.in_charge_display_mode,
        show_in_charge_employee_code:
          dto.show_in_charge_employee_code ?? general.show_in_charge_employee_code,
        show_in_charge_department:
          dto.show_in_charge_department ?? general.show_in_charge_department,
        default_ap_parameter: dto.default_ap_parameter ?? general.default_ap_parameter,
        default_co_attainment_as_alternative:
          dto.default_co_attainment_as_alternative ?? general.default_co_attainment_as_alternative,
        only_assigned_faculty_mentoring:
          dto.only_assigned_faculty_mentoring ?? general.only_assigned_faculty_mentoring,
        automatic_page_numbering_enabled: false,
      };

      const nextTerminology = {
        ...DEFAULT_TERMINOLOGY,
        ...terminology,
        ...(dto.terminology || {}),
      };

      await query(
        `INSERT INTO module_setting (module_code, key, value, updated_by, updated_at)
         VALUES ('course_file', 'general_settings', $1::jsonb, $2, now())
         ON CONFLICT (institution_id, module_code, key)
         DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
        [JSON.stringify(nextGeneral), uid]
      );

      await query(
        `INSERT INTO module_setting (module_code, key, value, updated_by, updated_at)
         VALUES ('course_file', 'terminology_settings', $1::jsonb, $2, now())
         ON CONFLICT (institution_id, module_code, key)
         DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
        [JSON.stringify(nextTerminology), uid]
      );

      return {
        general_settings: nextGeneral,
        terminology: nextTerminology,
      };
    });
  }

  async saveScreenPreference(dto: CfSaveScreenPreferenceDto, user?: any) {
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

  async upsertDocTemplate(dto: CfUpsertDocTemplateDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      const kind = dto.kind || 'course_file';
      if (dto.is_default && kind === 'course_file') {
        await query(`UPDATE document_template SET is_default = false WHERE module_code = 'course_file' AND kind = 'course_file'`);
      }

      const layout = {
        header_html:
          dto.header_html ||
          '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}})</h2><h3>{{report_title}}</h3><p style="font-size:12px;color:#1E3A5F;font-weight:600;">{{in_charge_line}}</p><p style="font-size:11px;color:#5D676E;">{{report_meta}}</p></header>',
        footer_html:
          dto.footer_html ||
          '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Campus ERP Course File Dossier | Printed {{printed_timestamp}}</footer>',
      };
      const defaultBody =
        kind === 'certificate'
          ? '<div>{{certificate_body_html}}</div>'
          : '<div>{{summary_html}}<hr style="margin:12px 0;"/>{{content_html}}</div>';

      if (dto.id) {
        const upd = await query(
          `UPDATE document_template
           SET name = $1,
               kind = $2,
               orientation = COALESCE($3, orientation),
               layout = $4::jsonb,
               body_html = COALESCE($5, body_html),
               is_default = COALESCE($6, is_default)
           WHERE id = $7 AND module_code = 'course_file'
           RETURNING id::text, name, kind, orientation, layout, body_html, is_default`,
          [
            dto.name.trim(),
            kind,
            dto.orientation || (kind === 'certificate' ? 'landscape' : 'portrait'),
            JSON.stringify(layout),
            dto.body_html || null,
            dto.is_default ?? true,
            Number(dto.id),
          ]
        );
        if (upd.rows.length === 0) {
          throw new HttpException(
            { title: 'Template Not Found', code: 'TEMPLATE_NOT_FOUND', message: `Document template '${dto.id}' not found.` },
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
           'course_file', $1, $2, 'A4', $3, $4::jsonb, $5,
           ARRAY['institute_name','institute_code','report_title','in_charge_line','report_meta','summary_html','content_html','certificate_heading','certificate_no','completion_date','certificate_body_html','printed_timestamp'],
           $6, true, $7
         )
         RETURNING id::text, name, kind, orientation, layout, body_html, is_default`,
        [
          kind,
          dto.name.trim(),
          dto.orientation || (kind === 'certificate' ? 'landscape' : 'portrait'),
          JSON.stringify(layout),
          dto.body_html || defaultBody,
          dto.is_default ?? false,
          uid,
        ]
      );
      return ins.rows[0];
    });
  }

  async printDocument(dto: CfPrintDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      const templates = await this.ensureDefaultDocTemplatesInTx(query, uid);
      const { general } = await this.reports.loadModuleConfigInTx(query);

      let targetCfId = dto.course_file_id ? String(dto.course_file_id) : '';
      if (!targetCfId) {
        const firstCf = await query(`SELECT id::text FROM course_file ORDER BY id DESC LIMIT 1`);
        if (firstCf.rows[0]) targetCfId = firstCf.rows[0].id;
      }
      if (!targetCfId) {
        throw new HttpException(
          { title: 'Course File Not Found', code: 'COURSE_FILE_NOT_FOUND', message: 'No course file available to print.' },
          HttpStatus.NOT_FOUND
        );
      }

      const dossier = await this.getCourseFileInTx(query, targetCfId);

      if (dto.print_type === 'completion_certificate') {
        if (!dossier.ready_to_complete) {
          throw new HttpException(
            {
              title: 'Course File Incomplete',
              code: 'COURSE_FILE_INCOMPLETE',
              message: 'Completion certificate can only be printed once all required items are satisfied.',
            },
            HttpStatus.BAD_REQUEST
          );
        }
        const cert = await this.issueCertificateInTx(query, dossier, user?.userId, dto.template_id);
        return {
          ...cert,
          print_type: 'completion_certificate',
          page_numbering_notice: general.page_numbering_limitation_notice,
        };
      }

      const tmpl =
        templates.find((t: any) => dto.template_id && String(t.id) === String(dto.template_id)) ||
        templates.find((t: any) => t.kind === 'course_file') ||
        templates[0];

      const instRes = await query(`SELECT code, name FROM institution WHERE id = app_current_institution()`);
      const instName = this.reports.escapeHtml(instRes.rows[0]?.name || 'Campus ERP Institution');
      const instCode = this.reports.escapeHtml(instRes.rows[0]?.code || 'CAMPUS');

      const itemsToRender =
        dto.print_type === 'single_item_report' && dto.item_id
          ? dossier.checklist_items.filter((i: any) => String(i.item_id) === String(dto.item_id))
          : dossier.checklist_items;

      const sectionIndexHtml = `<div style="padding:8px;background:#FBF1DA;border:1px solid #EED7A2;font-size:11px;margin-bottom:10px;">
        <strong>Section Index Note:</strong> ${this.reports.escapeHtml(general.page_numbering_limitation_notice)}
      </div>
      <ol style="font-size:12px;">${itemsToRender
        .map(
          (it: any) =>
            `<li><strong>Section ${it.seq}: ${this.reports.escapeHtml(it.title)}</strong> (${
              it.file_name
                ? `Uploaded Attachment: ${this.reports.escapeHtml(it.file_name)}`
                : it.report_code
                ? `Generated Report: ${this.reports.escapeHtml(it.report_code)}`
                : 'Pending Upload'
            })</li>`
        )
        .join('')}</ol>`;

      const sectionsHtmlParts: string[] = [];
      for (const it of itemsToRender) {
        if (it.report_code) {
          const rep = await this.reports.generateReportInTx(query, {
            offeringId: Number(dossier.offering_id),
            inChargeId: dossier.in_charge_id ? Number(dossier.in_charge_id) : null,
            reportCode: it.report_code,
            itemColumns: it.columns,
            queryOverrides: dto.parameters,
          });
          sectionsHtmlParts.push(
            `<section style="margin-top:14px;"><h4>Section ${it.seq}: ${this.reports.escapeHtml(
              it.title
            )}</h4>${this.reports.renderGeneratedReportHtml(rep)}</section>`
          );
        } else {
          sectionsHtmlParts.push(
            `<section style="margin-top:14px;"><h4>Section ${it.seq}: ${this.reports.escapeHtml(
              it.title
            )}</h4><p style="font-size:11px;">Attached Document: <strong>${this.reports.escapeHtml(
              it.file_name || 'Pending upload'
            )}</strong> ${it.notes ? `— ${this.reports.escapeHtml(it.notes)}` : ''}</p></section>`
          );
        }
      }

      const vars = {
        institute_name: instName,
        institute_code: instCode,
        report_title: `${this.reports.escapeHtml(dossier.terminology?.course_label || 'Course')} File — ${this.reports.escapeHtml(
          dossier.course_code
        )} ${this.reports.escapeHtml(dossier.course_title)}`,
        in_charge_line: this.reports.escapeHtml(dossier.in_charge_display?.formatted_header_line || ''),
        report_meta: `Template: ${this.reports.escapeHtml(dossier.template_name)} | Term: ${this.reports.escapeHtml(
          dossier.term_name
        )} (${this.reports.escapeHtml(dossier.academic_year_label)}) | Status: ${this.reports.escapeHtml(
          dossier.status
        )} (${dossier.satisfied_items_count}/${dossier.total_items_count})`,
        summary_html: sectionIndexHtml,
        content_html: sectionsHtmlParts.join(''),
        printed_timestamp: this.reports.formatIstDateTime(new Date()) || '',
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
        `print_course_file_${dto.print_type}`,
        'pdf',
        dto as any,
        pdfBuf,
        user?.userId
      );

      return {
        template_id: String(tmpl.id),
        template_name: tmpl.name,
        orientation: tmpl.orientation || 'portrait',
        print_type: dto.print_type,
        automatic_page_numbering_applied: false,
        page_numbering_notice: general.page_numbering_limitation_notice,
        export_job_id: exp.export_job_id,
        file_id: exp.file_id,
        rendered_html: renderedHtml,
        pdf_base64: pdfBuf.toString('base64'),
      };
    });
  }
}
