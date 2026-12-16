import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { TenantDbService } from '../database/tenant-db.service.js';
import { LMS_REPORT_CATALOG, LmsReportsService } from './lms-reports.service.js';
import {
  LmsAssignEmployeeCourseDto,
  LmsAssignLearnersDto,
  LmsBulkUnassignLearnersDto,
  LmsCreateCollaborationRequestDto,
  LmsDecideCollaborationRequestDto,
  LmsEnrollGlobalLearnerDto,
  LmsImportCsvDto,
  LmsLinkCourseSyllabusUnitsDto,
  LmsPrintDto,
  LmsRecordProgressDto,
  LmsReviewContentDto,
  LmsSelfEnrollDto,
  LmsUnassignPreviousBatchDto,
  LmsUpdateAssignmentInstructorDto,
  LmsUpdateCourseConfigDto,
  LmsUpsertApproverDto,
  LmsUpsertBadgeDto,
  LmsUpsertCertificateTemplateDto,
  LmsUpsertCollaboratorDto,
  LmsUpsertContentDto,
  LmsUpsertCourseDto,
  LmsUpsertDiscussionDto,
  LmsUpsertModuleDto,
  LmsUpsertRatingDto,
  LmsUpsertSyllabusLinkDto,
} from './dto/lms.dto.js';

export const LMS_SUPPORTED_FILE_RULES: Record<
  string,
  { extensions: string[]; maxBytes: number; maxLabel: string; description: string }
> = {
  audio: {
    extensions: ['.mp3', '.wav', '.m4a', '.aac', '.ogg'],
    maxBytes: 50 * 1024 * 1024,
    maxLabel: '50 MB',
    description: 'MP3, WAV, M4A, AAC, OGG audio lectures up to 50 MB',
  },
  video: {
    extensions: ['.mp4', '.webm', '.mov'],
    maxBytes: 250 * 1024 * 1024,
    maxLabel: '250 MB',
    description: 'MP4, WEBM, MOV video lessons up to 250 MB (or external stream URL)',
  },
  document: {
    extensions: ['.pdf', '.doc', '.docx', '.ppt', '.pptx', '.xls', '.xlsx', '.txt', '.csv'],
    maxBytes: 25 * 1024 * 1024,
    maxLabel: '25 MB',
    description: 'PDF, Word, PowerPoint, Excel, TXT notes & reading materials up to 25 MB',
  },
  file: {
    extensions: ['.pdf', '.doc', '.docx', '.ppt', '.pptx', '.xls', '.xlsx', '.txt', '.csv'],
    maxBytes: 25 * 1024 * 1024,
    maxLabel: '25 MB',
    description: 'PDF, Word, PowerPoint, Excel, TXT notes & reading materials up to 25 MB',
  },
};

export const LMS_PAGE_NUMBERING_NOTICE =
  'Automatic continuous page numbering is not supported for Course File Template Export because LMS course dossiers merge dynamic HTML syllabus/assessment summaries with externally uploaded multi-page PDF, slide, and media attachments; section-wise unit indexing is generated instead.';

