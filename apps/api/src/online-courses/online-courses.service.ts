import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { TenantDbService } from '../database/tenant-db.service.js';
import {
  CreateExternalEnrollmentDto,
  OnlineCoursesImportCsvDto,
  PrintOnlineCoursesDto,
  PublicLearnerLoginDto,
  PublicLearnerSignupDto,
  PublicRateOnlineCourseDto,
  PublicRecordCourseProgressDto,
  PublicUpdateLearnerProfileDto,
  PublishOnlineCourseDto,
  ResetExternalLearnerPasswordDto,
  UpdateExternalEnrollmentDto,
  UpdateOnlineCoursesSettingsDto,
  UpsertExternalLearnerDto,
  UpsertOnlineCourseDto,
  UpsertOnlineCoursesTemplateDto,
} from './dto/online-courses.dto.js';

export interface OnlineCoursesPortalSettings {
  allow_public_signup: boolean;
  require_phone_on_signup: boolean;
  auto_issue_certificate_on_completion: boolean;
  min_password_length: number;
  catalogue_headline: string;
  catalogue_subtitle: string;
}

export interface VerifiedExternalLearnerToken {
  scope: 'external_learner';
  externalLearnerId: string;
  institutionId: string;
  email: string;
  name: string;
}

const DEFAULT_PORTAL_SETTINGS: OnlineCoursesPortalSettings = {
  allow_public_signup: true,
  require_phone_on_signup: false,
  auto_issue_certificate_on_completion: true,
  min_password_length: 8,
  catalogue_headline: 'Open Online Courses & Public Certificate Programmes',
  catalogue_subtitle:
    'Explore self-paced academic and professional courses published by our faculty for external learners.',
};

@Injectable()
export class OnlineCoursesService {
  constructor(private readonly tenantDb: TenantDbService) {}

  // =========================================================================
  // SHARED UTILITIES (CSV, DATES, SLUGS, QR, AUDIT, JOBS, TEMPLATES, PDF)
  // =========================================================================

  private getJwtSecret(): string {
    return process.env.JWT_SECRET || 'campus_erp_super_secret_jwt_key_2026_dev';
  }

  formatDateDdMmYyyy(val?: string | Date | null): string {
    const d = val ? new Date(val) : new Date();
    const safe = isNaN(d.getTime()) ? new Date() : d;
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(safe);
  }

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

  slugify(text: string): string {
    return (text || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64);
  }

  buildQrSvg(targetUrl: string): string {
    let hash = 2166136261;
    for (let i = 0; i < targetUrl.length; i++) {
      hash ^= targetUrl.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const cells: string[] = [];
    const size = 9;
    const cellPx = 8;
    const pad = 8;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const isCorner =
          (r < 2 && c < 2) ||
          (r < 2 && c >= size - 2) ||
          (r >= size - 2 && c < 2);
        const bit = ((hash >>> ((r * size + c) % 28)) & 1) === 1;
        if (isCorner || bit) {
          cells.push(
            `<rect x="${pad + c * cellPx}" y="${pad + r * cellPx}" width="${cellPx - 1}" height="${cellPx - 1}" fill="#23362F" rx="1"/>`
          );
        }
      }
    }
    const dim = pad * 2 + size * cellPx;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${dim}" height="${dim}" viewBox="0 0 ${dim} ${dim}" role="img" aria-label="Course QR code"><rect width="${dim}" height="${dim}" fill="#FFFFFF" stroke="#D5DBD7"/>${cells.join('')}</svg>`;
  }

  private interpolate(template: string, vars: Record<string, string>): string {
    return (template || '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, k) => vars[k] ?? '');
  }

  buildPdfBuffer(renderedHtml: string, orientation = 'landscape'): Buffer {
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

    const rawLines = (plainText || 'Campus ERP Online Courses Document')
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

  async writeAuditLogInTx(
    query: any,
    entity: string,
    entityId: string | number | null,
    action: string,
    diff: Record<string, any> | null,
    userId?: string | number | null
  ) {
    let sanitized: Record<string, any> | null = null;
    if (diff && typeof diff === 'object') {
      sanitized = { ...diff };
      for (const key of ['password', 'password_hash', 'new_password', 'current_password', 'token']) {
        if (key in sanitized) sanitized[key] = '[REDACTED]';
      }
    }
    const uid = userId !== undefined && userId !== null && !isNaN(Number(userId)) ? Number(userId) : null;
    const eid = entityId !== undefined && entityId !== null && !isNaN(Number(entityId)) ? Number(entityId) : null;
    await query(
      `INSERT INTO audit_log (user_id, entity, entity_id, action, diff)
       VALUES ($1, $2, $3, $4, $5::jsonb)`,
      [uid, entity, eid, action, sanitized ? JSON.stringify(sanitized) : null]
    );
  }

  async resolveActorInTx(
    query: any,
    user?: any
  ): Promise<{ userId: number | null; personId: number | null; employeeId: number | null }> {
    if (!user?.userId) {
      return { userId: null, personId: null, employeeId: null };
    }
    const uid = Number(user.userId);
    const res = await query(
      `SELECT u.id AS user_id, u.person_id, e.id AS employee_id
       FROM app_user u
       LEFT JOIN employee e ON e.person_id = u.person_id
       WHERE u.id = $1
       LIMIT 1`,
      [uid]
    );
    if (res.rows.length === 0) {
      return { userId: null, personId: null, employeeId: null };
    }
    const r = res.rows[0];
    return {
      userId: Number(r.user_id),
      personId: r.person_id ? Number(r.person_id) : null,
      employeeId: r.employee_id ? Number(r.employee_id) : null,
    };
  }

  async recordExportJobInTx(
    query: any,
    reportCode: string,
    format: 'csv' | 'pdf',
    filters: Record<string, any>,
    payloadBytes: Buffer,
    userId?: number | null
  ) {
    const ext = format === 'pdf' ? 'pdf' : 'csv';
    const mime = format === 'pdf' ? 'application/pdf' : 'text/csv';
    const fileName = `online_courses_${reportCode}_${Date.now()}.${ext}`;
    const storageKey = `exports/online_courses/${fileName}`;

    const fileRes = await query(
      `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id::text`,
      [storageKey, fileName, mime, payloadBytes.byteLength, userId ?? null]
    );
    const fileId = fileRes.rows[0].id as string;

    const jobRes = await query(
      `INSERT INTO export_job (module_code, report_code, format, filters, status, file_id, created_by)
       VALUES ('online_courses', $1, $2, $3::jsonb, 'done', $4, $5)
       RETURNING id::text`,
      [reportCode, format, JSON.stringify(filters || {}), Number(fileId), userId ?? null]
    );

    return {
      export_job_id: jobRes.rows[0].id as string,
      file_id: fileId,
      file_name: fileName,
    };
  }

  async recordImportJobInTx(
    query: any,
    entity: string,
    mode: 'insert' | 'upsert',
    csv: string,
    totalRows: number,
    okRows: number,
    errors: Array<{ row: number; field?: string; message: string }>,
    userId?: number | null
  ) {
    const buf = Buffer.from(csv || '', 'utf8');
    const fileName = `import_online_courses_${entity}_${Date.now()}.csv`;
    const fileRes = await query(
      `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
       VALUES ($1, $2, 'text/csv', $3, $4)
       RETURNING id::text`,
      [`imports/online_courses/${fileName}`, fileName, buf.byteLength, userId ?? null]
    );
    const status = errors.length > 0 && okRows === 0 ? 'failed' : 'done';
    const jobRes = await query(
      `INSERT INTO import_job (module_code, entity, file_id, mode, status, total_rows, ok_rows, error_rows, errors, created_by, finished_at)
       VALUES ('online_courses', $1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, now())
       RETURNING id::text`,
      [
        entity,
        Number(fileRes.rows[0].id),
        mode,
        status,
        totalRows,
        okRows,
        errors.length,
        JSON.stringify(errors),
        userId ?? null,
      ]
    );
    return jobRes.rows[0].id as string;
  }

  async getImportJobErrorsCsv(jobId: string): Promise<string> {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT id::text, entity, status, errors
         FROM import_job
         WHERE id = $1 AND module_code = 'online_courses'`,
        [Number(jobId)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Import Job Not Found',
            code: 'IMPORT_JOB_NOT_FOUND',
            message: `Online courses import job '${jobId}' was not found.`,
          },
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

  async nextCertificateNumberInTx(query: any): Promise<string> {
    const findRes = await query(
      `SELECT id, prefix, suffix, next_number, pad_to
       FROM number_series
       WHERE purpose = 'certificate' AND name = 'Online Course Completion Certificate Series' AND is_active = true
       ORDER BY id ASC
       LIMIT 1
       FOR UPDATE`
    );

    let currentVal = 1;
    let prefix = 'OCC-';
    let suffix = '';
    let padTo = 5;

    if (findRes.rows.length === 0) {
      await query(
        `INSERT INTO number_series (purpose, name, prefix, suffix, next_number, pad_to, is_active)
         VALUES ('certificate', 'Online Course Completion Certificate Series', 'OCC-', '', 2, 5, true)
         ON CONFLICT (institution_id, purpose, name) DO UPDATE
           SET next_number = number_series.next_number + 1
         RETURNING next_number`
      );
    } else {
      const row = findRes.rows[0];
      currentVal = Number(row.next_number || 1);
      prefix = row.prefix ?? 'OCC-';
      suffix = row.suffix ?? '';
      padTo = Number(row.pad_to || 5);
      await query(`UPDATE number_series SET next_number = $1 WHERE id = $2`, [currentVal + 1, row.id]);
    }

    return `${prefix}${String(currentVal).padStart(padTo, '0')}${suffix}`;
  }

  async ensureDefaultDocTemplatesInTx(query: any, userId?: number | null) {
    const existing = await query(
      `SELECT id::text, module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_at
       FROM document_template
       WHERE module_code = 'online_courses'
       ORDER BY is_default DESC, id ASC`
    );

    const hasCert = existing.rows.some((r: any) => r.kind === 'certificate');
    const hasCatalogue = existing.rows.some((r: any) => r.kind === 'other');

    if (!hasCert) {
      await query(
        `INSERT INTO document_template (
           module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
         )
         VALUES (
           'online_courses', 'certificate', 'Public Online Course Completion Certificate',
           'A4', 'landscape',
           jsonb_build_object(
             'header_html', '<header style="text-align:center;border-bottom:3px double #23362F;padding-bottom:10px;"><h1>{{institute_name}} ({{institute_code}})</h1><h2>Certificate of Online Course Completion</h2><p style="font-size:12px;color:#5D676E;">Certificate No: {{certificate_no}} | Date: {{completion_date}}</p></header>',
             'footer_html', '<footer style="margin-top:24px;border-top:1px solid #D5DBD7;padding-top:10px;display:flex;justify-content:space-between;font-size:11px;"><span>Course Instructor: {{instructor_name}}</span><span>Online Learning Coordinator</span><span>Principal / Director</span></footer>'
           ),
           '<div style="padding:20px 14px;text-align:center;font-size:15px;line-height:1.8;"><p>This certifies that external learner <strong>{{learner_name}}</strong> ({{learner_email}}) has successfully completed the public online course <strong>{{course_title}}</strong> with <strong>{{progress_pct}}%</strong> progress and <strong>{{points}} points</strong> on {{completion_date}}.</p></div>',
           ARRAY['institute_name','institute_code','certificate_no','learner_name','learner_email','course_title','public_slug','instructor_name','progress_pct','points','completion_date'],
           true, true, $1
         )`,
        [userId ?? null]
      );
    }

    if (!hasCatalogue) {
      await query(
        `INSERT INTO document_template (
           module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
         )
         VALUES (
           'online_courses', 'other', 'Public Online Courses Catalogue & Analytics Report',
           'A4', 'portrait',
           $1::jsonb,
           '<div>{{content_html}}</div>',
           ARRAY['institute_name','institute_code','report_title','content_html','printed_date'],
           false, true, $2
         )`,
        [
          JSON.stringify({
            header_html:
              '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}})</h2><h3>{{report_title}}</h3></header>',
            footer_html:
              '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Generated by Campus ERP Online Courses (Public) | {{printed_date}}</footer>',
            portal_settings: DEFAULT_PORTAL_SETTINGS,
          }),
          userId ?? null,
        ]
      );
    }

    const refreshed = await query(
      `SELECT id::text, module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_at
       FROM document_template
       WHERE module_code = 'online_courses'
       ORDER BY is_default DESC, id ASC`
    );
    return refreshed.rows;
  }

  async getPortalSettingsInTx(query: any): Promise<OnlineCoursesPortalSettings> {
    const templates = await this.ensureDefaultDocTemplatesInTx(query);
    const otherTmpl = templates.find((t: any) => t.kind === 'other') || templates[0];
    const saved = otherTmpl?.layout?.portal_settings || {};
    return {
      allow_public_signup:
        saved.allow_public_signup !== undefined
          ? Boolean(saved.allow_public_signup)
          : DEFAULT_PORTAL_SETTINGS.allow_public_signup,
      require_phone_on_signup:
        saved.require_phone_on_signup !== undefined
          ? Boolean(saved.require_phone_on_signup)
          : DEFAULT_PORTAL_SETTINGS.require_phone_on_signup,
      auto_issue_certificate_on_completion:
        saved.auto_issue_certificate_on_completion !== undefined
          ? Boolean(saved.auto_issue_certificate_on_completion)
          : DEFAULT_PORTAL_SETTINGS.auto_issue_certificate_on_completion,
      min_password_length: Number(saved.min_password_length || DEFAULT_PORTAL_SETTINGS.min_password_length),
      catalogue_headline: saved.catalogue_headline || DEFAULT_PORTAL_SETTINGS.catalogue_headline,
      catalogue_subtitle: saved.catalogue_subtitle || DEFAULT_PORTAL_SETTINGS.catalogue_subtitle,
    };
  }

  // =========================================================================
  // EXTERNAL LEARNER TOKEN HELPERS
  // =========================================================================

  signExternalLearnerToken(learner: { id: string; email: string; name: string }): string {
    const payload: VerifiedExternalLearnerToken = {
      scope: 'external_learner',
      externalLearnerId: String(learner.id),
      institutionId: String(this.tenantDb.institutionId),
      email: learner.email,
      name: learner.name,
    };
    return jwt.sign(payload, this.getJwtSecret(), { expiresIn: '7d' });
  }

  extractLearnerTokenFromRequest(authHeader?: string, cookies?: Record<string, string>): string | null {
    if (authHeader && authHeader.startsWith('Bearer ')) {
      return authHeader.substring(7).trim();
    }
    if (cookies && cookies['campus_learner_session']) {
      return cookies['campus_learner_session'];
    }
    return null;
  }

  tryDecodeLearnerToken(authHeader?: string, cookies?: Record<string, string>): VerifiedExternalLearnerToken | null {
    const raw = this.extractLearnerTokenFromRequest(authHeader, cookies);
    if (!raw) return null;
    try {
      const decoded = jwt.verify(raw, this.getJwtSecret()) as any;
      if (decoded?.scope !== 'external_learner' || !decoded?.externalLearnerId) {
        return null;
      }
      if (String(decoded.institutionId) !== String(this.tenantDb.institutionId)) {
        return null;
      }
      return decoded as VerifiedExternalLearnerToken;
    } catch {
      return null;
    }
  }

  requireLearnerToken(authHeader?: string, cookies?: Record<string, string>): VerifiedExternalLearnerToken {
    const raw = this.extractLearnerTokenFromRequest(authHeader, cookies);
    if (!raw) {
      throw new HttpException(
        {
          title: 'Learner Authentication Required',
          code: 'LEARNER_UNAUTHORIZED',
          message: 'Please sign in to your external learner account to continue.',
        },
        HttpStatus.UNAUTHORIZED
      );
    }
    try {
      const decoded = jwt.verify(raw, this.getJwtSecret()) as any;
      if (decoded?.scope !== 'external_learner' || !decoded?.externalLearnerId) {
        throw new HttpException(
          {
            title: 'Invalid Learner Token',
            code: 'INVALID_LEARNER_TOKEN',
            message: 'This session is not a valid external learner session.',
          },
          HttpStatus.UNAUTHORIZED
        );
      }
      if (String(decoded.institutionId) !== String(this.tenantDb.institutionId)) {
        throw new HttpException(
          {
            title: 'Cross-Tenant Learner Token Rejected',
            code: 'CROSS_TENANT_ACCESS',
            message: 'External learner token belongs to a different college.',
          },
          HttpStatus.FORBIDDEN
        );
      }
      return decoded as VerifiedExternalLearnerToken;
    } catch (err: any) {
      if (err instanceof HttpException) throw err;
      throw new HttpException(
        {
          title: 'Invalid or Expired Learner Token',
          code: 'INVALID_LEARNER_TOKEN',
          message: 'Your external learner session has expired. Please log in again.',
        },
        HttpStatus.UNAUTHORIZED
      );
    }
  }

  // =========================================================================
  // 1. DASHBOARD, SETTINGS, TEMPLATES & PDF PRINT
  // =========================================================================

  async getDashboard(user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const templates = await this.ensureDefaultDocTemplatesInTx(query, actor.userId);
      const portalSettings = await this.getPortalSettingsInTx(query);

      const instRes = await query(`SELECT id::text, code, name FROM institution LIMIT 1`);
      const inst = instRes.rows[0] || { id: this.tenantDb.institutionId, code: 'CAMPUS', name: 'Campus ERP' };

      const courseKpis = await query(
        `SELECT
           COUNT(*) FILTER (WHERE visibility IN ('public', 'global'))::int AS total_courses,
           COUNT(*) FILTER (WHERE visibility IN ('public', 'global') AND is_published = true)::int AS published_courses,
           COUNT(*) FILTER (WHERE visibility IN ('public', 'global') AND is_published = false)::int AS draft_courses,
           COUNT(*) FILTER (WHERE visibility IN ('public', 'global') AND is_published = true AND self_enrol = true)::int AS self_enrol_courses,
           COUNT(*) FILTER (WHERE visibility = 'global')::int AS global_courses,
           COUNT(*) FILTER (WHERE visibility IN ('public', 'global') AND certificate_template_id IS NOT NULL)::int AS certificate_courses
         FROM lms_course`
      );

      const learnerKpis = await query(
        `SELECT
           COUNT(*)::int AS total_external_learners,
           COUNT(*) FILTER (WHERE password_hash IS NOT NULL AND password_hash <> '')::int AS learners_with_login,
           COUNT(*) FILTER (WHERE created_at >= now() - interval '30 days')::int AS new_learners_30d
         FROM external_learner`
      );

      const enrollmentKpis = await query(
        `SELECT
           COUNT(*)::int AS total_external_enrollments,
           COUNT(DISTINCT external_learner_id)::int AS active_external_learners,
           COUNT(*) FILTER (WHERE completed_at IS NOT NULL OR progress_pct >= 100)::int AS completed_enrollments,
           COUNT(*) FILTER (WHERE completed_at IS NULL AND progress_pct < 100)::int AS in_progress_enrollments,
           COALESCE(ROUND(AVG(progress_pct), 2), 0)::text AS avg_progress_pct,
           COUNT(*) FILTER (WHERE certificate_file_id IS NOT NULL)::int AS certificates_issued,
           COALESCE(SUM(points), 0)::int AS total_points_awarded
         FROM lms_enrollment
         WHERE external_learner_id IS NOT NULL`
      );

      const ratingKpi = await query(
        `SELECT COALESCE(ROUND(AVG(r.rating)::numeric, 2), 0)::text AS avg_rating
         FROM lms_rating r
         JOIN lms_course lc ON lc.id = r.lms_course_id
         WHERE lc.visibility IN ('public', 'global')`
      );

      const featuredCoursesRes = await query(
        `SELECT
           lc.id::text,
           lc.title,
           lc.description,
           lc.visibility,
           lc.public_slug,
           lc.is_published,
           lc.self_enrol,
           lc.certificate_template_id::text,
           lc.config,
           TRIM(CONCAT(p.first_name, ' ', COALESCE(p.last_name, ''))) AS owner_name,
           d.name AS department_name,
           (SELECT COUNT(*)::int FROM lms_module m WHERE m.lms_course_id = lc.id) AS units_count,
           (SELECT COUNT(*)::int FROM lms_content ct JOIN lms_module m ON m.id = ct.module_id WHERE m.lms_course_id = lc.id AND ct.approval_status = 'approved') AS contents_count,
           (SELECT COUNT(*)::int FROM lms_enrollment le WHERE le.lms_course_id = lc.id AND le.external_learner_id IS NOT NULL) AS external_learners_count,
           (SELECT COUNT(*)::int FROM lms_enrollment le WHERE le.lms_course_id = lc.id AND le.external_learner_id IS NOT NULL AND (le.completed_at IS NOT NULL OR le.progress_pct >= 100)) AS completed_count,
           (SELECT COALESCE(ROUND(AVG(rt.rating)::numeric, 2), 0)::text FROM lms_rating rt WHERE rt.lms_course_id = lc.id) AS avg_rating
         FROM lms_course lc
         JOIN employee e ON e.id = lc.owner_id
         JOIN person p ON p.id = e.person_id
         LEFT JOIN department d ON d.id = e.department_id
         WHERE lc.visibility IN ('public', 'global')
         ORDER BY lc.is_published DESC, external_learners_count DESC, lc.id DESC
         LIMIT 8`
      );

      const featuredCourses = featuredCoursesRes.rows.map((r: any) => {
        const publicUrl = r.public_slug ? `/public/courses/${r.public_slug}` : '/public/online-courses';
        return {
          ...r,
          public_url: publicUrl,
          qr_svg: this.buildQrSvg(publicUrl),
        };
      });

      const recentLearnersRes = await query(
        `SELECT
           el.id::text,
           el.name,
           el.email::text AS email,
           el.phone,
           (el.password_hash IS NOT NULL AND el.password_hash <> '') AS has_password,
           el.created_at,
           COUNT(le.id)::int AS enrollments_count,
           COUNT(le.id) FILTER (WHERE le.completed_at IS NOT NULL OR le.progress_pct >= 100)::int AS completed_count
         FROM external_learner el
         LEFT JOIN lms_enrollment le ON le.external_learner_id = el.id
         GROUP BY el.id
         ORDER BY el.created_at DESC, el.id DESC
         LIMIT 8`
      );

      const recentEnrollmentsRes = await query(
        `SELECT
           le.id::text,
           le.lms_course_id::text,
           le.external_learner_id::text,
           le.progress_pct::text,
           le.points,
           le.completed_at,
           le.certificate_file_id::text,
           el.name AS learner_name,
           el.email::text AS learner_email,
           lc.title AS course_title,
           lc.public_slug,
           lc.visibility
         FROM lms_enrollment le
         JOIN external_learner el ON el.id = le.external_learner_id
         JOIN lms_course lc ON lc.id = le.lms_course_id
         ORDER BY le.id DESC
         LIMIT 8`
      );

      const employeesRes = await query(
        `SELECT e.id::text, e.employee_code, TRIM(CONCAT(p.first_name, ' ', COALESCE(p.last_name, ''))) AS name, p.email::text AS email, d.name AS department_name
         FROM employee e
         JOIN person p ON p.id = e.person_id
         LEFT JOIN department d ON d.id = e.department_id
         ORDER BY p.first_name ASC
         LIMIT 100`
      );

      const offeringsRes = await query(
        `SELECT co.id::text, c.code AS course_code, c.title AS course_title, t.name AS term_name
         FROM course_offering co
         JOIN course c ON c.id = co.course_id
         LEFT JOIN term t ON t.id = co.term_id
         ORDER BY co.id DESC
         LIMIT 100`
      );

      const instituteCoursesRes = await query(
        `SELECT id::text, title, visibility, is_published
         FROM lms_course
         WHERE visibility = 'institute'
         ORDER BY id DESC
         LIMIT 50`
      );

      const departmentsRes = await query(
        `SELECT id::text, code, name FROM department ORDER BY name ASC`
      );

      return {
        institution: inst,
        public_catalogue_url: '/public/online-courses',
        kpis: {
          ...courseKpis.rows[0],
          ...learnerKpis.rows[0],
          ...enrollmentKpis.rows[0],
          avg_rating: ratingKpi.rows[0]?.avg_rating || '0',
        },
        portal_settings: portalSettings,
        featured_courses: featuredCourses,
        recent_learners: recentLearnersRes.rows,
        recent_enrollments: recentEnrollmentsRes.rows,
        templates,
        lookups: {
          employees: employeesRes.rows,
          offerings: offeringsRes.rows,
          institute_courses: instituteCoursesRes.rows,
          departments: departmentsRes.rows,
          certificate_templates: templates.filter((t: any) => t.kind === 'certificate'),
        },
      };
    });
  }

  async getSettings() {
    return this.tenantDb.execute(async ({ query }) => {
      return this.getPortalSettingsInTx(query);
    });
  }

  async updateSettings(dto: UpdateOnlineCoursesSettingsDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const templates = await this.ensureDefaultDocTemplatesInTx(query, actor.userId);
      const current = await this.getPortalSettingsInTx(query);

      const nextSettings: OnlineCoursesPortalSettings = {
        allow_public_signup:
          dto.allow_public_signup !== undefined ? dto.allow_public_signup : current.allow_public_signup,
        require_phone_on_signup:
          dto.require_phone_on_signup !== undefined ? dto.require_phone_on_signup : current.require_phone_on_signup,
        auto_issue_certificate_on_completion:
          dto.auto_issue_certificate_on_completion !== undefined
            ? dto.auto_issue_certificate_on_completion
            : current.auto_issue_certificate_on_completion,
        min_password_length:
          dto.min_password_length !== undefined ? Number(dto.min_password_length) : current.min_password_length,
        catalogue_headline:
          dto.catalogue_headline !== undefined ? dto.catalogue_headline.trim() : current.catalogue_headline,
        catalogue_subtitle:
          dto.catalogue_subtitle !== undefined ? dto.catalogue_subtitle.trim() : current.catalogue_subtitle,
      };

      const otherTmpl = templates.find((t: any) => t.kind === 'other') || templates[0];
      const nextLayout = { ...(otherTmpl?.layout || {}), portal_settings: nextSettings };

      await query(`UPDATE document_template SET layout = $1::jsonb WHERE id = $2`, [
        JSON.stringify(nextLayout),
        Number(otherTmpl.id),
      ]);

      await this.writeAuditLogInTx(
        query,
        'online_courses.settings',
        otherTmpl.id,
        'CONFIGURE',
        nextSettings,
        actor.userId
      );

      return nextSettings;
    });
  }

  async listTemplates(user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const data = await this.ensureDefaultDocTemplatesInTx(query, actor.userId);
      return { data, total: data.length };
    });
  }

  async upsertTemplate(dto: UpsertOnlineCoursesTemplateDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      await this.ensureDefaultDocTemplatesInTx(query, actor.userId);

      const portalSettings = await this.getPortalSettingsInTx(query);
      const layoutObj: Record<string, any> = {
        header_html:
          dto.header_html ??
          '<header style="text-align:center;border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}})</h2></header>',
        footer_html:
          dto.footer_html ??
          '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:11px;text-align:center;">Campus ERP Online Courses</footer>',
      };
      if (dto.kind === 'other') {
        layoutObj.portal_settings = portalSettings;
      }

      const params =
        dto.kind === 'certificate'
          ? [
              'institute_name',
              'institute_code',
              'certificate_no',
              'learner_name',
              'learner_email',
              'course_title',
              'public_slug',
              'instructor_name',
              'progress_pct',
              'points',
              'completion_date',
            ]
          : ['institute_name', 'institute_code', 'report_title', 'content_html', 'printed_date'];

      let savedId: string;
      if (dto.id) {
        const check = await query(
          `SELECT id, layout FROM document_template WHERE id = $1 AND module_code = 'online_courses'`,
          [Number(dto.id)]
        );
        if (check.rows.length === 0) {
          throw new HttpException(
            {
              title: 'Template Not Found',
              code: 'TEMPLATE_NOT_FOUND',
              message: `Online courses document_template '${dto.id}' was not found.`,
            },
            HttpStatus.NOT_FOUND
          );
        }
        const mergedLayout = {
          ...(check.rows[0].layout || {}),
          ...(dto.header_html !== undefined ? { header_html: dto.header_html } : {}),
          ...(dto.footer_html !== undefined ? { footer_html: dto.footer_html } : {}),
        };
        if (dto.is_default) {
          await query(
            `UPDATE document_template SET is_default = false WHERE module_code = 'online_courses' AND kind = $1`,
            [dto.kind]
          );
        }
        const upd = await query(
          `UPDATE document_template
           SET name = $1,
               page_size = COALESCE($2, page_size),
               orientation = COALESCE($3, orientation),
               layout = $4::jsonb,
               body_html = COALESCE($5, body_html),
               is_default = COALESCE($6, is_default)
           WHERE id = $7
           RETURNING id::text`,
          [
            dto.name.trim(),
            dto.page_size || null,
            dto.orientation || null,
            JSON.stringify(mergedLayout),
            dto.body_html ?? null,
            dto.is_default ?? null,
            Number(dto.id),
          ]
        );
        savedId = upd.rows[0].id;
      } else {
        if (dto.is_default) {
          await query(
            `UPDATE document_template SET is_default = false WHERE module_code = 'online_courses' AND kind = $1`,
            [dto.kind]
          );
        }
        const ins = await query(
          `INSERT INTO document_template (
             module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
           )
           VALUES ('online_courses', $1, $2, $3, $4, $5::jsonb, $6, $7, $8, true, $9)
           RETURNING id::text`,
          [
            dto.kind,
            dto.name.trim(),
            dto.page_size || 'A4',
            dto.orientation || (dto.kind === 'certificate' ? 'landscape' : 'portrait'),
            JSON.stringify(layoutObj),
            dto.body_html ||
              '<div><p>Certificate awarded to <strong>{{learner_name}}</strong> for completing <strong>{{course_title}}</strong>.</p></div>',
            params,
            dto.is_default ?? true,
            actor.userId ?? null,
          ]
        );
        savedId = ins.rows[0].id;
      }

      await this.writeAuditLogInTx(
        query,
        'online_courses.document_template',
        savedId,
        dto.id ? 'UPDATE' : 'CREATE',
        { kind: dto.kind, name: dto.name },
        actor.userId
      );

      const res = await query(
        `SELECT id::text, module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_at
         FROM document_template
         WHERE id = $1`,
        [Number(savedId)]
      );
      return res.rows[0];
    });
  }

  async issueCertificateInTx(
    query: any,
    enrollmentId: number,
    templateIdOverride?: number | null,
    actorUserId?: number | null
  ) {
    const templates = await this.ensureDefaultDocTemplatesInTx(query, actorUserId);
    const enrRes = await query(
      `SELECT
         le.id::text,
         le.lms_course_id::text,
         le.external_learner_id::text,
         le.progress_pct::text,
         le.points,
         le.completed_at,
         le.certificate_file_id::text,
         el.name AS learner_name,
         el.email::text AS learner_email,
         lc.title AS course_title,
         lc.public_slug,
         lc.certificate_template_id::text AS course_template_id,
         TRIM(CONCAT(p.first_name, ' ', COALESCE(p.last_name, ''))) AS instructor_name
       FROM lms_enrollment le
       JOIN external_learner el ON el.id = le.external_learner_id
       JOIN lms_course lc ON lc.id = le.lms_course_id
       JOIN employee e ON e.id = lc.owner_id
       JOIN person p ON p.id = e.person_id
       WHERE le.id = $1`,
      [enrollmentId]
    );

    if (enrRes.rows.length === 0) {
      throw new HttpException(
        {
          title: 'Enrollment Not Found',
          code: 'ENROLLMENT_NOT_FOUND',
          message: `External learner enrollment '${enrollmentId}' was not found.`,
        },
        HttpStatus.NOT_FOUND
      );
    }

    const enr = enrRes.rows[0];
    if (!enr.completed_at && Number(enr.progress_pct) < 100) {
      throw new HttpException(
        {
          title: 'Course Not Yet Completed',
          code: 'COURSE_NOT_COMPLETED',
          message: 'Learner must reach 100% completion before a completion certificate can be issued.',
        },
        HttpStatus.BAD_REQUEST
      );
    }

    const instRes = await query(`SELECT code, name FROM institution LIMIT 1`);
    const inst = instRes.rows[0] || { code: 'CAMPUS', name: 'Campus ERP' };

    let chosenTemplate: any = null;
    const requestedTid = templateIdOverride || (enr.course_template_id ? Number(enr.course_template_id) : null);
    if (requestedTid) {
      const tRes = await query(`SELECT * FROM document_template WHERE id = $1`, [requestedTid]);
      chosenTemplate = tRes.rows[0] || null;
    }
    if (!chosenTemplate) {
      chosenTemplate =
        templates.find((t: any) => t.kind === 'certificate' && t.is_default) ||
        templates.find((t: any) => t.kind === 'certificate') ||
        templates[0];
    }

    const certNo = await this.nextCertificateNumberInTx(query);
    const vars: Record<string, string> = {
      institute_name: inst.name,
      institute_code: inst.code,
      certificate_no: certNo,
      learner_name: enr.learner_name,
      learner_email: enr.learner_email,
      course_title: enr.course_title,
      public_slug: enr.public_slug || '',
      instructor_name: enr.instructor_name || 'Faculty Coordinator',
      progress_pct: Number(enr.progress_pct).toFixed(2),
      points: String(enr.points ?? 0),
      completion_date: this.formatDateDdMmYyyy(enr.completed_at || new Date()),
    };

    const headerHtml = this.interpolate(chosenTemplate?.layout?.header_html || '', vars);
    const bodyHtml = this.interpolate(chosenTemplate?.body_html || '', vars);
    const footerHtml = this.interpolate(chosenTemplate?.layout?.footer_html || '', vars);
    const renderedHtml = `<article class="campus-erp-certificate">${headerHtml}${bodyHtml}${footerHtml}</article>`;
    const orientation = chosenTemplate?.orientation || 'landscape';
    const pdfBuffer = this.buildPdfBuffer(renderedHtml, orientation);

    const jobInfo = await this.recordExportJobInTx(
      query,
      `certificate_${enr.id}`,
      'pdf',
      { enrollment_id: enr.id, certificate_no: certNo, template_id: String(chosenTemplate.id) },
      pdfBuffer,
      actorUserId ?? null
    );

    await query(
      `UPDATE lms_enrollment
       SET certificate_file_id = $1,
           completed_at = COALESCE(completed_at, now())
       WHERE id = $2`,
      [Number(jobInfo.file_id), enrollmentId]
    );

    return {
      enrollment_id: String(enrollmentId),
      certificate_no: certNo,
      template_id: String(chosenTemplate.id),
      template_name: chosenTemplate.name,
      orientation,
      page_size: chosenTemplate.page_size || 'A4',
      file_id: jobInfo.file_id,
      export_job_id: jobInfo.export_job_id,
      rendered_html: renderedHtml,
      pdf_base64: pdfBuffer.toString('base64'),
    };
  }

  async printDocument(dto: PrintOnlineCoursesDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const templates = await this.ensureDefaultDocTemplatesInTx(query, actor.userId);

      if (dto.print_type === 'certificate') {
        if (!dto.enrollment_id) {
          throw new HttpException(
            {
              title: 'Enrollment Required',
              code: 'ENROLLMENT_ID_REQUIRED',
              message: 'enrollment_id is required when printing a completion certificate.',
            },
            HttpStatus.BAD_REQUEST
          );
        }
        const cert = await this.issueCertificateInTx(
          query,
          Number(dto.enrollment_id),
          dto.template_id ? Number(dto.template_id) : null,
          actor.userId
        );
        await this.writeAuditLogInTx(
          query,
          'online_courses.certificate',
          dto.enrollment_id,
          'PRINT_CERTIFICATE',
          { certificate_no: cert.certificate_no, file_id: cert.file_id },
          actor.userId
        );
        return cert;
      }

      const instRes = await query(`SELECT code, name FROM institution LIMIT 1`);
      const inst = instRes.rows[0] || { code: 'CAMPUS', name: 'Campus ERP' };

      let chosenTemplate = dto.template_id
        ? templates.find((t: any) => String(t.id) === String(dto.template_id))
        : null;
      if (!chosenTemplate) {
        chosenTemplate = templates.find((t: any) => t.kind === 'other') || templates[0];
      }

      let reportTitle = 'Public Online Courses Catalogue & Enrollment Summary';
      let contentHtml = '';

      if (dto.print_type === 'course_poster' && dto.lms_course_id) {
        const cRes = await query(
          `SELECT lc.id::text, lc.title, lc.description, lc.public_slug, lc.visibility, lc.self_enrol,
                  TRIM(CONCAT(p.first_name, ' ', COALESCE(p.last_name, ''))) AS owner_name
           FROM lms_course lc
           JOIN employee e ON e.id = lc.owner_id
           JOIN person p ON p.id = e.person_id
           WHERE lc.id = $1`,
          [Number(dto.lms_course_id)]
        );
        if (cRes.rows.length === 0) {
          throw new HttpException(
            { title: 'Course Not Found', code: 'COURSE_NOT_FOUND', message: 'Course not found.' },
            HttpStatus.NOT_FOUND
          );
        }
        const c = cRes.rows[0];
        reportTitle = `Public Online Course Poster: ${c.title}`;
        const url = `/public/courses/${c.public_slug || c.id}`;
        contentHtml = `<section><h4>${c.title}</h4><p>${c.description || ''}</p><p>Instructor: ${c.owner_name} | Visibility: ${c.visibility} | Public URL: ${url}</p></section>`;
      } else {
        const coursesRes = await query(
          `SELECT lc.title, lc.visibility, lc.public_slug, lc.is_published, lc.self_enrol,
                  (SELECT COUNT(*)::int FROM lms_enrollment le WHERE le.lms_course_id = lc.id AND le.external_learner_id IS NOT NULL) AS learners_count
           FROM lms_course lc
           WHERE lc.visibility IN ('public', 'global')
           ORDER BY lc.is_published DESC, lc.title ASC`
        );
        const rowsHtml = coursesRes.rows
          .map(
            (r: any) =>
              `<tr><td>${r.title}</td><td>${r.visibility}</td><td>${r.public_slug || '-'}</td><td>${
                r.is_published ? 'Published' : 'Draft'
              }</td><td>${r.learners_count}</td></tr>`
          )
          .join('');
        contentHtml = `<table><thead><tr><th>Course Title</th><th>Visibility</th><th>Public Slug</th><th>Status</th><th>External Learners</th></tr></thead><tbody>${rowsHtml}</tbody></table>`;
      }

      const vars: Record<string, string> = {
        institute_name: inst.name,
        institute_code: inst.code,
        report_title: reportTitle,
        content_html: contentHtml,
        printed_date: this.formatDateDdMmYyyy(new Date()),
      };

      const headerHtml = this.interpolate(chosenTemplate?.layout?.header_html || '', vars);
      const bodyHtml = this.interpolate(chosenTemplate?.body_html || '<div>{{content_html}}</div>', vars);
      const footerHtml = this.interpolate(chosenTemplate?.layout?.footer_html || '', vars);
      const renderedHtml = `<article class="campus-erp-online-courses-report">${headerHtml}${bodyHtml}${footerHtml}</article>`;
      const orientation = chosenTemplate?.orientation || 'portrait';
      const pdfBuffer = this.buildPdfBuffer(renderedHtml, orientation);

      const jobInfo = await this.recordExportJobInTx(
        query,
        dto.print_type,
        'pdf',
        { print_type: dto.print_type, lms_course_id: dto.lms_course_id || null },
        pdfBuffer,
        actor.userId
      );

      await this.writeAuditLogInTx(
        query,
        'online_courses.print',
        dto.lms_course_id ? Number(dto.lms_course_id) : null,
        'PRINT_PDF',
        { print_type: dto.print_type, export_job_id: jobInfo.export_job_id },
        actor.userId
      );

      return {
        print_type: dto.print_type,
        template_id: String(chosenTemplate.id),
        template_name: chosenTemplate.name,
        orientation,
        page_size: chosenTemplate.page_size || 'A4',
        file_id: jobInfo.file_id,
        export_job_id: jobInfo.export_job_id,
        rendered_html: renderedHtml,
        pdf_base64: pdfBuffer.toString('base64'),
      };
    });
  }

  // =========================================================================
  // 2. CREATE COURSES / MANAGE PUBLIC & GLOBAL COURSES (lms_course)
  // =========================================================================

  private buildCourseFilters(q: Record<string, any>) {
    const where: string[] = [];
    const params: any[] = [];

    if (q.include_institute === 'true' || q.include_institute === true) {
      if (q.visibility && q.visibility !== 'all') {
        params.push(q.visibility);
        where.push(`lc.visibility = $${params.length}`);
      }
    } else if (q.visibility && q.visibility !== 'all') {
      params.push(q.visibility);
      where.push(`lc.visibility = $${params.length}`);
    } else {
      where.push(`lc.visibility IN ('public', 'global')`);
    }

    if (q.is_published !== undefined && q.is_published !== '' && q.is_published !== 'all') {
      params.push(q.is_published === 'true' || q.is_published === true);
      where.push(`lc.is_published = $${params.length}`);
    }

    if (q.self_enrol !== undefined && q.self_enrol !== '' && q.self_enrol !== 'all') {
      params.push(q.self_enrol === 'true' || q.self_enrol === true);
      where.push(`lc.self_enrol = $${params.length}`);
    }

    if (q.owner_id && q.owner_id !== 'all') {
      params.push(Number(q.owner_id));
      where.push(`lc.owner_id = $${params.length}`);
    }

    if (q.department_id && q.department_id !== 'all') {
      params.push(Number(q.department_id));
      where.push(`e.department_id = $${params.length}`);
    }

    if (q.category && q.category !== 'all') {
      params.push(String(q.category).toLowerCase());
      where.push(`LOWER(COALESCE(lc.config->>'category', '')) = $${params.length}`);
    }

    if (q.search && String(q.search).trim()) {
      params.push(`%${String(q.search).trim()}%`);
      const idx = params.length;
      where.push(
        `(lc.title ILIKE $${idx} OR COALESCE(lc.description, '') ILIKE $${idx} OR COALESCE(lc.public_slug, '') ILIKE $${idx} OR TRIM(CONCAT(p.first_name, ' ', COALESCE(p.last_name, ''))) ILIKE $${idx})`
      );
    }

    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    return { whereSql, params };
  }

  async listCourses(q: Record<string, any>) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const { whereSql, params } = this.buildCourseFilters(q);

      const countRes = await query(
        `SELECT COUNT(*)::int AS cnt
         FROM lms_course lc
         JOIN employee e ON e.id = lc.owner_id
         JOIN person p ON p.id = e.person_id
         ${whereSql}`,
        params
      );
      const total = countRes.rows[0]?.cnt || 0;

      const sortMap: Record<string, string> = {
        title: 'lc.title ASC',
        learners_count: 'external_learners_count DESC, lc.id DESC',
        completed_count: 'completed_count DESC, lc.id DESC',
        rating: 'avg_rating DESC, lc.id DESC',
        newest: 'lc.id DESC',
      };
      const orderBy = sortMap[String(q.sort || 'newest')] || 'lc.id DESC';

      const dataParams = [...params, limit, offset];
      const rowsRes = await query(
        `SELECT
           lc.id::text,
           lc.offering_id::text,
           lc.title,
           lc.description,
           lc.owner_id::text,
           lc.is_published,
           lc.visibility,
           lc.public_slug,
           lc.self_enrol,
           lc.certificate_template_id::text,
           lc.config,
           TRIM(CONCAT(p.first_name, ' ', COALESCE(p.last_name, ''))) AS owner_name,
           p.email::text AS owner_email,
           d.id::text AS department_id,
           d.name AS department_name,
           c.code AS academic_course_code,
           c.title AS academic_course_title,
           dt.name AS certificate_template_name,
           (SELECT COUNT(*)::int FROM lms_module m WHERE m.lms_course_id = lc.id) AS units_count,
           (SELECT COUNT(*)::int FROM lms_content ct JOIN lms_module m ON m.id = ct.module_id WHERE m.lms_course_id = lc.id AND ct.approval_status = 'approved') AS contents_count,
           (SELECT COUNT(*)::int FROM lms_enrollment le WHERE le.lms_course_id = lc.id AND le.external_learner_id IS NOT NULL) AS external_learners_count,
           (SELECT COUNT(*)::int FROM lms_enrollment le WHERE le.lms_course_id = lc.id AND le.external_learner_id IS NOT NULL AND (le.completed_at IS NOT NULL OR le.progress_pct >= 100)) AS completed_count,
           (SELECT COUNT(*)::int FROM lms_enrollment le WHERE le.lms_course_id = lc.id AND le.external_learner_id IS NOT NULL AND le.certificate_file_id IS NOT NULL) AS certificates_count,
           (SELECT COALESCE(ROUND(AVG(rt.rating)::numeric, 2), 0)::text FROM lms_rating rt WHERE rt.lms_course_id = lc.id) AS avg_rating
         FROM lms_course lc
         JOIN employee e ON e.id = lc.owner_id
         JOIN person p ON p.id = e.person_id
         LEFT JOIN department d ON d.id = e.department_id
         LEFT JOIN course_offering co ON co.id = lc.offering_id
         LEFT JOIN course c ON c.id = co.course_id
         LEFT JOIN document_template dt ON dt.id = lc.certificate_template_id
         ${whereSql}
         ORDER BY ${orderBy}
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        dataParams
      );

      const data = rowsRes.rows.map((r: any) => {
        const publicUrl = r.public_slug ? `/public/courses/${r.public_slug}` : '/public/online-courses';
        return {
          ...r,
          public_url: publicUrl,
          qr_svg: this.buildQrSvg(publicUrl),
        };
      });

      return { data, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
    });
  }

  async getCourse(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT
           lc.id::text,
           lc.offering_id::text,
           lc.title,
           lc.description,
           lc.owner_id::text,
           lc.is_published,
           lc.visibility,
           lc.public_slug,
           lc.self_enrol,
           lc.certificate_template_id::text,
           lc.config,
           TRIM(CONCAT(p.first_name, ' ', COALESCE(p.last_name, ''))) AS owner_name,
           p.email::text AS owner_email,
           d.name AS department_name,
           dt.name AS certificate_template_name
         FROM lms_course lc
         JOIN employee e ON e.id = lc.owner_id
         JOIN person p ON p.id = e.person_id
         LEFT JOIN department d ON d.id = e.department_id
         LEFT JOIN document_template dt ON dt.id = lc.certificate_template_id
         WHERE lc.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Online Course Not Found',
            code: 'COURSE_NOT_FOUND',
            message: `Online course '${id}' was not found.`,
          },
          HttpStatus.NOT_FOUND
        );
      }
      const course: Record<string, any> = res.rows[0];
      const modsRes = await query(
        `SELECT id::text, lms_course_id::text, seq, title
         FROM lms_module
         WHERE lms_course_id = $1
         ORDER BY seq ASC, id ASC`,
        [Number(id)]
      );
      const contentsRes = await query(
        `SELECT ct.id::text, ct.module_id::text, ct.seq, ct.kind, ct.title, ct.url, ct.approval_status
         FROM lms_content ct
         JOIN lms_module m ON m.id = ct.module_id
         WHERE m.lms_course_id = $1
         ORDER BY m.seq ASC, ct.seq ASC, ct.id ASC`,
        [Number(id)]
      );
      const enrollmentsRes = await query(
        `SELECT
           le.id::text,
           le.external_learner_id::text,
           le.progress_pct::text,
           le.points,
           le.completed_at,
           le.certificate_file_id::text,
           el.name AS learner_name,
           el.email::text AS learner_email,
           el.phone AS learner_phone
         FROM lms_enrollment le
         JOIN external_learner el ON el.id = le.external_learner_id
         WHERE le.lms_course_id = $1
         ORDER BY le.id DESC`,
        [Number(id)]
      );

      const modules = modsRes.rows.map((m: any) => ({
        ...m,
        contents: contentsRes.rows.filter((c: any) => c.module_id === m.id),
      }));

      const publicUrl = course.public_slug ? `/public/courses/${course.public_slug}` : '/public/online-courses';
      return {
        ...(course as Record<string, any>),
        public_url: publicUrl,
        qr_svg: this.buildQrSvg(publicUrl),
        modules,
        external_enrollments: enrollmentsRes.rows,
        external_learners_count: enrollmentsRes.rows.length,
      } as Record<string, any>;
    });
  }

  async getCourseQr(id: string) {
    const course = await this.getCourse(id);
    return {
      course_id: course.id,
      title: course.title,
      public_slug: course.public_slug,
      public_url: course.public_url,
      catalogue_url: '/public/online-courses',
      qr_svg: course.qr_svg,
    };
  }

  private async generateUniqueSlugInTx(query: any, desiredRaw: string | null | undefined, title: string, excludeCourseId?: number) {
    const instRes = await query(`SELECT code FROM institution LIMIT 1`);
    const instPrefix = this.slugify(instRes.rows[0]?.code || 'campus');

    let candidate = desiredRaw && desiredRaw.trim() ? this.slugify(desiredRaw.trim()) : '';
    if (!candidate) {
      const base = this.slugify(title) || 'online-course';
      candidate = `${instPrefix}-${base}`;
    }

    const dupCheck = await query(
      `SELECT id FROM lms_course WHERE public_slug = $1 ${excludeCourseId ? 'AND id <> $2' : ''} LIMIT 1`,
      excludeCourseId ? [candidate, excludeCourseId] : [candidate]
    );

    if (dupCheck.rows.length > 0) {
      if (desiredRaw && desiredRaw.trim()) {
        throw new HttpException(
          {
            title: 'Duplicate Public Slug',
            code: 'DUPLICATE_PUBLIC_SLUG',
            message: `Public course slug '${candidate}' is already in use.`,
          },
          HttpStatus.CONFLICT
        );
      }
      candidate = `${candidate}-${Date.now().toString(36).slice(-4)}`;
    }
    return candidate;
  }

  private async resolveOwnerEmployeeIdInTx(query: any, requestedOwnerId: string | number | null | undefined, actorEmpId: number | null): Promise<number> {
    if (requestedOwnerId) {
      const empCheck = await query(`SELECT id FROM employee WHERE id = $1`, [Number(requestedOwnerId)]);
      if (empCheck.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Invalid Course Owner',
            code: 'OWNER_NOT_FOUND',
            message: `Employee '${requestedOwnerId}' was not found in this institution.`,
          },
          HttpStatus.BAD_REQUEST
        );
      }
      return Number(empCheck.rows[0].id);
    }
    if (actorEmpId) return actorEmpId;
    const fallback = await query(`SELECT id FROM employee ORDER BY id ASC LIMIT 1`);
    if (fallback.rows.length === 0) {
      throw new HttpException(
        {
          title: 'Course Owner Required',
          code: 'OWNER_REQUIRED',
          message: 'At least one employee record is required to own an online course.',
        },
        HttpStatus.BAD_REQUEST
      );
    }
    return Number(fallback.rows[0].id);
  }

  async upsertCourse(dto: UpsertOnlineCourseDto, user?: any, id?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const templates = await this.ensureDefaultDocTemplatesInTx(query, actor.userId);
      const defaultCertTmpl = templates.find((t: any) => t.kind === 'certificate');

      const targetId = id ? Number(id) : dto.promote_from_course_id ? Number(dto.promote_from_course_id) : null;
      const visibility = dto.visibility === 'global' ? 'global' : 'public';

      try {
        let courseId: number;

        if (targetId) {
          const existingRes = await query(`SELECT * FROM lms_course WHERE id = $1`, [targetId]);
          if (existingRes.rows.length === 0) {
            throw new HttpException(
              {
                title: 'Online Course Not Found',
                code: 'COURSE_NOT_FOUND',
                message: `Online course '${targetId}' was not found.`,
              },
              HttpStatus.NOT_FOUND
            );
          }
          const ex = existingRes.rows[0];
          const nextTitle = dto.title ? dto.title.trim() : ex.title;
          const nextSlug = await this.generateUniqueSlugInTx(
            query,
            dto.public_slug !== undefined ? dto.public_slug : ex.public_slug,
            nextTitle,
            targetId
          );
          const ownerId =
            dto.owner_id !== undefined && dto.owner_id !== null && dto.owner_id !== ''
              ? await this.resolveOwnerEmployeeIdInTx(query, dto.owner_id, actor.employeeId)
              : Number(ex.owner_id);

          const mergedConfig = { ...(ex.config || {}), ...(dto.config || {}) };
          const certTemplateId =
            dto.certificate_template_id !== undefined
              ? dto.certificate_template_id
                ? Number(dto.certificate_template_id)
                : null
              : ex.certificate_template_id
              ? Number(ex.certificate_template_id)
              : defaultCertTmpl
              ? Number(defaultCertTmpl.id)
              : null;

          await query(
            `UPDATE lms_course
             SET title = $1,
                 description = $2,
                 offering_id = $3,
                 owner_id = $4,
                 visibility = $5,
                 public_slug = $6,
                 self_enrol = $7,
                 is_published = $8,
                 certificate_template_id = $9,
                 config = $10::jsonb
             WHERE id = $11`,
            [
              nextTitle,
              dto.description !== undefined ? dto.description : ex.description,
              dto.offering_id !== undefined ? (dto.offering_id ? Number(dto.offering_id) : null) : ex.offering_id,
              ownerId,
              dto.visibility || (ex.visibility === 'global' ? 'global' : 'public'),
              nextSlug,
              dto.self_enrol !== undefined ? Boolean(dto.self_enrol) : Boolean(ex.self_enrol),
              dto.is_published !== undefined ? Boolean(dto.is_published) : Boolean(ex.is_published),
              certTemplateId,
              JSON.stringify(mergedConfig),
              targetId,
            ]
          );
          courseId = targetId;

          await this.writeAuditLogInTx(
            query,
            'online_courses.lms_course',
            courseId,
            dto.promote_from_course_id && !id ? 'PROMOTE_PUBLIC' : 'UPDATE',
            { title: nextTitle, visibility, public_slug: nextSlug },
            actor.userId
          );
        } else {
          const ownerId = await this.resolveOwnerEmployeeIdInTx(query, dto.owner_id, actor.employeeId);
          const slug = await this.generateUniqueSlugInTx(query, dto.public_slug, dto.title);
          const certTemplateId = dto.certificate_template_id
            ? Number(dto.certificate_template_id)
            : defaultCertTmpl
            ? Number(defaultCertTmpl.id)
            : null;

          const ins = await query(
            `INSERT INTO lms_course (
               offering_id, title, description, owner_id, is_published, visibility, public_slug, self_enrol, certificate_template_id, config
             )
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb)
             RETURNING id`,
            [
              dto.offering_id ? Number(dto.offering_id) : null,
              dto.title.trim(),
              dto.description ?? null,
              ownerId,
              dto.is_published ?? false,
              visibility,
              slug,
              dto.self_enrol ?? true,
              certTemplateId,
              JSON.stringify(dto.config || {}),
            ]
          );
          courseId = Number(ins.rows[0].id);

          if (Array.isArray(dto.starter_units) && dto.starter_units.length > 0) {
            const hasLmsApproversRes = await query(
              `SELECT EXISTS (
                 SELECT 1 FROM approver_assignment WHERE module_code = 'lms' AND is_active = true
               ) AS has_approvers`
            );
            const hasLmsApprovers = Boolean(hasLmsApproversRes.rows[0]?.has_approvers);

            for (let uIdx = 0; uIdx < dto.starter_units.length; uIdx++) {
              const unit = dto.starter_units[uIdx];
              if (!unit?.title?.trim()) continue;
              const modIns = await query(
                `INSERT INTO lms_module (lms_course_id, seq, title)
                 VALUES ($1, $2, $3)
                 RETURNING id`,
                [courseId, uIdx + 1, unit.title.trim()]
              );
              const modId = Number(modIns.rows[0].id);
              const lessons = Array.isArray(unit.lessons) ? unit.lessons : [];
              for (let lIdx = 0; lIdx < lessons.length; lIdx++) {
                const les = lessons[lIdx];
                if (!les?.title?.trim()) continue;
                const rawKind = (les.kind || 'link').toLowerCase();
                const kind = rawKind === 'url' ? 'link' : rawKind === 'file' ? 'document' : rawKind;
                const urlVal = les.url || 'https://campus-erp.edu.in/open-learning/resource';
                const initStatus = hasLmsApprovers ? 'pending' : 'approved';
                const ctIns = await query(
                  `INSERT INTO lms_content (module_id, seq, kind, title, url, approval_status)
                   VALUES ($1, $2, $3, $4, $5, $6)
                   RETURNING id`,
                  [modId, lIdx + 1, kind, les.title.trim(), urlVal, initStatus]
                );
                if (hasLmsApprovers) {
                  await query(
                    `INSERT INTO lms_content_review (content_id, reviewer_id, decision, remarks)
                     VALUES ($1, $2, 'approved', 'Auto-approved starter lesson on public course creation')`,
                    [Number(ctIns.rows[0].id), ownerId]
                  );
                  await query(`UPDATE lms_content SET approval_status = 'approved' WHERE id = $1`, [
                    Number(ctIns.rows[0].id),
                  ]);
                }
              }
            }
          }

          await this.writeAuditLogInTx(
            query,
            'online_courses.lms_course',
            courseId,
            'CREATE',
            { title: dto.title.trim(), visibility, public_slug: slug },
            actor.userId
          );
        }

        return courseId;
      } catch (err: any) {
        if (err instanceof HttpException) throw err;
        if (err?.code === '23505' && String(err?.constraint || '').includes('public_slug')) {
          throw new HttpException(
            {
              title: 'Duplicate Public Slug',
              code: 'DUPLICATE_PUBLIC_SLUG',
              message: `Public course slug '${dto.public_slug}' is already taken.`,
            },
            HttpStatus.CONFLICT
          );
        }
        throw err;
      }
    }).then((courseId) => this.getCourse(String(courseId)));
  }

  async publishCourse(id: string, dto: PublishOnlineCourseDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const exRes = await query(`SELECT * FROM lms_course WHERE id = $1`, [Number(id)]);
      if (exRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Online Course Not Found', code: 'COURSE_NOT_FOUND', message: `Course '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const ex = exRes.rows[0];
      const nextVis = dto.visibility || (ex.visibility === 'global' ? 'global' : 'public');
      const nextSlug = ex.public_slug || (await this.generateUniqueSlugInTx(query, null, ex.title, Number(id)));

      await query(
        `UPDATE lms_course
         SET is_published = $1,
             self_enrol = COALESCE($2, self_enrol),
             visibility = $3,
             public_slug = $4
         WHERE id = $5`,
        [Boolean(dto.is_published), dto.self_enrol ?? null, nextVis, nextSlug, Number(id)]
      );

      await this.writeAuditLogInTx(
        query,
        'online_courses.lms_course',
        Number(id),
        dto.is_published ? 'PUBLISH' : 'UNPUBLISH',
        { is_published: dto.is_published, public_slug: nextSlug, visibility: nextVis },
        actor.userId
      );
      return Number(id);
    }).then((cid) => this.getCourse(String(cid)));
  }

  async deleteCourse(id: string, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const exRes = await query(`SELECT id, title FROM lms_course WHERE id = $1`, [Number(id)]);
      if (exRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Online Course Not Found', code: 'COURSE_NOT_FOUND', message: `Course '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      const enrCntRes = await query(`SELECT COUNT(*)::int AS cnt FROM lms_enrollment WHERE lms_course_id = $1`, [
        Number(id),
      ]);
      const hasEnrollments = (enrCntRes.rows[0]?.cnt || 0) > 0;

      if (hasEnrollments) {
        await query(`UPDATE lms_course SET is_published = false, self_enrol = false WHERE id = $1`, [Number(id)]);
        await this.writeAuditLogInTx(
          query,
          'online_courses.lms_course',
          Number(id),
          'DEACTIVATE',
          { title: exRes.rows[0].title, reason: 'existing_enrollments' },
          actor.userId
        );
        return {
          id: String(id),
          deleted: false,
          deactivated: true,
          message: 'Course has learner enrollments and was unpublished instead of permanently deleted.',
        };
      }

      await query(`DELETE FROM lms_collaboration_request WHERE lms_course_id = $1`, [Number(id)]);
      await query(`DELETE FROM lms_course_assignment WHERE lms_course_id = $1`, [Number(id)]);
      await query(`DELETE FROM lms_course WHERE id = $1`, [Number(id)]);
      await this.writeAuditLogInTx(
        query,
        'online_courses.lms_course',
        Number(id),
        'DELETE',
        { title: exRes.rows[0].title },
        actor.userId
      );
      return { id: String(id), deleted: true, deactivated: false };
    });
  }

  getCoursesImportTemplateCsv(): string {
    return [
      'title,description,visibility,public_slug,self_enrol,is_published,owner_email,category,level,duration_hours',
      '"Python for Scientific Data Analysis","Hands-on public certificate course in Python & NumPy",public,,true,true,,Data Science,Beginner,24',
      '"Sustainable Green Campus Engineering","Global open course on renewable energy & net-zero campuses",global,,true,false,,Sustainability,Intermediate,16',
    ].join('\n');
  }

  async exportCoursesCsv(q: Record<string, any>, user?: any): Promise<string> {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const { whereSql, params } = this.buildCourseFilters(q);
      const rowsRes = await query(
        `SELECT
           lc.id::text,
           lc.title,
           lc.description,
           lc.visibility,
           lc.public_slug,
           lc.is_published,
           lc.self_enrol,
           TRIM(CONCAT(p.first_name, ' ', COALESCE(p.last_name, ''))) AS owner_name,
           p.email::text AS owner_email,
           COALESCE(lc.config->>'category', '') AS category,
           COALESCE(lc.config->>'level', '') AS level,
           COALESCE(lc.config->>'duration_hours', '') AS duration_hours,
           (SELECT COUNT(*)::int FROM lms_enrollment le WHERE le.lms_course_id = lc.id AND le.external_learner_id IS NOT NULL) AS external_learners_count,
           (SELECT COUNT(*)::int FROM lms_enrollment le WHERE le.lms_course_id = lc.id AND le.external_learner_id IS NOT NULL AND (le.completed_at IS NOT NULL OR le.progress_pct >= 100)) AS completed_count
         FROM lms_course lc
         JOIN employee e ON e.id = lc.owner_id
         JOIN person p ON p.id = e.person_id
         ${whereSql}
         ORDER BY lc.id DESC`,
        params
      );

      const header = [
        'id',
        'title',
        'description',
        'visibility',
        'public_slug',
        'is_published',
        'self_enrol',
        'owner_name',
        'owner_email',
        'category',
        'level',
        'duration_hours',
        'external_learners_count',
        'completed_count',
      ];
      const lines = [header.join(',')];
      for (const r of rowsRes.rows) {
        lines.push(header.map((h) => this.escapeCsv(r[h])).join(','));
      }
      const csv = lines.join('\n');
      await this.recordExportJobInTx(query, 'courses_export', 'csv', q, Buffer.from(csv, 'utf8'), actor.userId);
      return csv;
    });
  }

  async importCoursesCsv(dto: OnlineCoursesImportCsvDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const templates = await this.ensureDefaultDocTemplatesInTx(query, actor.userId);
      const defaultCertTmpl = templates.find((t: any) => t.kind === 'certificate');
      const { rows } = this.parseCsvWithHeaders(dto.csv);
      const mode = dto.mode || 'upsert';

      const errors: Array<{ row: number; field?: string; message: string }> = [];
      let okRows = 0;

      for (let idx = 0; idx < rows.length; idx++) {
        const rowNum = idx + 2;
        const r = rows[idx];
        const title = (r.title || '').trim();
        if (!title) {
          errors.push({ row: rowNum, field: 'title', message: 'Course title is required.' });
          continue;
        }
        const rawVis = (r.visibility || 'public').trim().toLowerCase();
        if (!['public', 'global'].includes(rawVis)) {
          errors.push({
            row: rowNum,
            field: 'visibility',
            message: `Invalid visibility '${r.visibility}'. Must be 'public' or 'global'.`,
          });
          continue;
        }

        let ownerId: number | null = null;
        if (r.owner_email && r.owner_email.trim()) {
          const empRes = await query(
            `SELECT e.id FROM employee e JOIN person p ON p.id = e.person_id WHERE LOWER(p.email::text) = LOWER($1) LIMIT 1`,
            [r.owner_email.trim()]
          );
          if (empRes.rows.length === 0) {
            errors.push({
              row: rowNum,
              field: 'owner_email',
              message: `Employee with email '${r.owner_email.trim()}' not found.`,
            });
            continue;
          }
          ownerId = Number(empRes.rows[0].id);
        } else {
          ownerId = await this.resolveOwnerEmployeeIdInTx(query, null, actor.employeeId);
        }

        const selfEnrol = (r.self_enrol || 'true').toLowerCase() !== 'false';
        const isPublished = (r.is_published || 'false').toLowerCase() === 'true';
        const config: Record<string, any> = {};
        if (r.category) config.category = r.category.trim();
        if (r.level) config.level = r.level.trim();
        if (r.duration_hours && !isNaN(Number(r.duration_hours))) config.duration_hours = Number(r.duration_hours);

        try {
          const desiredSlug = r.public_slug?.trim() ? this.slugify(r.public_slug.trim()) : null;
          let existingId: number | null = null;
          if (desiredSlug) {
            const exSlug = await query(`SELECT id FROM lms_course WHERE public_slug = $1 LIMIT 1`, [desiredSlug]);
            if (exSlug.rows.length > 0) {
              if (mode === 'insert') {
                errors.push({
                  row: rowNum,
                  field: 'public_slug',
                  message: `Public slug '${desiredSlug}' already exists.`,
                });
                continue;
              }
              existingId = Number(exSlug.rows[0].id);
            }
          }

          if (existingId) {
            await query(
              `UPDATE lms_course
               SET title = $1, description = $2, visibility = $3, self_enrol = $4, is_published = $5, owner_id = $6, config = config || $7::jsonb
               WHERE id = $8`,
              [title, r.description || null, rawVis, selfEnrol, isPublished, ownerId, JSON.stringify(config), existingId]
            );
          } else {
            const slug = await this.generateUniqueSlugInTx(query, desiredSlug, title);
            await query(
              `INSERT INTO lms_course (title, description, owner_id, is_published, visibility, public_slug, self_enrol, certificate_template_id, config)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)`,
              [
                title,
                r.description || null,
                ownerId,
                isPublished,
                rawVis,
                slug,
                selfEnrol,
                defaultCertTmpl ? Number(defaultCertTmpl.id) : null,
                JSON.stringify(config),
              ]
            );
          }
          okRows++;
        } catch (err: any) {
          errors.push({
            row: rowNum,
            field: 'public_slug',
            message: err?.response?.message || err?.message || 'Failed to import course row.',
          });
        }
      }

      const importJobId = await this.recordImportJobInTx(
        query,
        'lms_course',
        mode,
        dto.csv,
        rows.length,
        okRows,
        errors,
        actor.userId
      );

      await this.writeAuditLogInTx(
        query,
        'online_courses.lms_course',
        Number(importJobId),
        'IMPORT',
        { total_rows: rows.length, ok_rows: okRows, error_rows: errors.length },
        actor.userId
      );

      return {
        import_job_id: importJobId,
        total_rows: rows.length,
        ok_rows: okRows,
        error_rows: errors.length,
        errors,
      };
    });
  }

  // =========================================================================
  // 3. EXTERNAL LEARNERS DIRECTORY & ADMIN SIGN-UP MANAGEMENT (external_learner)
  // =========================================================================

  private buildLearnerFilters(q: Record<string, any>) {
    const where: string[] = [];
    const params: any[] = [];

    if (q.search && String(q.search).trim()) {
      params.push(`%${String(q.search).trim()}%`);
      const idx = params.length;
      where.push(`(el.name ILIKE $${idx} OR el.email::text ILIKE $${idx} OR COALESCE(el.phone, '') ILIKE $${idx})`);
    }

    if (q.enrollment_status === 'enrolled') {
      where.push(`EXISTS (SELECT 1 FROM lms_enrollment le WHERE le.external_learner_id = el.id)`);
    } else if (q.enrollment_status === 'unenrolled') {
      where.push(`NOT EXISTS (SELECT 1 FROM lms_enrollment le WHERE le.external_learner_id = el.id)`);
    } else if (q.enrollment_status === 'completed') {
      where.push(
        `EXISTS (SELECT 1 FROM lms_enrollment le WHERE le.external_learner_id = el.id AND (le.completed_at IS NOT NULL OR le.progress_pct >= 100))`
      );
    }

    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    return { whereSql, params };
  }

  async listExternalLearners(q: Record<string, any>) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const { whereSql, params } = this.buildLearnerFilters(q);

      const countRes = await query(`SELECT COUNT(*)::int AS cnt FROM external_learner el ${whereSql}`, params);
      const total = countRes.rows[0]?.cnt || 0;

      const sortMap: Record<string, string> = {
        name: 'el.name ASC',
        email: 'el.email ASC',
        enrollments_count: 'enrollments_count DESC, el.id DESC',
        newest: 'el.created_at DESC, el.id DESC',
      };
      const orderBy = sortMap[String(q.sort || 'newest')] || 'el.created_at DESC, el.id DESC';

      const rowsRes = await query(
        `SELECT
           el.id::text,
           el.name,
           el.email::text AS email,
           el.phone,
           (el.password_hash IS NOT NULL AND el.password_hash <> '') AS has_password,
           el.created_at,
           COUNT(le.id)::int AS enrollments_count,
           COUNT(le.id) FILTER (WHERE le.completed_at IS NOT NULL OR le.progress_pct >= 100)::int AS completed_count,
           COUNT(le.id) FILTER (WHERE le.certificate_file_id IS NOT NULL)::int AS certificates_count,
           COALESCE(SUM(le.points), 0)::int AS total_points,
           COALESCE(ROUND(AVG(le.progress_pct), 2), 0)::text AS avg_progress_pct
         FROM external_learner el
         LEFT JOIN lms_enrollment le ON le.external_learner_id = el.id
         ${whereSql}
         GROUP BY el.id
         ORDER BY ${orderBy}
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      );

      return { data: rowsRes.rows, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
    });
  }

  async getExternalLearner(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT
           el.id::text,
           el.name,
           el.email::text AS email,
           el.phone,
           (el.password_hash IS NOT NULL AND el.password_hash <> '') AS has_password,
           el.created_at
         FROM external_learner el
         WHERE el.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          {
            title: 'External Learner Not Found',
            code: 'LEARNER_NOT_FOUND',
            message: `External learner '${id}' was not found.`,
          },
          HttpStatus.NOT_FOUND
        );
      }

      const enrRes = await query(
        `SELECT
           le.id::text,
           le.lms_course_id::text,
           le.progress_pct::text,
           le.points,
           le.completed_at,
           le.certificate_file_id::text,
           lc.title AS course_title,
           lc.public_slug,
           lc.visibility
         FROM lms_enrollment le
         JOIN lms_course lc ON lc.id = le.lms_course_id
         WHERE le.external_learner_id = $1
         ORDER BY le.id DESC`,
        [Number(id)]
      );

      return {
        ...res.rows[0],
        enrollments: enrRes.rows,
      };
    });
  }

  async upsertExternalLearner(dto: UpsertExternalLearnerDto, user?: any, id?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const settings = await this.getPortalSettingsInTx(query);
      const email = dto.email.trim().toLowerCase();

      if (dto.password && dto.password.length < settings.min_password_length) {
        throw new HttpException(
          {
            title: 'Weak Password',
            code: 'WEAK_PASSWORD',
            message: `Password must be at least ${settings.min_password_length} characters long.`,
          },
          HttpStatus.BAD_REQUEST
        );
      }

      const dupCheck = await query(
        `SELECT id FROM external_learner WHERE LOWER(email::text) = LOWER($1) ${id ? 'AND id <> $2' : ''} LIMIT 1`,
        id ? [email, Number(id)] : [email]
      );
      if (dupCheck.rows.length > 0) {
        throw new HttpException(
          {
            title: 'Learner Email Already Registered',
            code: 'LEARNER_EMAIL_EXISTS',
            message: `An external learner with email '${email}' already exists for this institution.`,
          },
          HttpStatus.CONFLICT
        );
      }

      const pwHash = dto.password ? await bcrypt.hash(dto.password, 10) : null;
      let learnerId: number;

      if (id) {
        const check = await query(`SELECT id FROM external_learner WHERE id = $1`, [Number(id)]);
        if (check.rows.length === 0) {
          throw new HttpException(
            { title: 'External Learner Not Found', code: 'LEARNER_NOT_FOUND', message: `Learner '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        await query(
          `UPDATE external_learner
           SET name = $1,
               email = $2,
               phone = $3,
               password_hash = COALESCE($4, password_hash)
           WHERE id = $5`,
          [dto.name.trim(), email, dto.phone ?? null, pwHash, Number(id)]
        );
        learnerId = Number(id);
      } else {
        const ins = await query(
          `INSERT INTO external_learner (name, email, phone, password_hash)
           VALUES ($1, $2, $3, $4)
           RETURNING id`,
          [dto.name.trim(), email, dto.phone ?? null, pwHash]
        );
        learnerId = Number(ins.rows[0].id);
      }

      if (dto.lms_course_id) {
        const cCheck = await query(
          `SELECT id FROM lms_course WHERE id = $1 AND visibility IN ('public', 'global')`,
          [Number(dto.lms_course_id)]
        );
        if (cCheck.rows.length > 0) {
          await query(
            `INSERT INTO lms_enrollment (lms_course_id, external_learner_id, progress_pct, points)
             VALUES ($1, $2, 0, 0)
             ON CONFLICT (lms_course_id, external_learner_id) WHERE external_learner_id IS NOT NULL DO NOTHING`,
            [Number(dto.lms_course_id), learnerId]
          );
        }
      }

      await this.writeAuditLogInTx(
        query,
        'online_courses.external_learner',
        learnerId,
        id ? 'UPDATE' : 'CREATE',
        { name: dto.name.trim(), email, lms_course_id: dto.lms_course_id || null },
        actor.userId
      );

      return learnerId;
    }).then((lid) => this.getExternalLearner(String(lid)));
  }

  async resetExternalLearnerPassword(id: string, dto: ResetExternalLearnerPasswordDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const settings = await this.getPortalSettingsInTx(query);
      if (dto.new_password.length < settings.min_password_length) {
        throw new HttpException(
          {
            title: 'Weak Password',
            code: 'WEAK_PASSWORD',
            message: `Password must be at least ${settings.min_password_length} characters long.`,
          },
          HttpStatus.BAD_REQUEST
        );
      }
      const check = await query(`SELECT id, email::text AS email FROM external_learner WHERE id = $1`, [Number(id)]);
      if (check.rows.length === 0) {
        throw new HttpException(
          { title: 'External Learner Not Found', code: 'LEARNER_NOT_FOUND', message: `Learner '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const hash = await bcrypt.hash(dto.new_password, 10);
      await query(`UPDATE external_learner SET password_hash = $1 WHERE id = $2`, [hash, Number(id)]);

      await this.writeAuditLogInTx(
        query,
        'online_courses.external_learner',
        Number(id),
        'RESET_PASSWORD',
        { email: check.rows[0].email },
        actor.userId
      );

      return { id: String(id), password_reset: true };
    });
  }

  async deleteExternalLearner(id: string, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const check = await query(`SELECT id, name, email::text AS email FROM external_learner WHERE id = $1`, [
        Number(id),
      ]);
      if (check.rows.length === 0) {
        throw new HttpException(
          { title: 'External Learner Not Found', code: 'LEARNER_NOT_FOUND', message: `Learner '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      await query(`DELETE FROM lms_rating WHERE external_learner_id = $1`, [Number(id)]);
      await query(`DELETE FROM lms_enrollment WHERE external_learner_id = $1`, [Number(id)]);
      await query(`DELETE FROM external_learner WHERE id = $1`, [Number(id)]);

      await this.writeAuditLogInTx(
        query,
        'online_courses.external_learner',
        Number(id),
        'DELETE',
        { name: check.rows[0].name, email: check.rows[0].email },
        actor.userId
      );

      return { id: String(id), deleted: true };
    });
  }

  getLearnersImportTemplateCsv(): string {
    return [
      'name,email,phone,password,course_slug',
      '"Siddharth Menon",siddharth.menon@example.in,+919845011223,Learner@2026,',
      '"Neha Kulkarni",neha.kulkarni@example.in,+919820044556,Learner@2026,',
    ].join('\n');
  }

  async exportLearnersCsv(q: Record<string, any>, user?: any): Promise<string> {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const { whereSql, params } = this.buildLearnerFilters(q);
      const rowsRes = await query(
        `SELECT
           el.id::text,
           el.name,
           el.email::text AS email,
           COALESCE(el.phone, '') AS phone,
           (el.password_hash IS NOT NULL AND el.password_hash <> '') AS has_password,
           COUNT(le.id)::int AS enrollments_count,
           COUNT(le.id) FILTER (WHERE le.completed_at IS NOT NULL OR le.progress_pct >= 100)::int AS completed_count,
           COALESCE(SUM(le.points), 0)::int AS total_points,
           el.created_at
         FROM external_learner el
         LEFT JOIN lms_enrollment le ON le.external_learner_id = el.id
         ${whereSql}
         GROUP BY el.id
         ORDER BY el.created_at DESC, el.id DESC`,
        params
      );

      const header = [
        'id',
        'name',
        'email',
        'phone',
        'has_password',
        'enrollments_count',
        'completed_count',
        'total_points',
        'created_at',
      ];
      const lines = [header.join(',')];
      for (const r of rowsRes.rows) {
        lines.push(header.map((h) => this.escapeCsv(r[h])).join(','));
      }
      const csv = lines.join('\n');
      await this.recordExportJobInTx(query, 'external_learners_export', 'csv', q, Buffer.from(csv, 'utf8'), actor.userId);
      return csv;
    });
  }

  async importLearnersCsv(dto: OnlineCoursesImportCsvDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const settings = await this.getPortalSettingsInTx(query);
      const { rows } = this.parseCsvWithHeaders(dto.csv);
      const mode = dto.mode || 'upsert';

      const errors: Array<{ row: number; field?: string; message: string }> = [];
      let okRows = 0;

      for (let idx = 0; idx < rows.length; idx++) {
        const rowNum = idx + 2;
        const r = rows[idx];
        const name = (r.name || '').trim();
        const email = (r.email || '').trim().toLowerCase();
        const phone = (r.phone || '').trim() || null;
        const password = (r.password || '').trim();
        const courseSlug = (r.course_slug || '').trim();

        if (!name) {
          errors.push({ row: rowNum, field: 'name', message: 'Learner name is required.' });
          continue;
        }
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          errors.push({ row: rowNum, field: 'email', message: `Valid email address is required (got '${r.email || ''}').` });
          continue;
        }
        if (password && password.length < settings.min_password_length) {
          errors.push({
            row: rowNum,
            field: 'password',
            message: `Password must be at least ${settings.min_password_length} characters.`,
          });
          continue;
        }

        let targetCourseId: number | null = null;
        if (courseSlug) {
          const cRes = await query(
            `SELECT id FROM lms_course WHERE public_slug = $1 AND visibility IN ('public', 'global') LIMIT 1`,
            [courseSlug]
          );
          if (cRes.rows.length === 0) {
            errors.push({
              row: rowNum,
              field: 'course_slug',
              message: `Public course with slug '${courseSlug}' not found.`,
            });
            continue;
          }
          targetCourseId = Number(cRes.rows[0].id);
        }

        const existing = await query(`SELECT id FROM external_learner WHERE LOWER(email::text) = LOWER($1) LIMIT 1`, [
          email,
        ]);
        if (existing.rows.length > 0 && mode === 'insert') {
          errors.push({ row: rowNum, field: 'email', message: `External learner '${email}' already exists.` });
          continue;
        }

        const pwHash = password ? await bcrypt.hash(password, 10) : null;
        let learnerId: number;
        if (existing.rows.length > 0) {
          learnerId = Number(existing.rows[0].id);
          await query(
            `UPDATE external_learner
             SET name = $1, phone = COALESCE($2, phone), password_hash = COALESCE($3, password_hash)
             WHERE id = $4`,
            [name, phone, pwHash, learnerId]
          );
        } else {
          const ins = await query(
            `INSERT INTO external_learner (name, email, phone, password_hash)
             VALUES ($1, $2, $3, $4)
             RETURNING id`,
            [name, email, phone, pwHash]
          );
          learnerId = Number(ins.rows[0].id);
        }

        if (targetCourseId) {
          await query(
            `INSERT INTO lms_enrollment (lms_course_id, external_learner_id, progress_pct, points)
             VALUES ($1, $2, 0, 0)
             ON CONFLICT (lms_course_id, external_learner_id) WHERE external_learner_id IS NOT NULL DO NOTHING`,
            [targetCourseId, learnerId]
          );
        }

        okRows++;
      }

      const importJobId = await this.recordImportJobInTx(
        query,
        'external_learner',
        mode,
        dto.csv,
        rows.length,
        okRows,
        errors,
        actor.userId
      );

      await this.writeAuditLogInTx(
        query,
        'online_courses.external_learner',
        Number(importJobId),
        'IMPORT',
        { total_rows: rows.length, ok_rows: okRows, error_rows: errors.length },
        actor.userId
      );

      return {
        import_job_id: importJobId,
        total_rows: rows.length,
        ok_rows: okRows,
        error_rows: errors.length,
        errors,
      };
    });
  }

  // =========================================================================
  // 4. EXTERNAL LEARNER ENROLLMENTS (lms_enrollment)
  // =========================================================================

  private buildEnrollmentFilters(q: Record<string, any>) {
    const where: string[] = ['le.external_learner_id IS NOT NULL'];
    const params: any[] = [];

    if (q.lms_course_id && q.lms_course_id !== 'all') {
      params.push(Number(q.lms_course_id));
      where.push(`le.lms_course_id = $${params.length}`);
    }

    if (q.external_learner_id && q.external_learner_id !== 'all') {
      params.push(Number(q.external_learner_id));
      where.push(`le.external_learner_id = $${params.length}`);
    }

    if (q.status === 'completed') {
      where.push(`(le.completed_at IS NOT NULL OR le.progress_pct >= 100)`);
    } else if (q.status === 'in_progress') {
      where.push(`(le.completed_at IS NULL AND le.progress_pct < 100)`);
    } else if (q.status === 'certified') {
      where.push(`le.certificate_file_id IS NOT NULL`);
    }

    if (q.search && String(q.search).trim()) {
      params.push(`%${String(q.search).trim()}%`);
      const idx = params.length;
      where.push(
        `(el.name ILIKE $${idx} OR el.email::text ILIKE $${idx} OR lc.title ILIKE $${idx} OR COALESCE(lc.public_slug, '') ILIKE $${idx})`
      );
    }

    return { whereSql: `WHERE ${where.join(' AND ')}`, params };
  }

  async listEnrollments(q: Record<string, any>) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const { whereSql, params } = this.buildEnrollmentFilters(q);

      const countRes = await query(
        `SELECT COUNT(*)::int AS cnt
         FROM lms_enrollment le
         JOIN external_learner el ON el.id = le.external_learner_id
         JOIN lms_course lc ON lc.id = le.lms_course_id
         ${whereSql}`,
        params
      );
      const total = countRes.rows[0]?.cnt || 0;

      const sortMap: Record<string, string> = {
        progress: 'le.progress_pct DESC, le.id DESC',
        points: 'le.points DESC, le.id DESC',
        learner: 'el.name ASC, le.id DESC',
        newest: 'le.id DESC',
      };
      const orderBy = sortMap[String(q.sort || 'newest')] || 'le.id DESC';

      const rowsRes = await query(
        `SELECT
           le.id::text,
           le.lms_course_id::text,
           le.external_learner_id::text,
           le.progress_pct::text,
           le.points,
           le.completed_at,
           le.certificate_file_id::text,
           el.name AS learner_name,
           el.email::text AS learner_email,
           el.phone AS learner_phone,
           lc.title AS course_title,
           lc.public_slug,
           lc.visibility,
           sf.file_name AS certificate_file_name
         FROM lms_enrollment le
         JOIN external_learner el ON el.id = le.external_learner_id
         JOIN lms_course lc ON lc.id = le.lms_course_id
         LEFT JOIN stored_file sf ON sf.id = le.certificate_file_id
         ${whereSql}
         ORDER BY ${orderBy}
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      );

      return { data: rowsRes.rows, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
    });
  }

  async getEnrollment(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT
           le.id::text,
           le.lms_course_id::text,
           le.external_learner_id::text,
           le.progress_pct::text,
           le.points,
           le.completed_at,
           le.certificate_file_id::text,
           el.name AS learner_name,
           el.email::text AS learner_email,
           el.phone AS learner_phone,
           lc.title AS course_title,
           lc.public_slug,
           lc.visibility,
           sf.file_name AS certificate_file_name
         FROM lms_enrollment le
         JOIN external_learner el ON el.id = le.external_learner_id
         JOIN lms_course lc ON lc.id = le.lms_course_id
         LEFT JOIN stored_file sf ON sf.id = le.certificate_file_id
         WHERE le.id = $1 AND le.external_learner_id IS NOT NULL`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Enrollment Not Found',
            code: 'ENROLLMENT_NOT_FOUND',
            message: `External enrollment '${id}' was not found.`,
          },
          HttpStatus.NOT_FOUND
        );
      }

      const progressRes = await query(
        `SELECT content_id::text, attempt_no, score::text, completed_at
         FROM lms_progress
         WHERE enrollment_id = $1
         ORDER BY completed_at DESC NULLS LAST`,
        [Number(id)]
      );

      return {
        ...res.rows[0],
        progress_items: progressRes.rows,
      };
    });
  }

  async createEnrollment(dto: CreateExternalEnrollmentDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const cRes = await query(
        `SELECT id, title, visibility FROM lms_course WHERE id = $1`,
        [Number(dto.lms_course_id)]
      );
      if (cRes.rows.length === 0 || !['public', 'global'].includes(cRes.rows[0].visibility)) {
        throw new HttpException(
          {
            title: 'Public Course Not Found',
            code: 'COURSE_NOT_PUBLIC',
            message: 'Target course does not exist or is not configured as a public/global online course.',
          },
          HttpStatus.BAD_REQUEST
        );
      }

      const lRes = await query(`SELECT id, email::text AS email FROM external_learner WHERE id = $1`, [
        Number(dto.external_learner_id),
      ]);
      if (lRes.rows.length === 0) {
        throw new HttpException(
          {
            title: 'External Learner Not Found',
            code: 'LEARNER_NOT_FOUND',
            message: `External learner '${dto.external_learner_id}' was not found.`,
          },
          HttpStatus.NOT_FOUND
        );
      }

      const dupRes = await query(
        `SELECT id FROM lms_enrollment WHERE lms_course_id = $1 AND external_learner_id = $2 LIMIT 1`,
        [Number(dto.lms_course_id), Number(dto.external_learner_id)]
      );
      if (dupRes.rows.length > 0) {
        throw new HttpException(
          {
            title: 'Already Enrolled',
            code: 'ALREADY_ENROLLED',
            message: 'External learner is already enrolled in this online course.',
          },
          HttpStatus.CONFLICT
        );
      }

      const pct = Math.min(100, Math.max(0, Number(dto.progress_pct ?? 0)));
      const pts = Math.max(0, Number(dto.points ?? 0));
      const completedAt = pct >= 100 ? new Date().toISOString() : null;

      const ins = await query(
        `INSERT INTO lms_enrollment (lms_course_id, external_learner_id, progress_pct, points, completed_at)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id`,
        [Number(dto.lms_course_id), Number(dto.external_learner_id), pct.toFixed(2), pts, completedAt]
      );
      const enrollmentId = Number(ins.rows[0].id);

      const settings = await this.getPortalSettingsInTx(query);
      if (pct >= 100 && settings.auto_issue_certificate_on_completion) {
        await this.issueCertificateInTx(query, enrollmentId, null, actor.userId);
      }

      await this.writeAuditLogInTx(
        query,
        'online_courses.lms_enrollment',
        enrollmentId,
        'CREATE',
        { lms_course_id: String(dto.lms_course_id), external_learner_id: String(dto.external_learner_id), progress_pct: pct },
        actor.userId
      );

      return enrollmentId;
    }).then((eid) => this.getEnrollment(String(eid)));
  }

  async updateEnrollment(id: string, dto: UpdateExternalEnrollmentDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const exRes = await query(
        `SELECT id, progress_pct, points, completed_at, certificate_file_id
         FROM lms_enrollment
         WHERE id = $1 AND external_learner_id IS NOT NULL`,
        [Number(id)]
      );
      if (exRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Enrollment Not Found', code: 'ENROLLMENT_NOT_FOUND', message: `Enrollment '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const ex = exRes.rows[0];
      const pct = dto.mark_completed
        ? 100
        : dto.progress_pct !== undefined
        ? Math.min(100, Math.max(0, Number(dto.progress_pct)))
        : Number(ex.progress_pct);
      const pts =
        dto.points !== undefined
          ? Math.max(0, Number(dto.points))
          : dto.mark_completed && Number(ex.points) === 0
          ? 20
          : Number(ex.points);
      const markDone = pct >= 100 || Boolean(dto.mark_completed);

      await query(
        `UPDATE lms_enrollment
         SET progress_pct = $1,
             points = $2,
             completed_at = CASE WHEN $3::boolean THEN COALESCE(completed_at, now()) ELSE completed_at END
         WHERE id = $4`,
        [pct.toFixed(2), pts, markDone, Number(id)]
      );

      const settings = await this.getPortalSettingsInTx(query);
      if (markDone && !ex.certificate_file_id && settings.auto_issue_certificate_on_completion) {
        await this.issueCertificateInTx(query, Number(id), null, actor.userId);
      }

      await this.writeAuditLogInTx(
        query,
        'online_courses.lms_enrollment',
        Number(id),
        'UPDATE',
        { progress_pct: pct, points: pts, completed: markDone },
        actor.userId
      );

      return Number(id);
    }).then((eid) => this.getEnrollment(String(eid)));
  }

  async issueEnrollmentCertificate(id: string, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const cert = await this.issueCertificateInTx(query, Number(id), null, actor.userId);
      await this.writeAuditLogInTx(
        query,
        'online_courses.lms_enrollment',
        Number(id),
        'ISSUE_CERTIFICATE',
        { certificate_no: cert.certificate_no, file_id: cert.file_id },
        actor.userId
      );
      return cert;
    });
  }

  async deleteEnrollment(id: string, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const check = await query(
        `SELECT id, lms_course_id::text, external_learner_id::text
         FROM lms_enrollment
         WHERE id = $1 AND external_learner_id IS NOT NULL`,
        [Number(id)]
      );
      if (check.rows.length === 0) {
        throw new HttpException(
          { title: 'Enrollment Not Found', code: 'ENROLLMENT_NOT_FOUND', message: `Enrollment '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      await query(`DELETE FROM lms_enrollment WHERE id = $1`, [Number(id)]);
      await this.writeAuditLogInTx(
        query,
        'online_courses.lms_enrollment',
        Number(id),
        'DELETE',
        check.rows[0],
        actor.userId
      );
      return { id: String(id), deleted: true };
    });
  }

  getEnrollmentsImportTemplateCsv(): string {
    return [
      'learner_email,course_slug,progress_pct,points',
      'siddharth.menon@example.in,demo-auto-cloud-native,100,40',
    ].join('\n');
  }

  async exportEnrollmentsCsv(q: Record<string, any>, user?: any): Promise<string> {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const { whereSql, params } = this.buildEnrollmentFilters(q);
      const rowsRes = await query(
        `SELECT
           le.id::text,
           el.name AS learner_name,
           el.email::text AS learner_email,
           lc.title AS course_title,
           lc.public_slug,
           lc.visibility,
           le.progress_pct::text,
           le.points,
           le.completed_at,
           (le.certificate_file_id IS NOT NULL) AS certificate_issued
         FROM lms_enrollment le
         JOIN external_learner el ON el.id = le.external_learner_id
         JOIN lms_course lc ON lc.id = le.lms_course_id
         ${whereSql}
         ORDER BY le.id DESC`,
        params
      );

      const header = [
        'id',
        'learner_name',
        'learner_email',
        'course_title',
        'public_slug',
        'visibility',
        'progress_pct',
        'points',
        'completed_at',
        'certificate_issued',
      ];
      const lines = [header.join(',')];
      for (const r of rowsRes.rows) {
        lines.push(header.map((h) => this.escapeCsv(r[h])).join(','));
      }
      const csv = lines.join('\n');
      await this.recordExportJobInTx(query, 'enrollments_export', 'csv', q, Buffer.from(csv, 'utf8'), actor.userId);
      return csv;
    });
  }

  async importEnrollmentsCsv(dto: OnlineCoursesImportCsvDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const settings = await this.getPortalSettingsInTx(query);
      const { rows } = this.parseCsvWithHeaders(dto.csv);
      const mode = dto.mode || 'upsert';

      const errors: Array<{ row: number; field?: string; message: string }> = [];
      let okRows = 0;

      for (let idx = 0; idx < rows.length; idx++) {
        const rowNum = idx + 2;
        const r = rows[idx];
        const email = (r.learner_email || '').trim().toLowerCase();
        const slug = (r.course_slug || '').trim();
        const pct = r.progress_pct !== undefined && r.progress_pct !== '' ? Number(r.progress_pct) : 0;
        const pts = r.points !== undefined && r.points !== '' ? Number(r.points) : 0;

        if (!email) {
          errors.push({ row: rowNum, field: 'learner_email', message: 'learner_email is required.' });
          continue;
        }
        if (!slug) {
          errors.push({ row: rowNum, field: 'course_slug', message: 'course_slug is required.' });
          continue;
        }
        if (isNaN(pct) || pct < 0 || pct > 100) {
          errors.push({ row: rowNum, field: 'progress_pct', message: 'progress_pct must be between 0 and 100.' });
          continue;
        }

        const lRes = await query(`SELECT id FROM external_learner WHERE LOWER(email::text) = LOWER($1) LIMIT 1`, [
          email,
        ]);
        if (lRes.rows.length === 0) {
          errors.push({ row: rowNum, field: 'learner_email', message: `External learner '${email}' not found.` });
          continue;
        }
        const cRes = await query(
          `SELECT id FROM lms_course WHERE public_slug = $1 AND visibility IN ('public', 'global') LIMIT 1`,
          [slug]
        );
        if (cRes.rows.length === 0) {
          errors.push({ row: rowNum, field: 'course_slug', message: `Public course '${slug}' not found.` });
          continue;
        }

        const learnerId = Number(lRes.rows[0].id);
        const courseId = Number(cRes.rows[0].id);
        const existing = await query(
          `SELECT id, certificate_file_id FROM lms_enrollment WHERE lms_course_id = $1 AND external_learner_id = $2 LIMIT 1`,
          [courseId, learnerId]
        );
        if (existing.rows.length > 0 && mode === 'insert') {
          errors.push({
            row: rowNum,
            field: 'learner_email',
            message: `Learner '${email}' is already enrolled in '${slug}'.`,
          });
          continue;
        }

        let enrollmentId: number;
        const done = pct >= 100;
        if (existing.rows.length > 0) {
          enrollmentId = Number(existing.rows[0].id);
          await query(
            `UPDATE lms_enrollment
             SET progress_pct = $1, points = $2, completed_at = CASE WHEN $3::boolean THEN COALESCE(completed_at, now()) ELSE completed_at END
             WHERE id = $4`,
            [pct.toFixed(2), Math.max(0, Math.round(pts)), done, enrollmentId]
          );
        } else {
          const ins = await query(
            `INSERT INTO lms_enrollment (lms_course_id, external_learner_id, progress_pct, points, completed_at)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING id`,
            [courseId, learnerId, pct.toFixed(2), Math.max(0, Math.round(pts)), done ? new Date().toISOString() : null]
          );
          enrollmentId = Number(ins.rows[0].id);
        }

        if (done && settings.auto_issue_certificate_on_completion) {
          await this.issueCertificateInTx(query, enrollmentId, null, actor.userId);
        }
        okRows++;
      }

      const importJobId = await this.recordImportJobInTx(
        query,
        'lms_enrollment',
        mode,
        dto.csv,
        rows.length,
        okRows,
        errors,
        actor.userId
      );

      await this.writeAuditLogInTx(
        query,
        'online_courses.lms_enrollment',
        Number(importJobId),
        'IMPORT',
        { total_rows: rows.length, ok_rows: okRows, error_rows: errors.length },
        actor.userId
      );

      return {
        import_job_id: importJobId,
        total_rows: rows.length,
        ok_rows: okRows,
        error_rows: errors.length,
        errors,
      };
    });
  }

  // =========================================================================
  // 5. PUBLIC CATALOGUE, SIGN-UP, LOG-IN & LEARNER PORTAL
  // =========================================================================

  async getPublicCatalogue(q: Record<string, any>, authHeader?: string, cookies?: Record<string, string>) {
    const learnerSession = this.tryDecodeLearnerToken(authHeader, cookies);

    return this.tenantDb.execute(async ({ query }) => {
      const portalSettings = await this.getPortalSettingsInTx(query);
      const instRes = await query(`SELECT id::text, code, name FROM institution LIMIT 1`);
      const inst = instRes.rows[0] || { id: this.tenantDb.institutionId, code: 'CAMPUS', name: 'Campus ERP' };

      const { page, limit, offset } = this.parsePagination(q);
      const where: string[] = [`lc.is_published = true`, `lc.visibility IN ('public', 'global')`];
      const params: any[] = [];

      if (q.visibility && ['public', 'global'].includes(String(q.visibility))) {
        params.push(String(q.visibility));
        where.push(`lc.visibility = $${params.length}`);
      }
      if (q.self_enrol === 'true' || q.self_enrol === true) {
        where.push(`lc.self_enrol = true`);
      }
      if (q.category && q.category !== 'all') {
        params.push(String(q.category).toLowerCase());
        where.push(`LOWER(COALESCE(lc.config->>'category', '')) = $${params.length}`);
      }
      if (q.level && q.level !== 'all') {
        params.push(String(q.level).toLowerCase());
        where.push(`LOWER(COALESCE(lc.config->>'level', '')) = $${params.length}`);
      }
      if (q.search && String(q.search).trim()) {
        params.push(`%${String(q.search).trim()}%`);
        const idx = params.length;
        where.push(
          `(lc.title ILIKE $${idx} OR COALESCE(lc.description, '') ILIKE $${idx} OR COALESCE(lc.public_slug, '') ILIKE $${idx})`
        );
      }

      const whereSql = `WHERE ${where.join(' AND ')}`;
      const countRes = await query(`SELECT COUNT(*)::int AS cnt FROM lms_course lc ${whereSql}`, params);
      const total = countRes.rows[0]?.cnt || 0;

      const rowsRes = await query(
        `SELECT
           lc.id::text,
           lc.title,
           lc.description,
           lc.visibility,
           lc.public_slug,
           lc.self_enrol,
           (lc.certificate_template_id IS NOT NULL) AS offers_certificate,
           lc.config,
           TRIM(CONCAT(p.first_name, ' ', COALESCE(p.last_name, ''))) AS instructor_name,
           d.name AS department_name,
           (SELECT COUNT(*)::int FROM lms_module m WHERE m.lms_course_id = lc.id) AS units_count,
           (SELECT COUNT(*)::int FROM lms_content ct JOIN lms_module m ON m.id = ct.module_id WHERE m.lms_course_id = lc.id AND ct.approval_status = 'approved') AS lessons_count,
           (SELECT COUNT(*)::int FROM lms_enrollment le WHERE le.lms_course_id = lc.id) AS learners_count,
           (SELECT COALESCE(ROUND(AVG(rt.rating)::numeric, 2), 0)::text FROM lms_rating rt WHERE rt.lms_course_id = lc.id) AS avg_rating,
           (SELECT COUNT(*)::int FROM lms_rating rt WHERE rt.lms_course_id = lc.id) AS ratings_count
         FROM lms_course lc
         JOIN employee e ON e.id = lc.owner_id
         JOIN person p ON p.id = e.person_id
         LEFT JOIN department d ON d.id = e.department_id
         ${whereSql}
         ORDER BY learners_count DESC, lc.id DESC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      );

      let enrollmentsByCourse = new Map<string, any>();
      if (learnerSession?.externalLearnerId) {
        const myEnr = await query(
          `SELECT id::text, lms_course_id::text, progress_pct::text, points, completed_at, certificate_file_id::text
           FROM lms_enrollment
           WHERE external_learner_id = $1`,
          [Number(learnerSession.externalLearnerId)]
        );
        enrollmentsByCourse = new Map(myEnr.rows.map((r: any) => [String(r.lms_course_id), r]));
      }

      const data = rowsRes.rows.map((r: any) => {
        const enr = enrollmentsByCourse.get(String(r.id)) || null;
        const publicUrl = r.public_slug ? `/public/courses/${r.public_slug}` : '/public/online-courses';
        return {
          ...r,
          public_url: publicUrl,
          qr_svg: this.buildQrSvg(publicUrl),
          is_enrolled: Boolean(enr),
          my_enrollment: enr,
        };
      });

      return {
        institution: inst,
        portal_settings: portalSettings,
        data,
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      };
    });
  }

  async getPublicCourseBySlug(slug: string, authHeader?: string, cookies?: Record<string, string>) {
    const learnerSession = this.tryDecodeLearnerToken(authHeader, cookies);

    return this.tenantDb.execute(async ({ query }) => {
      const instRes = await query(`SELECT id::text, code, name FROM institution LIMIT 1`);
      const inst = instRes.rows[0] || { id: this.tenantDb.institutionId, code: 'CAMPUS', name: 'Campus ERP' };
      const portalSettings = await this.getPortalSettingsInTx(query);

      const res = await query(
        `SELECT
           lc.id::text,
           lc.title,
           lc.description,
           lc.visibility,
           lc.public_slug,
           lc.self_enrol,
           (lc.certificate_template_id IS NOT NULL) AS offers_certificate,
           lc.config,
           TRIM(CONCAT(p.first_name, ' ', COALESCE(p.last_name, ''))) AS instructor_name,
           d.name AS department_name,
           (SELECT COUNT(*)::int FROM lms_enrollment le WHERE le.lms_course_id = lc.id) AS learners_count,
           (SELECT COALESCE(ROUND(AVG(rt.rating)::numeric, 2), 0)::text FROM lms_rating rt WHERE rt.lms_course_id = lc.id) AS avg_rating,
           (SELECT COUNT(*)::int FROM lms_rating rt WHERE rt.lms_course_id = lc.id) AS ratings_count
         FROM lms_course lc
         JOIN employee e ON e.id = lc.owner_id
         JOIN person p ON p.id = e.person_id
         LEFT JOIN department d ON d.id = e.department_id
         WHERE lc.public_slug = $1
           AND lc.is_published = true
           AND lc.visibility IN ('public', 'global')
         LIMIT 1`,
        [slug]
      );

      if (res.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Public Course Not Found',
            code: 'PUBLIC_COURSE_NOT_FOUND',
            message: `Published public course '${slug}' is not available.`,
          },
          HttpStatus.NOT_FOUND
        );
      }

      const course: Record<string, any> = res.rows[0];
      const modsRes = await query(
        `SELECT id::text, seq, title
         FROM lms_module
         WHERE lms_course_id = $1
         ORDER BY seq ASC, id ASC`,
        [Number(course.id)]
      );
      const lessonsRes = await query(
        `SELECT ct.id::text, ct.module_id::text, ct.seq, ct.kind, ct.title
         FROM lms_content ct
         JOIN lms_module m ON m.id = ct.module_id
         WHERE m.lms_course_id = $1 AND ct.approval_status = 'approved'
         ORDER BY m.seq ASC, ct.seq ASC, ct.id ASC`,
        [Number(course.id)]
      );
      const reviewsRes = await query(
        `SELECT
           rt.id::text,
           rt.rating,
           rt.comment,
           rt.created_at,
           COALESCE(el.name, TRIM(CONCAT(p.first_name, ' ', COALESCE(p.last_name, ''))), 'Verified Learner') AS reviewer_name
         FROM lms_rating rt
         LEFT JOIN external_learner el ON el.id = rt.external_learner_id
         LEFT JOIN person p ON p.id = rt.person_id
         WHERE rt.lms_course_id = $1
         ORDER BY rt.created_at DESC
         LIMIT 10`,
        [Number(course.id)]
      );

      let myEnrollment = null;
      if (learnerSession?.externalLearnerId) {
        const enrRes = await query(
          `SELECT id::text, progress_pct::text, points, completed_at, certificate_file_id::text
           FROM lms_enrollment
           WHERE lms_course_id = $1 AND external_learner_id = $2
           LIMIT 1`,
          [Number(course.id), Number(learnerSession.externalLearnerId)]
        );
        myEnrollment = enrRes.rows[0] || null;
      }

      const publicUrl = `/public/courses/${course.public_slug}`;
      return {
        institution: inst,
        portal_settings: portalSettings,
        ...course,
        public_url: publicUrl,
        qr_svg: this.buildQrSvg(publicUrl),
        syllabus_outline: modsRes.rows.map((m: any) => ({
          ...m,
          lessons: lessonsRes.rows.filter((l: any) => l.module_id === m.id),
        })),
        reviews: reviewsRes.rows,
        is_enrolled: Boolean(myEnrollment),
        my_enrollment: myEnrollment,
      };
    });
  }

  async publicSignup(dto: PublicLearnerSignupDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const settings = await this.getPortalSettingsInTx(query);
      if (!settings.allow_public_signup) {
        throw new HttpException(
          {
            title: 'Public Sign-Up Closed',
            code: 'SIGNUP_DISABLED',
            message: 'Public external learner registration is currently closed for this institution.',
          },
          HttpStatus.FORBIDDEN
        );
      }

      if (settings.require_phone_on_signup && (!dto.phone || !dto.phone.trim())) {
        throw new HttpException(
          {
            title: 'Mobile Number Required',
            code: 'PHONE_REQUIRED',
            message: 'A mobile number is required to register as an external learner.',
          },
          HttpStatus.BAD_REQUEST
        );
      }

      if (!dto.password || dto.password.length < settings.min_password_length) {
        throw new HttpException(
          {
            title: 'Weak Password',
            code: 'WEAK_PASSWORD',
            message: `Password must be at least ${settings.min_password_length} characters long.`,
          },
          HttpStatus.BAD_REQUEST
        );
      }

      const email = dto.email.trim().toLowerCase();
      const dupCheck = await query(`SELECT id FROM external_learner WHERE LOWER(email::text) = LOWER($1) LIMIT 1`, [
        email,
      ]);
      if (dupCheck.rows.length > 0) {
        throw new HttpException(
          {
            title: 'Email Already Registered',
            code: 'LEARNER_EMAIL_EXISTS',
            message: `An external learner account already exists for '${email}'. Please log in instead.`,
          },
          HttpStatus.CONFLICT
        );
      }

      const pwHash = await bcrypt.hash(dto.password, 10);
      const ins = await query(
        `INSERT INTO external_learner (name, email, phone, password_hash)
         VALUES ($1, $2, $3, $4)
         RETURNING id::text, name, email::text AS email, phone, created_at`,
        [dto.name.trim(), email, dto.phone?.trim() || null, pwHash]
      );
      const learner = {
        id: String(ins.rows[0].id),
        name: String(ins.rows[0].name),
        email: String(ins.rows[0].email),
        phone: (ins.rows[0].phone as string | null) ?? null,
        created_at: String(ins.rows[0].created_at),
      };

      let enrolledCourse: any = null;
      if (dto.course_slug && dto.course_slug.trim()) {
        const cRes = await query(
          `SELECT id, title, public_slug
           FROM lms_course
           WHERE public_slug = $1 AND is_published = true AND visibility IN ('public', 'global') AND self_enrol = true
           LIMIT 1`,
          [dto.course_slug.trim()]
        );
        if (cRes.rows.length > 0) {
          const enrIns = await query(
            `INSERT INTO lms_enrollment (lms_course_id, external_learner_id, progress_pct, points)
             VALUES ($1, $2, 0, 0)
             RETURNING id::text`,
            [Number(cRes.rows[0].id), Number(learner.id)]
          );
          enrolledCourse = {
            enrollment_id: enrIns.rows[0].id,
            lms_course_id: String(cRes.rows[0].id),
            title: cRes.rows[0].title,
            public_slug: cRes.rows[0].public_slug,
          };
        }
      }

      await this.writeAuditLogInTx(
        query,
        'online_courses.external_learner',
        Number(learner.id),
        'PUBLIC_SIGNUP',
        { email: learner.email, name: learner.name, auto_enrolled_slug: enrolledCourse?.public_slug || null },
        null
      );

      const token = this.signExternalLearnerToken(learner);
      return {
        token,
        learner,
        enrolled_course: enrolledCourse,
      };
    });
  }

  async publicLogin(dto: PublicLearnerLoginDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const email = dto.email.trim().toLowerCase();
      const res = await query(
        `SELECT id::text, name, email::text AS email, phone, password_hash, created_at
         FROM external_learner
         WHERE LOWER(email::text) = LOWER($1)
         LIMIT 1`,
        [email]
      );

      if (res.rows.length === 0 || !res.rows[0].password_hash) {
        throw new HttpException(
          {
            title: 'Invalid Credentials',
            code: 'INVALID_LEARNER_CREDENTIALS',
            message: 'Invalid email address or password.',
          },
          HttpStatus.UNAUTHORIZED
        );
      }

      const row = res.rows[0];
      const matches = await bcrypt.compare(dto.password, row.password_hash);
      if (!matches) {
        throw new HttpException(
          {
            title: 'Invalid Credentials',
            code: 'INVALID_LEARNER_CREDENTIALS',
            message: 'Invalid email address or password.',
          },
          HttpStatus.UNAUTHORIZED
        );
      }

      const enrSummary = await query(
        `SELECT
           COUNT(*)::int AS enrollments_count,
           COUNT(*) FILTER (WHERE completed_at IS NOT NULL OR progress_pct >= 100)::int AS completed_count,
           COALESCE(SUM(points), 0)::int AS total_points
         FROM lms_enrollment
         WHERE external_learner_id = $1`,
        [Number(row.id)]
      );

      const learner = {
        id: String(row.id),
        name: String(row.name),
        email: String(row.email),
        phone: (row.phone as string | null) ?? null,
        created_at: String(row.created_at),
      };

      await this.writeAuditLogInTx(
        query,
        'online_courses.external_learner',
        Number(row.id),
        'PUBLIC_LOGIN',
        { email: row.email },
        null
      );

      const token = this.signExternalLearnerToken(learner);
      return {
        token,
        learner,
        summary: enrSummary.rows[0],
      };
    });
  }

  async getPublicLearnerMe(authHeader?: string, cookies?: Record<string, string>) {
    const session = this.requireLearnerToken(authHeader, cookies);

    return this.tenantDb.execute(async ({ query }) => {
      const lRes = await query(
        `SELECT id::text, name, email::text AS email, phone, created_at
         FROM external_learner
         WHERE id = $1`,
        [Number(session.externalLearnerId)]
      );
      if (lRes.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Learner Account Not Found',
            code: 'LEARNER_NOT_FOUND',
            message: 'External learner account no longer exists.',
          },
          HttpStatus.UNAUTHORIZED
        );
      }

      const enrRes = await query(
        `SELECT
           le.id::text AS enrollment_id,
           le.lms_course_id::text,
           le.progress_pct::text,
           le.points,
           le.completed_at,
           le.certificate_file_id::text,
           lc.title AS course_title,
           lc.description AS course_description,
           lc.public_slug,
           lc.visibility,
           TRIM(CONCAT(p.first_name, ' ', COALESCE(p.last_name, ''))) AS instructor_name
         FROM lms_enrollment le
         JOIN lms_course lc ON lc.id = le.lms_course_id
         JOIN employee e ON e.id = lc.owner_id
         JOIN person p ON p.id = e.person_id
         WHERE le.external_learner_id = $1
         ORDER BY le.id DESC`,
        [Number(session.externalLearnerId)]
      );

      return {
        learner: lRes.rows[0],
        enrollments: enrRes.rows,
      };
    });
  }

  async updatePublicLearnerMe(
    dto: PublicUpdateLearnerProfileDto,
    authHeader?: string,
    cookies?: Record<string, string>
  ) {
    const session = this.requireLearnerToken(authHeader, cookies);

    return this.tenantDb.execute(async ({ query }) => {
      const settings = await this.getPortalSettingsInTx(query);
      const lRes = await query(`SELECT * FROM external_learner WHERE id = $1`, [Number(session.externalLearnerId)]);
      if (lRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Learner Account Not Found', code: 'LEARNER_NOT_FOUND', message: 'Account not found.' },
          HttpStatus.UNAUTHORIZED
        );
      }
      const existing = lRes.rows[0];
      let nextHash: string | null = null;

      if (dto.new_password) {
        if (dto.new_password.length < settings.min_password_length) {
          throw new HttpException(
            {
              title: 'Weak Password',
              code: 'WEAK_PASSWORD',
              message: `New password must be at least ${settings.min_password_length} characters.`,
            },
            HttpStatus.BAD_REQUEST
          );
        }
        if (existing.password_hash) {
          const ok = dto.current_password && (await bcrypt.compare(dto.current_password, existing.password_hash));
          if (!ok) {
            throw new HttpException(
              {
                title: 'Incorrect Current Password',
                code: 'INVALID_CURRENT_PASSWORD',
                message: 'Current password is incorrect.',
              },
              HttpStatus.BAD_REQUEST
            );
          }
        }
        nextHash = await bcrypt.hash(dto.new_password, 10);
      }

      const upd = await query(
        `UPDATE external_learner
         SET name = COALESCE($1, name),
             phone = COALESCE($2, phone),
             password_hash = COALESCE($3, password_hash)
         WHERE id = $4
         RETURNING id::text, name, email::text AS email, phone, created_at`,
        [dto.name?.trim() || null, dto.phone?.trim() || null, nextHash, Number(session.externalLearnerId)]
      );

      await this.writeAuditLogInTx(
        query,
        'online_courses.external_learner',
        Number(session.externalLearnerId),
        'PUBLIC_PROFILE_UPDATE',
        { name: upd.rows[0].name, password_changed: Boolean(nextHash) },
        null
      );

      return { learner: upd.rows[0] };
    });
  }

  async publicSelfEnroll(slug: string, authHeader?: string, cookies?: Record<string, string>) {
    const session = this.requireLearnerToken(authHeader, cookies);

    return this.tenantDb.execute(async ({ query }) => {
      const cRes = await query(
        `SELECT id, title, public_slug, is_published, visibility, self_enrol
         FROM lms_course
         WHERE public_slug = $1 AND is_published = true AND visibility IN ('public', 'global')
         LIMIT 1`,
        [slug]
      );
      if (cRes.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Public Course Not Found',
            code: 'PUBLIC_COURSE_NOT_FOUND',
            message: `Published public course '${slug}' is not available.`,
          },
          HttpStatus.NOT_FOUND
        );
      }
      const course = cRes.rows[0];
      if (!course.self_enrol) {
        throw new HttpException(
          {
            title: 'Self-Enrolment Closed',
            code: 'SELF_ENROL_DISABLED',
            message: 'Self-enrolment is disabled for this course. Please contact the college coordinator.',
          },
          HttpStatus.FORBIDDEN
        );
      }

      const dupRes = await query(
        `SELECT id FROM lms_enrollment WHERE lms_course_id = $1 AND external_learner_id = $2 LIMIT 1`,
        [Number(course.id), Number(session.externalLearnerId)]
      );
      if (dupRes.rows.length > 0) {
        throw new HttpException(
          {
            title: 'Already Enrolled',
            code: 'ALREADY_ENROLLED',
            message: 'You are already enrolled in this online course.',
          },
          HttpStatus.CONFLICT
        );
      }

      const ins = await query(
        `INSERT INTO lms_enrollment (lms_course_id, external_learner_id, progress_pct, points)
         VALUES ($1, $2, 0, 0)
         RETURNING id::text, lms_course_id::text, external_learner_id::text, progress_pct::text, points, completed_at, certificate_file_id::text`,
        [Number(course.id), Number(session.externalLearnerId)]
      );

      await this.writeAuditLogInTx(
        query,
        'online_courses.lms_enrollment',
        Number(ins.rows[0].id),
        'SELF_ENROLL',
        { external_learner_id: session.externalLearnerId, public_slug: slug },
        null
      );

      return {
        enrollment: ins.rows[0],
        course: {
          id: String(course.id),
          title: course.title,
          public_slug: course.public_slug,
        },
      };
    });
  }

  async getPublicCoursePlayer(slug: string, authHeader?: string, cookies?: Record<string, string>) {
    const session = this.requireLearnerToken(authHeader, cookies);

    return this.tenantDb.execute(async ({ query }) => {
      const cRes = await query(
        `SELECT
           lc.id::text,
           lc.title,
           lc.description,
           lc.public_slug,
           lc.visibility,
           lc.config,
           TRIM(CONCAT(p.first_name, ' ', COALESCE(p.last_name, ''))) AS instructor_name
         FROM lms_course lc
         JOIN employee e ON e.id = lc.owner_id
         JOIN person p ON p.id = e.person_id
         WHERE lc.public_slug = $1 AND lc.is_published = true AND lc.visibility IN ('public', 'global')
         LIMIT 1`,
        [slug]
      );
      if (cRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Public Course Not Found', code: 'PUBLIC_COURSE_NOT_FOUND', message: 'Course not found.' },
          HttpStatus.NOT_FOUND
        );
      }
      const course = cRes.rows[0];

      const enrRes = await query(
        `SELECT id::text, progress_pct::text, points, completed_at, certificate_file_id::text
         FROM lms_enrollment
         WHERE lms_course_id = $1 AND external_learner_id = $2
         LIMIT 1`,
        [Number(course.id), Number(session.externalLearnerId)]
      );
      if (enrRes.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Not Enrolled',
            code: 'NOT_ENROLLED',
            message: 'Please enrol in this course before accessing learning materials.',
          },
          HttpStatus.FORBIDDEN
        );
      }
      const enrollment = enrRes.rows[0];

      const modsRes = await query(
        `SELECT id::text, seq, title
         FROM lms_module
         WHERE lms_course_id = $1
         ORDER BY seq ASC, id ASC`,
        [Number(course.id)]
      );
      const lessonsRes = await query(
        `SELECT ct.id::text, ct.module_id::text, ct.seq, ct.kind, ct.title, ct.url, sf.file_name
         FROM lms_content ct
         JOIN lms_module m ON m.id = ct.module_id
         LEFT JOIN stored_file sf ON sf.id = ct.file_id
         WHERE m.lms_course_id = $1 AND ct.approval_status = 'approved'
         ORDER BY m.seq ASC, ct.seq ASC, ct.id ASC`,
        [Number(course.id)]
      );
      const progRes = await query(
        `SELECT DISTINCT ON (content_id) content_id::text, attempt_no, score::text, completed_at
         FROM lms_progress
         WHERE enrollment_id = $1
         ORDER BY content_id, attempt_no DESC`,
        [Number(enrollment.id)]
      );
      const completedMap = new Map(progRes.rows.map((r: any) => [String(r.content_id), r]));

      const sequential = Boolean(course.config?.sequential_unlock);
      let prevDone = true;
      const decoratedLessons = lessonsRes.rows.map((l: any) => {
        const prog = completedMap.get(String(l.id)) || null;
        const isCompleted = Boolean(prog?.completed_at);
        const isLocked = sequential && !prevDone;
        prevDone = isCompleted;
        return {
          ...l,
          is_completed: isCompleted,
          is_locked: isLocked,
          completed_at: prog?.completed_at || null,
          score: prog?.score || null,
        };
      });

      return {
        course,
        enrollment,
        watermark: `${session.name} (${session.email})`,
        modules: modsRes.rows.map((m: any) => ({
          ...m,
          lessons: decoratedLessons.filter((l: any) => l.module_id === m.id),
        })),
      };
    });
  }

  async publicRecordProgress(
    enrollmentId: string,
    dto: PublicRecordCourseProgressDto,
    authHeader?: string,
    cookies?: Record<string, string>
  ) {
    const session = this.requireLearnerToken(authHeader, cookies);

    return this.tenantDb.execute(async ({ query }) => {
      const enrRes = await query(
        `SELECT id, lms_course_id, external_learner_id, progress_pct, points, completed_at, certificate_file_id
         FROM lms_enrollment
         WHERE id = $1 AND external_learner_id = $2`,
        [Number(enrollmentId), Number(session.externalLearnerId)]
      );
      if (enrRes.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Enrollment Not Found',
            code: 'ENROLLMENT_NOT_FOUND',
            message: 'Enrollment not found for your external learner account.',
          },
          HttpStatus.NOT_FOUND
        );
      }
      const enr = enrRes.rows[0];

      if (dto.content_id) {
        const ctCheck = await query(
          `SELECT ct.id
           FROM lms_content ct
           JOIN lms_module m ON m.id = ct.module_id
           WHERE ct.id = $1 AND m.lms_course_id = $2 AND ct.approval_status = 'approved'`,
          [Number(dto.content_id), Number(enr.lms_course_id)]
        );
        if (ctCheck.rows.length === 0) {
          throw new HttpException(
            { title: 'Lesson Not Found', code: 'CONTENT_NOT_FOUND', message: 'Lesson does not belong to this course.' },
            HttpStatus.NOT_FOUND
          );
        }

        await query(
          `INSERT INTO lms_progress (enrollment_id, content_id, attempt_no, score, completed_at)
           VALUES ($1, $2, 1, $3, now())
           ON CONFLICT (enrollment_id, content_id, attempt_no)
           DO UPDATE SET score = COALESCE(EXCLUDED.score, lms_progress.score), completed_at = COALESCE(lms_progress.completed_at, now())`,
          [Number(enrollmentId), Number(dto.content_id), dto.score ?? null]
        );
      }

      const totalsRes = await query(
        `SELECT
           (SELECT COUNT(*)::int FROM lms_content ct JOIN lms_module m ON m.id = ct.module_id WHERE m.lms_course_id = $1 AND ct.approval_status = 'approved') AS total_lessons,
           (SELECT COUNT(DISTINCT content_id)::int FROM lms_progress WHERE enrollment_id = $2 AND completed_at IS NOT NULL) AS done_lessons`,
        [Number(enr.lms_course_id), Number(enrollmentId)]
      );
      const totalLessons = totalsRes.rows[0]?.total_lessons || 0;
      const doneLessons = totalsRes.rows[0]?.done_lessons || 0;

      if (dto.mark_completed && totalLessons > 0) {
        const allApproved = await query(
          `SELECT ct.id
           FROM lms_content ct
           JOIN lms_module m ON m.id = ct.module_id
           WHERE m.lms_course_id = $1 AND ct.approval_status = 'approved'`,
          [Number(enr.lms_course_id)]
        );
        for (const row of allApproved.rows) {
          await query(
            `INSERT INTO lms_progress (enrollment_id, content_id, attempt_no, completed_at)
             VALUES ($1, $2, 1, now())
             ON CONFLICT (enrollment_id, content_id, attempt_no)
             DO UPDATE SET completed_at = COALESCE(lms_progress.completed_at, now())`,
            [Number(enrollmentId), Number(row.id)]
          );
        }
      }

      const nextPct = dto.mark_completed
        ? 100
        : totalLessons > 0
        ? Math.min(100, Number(((doneLessons / totalLessons) * 100).toFixed(2)))
        : Number(enr.progress_pct);

      const effectiveCompletedLessons = dto.mark_completed ? Math.max(totalLessons, 1) : doneLessons;
      const nextPoints = Math.max(Number(enr.points || 0), effectiveCompletedLessons * 10 + (nextPct >= 100 ? 20 : 0));
      const isComplete = nextPct >= 100;

      const updRes = await query(
        `UPDATE lms_enrollment
         SET progress_pct = $1,
             points = $2,
             completed_at = CASE WHEN $3::boolean THEN COALESCE(completed_at, now()) ELSE completed_at END
         WHERE id = $4
         RETURNING id::text, lms_course_id::text, progress_pct::text, points, completed_at, certificate_file_id::text`,
        [nextPct.toFixed(2), nextPoints, isComplete, Number(enrollmentId)]
      );

      let certificate: any = null;
      const settings = await this.getPortalSettingsInTx(query);
      if (isComplete && !enr.certificate_file_id && settings.auto_issue_certificate_on_completion) {
        certificate = await this.issueCertificateInTx(query, Number(enrollmentId), null, null);
      }

      await this.writeAuditLogInTx(
        query,
        'online_courses.lms_progress',
        Number(enrollmentId),
        'RECORD_PROGRESS',
        {
          external_learner_id: session.externalLearnerId,
          content_id: dto.content_id || null,
          progress_pct: nextPct,
          points: nextPoints,
        },
        null
      );

      return {
        enrollment: certificate
          ? { ...updRes.rows[0], certificate_file_id: certificate.file_id }
          : updRes.rows[0],
        certificate,
      };
    });
  }

  async publicDownloadCertificate(enrollmentId: string, authHeader?: string, cookies?: Record<string, string>) {
    const session = this.requireLearnerToken(authHeader, cookies);

    return this.tenantDb.execute(async ({ query }) => {
      const check = await query(
        `SELECT id FROM lms_enrollment WHERE id = $1 AND external_learner_id = $2`,
        [Number(enrollmentId), Number(session.externalLearnerId)]
      );
      if (check.rows.length === 0) {
        throw new HttpException(
          { title: 'Enrollment Not Found', code: 'ENROLLMENT_NOT_FOUND', message: 'Enrollment not found.' },
          HttpStatus.NOT_FOUND
        );
      }
      const cert = await this.issueCertificateInTx(query, Number(enrollmentId), null, null);
      await this.writeAuditLogInTx(
        query,
        'online_courses.certificate',
        Number(enrollmentId),
        'LEARNER_CERTIFICATE_DOWNLOAD',
        { external_learner_id: session.externalLearnerId, certificate_no: cert.certificate_no },
        null
      );
      return cert;
    });
  }

  async publicRateCourse(
    slug: string,
    dto: PublicRateOnlineCourseDto,
    authHeader?: string,
    cookies?: Record<string, string>
  ) {
    const session = this.requireLearnerToken(authHeader, cookies);

    return this.tenantDb.execute(async ({ query }) => {
      const cRes = await query(
        `SELECT id FROM lms_course WHERE public_slug = $1 AND is_published = true AND visibility IN ('public', 'global') LIMIT 1`,
        [slug]
      );
      if (cRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Public Course Not Found', code: 'PUBLIC_COURSE_NOT_FOUND', message: 'Course not found.' },
          HttpStatus.NOT_FOUND
        );
      }
      const courseId = Number(cRes.rows[0].id);

      const enrCheck = await query(
        `SELECT id FROM lms_enrollment WHERE lms_course_id = $1 AND external_learner_id = $2 LIMIT 1`,
        [courseId, Number(session.externalLearnerId)]
      );
      if (enrCheck.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Enrollment Required',
            code: 'NOT_ENROLLED',
            message: 'Only enrolled external learners can rate this course.',
          },
          HttpStatus.FORBIDDEN
        );
      }

      const existing = await query(
        `SELECT id FROM lms_rating WHERE lms_course_id = $1 AND external_learner_id = $2 LIMIT 1`,
        [courseId, Number(session.externalLearnerId)]
      );

      let ratingRow: any;
      if (existing.rows.length > 0) {
        const upd = await query(
          `UPDATE lms_rating
           SET rating = $1, comment = $2, created_at = now()
           WHERE id = $3
           RETURNING id::text, lms_course_id::text, external_learner_id::text, rating, comment, created_at`,
          [dto.rating, dto.comment?.trim() || null, Number(existing.rows[0].id)]
        );
        ratingRow = upd.rows[0];
      } else {
        const ins = await query(
          `INSERT INTO lms_rating (lms_course_id, external_learner_id, rating, comment)
           VALUES ($1, $2, $3, $4)
           RETURNING id::text, lms_course_id::text, external_learner_id::text, rating, comment, created_at`,
          [courseId, Number(session.externalLearnerId), dto.rating, dto.comment?.trim() || null]
        );
        ratingRow = ins.rows[0];
      }

      await this.writeAuditLogInTx(
        query,
        'online_courses.lms_rating',
        Number(ratingRow.id),
        'RATE_COURSE',
        { external_learner_id: session.externalLearnerId, rating: dto.rating, public_slug: slug },
        null
      );

      return ratingRow;
    });
  }
}