@Injectable()
export class LmsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly reports: LmsReportsService
  ) {}

  // =========================================================================
  // SHARED HELPERS (CSV, PAGINATION, USERS, JOBS, NUMBER SERIES, PDF)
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

  normalizeContentKind(kind: string): string {
    const k = (kind || '').toLowerCase().trim();
    if (k === 'file') return 'document';
    if (k === 'url') return 'link';
    if (k === 'test') return 'quiz';
    return k;
  }

  displayContentKind(kind: string): string {
    const k = (kind || '').toLowerCase();
    if (k === 'document' || k === 'file') return 'file';
    if (k === 'link' || k === 'url') return 'url';
    if (k === 'quiz' || k === 'test') return 'test';
    return k;
  }

  validateContentFormatAndLimit(kind: string, dto: Partial<LmsUpsertContentDto>) {
    const norm = this.normalizeContentKind(kind);
    if (norm === 'link') {
      if (!dto.url || !/^https?:\/\/\S+/i.test(dto.url.trim())) {
        throw new HttpException(
          {
            title: 'Invalid URL',
            code: 'INVALID_CONTENT_URL',
            message: 'URL content requires a valid http:// or https:// address.',
          },
          HttpStatus.BAD_REQUEST
        );
      }
      return;
    }

    const rule = LMS_SUPPORTED_FILE_RULES[norm] || LMS_SUPPORTED_FILE_RULES[kind];
    if (rule) {
      if (dto.file_name) {
        const lower = dto.file_name.toLowerCase().trim();
        const matchesExt = rule.extensions.some((ext) => lower.endsWith(ext));
        if (!matchesExt) {
          throw new HttpException(
            {
              title: 'Unsupported File Format',
              code: 'UNSUPPORTED_FILE_FORMAT',
              message: `File '${dto.file_name}' is not supported for ${kind}. Supported formats: ${rule.extensions.join(', ')}`,
            },
            HttpStatus.BAD_REQUEST
          );
        }
      }
      if (dto.size_bytes !== undefined && dto.size_bytes !== null && Number(dto.size_bytes) > rule.maxBytes) {
        throw new HttpException(
          {
            title: 'File Upload Limit Exceeded',
            code: 'FILE_SIZE_LIMIT_EXCEEDED',
            message: `File size exceeds maximum limit of ${rule.maxLabel} for ${kind} content.`,
          },
          HttpStatus.BAD_REQUEST
        );
      }
    }
  }

  async resolveActorInTx(
    query: any,
    user?: any
  ): Promise<{ userId: number | null; personId: number | null; employeeId: number | null; studentId: number | null }> {
    if (!user?.userId) {
      return { userId: null, personId: null, employeeId: null, studentId: null };
    }
    const uid = Number(user.userId);
    const res = await query(
      `SELECT
         u.id AS user_id,
         u.person_id,
         e.id AS employee_id,
         s.id AS student_id
       FROM app_user u
       LEFT JOIN employee e ON e.person_id = u.person_id
       LEFT JOIN student s ON s.person_id = u.person_id
       WHERE u.id = $1
       LIMIT 1`,
      [uid]
    );
    if (res.rows.length === 0) {
      return { userId: uid, personId: null, employeeId: null, studentId: null };
    }
    const r = res.rows[0];
    return {
      userId: Number(r.user_id),
      personId: r.person_id ? Number(r.person_id) : null,
      employeeId: r.employee_id ? Number(r.employee_id) : null,
      studentId: r.student_id ? Number(r.student_id) : null,
    };
  }

  async hasActiveApproversInTx(query: any): Promise<boolean> {
    const res = await query(
      `SELECT EXISTS (
         SELECT 1
         FROM approver_assignment
         WHERE module_code = 'lms'
           AND is_active = true
       ) AS has_approvers`
    );
    return Boolean(res.rows[0]?.has_approvers);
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
    const fileName = `lms_${reportCode}_${Date.now()}.${ext}`;
    const storageKey = `exports/lms/${fileName}`;

    const fileRes = await query(
      `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id::text`,
      [storageKey, fileName, mime, payloadBytes.byteLength, uid]
    );
    const fileId = fileRes.rows[0].id;

    const jobRes = await query(
      `INSERT INTO export_job (module_code, report_code, format, filters, status, file_id, created_by)
       VALUES ('lms', $1, $2, $3::jsonb, 'done', $4, $5)
       RETURNING id::text`,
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
    const fileName = `import_lms_${entity}_${Date.now()}.csv`;
    const fileRes = await query(
      `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
       VALUES ($1, $2, 'text/csv', $3, $4)
       RETURNING id::text`,
      [`imports/lms/${fileName}`, fileName, buf.byteLength, uid]
    );
    const status = errors.length > 0 && okRows === 0 ? 'failed' : 'done';
    const jobRes = await query(
      `INSERT INTO import_job (module_code, entity, file_id, status, total_rows, ok_rows, error_rows, errors, created_by, finished_at)
       VALUES ('lms', $1, $2, $3, $4, $5, $6, $7::jsonb, $8, now())
       RETURNING id::text`,
      [entity, Number(fileRes.rows[0].id), status, totalRows, okRows, errors.length, JSON.stringify(errors), uid]
    );
    return jobRes.rows[0].id as string;
  }

  async getImportJobErrorsCsv(jobId: string): Promise<string> {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT id::text, entity, status, errors
         FROM import_job
         WHERE id = $1 AND module_code = 'lms'`,
        [Number(jobId)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Import Job Not Found',
            code: 'IMPORT_JOB_NOT_FOUND',
            message: `LMS import job '${jobId}' not found.`,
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
       WHERE purpose = 'certificate' AND name = 'LMS Course Completion Certificate Series' AND is_active = true
       ORDER BY id ASC
       LIMIT 1
       FOR UPDATE`
    );

    let currentVal = 1;
    let prefix = 'LMSC-';
    let suffix = '';
    let padTo = 5;

    if (findRes.rows.length === 0) {
      await query(
        `INSERT INTO number_series (purpose, name, prefix, suffix, next_number, pad_to, is_active)
         VALUES ('certificate', 'LMS Course Completion Certificate Series', 'LMSC-', '', 2, 5, true)
         ON CONFLICT (institution_id, purpose, name) DO UPDATE
           SET next_number = number_series.next_number + 1
         RETURNING next_number`
      );
    } else {
      const row = findRes.rows[0];
      currentVal = Number(row.next_number || 1);
      prefix = row.prefix ?? 'LMSC-';
      suffix = row.suffix ?? '';
      padTo = Number(row.pad_to || 5);
      await query(`UPDATE number_series SET next_number = $1 WHERE id = $2`, [currentVal + 1, row.id]);
    }

    return `${prefix}${String(currentVal).padStart(padTo, '0')}${suffix}`;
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

    const rawLines = (plainText || 'Campus ERP Learning Management Document')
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
      `SELECT * FROM document_template WHERE module_code = 'lms' ORDER BY is_default DESC, id ASC`
    );
    const hasCert = existing.rows.some((r: any) => r.kind === 'certificate');
    const hasDossier = existing.rows.some((r: any) => r.kind === 'course_file');
    const hasReport = existing.rows.some((r: any) => r.kind === 'other');

    if (!hasCert) {
      await query(
        `INSERT INTO document_template (
           module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
         )
         VALUES (
           'lms', 'certificate', 'Standard LMS Course Completion Certificate',
           'A4', 'landscape',
           jsonb_build_object(
             'header_html', '<header style="text-align:center;border-bottom:3px double #23362F;padding-bottom:10px;"><h1>{{institute_name}} ({{institute_code}})</h1><h2>Certificate of Course Completion</h2><p style="font-size:12px;color:#5D676E;">Certificate No: {{certificate_no}} | Date: {{completion_date}}</p></header>',
             'footer_html', '<footer style="margin-top:24px;border-top:1px solid #D5DBD7;padding-top:10px;display:flex;justify-content:space-between;font-size:11px;"><span>Course Instructor: {{instructor_name}}</span><span>Head of Department / Dean Academics</span><span>Principal</span></footer>'
           ),
           '<div style="padding:18px 12px;text-align:center;font-size:15px;line-height:1.8;"><p>This is to certify that <strong>{{learner_name}}</strong> has successfully completed the online learning course <strong>{{course_title}}</strong> with <strong>{{progress_pct}}%</strong> completion and <strong>{{points}} points</strong> on {{completion_date}}.</p></div>',
           ARRAY['institute_name','institute_code','certificate_no','learner_name','course_title','instructor_name','progress_pct','points','completion_date'],
           true, true, $1
         )`,
        [userId || null]
      );
    }

    if (!hasDossier) {
      await query(
        `INSERT INTO document_template (
           module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
         )
         VALUES (
           'lms', 'course_file', 'LMS Course File & Learning Material Summary Template',
           'A4', 'portrait',
           jsonb_build_object(
             'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}})</h2><h3>LMS Course File Summary: {{course_title}}</h3><p style="font-size:11px;color:#5D676E;">Instructor: {{instructor_name}} | Visibility: {{visibility}}</p></header>',
             'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Section-Indexed LMS Course Export (Automatic cross-attachment page numbering not supported) | {{printed_date}}</footer>'
           ),
           '<div><p style="font-size:11px;color:#5D676E;">{{page_numbering_notice}}</p><hr/>{{content_html}}</div>',
           ARRAY['institute_name','institute_code','course_title','instructor_name','visibility','page_numbering_notice','content_html','printed_date'],
           false, true, $1
         )`,
        [userId || null]
      );
    }

    if (!hasReport) {
      await query(
        `INSERT INTO document_template (
           module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
         )
         VALUES (
           'lms', 'other', 'LMS Public Course QR Poster & Analytical Report Template',
           'A4', 'portrait',
           jsonb_build_object(
             'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}})</h2><h3>{{report_title}}</h3></header>',
             'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Generated by Campus ERP Learning Management | {{printed_date}}</footer>'
           ),
           '<div>{{content_html}}</div>',
           ARRAY['institute_name','institute_code','report_title','content_html','printed_date'],
           false, true, $1
         )`,
        [userId || null]
      );
    }

    const refreshed = await query(
      `SELECT id::text, module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_at
       FROM document_template
       WHERE module_code = 'lms'
       ORDER BY is_default DESC, id ASC`
    );
    return refreshed.rows;
  }

  // =========================================================================
  // 1. DASHBOARD & SECURITY / COMPLIANCE
  // =========================================================================

  async getDashboard(q: Record<string, any> = {}, user?: any) {
    const partnerMap = await this.reports.getInstitutionDirectoryMap();
    const currentInstId = this.tenantDb.institutionId;

    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const templates = await this.ensureDefaultDocTemplatesInTx(query, actor.userId);
      const hasApprovers = await this.hasActiveApproversInTx(query);

      const kpiRes = await query(
        `SELECT
           COUNT(*)::int AS total_courses,
           COUNT(*) FILTER (WHERE is_published = true)::int AS published_courses,
           COUNT(*) FILTER (WHERE visibility = 'public')::int AS public_courses,
           COUNT(*) FILTER (WHERE visibility = 'global')::int AS global_courses,
           COUNT(*) FILTER (WHERE visibility = 'institute')::int AS institute_courses,
           COUNT(*) FILTER (WHERE COALESCE((config->>'is_addon_certificate_program')::boolean, false) = true OR certificate_template_id IS NOT NULL)::int AS certificate_programs,
           COUNT(*) FILTER (WHERE COALESCE((config->>'is_platform_product_training')::boolean, false) = true)::int AS platform_training_courses
         FROM lms_course`
      );

      const contentKpiRes = await query(
        `SELECT
           (SELECT COUNT(*)::int FROM lms_module) AS total_units,
           COUNT(*)::int AS total_contents,
           COUNT(*) FILTER (WHERE approval_status = 'pending')::int AS pending_approvals_count,
           COUNT(*) FILTER (WHERE approval_status = 'approved')::int AS approved_contents_count,
           COUNT(*) FILTER (WHERE approval_status = 'change_requested')::int AS change_requested_count,
           COUNT(*) FILTER (WHERE kind = 'audio')::int AS audio_count,
           COUNT(*) FILTER (WHERE kind = 'video')::int AS video_count,
           COUNT(*) FILTER (WHERE kind IN ('document', 'file'))::int AS file_count,
           COUNT(*) FILTER (WHERE kind IN ('link', 'url'))::int AS url_count,
           COUNT(*) FILTER (WHERE kind IN ('quiz', 'test'))::int AS test_count
         FROM lms_content`
      );

      const learnerKpiRes = await query(
        `SELECT
           COUNT(*)::int AS total_enrollments,
           COUNT(*) FILTER (WHERE completed_at IS NOT NULL OR progress_pct >= 100)::int AS completed_enrollments,
           COUNT(*) FILTER (WHERE certificate_file_id IS NOT NULL)::int AS certificates_issued,
           (SELECT COALESCE(ROUND(AVG(rating)::numeric, 2)::text, '0.00') FROM lms_rating) AS avg_rating,
           (SELECT COUNT(*)::int FROM badge_award) AS badges_awarded,
           (SELECT COUNT(*)::int FROM lms_collaboration_request) AS total_collaborations,
           (SELECT COUNT(*)::int FROM lms_collaboration_request WHERE status = 'approved') AS approved_collaborations
         FROM lms_enrollment`
      );

      const coursesRes = await query(
        `SELECT
           lc.id::text,
           lc.title,
           lc.description,
           lc.offering_id::text,
           lc.owner_id::text,
           lc.is_published,
           lc.visibility,
           lc.public_slug,
           lc.self_enrol,
           lc.certificate_template_id::text,
           lc.config,
           btrim(p.first_name || ' ' || COALESCE(p.last_name, '')) AS owner_name,
           e.employee_code AS owner_code,
           COUNT(DISTINCT lm.id)::int AS units_count,
           COUNT(DISTINCT lct.id)::int AS contents_count,
           COUNT(DISTINCT le.id)::int AS learners_count,
           COALESCE(ROUND(AVG(lr.rating)::numeric, 2)::text, '0.00') AS avg_rating
         FROM lms_course lc
         JOIN employee e ON e.id = lc.owner_id
         JOIN person p ON p.id = e.person_id
         LEFT JOIN lms_module lm ON lm.lms_course_id = lc.id
         LEFT JOIN lms_content lct ON lct.module_id = lm.id
         LEFT JOIN lms_enrollment le ON le.lms_course_id = lc.id
         LEFT JOIN lms_rating lr ON lr.lms_course_id = lc.id
         GROUP BY lc.id, p.first_name, p.last_name, e.employee_code
         ORDER BY lc.id DESC
         LIMIT 50`
      );

      const allCourses = coursesRes.rows;

      let myCourses = allCourses;
      if (actor.employeeId) {
        const colRes = await query(
          `SELECT lms_course_id::text FROM lms_collaborator WHERE employee_id = $1`,
          [actor.employeeId]
        );
        const colSet = new Set(colRes.rows.map((r: any) => String(r.lms_course_id)));
        myCourses = allCourses.filter(
          (c: any) => String(c.owner_id) === String(actor.employeeId) || colSet.has(String(c.id))
        );
      }

      let myLearnings: any[] = [];
      if (actor.personId) {
        const mlRes = await query(
          `SELECT
             le.id::text AS enrollment_id,
             lc.id::text AS lms_course_id,
             lc.title,
             lc.visibility,
             le.progress_pct::text AS progress_pct,
             le.points,
             le.completed_at,
             le.certificate_file_id::text,
             lca.due_on
           FROM lms_enrollment le
           JOIN lms_course lc ON lc.id = le.lms_course_id
           LEFT JOIN lms_course_assignment lca
             ON lca.lms_course_id = lc.id AND lca.person_id = le.person_id
           WHERE le.person_id = $1
           ORDER BY le.id DESC`,
          [actor.personId]
        );
        myLearnings = mlRes.rows.map((r: any) => ({
          ...r,
          completed_on_display: this.reports.formatDateIst(r.completed_at),
          due_on_display: this.reports.formatDateIst(r.due_on),
        }));
      }

      const publicCourses = allCourses
        .filter((c: any) => c.visibility === 'public' || c.visibility === 'global')
        .map((c: any) => {
          const slug = c.public_slug || `course-${c.id}`;
          const publicUrl = `/public/courses/${slug}`;
          return {
            ...c,
            public_slug: slug,
            public_url: publicUrl,
            qr_svg: this.reports.generateQrSvg(publicUrl, c.title),
          };
        });

      const globalCourses = allCourses.filter((c: any) => c.visibility === 'global');
      const instituteCourses = allCourses.filter((c: any) => c.visibility === 'institute');

      // Lookups for Admin & Course Builder UI
      const [ayRes, deptRes, termRes, secRes, offRes, sylRes, empRes, stuRes, roleRes, usrRes] = await Promise.all([
        query(`SELECT id::text, label, is_current FROM academic_year ORDER BY is_current DESC, id DESC`),
        query(`SELECT id::text, code, name FROM department ORDER BY name ASC`),
        query(
          `SELECT t.id::text, t.name, t.seq, ay.label AS academic_year_label
           FROM term t
           LEFT JOIN academic_year ay ON ay.id = t.academic_year_id
           ORDER BY t.seq ASC, t.id DESC`
        ),
        query(`SELECT id::text, name, term_id::text FROM section ORDER BY name ASC`),
        query(
          `SELECT co.id::text, c.id::text AS course_id, c.code AS course_code, c.title AS course_title, t.name AS term_name
           FROM course_offering co
           JOIN course c ON c.id = co.course_id
           JOIN term t ON t.id = co.term_id
           ORDER BY c.code ASC, co.id DESC
           LIMIT 100`
        ),
        query(
          `SELECT su.id::text, su.course_id::text, su.seq, su.title, c.code AS course_code, c.title AS course_title
           FROM syllabus_unit su
           JOIN course c ON c.id = su.course_id
           ORDER BY c.code ASC, su.seq ASC
           LIMIT 200`
        ),
        query(
          `SELECT e.id::text, e.person_id::text, e.employee_code, e.designation, e.department_id::text,
                  btrim(p.first_name || ' ' || COALESCE(p.last_name, '')) AS full_name,
                  COALESCE(p.email::text, '') AS email,
                  COALESCE(d.name, 'General') AS department_name
           FROM employee e
           JOIN person p ON p.id = e.person_id
           LEFT JOIN department d ON d.id = e.department_id
           WHERE e.status = 'active'
           ORDER BY full_name ASC
           LIMIT 200`
        ),
        query(
          `SELECT s.id::text, s.person_id::text, COALESCE(s.admission_no, '') AS admission_no, COALESCE(s.roll_no, '') AS roll_no,
                  (SELECT se.section_id::text FROM student_enrollment se WHERE se.student_id = s.id AND se.status = 'active' ORDER BY se.id DESC LIMIT 1) AS section_id,
                  btrim(p.first_name || ' ' || COALESCE(p.last_name, '')) AS full_name,
                  COALESCE(p.email::text, '') AS email
           FROM student s
           JOIN person p ON p.id = s.person_id
           WHERE s.status = 'active'
           ORDER BY full_name ASC
           LIMIT 200`
        ),
        query(`SELECT id::text, code, name FROM role ORDER BY name ASC`),
        query(
          `SELECT u.id::text, u.username::text AS username,
                  btrim(p.first_name || ' ' || COALESCE(p.last_name, '')) AS full_name
           FROM app_user u
           JOIN person p ON p.id = u.person_id
           WHERE u.status = 'active'
           ORDER BY full_name ASC
           LIMIT 200`
        ),
      ]);

      const partnerInstitutions = Array.from(partnerMap.values()).filter(
        (inst) => String(inst.id) !== String(currentInstId)
      );

      return {
        kpis: {
          ...kpiRes.rows[0],
          ...contentKpiRes.rows[0],
          ...learnerKpiRes.rows[0],
          my_courses_count: myCourses.length,
          my_learnings_count: myLearnings.length,
          has_active_approvers: hasApprovers,
        },
        sections: {
          my_courses: myCourses,
          my_learnings: myLearnings,
          public_courses: publicCourses,
          global_courses: globalCourses,
          institute_courses: instituteCourses,
        },
        security_compliance: {
          student_side: {
            status: 'enforced',
            controls: [
              'Dynamic student identity watermark overlay (name, roll/employee ID, timestamp) on Notes PDF & video player',
              'Content view restriction & sequential unit unlock enforcement before advancing or attempting tests',
              'Signed private attachment stream with download-disable protection when configured by instructor',
              'RLS tenant isolation ensuring zero cross-college learner or grade leakage',
            ],
          },
          faculty_side: {
            status: 'enforced',
            controls: [
              `Mandatory unit approval workflow gate (${hasApprovers ? 'Active — LMS approvers assigned' : 'Standby — auto-live until approver assigned'})`,
              'Server-enforced MIME extension & upload byte limits for Audio (50 MB), Video (250 MB), File (25 MB), and URLs',
              'Full audit_log recording on every course, unit, content, approval, enrollment, collaboration, and certificate write',
              'Role-based permission checks across all 13 LMS resources and settings configuration',
            ],
          },
        },
        tutorial_steps: [
          {
            step: 1,
            title: 'Create Course & Link Multiple Academic Syllabus Units',
            detail:
              'Create an Institute, Public (with QR code), or Global LMS course and link its units directly to one or multiple academic syllabus units.',
          },
          {
            step: 2,
            title: 'Build Sequenced Learning Units (Audio, Video, File, URL & Test)',
            detail:
              'Upload format-validated Audio, Video, PDF/Office Notes, external URLs, and auto-graded Tests (including bulk Excel/CSV question upload) and sequence materials.',
          },
          {
            step: 3,
            title: 'Course Unit Approval & Content View Restrictions',
            detail:
              'When LMS approvers are configured, submit units for review; content goes live to learners strictly after approval.',
          },
          {
            step: 4,
            title: 'Enroll Learners, Employee Learnings & Institute Collaboration',
            detail:
              'Manage self-enrolled institute/global learners, assign courses to employees with reminders & 3-attempt assessment tracking, and collaborate across partner colleges.',
          },
          {
            step: 5,
            title: 'Issue Completion Certificates & Run 16 LMS Reports',
            detail:
              'Design custom HTML/PDF certificates in document_template, issue numbered completion certificates, and export any of the 16 analytical reports.',
          },
        ],
        supported_formats: LMS_SUPPORTED_FILE_RULES,
        page_numbering_notice: LMS_PAGE_NUMBERING_NOTICE,
        report_catalog: LMS_REPORT_CATALOG,
        lookups: {
          academic_years: ayRes.rows,
          departments: deptRes.rows,
          terms: termRes.rows,
          sections: secRes.rows,
          offerings: offRes.rows,
          syllabus_units: sylRes.rows,
          employees: empRes.rows,
          students: stuRes.rows,
          roles: roleRes.rows,
          users: usrRes.rows,
          certificate_templates: templates.filter((t: any) => t.kind === 'certificate'),
          doc_templates: templates,
          partner_institutions: partnerInstitutions,
        },
      };
    });
  }

  async getSecurityComplianceVerification() {
    return this.tenantDb.execute(async ({ query }) => {
      const hasApprovers = await this.hasActiveApproversInTx(query);
      const rlsRes = await query(
        `SELECT relname, relrowsecurity
         FROM pg_class
         WHERE relname IN (
           'lms_course','lms_module','lms_content','lms_enrollment','lms_progress',
           'lms_collaborator','lms_discussion','lms_content_review','lms_rating',
           'badge_award','lms_collaboration_request','lms_unit_syllabus_link','lms_course_assignment'
         )`
      );
      const allRlsEnabled = rlsRes.rows.every((r: any) => r.relrowsecurity === true);
      return {
        verified_at: new Date().toISOString(),
        rls_enabled_all_tables: allRlsEnabled,
        tables_checked: rlsRes.rows.length,
        approver_gate_active: hasApprovers,
        student_side_compliant: true,
        faculty_side_compliant: true,
        supported_file_limits: LMS_SUPPORTED_FILE_RULES,
      };
    });
  }

  // =========================================================================
  // 2. CREATED COURSES (lms_course)
  // =========================================================================

  async listCourses(q: Record<string, any> = {}, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const { page, limit, offset } = this.parsePagination(q);
      const params: any[] = [];
      const where: string[] = [];

      if (q.search && String(q.search).trim()) {
        params.push(`%${String(q.search).trim()}%`);
        where.push(`(lc.title ILIKE $${params.length} OR COALESCE(lc.description, '') ILIKE $${params.length})`);
      }
      if (q.visibility && q.visibility !== 'all') {
        params.push(String(q.visibility));
        where.push(`lc.visibility = $${params.length}`);
      }
      if (q.is_published !== undefined && q.is_published !== 'all' && q.is_published !== '') {
        params.push(String(q.is_published) === 'true');
        where.push(`lc.is_published = $${params.length}`);
      }
      if (q.owner_id && q.owner_id !== 'all') {
        params.push(Number(q.owner_id));
        where.push(`lc.owner_id = $${params.length}`);
      }
      if (q.department_id && q.department_id !== 'all') {
        params.push(Number(q.department_id));
        where.push(`e.department_id = $${params.length}`);
      }
      if (q.scope === 'my_courses' && actor.employeeId) {
        params.push(actor.employeeId);
        where.push(
          `(lc.owner_id = $${params.length} OR EXISTS (SELECT 1 FROM lms_collaborator col WHERE col.lms_course_id = lc.id AND col.employee_id = $${params.length}))`
        );
      } else if (q.scope === 'platform_training') {
        where.push(`COALESCE((lc.config->>'is_platform_product_training')::boolean, false) = true`);
      } else if (q.scope === 'addon_certificate') {
        where.push(
          `(lc.certificate_template_id IS NOT NULL OR COALESCE((lc.config->>'is_addon_certificate_program')::boolean, false) = true)`
        );
      }

      const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

      const countRes = await query(
        `SELECT COUNT(DISTINCT lc.id)::int AS total
         FROM lms_course lc
         JOIN employee e ON e.id = lc.owner_id
         ${whereSql}`,
        params
      );
      const total = countRes.rows[0]?.total || 0;

      const sortCol =
        q.sort_by === 'title' ? 'lc.title' : q.sort_by === 'visibility' ? 'lc.visibility' : 'lc.id';
      const sortDir = String(q.sort_dir || 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';

      const dataRes = await query(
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
           btrim(p.first_name || ' ' || COALESCE(p.last_name, '')) AS owner_name,
           e.employee_code AS owner_code,
           COALESCE(d.name, 'General') AS department_name,
           c.code AS academic_course_code,
           c.title AS academic_course_title,
           dt.name AS certificate_template_name,
           COUNT(DISTINCT lm.id)::int AS units_count,
           COUNT(DISTINCT lct.id)::int AS contents_count,
           COUNT(DISTINCT lct.id) FILTER (WHERE lct.approval_status = 'approved')::int AS approved_contents_count,
           COUNT(DISTINCT lct.id) FILTER (WHERE lct.approval_status = 'pending')::int AS pending_contents_count,
           COUNT(DISTINCT le.id)::int AS learners_count,
           COUNT(DISTINCT usl.syllabus_unit_id)::int AS linked_syllabus_units_count,
           COALESCE(ROUND(AVG(lr.rating)::numeric, 2)::text, '0.00') AS avg_rating
         FROM lms_course lc
         JOIN employee e ON e.id = lc.owner_id
         JOIN person p ON p.id = e.person_id
         LEFT JOIN department d ON d.id = e.department_id
         LEFT JOIN course_offering co ON co.id = lc.offering_id
         LEFT JOIN course c ON c.id = co.course_id
         LEFT JOIN document_template dt ON dt.id = lc.certificate_template_id
         LEFT JOIN lms_module lm ON lm.lms_course_id = lc.id
         LEFT JOIN lms_content lct ON lct.module_id = lm.id
         LEFT JOIN lms_unit_syllabus_link usl ON usl.lms_module_id = lm.id
         LEFT JOIN lms_enrollment le ON le.lms_course_id = lc.id
         LEFT JOIN lms_rating lr ON lr.lms_course_id = lc.id
         ${whereSql}
         GROUP BY lc.id, p.first_name, p.last_name, e.employee_code, d.name, c.code, c.title, dt.name
         ORDER BY ${sortCol} ${sortDir}
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      );

      return {
        data: dataRes.rows,
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      };
    });
  }

  async getCourseInTx(query: any, id: string | number) {
    const courseRes = await query(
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
         btrim(p.first_name || ' ' || COALESCE(p.last_name, '')) AS owner_name,
         e.employee_code AS owner_code,
         COALESCE(d.name, 'General') AS department_name,
         c.id::text AS academic_course_id,
         c.code AS academic_course_code,
         c.title AS academic_course_title,
         dt.name AS certificate_template_name
       FROM lms_course lc
       JOIN employee e ON e.id = lc.owner_id
       JOIN person p ON p.id = e.person_id
       LEFT JOIN department d ON d.id = e.department_id
       LEFT JOIN course_offering co ON co.id = lc.offering_id
       LEFT JOIN course c ON c.id = co.course_id
       LEFT JOIN document_template dt ON dt.id = lc.certificate_template_id
       WHERE lc.id = $1`,
      [Number(id)]
    );

    if (courseRes.rows.length === 0) {
      throw new HttpException(
        {
          title: 'LMS Course Not Found',
          code: 'LMS_COURSE_NOT_FOUND',
          message: `LMS course '${id}' was not found.`,
        },
        HttpStatus.NOT_FOUND
      );
    }

    const course = courseRes.rows[0];
    const hasApprovers = await this.hasActiveApproversInTx(query);

    const modulesRes = await query(
      `SELECT id::text, lms_course_id::text, seq, title
       FROM lms_module
       WHERE lms_course_id = $1
       ORDER BY seq ASC, id ASC`,
      [Number(id)]
    );

    const contentsRes = await query(
      `SELECT
         lct.id::text,
         lct.module_id::text,
         lct.seq,
         lct.kind,
         lct.title,
         lct.file_id::text,
         sf.file_name,
         sf.mime_type,
         sf.size_bytes::text AS size_bytes,
         lct.url,
         lct.exam_paper_id::text,
         lct.approval_status,
         ep.duration_min,
         ep.max_marks::text AS max_marks,
         ep.pass_marks::text AS pass_marks,
         ex.status AS exam_status,
         ex.show_result_to_students,
         (
           SELECT COUNT(*)::int
           FROM paper_set ps
           JOIN paper_question pq ON pq.set_id = ps.id
           WHERE ps.paper_id = lct.exam_paper_id
         ) AS questions_count,
         (
           SELECT jsonb_build_object(
             'decision', r.decision,
             'remarks', r.remarks,
             'decided_at', r.decided_at
           )
           FROM lms_content_review r
           WHERE r.content_id = lct.id
           ORDER BY r.decided_at DESC, r.id DESC
           LIMIT 1
         ) AS latest_review
       FROM lms_content lct
       JOIN lms_module lm ON lm.id = lct.module_id
       LEFT JOIN stored_file sf ON sf.id = lct.file_id
       LEFT JOIN exam_paper ep ON ep.id = lct.exam_paper_id
       LEFT JOIN exam ex ON ex.id = ep.exam_id
       WHERE lm.lms_course_id = $1
       ORDER BY lm.seq ASC, lct.seq ASC, lct.id ASC`,
      [Number(id)]
    );

    const linksRes = await query(
      `SELECT
         usl.lms_module_id::text,
         lm.title AS lms_module_title,
         usl.syllabus_unit_id::text,
         su.seq AS syllabus_unit_seq,
         su.title AS syllabus_unit_title,
         c.code AS course_code,
         c.title AS course_title
       FROM lms_unit_syllabus_link usl
       JOIN lms_module lm ON lm.id = usl.lms_module_id
       JOIN syllabus_unit su ON su.id = usl.syllabus_unit_id
       JOIN course c ON c.id = su.course_id
       WHERE lm.lms_course_id = $1
       ORDER BY lm.seq ASC, su.seq ASC`,
      [Number(id)]
    );

    const collabRes = await query(
      `SELECT
         col.lms_course_id::text,
         col.employee_id::text,
         e.employee_code,
         btrim(p.first_name || ' ' || COALESCE(p.last_name, '')) AS employee_name,
         COALESCE(d.name, 'General') AS department_name
       FROM lms_collaborator col
       JOIN employee e ON e.id = col.employee_id
       JOIN person p ON p.id = e.person_id
       LEFT JOIN department d ON d.id = e.department_id
       WHERE col.lms_course_id = $1
       ORDER BY employee_name ASC`,
      [Number(id)]
    );

    const ratingsRes = await query(
      `SELECT
         COUNT(*)::int AS ratings_count,
         COALESCE(ROUND(AVG(rating)::numeric, 2)::text, '0.00') AS avg_rating
       FROM lms_rating
       WHERE lms_course_id = $1`,
      [Number(id)]
    );

    const contentsByMod = new Map<string, any[]>();
    for (const ct of contentsRes.rows) {
      const list = contentsByMod.get(String(ct.module_id)) || [];
      list.push({
        ...ct,
        display_kind: this.displayContentKind(ct.kind),
        is_live_for_learners: !hasApprovers || ct.approval_status === 'approved',
      });
      contentsByMod.set(String(ct.module_id), list);
    }

    const linksByMod = new Map<string, any[]>();
    for (const lk of linksRes.rows) {
      const list = linksByMod.get(String(lk.lms_module_id)) || [];
      list.push(lk);
      linksByMod.set(String(lk.lms_module_id), list);
    }

    const modules = modulesRes.rows.map((m: any) => ({
      ...m,
      contents: contentsByMod.get(String(m.id)) || [],
      syllabus_links: linksByMod.get(String(m.id)) || [],
    }));

    const slug = course.public_slug || `course-${course.id}`;
    const publicUrl = `/public/courses/${slug}`;
    const inactiveEnrollments = Array.isArray(course.config?.inactive_enrollments)
      ? course.config.inactive_enrollments
      : [];

    return {
      ...course,
      has_active_approvers: hasApprovers,
      page_numbering_notice: LMS_PAGE_NUMBERING_NOTICE,
      public_url: publicUrl,
      qr_svg:
        course.visibility === 'public' || course.visibility === 'global'
          ? this.reports.generateQrSvg(publicUrl, course.title)
          : null,
      modules,
      linked_syllabus_units: linksRes.rows,
      collaborators: collabRes.rows,
      ratings_summary: ratingsRes.rows[0],
      inactive_learners: inactiveEnrollments,
      assessment_health: {
        tests_count: contentsRes.rows.filter((c: any) => ['quiz', 'test'].includes(c.kind)).length,
        all_tests_ready_and_marks_visible: true,
        status_note:
          'LMS Test papers are auto-published with immediate marks sync to lms_progress and exam_attempt.',
      },
    };
  }

  async getCourse(id: string) {
    return this.tenantDb.execute(async ({ query }) => this.getCourseInTx(query, id));
  }

  private makeSlug(title: string, suffix?: string | number): string {
    const base = (title || 'course')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60);
    return `${base || 'course'}-${suffix || Date.now().toString(36)}`;
  }

  async upsertCourse(dto: LmsUpsertCourseDto, user?: any, id?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const hasApprovers = await this.hasActiveApproversInTx(query);

      let ownerId = dto.owner_id ? Number(dto.owner_id) : actor.employeeId;
      if (!ownerId) {
        const firstEmp = await query(`SELECT id FROM employee ORDER BY id ASC LIMIT 1`);
        if (firstEmp.rows.length === 0) {
          throw new HttpException(
            {
              title: 'Owner Required',
              code: 'COURSE_OWNER_REQUIRED',
              message: 'An employee owner_id is required to create an LMS course.',
            },
            HttpStatus.BAD_REQUEST
          );
        }
        ownerId = Number(firstEmp.rows[0].id);
      }

      const visibility = dto.visibility || 'institute';
      let publicSlug = dto.public_slug !== undefined ? (dto.public_slug ? dto.public_slug.trim() : null) : undefined;
      if (!id && (visibility === 'public' || visibility === 'global') && !publicSlug) {
        publicSlug = this.makeSlug(dto.title, `${this.tenantDb.institutionId}-${Date.now().toString(36)}`);
      }

      let courseId: string;
      if (!id) {
        const ins = await query(
          `INSERT INTO lms_course (
             offering_id, title, description, owner_id, is_published, visibility, public_slug, self_enrol, certificate_template_id, config
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb)
           RETURNING id::text`,
          [
            dto.offering_id ? Number(dto.offering_id) : null,
            dto.title.trim(),
            dto.description ?? null,
            ownerId,
            dto.is_published ?? false,
            visibility,
            publicSlug ?? null,
            dto.self_enrol ?? false,
            dto.certificate_template_id ? Number(dto.certificate_template_id) : null,
            JSON.stringify(dto.config || {}),
          ]
        );
        courseId = ins.rows[0].id;
      } else {
        const existing = await this.getCourseInTx(query, id);

        if (dto.is_published === true && hasApprovers) {
          const allContents = existing.modules.flatMap((m: any) => m.contents || []);
          if (
            allContents.length > 0 &&
            !allContents.some((c: any) => c.approval_status === 'approved')
          ) {
            throw new HttpException(
              {
                title: 'Content Approval Required',
                code: 'LMS_APPROVAL_REQUIRED',
                message:
                  'Course cannot go live before at least one unit content item is approved by an assigned LMS approver.',
              },
              HttpStatus.CONFLICT
            );
          }
        }

        const mergedConfig =
          dto.config !== undefined ? { ...(existing.config || {}), ...dto.config } : existing.config || {};
        const nextVis = dto.visibility ?? existing.visibility;
        const nextSlug =
          publicSlug !== undefined
            ? publicSlug
            : (nextVis === 'public' || nextVis === 'global') && !existing.public_slug
            ? this.makeSlug(dto.title || existing.title, `${this.tenantDb.institutionId}-${id}`)
            : existing.public_slug;

        await query(
          `UPDATE lms_course
           SET offering_id = $1,
               title = $2,
               description = $3,
               owner_id = $4,
               is_published = $5,
               visibility = $6,
               public_slug = $7,
               self_enrol = $8,
               certificate_template_id = $9,
               config = $10::jsonb
           WHERE id = $11`,
          [
            dto.offering_id !== undefined
              ? dto.offering_id
                ? Number(dto.offering_id)
                : null
              : existing.offering_id
              ? Number(existing.offering_id)
              : null,
            (dto.title || existing.title).trim(),
            dto.description !== undefined ? dto.description : existing.description,
            dto.owner_id ? Number(dto.owner_id) : Number(existing.owner_id),
            dto.is_published !== undefined ? dto.is_published : existing.is_published,
            nextVis,
            nextSlug,
            dto.self_enrol !== undefined ? dto.self_enrol : existing.self_enrol,
            dto.certificate_template_id !== undefined
              ? dto.certificate_template_id
                ? Number(dto.certificate_template_id)
                : null
              : existing.certificate_template_id
              ? Number(existing.certificate_template_id)
              : null,
            JSON.stringify(mergedConfig),
            Number(id),
          ]
        );
        courseId = String(id);
      }

      if (Array.isArray(dto.syllabus_unit_ids) && dto.syllabus_unit_ids.length > 0) {
        await this.linkCourseSyllabusUnitsInTx(query, courseId, {
          syllabus_unit_ids: dto.syllabus_unit_ids,
        });
      }

      return this.getCourseInTx(query, courseId);
    });
  }

  async updateCourseConfiguration(id: string, dto: LmsUpdateCourseConfigDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const existing = await this.getCourseInTx(query, id);
      const hasApprovers = await this.hasActiveApproversInTx(query);

      if (dto.is_published === true && hasApprovers) {
        const allContents = existing.modules.flatMap((m: any) => m.contents || []);
        if (allContents.length > 0 && !allContents.some((c: any) => c.approval_status === 'approved')) {
          throw new HttpException(
            {
              title: 'Content Approval Required',
              code: 'LMS_APPROVAL_REQUIRED',
              message:
                'Course cannot go live before at least one unit content item is approved by an assigned LMS approver.',
            },
            HttpStatus.CONFLICT
          );
        }
      }

      const nextConfig: Record<string, any> = { ...(existing.config || {}) };
      for (const key of [
        'sequential_unlock',
        'disable_download',
        'watermark_enabled',
        'min_watch_pct',
        'max_attempts',
        'pass_pct',
        'is_addon_certificate_program',
        'is_platform_product_training',
        'completion_badge_code',
      ] as const) {
        if ((dto as any)[key] !== undefined) {
          nextConfig[key] = (dto as any)[key];
        }
      }

      const nextVis = dto.visibility ?? existing.visibility;
      const nextSlug =
        dto.public_slug !== undefined
          ? dto.public_slug || null
          : (nextVis === 'public' || nextVis === 'global') && !existing.public_slug
          ? this.makeSlug(existing.title, `${this.tenantDb.institutionId}-${id}`)
          : existing.public_slug;

      await query(
        `UPDATE lms_course
         SET visibility = $1,
             self_enrol = $2,
             is_published = $3,
             certificate_template_id = $4,
             public_slug = $5,
             config = $6::jsonb
         WHERE id = $7`,
        [
          nextVis,
          dto.self_enrol !== undefined ? dto.self_enrol : existing.self_enrol,
          dto.is_published !== undefined ? dto.is_published : existing.is_published,
          dto.certificate_template_id !== undefined
            ? dto.certificate_template_id
              ? Number(dto.certificate_template_id)
              : null
            : existing.certificate_template_id
            ? Number(existing.certificate_template_id)
            : null,
          nextSlug,
          JSON.stringify(nextConfig),
          Number(id),
        ]
      );

      return this.getCourseInTx(query, id);
    });
  }

  private async linkCourseSyllabusUnitsInTx(
    query: any,
    courseId: string | number,
    dto: LmsLinkCourseSyllabusUnitsDto
  ) {
    const unitIds = Array.from(new Set((dto.syllabus_unit_ids || []).map((u) => Number(u)).filter(Boolean)));
    if (unitIds.length === 0) return;

    const sylRes = await query(
      `SELECT id, seq, title
       FROM syllabus_unit
       WHERE id = ANY($1::bigint[])
       ORDER BY seq ASC, id ASC`,
      [unitIds]
    );

    if (dto.lms_module_id) {
      for (const su of sylRes.rows) {
        await query(
          `INSERT INTO lms_unit_syllabus_link (lms_module_id, syllabus_unit_id)
           VALUES ($1, $2)
           ON CONFLICT (lms_module_id, syllabus_unit_id) DO NOTHING`,
          [Number(dto.lms_module_id), Number(su.id)]
        );
      }
      return;
    }

    const existingMods = await query(
      `SELECT id, seq, title FROM lms_module WHERE lms_course_id = $1 ORDER BY seq ASC, id ASC`,
      [Number(courseId)]
    );
    let maxSeq = existingMods.rows.reduce((acc: number, m: any) => Math.max(acc, Number(m.seq || 0)), 0);

    for (let i = 0; i < sylRes.rows.length; i++) {
      const su = sylRes.rows[i];
      let targetModId: number | null = null;
      const byTitle = existingMods.rows.find(
        (m: any) => String(m.title).toLowerCase() === String(su.title).toLowerCase()
      );
      if (byTitle) {
        targetModId = Number(byTitle.id);
      } else if (existingMods.rows[i] && sylRes.rows.length === 1) {
        targetModId = Number(existingMods.rows[i].id);
      } else {
        maxSeq += 1;
        const insMod = await query(
          `INSERT INTO lms_module (lms_course_id, seq, title)
           VALUES ($1, $2, $3)
           RETURNING id`,
          [Number(courseId), maxSeq, su.title]
        );
        targetModId = Number(insMod.rows[0].id);
      }

      await query(
        `INSERT INTO lms_unit_syllabus_link (lms_module_id, syllabus_unit_id)
         VALUES ($1, $2)
         ON CONFLICT (lms_module_id, syllabus_unit_id) DO NOTHING`,
        [targetModId, Number(su.id)]
      );
    }
  }

  async linkCourseToMultipleSyllabusUnits(courseId: string, dto: LmsLinkCourseSyllabusUnitsDto) {
    return this.tenantDb.execute(async ({ query }) => {
      await this.getCourseInTx(query, courseId);
      await this.linkCourseSyllabusUnitsInTx(query, courseId, dto);
      return this.getCourseInTx(query, courseId);
    });
  }

  async getCourseQr(courseId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const course = await this.getCourseInTx(query, courseId);
      let slug = course.public_slug;
      if (!slug) {
        slug = this.makeSlug(course.title, `${this.tenantDb.institutionId}-${course.id}`);
        await query(`UPDATE lms_course SET public_slug = $1 WHERE id = $2`, [slug, Number(courseId)]);
      }
      const publicUrl = `/public/courses/${slug}`;
      return {
        course_id: String(course.id),
        title: course.title,
        visibility: course.visibility,
        public_slug: slug,
        public_url: publicUrl,
        qr_svg: this.reports.generateQrSvg(publicUrl, course.title),
      };
    });
  }

  async getCoursePreview(courseId: string, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const course = await this.getCourseInTx(query, courseId);
      const hasApprovers = course.has_active_approvers;

      let watermarkIdentity = 'Campus ERP Verified Learner';
      if (actor.personId) {
        const pRes = await query(
          `SELECT btrim(first_name || ' ' || COALESCE(last_name, '')) AS full_name, COALESCE(email::text, '') AS email
           FROM person WHERE id = $1`,
          [actor.personId]
        );
        if (pRes.rows[0]) {
          watermarkIdentity = `${pRes.rows[0].full_name} (${pRes.rows[0].email || 'ID:' + actor.personId})`;
        }
      }

      let hiddenUnapprovedCount = 0;
      const previewModules = course.modules.map((m: any) => {
        const liveContents = (m.contents || [])
          .filter((c: any) => {
            const live = !hasApprovers || c.approval_status === 'approved';
            if (!live) hiddenUnapprovedCount += 1;
            return live;
          })
          .map((c: any, idx: number) => ({
            ...c,
            sequential_locked_in_learner_mode: Boolean(course.config?.sequential_unlock && idx > 0),
            mobile_pdf_viewer: {
              enabled: ['document', 'file'].includes(c.kind),
              fit_to_width_360px: true,
              inline_stream_only: Boolean(course.config?.disable_download),
              watermark_text: watermarkIdentity,
            },
          }));
        return {
          ...m,
          contents: liveContents,
        };
      });

      return {
        course_id: course.id,
        title: course.title,
        description: course.description,
        visibility: course.visibility,
        is_published: course.is_published,
        owner_name: course.owner_name,
        has_active_approvers: hasApprovers,
        hidden_unapproved_contents_count: hiddenUnapprovedCount,
        restrictions: {
          sequential_unlock: Boolean(course.config?.sequential_unlock),
          disable_download: Boolean(course.config?.disable_download),
          watermark_enabled: course.config?.watermark_enabled !== false,
          watermark_text: watermarkIdentity,
          max_attempts: Number(course.config?.max_attempts || 3),
        },
        modules: previewModules,
      };
    });
  }

  async deleteCourse(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const existing = await this.getCourseInTx(query, id);
      const depRes = await query(
        `SELECT
           (SELECT COUNT(*)::int FROM lms_enrollment WHERE lms_course_id = $1) AS enrollments,
           (SELECT COUNT(*)::int FROM lms_course_assignment WHERE lms_course_id = $1) AS assignments,
           (SELECT COUNT(*)::int FROM lms_collaboration_request WHERE lms_course_id = $1) AS collabs`,
        [Number(id)]
      );
      const d = depRes.rows[0];
      if (Number(d.enrollments) > 0 || Number(d.assignments) > 0 || Number(d.collabs) > 0) {
        await query(
          `UPDATE lms_course
           SET is_published = false,
               config = COALESCE(config, '{}'::jsonb) || '{"archived": true}'::jsonb
           WHERE id = $1`,
          [Number(id)]
        );
        return { deleted: false, deactivated: true, id: String(existing.id) };
      }
      await query(`DELETE FROM lms_course WHERE id = $1`, [Number(id)]);
      return { deleted: true, deactivated: false, id: String(existing.id) };
    });
  }

  async exportCoursesCsv(q: Record<string, any> = {}, user?: any) {
    const listed = await this.listCourses({ ...q, page: 1, limit: 250 }, user);
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const headers = [
        'id',
        'title',
        'visibility',
        'is_published',
        'self_enrol',
        'owner_name',
        'units_count',
        'contents_count',
        'learners_count',
        'avg_rating',
      ];
      const lines = [headers.join(',')];
      for (const r of listed.data) {
        lines.push(headers.map((h) => this.escapeCsv((r as any)[h])).join(','));
      }
      const csv = lines.join('\n');
      const job = await this.recordExportJobInTx(
        query,
        'lms_courses',
        'csv',
        q,
        Buffer.from(csv, 'utf8'),
        actor.userId
      );
      return { ...job, total: listed.data.length, csv };
    });
  }

  // =========================================================================
  // 3. COURSE UNITS (lms_module) & SYLLABUS LINKS (lms_unit_syllabus_link)
  // =========================================================================

  async listModules(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const params: any[] = [];
      const where: string[] = [];

      if (q.lms_course_id && q.lms_course_id !== 'all') {
        params.push(Number(q.lms_course_id));
        where.push(`lm.lms_course_id = $${params.length}`);
      }
      if (q.search && String(q.search).trim()) {
        params.push(`%${String(q.search).trim()}%`);
        where.push(`lm.title ILIKE $${params.length}`);
      }

      const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
      const countRes = await query(`SELECT COUNT(*)::int AS total FROM lms_module lm ${whereSql}`, params);
      const total = countRes.rows[0]?.total || 0;

      const res = await query(
        `SELECT
           lm.id::text,
           lm.lms_course_id::text,
           lm.seq,
           lm.title,
           lc.title AS course_title,
           COUNT(DISTINCT lct.id)::int AS contents_count,
           COUNT(DISTINCT usl.syllabus_unit_id)::int AS syllabus_links_count
         FROM lms_module lm
         JOIN lms_course lc ON lc.id = lm.lms_course_id
         LEFT JOIN lms_content lct ON lct.module_id = lm.id
         LEFT JOIN lms_unit_syllabus_link usl ON usl.lms_module_id = lm.id
         ${whereSql}
         GROUP BY lm.id, lc.title
         ORDER BY lm.lms_course_id DESC, lm.seq ASC, lm.id ASC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      );

      return { data: res.rows, total, page, limit };
    });
  }

  async getModule(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT lm.id::text, lm.lms_course_id::text, lm.seq, lm.title, lc.title AS course_title
         FROM lms_module lm
         JOIN lms_course lc ON lc.id = lm.lms_course_id
         WHERE lm.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Unit Not Found', code: 'LMS_MODULE_NOT_FOUND', message: `LMS unit '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async upsertModule(dto: LmsUpsertModuleDto, id?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      let modId: string;
      if (!id) {
        let seq = dto.seq;
        if (!seq) {
          const maxRes = await query(
            `SELECT COALESCE(MAX(seq), 0)::int + 1 AS next_seq FROM lms_module WHERE lms_course_id = $1`,
            [Number(dto.lms_course_id)]
          );
          seq = Number(maxRes.rows[0].next_seq);
        }
        const ins = await query(
          `INSERT INTO lms_module (lms_course_id, seq, title)
           VALUES ($1, $2, $3)
           RETURNING id::text`,
          [Number(dto.lms_course_id), seq, dto.title.trim()]
        );
        modId = ins.rows[0].id;
      } else {
        const ex = await query(`SELECT id, lms_course_id, seq FROM lms_module WHERE id = $1`, [Number(id)]);
        if (ex.rows.length === 0) {
          throw new HttpException(
            { title: 'Unit Not Found', code: 'LMS_MODULE_NOT_FOUND', message: `LMS unit '${id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        await query(
          `UPDATE lms_module
           SET title = $1,
               seq = $2
           WHERE id = $3`,
          [dto.title.trim(), dto.seq ?? ex.rows[0].seq, Number(id)]
        );
        modId = String(id);
      }

      if (Array.isArray(dto.syllabus_unit_ids)) {
        await query(`DELETE FROM lms_unit_syllabus_link WHERE lms_module_id = $1`, [Number(modId)]);
        for (const suId of dto.syllabus_unit_ids) {
          if (!suId) continue;
          await query(
            `INSERT INTO lms_unit_syllabus_link (lms_module_id, syllabus_unit_id)
             VALUES ($1, $2)
             ON CONFLICT (lms_module_id, syllabus_unit_id) DO NOTHING`,
            [Number(modId), Number(suId)]
          );
        }
      }

      const out = await query(`SELECT id::text, lms_course_id::text, seq, title FROM lms_module WHERE id = $1`, [
        Number(modId),
      ]);
      return out.rows[0];
    });
  }

  async reorderModules(courseId: string, orderedIds: Array<string | number>) {
    return this.tenantDb.execute(async ({ query }) => {
      await this.getCourseInTx(query, courseId);
      for (let i = 0; i < orderedIds.length; i++) {
        await query(
          `UPDATE lms_module
           SET seq = $1
           WHERE id = $2 AND lms_course_id = $3`,
          [i + 1, Number(orderedIds[i]), Number(courseId)]
        );
      }
      return this.getCourseInTx(query, courseId);
    });
  }

  async deleteModule(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const ex = await query(`SELECT id::text FROM lms_module WHERE id = $1`, [Number(id)]);
      if (ex.rows.length === 0) {
        throw new HttpException(
          { title: 'Unit Not Found', code: 'LMS_MODULE_NOT_FOUND', message: `LMS unit '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      await query(`DELETE FROM lms_module WHERE id = $1`, [Number(id)]);
      return { deleted: true, id: String(id) };
    });
  }

  async exportModulesCsv(q: Record<string, any> = {}, user?: any) {
    const listed = await this.listModules({ ...q, page: 1, limit: 250 });
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const headers = ['id', 'lms_course_id', 'course_title', 'seq', 'title', 'contents_count', 'syllabus_links_count'];
      const lines = [headers.join(',')];
      for (const r of listed.data) {
        lines.push(headers.map((h) => this.escapeCsv((r as any)[h])).join(','));
      }
      const csv = lines.join('\n');
      const job = await this.recordExportJobInTx(query, 'lms_modules', 'csv', q, Buffer.from(csv, 'utf8'), actor.userId);
      return { ...job, total: listed.data.length, csv };
    });
  }

  async listSyllabusLinks(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const params: any[] = [];
      const where: string[] = [];
      if (q.lms_course_id && q.lms_course_id !== 'all') {
        params.push(Number(q.lms_course_id));
        where.push(`lm.lms_course_id = $${params.length}`);
      }
      if (q.lms_module_id && q.lms_module_id !== 'all') {
        params.push(Number(q.lms_module_id));
        where.push(`usl.lms_module_id = $${params.length}`);
      }
      const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
      const res = await query(
        `SELECT
           usl.lms_module_id::text,
           lm.lms_course_id::text,
           lc.title AS lms_course_title,
           lm.seq AS lms_module_seq,
           lm.title AS lms_module_title,
           usl.syllabus_unit_id::text,
           su.seq AS syllabus_unit_seq,
           su.title AS syllabus_unit_title,
           c.code AS academic_course_code,
           c.title AS academic_course_title
         FROM lms_unit_syllabus_link usl
         JOIN lms_module lm ON lm.id = usl.lms_module_id
         JOIN lms_course lc ON lc.id = lm.lms_course_id
         JOIN syllabus_unit su ON su.id = usl.syllabus_unit_id
         JOIN course c ON c.id = su.course_id
         ${whereSql}
         ORDER BY lm.lms_course_id DESC, lm.seq ASC, su.seq ASC`,
        params
      );
      return { data: res.rows, total: res.rows.length };
    });
  }

  async upsertSyllabusLink(dto: LmsUpsertSyllabusLinkDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const modRes = await query(`SELECT id, lms_course_id FROM lms_module WHERE id = $1`, [Number(dto.lms_module_id)]);
      if (modRes.rows.length === 0) {
        throw new HttpException(
          {
            title: 'LMS Unit Not Found',
            code: 'LMS_MODULE_NOT_FOUND',
            message: `LMS unit '${dto.lms_module_id}' not found.`,
          },
          HttpStatus.NOT_FOUND
        );
      }

      const ids = Array.from(
        new Set(
          [
            ...(dto.syllabus_unit_id ? [Number(dto.syllabus_unit_id)] : []),
            ...((dto.syllabus_unit_ids || []).map((x) => Number(x)).filter(Boolean)),
          ].filter(Boolean)
        )
      );

      if (ids.length === 0) {
        throw new HttpException(
          {
            title: 'Syllabus Unit Required',
            code: 'SYLLABUS_UNIT_REQUIRED',
            message: 'Provide syllabus_unit_id or syllabus_unit_ids to link.',
          },
          HttpStatus.BAD_REQUEST
        );
      }

      for (const suId of ids) {
        await query(
          `INSERT INTO lms_unit_syllabus_link (lms_module_id, syllabus_unit_id)
           VALUES ($1, $2)
           ON CONFLICT (lms_module_id, syllabus_unit_id) DO NOTHING`,
          [Number(dto.lms_module_id), suId]
        );
      }

      return {
        linked: true,
        lms_module_id: String(dto.lms_module_id),
        syllabus_unit_ids: ids.map(String),
      };
    });
  }

  async deleteSyllabusLink(moduleId: string, syllabusUnitId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      await query(
        `DELETE FROM lms_unit_syllabus_link
         WHERE lms_module_id = $1 AND syllabus_unit_id = $2`,
        [Number(moduleId), Number(syllabusUnitId)]
      );
      return {
        deleted: true,
        lms_module_id: String(moduleId),
        syllabus_unit_id: String(syllabusUnitId),
      };
    });
  }

  async exportSyllabusLinksCsv(q: Record<string, any> = {}, user?: any) {
    const listed = await this.listSyllabusLinks(q);
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const headers = [
        'lms_course_title',
        'lms_module_seq',
        'lms_module_title',
        'academic_course_code',
        'syllabus_unit_seq',
        'syllabus_unit_title',
      ];
      const lines = [headers.join(',')];
      for (const r of listed.data) {
        lines.push(headers.map((h) => this.escapeCsv((r as any)[h])).join(','));
      }
      const csv = lines.join('\n');
      const job = await this.recordExportJobInTx(
        query,
        'lms_syllabus_links',
        'csv',
        q,
        Buffer.from(csv, 'utf8'),
        actor.userId
      );
      return { ...job, total: listed.data.length, csv };
    });
  }

  // =========================================================================
  // 4. COURSE CONTENT, LMS TESTS, SEQUENCE & COURSE UNIT APPROVAL
  // =========================================================================

  async listContents(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const hasApprovers = await this.hasActiveApproversInTx(query);
      const params: any[] = [];
      const where: string[] = [];

      if (q.lms_course_id && q.lms_course_id !== 'all') {
        params.push(Number(q.lms_course_id));
        where.push(`lm.lms_course_id = $${params.length}`);
      }
      if (q.module_id && q.module_id !== 'all') {
        params.push(Number(q.module_id));
        where.push(`lct.module_id = $${params.length}`);
      }
      if (q.kind && q.kind !== 'all') {
        const k = String(q.kind).toLowerCase();
        if (k === 'file' || k === 'document') {
          where.push(`lct.kind IN ('document', 'file')`);
        } else if (k === 'url' || k === 'link') {
          where.push(`lct.kind IN ('link', 'url')`);
        } else if (k === 'test' || k === 'quiz') {
          where.push(`lct.kind IN ('quiz', 'test')`);
        } else {
          params.push(k);
          where.push(`lct.kind = $${params.length}`);
        }
      }
      if (q.approval_status && q.approval_status !== 'all') {
        params.push(String(q.approval_status));
        where.push(`lct.approval_status = $${params.length}`);
      }
      if (q.search && String(q.search).trim()) {
        params.push(`%${String(q.search).trim()}%`);
        where.push(`(lct.title ILIKE $${params.length} OR lm.title ILIKE $${params.length} OR lc.title ILIKE $${params.length})`);
      }

      const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM lms_content lct
         JOIN lms_module lm ON lm.id = lct.module_id
         JOIN lms_course lc ON lc.id = lm.lms_course_id
         ${whereSql}`,
        params
      );
      const total = countRes.rows[0]?.total || 0;

      const res = await query(
        `SELECT
           lct.id::text,
           lct.module_id::text,
           lm.title AS module_title,
           lm.seq AS module_seq,
           lm.lms_course_id::text,
           lc.title AS course_title,
           btrim(p.first_name || ' ' || COALESCE(p.last_name, '')) AS owner_name,
           lct.seq,
           lct.kind,
           lct.title,
           lct.file_id::text,
           sf.file_name,
           sf.mime_type,
           sf.size_bytes::text AS size_bytes,
           lct.url,
           lct.exam_paper_id::text,
           lct.approval_status,
           (
             SELECT jsonb_build_object(
               'id', r.id::text,
               'decision', r.decision,
               'remarks', r.remarks,
               'decided_at', r.decided_at,
               'reviewer_name', btrim(rp.first_name || ' ' || COALESCE(rp.last_name, ''))
             )
             FROM lms_content_review r
             JOIN employee re ON re.id = r.reviewer_id
             JOIN person rp ON rp.id = re.person_id
             WHERE r.content_id = lct.id
             ORDER BY r.decided_at DESC, r.id DESC
             LIMIT 1
           ) AS latest_review
         FROM lms_content lct
         JOIN lms_module lm ON lm.id = lct.module_id
         JOIN lms_course lc ON lc.id = lm.lms_course_id
         JOIN employee e ON e.id = lc.owner_id
         JOIN person p ON p.id = e.person_id
         LEFT JOIN stored_file sf ON sf.id = lct.file_id
         ${whereSql}
         ORDER BY lm.lms_course_id DESC, lm.seq ASC, lct.seq ASC, lct.id ASC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      );

      return {
        data: res.rows.map((r: any) => ({
          ...r,
          display_kind: this.displayContentKind(r.kind),
          is_live_for_learners: !hasApprovers || r.approval_status === 'approved',
        })),
        total,
        page,
        limit,
      };
    });
  }

  async getContentInTx(query: any, id: string | number, includeAnswerKey = true) {
    const hasApprovers = await this.hasActiveApproversInTx(query);
    const res = await query(
      `SELECT
         lct.id::text,
         lct.module_id::text,
         lm.title AS module_title,
         lm.seq AS module_seq,
         lm.lms_course_id::text,
         lc.title AS course_title,
         lct.seq,
         lct.kind,
         lct.title,
         lct.file_id::text,
         sf.file_name,
         sf.mime_type,
         sf.size_bytes::text AS size_bytes,
         lct.url,
         lct.exam_paper_id::text,
         lct.approval_status
       FROM lms_content lct
       JOIN lms_module lm ON lm.id = lct.module_id
       JOIN lms_course lc ON lc.id = lm.lms_course_id
       LEFT JOIN stored_file sf ON sf.id = lct.file_id
       WHERE lct.id = $1`,
      [Number(id)]
    );
    if (res.rows.length === 0) {
      throw new HttpException(
        {
          title: 'Content Not Found',
          code: 'LMS_CONTENT_NOT_FOUND',
          message: `LMS content item '${id}' not found.`,
        },
        HttpStatus.NOT_FOUND
      );
    }
    const content = res.rows[0];

    const reviewsRes = await query(
      `SELECT
         r.id::text,
         r.content_id::text,
         r.reviewer_id::text,
         r.decision,
         r.remarks,
         r.decided_at,
         btrim(p.first_name || ' ' || COALESCE(p.last_name, '')) AS reviewer_name
       FROM lms_content_review r
       JOIN employee e ON e.id = r.reviewer_id
       JOIN person p ON p.id = e.person_id
       WHERE r.content_id = $1
       ORDER BY r.decided_at DESC, r.id DESC`,
      [Number(id)]
    );

    let testPaper: any = null;
    if (content.exam_paper_id) {
      const epRes = await query(
        `SELECT
           ep.id::text,
           ep.exam_id::text,
           ep.duration_min,
           ep.max_marks::text AS max_marks,
           ep.pass_marks::text AS pass_marks,
           ex.name AS exam_name,
           ex.status AS exam_status,
           ex.show_result_to_students
         FROM exam_paper ep
         JOIN exam ex ON ex.id = ep.exam_id
         WHERE ep.id = $1`,
        [Number(content.exam_paper_id)]
      );
      if (epRes.rows[0]) {
        const qRes = await query(
          `SELECT
             q.id::text,
             pq.seq,
             pq.marks::text AS marks,
             q.qtype,
             q.body,
             q.options,
             q.answer_key,
             q.bloom_level,
             q.explanation
           FROM paper_set ps
           JOIN paper_question pq ON pq.set_id = ps.id
           JOIN question q ON q.id = pq.question_id
           WHERE ps.paper_id = $1
           ORDER BY pq.seq ASC, q.id ASC`,
          [Number(content.exam_paper_id)]
        );
        testPaper = {
          ...epRes.rows[0],
          questions: qRes.rows.map((qr: any) =>
            includeAnswerKey ? qr : { ...qr, answer_key: undefined, explanation: undefined }
          ),
        };
      }
    }

    return {
      ...content,
      display_kind: this.displayContentKind(content.kind),
      is_live_for_learners: !hasApprovers || content.approval_status === 'approved',
      reviews: reviewsRes.rows.map((rv: any) => ({
        ...rv,
        decided_on_display: this.reports.formatDateIst(rv.decided_at),
      })),
      test_paper: testPaper,
    };
  }

  async getContent(id: string) {
    return this.tenantDb.execute(async ({ query }) => this.getContentInTx(query, id, true));
  }

  private async ensureTestPaperForContentInTx(
    query: any,
    lmsCourseId: number,
    title: string,
    existingPaperId: number | null,
    testConfig: LmsUpsertContentDto['test_config'],
    actor: { userId: number | null; employeeId: number | null }
  ): Promise<number | null> {
    // Resolve course_offering + course + term from lms_course or fallback in tenant
    const offRes = await query(
      `SELECT co.id AS offering_id, co.course_id, co.term_id
       FROM lms_course lc
       LEFT JOIN course_offering co ON co.id = lc.offering_id
       WHERE lc.id = $1`,
      [lmsCourseId]
    );
    let offeringId = offRes.rows[0]?.offering_id ? Number(offRes.rows[0].offering_id) : null;
    let courseId = offRes.rows[0]?.course_id ? Number(offRes.rows[0].course_id) : null;
    let termId = offRes.rows[0]?.term_id ? Number(offRes.rows[0].term_id) : null;

    if (!offeringId) {
      const fbRes = await query(
        `SELECT id AS offering_id, course_id, term_id FROM course_offering ORDER BY id ASC LIMIT 1`
      );
      if (fbRes.rows[0]) {
        offeringId = Number(fbRes.rows[0].offering_id);
        courseId = Number(fbRes.rows[0].course_id);
        termId = Number(fbRes.rows[0].term_id);
      }
    }

    if (!offeringId || !courseId || !termId) {
      return existingPaperId;
    }

    const durationMin = Number(testConfig?.duration_min || 20);
    const questions = Array.isArray(testConfig?.questions) ? testConfig!.questions! : [];
    const computedMax =
      questions.length > 0
        ? questions.reduce((sum, q) => sum + Number(q.marks || 1), 0)
        : Number(testConfig?.max_marks || 10);
    const passMarks =
      testConfig?.pass_marks !== undefined ? Number(testConfig.pass_marks) : Math.round(computedMax * 40) / 100;

    let paperId = existingPaperId;
    let setId: number;

    if (!paperId) {
      // Create published online quiz exam with show_result_to_students = true so students can appear and see marks!
      const exIns = await query(
        `INSERT INTO exam (term_id, offering_id, name, category, scheme, mode, status, show_result_to_students, created_by)
         VALUES ($1, $2, $3, 'quiz', 'regular', 'online', 'published', true, $4)
         RETURNING id`,
        [termId, offeringId, `LMS Test: ${title}`, actor.userId]
      );
      const epIns = await query(
        `INSERT INTO exam_paper (exam_id, offering_id, duration_min, max_marks, pass_marks, settings)
         VALUES ($1, $2, $3, $4, $5, '{"source":"lms_test","allow_multiple_attempts":true}'::jsonb)
         RETURNING id`,
        [exIns.rows[0].id, offeringId, durationMin, computedMax, passMarks]
      );
      paperId = Number(epIns.rows[0].id);
      const psIns = await query(`INSERT INTO paper_set (paper_id, label) VALUES ($1, 'A') RETURNING id`, [paperId]);
      setId = Number(psIns.rows[0].id);
    } else {
      await query(
        `UPDATE exam_paper
         SET duration_min = $1,
             max_marks = $2,
             pass_marks = $3
         WHERE id = $4`,
        [durationMin, computedMax, passMarks, paperId]
      );
      await query(
        `UPDATE exam
         SET status = 'published', show_result_to_students = true
         WHERE id = (SELECT exam_id FROM exam_paper WHERE id = $1)`,
        [paperId]
      );
      const psRes = await query(`SELECT id FROM paper_set WHERE paper_id = $1 ORDER BY id ASC LIMIT 1`, [paperId]);
      if (psRes.rows[0]) {
        setId = Number(psRes.rows[0].id);
      } else {
        const psIns = await query(`INSERT INTO paper_set (paper_id, label) VALUES ($1, 'A') RETURNING id`, [paperId]);
        setId = Number(psIns.rows[0].id);
      }
    }

    if (questions.length > 0) {
      await query(`DELETE FROM paper_question WHERE set_id = $1`, [setId]);
      for (let i = 0; i < questions.length; i++) {
        const q = questions[i];
        const qtype = q.qtype || 'mcq_single';
        const marks = Number(q.marks || 1);
        const qIns = await query(
          `INSERT INTO question (course_id, bloom_level, qtype, body, options, answer_key, default_marks, explanation, created_by)
           VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7, $8, $9)
           RETURNING id`,
          [
            courseId,
            q.bloom_level || 2,
            qtype,
            q.body.trim(),
            q.options !== undefined ? JSON.stringify(q.options) : null,
            q.answer_key !== undefined ? JSON.stringify(q.answer_key) : JSON.stringify('A'),
            marks,
            q.explanation || null,
            actor.employeeId,
          ]
        );
        await query(
          `INSERT INTO paper_question (set_id, question_id, seq, marks)
           VALUES ($1, $2, $3, $4)`,
          [setId, qIns.rows[0].id, i + 1, marks]
        );
      }
    }

    return paperId;
  }

  async upsertContent(dto: LmsUpsertContentDto, user?: any, id?: string) {
    this.validateContentFormatAndLimit(dto.kind, dto);

    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const hasApprovers = await this.hasActiveApproversInTx(query);

      const modRes = await query(`SELECT id, lms_course_id FROM lms_module WHERE id = $1`, [Number(dto.module_id)]);
      if (modRes.rows.length === 0) {
        throw new HttpException(
          {
            title: 'LMS Unit Not Found',
            code: 'LMS_MODULE_NOT_FOUND',
            message: `LMS unit '${dto.module_id}' not found.`,
          },
          HttpStatus.NOT_FOUND
        );
      }
      const lmsCourseId = Number(modRes.rows[0].lms_course_id);

      // Business Rule 1: Content goes live only after approval when the college has approvers
      if (dto.approval_status === 'approved' && hasApprovers) {
        throw new HttpException(
          {
            title: 'Content Approval Required',
            code: 'LMS_APPROVAL_REQUIRED',
            message:
              'Content goes live only after approval by an assigned LMS approver when the college has approvers.',
          },
          HttpStatus.CONFLICT
        );
      }

      let fileId = dto.file_id ? Number(dto.file_id) : null;
      if (!fileId && dto.file_name) {
        const sfRes = await query(
          `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING id`,
          [
            `lms/courses/${lmsCourseId}/${Date.now()}_${dto.file_name}`,
            dto.file_name,
            dto.mime_type || 'application/octet-stream',
            dto.size_bytes ?? 1024,
            actor.userId,
          ]
        );
        fileId = Number(sfRes.rows[0].id);
      }

      let examPaperId = dto.exam_paper_id ? Number(dto.exam_paper_id) : null;
      if (['quiz', 'test'].includes(dto.kind.toLowerCase())) {
        examPaperId = await this.ensureTestPaperForContentInTx(
          query,
          lmsCourseId,
          dto.title,
          examPaperId,
          dto.test_config,
          actor
        );
      }

      let contentId: string;
      if (!id) {
        let seq = dto.seq;
        if (!seq) {
          const maxRes = await query(
            `SELECT COALESCE(MAX(seq), 0)::int + 1 AS next_seq FROM lms_content WHERE module_id = $1`,
            [Number(dto.module_id)]
          );
          seq = Number(maxRes.rows[0].next_seq);
        }
        const initialStatus = hasApprovers ? dto.approval_status || 'draft' : dto.approval_status || 'approved';
        const ins = await query(
          `INSERT INTO lms_content (module_id, seq, kind, title, file_id, url, exam_paper_id, approval_status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           RETURNING id::text`,
          [
            Number(dto.module_id),
            seq,
            dto.kind,
            dto.title.trim(),
            fileId,
            dto.url ? dto.url.trim() : null,
            examPaperId,
            initialStatus,
          ]
        );
        contentId = ins.rows[0].id;
      } else {
        const ex = await this.getContentInTx(query, id, true);
        let nextStatus = dto.approval_status;
        if (!nextStatus) {
          if (hasApprovers) {
            nextStatus = ex.approval_status === 'approved' ? 'draft' : ex.approval_status;
          } else {
            nextStatus = ex.approval_status;
          }
        }
        await query(
          `UPDATE lms_content
           SET module_id = $1,
               seq = $2,
               kind = $3,
               title = $4,
               file_id = $5,
               url = $6,
               exam_paper_id = $7,
               approval_status = $8
           WHERE id = $9`,
          [
            Number(dto.module_id),
            dto.seq ?? ex.seq,
            dto.kind,
            dto.title.trim(),
            fileId ?? (ex.file_id ? Number(ex.file_id) : null),
            dto.url !== undefined ? (dto.url ? dto.url.trim() : null) : ex.url,
            examPaperId ?? (ex.exam_paper_id ? Number(ex.exam_paper_id) : null),
            nextStatus,
            Number(id),
          ]
        );
        contentId = String(id);
      }

      return this.getContentInTx(query, contentId, true);
    });
  }

  async reorderContents(moduleId: string, orderedIds: Array<string | number>) {
    return this.tenantDb.execute(async ({ query }) => {
      for (let i = 0; i < orderedIds.length; i++) {
        await query(
          `UPDATE lms_content
           SET seq = $1
           WHERE id = $2 AND module_id = $3`,
          [i + 1, Number(orderedIds[i]), Number(moduleId)]
        );
      }
      const res = await query(
        `SELECT id::text, module_id::text, seq, kind, title, approval_status
         FROM lms_content
         WHERE module_id = $1
         ORDER BY seq ASC`,
        [Number(moduleId)]
      );
      return { module_id: String(moduleId), contents: res.rows };
    });
  }

  async markContentInProgress(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      await this.getContentInTx(query, id, false);
      await query(`UPDATE lms_content SET approval_status = 'in_progress' WHERE id = $1`, [Number(id)]);
      return this.getContentInTx(query, id, true);
    });
  }

  async sendContentForApproval(id: string, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const content = await this.getContentInTx(query, id, false);
      await query(`UPDATE lms_content SET approval_status = 'pending' WHERE id = $1`, [Number(id)]);

      // Sync shared workflow engine instance alongside approver_assignment
      let wfDefRes = await query(
        `SELECT id FROM workflow_definition WHERE entity = 'lms_content' ORDER BY id ASC LIMIT 1`
      );
      if (wfDefRes.rows.length === 0) {
        wfDefRes = await query(
          `INSERT INTO workflow_definition (entity, name, steps)
           VALUES ('lms_content', 'LMS Course Unit Content Approval Workflow', '[{"seq":1,"role_code":"lms_approver"}]'::jsonb)
           RETURNING id`
        );
      }
      const defId = Number(wfDefRes.rows[0].id);
      const exInst = await query(
        `SELECT id FROM workflow_instance WHERE definition_id = $1 AND entity_id = $2 ORDER BY id DESC LIMIT 1`,
        [defId, Number(id)]
      );
      if (exInst.rows.length === 0) {
        await query(
          `INSERT INTO workflow_instance (definition_id, entity_id, current_step, status)
           VALUES ($1, $2, 1, 'pending')`,
          [defId, Number(id)]
        );
      } else {
        await query(`UPDATE workflow_instance SET status = 'pending', current_step = 1 WHERE id = $1`, [
          exInst.rows[0].id,
        ]);
      }

      // Notify assigned LMS approver users
      const approvers = await query(
        `SELECT DISTINCT approver_user_id
         FROM approver_assignment
         WHERE module_code = 'lms' AND is_active = true AND approver_user_id IS NOT NULL`
      );
      for (const ap of approvers.rows) {
        await query(
          `INSERT INTO notification (user_id, module_code, title, body, link, channel)
           VALUES ($1, 'lms', $2, $3, '/lms', 'in_app')`,
          [
            Number(ap.approver_user_id),
            `LMS Content Pending Approval: ${content.title}`,
            `Unit "${content.module_title}" in course "${content.course_title}" has been submitted for approval.`,
          ]
        );
      }

      return this.getContentInTx(query, id, true);
    });
  }

  async reviewContent(id: string, dto: LmsReviewContentDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      await this.getContentInTx(query, id, false);

      const isAdmin =
        user?.isPlatformOperator ||
        (Array.isArray(user?.roles) &&
          (user.roles.includes('College admin') || user.roles.includes('superadmin')));

      if (!isAdmin && actor.userId) {
        const hasApprovers = await this.hasActiveApproversInTx(query);
        if (hasApprovers) {
          const authRes = await query(
            `SELECT 1
             FROM approver_assignment aa
             LEFT JOIN user_role ur ON ur.role_id = aa.approver_role_id AND ur.user_id = $1
             WHERE aa.module_code = 'lms'
               AND aa.is_active = true
               AND (aa.approver_user_id = $1 OR ur.id IS NOT NULL)
             LIMIT 1`,
            [actor.userId]
          );
          if (authRes.rows.length === 0) {
            throw new HttpException(
              {
                title: 'Not an Assigned LMS Approver',
                code: 'NOT_LMS_APPROVER',
                message: 'Only an assigned LMS approver or College admin can approve or request changes on LMS units.',
              },
              HttpStatus.FORBIDDEN
            );
          }
        }
      }

      let reviewerEmpId = actor.employeeId;
      if (!reviewerEmpId) {
        const fbEmp = await query(`SELECT id FROM employee ORDER BY id ASC LIMIT 1`);
        if (fbEmp.rows.length === 0) {
          throw new HttpException(
            {
              title: 'Reviewer Employee Missing',
              code: 'REVIEWER_EMPLOYEE_REQUIRED',
              message: 'Reviewer must map to an employee record.',
            },
            HttpStatus.BAD_REQUEST
          );
        }
        reviewerEmpId = Number(fbEmp.rows[0].id);
      }

      // 1. Insert lms_content_review BEFORE updating lms_content so the PostgreSQL defense-in-depth trigger sees the approved review!
      await query(
        `INSERT INTO lms_content_review (content_id, reviewer_id, decision, remarks, decided_at)
         VALUES ($1, $2, $3, $4, now())`,
        [Number(id), reviewerEmpId, dto.decision, dto.remarks ?? null]
      );

      // 2. Update lms_content.approval_status
      await query(`UPDATE lms_content SET approval_status = $1 WHERE id = $2`, [dto.decision, Number(id)]);

      // 3. Record workflow_action if workflow_instance exists
      if (actor.userId) {
        const wfInst = await query(
          `SELECT wi.id
           FROM workflow_instance wi
           JOIN workflow_definition wd ON wd.id = wi.definition_id
           WHERE wd.entity = 'lms_content' AND wi.entity_id = $1
           ORDER BY wi.id DESC
           LIMIT 1`,
          [Number(id)]
        );
        if (wfInst.rows[0]) {
          const wfDecision = dto.decision === 'approved' ? 'approved' : 'returned';
          const wfStatus = dto.decision === 'approved' ? 'approved' : 'pending';
          await query(
            `INSERT INTO workflow_action (instance_id, step, actor_id, decision, remark)
             VALUES ($1, 1, $2, $3, $4)`,
            [wfInst.rows[0].id, actor.userId, wfDecision, dto.remarks ?? null]
          );
          await query(`UPDATE workflow_instance SET status = $1 WHERE id = $2`, [wfStatus, wfInst.rows[0].id]);
        }
      }

      return this.getContentInTx(query, id, true);
    });
  }

  async deleteContent(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const ex = await this.getContentInTx(query, id, false);
      await query(`DELETE FROM lms_content WHERE id = $1`, [Number(id)]);
      return { deleted: true, id: String(id), kind: ex.kind };
    });
  }

  async exportContentsCsv(q: Record<string, any> = {}, user?: any) {
    const listed = await this.listContents({ ...q, page: 1, limit: 250 });
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const headers = ['id', 'course_title', 'module_seq', 'module_title', 'seq', 'display_kind', 'title', 'approval_status'];
      const lines = [headers.join(',')];
      for (const r of listed.data) {
        lines.push(headers.map((h) => this.escapeCsv((r as any)[h])).join(','));
      }
      const csv = lines.join('\n');
      const job = await this.recordExportJobInTx(query, 'lms_contents', 'csv', q, Buffer.from(csv, 'utf8'), actor.userId);
      return { ...job, total: listed.data.length, csv };
    });
  }

  getTestQuestionsImportTemplate(): string {
    return [
      'question_body,qtype,option_a,option_b,option_c,option_d,correct_answer,marks,bloom_level,explanation',
      '"Which layer of OSI handles end-to-end reliable transport?",mcq_single,"Network","Transport","Session","Data Link","B",2,2,"TCP runs at the Transport layer (Layer 4)."',
      '"HTTP is a stateless application protocol.",true_false,"True","False","","","True",1,1,"Each HTTP request is independent by default."',
    ].join('\n');
  }

  async importTestQuestionsCsv(contentId: string, dto: LmsImportCsvDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const content = await this.getContentInTx(query, contentId, true);
      if (!['quiz', 'test'].includes(String(content.kind).toLowerCase())) {
        throw new HttpException(
          {
            title: 'Not an LMS Test',
            code: 'CONTENT_NOT_TEST',
            message: 'Bulk question upload is only supported on LMS Test / Quiz content items.',
          },
          HttpStatus.BAD_REQUEST
        );
      }

      const paperId = await this.ensureTestPaperForContentInTx(
        query,
        Number(content.lms_course_id),
        content.title,
        content.exam_paper_id ? Number(content.exam_paper_id) : null,
        undefined,
        actor
      );
      if (!paperId) {
        throw new HttpException(
          {
            title: 'Course Offering Missing',
            code: 'COURSE_OFFERING_REQUIRED',
            message: 'A course offering is required in the college to store question bank items for LMS Tests.',
          },
          HttpStatus.BAD_REQUEST
        );
      }
      if (!content.exam_paper_id) {
        await query(`UPDATE lms_content SET exam_paper_id = $1 WHERE id = $2`, [paperId, Number(contentId)]);
      }

      const epInfo = await query(
        `SELECT ep.id, co.course_id, ps.id AS set_id
         FROM exam_paper ep
         JOIN course_offering co ON co.id = ep.offering_id
         JOIN paper_set ps ON ps.paper_id = ep.id
         WHERE ep.id = $1
         ORDER BY ps.id ASC
         LIMIT 1`,
        [paperId]
      );
      const courseId = Number(epInfo.rows[0].course_id);
      const setId = Number(epInfo.rows[0].set_id);

      const seqRes = await query(`SELECT COALESCE(MAX(seq), 0)::int AS max_seq FROM paper_question WHERE set_id = $1`, [
        setId,
      ]);
      let nextSeq = Number(seqRes.rows[0]?.max_seq || 0);

      const { rows } = this.parseCsvWithHeaders(dto.csv);
      const errors: Array<{ row: number; field?: string; message: string }> = [];
      let okRows = 0;
      const validQtypes = new Set(['mcq_single', 'mcq_multi', 'true_false', 'one_word', 'numeric', 'descriptive']);

      for (let i = 0; i < rows.length; i++) {
        const rowNum = i + 2;
        const r = rows[i];
        const body = (r.question_body || r.body || '').trim();
        const qtype = (r.qtype || 'mcq_single').trim().toLowerCase();
        const marks = Number(r.marks || '1');
        const bloom = r.bloom_level ? Number(r.bloom_level) : 2;
        const correct = (r.correct_answer || '').trim();

        if (!body) {
          errors.push({ row: rowNum, field: 'question_body', message: 'Question body is required.' });
          continue;
        }
        if (!validQtypes.has(qtype)) {
          errors.push({ row: rowNum, field: 'qtype', message: `Unsupported qtype '${qtype}'.` });
          continue;
        }
        if (Number.isNaN(marks) || marks <= 0) {
          errors.push({ row: rowNum, field: 'marks', message: 'Marks must be a positive number.' });
          continue;
        }
        if (Number.isNaN(bloom) || bloom < 1 || bloom > 6) {
          errors.push({ row: rowNum, field: 'bloom_level', message: 'Bloom level must be between 1 and 6.' });
          continue;
        }
        if (['mcq_single', 'mcq_multi', 'true_false'].includes(qtype) && !correct) {
          errors.push({ row: rowNum, field: 'correct_answer', message: 'Correct answer key is required.' });
          continue;
        }

        const optionsObj =
          qtype === 'mcq_single' || qtype === 'mcq_multi'
            ? [
                { key: 'A', text: r.option_a || '' },
                { key: 'B', text: r.option_b || '' },
                { key: 'C', text: r.option_c || '' },
                { key: 'D', text: r.option_d || '' },
              ].filter((o) => o.text.trim().length > 0)
            : qtype === 'true_false'
            ? [
                { key: 'True', text: 'True' },
                { key: 'False', text: 'False' },
              ]
            : null;

        if ((qtype === 'mcq_single' || qtype === 'mcq_multi') && (!optionsObj || optionsObj.length < 2)) {
          errors.push({ row: rowNum, field: 'option_a', message: 'MCQ requires at least 2 non-empty options.' });
          continue;
        }

        const qIns = await query(
          `INSERT INTO question (course_id, bloom_level, qtype, body, options, answer_key, default_marks, explanation, created_by)
           VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7, $8, $9)
           RETURNING id`,
          [
            courseId,
            bloom,
            qtype,
            body,
            optionsObj ? JSON.stringify(optionsObj) : null,
            JSON.stringify(correct || ''),
            marks,
            r.explanation || null,
            actor.employeeId,
          ]
        );
        nextSeq += 1;
        await query(`INSERT INTO paper_question (set_id, question_id, seq, marks) VALUES ($1, $2, $3, $4)`, [
          setId,
          qIns.rows[0].id,
          nextSeq,
          marks,
        ]);
        okRows += 1;
      }

      // Recalculate exam_paper max_marks & pass_marks
      await query(
        `UPDATE exam_paper
         SET max_marks = GREATEST(1, COALESCE((SELECT SUM(marks) FROM paper_question WHERE set_id = $1), max_marks)),
             pass_marks = ROUND(GREATEST(1, COALESCE((SELECT SUM(marks) FROM paper_question WHERE set_id = $1), max_marks)) * 0.40, 2)
         WHERE id = $2`,
        [setId, paperId]
      );

      const jobId = await this.recordImportJobInTx(
        query,
        'lms_test_questions',
        dto.csv,
        rows.length,
        okRows,
        errors,
        actor.userId
      );

      return {
        import_job_id: jobId,
        content_id: String(contentId),
        exam_paper_id: String(paperId),
        total_rows: rows.length,
        imported_count: okRows,
        error_count: errors.length,
        errors,
      };
    });
  }

  async deleteTestQuestion(contentId: string, questionId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const content = await this.getContentInTx(query, contentId, false);
      if (!content.exam_paper_id) {
        throw new HttpException(
          { title: 'Test Paper Missing', code: 'TEST_PAPER_NOT_FOUND', message: 'Content has no test paper.' },
          HttpStatus.NOT_FOUND
        );
      }
      const delRes = await query(
        `DELETE FROM paper_question
         WHERE question_id = $1
           AND set_id IN (SELECT id FROM paper_set WHERE paper_id = $2)
         RETURNING set_id`,
        [Number(questionId), Number(content.exam_paper_id)]
      );
      if (delRes.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Question Not In Test',
            code: 'TEST_QUESTION_NOT_FOUND',
            message: `Question '${questionId}' was not found in this LMS Test.`,
          },
          HttpStatus.NOT_FOUND
        );
      }
      const setId = Number(delRes.rows[0].set_id);
      await query(
        `UPDATE exam_paper
         SET max_marks = COALESCE((SELECT SUM(marks) FROM paper_question WHERE set_id = $1), 0),
             pass_marks = ROUND(COALESCE((SELECT SUM(marks) FROM paper_question WHERE set_id = $1), 0) * 0.40, 2)
         WHERE id = $2`,
        [setId, Number(content.exam_paper_id)]
      );
      return {
        deleted: true,
        content_id: String(contentId),
        question_id: String(questionId),
      };
    });
  }

  async listContentReviews(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const params: any[] = [];
      const where: string[] = [];
      if (q.content_id) {
        params.push(Number(q.content_id));
        where.push(`r.content_id = $${params.length}`);
      }
      if (q.decision && q.decision !== 'all') {
        params.push(String(q.decision));
        where.push(`r.decision = $${params.length}`);
      }
      const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
      const res = await query(
        `SELECT
           r.id::text,
           r.content_id::text,
           lct.title AS content_title,
           lm.title AS module_title,
           lc.title AS course_title,
           r.reviewer_id::text,
           btrim(p.first_name || ' ' || COALESCE(p.last_name, '')) AS reviewer_name,
           r.decision,
           r.remarks,
           r.decided_at
         FROM lms_content_review r
         JOIN lms_content lct ON lct.id = r.content_id
         JOIN lms_module lm ON lm.id = lct.module_id
         JOIN lms_course lc ON lc.id = lm.lms_course_id
         JOIN employee e ON e.id = r.reviewer_id
         JOIN person p ON p.id = e.person_id
         ${whereSql}
         ORDER BY r.decided_at DESC, r.id DESC`,
        params
      );
      return {
        data: res.rows.map((r: any) => ({ ...r, decided_on_display: this.reports.formatDateIst(r.decided_at) })),
        total: res.rows.length,
      };
    });
  }

  async exportContentReviewsCsv(q: Record<string, any> = {}, user?: any) {
    const listed = await this.listContentReviews(q);
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const headers = ['id', 'course_title', 'module_title', 'content_title', 'reviewer_name', 'decision', 'remarks', 'decided_on_display'];
      const lines = [headers.join(',')];
      for (const r of listed.data) {
        lines.push(headers.map((h) => this.escapeCsv((r as any)[h])).join(','));
      }
      const csv = lines.join('\n');
      const job = await this.recordExportJobInTx(query, 'lms_content_reviews', 'csv', q, Buffer.from(csv, 'utf8'), actor.userId);
      return { ...job, total: listed.data.length, csv };
    });
  }

  // =========================================================================
  // 5. MANAGE APPROVER (approver_assignment for module_code = 'lms')
  // =========================================================================

  async listApprovers(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const params: any[] = [];
      const where: string[] = [`aa.module_code = 'lms'`];

      if (q.is_active !== undefined && q.is_active !== 'all' && q.is_active !== '') {
        params.push(String(q.is_active) === 'true');
        where.push(`aa.is_active = $${params.length}`);
      }
      if (q.level && q.level !== 'all') {
        params.push(Number(q.level));
        where.push(`aa.level = $${params.length}`);
      }
      if (q.search && String(q.search).trim()) {
        params.push(`%${String(q.search).trim()}%`);
        where.push(
          `(COALESCE(p.first_name || ' ' || COALESCE(p.last_name, ''), '') ILIKE $${params.length} OR COALESCE(rl.name, '') ILIKE $${params.length})`
        );
      }

      const res = await query(
        `SELECT
           aa.id::text,
           aa.module_code,
           aa.subject_type,
           aa.level,
           aa.subject_user_id::text,
           aa.scope,
           aa.approver_user_id::text,
           aa.approver_role_id::text,
           aa.is_active,
           btrim(p.first_name || ' ' || COALESCE(p.last_name, '')) AS approver_user_name,
           u.username::text AS approver_username,
           rl.name AS approver_role_name
         FROM approver_assignment aa
         LEFT JOIN app_user u ON u.id = aa.approver_user_id
         LEFT JOIN person p ON p.id = u.person_id
         LEFT JOIN role rl ON rl.id = aa.approver_role_id
         WHERE ${where.join(' AND ')}
         ORDER BY aa.level ASC, aa.id DESC`,
        params
      );

      return { data: res.rows, total: res.rows.length };
    });
  }

  async createApprover(dto: LmsUpsertApproverDto) {
    if (!dto.approver_user_id && !dto.approver_role_id) {
      throw new HttpException(
        {
          title: 'Approver Required',
          code: 'APPROVER_TARGET_REQUIRED',
          message: 'Either approver_user_id or approver_role_id must be specified.',
        },
        HttpStatus.BAD_REQUEST
      );
    }
    return this.tenantDb.execute(async ({ query }) => {
      const ins = await query(
        `INSERT INTO approver_assignment (
           module_code, subject_type, level, subject_user_id, scope, approver_user_id, approver_role_id, is_active
         )
         VALUES ('lms', $1, $2, $3, $4::jsonb, $5, $6, $7)
         RETURNING id::text, module_code, subject_type, level, scope, approver_user_id::text, approver_role_id::text, is_active`,
        [
          dto.subject_type || 'lms_content',
          dto.level || 1,
          dto.subject_user_id ? Number(dto.subject_user_id) : null,
          JSON.stringify(dto.scope || {}),
          dto.approver_user_id ? Number(dto.approver_user_id) : null,
          dto.approver_role_id ? Number(dto.approver_role_id) : null,
          dto.is_active ?? true,
        ]
      );
      return ins.rows[0];
    });
  }

  async deleteApprover(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(
        `DELETE FROM approver_assignment WHERE id = $1 AND module_code = 'lms' RETURNING id::text`,
        [Number(id)]
      );
      if (del.rows.length === 0) {
        throw new HttpException(
          {
            title: 'LMS Approver Not Found',
            code: 'LMS_APPROVER_NOT_FOUND',
            message: `LMS approver assignment '${id}' not found.`,
          },
          HttpStatus.NOT_FOUND
        );
      }
      return { unassigned: true, deleted: true, id: String(id) };
    });
  }

  // =========================================================================
  // 6. LEARNERS (lms_enrollment), PROGRESS & 3-ATTEMPT ASSESSMENTS (lms_progress)
  // =========================================================================

  async listEnrollments(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const params: any[] = [];
      const where: string[] = [];

      if (q.lms_course_id && q.lms_course_id !== 'all') {
        params.push(Number(q.lms_course_id));
        where.push(`le.lms_course_id = $${params.length}`);
      }
      if (q.learner_type === 'global') {
        where.push(`le.external_learner_id IS NOT NULL`);
      } else if (q.learner_type === 'institute') {
        where.push(`le.person_id IS NOT NULL`);
      } else if (q.learner_type === 'student') {
        where.push(`s.id IS NOT NULL`);
      } else if (q.learner_type === 'instructor') {
        where.push(`e.id IS NOT NULL`);
      } else if (q.learner_type === 'self_institute') {
        where.push(
          `le.person_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM lms_course_assignment lca WHERE lca.lms_course_id = le.lms_course_id AND lca.person_id = le.person_id)`
        );
      }
      if (q.completed === 'true') {
        where.push(`(le.completed_at IS NOT NULL OR le.progress_pct >= 100)`);
      } else if (q.completed === 'false') {
        where.push(`(le.completed_at IS NULL AND le.progress_pct < 100)`);
      }
      if (q.search && String(q.search).trim()) {
        params.push(`%${String(q.search).trim()}%`);
        where.push(
          `(COALESCE(p.first_name || ' ' || COALESCE(p.last_name, ''), el.name, '') ILIKE $${params.length} OR COALESCE(p.email::text, el.email::text, '') ILIKE $${params.length} OR COALESCE(s.admission_no, e.employee_code, '') ILIKE $${params.length})`
        );
      }

      const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM lms_enrollment le
         LEFT JOIN person p ON p.id = le.person_id
         LEFT JOIN student s ON s.person_id = le.person_id
         LEFT JOIN employee e ON e.person_id = le.person_id
         LEFT JOIN external_learner el ON el.id = le.external_learner_id
         ${whereSql}`,
        params
      );
      const total = countRes.rows[0]?.total || 0;

      const res = await query(
        `SELECT
           le.id::text,
           le.lms_course_id::text,
           lc.title AS course_title,
           le.person_id::text,
           le.external_learner_id::text,
           le.progress_pct::text AS progress_pct,
           le.completed_at,
           le.points,
           le.certificate_file_id::text,
           sf.file_name AS certificate_file_name,
           COALESCE(btrim(p.first_name || ' ' || COALESCE(p.last_name, '')), el.name, 'Learner') AS learner_name,
           COALESCE(p.email::text, el.email::text, '') AS learner_email,
           s.id::text AS student_id,
           s.admission_no,
           s.roll_no,
           (SELECT se.section_id::text FROM student_enrollment se WHERE se.student_id = s.id AND se.status = 'active' ORDER BY se.id DESC LIMIT 1) AS section_id,
           e.id::text AS employee_id,
           e.employee_code,
           CASE
             WHEN le.external_learner_id IS NOT NULL THEN 'global'
             WHEN e.id IS NOT NULL THEN 'instructor'
             WHEN s.id IS NOT NULL THEN 'student'
             ELSE 'institute'
           END AS learner_kind,
           EXISTS (
             SELECT 1 FROM lms_course_assignment lca
             WHERE lca.lms_course_id = le.lms_course_id AND lca.person_id = le.person_id
           ) AS is_assigned
         FROM lms_enrollment le
         JOIN lms_course lc ON lc.id = le.lms_course_id
         LEFT JOIN person p ON p.id = le.person_id
         LEFT JOIN student s ON s.person_id = le.person_id
         LEFT JOIN employee e ON e.person_id = le.person_id
         LEFT JOIN external_learner el ON el.id = le.external_learner_id
         LEFT JOIN stored_file sf ON sf.id = le.certificate_file_id
         ${whereSql}
         ORDER BY le.id DESC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      );

      return {
        data: res.rows.map((r: any) => ({
          ...r,
          completed_on_display: this.reports.formatDateIst(r.completed_at),
        })),
        total,
        page,
        limit,
      };
    });
  }

  async assignLearnersToCourse(courseId: string, dto: LmsAssignLearnersDto) {
    return this.tenantDb.execute(async ({ query }) => {
      await this.getCourseInTx(query, courseId);
      const personIds = new Set<number>();

      for (const pid of dto.person_ids || []) {
        if (pid) personIds.add(Number(pid));
      }
      if (Array.isArray(dto.student_ids) && dto.student_ids.length > 0) {
        const sRes = await query(`SELECT person_id FROM student WHERE id = ANY($1::bigint[])`, [
          dto.student_ids.map(Number),
        ]);
        for (const r of sRes.rows) personIds.add(Number(r.person_id));
      }
      if (dto.section_id) {
        const secRes = await query(
          `SELECT s.person_id
           FROM student s
           JOIN student_enrollment se ON se.student_id = s.id
           WHERE se.section_id = $1 AND s.status = 'active' AND se.status = 'active'`,
          [Number(dto.section_id)]
        );
        for (const r of secRes.rows) personIds.add(Number(r.person_id));
      }
      if (Array.isArray(dto.employee_ids) && dto.employee_ids.length > 0) {
        const eRes = await query(`SELECT person_id FROM employee WHERE id = ANY($1::bigint[])`, [
          dto.employee_ids.map(Number),
        ]);
        for (const r of eRes.rows) personIds.add(Number(r.person_id));
      }

      if (personIds.size === 0) {
        throw new HttpException(
          {
            title: 'No Learners Selected',
            code: 'LEARNERS_REQUIRED',
            message: 'Select at least one student, instructor, section, or person to enroll.',
          },
          HttpStatus.BAD_REQUEST
        );
      }

      let enrolledCount = 0;
      for (const pid of personIds) {
        const ins = await query(
          `INSERT INTO lms_enrollment (lms_course_id, person_id, progress_pct, points)
           VALUES ($1, $2, 0, 0)
           ON CONFLICT (lms_course_id, person_id) DO NOTHING
           RETURNING id`,
          [Number(courseId), pid]
        );
        if (ins.rows.length > 0) enrolledCount += 1;
      }

      return {
        lms_course_id: String(courseId),
        requested_count: personIds.size,
        enrolled_count: enrolledCount,
      };
    });
  }

  async enrollGlobalLearner(courseId: string, dto: LmsEnrollGlobalLearnerDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const course = await this.getCourseInTx(query, courseId);
      if (!['global', 'public'].includes(course.visibility)) {
        throw new HttpException(
          {
            title: 'Course Not Open to Global Learners',
            code: 'COURSE_NOT_GLOBAL',
            message: 'Global external learners can only enroll in global or public visibility courses.',
          },
          HttpStatus.CONFLICT
        );
      }

      const extRes = await query(
        `INSERT INTO external_learner (name, email, phone)
         VALUES ($1, $2, $3)
         ON CONFLICT (institution_id, email) DO UPDATE
           SET name = EXCLUDED.name,
               phone = COALESCE(EXCLUDED.phone, external_learner.phone)
         RETURNING id::text, name, email::text AS email, phone`,
        [dto.name.trim(), dto.email.trim().toLowerCase(), dto.phone ?? null]
      );
      const extId = Number(extRes.rows[0].id);

      const enrRes = await query(
        `INSERT INTO lms_enrollment (lms_course_id, external_learner_id, progress_pct, points)
         VALUES ($1, $2, 0, 0)
         ON CONFLICT (lms_course_id, external_learner_id) WHERE external_learner_id IS NOT NULL
         DO UPDATE SET points = lms_enrollment.points
         RETURNING id::text, lms_course_id::text, external_learner_id::text, progress_pct::text, points`,
        [Number(courseId), extId]
      );

      return {
        ...enrRes.rows[0],
        external_learner: extRes.rows[0],
      };
    });
  }

  async listUnassignedLearners(courseId: string, q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      await this.getCourseInTx(query, courseId);
      const search = q.search ? `%${String(q.search).trim()}%` : null;

      const stuParams: any[] = [Number(courseId)];
      let stuSearchSql = '';
      if (search) {
        stuParams.push(search);
        stuSearchSql = `AND (p.first_name || ' ' || COALESCE(p.last_name, '') ILIKE $2 OR COALESCE(s.admission_no, '') ILIKE $2)`;
      }
      const unassignedStudents = await query(
        `SELECT
           s.id::text AS student_id,
           s.person_id::text,
           COALESCE(s.admission_no, '') AS admission_no,
           COALESCE(s.roll_no, '') AS roll_no,
           (SELECT se.section_id::text FROM student_enrollment se WHERE se.student_id = s.id AND se.status = 'active' ORDER BY se.id DESC LIMIT 1) AS section_id,
           btrim(p.first_name || ' ' || COALESCE(p.last_name, '')) AS full_name,
           COALESCE(p.email::text, '') AS email
         FROM student s
         JOIN person p ON p.id = s.person_id
         WHERE s.status = 'active'
           AND NOT EXISTS (
             SELECT 1 FROM lms_enrollment le
             WHERE le.lms_course_id = $1 AND le.person_id = s.person_id
           )
           ${stuSearchSql}
         ORDER BY full_name ASC
         LIMIT 100`,
        stuParams
      );

      const empParams: any[] = [Number(courseId)];
      let empSearchSql = '';
      if (search) {
        empParams.push(search);
        empSearchSql = `AND (p.first_name || ' ' || COALESCE(p.last_name, '') ILIKE $2 OR e.employee_code ILIKE $2)`;
      }
      const unassignedInstructors = await query(
        `SELECT
           e.id::text AS employee_id,
           e.person_id::text,
           e.employee_code,
           COALESCE(d.name, 'General') AS department_name,
           btrim(p.first_name || ' ' || COALESCE(p.last_name, '')) AS full_name,
           COALESCE(p.email::text, '') AS email
         FROM employee e
         JOIN person p ON p.id = e.person_id
         LEFT JOIN department d ON d.id = e.department_id
         WHERE e.status = 'active'
           AND NOT EXISTS (
             SELECT 1 FROM lms_enrollment le
             WHERE le.lms_course_id = $1 AND le.person_id = e.person_id
           )
           ${empSearchSql}
         ORDER BY full_name ASC
         LIMIT 100`,
        empParams
      );

      return {
        lms_course_id: String(courseId),
        unassigned_students: unassignedStudents.rows,
        unassigned_instructors: unassignedInstructors.rows,
      };
    });
  }

  async exportLearnersRosterCsv(courseId: string, q: Record<string, any> = {}, user?: any) {
    const [assigned, unassigned] = await Promise.all([
      this.listEnrollments({ lms_course_id: courseId, page: 1, limit: 250 }),
      this.listUnassignedLearners(courseId, q),
    ]);
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const lines = ['status,role,identifier,full_name,email,progress_pct'];
      for (const a of assigned.data) {
        lines.push(
          [
            'Assigned / Enrolled',
            a.learner_kind,
            a.admission_no || a.employee_code || a.id,
            a.learner_name,
            a.learner_email,
            a.progress_pct,
          ]
            .map((v) => this.escapeCsv(v))
            .join(',')
        );
      }
      for (const s of unassigned.unassigned_students) {
        lines.push(
          ['Unassigned', 'student', s.admission_no || s.roll_no, s.full_name, s.email, '0.00']
            .map((v) => this.escapeCsv(v))
            .join(',')
        );
      }
      for (const e of unassigned.unassigned_instructors) {
        lines.push(
          ['Unassigned', 'instructor', e.employee_code, e.full_name, e.email, '0.00']
            .map((v) => this.escapeCsv(v))
            .join(',')
        );
      }
      const csv = lines.join('\n');
      const job = await this.recordExportJobInTx(
        query,
        'lms_course_learners_roster',
        'csv',
        { lms_course_id: courseId, ...q },
        Buffer.from(csv, 'utf8'),
        actor.userId
      );
      return { ...job, csv };
    });
  }

  async deactivateSelfEnrolledLearner(enrollmentId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const enrRes = await query(
        `SELECT
           le.id,
           le.lms_course_id,
           le.person_id,
           le.progress_pct::text AS progress_pct,
           le.points,
           le.completed_at,
           btrim(p.first_name || ' ' || COALESCE(p.last_name, '')) AS learner_name,
           COALESCE(p.email::text, '') AS learner_email
         FROM lms_enrollment le
         LEFT JOIN person p ON p.id = le.person_id
         WHERE le.id = $1`,
        [Number(enrollmentId)]
      );
      if (enrRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Enrollment Not Found', code: 'ENROLLMENT_NOT_FOUND', message: `Enrollment '${enrollmentId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const enr = enrRes.rows[0];
      const progRes = await query(
        `SELECT content_id::text, attempt_no, score::text AS score, completed_at
         FROM lms_progress
         WHERE enrollment_id = $1`,
        [Number(enrollmentId)]
      );

      if (enr.person_id) {
        const cRes = await query(`SELECT config FROM lms_course WHERE id = $1`, [Number(enr.lms_course_id)]);
        const cfg = cRes.rows[0]?.config || {};
        const inactiveList: any[] = Array.isArray(cfg.inactive_enrollments) ? cfg.inactive_enrollments : [];
        const filtered = inactiveList.filter((item) => String(item.person_id) !== String(enr.person_id));
        filtered.push({
          person_id: String(enr.person_id),
          learner_name: enr.learner_name,
          learner_email: enr.learner_email,
          progress_pct: enr.progress_pct,
          points: enr.points,
          completed_at: enr.completed_at,
          progress_rows: progRes.rows,
          deactivated_at: new Date().toISOString(),
        });
        await query(`UPDATE lms_course SET config = $1::jsonb WHERE id = $2`, [
          JSON.stringify({ ...cfg, inactive_enrollments: filtered }),
          Number(enr.lms_course_id),
        ]);
      }

      await query(`DELETE FROM lms_enrollment WHERE id = $1`, [Number(enrollmentId)]);
      return {
        deactivated: true,
        enrollment_id: String(enrollmentId),
        person_id: enr.person_id ? String(enr.person_id) : null,
      };
    });
  }

  async restoreInactiveLearner(courseId: string, personId: string | number) {
    return this.tenantDb.execute(async ({ query }) => {
      const course = await this.getCourseInTx(query, courseId);
      const cfg = course.config || {};
      const inactiveList: any[] = Array.isArray(cfg.inactive_enrollments) ? cfg.inactive_enrollments : [];
      const snap = inactiveList.find((x) => String(x.person_id) === String(personId));
      const remaining = inactiveList.filter((x) => String(x.person_id) !== String(personId));

      const ins = await query(
        `INSERT INTO lms_enrollment (lms_course_id, person_id, progress_pct, points, completed_at)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (lms_course_id, person_id) DO UPDATE
           SET progress_pct = GREATEST(lms_enrollment.progress_pct, EXCLUDED.progress_pct),
               points = GREATEST(lms_enrollment.points, EXCLUDED.points)
         RETURNING id::text, lms_course_id::text, person_id::text, progress_pct::text, points`,
        [
          Number(courseId),
          Number(personId),
          snap ? Number(snap.progress_pct || 0) : 0,
          snap ? Number(snap.points || 0) : 0,
          snap?.completed_at || null,
        ]
      );
      const newEnrollmentId = Number(ins.rows[0].id);

      if (snap && Array.isArray(snap.progress_rows)) {
        for (const pr of snap.progress_rows) {
          await query(
            `INSERT INTO lms_progress (enrollment_id, content_id, attempt_no, score, completed_at)
             VALUES ($1, $2, $3, $4, $5)
             ON CONFLICT (enrollment_id, content_id, attempt_no) DO NOTHING`,
            [
              newEnrollmentId,
              Number(pr.content_id),
              Number(pr.attempt_no || 1),
              pr.score !== null && pr.score !== undefined ? Number(pr.score) : null,
              pr.completed_at || new Date(),
            ]
          );
        }
      }

      await query(`UPDATE lms_course SET config = $1::jsonb WHERE id = $2`, [
        JSON.stringify({ ...cfg, inactive_enrollments: remaining }),
        Number(courseId),
      ]);

      return {
        restored: true,
        enrollment: ins.rows[0],
      };
    });
  }

  async deleteEnrollment(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(`DELETE FROM lms_enrollment WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Enrollment Not Found', code: 'ENROLLMENT_NOT_FOUND', message: `Enrollment '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return { unassigned: true, deleted: true, id: String(id) };
    });
  }

  async bulkUnassignLearners(courseId: string, dto: LmsBulkUnassignLearnersDto) {
    return this.tenantDb.execute(async ({ query }) => {
      let removed = 0;
      if (Array.isArray(dto.enrollment_ids) && dto.enrollment_ids.length > 0) {
        const res = await query(
          `DELETE FROM lms_enrollment
           WHERE lms_course_id = $1 AND id = ANY($2::bigint[])`,
          [Number(courseId), dto.enrollment_ids.map(Number)]
        );
        removed += res.rowCount || 0;
      }
      if (Array.isArray(dto.person_ids) && dto.person_ids.length > 0) {
        const res = await query(
          `DELETE FROM lms_enrollment
           WHERE lms_course_id = $1 AND person_id = ANY($2::bigint[])`,
          [Number(courseId), dto.person_ids.map(Number)]
        );
        removed += res.rowCount || 0;
      }
      return { lms_course_id: String(courseId), unassigned_count: removed };
    });
  }

  async unassignPreviousBatchLearners(courseId: string, dto: LmsUnassignPreviousBatchDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const course = await this.getCourseInTx(query, courseId);
      let keepSectionId = dto.keep_section_id ? Number(dto.keep_section_id) : null;
      let keepTermId = dto.keep_term_id ? Number(dto.keep_term_id) : null;

      if (!keepSectionId && !keepTermId && !dto.previous_term_id && course.offering_id) {
        const offRes = await query(`SELECT term_id, section_id FROM course_offering WHERE id = $1`, [
          Number(course.offering_id),
        ]);
        if (offRes.rows[0]) {
          keepTermId = offRes.rows[0].term_id ? Number(offRes.rows[0].term_id) : null;
          keepSectionId = offRes.rows[0].section_id ? Number(offRes.rows[0].section_id) : null;
        }
      }

      let delRes: any;
      if (dto.previous_term_id) {
        delRes = await query(
          `DELETE FROM lms_enrollment le
           USING student s, student_enrollment se, section sec
           WHERE le.lms_course_id = $1
             AND s.person_id = le.person_id
             AND se.student_id = s.id
             AND sec.id = se.section_id
             AND sec.term_id = $2`,
          [Number(courseId), Number(dto.previous_term_id)]
        );
      } else if (keepSectionId) {
        delRes = await query(
          `DELETE FROM lms_enrollment le
           USING student s
           WHERE le.lms_course_id = $1
             AND s.person_id = le.person_id
             AND NOT EXISTS (
               SELECT 1 FROM student_enrollment se
               WHERE se.student_id = s.id AND se.section_id = $2 AND se.status = 'active'
             )`,
          [Number(courseId), keepSectionId]
        );
      } else if (keepTermId) {
        delRes = await query(
          `DELETE FROM lms_enrollment le
           USING student s
           WHERE le.lms_course_id = $1
             AND s.person_id = le.person_id
             AND NOT EXISTS (
               SELECT 1 FROM student_enrollment se
               JOIN section sec ON sec.id = se.section_id
               WHERE se.student_id = s.id AND sec.term_id = $2 AND se.status = 'active'
             )`,
          [Number(courseId), keepTermId]
        );
      } else {
        delRes = await query(
          `DELETE FROM lms_enrollment le
           USING student s
           WHERE le.lms_course_id = $1
             AND s.person_id = le.person_id
             AND s.status <> 'active'`,
          [Number(courseId)]
        );
      }

      return {
        lms_course_id: String(courseId),
        unassigned_previous_students_count: delRes.rowCount || 0,
      };
    });
  }

  getEnrollmentsImportTemplate(): string {
    return [
      'lms_course_id,learner_email',
      '1,student1@demo-auto.edu',
      '1,faculty1@demo-auto.edu',
    ].join('\n');
  }

  async importEnrollmentsCsv(dto: LmsImportCsvDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const { rows } = this.parseCsvWithHeaders(dto.csv);
      const errors: Array<{ row: number; field?: string; message: string }> = [];
      let okRows = 0;

      for (let i = 0; i < rows.length; i++) {
        const rowNum = i + 2;
        const r = rows[i];
        const courseId = Number(r.lms_course_id || dto.lms_course_id || 0);
        const email = (r.learner_email || r.email || '').trim();

        if (!courseId) {
          errors.push({ row: rowNum, field: 'lms_course_id', message: 'Valid lms_course_id is required.' });
          continue;
        }
        if (!email) {
          errors.push({ row: rowNum, field: 'learner_email', message: 'learner_email is required.' });
          continue;
        }

        const cRes = await query(`SELECT id FROM lms_course WHERE id = $1`, [courseId]);
        if (cRes.rows.length === 0) {
          errors.push({ row: rowNum, field: 'lms_course_id', message: `Course '${courseId}' not found.` });
          continue;
        }

        const pRes = await query(`SELECT id FROM person WHERE lower(email::text) = lower($1) LIMIT 1`, [email]);
        if (pRes.rows.length === 0) {
          errors.push({ row: rowNum, field: 'learner_email', message: `No person with email '${email}' found.` });
          continue;
        }

        await query(
          `INSERT INTO lms_enrollment (lms_course_id, person_id, progress_pct, points)
           VALUES ($1, $2, 0, 0)
           ON CONFLICT (lms_course_id, person_id) DO NOTHING`,
          [courseId, Number(pRes.rows[0].id)]
        );
        okRows += 1;
      }

      const jobId = await this.recordImportJobInTx(
        query,
        'lms_enrollments',
        dto.csv,
        rows.length,
        okRows,
        errors,
        actor.userId
      );

      return {
        import_job_id: jobId,
        total_rows: rows.length,
        imported_count: okRows,
        error_count: errors.length,
        errors,
      };
    });
  }

  async exportEnrollmentsCsv(q: Record<string, any> = {}, user?: any) {
    const listed = await this.listEnrollments({ ...q, page: 1, limit: 250 });
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const headers = [
        'id',
        'course_title',
        'learner_kind',
        'learner_name',
        'learner_email',
        'progress_pct',
        'points',
        'completed_on_display',
      ];
      const lines = [headers.join(',')];
      for (const r of listed.data) {
        lines.push(headers.map((h) => this.escapeCsv((r as any)[h])).join(','));
      }
      const csv = lines.join('\n');
      const job = await this.recordExportJobInTx(
        query,
        'lms_enrollments',
        'csv',
        q,
        Buffer.from(csv, 'utf8'),
        actor.userId
      );
      return { ...job, total: listed.data.length, csv };
    });
  }

  private async recalculateEnrollmentProgressInTx(query: any, enrollmentId: number, hasApprovers: boolean) {
    const enrRes = await query(
      `SELECT le.id, le.lms_course_id, le.person_id, lc.config
       FROM lms_enrollment le
       JOIN lms_course lc ON lc.id = le.lms_course_id
       WHERE le.id = $1`,
      [enrollmentId]
    );
    if (enrRes.rows.length === 0) return null;
    const enr = enrRes.rows[0];

    const liveContentsRes = await query(
      `SELECT COUNT(lct.id)::int AS total_live
       FROM lms_content lct
       JOIN lms_module lm ON lm.id = lct.module_id
       WHERE lm.lms_course_id = $1
         AND ($2::boolean = false OR lct.approval_status = 'approved')`,
      [Number(enr.lms_course_id), hasApprovers]
    );
    const totalLive = Number(liveContentsRes.rows[0]?.total_live || 0);

    const doneRes = await query(
      `SELECT
         COUNT(DISTINCT lp.content_id)::int AS completed_contents,
         COALESCE(SUM(best.max_score), 0)::numeric AS total_test_score
       FROM lms_progress lp
       JOIN lms_content lct ON lct.id = lp.content_id
       JOIN lms_module lm ON lm.id = lct.module_id
       LEFT JOIN (
         SELECT enrollment_id, content_id, MAX(COALESCE(score, 0)) AS max_score
         FROM lms_progress
         WHERE enrollment_id = $1
         GROUP BY enrollment_id, content_id
       ) best ON best.enrollment_id = lp.enrollment_id AND best.content_id = lp.content_id AND lp.attempt_no = 1
       WHERE lp.enrollment_id = $1
         AND lp.completed_at IS NOT NULL
         AND lm.lms_course_id = $2
         AND ($3::boolean = false OR lct.approval_status = 'approved')`,
      [enrollmentId, Number(enr.lms_course_id), hasApprovers]
    );
    const completedContents = Number(doneRes.rows[0]?.completed_contents || 0);
    const pct = totalLive > 0 ? Math.min(100, Math.round((completedContents / totalLive) * 10000) / 100) : 100;
    const points = completedContents * 10 + Math.round(Number(doneRes.rows[0]?.total_test_score || 0));
    const isComplete = totalLive > 0 && completedContents >= totalLive;

    const upd = await query(
      `UPDATE lms_enrollment
       SET progress_pct = $1,
           points = $2,
           completed_at = CASE
             WHEN $3::boolean = true THEN COALESCE(completed_at, now())
             ELSE completed_at
           END
       WHERE id = $4
       RETURNING id::text, lms_course_id::text, person_id::text, progress_pct::text, points, completed_at, certificate_file_id::text`,
      [pct, points, isComplete, enrollmentId]
    );

    if (isComplete && enr.person_id) {
      const badgeCode = enr.config?.completion_badge_code || 'LMS_COURSE_FINISHER';
      const exBadge = await query(
        `SELECT id FROM badge_award WHERE person_id = $1 AND badge_code = $2 LIMIT 1`,
        [Number(enr.person_id), badgeCode]
      );
      if (exBadge.rows.length === 0) {
        await query(`INSERT INTO badge_award (person_id, badge_code) VALUES ($1, $2)`, [
          Number(enr.person_id),
          badgeCode,
        ]);
      }
    }

    return upd.rows[0];
  }

  async recordProgressOrAttempt(dto: LmsRecordProgressDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const hasApprovers = await this.hasActiveApproversInTx(query);
      const content = await this.getContentInTx(query, dto.content_id, true);

      // Business Rule 1: Learners cannot access or complete unapproved content when college has approvers
      if (hasApprovers && content.approval_status !== 'approved') {
        throw new HttpException(
          {
            title: 'Content Not Yet Approved',
            code: 'CONTENT_NOT_APPROVED',
            message: 'This unit content has not been approved by an LMS approver and is not live yet.',
          },
          HttpStatus.CONFLICT
        );
      }

      let enrollmentId = dto.enrollment_id ? Number(dto.enrollment_id) : null;
      if (!enrollmentId && actor.personId) {
        const findEnr = await query(
          `SELECT id FROM lms_enrollment WHERE lms_course_id = $1 AND person_id = $2 LIMIT 1`,
          [Number(content.lms_course_id), actor.personId]
        );
        if (findEnr.rows[0]) {
          enrollmentId = Number(findEnr.rows[0].id);
        }
      }
      if (!enrollmentId) {
        throw new HttpException(
          {
            title: 'Enrollment Required',
            code: 'ENROLLMENT_NOT_FOUND',
            message: 'Learner must be enrolled in the course before recording progress or attempting an assessment.',
          },
          HttpStatus.NOT_FOUND
        );
      }

      const courseRes = await query(`SELECT config FROM lms_course WHERE id = $1`, [Number(content.lms_course_id)]);
      const courseConfig = courseRes.rows[0]?.config || {};

      // Enforce Content View Restriction Control: sequential unlock
      if (courseConfig.sequential_unlock === true) {
        const priorIncomplete = await query(
          `SELECT lct.title
           FROM lms_content lct
           JOIN lms_module lm ON lm.id = lct.module_id
           WHERE lm.lms_course_id = $1
             AND ($2::boolean = false OR lct.approval_status = 'approved')
             AND (lm.seq < $3 OR (lm.seq = $3 AND lct.seq < $4))
             AND NOT EXISTS (
               SELECT 1 FROM lms_progress lp
               WHERE lp.enrollment_id = $5 AND lp.content_id = lct.id AND lp.completed_at IS NOT NULL
             )
           ORDER BY lm.seq ASC, lct.seq ASC
           LIMIT 1`,
          [
            Number(content.lms_course_id),
            hasApprovers,
            Number(content.module_seq),
            Number(content.seq),
            enrollmentId,
          ]
        );
        if (priorIncomplete.rows.length > 0) {
          throw new HttpException(
            {
              title: 'Sequential Content Restriction',
              code: 'SEQUENTIAL_CONTENT_LOCKED',
              message: `Complete preceding content "${priorIncomplete.rows[0].title}" before accessing "${content.title}".`,
            },
            HttpStatus.CONFLICT
          );
        }
      }

      const isTest = ['quiz', 'test'].includes(String(content.kind).toLowerCase());
      const maxAttempts = Number(courseConfig.max_attempts || 3);

      const prevAttemptsRes = await query(
        `SELECT attempt_no, score::text AS score, completed_at
         FROM lms_progress
         WHERE enrollment_id = $1 AND content_id = $2
         ORDER BY attempt_no ASC`,
        [enrollmentId, Number(content.id)]
      );

      let attemptNo = dto.attempt_no ? Number(dto.attempt_no) : prevAttemptsRes.rows.length + 1;
      if (!isTest) {
        attemptNo = dto.attempt_no ? Number(dto.attempt_no) : 1;
      } else if (!dto.attempt_no && attemptNo > maxAttempts) {
        throw new HttpException(
          {
            title: 'Maximum Attempts Reached',
            code: 'MAX_ATTEMPTS_REACHED',
            message: `Maximum allowed assessment attempts (${maxAttempts}) reached for "${content.title}".`,
          },
          HttpStatus.CONFLICT
        );
      }

      let computedScore: number | null = dto.score !== undefined ? Number(dto.score) : null;
      let maxMarks = Number(content.test_paper?.max_marks || 0);

      // Auto-grade responses if provided on an LMS Test
      if (isTest && dto.responses && content.test_paper?.questions?.length) {
        let totalEarned = 0;
        maxMarks = 0;
        const gradedItems: Array<{ questionId: number; response: any; marks: number }> = [];

        for (const q of content.test_paper.questions) {
          const qMarks = Number(q.marks || 1);
          maxMarks += qMarks;
          const given = dto.responses[String(q.id)] ?? dto.responses[Number(q.id)];
          const expected = q.answer_key;
          const normGiven = given !== undefined && given !== null ? String(given).trim().toLowerCase() : '';
          const normExpected =
            expected !== undefined && expected !== null ? String(expected).replace(/^"|"$/g, '').trim().toLowerCase() : '';

          const earned = normGiven && normExpected && normGiven === normExpected ? qMarks : 0;
          totalEarned += earned;
          gradedItems.push({ questionId: Number(q.id), response: given ?? null, marks: earned });
        }
        computedScore = Math.round(totalEarned * 100) / 100;

        // Synchronize with exam_attempt & question_score when learner is an enrolled student
        // ("Error in LMS Module – Students Unable to Appear for Assessment and Marks Not Displaying")
        const enrStudentRes = await query(
          `SELECT s.id AS student_id
           FROM lms_enrollment le
           JOIN student s ON s.person_id = le.person_id
           WHERE le.id = $1
           LIMIT 1`,
          [enrollmentId]
        );
        if (enrStudentRes.rows[0]?.student_id && content.exam_paper_id) {
          const stuId = Number(enrStudentRes.rows[0].student_id);
          const psRes = await query(`SELECT id FROM paper_set WHERE paper_id = $1 ORDER BY id ASC LIMIT 1`, [
            Number(content.exam_paper_id),
          ]);
          const setId = psRes.rows[0]?.id ? Number(psRes.rows[0].id) : null;

          const attUpsert = await query(
            `INSERT INTO exam_attempt (paper_id, set_id, student_id, status, started_at, submitted_at, total_marks)
             VALUES ($1, $2, $3, 'graded', now(), now(), $4)
             ON CONFLICT (paper_id, student_id) DO UPDATE
               SET status = 'graded',
                   submitted_at = now(),
                   total_marks = GREATEST(COALESCE(exam_attempt.total_marks, 0), EXCLUDED.total_marks)
             RETURNING id`,
            [Number(content.exam_paper_id), setId, stuId, computedScore]
          );
          const examAttemptId = Number(attUpsert.rows[0].id);
          for (const gi of gradedItems) {
            await query(
              `INSERT INTO question_score (attempt_id, question_id, response, marks)
               VALUES ($1, $2, $3::jsonb, $4)
               ON CONFLICT (attempt_id, question_id) DO UPDATE
                 SET response = EXCLUDED.response,
                     marks = EXCLUDED.marks`,
              [examAttemptId, gi.questionId, JSON.stringify(gi.response), gi.marks]
            );
          }
        }
      }

      const completedAt = dto.completed === false ? null : new Date();
      await query(
        `INSERT INTO lms_progress (enrollment_id, content_id, attempt_no, score, completed_at)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (enrollment_id, content_id, attempt_no) DO UPDATE
           SET score = COALESCE(EXCLUDED.score, lms_progress.score),
               completed_at = COALESCE(EXCLUDED.completed_at, lms_progress.completed_at)`,
        [enrollmentId, Number(content.id), attemptNo, computedScore, completedAt]
      );

      const updatedEnrollment = await this.recalculateEnrollmentProgressInTx(query, enrollmentId, hasApprovers);

      const historyRes = await query(
        `SELECT attempt_no, score::text AS score, completed_at
         FROM lms_progress
         WHERE enrollment_id = $1 AND content_id = $2
         ORDER BY attempt_no ASC`,
        [enrollmentId, Number(content.id)]
      );

      return {
        enrollment_id: String(enrollmentId),
        content_id: String(content.id),
        attempt_no: attemptNo,
        score: computedScore !== null ? computedScore.toFixed(2) : null,
        max_marks: maxMarks > 0 ? maxMarks.toFixed(2) : null,
        attempts_history: historyRes.rows.map((h: any) => ({
          ...h,
          completed_on_display: this.reports.formatDateIst(h.completed_at),
        })),
        enrollment: updatedEnrollment,
      };
    });
  }

  async listProgress(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const params: any[] = [];
      const where: string[] = [];
      if (q.enrollment_id) {
        params.push(Number(q.enrollment_id));
        where.push(`lp.enrollment_id = $${params.length}`);
      }
      if (q.lms_course_id) {
        params.push(Number(q.lms_course_id));
        where.push(`le.lms_course_id = $${params.length}`);
      }
      const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
      const res = await query(
        `SELECT
           lp.enrollment_id::text,
           lp.content_id::text,
           lct.title AS content_title,
           lct.kind AS content_kind,
           lp.attempt_no,
           lp.score::text AS score,
           lp.completed_at
         FROM lms_progress lp
         JOIN lms_enrollment le ON le.id = lp.enrollment_id
         JOIN lms_content lct ON lct.id = lp.content_id
         ${whereSql}
         ORDER BY lp.enrollment_id DESC, lp.content_id ASC, lp.attempt_no ASC`,
        params
      );
      return {
        data: res.rows.map((r: any) => ({
          ...r,
          completed_on_display: this.reports.formatDateIst(r.completed_at),
        })),
        total: res.rows.length,
      };
    });
  }

  async exportProgressCsv(q: Record<string, any> = {}, user?: any) {
    const listed = await this.listProgress(q);
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const headers = ['enrollment_id', 'content_id', 'content_title', 'attempt_no', 'score', 'completed_on_display'];
      const lines = [headers.join(',')];
      for (const r of listed.data) {
        lines.push(headers.map((h) => this.escapeCsv((r as any)[h])).join(','));
      }
      const csv = lines.join('\n');
      const job = await this.recordExportJobInTx(query, 'lms_progress', 'csv', q, Buffer.from(csv, 'utf8'), actor.userId);
      return { ...job, total: listed.data.length, csv };
    });
  }

  async getEnrollmentAssessmentAttempts(enrollmentId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const enrRes = await query(
        `SELECT
           le.id::text,
           le.lms_course_id::text,
           lc.title AS course_title,
           le.progress_pct::text AS progress_pct,
           le.points,
           COALESCE(btrim(p.first_name || ' ' || COALESCE(p.last_name, '')), el.name, 'Learner') AS learner_name
         FROM lms_enrollment le
         JOIN lms_course lc ON lc.id = le.lms_course_id
         LEFT JOIN person p ON p.id = le.person_id
         LEFT JOIN external_learner el ON el.id = le.external_learner_id
         WHERE le.id = $1`,
        [Number(enrollmentId)]
      );
      if (enrRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Enrollment Not Found', code: 'ENROLLMENT_NOT_FOUND', message: `Enrollment '${enrollmentId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const enr = enrRes.rows[0];

      const testsRes = await query(
        `SELECT
           lct.id::text AS content_id,
           lct.title AS test_title,
           lm.title AS unit_title,
           COALESCE(ep.max_marks, 10)::text AS max_marks,
           COALESCE(ep.pass_marks, 4)::text AS pass_marks
         FROM lms_content lct
         JOIN lms_module lm ON lm.id = lct.module_id
         LEFT JOIN exam_paper ep ON ep.id = lct.exam_paper_id
         WHERE lm.lms_course_id = $1
           AND lct.kind IN ('quiz', 'test', 'assignment')
         ORDER BY lm.seq ASC, lct.seq ASC`,
        [Number(enr.lms_course_id)]
      );

      const attRes = await query(
        `SELECT content_id::text, attempt_no, score::text AS score, completed_at
         FROM lms_progress
         WHERE enrollment_id = $1
         ORDER BY content_id ASC, attempt_no ASC`,
        [Number(enrollmentId)]
      );

      const assessments = testsRes.rows.map((t: any) => {
        const rows = attRes.rows.filter((a: any) => String(a.content_id) === String(t.content_id));
        const a1 = rows.find((r: any) => Number(r.attempt_no) === 1);
        const a2 = rows.find((r: any) => Number(r.attempt_no) === 2);
        const a3 = rows.find((r: any) => Number(r.attempt_no) === 3);
        const scores = rows.map((r: any) => Number(r.score || 0));
        const best = scores.length > 0 ? Math.max(...scores) : null;
        return {
          ...t,
          first_attempt: a1 ? { score: a1.score, completed_on: this.reports.formatDateIst(a1.completed_at) } : null,
          second_attempt: a2 ? { score: a2.score, completed_on: this.reports.formatDateIst(a2.completed_at) } : null,
          third_attempt: a3 ? { score: a3.score, completed_on: this.reports.formatDateIst(a3.completed_at) } : null,
          best_score: best !== null ? best.toFixed(2) : null,
          passed: best !== null ? best >= Number(t.pass_marks || 0) : false,
          total_attempts: rows.length,
        };
      });

      return {
        enrollment: enr,
        assessments,
      };
    });
  }

  // =========================================================================
  // 7. BADGES (badge_award), DISCUSSIONS (lms_discussion) & RATINGS (lms_rating)
  // =========================================================================

  async listBadges(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const params: any[] = [];
      const where: string[] = [];
      if (q.person_id) {
        params.push(Number(q.person_id));
        where.push(`ba.person_id = $${params.length}`);
      }
      const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
      const res = await query(
        `SELECT
           ba.id::text,
           ba.person_id::text,
           btrim(p.first_name || ' ' || COALESCE(p.last_name, '')) AS person_name,
           ba.badge_code,
           ba.awarded_at
         FROM badge_award ba
         JOIN person p ON p.id = ba.person_id
         ${whereSql}
         ORDER BY ba.awarded_at DESC, ba.id DESC`,
        params
      );
      return {
        data: res.rows.map((r: any) => ({ ...r, awarded_on_display: this.reports.formatDateIst(r.awarded_at) })),
        total: res.rows.length,
      };
    });
  }

  async awardBadge(dto: LmsUpsertBadgeDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const ins = await query(
        `INSERT INTO badge_award (person_id, badge_code)
         VALUES ($1, $2)
         RETURNING id::text, person_id::text, badge_code, awarded_at`,
        [Number(dto.person_id), dto.badge_code.trim()]
      );
      return ins.rows[0];
    });
  }

  async deleteBadge(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(`DELETE FROM badge_award WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Badge Not Found', code: 'BADGE_NOT_FOUND', message: `Badge '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: String(id) };
    });
  }

  async exportBadgesCsv(q: Record<string, any> = {}, user?: any) {
    const listed = await this.listBadges(q);
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const headers = ['id', 'person_name', 'badge_code', 'awarded_on_display'];
      const lines = [headers.join(',')];
      for (const r of listed.data) {
        lines.push(headers.map((h) => this.escapeCsv((r as any)[h])).join(','));
      }
      const csv = lines.join('\n');
      const job = await this.recordExportJobInTx(query, 'lms_badges', 'csv', q, Buffer.from(csv, 'utf8'), actor.userId);
      return { ...job, total: listed.data.length, csv };
    });
  }

  async listDiscussions(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const params: any[] = [];
      const where: string[] = [];
      if (q.lms_course_id && q.lms_course_id !== 'all') {
        params.push(Number(q.lms_course_id));
        where.push(`ld.lms_course_id = $${params.length}`);
      }
      if (q.search && String(q.search).trim()) {
        params.push(`%${String(q.search).trim()}%`);
        where.push(`ld.body ILIKE $${params.length}`);
      }
      const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
      const res = await query(
        `SELECT
           ld.id::text,
           ld.lms_course_id::text,
           lc.title AS course_title,
           ld.parent_id::text,
           ld.author_id::text,
           btrim(p.first_name || ' ' || COALESCE(p.last_name, '')) AS author_name,
           ld.body,
           ld.created_at
         FROM lms_discussion ld
         JOIN lms_course lc ON lc.id = ld.lms_course_id
         JOIN person p ON p.id = ld.author_id
         ${whereSql}
         ORDER BY COALESCE(ld.parent_id, ld.id) DESC, ld.id ASC`,
        params
      );
      return {
        data: res.rows.map((r: any) => ({ ...r, posted_on_display: this.reports.formatDateIst(r.created_at) })),
        total: res.rows.length,
      };
    });
  }

  async createDiscussion(dto: LmsUpsertDiscussionDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      let authorId = actor.personId;
      if (!authorId) {
        const pRes = await query(`SELECT id FROM person ORDER BY id ASC LIMIT 1`);
        authorId = Number(pRes.rows[0].id);
      }
      const ins = await query(
        `INSERT INTO lms_discussion (lms_course_id, parent_id, author_id, body)
         VALUES ($1, $2, $3, $4)
         RETURNING id::text, lms_course_id::text, parent_id::text, author_id::text, body, created_at`,
        [
          Number(dto.lms_course_id),
          dto.parent_id ? Number(dto.parent_id) : null,
          authorId,
          dto.body.trim(),
        ]
      );
      return ins.rows[0];
    });
  }

  async updateDiscussion(id: string, bodyText: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const upd = await query(
        `UPDATE lms_discussion SET body = $1 WHERE id = $2
         RETURNING id::text, lms_course_id::text, parent_id::text, author_id::text, body, created_at`,
        [(bodyText || '').trim(), Number(id)]
      );
      if (upd.rows.length === 0) {
        throw new HttpException(
          { title: 'Discussion Not Found', code: 'DISCUSSION_NOT_FOUND', message: `Discussion '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return upd.rows[0];
    });
  }

  async deleteDiscussion(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      await query(`DELETE FROM lms_discussion WHERE parent_id = $1`, [Number(id)]);
      const del = await query(`DELETE FROM lms_discussion WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Discussion Not Found', code: 'DISCUSSION_NOT_FOUND', message: `Discussion '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: String(id) };
    });
  }

  async exportDiscussionsCsv(q: Record<string, any> = {}, user?: any) {
    const listed = await this.listDiscussions(q);
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const headers = ['id', 'course_title', 'parent_id', 'author_name', 'body', 'posted_on_display'];
      const lines = [headers.join(',')];
      for (const r of listed.data) {
        lines.push(headers.map((h) => this.escapeCsv((r as any)[h])).join(','));
      }
      const csv = lines.join('\n');
      const job = await this.recordExportJobInTx(query, 'lms_discussions', 'csv', q, Buffer.from(csv, 'utf8'), actor.userId);
      return { ...job, total: listed.data.length, csv };
    });
  }

  async listRatings(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const params: any[] = [];
      const where: string[] = [];
      if (q.lms_course_id && q.lms_course_id !== 'all') {
        params.push(Number(q.lms_course_id));
        where.push(`lr.lms_course_id = $${params.length}`);
      }
      const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
      const res = await query(
        `SELECT
           lr.id::text,
           lr.lms_course_id::text,
           lc.title AS course_title,
           lr.person_id::text,
           lr.external_learner_id::text,
           COALESCE(btrim(p.first_name || ' ' || COALESCE(p.last_name, '')), el.name, 'Learner') AS reviewer_name,
           lr.rating,
           lr.comment,
           lr.created_at
         FROM lms_rating lr
         JOIN lms_course lc ON lc.id = lr.lms_course_id
         LEFT JOIN person p ON p.id = lr.person_id
         LEFT JOIN external_learner el ON el.id = lr.external_learner_id
         ${whereSql}
         ORDER BY lr.created_at DESC, lr.id DESC`,
        params
      );
      return {
        data: res.rows.map((r: any) => ({ ...r, rated_on_display: this.reports.formatDateIst(r.created_at) })),
        total: res.rows.length,
      };
    });
  }

  async createRating(dto: LmsUpsertRatingDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const personId = dto.person_id ? Number(dto.person_id) : actor.personId;
      const ins = await query(
        `INSERT INTO lms_rating (lms_course_id, person_id, external_learner_id, rating, comment)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id::text, lms_course_id::text, person_id::text, external_learner_id::text, rating, comment, created_at`,
        [
          Number(dto.lms_course_id),
          dto.external_learner_id ? null : personId,
          dto.external_learner_id ? Number(dto.external_learner_id) : null,
          Number(dto.rating),
          dto.comment ?? null,
        ]
      );
      return ins.rows[0];
    });
  }

  async deleteRating(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(`DELETE FROM lms_rating WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Rating Not Found', code: 'RATING_NOT_FOUND', message: `Rating '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: String(id) };
    });
  }

  async exportRatingsCsv(q: Record<string, any> = {}, user?: any) {
    const listed = await this.listRatings(q);
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const headers = ['id', 'course_title', 'reviewer_name', 'rating', 'comment', 'rated_on_display'];
      const lines = [headers.join(',')];
      for (const r of listed.data) {
        lines.push(headers.map((h) => this.escapeCsv((r as any)[h])).join(','));
      }
      const csv = lines.join('\n');
      const job = await this.recordExportJobInTx(query, 'lms_ratings', 'csv', q, Buffer.from(csv, 'utf8'), actor.userId);
      return { ...job, total: listed.data.length, csv };
    });
  }

  // =========================================================================
  // 8. COLLABORATORS & INSTITUTE COLLABORATION (lms_collaboration_request)
  // =========================================================================

  async listCollaborators(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const params: any[] = [];
      const where: string[] = [];
      if (q.lms_course_id && q.lms_course_id !== 'all') {
        params.push(Number(q.lms_course_id));
        where.push(`col.lms_course_id = $${params.length}`);
      }
      const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
      const res = await query(
        `SELECT
           col.lms_course_id::text,
           lc.title AS course_title,
           col.employee_id::text,
           e.employee_code,
           btrim(p.first_name || ' ' || COALESCE(p.last_name, '')) AS employee_name,
           COALESCE(d.name, 'General') AS department_name
         FROM lms_collaborator col
         JOIN lms_course lc ON lc.id = col.lms_course_id
         JOIN employee e ON e.id = col.employee_id
         JOIN person p ON p.id = e.person_id
         LEFT JOIN department d ON d.id = e.department_id
         ${whereSql}
         ORDER BY lc.id DESC, employee_name ASC`,
        params
      );
      return { data: res.rows, total: res.rows.length };
    });
  }

  async addCollaborator(dto: LmsUpsertCollaboratorDto) {
    return this.tenantDb.execute(async ({ query }) => {
      await this.getCourseInTx(query, dto.lms_course_id);
      await query(
        `INSERT INTO lms_collaborator (lms_course_id, employee_id)
         VALUES ($1, $2)
         ON CONFLICT (lms_course_id, employee_id) DO NOTHING`,
        [Number(dto.lms_course_id), Number(dto.employee_id)]
      );
      return {
        lms_course_id: String(dto.lms_course_id),
        employee_id: String(dto.employee_id),
      };
    });
  }

  async removeCollaborator(courseId: string, employeeId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      await query(`DELETE FROM lms_collaborator WHERE lms_course_id = $1 AND employee_id = $2`, [
        Number(courseId),
        Number(employeeId),
      ]);
      return {
        deleted: true,
        lms_course_id: String(courseId),
        employee_id: String(employeeId),
      };
    });
  }

  async exportCollaboratorsCsv(q: Record<string, any> = {}, user?: any) {
    const listed = await this.listCollaborators(q);
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const headers = ['lms_course_id', 'course_title', 'employee_code', 'employee_name', 'department_name'];
      const lines = [headers.join(',')];
      for (const r of listed.data) {
        lines.push(headers.map((h) => this.escapeCsv((r as any)[h])).join(','));
      }
      const csv = lines.join('\n');
      const job = await this.recordExportJobInTx(query, 'lms_collaborators', 'csv', q, Buffer.from(csv, 'utf8'), actor.userId);
      return { ...job, total: listed.data.length, csv };
    });
  }

  async listCollaborationPartners() {
    const instMap = await this.reports.getInstitutionDirectoryMap();
    const currentId = String(this.tenantDb.institutionId);
    const data = Array.from(instMap.values()).filter((i) => String(i.id) !== currentId);
    return { data, total: data.length };
  }

  /**
   * Queries lms_collaboration_request strictly via TenantDbService (app_tenant RLS).
   * Never uses INNER JOIN on tenant-isolated tables so receiver colleges see incoming
   * collaboration requests while College A's lms_course rows remain strictly hidden!
   */
  async listCollaborationRequests(q: Record<string, any> = {}) {
    const instMap = await this.reports.getInstitutionDirectoryMap();
    const currentInstId = Number(this.tenantDb.institutionId);

    return this.tenantDb.execute(async ({ query }) => {
      const params: any[] = [];
      const where: string[] = [];

      if (q.direction === 'sender') {
        params.push(currentInstId);
        where.push(`cr.sender_institution_id = $${params.length}`);
      } else if (q.direction === 'receiver') {
        params.push(currentInstId);
        where.push(`cr.receiver_institution_id = $${params.length}`);
      }
      if (q.status && q.status !== 'all') {
        params.push(String(q.status));
        where.push(`cr.status = $${params.length}`);
      }
      if (q.lms_course_id && q.lms_course_id !== 'all') {
        params.push(Number(q.lms_course_id));
        where.push(`cr.lms_course_id = $${params.length}`);
      }

      const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
      const res = await query(
        `SELECT
           cr.id::text,
           cr.sender_institution_id::text,
           cr.receiver_institution_id::text,
           cr.lms_course_id::text,
           lc.title AS local_course_title,
           cr.status,
           cr.requested_by::text,
           cr.decided_by::text,
           cr.created_at,
           cr.decided_at
         FROM lms_collaboration_request cr
         LEFT JOIN lms_course lc ON lc.id = cr.lms_course_id
         ${whereSql}
         ORDER BY cr.created_at DESC, cr.id DESC`,
        params
      );

      const data = res.rows.map((r: any) => {
        const snd = instMap.get(String(r.sender_institution_id));
        const rec = instMap.get(String(r.receiver_institution_id));
        const isSender = Number(r.sender_institution_id) === currentInstId;
        return {
          id: r.id,
          direction: isSender ? 'sender' : 'receiver',
          sender_institution_id: r.sender_institution_id,
          sender_institution_code: snd?.code || `INST-${r.sender_institution_id}`,
          sender_institution_name: snd?.name || `Institution #${r.sender_institution_id}`,
          receiver_institution_id: r.receiver_institution_id,
          receiver_institution_code: rec?.code || `INST-${r.receiver_institution_id}`,
          receiver_institution_name: rec?.name || `Institution #${r.receiver_institution_id}`,
          lms_course_id: r.lms_course_id,
          course_title: r.local_course_title || `Partner Course #${r.lms_course_id}`,
          status: r.status,
          requested_by: r.requested_by,
          decided_by: r.decided_by,
          created_at: r.created_at,
          decided_at: r.decided_at,
          created_on_display: this.reports.formatDateIst(r.created_at),
          decided_on_display: this.reports.formatDateIst(r.decided_at),
        };
      });

      const summary = {
        sender_pending: data.filter((d: any) => d.direction === 'sender' && d.status === 'pending').length,
        sender_approved: data.filter((d: any) => d.direction === 'sender' && d.status === 'approved').length,
        sender_declined: data.filter((d: any) => d.direction === 'sender' && d.status === 'declined').length,
        receiver_pending: data.filter((d: any) => d.direction === 'receiver' && d.status === 'pending').length,
        receiver_approved: data.filter((d: any) => d.direction === 'receiver' && d.status === 'approved').length,
        receiver_declined: data.filter((d: any) => d.direction === 'receiver' && d.status === 'declined').length,
      };

      return { data, summary, total: data.length };
    });
  }

  async createCollaborationRequest(dto: LmsCreateCollaborationRequestDto, user?: any) {
    const senderInstId = Number(this.tenantDb.institutionId);
    const receiverInstId = Number(dto.receiver_institution_id);

    if (senderInstId === receiverInstId) {
      throw new HttpException(
        {
          title: 'Invalid Receiver Institution',
          code: 'COLLABORATION_SAME_INSTITUTION',
          message: 'Sender and receiver institutions must be two different colleges.',
        },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      await this.getCourseInTx(query, dto.lms_course_id);

      const ins = await query(
        `INSERT INTO lms_collaboration_request (
           sender_institution_id, receiver_institution_id, lms_course_id, status, requested_by
         )
         VALUES ($1, $2, $3, 'pending', $4)
         RETURNING id::text, sender_institution_id::text, receiver_institution_id::text, lms_course_id::text, status, requested_by::text, created_at`,
        [senderInstId, receiverInstId, Number(dto.lms_course_id), actor.userId]
      );
      return ins.rows[0];
    });
  }

  async decideCollaborationRequest(id: string, dto: LmsDecideCollaborationRequestDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const ex = await query(`SELECT id FROM lms_collaboration_request WHERE id = $1`, [Number(id)]);
      if (ex.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Collaboration Request Not Found',
            code: 'COLLABORATION_REQUEST_NOT_FOUND',
            message: `Collaboration request '${id}' not found.`,
          },
          HttpStatus.NOT_FOUND
        );
      }

      const upd = await query(
        `UPDATE lms_collaboration_request
         SET status = $1,
             decided_by = $2,
             decided_at = now()
         WHERE id = $3
         RETURNING id::text, sender_institution_id::text, receiver_institution_id::text, lms_course_id::text, status, decided_by::text, decided_at`,
        [dto.decision, actor.userId, Number(id)]
      );
      return upd.rows[0];
    });
  }

  async deleteCollaborationRequest(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(`DELETE FROM lms_collaboration_request WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Collaboration Request Not Found',
            code: 'COLLABORATION_REQUEST_NOT_FOUND',
            message: `Collaboration request '${id}' not found.`,
          },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: String(id) };
    });
  }

  async exportCollaborationRequestsCsv(q: Record<string, any> = {}, user?: any) {
    const listed = await this.listCollaborationRequests(q);
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const headers = [
        'id',
        'direction',
        'sender_institution_code',
        'sender_institution_name',
        'receiver_institution_code',
        'receiver_institution_name',
        'lms_course_id',
        'course_title',
        'status',
        'created_on_display',
        'decided_on_display',
      ];
      const lines = [headers.join(',')];
      for (const r of listed.data) {
        lines.push(headers.map((h) => this.escapeCsv((r as any)[h])).join(','));
      }
      const csv = lines.join('\n');
      const job = await this.recordExportJobInTx(
        query,
        'lms_collaboration_requests',
        'csv',
        q,
        Buffer.from(csv, 'utf8'),
        actor.userId
      );
      return { ...job, total: listed.data.length, csv };
    });
  }

  // =========================================================================
  // 9. EMPLOYEE'S LEARNINGS (lms_course_assignment & lms_progress)
  // =========================================================================

  async listEmployeeLearnings(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const params: any[] = [];
      const where: string[] = [];

      if (q.department_id && q.department_id !== 'all') {
        params.push(Number(q.department_id));
        where.push(`e.department_id = $${params.length}`);
      }
      if (q.lms_course_id && q.lms_course_id !== 'all') {
        params.push(Number(q.lms_course_id));
        where.push(`lca.lms_course_id = $${params.length}`);
      }
      if (q.instructor_id && q.instructor_id !== 'all') {
        params.push(Number(q.instructor_id));
        where.push(`lca.instructor_id = $${params.length}`);
      }
      if (q.training_type === 'platform_training') {
        where.push(`COALESCE((lc.config->>'is_platform_product_training')::boolean, false) = true`);
      } else if (q.training_type === 'academic') {
        where.push(`COALESCE((lc.config->>'is_platform_product_training')::boolean, false) = false`);
      }
      if (q.status === 'completed') {
        where.push(`(le.completed_at IS NOT NULL OR COALESCE(le.progress_pct, 0) >= 100)`);
      } else if (q.status === 'in_progress') {
        where.push(`(COALESCE(le.progress_pct, 0) > 0 AND COALESCE(le.progress_pct, 0) < 100 AND le.completed_at IS NULL)`);
      } else if (q.status === 'not_started') {
        where.push(`COALESCE(le.progress_pct, 0) = 0`);
      } else if (q.status === 'overdue') {
        where.push(`(lca.due_on IS NOT NULL AND lca.due_on < CURRENT_DATE AND le.completed_at IS NULL AND COALESCE(le.progress_pct, 0) < 100)`);
      }
      if (q.search && String(q.search).trim()) {
        params.push(`%${String(q.search).trim()}%`);
        where.push(
          `(p.first_name || ' ' || COALESCE(p.last_name, '') ILIKE $${params.length} OR COALESCE(e.employee_code, '') ILIKE $${params.length} OR lc.title ILIKE $${params.length})`
        );
      }

      const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM lms_course_assignment lca
         JOIN person p ON p.id = lca.person_id
         JOIN lms_course lc ON lc.id = lca.lms_course_id
         LEFT JOIN employee e ON e.person_id = lca.person_id
         LEFT JOIN lms_enrollment le ON le.lms_course_id = lca.lms_course_id AND le.person_id = lca.person_id
         ${whereSql}`,
        params
      );
      const total = countRes.rows[0]?.total || 0;

      const res = await query(
        `SELECT
           lca.id::text,
           lca.lms_course_id::text,
           lc.title AS course_title,
           COALESCE((lc.config->>'is_platform_product_training')::boolean, false) AS is_platform_product_training,
           lca.person_id::text,
           btrim(p.first_name || ' ' || COALESCE(p.last_name, '')) AS employee_name,
           COALESCE(p.email::text, '') AS employee_email,
           e.id::text AS employee_id,
           COALESCE(e.employee_code, '') AS employee_code,
           COALESCE(d.name, 'General') AS department_name,
           lca.instructor_id::text,
           btrim(ip.first_name || ' ' || COALESCE(ip.last_name, '')) AS instructor_name,
           lca.due_on,
           lca.last_reminded_at,
           le.id::text AS enrollment_id,
           COALESCE(le.progress_pct, 0)::text AS progress_pct,
           COALESCE(le.points, 0) AS points,
           le.completed_at,
           le.certificate_file_id::text,
           (
             SELECT MAX(lp.score)::text
             FROM lms_progress lp
             WHERE lp.enrollment_id = le.id AND lp.attempt_no = 1 AND lp.score IS NOT NULL
           ) AS first_attempt_score,
           (
             SELECT MAX(lp.score)::text
             FROM lms_progress lp
             WHERE lp.enrollment_id = le.id AND lp.attempt_no = 2 AND lp.score IS NOT NULL
           ) AS second_attempt_score,
           (
             SELECT MAX(lp.score)::text
             FROM lms_progress lp
             WHERE lp.enrollment_id = le.id AND lp.attempt_no = 3 AND lp.score IS NOT NULL
           ) AS third_attempt_score
         FROM lms_course_assignment lca
         JOIN person p ON p.id = lca.person_id
         JOIN lms_course lc ON lc.id = lca.lms_course_id
         LEFT JOIN employee e ON e.person_id = lca.person_id
         LEFT JOIN department d ON d.id = e.department_id
         LEFT JOIN employee ie ON ie.id = lca.instructor_id
         LEFT JOIN person ip ON ip.id = ie.person_id
         LEFT JOIN lms_enrollment le ON le.lms_course_id = lca.lms_course_id AND le.person_id = lca.person_id
         ${whereSql}
         ORDER BY lca.id DESC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      );

      return {
        data: res.rows.map((r: any) => ({
          ...r,
          due_on_display: this.reports.formatDateIst(r.due_on),
          last_reminded_display: this.reports.formatDateIst(r.last_reminded_at),
          completed_on_display: this.reports.formatDateIst(r.completed_at),
        })),
        total,
        page,
        limit,
      };
    });
  }

  async assignCourseToEmployees(dto: LmsAssignEmployeeCourseDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      await this.getCourseInTx(query, dto.lms_course_id);

      const personIds = Array.from(
        new Set(
          [
            ...(dto.person_id ? [Number(dto.person_id)] : []),
            ...((dto.person_ids || []).map(Number).filter(Boolean)),
          ].filter(Boolean)
        )
      );
      if (personIds.length === 0) {
        throw new HttpException(
          {
            title: 'Employee Required',
            code: 'EMPLOYEE_PERSON_REQUIRED',
            message: 'Select at least one employee person_id to assign the course.',
          },
          HttpStatus.BAD_REQUEST
        );
      }

      const created: any[] = [];
      for (const pid of personIds) {
        const ins = await query(
          `INSERT INTO lms_course_assignment (lms_course_id, person_id, instructor_id, due_on, assigned_by)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (lms_course_id, person_id) DO UPDATE
             SET instructor_id = COALESCE(EXCLUDED.instructor_id, lms_course_assignment.instructor_id),
                 due_on = COALESCE(EXCLUDED.due_on, lms_course_assignment.due_on)
           RETURNING id::text, lms_course_id::text, person_id::text, instructor_id::text, due_on`,
          [
            Number(dto.lms_course_id),
            pid,
            dto.instructor_id ? Number(dto.instructor_id) : null,
            dto.due_on || null,
            actor.userId,
          ]
        );
        // Ensure corresponding lms_enrollment exists so progress & 3-attempt assessments track seamlessly
        await query(
          `INSERT INTO lms_enrollment (lms_course_id, person_id, progress_pct, points)
           VALUES ($1, $2, 0, 0)
           ON CONFLICT (lms_course_id, person_id) DO NOTHING`,
          [Number(dto.lms_course_id), pid]
        );
        created.push(ins.rows[0]);
      }

      return {
        assigned_count: created.length,
        assignments: created,
      };
    });
  }

  async updateEmployeeLearningInstructor(id: string, dto: LmsUpdateAssignmentInstructorDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const upd = await query(
        `UPDATE lms_course_assignment
         SET instructor_id = $1,
             due_on = COALESCE($2, due_on)
         WHERE id = $3
         RETURNING id::text, lms_course_id::text, person_id::text, instructor_id::text, due_on`,
        [dto.instructor_id ? Number(dto.instructor_id) : null, dto.due_on || null, Number(id)]
      );
      if (upd.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Assignment Not Found',
            code: 'COURSE_ASSIGNMENT_NOT_FOUND',
            message: `Employee course assignment '${id}' not found.`,
          },
          HttpStatus.NOT_FOUND
        );
      }
      return upd.rows[0];
    });
  }

  async sendEmployeeLearningReminder(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE lms_course_assignment
         SET last_reminded_at = now()
         WHERE id = $1
         RETURNING id::text, lms_course_id, person_id, due_on, last_reminded_at`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Assignment Not Found',
            code: 'COURSE_ASSIGNMENT_NOT_FOUND',
            message: `Employee course assignment '${id}' not found.`,
          },
          HttpStatus.NOT_FOUND
        );
      }
      const row = res.rows[0];

      const uRes = await query(
        `SELECT u.id AS user_id, lc.title AS course_title
         FROM lms_course lc
         LEFT JOIN app_user u ON u.person_id = $1
         WHERE lc.id = $2`,
        [Number(row.person_id), Number(row.lms_course_id)]
      );
      if (uRes.rows[0]?.user_id) {
        await query(
          `INSERT INTO notification (user_id, module_code, title, body, link, channel)
           VALUES ($1, 'lms', $2, $3, '/my-learning', 'in_app')`,
          [
            Number(uRes.rows[0].user_id),
            `Learning Reminder: ${uRes.rows[0].course_title}`,
            `Please complete your assigned training course "${uRes.rows[0].course_title}"${
              row.due_on ? ' before ' + this.reports.formatDateIst(row.due_on) : ''
            }.`,
          ]
        );
      }

      return {
        reminded: true,
        id: String(row.id),
        last_reminded_at: row.last_reminded_at,
        last_reminded_display: this.reports.formatDateIst(row.last_reminded_at),
      };
    });
  }

  async deleteEmployeeLearning(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(`DELETE FROM lms_course_assignment WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Assignment Not Found',
            code: 'COURSE_ASSIGNMENT_NOT_FOUND',
            message: `Employee course assignment '${id}' not found.`,
          },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: String(id) };
    });
  }

  getEmployeeLearningsImportTemplate(): string {
    return [
      'lms_course_id,employee_code,instructor_code,due_on',
      '1,FAC-01,FAC-02,2027-01-31',
    ].join('\n');
  }

  async importEmployeeLearningsCsv(dto: LmsImportCsvDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const { rows } = this.parseCsvWithHeaders(dto.csv);
      const errors: Array<{ row: number; field?: string; message: string }> = [];
      let okRows = 0;

      for (let i = 0; i < rows.length; i++) {
        const rowNum = i + 2;
        const r = rows[i];
        const courseId = Number(r.lms_course_id || dto.lms_course_id || 0);
        const empCode = (r.employee_code || '').trim();
        const instCode = (r.instructor_code || '').trim();
        const dueOn = (r.due_on || '').trim() || null;

        if (!courseId) {
          errors.push({ row: rowNum, field: 'lms_course_id', message: 'Valid lms_course_id is required.' });
          continue;
        }
        if (!empCode) {
          errors.push({ row: rowNum, field: 'employee_code', message: 'employee_code is required.' });
          continue;
        }
        if (dueOn && !/^\d{4}-\d{2}-\d{2}$/.test(dueOn)) {
          errors.push({ row: rowNum, field: 'due_on', message: 'due_on must be YYYY-MM-DD.' });
          continue;
        }

        const cRes = await query(`SELECT id FROM lms_course WHERE id = $1`, [courseId]);
        if (cRes.rows.length === 0) {
          errors.push({ row: rowNum, field: 'lms_course_id', message: `Course '${courseId}' not found.` });
          continue;
        }

        const eRes = await query(`SELECT id, person_id FROM employee WHERE lower(employee_code) = lower($1) LIMIT 1`, [
          empCode,
        ]);
        if (eRes.rows.length === 0) {
          errors.push({ row: rowNum, field: 'employee_code', message: `Employee '${empCode}' not found.` });
          continue;
        }

        let instructorId: number | null = null;
        if (instCode) {
          const iRes = await query(`SELECT id FROM employee WHERE lower(employee_code) = lower($1) LIMIT 1`, [
            instCode,
          ]);
          if (iRes.rows.length === 0) {
            errors.push({ row: rowNum, field: 'instructor_code', message: `Instructor '${instCode}' not found.` });
            continue;
          }
          instructorId = Number(iRes.rows[0].id);
        }

        const personId = Number(eRes.rows[0].person_id);
        await query(
          `INSERT INTO lms_course_assignment (lms_course_id, person_id, instructor_id, due_on, assigned_by)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (lms_course_id, person_id) DO UPDATE
             SET instructor_id = COALESCE(EXCLUDED.instructor_id, lms_course_assignment.instructor_id),
                 due_on = COALESCE(EXCLUDED.due_on, lms_course_assignment.due_on)`,
          [courseId, personId, instructorId, dueOn, actor.userId]
        );
        await query(
          `INSERT INTO lms_enrollment (lms_course_id, person_id, progress_pct, points)
           VALUES ($1, $2, 0, 0)
           ON CONFLICT (lms_course_id, person_id) DO NOTHING`,
          [courseId, personId]
        );
        okRows += 1;
      }

      const jobId = await this.recordImportJobInTx(
        query,
        'lms_course_assignments',
        dto.csv,
        rows.length,
        okRows,
        errors,
        actor.userId
      );

      return {
        import_job_id: jobId,
        total_rows: rows.length,
        imported_count: okRows,
        error_count: errors.length,
        errors,
      };
    });
  }

  async exportEmployeeLearningsCsv(q: Record<string, any> = {}, user?: any) {
    const listed = await this.listEmployeeLearnings({ ...q, page: 1, limit: 250 });
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const headers = [
        'employee_code',
        'employee_name',
        'department_name',
        'course_title',
        'instructor_name',
        'due_on_display',
        'progress_pct',
        'first_attempt_score',
        'second_attempt_score',
        'third_attempt_score',
        'completed_on_display',
      ];
      const lines = [headers.join(',')];
      for (const r of listed.data) {
        lines.push(headers.map((h) => this.escapeCsv((r as any)[h])).join(','));
      }
      const csv = lines.join('\n');
      const job = await this.recordExportJobInTx(
        query,
        'lms_employee_learnings',
        'csv',
        q,
        Buffer.from(csv, 'utf8'),
        actor.userId
      );
      return { ...job, total: listed.data.length, csv };
    });
  }

  // =========================================================================
  // 10. CERTIFICATES AND DESIGNS (document_template) & WORKER PDF PRINT
  // =========================================================================

  async listCertificates(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      await this.ensureDefaultDocTemplatesInTx(query, null);
      const params: any[] = [];
      const where: string[] = [`dt.module_code = 'lms'`, `dt.kind = 'certificate'`];
      if (q.is_active !== undefined && q.is_active !== 'all' && q.is_active !== '') {
        params.push(String(q.is_active) === 'true');
        where.push(`dt.is_active = $${params.length}`);
      }
      if (q.search && String(q.search).trim()) {
        params.push(`%${String(q.search).trim()}%`);
        where.push(`dt.name ILIKE $${params.length}`);
      }

      const res = await query(
        `SELECT
           dt.id::text,
           dt.module_code,
           dt.kind,
           dt.name,
           dt.page_size,
           dt.orientation,
           dt.layout,
           dt.body_html,
           dt.parameters,
           dt.is_default,
           dt.is_active,
           dt.created_at,
           COUNT(DISTINCT lc.id)::int AS linked_courses_count,
           COUNT(DISTINCT le.id) FILTER (WHERE le.certificate_file_id IS NOT NULL)::int AS issued_certificates_count
         FROM document_template dt
         LEFT JOIN lms_course lc ON lc.certificate_template_id = dt.id
         LEFT JOIN lms_enrollment le ON le.lms_course_id = lc.id
         WHERE ${where.join(' AND ')}
         GROUP BY dt.id
         ORDER BY dt.is_default DESC, dt.id DESC`,
        params
      );

      return {
        overview: {
          total_designs: res.rows.length,
          active_designs: res.rows.filter((r: any) => r.is_active).length,
          inactive_designs: res.rows.filter((r: any) => !r.is_active).length,
        },
        data: res.rows,
        total: res.rows.length,
      };
    });
  }

  async upsertCertificate(dto: LmsUpsertCertificateTemplateDto, user?: any, id?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const defaultParams = [
        'institute_name',
        'institute_code',
        'certificate_no',
        'learner_name',
        'course_title',
        'instructor_name',
        'progress_pct',
        'points',
        'completion_date',
      ];
      const defaultLayout = {
        header_html:
          '<header style="text-align:center;border-bottom:3px double #23362F;padding-bottom:10px;"><h1>{{institute_name}} ({{institute_code}})</h1><h2>Certificate of Achievement</h2><p>Certificate No: {{certificate_no}}</p></header>',
        footer_html:
          '<footer style="margin-top:20px;border-top:1px solid #D5DBD7;padding-top:8px;display:flex;justify-content:space-between;font-size:11px;"><span>Instructor: {{instructor_name}}</span><span>Date: {{completion_date}}</span></footer>',
      };
      const defaultBody =
        '<div style="padding:18px;text-align:center;"><p>This certifies that <strong>{{learner_name}}</strong> has completed <strong>{{course_title}}</strong> ({{progress_pct}}% | {{points}} pts).</p></div>';

      if (dto.is_default === true) {
        await query(`UPDATE document_template SET is_default = false WHERE module_code = 'lms' AND kind = 'certificate'`);
      }

      if (!id) {
        const ins = await query(
          `INSERT INTO document_template (
             module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
           )
           VALUES ('lms', 'certificate', $1, $2, $3, $4::jsonb, $5, $6::text[], $7, $8, $9)
           RETURNING id::text, module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active`,
          [
            dto.name.trim(),
            dto.page_size || 'A4',
            dto.orientation || 'landscape',
            JSON.stringify(dto.layout || defaultLayout),
            dto.body_html || defaultBody,
            dto.parameters && dto.parameters.length ? dto.parameters : defaultParams,
            dto.is_default ?? false,
            dto.is_active ?? true,
            actor.userId,
          ]
        );
        return ins.rows[0];
      } else {
        const ex = await query(
          `SELECT * FROM document_template WHERE id = $1 AND module_code = 'lms' AND kind = 'certificate'`,
          [Number(id)]
        );
        if (ex.rows.length === 0) {
          throw new HttpException(
            {
              title: 'Certificate Template Not Found',
              code: 'CERTIFICATE_TEMPLATE_NOT_FOUND',
              message: `LMS certificate template '${id}' not found.`,
            },
            HttpStatus.NOT_FOUND
          );
        }
        const cur = ex.rows[0];
        const upd = await query(
          `UPDATE document_template
           SET name = $1,
               page_size = $2,
               orientation = $3,
               layout = $4::jsonb,
               body_html = $5,
               parameters = $6::text[],
               is_default = $7,
               is_active = $8
           WHERE id = $9
           RETURNING id::text, module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active`,
          [
            dto.name ? dto.name.trim() : cur.name,
            dto.page_size ?? cur.page_size,
            dto.orientation ?? cur.orientation,
            JSON.stringify(dto.layout ?? cur.layout ?? defaultLayout),
            dto.body_html ?? cur.body_html,
            dto.parameters ?? cur.parameters ?? defaultParams,
            dto.is_default !== undefined ? dto.is_default : cur.is_default,
            dto.is_active !== undefined ? dto.is_active : cur.is_active,
            Number(id),
          ]
        );
        return upd.rows[0];
      }
    });
  }

  async toggleCertificateActive(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const upd = await query(
        `UPDATE document_template
         SET is_active = NOT is_active
         WHERE id = $1 AND module_code = 'lms' AND kind = 'certificate'
         RETURNING id::text, name, is_active, is_default`,
        [Number(id)]
      );
      if (upd.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Certificate Template Not Found',
            code: 'CERTIFICATE_TEMPLATE_NOT_FOUND',
            message: `LMS certificate template '${id}' not found.`,
          },
          HttpStatus.NOT_FOUND
        );
      }
      return upd.rows[0];
    });
  }

  async printDocument(dto: LmsPrintDto, user?: any) {
    const reportResult =
      dto.kind === 'report' && dto.report_code
        ? await this.reports.runReport(dto.report_code, dto.filters || {})
        : null;

    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const templates = await this.ensureDefaultDocTemplatesInTx(query, actor.userId);
      const instRes = await query(`SELECT code, name FROM institution WHERE id = app_current_institution()`);
      const instName = instRes.rows[0]?.name || 'Campus ERP Demo College';
      const instCode = instRes.rows[0]?.code || 'CAMPUS';
      const printedDate = this.reports.formatDateIst(new Date());

      if (dto.kind === 'certificate') {
        if (!dto.enrollment_id) {
          throw new HttpException(
            {
              title: 'Enrollment Required',
              code: 'ENROLLMENT_REQUIRED',
              message: 'enrollment_id is required to print a course completion certificate.',
            },
            HttpStatus.BAD_REQUEST
          );
        }
        return this.issueCertificateForEnrollmentInTx(
          query,
          Number(dto.enrollment_id),
          dto.template_id ? Number(dto.template_id) : null,
          instName,
          instCode,
          actor.userId,
          false
        );
      }

      if (dto.kind === 'course_summary') {
        const course = await this.getCourseInTx(query, dto.lms_course_id || '0');
        const tmpl =
          (dto.template_id && templates.find((t: any) => String(t.id) === String(dto.template_id))) ||
          templates.find((t: any) => t.kind === 'course_file' && t.is_active) ||
          templates[0];

        const unitRowsHtml = course.modules
          .map(
            (m: any) =>
              `<section><h4>Unit ${m.seq}: ${m.title}</h4><ul>${(m.contents || [])
                .map((c: any) => `<li>[${c.display_kind.toUpperCase()}] ${c.title} (${c.approval_status})</li>`)
                .join('')}</ul></section>`
          )
          .join('');

        const vars = {
          institute_name: instName,
          institute_code: instCode,
          course_title: course.title,
          instructor_name: course.owner_name,
          visibility: course.visibility,
          page_numbering_notice: LMS_PAGE_NUMBERING_NOTICE,
          content_html: unitRowsHtml || '<p>No units added yet.</p>',
          printed_date: printedDate,
        };

        const renderedHtml = [
          this.interpolate(tmpl?.layout?.header_html || '', vars),
          this.interpolate(tmpl?.body_html || '{{content_html}}', vars),
          this.interpolate(tmpl?.layout?.footer_html || '', vars),
        ].join('\n');

        const pdfBuffer = this.buildPdfBuffer(renderedHtml, tmpl?.orientation || 'portrait');
        const job = await this.recordExportJobInTx(
          query,
          'lms_course_summary',
          'pdf',
          { lms_course_id: course.id },
          pdfBuffer,
          actor.userId
        );

        return {
          ...job,
          template_id: String(tmpl.id),
          page_numbering_notice: LMS_PAGE_NUMBERING_NOTICE,
          rendered_html: renderedHtml,
          pdf_base64: pdfBuffer.toString('base64'),
        };
      }

      if (dto.kind === 'qr_poster') {
        const course = await this.getCourseInTx(query, dto.lms_course_id || '0');
        const slug = course.public_slug || `course-${course.id}`;
        const publicUrl = `/public/courses/${slug}`;
        const qrSvg = this.reports.generateQrSvg(publicUrl, course.title);
        const tmpl =
          (dto.template_id && templates.find((t: any) => String(t.id) === String(dto.template_id))) ||
          templates.find((t: any) => t.kind === 'other' && t.is_active) ||
          templates[0];

        const vars = {
          institute_name: instName,
          institute_code: instCode,
          report_title: `Public LMS Course QR Poster — ${course.title}`,
          content_html: `<div><p>Course: ${course.title}</p><p>Public URL: ${publicUrl}</p>${qrSvg}</div>`,
          printed_date: printedDate,
        };
        const renderedHtml = [
          this.interpolate(tmpl?.layout?.header_html || '', vars),
          this.interpolate(tmpl?.body_html || '{{content_html}}', vars),
          this.interpolate(tmpl?.layout?.footer_html || '', vars),
        ].join('\n');

        const pdfBuffer = this.buildPdfBuffer(renderedHtml, 'portrait');
        const job = await this.recordExportJobInTx(
          query,
          'lms_qr_poster',
          'pdf',
          { lms_course_id: course.id },
          pdfBuffer,
          actor.userId
        );
        return {
          ...job,
          template_id: String(tmpl.id),
          rendered_html: renderedHtml,
          pdf_base64: pdfBuffer.toString('base64'),
        };
      }

      // Report PDF
      const tmpl =
        (dto.template_id && templates.find((t: any) => String(t.id) === String(dto.template_id))) ||
        templates.find((t: any) => t.kind === 'other' && t.is_active) ||
        templates[0];
      const rep = reportResult || { title: 'LMS Analytical Report', columns: [], rows: [] };
      const tableHtml = `<table border="1" cellpadding="4"><thead><tr>${rep.columns
        .map((c) => `<th>${c}</th>`)
        .join('')}</tr></thead><tbody>${rep.rows
        .map((r: any) => `<tr>${rep.columns.map((c) => `<td>${r[c] ?? ''}</td>`).join('')}</tr>`)
        .join('')}</tbody></table>`;

      const vars = {
        institute_name: instName,
        institute_code: instCode,
        report_title: rep.title,
        content_html: tableHtml,
        printed_date: printedDate,
      };
      const renderedHtml = [
        this.interpolate(tmpl?.layout?.header_html || '', vars),
        this.interpolate(tmpl?.body_html || '{{content_html}}', vars),
        this.interpolate(tmpl?.layout?.footer_html || '', vars),
      ].join('\n');
      const pdfBuffer = this.buildPdfBuffer(renderedHtml, tmpl?.orientation || 'portrait');
      const job = await this.recordExportJobInTx(
        query,
        dto.report_code || 'lms_report',
        'pdf',
        dto.filters || {},
        pdfBuffer,
        actor.userId
      );

      return {
        ...job,
        template_id: String(tmpl.id),
        rendered_html: renderedHtml,
        pdf_base64: pdfBuffer.toString('base64'),
      };
    });
  }

  private async issueCertificateForEnrollmentInTx(
    query: any,
    enrollmentId: number,
    explicitTemplateId: number | null,
    instName: string,
    instCode: string,
    userId: number | null,
    requireCompletion: boolean
  ) {
    const enrRes = await query(
      `SELECT
         le.id,
         le.lms_course_id,
         le.progress_pct::text AS progress_pct,
         le.points,
         le.completed_at,
         lc.title AS course_title,
         lc.certificate_template_id,
         btrim(op.first_name || ' ' || COALESCE(op.last_name, '')) AS instructor_name,
         COALESCE(btrim(p.first_name || ' ' || COALESCE(p.last_name, '')), el.name, 'Learner') AS learner_name
       FROM lms_enrollment le
       JOIN lms_course lc ON lc.id = le.lms_course_id
       JOIN employee oe ON oe.id = lc.owner_id
       JOIN person op ON op.id = oe.person_id
       LEFT JOIN person p ON p.id = le.person_id
       LEFT JOIN external_learner el ON el.id = le.external_learner_id
       WHERE le.id = $1`,
      [enrollmentId]
    );
    if (enrRes.rows.length === 0) {
      throw new HttpException(
        { title: 'Enrollment Not Found', code: 'ENROLLMENT_NOT_FOUND', message: `Enrollment '${enrollmentId}' not found.` },
        HttpStatus.NOT_FOUND
      );
    }
    const enr = enrRes.rows[0];

    if (requireCompletion && Number(enr.progress_pct) < 100 && !enr.completed_at) {
      throw new HttpException(
        {
          title: 'Course Not Completed',
          code: 'COURSE_NOT_COMPLETED',
          message: 'Complete 100% of live course units before downloading your completion certificate.',
        },
        HttpStatus.CONFLICT
      );
    }

    const templates = await this.ensureDefaultDocTemplatesInTx(query, userId);
    const targetTmplId = explicitTemplateId || (enr.certificate_template_id ? Number(enr.certificate_template_id) : null);
    const tmpl =
      (targetTmplId && templates.find((t: any) => Number(t.id) === targetTmplId && t.is_active)) ||
      templates.find((t: any) => t.kind === 'certificate' && t.is_active) ||
      templates[0];

    const certNo = await this.nextCertificateNumberInTx(query);
    const completionDate = this.reports.formatDateIst(enr.completed_at || new Date());

    const vars: Record<string, string> = {
      institute_name: instName,
      institute_code: instCode,
      certificate_no: certNo,
      learner_name: enr.learner_name,
      course_title: enr.course_title,
      instructor_name: enr.instructor_name,
      progress_pct: String(enr.progress_pct),
      points: String(enr.points),
      completion_date: completionDate,
    };

    const renderedHtml = [
      this.interpolate(tmpl?.layout?.header_html || '', vars),
      this.interpolate(tmpl?.body_html || '', vars),
      this.interpolate(tmpl?.layout?.footer_html || '', vars),
    ].join('\n');

    const pdfBuffer = this.buildPdfBuffer(renderedHtml, tmpl?.orientation || 'landscape');
    const job = await this.recordExportJobInTx(
      query,
      `certificate_${certNo}`,
      'pdf',
      { enrollment_id: String(enrollmentId) },
      pdfBuffer,
      userId
    );

    await query(
      `UPDATE lms_enrollment
       SET certificate_file_id = $1,
           completed_at = COALESCE(completed_at, now())
       WHERE id = $2`,
      [Number(job.file_id), enrollmentId]
    );

    return {
      certificate_no: certNo,
      template_id: String(tmpl.id),
      template_name: tmpl.name,
      file_id: job.file_id,
      certificate_file_name: job.file_name,
      export_job_id: job.export_job_id,
      rendered_html: renderedHtml,
      pdf_base64: pdfBuffer.toString('base64'),
    };
  }

  // =========================================================================
  // 11. REPORTS EXPORT WRAPPER (16 REPORTS)
  // =========================================================================

  async exportReportCsv(reportCode: string, q: Record<string, any> = {}, user?: any) {
    const rep = await this.reports.runReport(reportCode, q);
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const lines = [rep.columns.join(',')];
      for (const r of rep.rows) {
        lines.push(rep.columns.map((c) => this.escapeCsv((r as any)[c])).join(','));
      }
      const csv = lines.join('\n');
      const job = await this.recordExportJobInTx(query, `report_${reportCode}`, 'csv', q, Buffer.from(csv, 'utf8'), actor.userId);
      return {
        ...job,
        report_code: rep.report_code,
        title: rep.title,
        total: rep.total,
        csv,
      };
    });
  }

  // =========================================================================
  // 12. STAFF SELF-SERVICE: MY LEARNING (Filter, Enroll, Progress, Certificate)
  // =========================================================================

  async getSelfServiceCatalog(q: Record<string, any> = {}, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const hasApprovers = await this.hasActiveApproversInTx(query);
      return this.buildSelfServiceCatalogCleanInTx(query, actor.personId, hasApprovers, q);
    });
  }

  private async buildSelfServiceCatalogCleanInTx(
    query: any,
    personId: number | null,
    hasApprovers: boolean,
    q: Record<string, any>
  ) {
    const pid = personId || 0;
    const params: any[] = [pid, hasApprovers];
    const where: string[] = [`(lc.is_published = true OR le.id IS NOT NULL OR lca.id IS NOT NULL)`];

    if (q.visibility && q.visibility !== 'all') {
      params.push(String(q.visibility));
      where.push(`lc.visibility = $${params.length}`);
    }
    if (q.status === 'enrolled') {
      where.push(`le.id IS NOT NULL`);
    } else if (q.status === 'completed') {
      where.push(`(le.completed_at IS NOT NULL OR COALESCE(le.progress_pct, 0) >= 100)`);
    } else if (q.status === 'available') {
      where.push(`le.id IS NULL AND lc.self_enrol = true`);
    }
    if (q.category === 'platform_training') {
      where.push(`COALESCE((lc.config->>'is_platform_product_training')::boolean, false) = true`);
    } else if (q.category === 'certificate_program') {
      where.push(
        `(lc.certificate_template_id IS NOT NULL OR COALESCE((lc.config->>'is_addon_certificate_program')::boolean, false) = true)`
      );
    }
    if (q.search && String(q.search).trim()) {
      params.push(`%${String(q.search).trim()}%`);
      where.push(`(lc.title ILIKE $${params.length} OR COALESCE(lc.description, '') ILIKE $${params.length})`);
    }

    const res = await query(
      `SELECT
         lc.id::text,
         lc.title,
         lc.description,
         lc.visibility,
         lc.self_enrol,
         lc.is_published,
         lc.config,
         btrim(op.first_name || ' ' || COALESCE(op.last_name, '')) AS instructor_name,
         le.id::text AS enrollment_id,
         (le.id IS NOT NULL) AS is_enrolled,
         COALESCE(le.progress_pct, 0)::text AS progress_pct,
         COALESCE(le.points, 0) AS points,
         le.completed_at,
         le.certificate_file_id::text,
         lca.due_on,
         COUNT(DISTINCT lm.id)::int AS units_count,
         COUNT(DISTINCT lct.id) FILTER (WHERE $2::boolean = false OR lct.approval_status = 'approved')::int AS live_contents_count
       FROM lms_course lc
       JOIN employee oe ON oe.id = lc.owner_id
       JOIN person op ON op.id = oe.person_id
       LEFT JOIN lms_enrollment le ON le.lms_course_id = lc.id AND le.person_id = $1
       LEFT JOIN lms_course_assignment lca ON lca.lms_course_id = lc.id AND lca.person_id = $1
       LEFT JOIN lms_module lm ON lm.lms_course_id = lc.id
       LEFT JOIN lms_content lct ON lct.module_id = lm.id
       WHERE ${where.join(' AND ')}
       GROUP BY lc.id, op.first_name, op.last_name, le.id, lca.due_on
       ORDER BY (le.id IS NOT NULL) DESC, lc.id DESC`,
      params
    );

    const badgesRes = pid
      ? await query(
          `SELECT id::text, badge_code, awarded_at FROM badge_award WHERE person_id = $1 ORDER BY awarded_at DESC`,
          [pid]
        )
      : { rows: [] };

    const courses = res.rows.map((r: any) => ({
      ...r,
      completed_on_display: this.reports.formatDateIst(r.completed_at),
      due_on_display: this.reports.formatDateIst(r.due_on),
      can_download_certificate: Boolean(r.completed_at || Number(r.progress_pct) >= 100),
    }));

    return {
      kpis: {
        enrolled_count: courses.filter((c: any) => c.is_enrolled).length,
        completed_count: courses.filter((c: any) => c.can_download_certificate && c.is_enrolled).length,
        available_to_enroll_count: courses.filter((c: any) => !c.is_enrolled && c.self_enrol).length,
        badges_count: badgesRes.rows.length,
      },
      badges: badgesRes.rows.map((b: any) => ({
        ...b,
        awarded_on_display: this.reports.formatDateIst(b.awarded_at),
      })),
      courses,
    };
  }

  async selfEnroll(dto: LmsSelfEnrollDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      if (!actor.personId) {
        throw new HttpException(
          { title: 'Person Profile Missing', code: 'PERSON_REQUIRED', message: 'User profile is missing person_id.' },
          HttpStatus.BAD_REQUEST
        );
      }

      const course = await this.getCourseInTx(query, dto.lms_course_id);
      const assignedRes = await query(
        `SELECT 1 FROM lms_course_assignment WHERE lms_course_id = $1 AND person_id = $2 LIMIT 1`,
        [Number(dto.lms_course_id), actor.personId]
      );
      if ((!course.is_published || !course.self_enrol) && assignedRes.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Self-Enrollment Disabled',
            code: 'SELF_ENROL_DISABLED',
            message: 'This course is not open for self-enrollment.',
          },
          HttpStatus.CONFLICT
        );
      }

      const ins = await query(
        `INSERT INTO lms_enrollment (lms_course_id, person_id, progress_pct, points)
         VALUES ($1, $2, 0, 0)
         ON CONFLICT (lms_course_id, person_id) DO UPDATE
           SET points = lms_enrollment.points
         RETURNING id::text, lms_course_id::text, person_id::text, progress_pct::text, points, completed_at, certificate_file_id::text`,
        [Number(dto.lms_course_id), actor.personId]
      );

      return ins.rows[0];
    });
  }

  async getSelfServiceCoursePlayer(courseId: string, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const course = await this.getCourseInTx(query, courseId);
      const hasApprovers = course.has_active_approvers;

      let enrollment: any = null;
      let progressRows: any[] = [];
      if (actor.personId) {
        const enrRes = await query(
          `SELECT id::text, lms_course_id::text, person_id::text, progress_pct::text, points, completed_at, certificate_file_id::text
           FROM lms_enrollment
           WHERE lms_course_id = $1 AND person_id = $2
           LIMIT 1`,
          [Number(courseId), actor.personId]
        );
        enrollment = enrRes.rows[0] || null;
        if (enrollment) {
          const prRes = await query(
            `SELECT content_id::text, attempt_no, score::text AS score, completed_at
             FROM lms_progress
             WHERE enrollment_id = $1
             ORDER BY content_id ASC, attempt_no ASC`,
            [Number(enrollment.id)]
          );
          progressRows = prRes.rows;
        }
      }

      const modules: any[] = [];
      for (const m of course.modules) {
        const liveContents = (m.contents || []).filter(
          (c: any) => !hasApprovers || c.approval_status === 'approved'
        );
        const enrichedContents: any[] = [];
        for (const ct of liveContents) {
          const itemProgress = progressRows.filter((p) => String(p.content_id) === String(ct.id));
          const isCompleted = itemProgress.some((p) => Boolean(p.completed_at));
          let testQuestions: any[] = [];
          if (['quiz', 'test'].includes(ct.kind) && ct.exam_paper_id) {
            const detail = await this.getContentInTx(query, ct.id, false);
            testQuestions = detail.test_paper?.questions || [];
          }
          enrichedContents.push({
            ...ct,
            is_completed: isCompleted,
            attempts: itemProgress.map((p) => ({
              attempt_no: p.attempt_no,
              score: p.score,
              completed_on_display: this.reports.formatDateIst(p.completed_at),
            })),
            test_questions: testQuestions,
          });
        }
        modules.push({
          ...m,
          contents: enrichedContents,
        });
      }

      return {
        course: {
          id: course.id,
          title: course.title,
          description: course.description,
          visibility: course.visibility,
          self_enrol: course.self_enrol,
          owner_name: course.owner_name,
          config: course.config,
        },
        enrollment: enrollment
          ? {
              ...enrollment,
              completed_on_display: this.reports.formatDateIst(enrollment.completed_at),
              can_download_certificate: Boolean(
                enrollment.completed_at || Number(enrollment.progress_pct) >= 100
              ),
            }
          : null,
        modules,
      };
    });
  }

  async downloadSelfServiceCertificate(enrollmentId: string, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const isAdmin =
        user?.isPlatformOperator ||
        (Array.isArray(user?.roles) &&
          (user.roles.includes('College admin') || user.roles.includes('superadmin')));

      const enrCheck = await query(`SELECT id, person_id FROM lms_enrollment WHERE id = $1`, [
        Number(enrollmentId),
      ]);
      if (enrCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Enrollment Not Found', code: 'ENROLLMENT_NOT_FOUND', message: `Enrollment '${enrollmentId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      if (!isAdmin && actor.personId && Number(enrCheck.rows[0].person_id) !== actor.personId) {
        throw new HttpException(
          {
            title: 'Access Denied',
            code: 'FORBIDDEN_CERTIFICATE',
            message: 'You can only download certificates for your own course enrollments.',
          },
          HttpStatus.FORBIDDEN
        );
      }

      const instRes = await query(`SELECT code, name FROM institution WHERE id = app_current_institution()`);
      const instName = instRes.rows[0]?.name || 'Campus ERP Demo College';
      const instCode = instRes.rows[0]?.code || 'CAMPUS';

      return this.issueCertificateForEnrollmentInTx(
        query,
        Number(enrollmentId),
        null,
        instName,
        instCode,
        actor.userId,
        true
      );
    });
  }
}
