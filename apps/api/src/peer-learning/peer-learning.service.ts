import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { TenantDbService } from '../database/tenant-db.service.js';
import {
  ApprovePeerSessionDto,
  CreatePeerAnswerDto,
  CreatePeerPostDto,
  CreatePeerSessionDto,
  PeerLearningImportCsvDto,
  PrintPeerLearningDto,
  TogglePeerPostActiveDto,
  UpdatePeerAnswerDto,
  UpdatePeerLearningSettingsDto,
  UpdatePeerPostDto,
  UpdatePeerSessionAttendeeRatingDto,
  UpdatePeerSessionDto,
  UpsertPeerLearningTemplateDto,
  UpsertPeerSessionAttendeeDto,
} from './dto/peer-learning.dto.js';

export interface PeerLearningSettings {
  allow_global_posts: boolean;
  allow_student_file_attachments: boolean;
  max_attachments_per_post: number;
  accepted_answer_points: number;
  approved_session_points: number;
  faculty_help_note: string;
  student_help_note: string;
}

const DEFAULT_PEER_LEARNING_SETTINGS: PeerLearningSettings = {
  allow_global_posts: true,
  allow_student_file_attachments: true,
  max_attachments_per_post: 5,
  accepted_answer_points: 10,
  approved_session_points: 20,
  faculty_help_note:
    'Faculty members can post local course questions or open global discussions, verify and accept authoritative student answers, and approve student-led peer tutoring sessions.',
  student_help_note:
    'Students can ask local course-specific or global academic questions, attach study sketches, answer and upvote peers, and host or rate peer tutoring circles.',
};

@Injectable()
export class PeerLearningService {
  constructor(private readonly tenantDb: TenantDbService) {}

  // =========================================================================
  // SHARED UTILITIES (DATES, CSV, PAGINATION, AUDIT, TEMPLATES, WORKFLOW, PDF)
  // =========================================================================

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

    const rawLines = (plainText || 'Campus ERP Peer Learning Document')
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
    const uid = userId !== undefined && userId !== null && !isNaN(Number(userId)) ? Number(userId) : null;
    const eid = entityId !== undefined && entityId !== null && !isNaN(Number(entityId)) ? Number(entityId) : null;
    await query(
      `INSERT INTO audit_log (user_id, entity, entity_id, action, diff)
       VALUES ($1, $2, $3, $4, $5::jsonb)`,
      [uid, entity, eid, action, diff ? JSON.stringify(diff) : null]
    );
  }

  async resolveActorInTx(
    query: any,
    user?: any
  ): Promise<{
    userId: number | null;
    personId: number | null;
    employeeId: number | null;
    studentId: number | null;
    displayName: string;
    isCollegeAdmin: boolean;
    roleKind: 'admin' | 'faculty' | 'student' | 'staff';
  }> {
    const isCollegeAdmin = Boolean(
      user?.isPlatformOperator ||
        (Array.isArray(user?.roles) &&
          (user.roles.includes('College admin') || user.roles.includes('superadmin')))
    );

    if (!user?.userId) {
      return {
        userId: null,
        personId: null,
        employeeId: null,
        studentId: null,
        displayName: 'Campus User',
        isCollegeAdmin,
        roleKind: isCollegeAdmin ? 'admin' : 'staff',
      };
    }

    const uid = Number(user.userId);
    const res = await query(
      `SELECT
         u.id AS user_id,
         u.username,
         u.person_id,
         TRIM(CONCAT(p.first_name, ' ', COALESCE(p.last_name, ''))) AS full_name,
         e.id AS employee_id,
         s.id AS student_id
       FROM app_user u
       LEFT JOIN person p ON p.id = u.person_id
       LEFT JOIN employee e ON e.person_id = u.person_id
       LEFT JOIN student s ON s.person_id = u.person_id
       WHERE u.id = $1
       LIMIT 1`,
      [uid]
    );

    if (res.rows.length === 0) {
      return {
        userId: null,
        personId: null,
        employeeId: null,
        studentId: null,
        displayName: 'Campus User',
        isCollegeAdmin,
        roleKind: isCollegeAdmin ? 'admin' : 'staff',
      };
    }

    const r = res.rows[0];
    const empId = r.employee_id ? Number(r.employee_id) : null;
    const stuId = r.student_id ? Number(r.student_id) : null;
    const roleKind: 'admin' | 'faculty' | 'student' | 'staff' = isCollegeAdmin
      ? 'admin'
      : empId
      ? 'faculty'
      : stuId
      ? 'student'
      : 'staff';

    return {
      userId: Number(r.user_id),
      personId: r.person_id ? Number(r.person_id) : null,
      employeeId: empId,
      studentId: stuId,
      displayName: String(r.full_name || r.username || 'Campus User').trim(),
      isCollegeAdmin,
      roleKind,
    };
  }

  async requireActorUserIdInTx(query: any, user?: any): Promise<number> {
    const actor = await this.resolveActorInTx(query, user);
    if (actor.userId) return actor.userId;
    const fallback = await query(`SELECT id FROM app_user ORDER BY id ASC LIMIT 1`);
    if (fallback.rows.length === 0) {
      throw new HttpException(
        {
          title: 'User Account Required',
          code: 'USER_NOT_FOUND',
          message: 'A valid user account is required for this peer learning action.',
        },
        HttpStatus.BAD_REQUEST
      );
    }
    return Number(fallback.rows[0].id);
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
    const fileName = `peer_learning_${reportCode}_${Date.now()}.${ext}`;
    const storageKey = `exports/peer_learning/${fileName}`;

    const fileRes = await query(
      `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id::text`,
      [storageKey, fileName, mime, payloadBytes.byteLength, userId ?? null]
    );
    const fileId = fileRes.rows[0].id as string;

    const jobRes = await query(
      `INSERT INTO export_job (module_code, report_code, format, filters, status, file_id, created_by)
       VALUES ('peer_learning', $1, $2, $3::jsonb, 'done', $4, $5)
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
    const fileName = `import_peer_learning_${entity}_${Date.now()}.csv`;
    const fileRes = await query(
      `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
       VALUES ($1, $2, 'text/csv', $3, $4)
       RETURNING id::text`,
      [`imports/peer_learning/${fileName}`, fileName, buf.byteLength, userId ?? null]
    );
    const status = errors.length > 0 && okRows === 0 ? 'failed' : 'done';
    const jobRes = await query(
      `INSERT INTO import_job (module_code, entity, file_id, mode, status, total_rows, ok_rows, error_rows, errors, created_by, finished_at)
       VALUES ('peer_learning', $1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, now())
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
         WHERE id = $1 AND module_code = 'peer_learning'`,
        [Number(jobId)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Import Job Not Found',
            code: 'IMPORT_JOB_NOT_FOUND',
            message: `Peer learning import job '${jobId}' was not found.`,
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

  async ensureDefaultDocTemplatesInTx(query: any, userId?: number | null) {
    const existing = await query(
      `SELECT id::text, module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_at
       FROM document_template
       WHERE module_code = 'peer_learning'
       ORDER BY is_default DESC, id ASC`
    );

    if (existing.rows.length === 0) {
      await query(
        `INSERT INTO document_template (
           module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
         )
         VALUES (
           'peer_learning', 'other', 'Peer Learning Q&A Digest & Tutoring Report Template',
           'A4', 'portrait',
           $1::jsonb,
           '<div>{{content_html}}</div>',
           ARRAY['institute_name','institute_code','report_title','content_html','printed_date'],
           true, true, $2
         )`,
        [
          JSON.stringify({
            header_html:
              '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}})</h2><h3>{{report_title}}</h3></header>',
            footer_html:
              '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Generated by Campus ERP Peer Learning | {{printed_date}}</footer>',
            peer_learning_settings: DEFAULT_PEER_LEARNING_SETTINGS,
          }),
          userId ?? null,
        ]
      );
    }

    const refreshed = await query(
      `SELECT id::text, module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_at
       FROM document_template
       WHERE module_code = 'peer_learning'
       ORDER BY is_default DESC, id ASC`
    );
    return refreshed.rows;
  }

  async getSettingsInTx(query: any): Promise<PeerLearningSettings> {
    const templates = await this.ensureDefaultDocTemplatesInTx(query);
    const baseTmpl = templates[0];
    const saved = baseTmpl?.layout?.peer_learning_settings || {};
    return {
      allow_global_posts:
        saved.allow_global_posts !== undefined
          ? Boolean(saved.allow_global_posts)
          : DEFAULT_PEER_LEARNING_SETTINGS.allow_global_posts,
      allow_student_file_attachments:
        saved.allow_student_file_attachments !== undefined
          ? Boolean(saved.allow_student_file_attachments)
          : DEFAULT_PEER_LEARNING_SETTINGS.allow_student_file_attachments,
      max_attachments_per_post: Number(
        saved.max_attachments_per_post ?? DEFAULT_PEER_LEARNING_SETTINGS.max_attachments_per_post
      ),
      accepted_answer_points: Number(
        saved.accepted_answer_points ?? DEFAULT_PEER_LEARNING_SETTINGS.accepted_answer_points
      ),
      approved_session_points: Number(
        saved.approved_session_points ?? DEFAULT_PEER_LEARNING_SETTINGS.approved_session_points
      ),
      faculty_help_note: saved.faculty_help_note || DEFAULT_PEER_LEARNING_SETTINGS.faculty_help_note,
      student_help_note: saved.student_help_note || DEFAULT_PEER_LEARNING_SETTINGS.student_help_note,
    };
  }

  async ensurePeerSessionWorkflowDefInTx(query: any): Promise<number> {
    const ex = await query(
      `SELECT id FROM workflow_definition WHERE entity = 'peer_session' ORDER BY id ASC LIMIT 1`
    );
    if (ex.rows.length > 0) return Number(ex.rows[0].id);

    const ins = await query(
      `INSERT INTO workflow_definition (entity, name, steps)
       VALUES ('peer_session', 'Student-Led Peer Tutoring Session Approval', '[{"seq":1,"role_code":"faculty_mentor"}]'::jsonb)
       RETURNING id`
    );
    return Number(ins.rows[0].id);
  }

  async awardActivityPointsOnceInTx(
    query: any,
    personId: number | null,
    source: string,
    sourceId: number,
    points: number
  ) {
    if (!personId || points <= 0) return;
    const exists = await query(
      `SELECT id FROM activity_point WHERE person_id = $1 AND source = $2 AND source_id = $3 LIMIT 1`,
      [personId, source, sourceId]
    );
    if (exists.rows.length === 0) {
      await query(
        `INSERT INTO activity_point (person_id, source, source_id, points)
         VALUES ($1, $2, $3, $4)`,
        [personId, source, sourceId, points]
      );
    }
  }

  // =========================================================================
  // 1. MODULE OVERVIEW, HELP, SETTINGS, TEMPLATES & PDF PRINT
  // =========================================================================

  async getOverview(user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const templates = await this.ensureDefaultDocTemplatesInTx(query, actor.userId);
      const settings = await this.getSettingsInTx(query);

      const postKpis = await query(
        `SELECT
           COUNT(*)::int AS total_posts,
           COUNT(*) FILTER (WHERE is_active = true)::int AS active_posts,
           COUNT(*) FILTER (WHERE scope = 'local' AND is_active = true)::int AS local_posts,
           COUNT(*) FILTER (WHERE scope = 'global' AND is_active = true)::int AS global_posts,
           COUNT(*) FILTER (
             WHERE is_active = true AND EXISTS (SELECT 1 FROM peer_answer pa WHERE pa.post_id = peer_post.id)
           )::int AS answered_posts,
           COUNT(*) FILTER (
             WHERE is_active = true AND NOT EXISTS (SELECT 1 FROM peer_answer pa WHERE pa.post_id = peer_post.id)
           )::int AS unanswered_posts,
           COUNT(*) FILTER (
             WHERE is_active = true AND EXISTS (SELECT 1 FROM peer_answer pa WHERE pa.post_id = peer_post.id AND pa.is_accepted = true)
           )::int AS resolved_posts
         FROM peer_post`
      );

      const answerKpis = await query(
        `SELECT
           COUNT(*)::int AS total_answers,
           COUNT(*) FILTER (WHERE is_accepted = true)::int AS accepted_answers,
           COALESCE(SUM(upvotes), 0)::int AS total_upvotes
         FROM peer_answer`
      );

      const sessionKpis = await query(
        `SELECT
           COUNT(*)::int AS total_sessions,
           COUNT(*) FILTER (WHERE approved_by IS NOT NULL)::int AS approved_sessions,
           COUNT(*) FILTER (WHERE approved_by IS NULL)::int AS pending_sessions
         FROM peer_session`
      );

      const attendeeKpis = await query(
        `SELECT
           COUNT(*)::int AS total_attendees,
           COALESCE(ROUND(AVG(rating)::numeric, 2), 0)::text AS avg_session_rating
         FROM peer_session_attendee`
      );

      let mySummary = {
        my_posts_count: 0,
        my_answers_count: 0,
        my_accepted_answers_count: 0,
        my_tutoring_sessions_count: 0,
      };
      if (actor.userId) {
        const myP = await query(
          `SELECT COUNT(*)::int AS cnt FROM peer_post WHERE author_user_id = $1`,
          [actor.userId]
        );
        const myA = await query(
          `SELECT
             COUNT(*)::int AS cnt,
             COUNT(*) FILTER (WHERE is_accepted = true)::int AS accepted_cnt
           FROM peer_answer
           WHERE author_user_id = $1`,
          [actor.userId]
        );
        let mySCount = 0;
        if (actor.studentId) {
          const myS = await query(
            `SELECT COUNT(*)::int AS cnt FROM peer_session WHERE tutor_student_id = $1`,
            [actor.studentId]
          );
          mySCount = myS.rows[0]?.cnt || 0;
        }
        mySummary = {
          my_posts_count: myP.rows[0]?.cnt || 0,
          my_answers_count: myA.rows[0]?.cnt || 0,
          my_accepted_answers_count: myA.rows[0]?.accepted_cnt || 0,
          my_tutoring_sessions_count: mySCount,
        };
      }

      const topContributorsRes = await query(
        `SELECT
           u.id::text AS user_id,
           COALESCE(NULLIF(TRIM(CONCAT(p.first_name, ' ', COALESCE(p.last_name, ''))), ''), u.username) AS author_name,
           CASE
             WHEN e.id IS NOT NULL THEN 'faculty'
             WHEN s.id IS NOT NULL THEN 'student'
             ELSE 'staff'
           END AS author_role,
           (SELECT COUNT(*)::int FROM peer_post pp WHERE pp.author_user_id = u.id AND pp.is_active = true) AS posts_count,
           (SELECT COUNT(*)::int FROM peer_answer pa WHERE pa.author_user_id = u.id) AS answers_count,
           (SELECT COUNT(*)::int FROM peer_answer pa WHERE pa.author_user_id = u.id AND pa.is_accepted = true) AS accepted_count,
           (SELECT COALESCE(SUM(pa.upvotes), 0)::int FROM peer_answer pa WHERE pa.author_user_id = u.id) AS upvotes_received
         FROM app_user u
         LEFT JOIN person p ON p.id = u.person_id
         LEFT JOIN employee e ON e.person_id = u.person_id
         LEFT JOIN student s ON s.person_id = u.person_id
         WHERE EXISTS (SELECT 1 FROM peer_post pp WHERE pp.author_user_id = u.id)
            OR EXISTS (SELECT 1 FROM peer_answer pa WHERE pa.author_user_id = u.id)
         ORDER BY accepted_count DESC, upvotes_received DESC, answers_count DESC, posts_count DESC
         LIMIT 8`
      );

      const coursesRes = await query(
        `SELECT c.id::text, c.code, c.title, d.id::text AS department_id, d.name AS department_name
         FROM course c
         LEFT JOIN department d ON d.id = c.department_id
         ORDER BY c.code ASC
         LIMIT 150`
      );

      const offeringsRes = await query(
        `SELECT co.id::text, c.code AS course_code, c.title AS course_title, t.name AS term_name, sec.name AS section_name
         FROM course_offering co
         JOIN course c ON c.id = co.course_id
         LEFT JOIN term t ON t.id = co.term_id
         LEFT JOIN section sec ON sec.id = co.section_id
         ORDER BY co.id DESC
         LIMIT 150`
      );

      const studentsRes = await query(
        `SELECT s.id::text, s.admission_no, TRIM(CONCAT(p.first_name, ' ', COALESCE(p.last_name, ''))) AS name
         FROM student s
         JOIN person p ON p.id = s.person_id
         ORDER BY p.first_name ASC
         LIMIT 150`
      );

      const employeesRes = await query(
        `SELECT e.id::text, e.employee_code, TRIM(CONCAT(p.first_name, ' ', COALESCE(p.last_name, ''))) AS name
         FROM employee e
         JOIN person p ON p.id = e.person_id
         ORDER BY p.first_name ASC
         LIMIT 150`
      );

      const departmentsRes = await query(
        `SELECT id::text, code, name FROM department ORDER BY name ASC`
      );

      return {
        actor: {
          user_id: actor.userId ? String(actor.userId) : null,
          employee_id: actor.employeeId ? String(actor.employeeId) : null,
          student_id: actor.studentId ? String(actor.studentId) : null,
          display_name: actor.displayName,
          role_kind: actor.roleKind,
          is_college_admin: actor.isCollegeAdmin,
        },
        kpis: {
          ...postKpis.rows[0],
          ...answerKpis.rows[0],
          ...sessionKpis.rows[0],
          ...attendeeKpis.rows[0],
        },
        my_summary: mySummary,
        settings,
        templates,
        top_contributors: topContributorsRes.rows,
        lookups: {
          courses: coursesRes.rows,
          offerings: offeringsRes.rows,
          students: studentsRes.rows,
          employees: employeesRes.rows,
          departments: departmentsRes.rows,
        },
      };
    });
  }

  async getHelpGuide() {
    return this.tenantDb.execute(async ({ query }) => {
      const settings = await this.getSettingsInTx(query);
      return {
        module_code: 'peer_learning',
        faculty_app_help: {
          headline: 'Peer Learning Guide — Faculty App',
          summary: settings.faculty_help_note,
          sections: [
            {
              title: '1. Post Local & Global Questions',
              body: 'Start course-linked local conceptual prompts for your sections or open global academic discussions across departments, with optional PDF/image attachments.',
            },
            {
              title: '2. Review Question Details & Verify Answers',
              body: 'Post authoritative faculty explanations, upvote helpful student reasoning, and mark verified solutions as Accepted to award leaderboard activity points.',
            },
            {
              title: '3. Approve Student-Led Peer Tutoring Sessions',
              body: 'Review peer tutoring sessions proposed by senior/advanced students and approve them through the workflow engine.',
            },
            {
              title: '4. Manage My Posts & My Answers',
              body: 'Edit, refine, or close your own questions and answers from the Staff Self-Service My Posts workspace.',
            },
          ],
        },
        student_app_help: {
          headline: 'Peer Learning Guide — Student App',
          summary: settings.student_help_note,
          sections: [
            {
              title: '1. Ask Clear Course or Global Questions',
              body: 'Choose Local scope for subject-specific doubts within your college or Global scope for broader interdisciplinary topics, and attach your working notes.',
            },
            {
              title: '2. Answer Peers & Earn Activity Points',
              body: `Write step-by-step answers, earn peer upvotes, and receive ${settings.accepted_answer_points} activity points whenever your answer is accepted as the solution.`,
            },
            {
              title: '3. Host or Rate Peer Tutoring Circles',
              body: `Schedule a peer tutoring session as a student tutor (${settings.approved_session_points} activity points on faculty approval) or attend and rate sessions 1–5 stars.`,
            },
            {
              title: '4. Edit My Posts & Track My Answers',
              body: 'Update your own questions and answers at any time from your My Posts tab.',
            },
          ],
        },
        settings,
      };
    });
  }

  async getSettings() {
    return this.tenantDb.execute(async ({ query }) => this.getSettingsInTx(query));
  }

  async updateSettings(dto: UpdatePeerLearningSettingsDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const templates = await this.ensureDefaultDocTemplatesInTx(query, actor.userId);
      const current = await this.getSettingsInTx(query);

      const nextSettings: PeerLearningSettings = {
        allow_global_posts:
          dto.allow_global_posts !== undefined ? dto.allow_global_posts : current.allow_global_posts,
        allow_student_file_attachments:
          dto.allow_student_file_attachments !== undefined
            ? dto.allow_student_file_attachments
            : current.allow_student_file_attachments,
        max_attachments_per_post:
          dto.max_attachments_per_post !== undefined
            ? Number(dto.max_attachments_per_post)
            : current.max_attachments_per_post,
        accepted_answer_points:
          dto.accepted_answer_points !== undefined
            ? Number(dto.accepted_answer_points)
            : current.accepted_answer_points,
        approved_session_points:
          dto.approved_session_points !== undefined
            ? Number(dto.approved_session_points)
            : current.approved_session_points,
        faculty_help_note:
          dto.faculty_help_note !== undefined ? dto.faculty_help_note.trim() : current.faculty_help_note,
        student_help_note:
          dto.student_help_note !== undefined ? dto.student_help_note.trim() : current.student_help_note,
      };

      const baseTmpl = templates[0];
      const nextLayout = { ...(baseTmpl.layout || {}), peer_learning_settings: nextSettings };
      await query(`UPDATE document_template SET layout = $1::jsonb WHERE id = $2`, [
        JSON.stringify(nextLayout),
        Number(baseTmpl.id),
      ]);

      await this.writeAuditLogInTx(
        query,
        'peer_learning.settings',
        Number(baseTmpl.id),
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

  async upsertTemplate(dto: UpsertPeerLearningTemplateDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      await this.ensureDefaultDocTemplatesInTx(query, actor.userId);
      const settings = await this.getSettingsInTx(query);

      let savedId: string;
      if (dto.id) {
        const ex = await query(
          `SELECT id, layout FROM document_template WHERE id = $1 AND module_code = 'peer_learning'`,
          [Number(dto.id)]
        );
        if (ex.rows.length === 0) {
          throw new HttpException(
            { title: 'Template Not Found', code: 'TEMPLATE_NOT_FOUND', message: 'Template not found.' },
            HttpStatus.NOT_FOUND
          );
        }
        const mergedLayout = {
          ...(ex.rows[0].layout || {}),
          peer_learning_settings: settings,
          ...(dto.header_html !== undefined ? { header_html: dto.header_html } : {}),
          ...(dto.footer_html !== undefined ? { footer_html: dto.footer_html } : {}),
        };
        if (dto.is_default) {
          await query(`UPDATE document_template SET is_default = false WHERE module_code = 'peer_learning'`);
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
          await query(`UPDATE document_template SET is_default = false WHERE module_code = 'peer_learning'`);
        }
        const ins = await query(
          `INSERT INTO document_template (
             module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
           )
           VALUES ('peer_learning', 'other', $1, $2, $3, $4::jsonb, $5, $6, $7, true, $8)
           RETURNING id::text`,
          [
            dto.name.trim(),
            dto.page_size || 'A4',
            dto.orientation || 'portrait',
            JSON.stringify({
              header_html:
                dto.header_html ??
                '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}})</h2><h3>{{report_title}}</h3></header>',
              footer_html:
                dto.footer_html ??
                '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Campus ERP Peer Learning | {{printed_date}}</footer>',
              peer_learning_settings: settings,
            }),
            dto.body_html || '<div>{{content_html}}</div>',
            ['institute_name', 'institute_code', 'report_title', 'content_html', 'printed_date'],
            dto.is_default ?? true,
            actor.userId ?? null,
          ]
        );
        savedId = ins.rows[0].id;
      }

      await this.writeAuditLogInTx(
        query,
        'peer_learning.document_template',
        Number(savedId),
        dto.id ? 'UPDATE' : 'CREATE',
        { name: dto.name.trim() },
        actor.userId
      );

      const out = await query(
        `SELECT id::text, module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_at
         FROM document_template WHERE id = $1`,
        [Number(savedId)]
      );
      return out.rows[0];
    });
  }

  async printDocument(dto: PrintPeerLearningDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const templates = await this.ensureDefaultDocTemplatesInTx(query, actor.userId);
      const instRes = await query(`SELECT code, name FROM institution LIMIT 1`);
      const inst = instRes.rows[0] || { code: 'CAMPUS', name: 'Campus ERP' };

      const chosenTemplate =
        (dto.template_id && templates.find((t: any) => String(t.id) === String(dto.template_id))) ||
        templates.find((t: any) => t.is_default) ||
        templates[0];

      let reportTitle = 'Peer Learning Q&A & Tutoring Digest';
      let contentHtml = '';

      if (dto.print_type === 'question_thread' && dto.post_id) {
        const pRes = await query(
          `SELECT pp.id::text, pp.title, pp.body, pp.scope, c.code AS course_code,
                  COALESCE(NULLIF(TRIM(CONCAT(p.first_name, ' ', COALESCE(p.last_name, ''))), ''), u.username) AS author_name
           FROM peer_post pp
           JOIN app_user u ON u.id = pp.author_user_id
           LEFT JOIN person p ON p.id = u.person_id
           LEFT JOIN course c ON c.id = pp.course_id
           WHERE pp.id = $1`,
          [Number(dto.post_id)]
        );
        if (pRes.rows.length === 0) {
          throw new HttpException(
            { title: 'Question Not Found', code: 'POST_NOT_FOUND', message: 'Question not found.' },
            HttpStatus.NOT_FOUND
          );
        }
        const post = pRes.rows[0];
        const ansRes = await query(
          `SELECT pa.body, pa.is_accepted, pa.upvotes,
                  COALESCE(NULLIF(TRIM(CONCAT(p.first_name, ' ', COALESCE(p.last_name, ''))), ''), u.username) AS author_name
           FROM peer_answer pa
           JOIN app_user u ON u.id = pa.author_user_id
           LEFT JOIN person p ON p.id = u.person_id
           WHERE pa.post_id = $1
           ORDER BY pa.is_accepted DESC, pa.upvotes DESC, pa.created_at ASC`,
          [Number(dto.post_id)]
        );
        reportTitle = `Peer Question Thread: ${post.title}`;
        const ansHtml = ansRes.rows
          .map(
            (a: any) =>
              `<li><strong>${a.author_name}</strong> ${a.is_accepted ? '[Accepted Solution]' : ''} (${
                a.upvotes
              } upvotes): ${a.body}</li>`
          )
          .join('');
        contentHtml = `<section><h4>${post.title} (${post.scope}${
          post.course_code ? ` - ${post.course_code}` : ''
        })</h4><p>Asked by ${post.author_name}: ${post.body}</p><ul>${ansHtml}</ul></section>`;
      } else if (dto.print_type === 'sessions_report') {
        reportTitle = 'Student-Led Peer Tutoring Sessions Report';
        const sRes = await query(
          `SELECT ps.topic, ps.held_at,
                  TRIM(CONCAT(tp.first_name, ' ', COALESCE(tp.last_name, ''))) AS tutor_name,
                  (ps.approved_by IS NOT NULL) AS is_approved,
                  (SELECT COUNT(*)::int FROM peer_session_attendee psa WHERE psa.session_id = ps.id) AS attendees_count,
                  (SELECT COALESCE(ROUND(AVG(psa.rating)::numeric, 2), 0)::text FROM peer_session_attendee psa WHERE psa.session_id = ps.id) AS avg_rating
           FROM peer_session ps
           JOIN student st ON st.id = ps.tutor_student_id
           JOIN person tp ON tp.id = st.person_id
           ORDER BY ps.held_at DESC`
        );
        const rowsHtml = sRes.rows
          .map(
            (r: any) =>
              `<tr><td>${r.topic}</td><td>${r.tutor_name}</td><td>${this.formatDateDdMmYyyy(
                r.held_at
              )}</td><td>${r.is_approved ? 'Approved' : 'Pending'}</td><td>${r.attendees_count} (${
                r.avg_rating
              })</td></tr>`
          )
          .join('');
        contentHtml = `<table><thead><tr><th>Topic</th><th>Tutor Student</th><th>Date</th><th>Approval</th><th>Attendees & Rating</th></tr></thead><tbody>${rowsHtml}</tbody></table>`;
      } else {
        const scopeClause =
          dto.scope && ['local', 'global'].includes(dto.scope)
            ? `WHERE pp.scope = '${dto.scope}' AND pp.is_active = true`
            : `WHERE pp.is_active = true`;
        reportTitle =
          dto.scope === 'global'
            ? 'Global Peer Questions Digest'
            : dto.scope === 'local'
            ? 'Local College Peer Questions Digest'
            : 'Peer Learning Community Q&A Digest';
        const pRes = await query(
          `SELECT pp.title, pp.scope, c.code AS course_code,
                  COALESCE(NULLIF(TRIM(CONCAT(p.first_name, ' ', COALESCE(p.last_name, ''))), ''), u.username) AS author_name,
                  (SELECT COUNT(*)::int FROM peer_answer pa WHERE pa.post_id = pp.id) AS answers_count
           FROM peer_post pp
           JOIN app_user u ON u.id = pp.author_user_id
           LEFT JOIN person p ON p.id = u.person_id
           LEFT JOIN course c ON c.id = pp.course_id
           ${scopeClause}
           ORDER BY pp.created_at DESC
           LIMIT 50`
        );
        const rowsHtml = pRes.rows
          .map(
            (r: any) =>
              `<tr><td>${r.title}</td><td>${r.scope}</td><td>${r.course_code || '-'}</td><td>${
                r.author_name
              }</td><td>${r.answers_count}</td></tr>`
          )
          .join('');
        contentHtml = `<table><thead><tr><th>Question</th><th>Scope</th><th>Course</th><th>Author</th><th>Answers</th></tr></thead><tbody>${rowsHtml}</tbody></table>`;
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
      const renderedHtml = `<article class="campus-erp-peer-learning-doc">${headerHtml}${bodyHtml}${footerHtml}</article>`;
      const orientation = chosenTemplate?.orientation || 'portrait';
      const pdfBuffer = this.buildPdfBuffer(renderedHtml, orientation);

      const jobInfo = await this.recordExportJobInTx(
        query,
        dto.print_type,
        'pdf',
        { print_type: dto.print_type, post_id: dto.post_id || null, scope: dto.scope || 'all' },
        pdfBuffer,
        actor.userId
      );

      await this.writeAuditLogInTx(
        query,
        'peer_learning.print',
        dto.post_id ? Number(dto.post_id) : null,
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
  // 2. PEER POSTS (peer_post) — NEW POSTS, GLOBAL, LOCAL & MY POSTS
  // =========================================================================

  private buildPostFilters(q: Record<string, any>, actorUserId: number | null) {
    const where: string[] = [];
    const params: any[] = [];

    if (q.scope && ['local', 'global'].includes(String(q.scope))) {
      params.push(String(q.scope));
      where.push(`pp.scope = $${params.length}`);
    }

    if (q.is_active === 'all') {
      // include both active and inactive
    } else if (q.is_active === 'false' || q.is_active === false) {
      where.push(`pp.is_active = false`);
    } else {
      where.push(`pp.is_active = true`);
    }

    if (q.mine === 'true' || q.mine === true) {
      params.push(actorUserId ?? -1);
      where.push(`pp.author_user_id = $${params.length}`);
    } else if (q.author_user_id && q.author_user_id !== 'all') {
      params.push(Number(q.author_user_id));
      where.push(`pp.author_user_id = $${params.length}`);
    }

    if (q.course_id && q.course_id !== 'all') {
      params.push(Number(q.course_id));
      where.push(`pp.course_id = $${params.length}`);
    }

    if (q.department_id && q.department_id !== 'all') {
      params.push(Number(q.department_id));
      where.push(`c.department_id = $${params.length}`);
    }

    if (q.author_role === 'faculty') {
      where.push(`e.id IS NOT NULL`);
    } else if (q.author_role === 'student') {
      where.push(`s.id IS NOT NULL`);
    }

    if (q.answered_status === 'answered') {
      where.push(`EXISTS (SELECT 1 FROM peer_answer pa WHERE pa.post_id = pp.id)`);
    } else if (q.answered_status === 'unanswered') {
      where.push(`NOT EXISTS (SELECT 1 FROM peer_answer pa WHERE pa.post_id = pp.id)`);
    } else if (q.answered_status === 'accepted') {
      where.push(`EXISTS (SELECT 1 FROM peer_answer pa WHERE pa.post_id = pp.id AND pa.is_accepted = true)`);
    }

    if (q.search && String(q.search).trim()) {
      params.push(`%${String(q.search).trim()}%`);
      const idx = params.length;
      where.push(
        `(pp.title ILIKE $${idx} OR pp.body ILIKE $${idx} OR COALESCE(c.code, '') ILIKE $${idx} OR COALESCE(c.title, '') ILIKE $${idx} OR COALESCE(TRIM(CONCAT(p.first_name, ' ', COALESCE(p.last_name, ''))), u.username) ILIKE $${idx})`
      );
    }

    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    return { whereSql, params };
  }

  async listPosts(q: Record<string, any>, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const { page, limit, offset } = this.parsePagination(q);
      const { whereSql, params } = this.buildPostFilters(q, actor.userId);

      const countRes = await query(
        `SELECT COUNT(*)::int AS cnt
         FROM peer_post pp
         JOIN app_user u ON u.id = pp.author_user_id
         LEFT JOIN person p ON p.id = u.person_id
         LEFT JOIN employee e ON e.person_id = u.person_id
         LEFT JOIN student s ON s.person_id = u.person_id
         LEFT JOIN course c ON c.id = pp.course_id
         ${whereSql}`,
        params
      );
      const total = countRes.rows[0]?.cnt || 0;

      const sortMap: Record<string, string> = {
        newest: 'pp.created_at DESC, pp.id DESC',
        most_answers: 'answers_count DESC, pp.created_at DESC',
        unanswered_first: 'answers_count ASC, pp.created_at DESC',
        title: 'pp.title ASC',
      };
      const orderBy = sortMap[String(q.sort || 'newest')] || 'pp.created_at DESC, pp.id DESC';

      const rowsRes = await query(
        `SELECT
           pp.id::text,
           pp.author_user_id::text,
           pp.scope,
           pp.course_id::text,
           pp.title,
           pp.body,
           COALESCE(pp.file_ids, '{}'::bigint[])::text[] AS file_ids,
           pp.is_active,
           pp.created_at,
           COALESCE(NULLIF(TRIM(CONCAT(p.first_name, ' ', COALESCE(p.last_name, ''))), ''), u.username) AS author_name,
           CASE
             WHEN e.id IS NOT NULL THEN 'faculty'
             WHEN s.id IS NOT NULL THEN 'student'
             ELSE 'staff'
           END AS author_role,
           c.code AS course_code,
           c.title AS course_title,
           d.name AS department_name,
           (SELECT COUNT(*)::int FROM peer_answer pa WHERE pa.post_id = pp.id) AS answers_count,
           (SELECT EXISTS (SELECT 1 FROM peer_answer pa WHERE pa.post_id = pp.id AND pa.is_accepted = true)) AS has_accepted_answer,
           (SELECT COALESCE(SUM(pa.upvotes), 0)::int FROM peer_answer pa WHERE pa.post_id = pp.id) AS total_upvotes
         FROM peer_post pp
         JOIN app_user u ON u.id = pp.author_user_id
         LEFT JOIN person p ON p.id = u.person_id
         LEFT JOIN employee e ON e.person_id = u.person_id
         LEFT JOIN student s ON s.person_id = u.person_id
         LEFT JOIN course c ON c.id = pp.course_id
         LEFT JOIN department d ON d.id = c.department_id
         ${whereSql}
         ORDER BY ${orderBy}
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      );

      const data = rowsRes.rows.map((r: any) => ({
        ...r,
        is_mine: actor.userId !== null && String(r.author_user_id) === String(actor.userId),
      }));

      return { data, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
    });
  }

  async getPost(id: string, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const res = await query(
        `SELECT
           pp.id::text,
           pp.author_user_id::text,
           pp.scope,
           pp.course_id::text,
           pp.title,
           pp.body,
           COALESCE(pp.file_ids, '{}'::bigint[])::text[] AS file_ids,
           pp.is_active,
           pp.created_at,
           COALESCE(NULLIF(TRIM(CONCAT(p.first_name, ' ', COALESCE(p.last_name, ''))), ''), u.username) AS author_name,
           CASE
             WHEN e.id IS NOT NULL THEN 'faculty'
             WHEN s.id IS NOT NULL THEN 'student'
             ELSE 'staff'
           END AS author_role,
           c.code AS course_code,
           c.title AS course_title,
           d.name AS department_name
         FROM peer_post pp
         JOIN app_user u ON u.id = pp.author_user_id
         LEFT JOIN person p ON p.id = u.person_id
         LEFT JOIN employee e ON e.person_id = u.person_id
         LEFT JOIN student s ON s.person_id = u.person_id
         LEFT JOIN course c ON c.id = pp.course_id
         LEFT JOIN department d ON d.id = c.department_id
         WHERE pp.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Peer Question Not Found',
            code: 'POST_NOT_FOUND',
            message: `Peer post '${id}' was not found.`,
          },
          HttpStatus.NOT_FOUND
        );
      }

      const post: Record<string, any> = res.rows[0];
      let attachments: Array<Record<string, any>> = [];
      if (Array.isArray(post.file_ids) && post.file_ids.length > 0) {
        const numericIds = post.file_ids.map((fid: string) => Number(fid)).filter((n: number) => !isNaN(n));
        if (numericIds.length > 0) {
          const filesRes = await query(
            `SELECT id::text, file_name, mime_type, size_bytes::text
             FROM stored_file
             WHERE id = ANY($1::bigint[])`,
            [numericIds]
          );
          attachments = filesRes.rows;
        }
      }

      const answersRes = await query(
        `SELECT
           pa.id::text,
           pa.post_id::text,
           pa.author_user_id::text,
           pa.body,
           pa.is_accepted,
           pa.upvotes,
           pa.created_at,
           COALESCE(NULLIF(TRIM(CONCAT(p.first_name, ' ', COALESCE(p.last_name, ''))), ''), u.username) AS author_name,
           CASE
             WHEN e.id IS NOT NULL THEN 'faculty'
             WHEN s.id IS NOT NULL THEN 'student'
             ELSE 'staff'
           END AS author_role
         FROM peer_answer pa
         JOIN app_user u ON u.id = pa.author_user_id
         LEFT JOIN person p ON p.id = u.person_id
         LEFT JOIN employee e ON e.person_id = u.person_id
         LEFT JOIN student s ON s.person_id = u.person_id
         WHERE pa.post_id = $1
         ORDER BY pa.is_accepted DESC, pa.upvotes DESC, pa.created_at ASC`,
        [Number(id)]
      );

      const isPostAuthor = actor.userId !== null && String(post.author_user_id) === String(actor.userId);
      const canAcceptAnswers = Boolean(isPostAuthor || actor.employeeId || actor.isCollegeAdmin);

      return {
        ...post,
        is_mine: isPostAuthor,
        can_accept_answers: canAcceptAnswers,
        attachments,
        answers: answersRes.rows.map((a: any) => ({
          ...a,
          is_mine: actor.userId !== null && String(a.author_user_id) === String(actor.userId),
        })),
        answers_count: answersRes.rows.length,
        has_accepted_answer: answersRes.rows.some((a: any) => a.is_accepted),
      };
    });
  }

  async createPost(dto: CreatePeerPostDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const authorUserId = await this.requireActorUserIdInTx(query, user);
      const settings = await this.getSettingsInTx(query);

      const scope = dto.scope === 'global' ? 'global' : 'local';
      if (scope === 'global' && !settings.allow_global_posts && !actor.isCollegeAdmin) {
        throw new HttpException(
          {
            title: 'Global Questions Disabled',
            code: 'GLOBAL_POSTS_DISABLED',
            message: 'Posting global questions is currently disabled by institution settings.',
          },
          HttpStatus.FORBIDDEN
        );
      }

      if (dto.course_id) {
        const cCheck = await query(`SELECT id FROM course WHERE id = $1`, [Number(dto.course_id)]);
        if (cCheck.rows.length === 0) {
          throw new HttpException(
            {
              title: 'Invalid Course',
              code: 'COURSE_NOT_FOUND',
              message: `Course '${dto.course_id}' was not found.`,
            },
            HttpStatus.BAD_REQUEST
          );
        }
      }

      const fileIds: number[] = Array.isArray(dto.file_ids)
        ? dto.file_ids.map((id) => Number(id)).filter((n) => !isNaN(n))
        : [];

      const newAttachments = Array.isArray(dto.attachments) ? dto.attachments : [];
      if (newAttachments.length > 0 && actor.roleKind === 'student' && !settings.allow_student_file_attachments) {
        throw new HttpException(
          {
            title: 'File Attachments Disabled',
            code: 'ATTACHMENTS_DISABLED',
            message: 'Student file attachments on peer questions are currently disabled.',
          },
          HttpStatus.FORBIDDEN
        );
      }

      if (fileIds.length + newAttachments.length > settings.max_attachments_per_post) {
        throw new HttpException(
          {
            title: 'Too Many Attachments',
            code: 'MAX_ATTACHMENTS_EXCEEDED',
            message: `At most ${settings.max_attachments_per_post} file attachments can be linked to one question.`,
          },
          HttpStatus.BAD_REQUEST
        );
      }

      for (const att of newAttachments) {
        if (!att?.file_name?.trim()) continue;
        const safeName = att.file_name.trim();
        const fIns = await query(
          `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING id`,
          [
            `peer_learning/attachments/${Date.now()}_${safeName}`,
            safeName,
            att.mime_type || 'application/octet-stream',
            att.size_bytes ?? 1024,
            authorUserId,
          ]
        );
        fileIds.push(Number(fIns.rows[0].id));
      }

      const ins = await query(
        `INSERT INTO peer_post (author_user_id, scope, course_id, title, body, file_ids, is_active)
         VALUES ($1, $2, $3, $4, $5, $6::bigint[], true)
         RETURNING id`,
        [
          authorUserId,
          scope,
          dto.course_id ? Number(dto.course_id) : null,
          dto.title.trim(),
          dto.body.trim(),
          fileIds.length > 0 ? fileIds : null,
        ]
      );
      const postId = Number(ins.rows[0].id);

      await this.writeAuditLogInTx(
        query,
        'peer_learning.peer_post',
        postId,
        'CREATE',
        { title: dto.title.trim(), scope, course_id: dto.course_id || null, attachments_count: fileIds.length },
        authorUserId
      );

      return postId;
    }).then((pid) => this.getPost(String(pid), user));
  }

  async updatePost(id: string, dto: UpdatePeerPostDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const exRes = await query(`SELECT * FROM peer_post WHERE id = $1`, [Number(id)]);
      if (exRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Peer Question Not Found', code: 'POST_NOT_FOUND', message: `Post '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const ex = exRes.rows[0];
      const isAuthor = actor.userId !== null && Number(ex.author_user_id) === actor.userId;
      if (!isAuthor && !actor.isCollegeAdmin) {
        throw new HttpException(
          {
            title: 'Not Question Author',
            code: 'NOT_POST_AUTHOR',
            message: 'You can only edit questions that you authored.',
          },
          HttpStatus.FORBIDDEN
        );
      }

      const settings = await this.getSettingsInTx(query);
      if (dto.scope === 'global' && !settings.allow_global_posts && !actor.isCollegeAdmin) {
        throw new HttpException(
          {
            title: 'Global Questions Disabled',
            code: 'GLOBAL_POSTS_DISABLED',
            message: 'Global questions are currently disabled.',
          },
          HttpStatus.FORBIDDEN
        );
      }

      const nextCourseId =
        dto.course_id !== undefined ? (dto.course_id ? Number(dto.course_id) : null) : ex.course_id;
      const nextFileIds =
        dto.file_ids !== undefined
          ? dto.file_ids.length > 0
            ? dto.file_ids.map((f) => Number(f))
            : null
          : ex.file_ids;

      await query(
        `UPDATE peer_post
         SET title = $1,
             body = $2,
             scope = $3,
             course_id = $4,
             file_ids = $5::bigint[],
             is_active = $6
         WHERE id = $7`,
        [
          dto.title !== undefined ? dto.title.trim() : ex.title,
          dto.body !== undefined ? dto.body.trim() : ex.body,
          dto.scope || ex.scope,
          nextCourseId,
          nextFileIds,
          dto.is_active !== undefined ? Boolean(dto.is_active) : Boolean(ex.is_active),
          Number(id),
        ]
      );

      await this.writeAuditLogInTx(
        query,
        'peer_learning.peer_post',
        Number(id),
        'UPDATE',
        { title: dto.title ?? ex.title, scope: dto.scope ?? ex.scope, is_active: dto.is_active ?? ex.is_active },
        actor.userId
      );

      return Number(id);
    }).then((pid) => this.getPost(String(pid), user));
  }

  async togglePostActive(id: string, dto: TogglePeerPostActiveDto, user?: any) {
    return this.updatePost(id, { is_active: dto.is_active }, user);
  }

  async deletePost(id: string, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const exRes = await query(`SELECT id, title, author_user_id FROM peer_post WHERE id = $1`, [Number(id)]);
      if (exRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Peer Question Not Found', code: 'POST_NOT_FOUND', message: `Post '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const ex = exRes.rows[0];
      const isAuthor = actor.userId !== null && Number(ex.author_user_id) === actor.userId;
      if (!isAuthor && !actor.isCollegeAdmin) {
        throw new HttpException(
          {
            title: 'Not Question Author',
            code: 'NOT_POST_AUTHOR',
            message: 'You can only delete questions that you authored.',
          },
          HttpStatus.FORBIDDEN
        );
      }

      await query(`DELETE FROM peer_post WHERE id = $1`, [Number(id)]);
      await this.writeAuditLogInTx(
        query,
        'peer_learning.peer_post',
        Number(id),
        'DELETE',
        { title: ex.title },
        actor.userId
      );
      return { id: String(id), deleted: true };
    });
  }

  getPostsImportTemplateCsv(): string {
    return [
      'title,body,scope,course_code,is_active',
      '"How does Dijkstra fail on negative edge weights?","Give a 3-vertex counterexample showing why greedy relaxation cannot revisit finalized vertices.",local,,true',
      '"Best practices for reproducible ML experiments across labs?","How do you version datasets, seeds, and hyperparameters in student research projects?",global,,true',
    ].join('\n');
  }

  async exportPostsCsv(q: Record<string, any>, user?: any): Promise<string> {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const { whereSql, params } = this.buildPostFilters(q, actor.userId);
      const rowsRes = await query(
        `SELECT
           pp.id::text,
           pp.title,
           pp.body,
           pp.scope,
           COALESCE(c.code, '') AS course_code,
           COALESCE(c.title, '') AS course_title,
           COALESCE(NULLIF(TRIM(CONCAT(p.first_name, ' ', COALESCE(p.last_name, ''))), ''), u.username) AS author_name,
           pp.is_active,
           (SELECT COUNT(*)::int FROM peer_answer pa WHERE pa.post_id = pp.id) AS answers_count,
           (SELECT EXISTS (SELECT 1 FROM peer_answer pa WHERE pa.post_id = pp.id AND pa.is_accepted = true)) AS has_accepted_answer,
           pp.created_at
         FROM peer_post pp
         JOIN app_user u ON u.id = pp.author_user_id
         LEFT JOIN person p ON p.id = u.person_id
         LEFT JOIN employee e ON e.person_id = u.person_id
         LEFT JOIN student s ON s.person_id = u.person_id
         LEFT JOIN course c ON c.id = pp.course_id
         ${whereSql}
         ORDER BY pp.created_at DESC, pp.id DESC`,
        params
      );

      const header = [
        'id',
        'title',
        'body',
        'scope',
        'course_code',
        'course_title',
        'author_name',
        'is_active',
        'answers_count',
        'has_accepted_answer',
        'created_at',
      ];
      const lines = [header.join(',')];
      for (const r of rowsRes.rows) {
        lines.push(header.map((h) => this.escapeCsv(r[h])).join(','));
      }
      const csv = lines.join('\n');
      await this.recordExportJobInTx(query, 'peer_posts_export', 'csv', q, Buffer.from(csv, 'utf8'), actor.userId);
      return csv;
    });
  }

  async importPostsCsv(dto: PeerLearningImportCsvDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const authorUserId = await this.requireActorUserIdInTx(query, user);
      const { rows } = this.parseCsvWithHeaders(dto.csv);
      const mode = dto.mode || 'upsert';

      const errors: Array<{ row: number; field?: string; message: string }> = [];
      let okRows = 0;

      for (let idx = 0; idx < rows.length; idx++) {
        const rowNum = idx + 2;
        const r = rows[idx];
        const title = (r.title || '').trim();
        const body = (r.body || '').trim();
        const scope = (r.scope || 'local').trim().toLowerCase();
        const courseCode = (r.course_code || '').trim();
        const isActive = (r.is_active || 'true').trim().toLowerCase() !== 'false';

        if (!title) {
          errors.push({ row: rowNum, field: 'title', message: 'Question title is required.' });
          continue;
        }
        if (!body) {
          errors.push({ row: rowNum, field: 'body', message: 'Question body is required.' });
          continue;
        }
        if (!['local', 'global'].includes(scope)) {
          errors.push({
            row: rowNum,
            field: 'scope',
            message: `Invalid scope '${r.scope}'. Must be 'local' or 'global'.`,
          });
          continue;
        }

        let courseId: number | null = null;
        if (courseCode) {
          const cRes = await query(`SELECT id FROM course WHERE LOWER(code) = LOWER($1) LIMIT 1`, [courseCode]);
          if (cRes.rows.length === 0) {
            errors.push({ row: rowNum, field: 'course_code', message: `Course '${courseCode}' not found.` });
            continue;
          }
          courseId = Number(cRes.rows[0].id);
        }

        const existing = await query(
          `SELECT id FROM peer_post WHERE LOWER(title) = LOWER($1) AND scope = $2 LIMIT 1`,
          [title, scope]
        );
        if (existing.rows.length > 0 && mode === 'insert') {
          errors.push({ row: rowNum, field: 'title', message: `Duplicate question '${title}' in ${scope} scope.` });
          continue;
        }

        if (existing.rows.length > 0) {
          await query(
            `UPDATE peer_post SET body = $1, course_id = COALESCE($2, course_id), is_active = $3 WHERE id = $4`,
            [body, courseId, isActive, Number(existing.rows[0].id)]
          );
        } else {
          await query(
            `INSERT INTO peer_post (author_user_id, scope, course_id, title, body, is_active)
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [authorUserId, scope, courseId, title, body, isActive]
          );
        }
        okRows++;
      }

      const importJobId = await this.recordImportJobInTx(
        query,
        'peer_post',
        mode,
        dto.csv,
        rows.length,
        okRows,
        errors,
        authorUserId
      );

      await this.writeAuditLogInTx(
        query,
        'peer_learning.peer_post',
        Number(importJobId),
        'IMPORT',
        { total_rows: rows.length, ok_rows: okRows, error_rows: errors.length },
        authorUserId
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
  // 3. PEER ANSWERS (peer_answer) — POST ANSWERS, MY ANSWERS, UPVOTE & ACCEPT
  // =========================================================================

  private buildAnswerFilters(q: Record<string, any>, actorUserId: number | null) {
    const where: string[] = [];
    const params: any[] = [];

    if (q.post_id && q.post_id !== 'all') {
      params.push(Number(q.post_id));
      where.push(`pa.post_id = $${params.length}`);
    }

    if (q.mine === 'true' || q.mine === true) {
      params.push(actorUserId ?? -1);
      where.push(`pa.author_user_id = $${params.length}`);
    } else if (q.author_user_id && q.author_user_id !== 'all') {
      params.push(Number(q.author_user_id));
      where.push(`pa.author_user_id = $${params.length}`);
    }

    if (q.scope && ['local', 'global'].includes(String(q.scope))) {
      params.push(String(q.scope));
      where.push(`pp.scope = $${params.length}`);
    }

    if (q.is_accepted !== undefined && q.is_accepted !== '' && q.is_accepted !== 'all') {
      params.push(q.is_accepted === 'true' || q.is_accepted === true);
      where.push(`pa.is_accepted = $${params.length}`);
    }

    if (q.search && String(q.search).trim()) {
      params.push(`%${String(q.search).trim()}%`);
      const idx = params.length;
      where.push(`(pa.body ILIKE $${idx} OR pp.title ILIKE $${idx})`);
    }

    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    return { whereSql, params };
  }

  async listAnswers(q: Record<string, any>, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const { page, limit, offset } = this.parsePagination(q);
      const { whereSql, params } = this.buildAnswerFilters(q, actor.userId);

      const countRes = await query(
        `SELECT COUNT(*)::int AS cnt
         FROM peer_answer pa
         JOIN peer_post pp ON pp.id = pa.post_id
         ${whereSql}`,
        params
      );
      const total = countRes.rows[0]?.cnt || 0;

      const sortMap: Record<string, string> = {
        newest: 'pa.created_at DESC, pa.id DESC',
        upvotes: 'pa.upvotes DESC, pa.created_at DESC',
        accepted: 'pa.is_accepted DESC, pa.upvotes DESC, pa.created_at DESC',
      };
      const orderBy = sortMap[String(q.sort || 'newest')] || 'pa.created_at DESC, pa.id DESC';

      const rowsRes = await query(
        `SELECT
           pa.id::text,
           pa.post_id::text,
           pa.author_user_id::text,
           pa.body,
           pa.is_accepted,
           pa.upvotes,
           pa.created_at,
           pp.title AS post_title,
           pp.scope AS post_scope,
           c.code AS course_code,
           COALESCE(NULLIF(TRIM(CONCAT(p.first_name, ' ', COALESCE(p.last_name, ''))), ''), u.username) AS author_name,
           CASE
             WHEN e.id IS NOT NULL THEN 'faculty'
             WHEN s.id IS NOT NULL THEN 'student'
             ELSE 'staff'
           END AS author_role
         FROM peer_answer pa
         JOIN peer_post pp ON pp.id = pa.post_id
         LEFT JOIN course c ON c.id = pp.course_id
         JOIN app_user u ON u.id = pa.author_user_id
         LEFT JOIN person p ON p.id = u.person_id
         LEFT JOIN employee e ON e.person_id = u.person_id
         LEFT JOIN student s ON s.person_id = u.person_id
         ${whereSql}
         ORDER BY ${orderBy}
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      );

      const data = rowsRes.rows.map((r: any) => ({
        ...r,
        is_mine: actor.userId !== null && String(r.author_user_id) === String(actor.userId),
      }));

      return { data, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
    });
  }

  async getAnswer(id: string, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const res = await query(
        `SELECT
           pa.id::text,
           pa.post_id::text,
           pa.author_user_id::text,
           pa.body,
           pa.is_accepted,
           pa.upvotes,
           pa.created_at,
           pp.title AS post_title,
           pp.scope AS post_scope,
           COALESCE(NULLIF(TRIM(CONCAT(p.first_name, ' ', COALESCE(p.last_name, ''))), ''), u.username) AS author_name,
           CASE
             WHEN e.id IS NOT NULL THEN 'faculty'
             WHEN s.id IS NOT NULL THEN 'student'
             ELSE 'staff'
           END AS author_role
         FROM peer_answer pa
         JOIN peer_post pp ON pp.id = pa.post_id
         JOIN app_user u ON u.id = pa.author_user_id
         LEFT JOIN person p ON p.id = u.person_id
         LEFT JOIN employee e ON e.person_id = u.person_id
         LEFT JOIN student s ON s.person_id = u.person_id
         WHERE pa.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Peer Answer Not Found', code: 'ANSWER_NOT_FOUND', message: `Answer '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const row: Record<string, any> = res.rows[0];
      return {
        ...row,
        is_mine: actor.userId !== null && String(row.author_user_id) === String(actor.userId),
      };
    });
  }

  async createAnswer(dto: CreatePeerAnswerDto, user?: any, postIdOverride?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const authorUserId = await this.requireActorUserIdInTx(query, user);
      const targetPostId = postIdOverride ? Number(postIdOverride) : dto.post_id ? Number(dto.post_id) : null;
      if (!targetPostId) {
        throw new HttpException(
          { title: 'Post ID Required', code: 'POST_ID_REQUIRED', message: 'post_id is required to submit an answer.' },
          HttpStatus.BAD_REQUEST
        );
      }

      const postCheck = await query(`SELECT id, is_active FROM peer_post WHERE id = $1`, [targetPostId]);
      if (postCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Peer Question Not Found', code: 'POST_NOT_FOUND', message: `Post '${targetPostId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      if (!postCheck.rows[0].is_active) {
        throw new HttpException(
          {
            title: 'Question Closed',
            code: 'POST_INACTIVE',
            message: 'Cannot post answers to an inactive or closed question.',
          },
          HttpStatus.BAD_REQUEST
        );
      }

      const ins = await query(
        `INSERT INTO peer_answer (post_id, author_user_id, body)
         VALUES ($1, $2, $3)
         RETURNING id`,
        [targetPostId, authorUserId, dto.body.trim()]
      );
      const answerId = Number(ins.rows[0].id);

      await this.writeAuditLogInTx(
        query,
        'peer_learning.peer_answer',
        answerId,
        'CREATE',
        { post_id: targetPostId },
        authorUserId
      );

      return answerId;
    }).then((aid) => this.getAnswer(String(aid), user));
  }

  async updateAnswer(id: string, dto: UpdatePeerAnswerDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const exRes = await query(`SELECT id, author_user_id FROM peer_answer WHERE id = $1`, [Number(id)]);
      if (exRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Peer Answer Not Found', code: 'ANSWER_NOT_FOUND', message: `Answer '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const isAuthor = actor.userId !== null && Number(exRes.rows[0].author_user_id) === actor.userId;
      if (!isAuthor && !actor.isCollegeAdmin) {
        throw new HttpException(
          {
            title: 'Not Answer Author',
            code: 'NOT_ANSWER_AUTHOR',
            message: 'You can only edit answers that you authored.',
          },
          HttpStatus.FORBIDDEN
        );
      }

      await query(`UPDATE peer_answer SET body = $1 WHERE id = $2`, [dto.body.trim(), Number(id)]);
      await this.writeAuditLogInTx(
        query,
        'peer_learning.peer_answer',
        Number(id),
        'UPDATE',
        { updated_body: true },
        actor.userId
      );
      return Number(id);
    }).then((aid) => this.getAnswer(String(aid), user));
  }

  async upvoteAnswer(id: string, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const exRes = await query(`SELECT id, author_user_id, upvotes FROM peer_answer WHERE id = $1`, [Number(id)]);
      if (exRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Peer Answer Not Found', code: 'ANSWER_NOT_FOUND', message: `Answer '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      if (actor.userId !== null && Number(exRes.rows[0].author_user_id) === actor.userId) {
        throw new HttpException(
          {
            title: 'Cannot Upvote Own Answer',
            code: 'CANNOT_UPVOTE_OWN_ANSWER',
            message: 'Authors cannot upvote their own peer answers.',
          },
          HttpStatus.BAD_REQUEST
        );
      }

      await query(`UPDATE peer_answer SET upvotes = upvotes + 1 WHERE id = $1`, [Number(id)]);
      await this.writeAuditLogInTx(
        query,
        'peer_learning.peer_answer',
        Number(id),
        'UPVOTE',
        { previous_upvotes: exRes.rows[0].upvotes },
        actor.userId
      );
      return Number(id);
    }).then((aid) => this.getAnswer(String(aid), user));
  }

  async acceptAnswer(id: string, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const settings = await this.getSettingsInTx(query);

      const exRes = await query(
        `SELECT pa.id, pa.post_id, pa.author_user_id AS answer_author_id, pp.author_user_id AS post_author_id,
                au.person_id AS answer_author_person_id
         FROM peer_answer pa
         JOIN peer_post pp ON pp.id = pa.post_id
         JOIN app_user au ON au.id = pa.author_user_id
         WHERE pa.id = $1`,
        [Number(id)]
      );
      if (exRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Peer Answer Not Found', code: 'ANSWER_NOT_FOUND', message: `Answer '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const row = exRes.rows[0];
      const isPostAuthor = actor.userId !== null && Number(row.post_author_id) === actor.userId;
      const canAccept = Boolean(isPostAuthor || actor.employeeId || actor.isCollegeAdmin);

      if (!canAccept) {
        throw new HttpException(
          {
            title: 'Not Authorized to Accept Answer',
            code: 'CANNOT_ACCEPT_ANSWER',
            message: 'Only the question author, a faculty member, or an administrator can accept an answer.',
          },
          HttpStatus.FORBIDDEN
        );
      }

      await query(`UPDATE peer_answer SET is_accepted = false WHERE post_id = $1`, [Number(row.post_id)]);
      await query(`UPDATE peer_answer SET is_accepted = true WHERE id = $1`, [Number(id)]);

      await this.awardActivityPointsOnceInTx(
        query,
        row.answer_author_person_id ? Number(row.answer_author_person_id) : null,
        'peer_answer',
        Number(id),
        settings.accepted_answer_points
      );

      await this.writeAuditLogInTx(
        query,
        'peer_learning.peer_answer',
        Number(id),
        'ACCEPT_ANSWER',
        { post_id: String(row.post_id) },
        actor.userId
      );

      return Number(id);
    }).then((aid) => this.getAnswer(String(aid), user));
  }

  async deleteAnswer(id: string, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const exRes = await query(`SELECT id, post_id, author_user_id FROM peer_answer WHERE id = $1`, [Number(id)]);
      if (exRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Peer Answer Not Found', code: 'ANSWER_NOT_FOUND', message: `Answer '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const ex = exRes.rows[0];
      const isAuthor = actor.userId !== null && Number(ex.author_user_id) === actor.userId;
      if (!isAuthor && !actor.isCollegeAdmin) {
        throw new HttpException(
          {
            title: 'Not Answer Author',
            code: 'NOT_ANSWER_AUTHOR',
            message: 'You can only delete answers that you authored.',
          },
          HttpStatus.FORBIDDEN
        );
      }

      await query(`DELETE FROM peer_answer WHERE id = $1`, [Number(id)]);
      await this.writeAuditLogInTx(
        query,
        'peer_learning.peer_answer',
        Number(id),
        'DELETE',
        { post_id: String(ex.post_id) },
        actor.userId
      );
      return { id: String(id), deleted: true };
    });
  }

  getAnswersImportTemplateCsv(): string {
    return [
      'post_id,body,is_accepted,upvotes',
      '1,"Use Bellman-Ford when negative edge weights exist so V-1 relaxation passes propagate decreases.",false,2',
    ].join('\n');
  }

  async exportAnswersCsv(q: Record<string, any>, user?: any): Promise<string> {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const { whereSql, params } = this.buildAnswerFilters(q, actor.userId);
      const rowsRes = await query(
        `SELECT
           pa.id::text,
           pa.post_id::text,
           pp.title AS post_title,
           pp.scope AS post_scope,
           COALESCE(NULLIF(TRIM(CONCAT(p.first_name, ' ', COALESCE(p.last_name, ''))), ''), u.username) AS author_name,
           pa.body,
           pa.is_accepted,
           pa.upvotes,
           pa.created_at
         FROM peer_answer pa
         JOIN peer_post pp ON pp.id = pa.post_id
         JOIN app_user u ON u.id = pa.author_user_id
         LEFT JOIN person p ON p.id = u.person_id
         ${whereSql}
         ORDER BY pa.created_at DESC, pa.id DESC`,
        params
      );

      const header = [
        'id',
        'post_id',
        'post_title',
        'post_scope',
        'author_name',
        'body',
        'is_accepted',
        'upvotes',
        'created_at',
      ];
      const lines = [header.join(',')];
      for (const r of rowsRes.rows) {
        lines.push(header.map((h) => this.escapeCsv(r[h])).join(','));
      }
      const csv = lines.join('\n');
      await this.recordExportJobInTx(query, 'peer_answers_export', 'csv', q, Buffer.from(csv, 'utf8'), actor.userId);
      return csv;
    });
  }

  async importAnswersCsv(dto: PeerLearningImportCsvDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const authorUserId = await this.requireActorUserIdInTx(query, user);
      const { rows } = this.parseCsvWithHeaders(dto.csv);
      const mode = dto.mode || 'upsert';

      const errors: Array<{ row: number; field?: string; message: string }> = [];
      let okRows = 0;

      for (let idx = 0; idx < rows.length; idx++) {
        const rowNum = idx + 2;
        const r = rows[idx];
        const postId = Number(r.post_id);
        const body = (r.body || '').trim();
        const isAccepted = (r.is_accepted || 'false').toLowerCase() === 'true';
        const upvotes = Math.max(0, Number(r.upvotes || 0) || 0);

        if (!r.post_id || isNaN(postId)) {
          errors.push({ row: rowNum, field: 'post_id', message: 'Valid numeric post_id is required.' });
          continue;
        }
        if (!body) {
          errors.push({ row: rowNum, field: 'body', message: 'Answer body is required.' });
          continue;
        }

        const pCheck = await query(`SELECT id, is_active FROM peer_post WHERE id = $1`, [postId]);
        if (pCheck.rows.length === 0) {
          errors.push({ row: rowNum, field: 'post_id', message: `Question '${postId}' not found.` });
          continue;
        }

        if (isAccepted) {
          await query(`UPDATE peer_answer SET is_accepted = false WHERE post_id = $1`, [postId]);
        }

        await query(
          `INSERT INTO peer_answer (post_id, author_user_id, body, is_accepted, upvotes)
           VALUES ($1, $2, $3, $4, $5)`,
          [postId, authorUserId, body, isAccepted, upvotes]
        );
        okRows++;
      }

      const importJobId = await this.recordImportJobInTx(
        query,
        'peer_answer',
        mode,
        dto.csv,
        rows.length,
        okRows,
        errors,
        authorUserId
      );

      await this.writeAuditLogInTx(
        query,
        'peer_learning.peer_answer',
        Number(importJobId),
        'IMPORT',
        { total_rows: rows.length, ok_rows: okRows, error_rows: errors.length },
        authorUserId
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
  // 4. PEER TUTORING SESSIONS (peer_session) & ATTENDEES (peer_session_attendee)
  // =========================================================================

  private buildSessionFilters(q: Record<string, any>) {
    const where: string[] = [];
    const params: any[] = [];

    if (q.offering_id && q.offering_id !== 'all') {
      params.push(Number(q.offering_id));
      where.push(`ps.offering_id = $${params.length}`);
    }

    if (q.tutor_student_id && q.tutor_student_id !== 'all') {
      params.push(Number(q.tutor_student_id));
      where.push(`ps.tutor_student_id = $${params.length}`);
    }

    if (q.approval_status === 'approved') {
      where.push(`ps.approved_by IS NOT NULL`);
    } else if (q.approval_status === 'pending') {
      where.push(`ps.approved_by IS NULL`);
    }

    if (q.search && String(q.search).trim()) {
      params.push(`%${String(q.search).trim()}%`);
      const idx = params.length;
      where.push(
        `(ps.topic ILIKE $${idx} OR TRIM(CONCAT(tp.first_name, ' ', COALESCE(tp.last_name, ''))) ILIKE $${idx} OR COALESCE(c.title, '') ILIKE $${idx})`
      );
    }

    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    return { whereSql, params };
  }

  async listSessions(q: Record<string, any>) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const { whereSql, params } = this.buildSessionFilters(q);

      const countRes = await query(
        `SELECT COUNT(*)::int AS cnt
         FROM peer_session ps
         JOIN student st ON st.id = ps.tutor_student_id
         JOIN person tp ON tp.id = st.person_id
         LEFT JOIN course_offering co ON co.id = ps.offering_id
         LEFT JOIN course c ON c.id = co.course_id
         ${whereSql}`,
        params
      );
      const total = countRes.rows[0]?.cnt || 0;

      const rowsRes = await query(
        `SELECT
           ps.id::text,
           ps.offering_id::text,
           ps.tutor_student_id::text,
           ps.topic,
           ps.held_at,
           ps.approved_by::text,
           st.admission_no AS tutor_admission_no,
           TRIM(CONCAT(tp.first_name, ' ', COALESCE(tp.last_name, ''))) AS tutor_name,
           c.code AS course_code,
           c.title AS course_title,
           TRIM(CONCAT(ap.first_name, ' ', COALESCE(ap.last_name, ''))) AS approved_by_name,
           (SELECT COUNT(*)::int FROM peer_session_attendee psa WHERE psa.session_id = ps.id) AS attendees_count,
           (SELECT COALESCE(ROUND(AVG(psa.rating)::numeric, 2), 0)::text FROM peer_session_attendee psa WHERE psa.session_id = ps.id) AS avg_rating
         FROM peer_session ps
         JOIN student st ON st.id = ps.tutor_student_id
         JOIN person tp ON tp.id = st.person_id
         LEFT JOIN course_offering co ON co.id = ps.offering_id
         LEFT JOIN course c ON c.id = co.course_id
         LEFT JOIN employee ae ON ae.id = ps.approved_by
         LEFT JOIN person ap ON ap.id = ae.person_id
         ${whereSql}
         ORDER BY ps.held_at DESC, ps.id DESC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      );

      return { data: rowsRes.rows, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
    });
  }

  async getSession(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT
           ps.id::text,
           ps.offering_id::text,
           ps.tutor_student_id::text,
           ps.topic,
           ps.held_at,
           ps.approved_by::text,
           st.admission_no AS tutor_admission_no,
           TRIM(CONCAT(tp.first_name, ' ', COALESCE(tp.last_name, ''))) AS tutor_name,
           c.code AS course_code,
           c.title AS course_title,
           TRIM(CONCAT(ap.first_name, ' ', COALESCE(ap.last_name, ''))) AS approved_by_name
         FROM peer_session ps
         JOIN student st ON st.id = ps.tutor_student_id
         JOIN person tp ON tp.id = st.person_id
         LEFT JOIN course_offering co ON co.id = ps.offering_id
         LEFT JOIN course c ON c.id = co.course_id
         LEFT JOIN employee ae ON ae.id = ps.approved_by
         LEFT JOIN person ap ON ap.id = ae.person_id
         WHERE ps.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Peer Session Not Found', code: 'SESSION_NOT_FOUND', message: `Session '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      const attendeesRes = await query(
        `SELECT
           psa.session_id::text,
           psa.student_id::text,
           psa.rating,
           st.admission_no,
           TRIM(CONCAT(p.first_name, ' ', COALESCE(p.last_name, ''))) AS student_name
         FROM peer_session_attendee psa
         JOIN student st ON st.id = psa.student_id
         JOIN person p ON p.id = st.person_id
         WHERE psa.session_id = $1
         ORDER BY p.first_name ASC`,
        [Number(id)]
      );

      const wfRes = await query(
        `SELECT wi.id::text, wi.status, wi.current_step, wi.created_at
         FROM workflow_instance wi
         JOIN workflow_definition wd ON wd.id = wi.definition_id
         WHERE wd.entity = 'peer_session' AND wi.entity_id = $1
         ORDER BY wi.id DESC LIMIT 1`,
        [Number(id)]
      );

      return {
        ...res.rows[0],
        attendees: attendeesRes.rows,
        attendees_count: attendeesRes.rows.length,
        workflow: wfRes.rows[0] || null,
      };
    });
  }

  async createSession(dto: CreatePeerSessionDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const tutorId = dto.tutor_student_id ? Number(dto.tutor_student_id) : actor.studentId;
      if (!tutorId) {
        throw new HttpException(
          {
            title: 'Tutor Student Required',
            code: 'TUTOR_STUDENT_REQUIRED',
            message: 'tutor_student_id is required when creating a student-led peer tutoring session.',
          },
          HttpStatus.BAD_REQUEST
        );
      }

      const stCheck = await query(`SELECT id FROM student WHERE id = $1`, [tutorId]);
      if (stCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Student Not Found', code: 'STUDENT_NOT_FOUND', message: `Student '${tutorId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      const ins = await query(
        `INSERT INTO peer_session (offering_id, tutor_student_id, topic, held_at)
         VALUES ($1, $2, $3, $4)
         RETURNING id`,
        [dto.offering_id ? Number(dto.offering_id) : null, tutorId, dto.topic.trim(), dto.held_at]
      );
      const sessionId = Number(ins.rows[0].id);

      const wfDefId = await this.ensurePeerSessionWorkflowDefInTx(query);
      await query(
        `INSERT INTO workflow_instance (definition_id, entity_id, current_step, status)
         VALUES ($1, $2, 1, 'pending')`,
        [wfDefId, sessionId]
      );

      await this.writeAuditLogInTx(
        query,
        'peer_learning.peer_session',
        sessionId,
        'CREATE',
        { topic: dto.topic.trim(), tutor_student_id: String(tutorId) },
        actor.userId
      );

      return sessionId;
    }).then((sid) => this.getSession(String(sid)));
  }

  async updateSession(id: string, dto: UpdatePeerSessionDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const exRes = await query(`SELECT * FROM peer_session WHERE id = $1`, [Number(id)]);
      if (exRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Peer Session Not Found', code: 'SESSION_NOT_FOUND', message: `Session '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const ex = exRes.rows[0];

      await query(
        `UPDATE peer_session
         SET offering_id = $1,
             tutor_student_id = $2,
             topic = $3,
             held_at = $4
         WHERE id = $5`,
        [
          dto.offering_id !== undefined ? (dto.offering_id ? Number(dto.offering_id) : null) : ex.offering_id,
          dto.tutor_student_id ? Number(dto.tutor_student_id) : Number(ex.tutor_student_id),
          dto.topic !== undefined ? dto.topic.trim() : ex.topic,
          dto.held_at || ex.held_at,
          Number(id),
        ]
      );

      await this.writeAuditLogInTx(
        query,
        'peer_learning.peer_session',
        Number(id),
        'UPDATE',
        { topic: dto.topic ?? ex.topic },
        actor.userId
      );

      return Number(id);
    }).then((sid) => this.getSession(String(sid)));
  }

  async approveSession(id: string, dto: ApprovePeerSessionDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const actorUserId = await this.requireActorUserIdInTx(query, user);
      const settings = await this.getSettingsInTx(query);

      const exRes = await query(
        `SELECT ps.id, ps.tutor_student_id, st.person_id AS tutor_person_id
         FROM peer_session ps
         JOIN student st ON st.id = ps.tutor_student_id
         WHERE ps.id = $1`,
        [Number(id)]
      );
      if (exRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Peer Session Not Found', code: 'SESSION_NOT_FOUND', message: `Session '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      const decision = dto.decision || 'approved';
      let approverEmpId: number | null = dto.approved_by
        ? Number(dto.approved_by)
        : actor.employeeId;

      if (decision === 'approved' && !approverEmpId) {
        const empFallback = await query(`SELECT id FROM employee ORDER BY id ASC LIMIT 1`);
        if (empFallback.rows.length === 0) {
          throw new HttpException(
            {
              title: 'Approver Employee Required',
              code: 'APPROVER_EMPLOYEE_REQUIRED',
              message: 'An employee record is required to approve a peer tutoring session.',
            },
            HttpStatus.BAD_REQUEST
          );
        }
        approverEmpId = Number(empFallback.rows[0].id);
      }

      const wfDefId = await this.ensurePeerSessionWorkflowDefInTx(query);
      const wfInstRes = await query(
        `SELECT id FROM workflow_instance WHERE definition_id = $1 AND entity_id = $2 ORDER BY id DESC LIMIT 1`,
        [wfDefId, Number(id)]
      );
      let instanceId: number;
      if (wfInstRes.rows.length > 0) {
        instanceId = Number(wfInstRes.rows[0].id);
        await query(`UPDATE workflow_instance SET status = $1 WHERE id = $2`, [decision, instanceId]);
      } else {
        const insWf = await query(
          `INSERT INTO workflow_instance (definition_id, entity_id, current_step, status)
           VALUES ($1, $2, 1, $3) RETURNING id`,
          [wfDefId, Number(id), decision]
        );
        instanceId = Number(insWf.rows[0].id);
      }

      await query(
        `INSERT INTO workflow_action (instance_id, step, actor_id, decision, remark)
         VALUES ($1, 1, $2, $3, $4)`,
        [instanceId, actorUserId, decision, dto.remark?.trim() || null]
      );

      await query(`UPDATE peer_session SET approved_by = $1 WHERE id = $2`, [
        decision === 'approved' ? approverEmpId : null,
        Number(id),
      ]);

      if (decision === 'approved') {
        await this.awardActivityPointsOnceInTx(
          query,
          exRes.rows[0].tutor_person_id ? Number(exRes.rows[0].tutor_person_id) : null,
          'peer_session',
          Number(id),
          settings.approved_session_points
        );
      }

      await this.writeAuditLogInTx(
        query,
        'peer_learning.peer_session',
        Number(id),
        decision === 'approved' ? 'APPROVE' : 'REJECT',
        { decision, approved_by: approverEmpId, workflow_instance_id: instanceId },
        actorUserId
      );

      return Number(id);
    }).then((sid) => this.getSession(String(sid)));
  }

  async deleteSession(id: string, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const exRes = await query(`SELECT id, topic FROM peer_session WHERE id = $1`, [Number(id)]);
      if (exRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Peer Session Not Found', code: 'SESSION_NOT_FOUND', message: `Session '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      await query(`DELETE FROM peer_session WHERE id = $1`, [Number(id)]);
      await this.writeAuditLogInTx(
        query,
        'peer_learning.peer_session',
        Number(id),
        'DELETE',
        { topic: exRes.rows[0].topic },
        actor.userId
      );
      return { id: String(id), deleted: true };
    });
  }

  getSessionsImportTemplateCsv(): string {
    return [
      'tutor_admission_no,topic,held_at,offering_id',
      'ADM-001,"Peer Study Group: Graph Traversal & Shortest Paths",2026-12-22T10:30:00Z,',
    ].join('\n');
  }

  async exportSessionsCsv(q: Record<string, any>, user?: any): Promise<string> {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const { whereSql, params } = this.buildSessionFilters(q);
      const rowsRes = await query(
        `SELECT
           ps.id::text,
           ps.topic,
           st.admission_no AS tutor_admission_no,
           TRIM(CONCAT(tp.first_name, ' ', COALESCE(tp.last_name, ''))) AS tutor_name,
           COALESCE(c.code, '') AS course_code,
           ps.held_at,
           (ps.approved_by IS NOT NULL) AS is_approved,
           (SELECT COUNT(*)::int FROM peer_session_attendee psa WHERE psa.session_id = ps.id) AS attendees_count,
           (SELECT COALESCE(ROUND(AVG(psa.rating)::numeric, 2), 0)::text FROM peer_session_attendee psa WHERE psa.session_id = ps.id) AS avg_rating
         FROM peer_session ps
         JOIN student st ON st.id = ps.tutor_student_id
         JOIN person tp ON tp.id = st.person_id
         LEFT JOIN course_offering co ON co.id = ps.offering_id
         LEFT JOIN course c ON c.id = co.course_id
         ${whereSql}
         ORDER BY ps.held_at DESC`,
        params
      );

      const header = [
        'id',
        'topic',
        'tutor_admission_no',
        'tutor_name',
        'course_code',
        'held_at',
        'is_approved',
        'attendees_count',
        'avg_rating',
      ];
      const lines = [header.join(',')];
      for (const r of rowsRes.rows) {
        lines.push(header.map((h) => this.escapeCsv(r[h])).join(','));
      }
      const csv = lines.join('\n');
      await this.recordExportJobInTx(query, 'peer_sessions_export', 'csv', q, Buffer.from(csv, 'utf8'), actor.userId);
      return csv;
    });
  }

  async importSessionsCsv(dto: PeerLearningImportCsvDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const { rows } = this.parseCsvWithHeaders(dto.csv);
      const mode = dto.mode || 'upsert';
      const wfDefId = await this.ensurePeerSessionWorkflowDefInTx(query);

      const errors: Array<{ row: number; field?: string; message: string }> = [];
      let okRows = 0;

      for (let idx = 0; idx < rows.length; idx++) {
        const rowNum = idx + 2;
        const r = rows[idx];
        const admNo = (r.tutor_admission_no || '').trim();
        const topic = (r.topic || '').trim();
        const heldAt = (r.held_at || '').trim();

        if (!admNo) {
          errors.push({ row: rowNum, field: 'tutor_admission_no', message: 'tutor_admission_no is required.' });
          continue;
        }
        if (!topic) {
          errors.push({ row: rowNum, field: 'topic', message: 'Session topic is required.' });
          continue;
        }
        if (!heldAt || isNaN(new Date(heldAt).getTime())) {
          errors.push({ row: rowNum, field: 'held_at', message: 'Valid ISO timestamp held_at is required.' });
          continue;
        }

        const stRes = await query(`SELECT id FROM student WHERE LOWER(admission_no) = LOWER($1) LIMIT 1`, [admNo]);
        if (stRes.rows.length === 0) {
          errors.push({ row: rowNum, field: 'tutor_admission_no', message: `Student '${admNo}' not found.` });
          continue;
        }

        const offeringId = r.offering_id && !isNaN(Number(r.offering_id)) ? Number(r.offering_id) : null;
        const ins = await query(
          `INSERT INTO peer_session (offering_id, tutor_student_id, topic, held_at)
           VALUES ($1, $2, $3, $4) RETURNING id`,
          [offeringId, Number(stRes.rows[0].id), topic, heldAt]
        );
        await query(
          `INSERT INTO workflow_instance (definition_id, entity_id, current_step, status)
           VALUES ($1, $2, 1, 'pending')`,
          [wfDefId, Number(ins.rows[0].id)]
        );
        okRows++;
      }

      const importJobId = await this.recordImportJobInTx(
        query,
        'peer_session',
        mode,
        dto.csv,
        rows.length,
        okRows,
        errors,
        actor.userId
      );

      await this.writeAuditLogInTx(
        query,
        'peer_learning.peer_session',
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

  // ----------------- ATTENDEES (peer_session_attendee) -----------------

  async listAttendees(q: Record<string, any>) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const where: string[] = [];
      const params: any[] = [];

      if (q.session_id && q.session_id !== 'all') {
        params.push(Number(q.session_id));
        where.push(`psa.session_id = $${params.length}`);
      }
      if (q.student_id && q.student_id !== 'all') {
        params.push(Number(q.student_id));
        where.push(`psa.student_id = $${params.length}`);
      }
      if (q.search && String(q.search).trim()) {
        params.push(`%${String(q.search).trim()}%`);
        const idx = params.length;
        where.push(
          `(ps.topic ILIKE $${idx} OR TRIM(CONCAT(p.first_name, ' ', COALESCE(p.last_name, ''))) ILIKE $${idx} OR st.admission_no ILIKE $${idx})`
        );
      }

      const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
      const countRes = await query(
        `SELECT COUNT(*)::int AS cnt
         FROM peer_session_attendee psa
         JOIN peer_session ps ON ps.id = psa.session_id
         JOIN student st ON st.id = psa.student_id
         JOIN person p ON p.id = st.person_id
         ${whereSql}`,
        params
      );
      const total = countRes.rows[0]?.cnt || 0;

      const rowsRes = await query(
        `SELECT
           psa.session_id::text,
           psa.student_id::text,
           psa.rating,
           ps.topic AS session_topic,
           ps.held_at,
           st.admission_no,
           TRIM(CONCAT(p.first_name, ' ', COALESCE(p.last_name, ''))) AS student_name
         FROM peer_session_attendee psa
         JOIN peer_session ps ON ps.id = psa.session_id
         JOIN student st ON st.id = psa.student_id
         JOIN person p ON p.id = st.person_id
         ${whereSql}
         ORDER BY ps.held_at DESC, p.first_name ASC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      );

      return { data: rowsRes.rows, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
    });
  }

  async upsertAttendee(dto: UpsertPeerSessionAttendeeDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const sessionId = Number(dto.session_id);
      const studentId = dto.student_id ? Number(dto.student_id) : actor.studentId;
      if (!studentId) {
        throw new HttpException(
          { title: 'Student Required', code: 'STUDENT_REQUIRED', message: 'student_id is required.' },
          HttpStatus.BAD_REQUEST
        );
      }

      const sRes = await query(`SELECT id, tutor_student_id FROM peer_session WHERE id = $1`, [sessionId]);
      if (sRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Peer Session Not Found', code: 'SESSION_NOT_FOUND', message: `Session '${sessionId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      if (Number(sRes.rows[0].tutor_student_id) === studentId) {
        throw new HttpException(
          {
            title: 'Tutor Cannot Be Attendee',
            code: 'TUTOR_CANNOT_BE_ATTENDEE',
            message: 'The peer tutor leading a session cannot register as an attendee of the same session.',
          },
          HttpStatus.BAD_REQUEST
        );
      }

      const stCheck = await query(`SELECT id FROM student WHERE id = $1`, [studentId]);
      if (stCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Student Not Found', code: 'STUDENT_NOT_FOUND', message: `Student '${studentId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      const upserted = await query(
        `INSERT INTO peer_session_attendee (session_id, student_id, rating)
         VALUES ($1, $2, $3)
         ON CONFLICT (session_id, student_id)
         DO UPDATE SET rating = COALESCE(EXCLUDED.rating, peer_session_attendee.rating)
         RETURNING session_id::text, student_id::text, rating`,
        [sessionId, studentId, dto.rating ?? null]
      );

      await this.writeAuditLogInTx(
        query,
        'peer_learning.peer_session_attendee',
        sessionId,
        'UPSERT_ATTENDEE',
        { session_id: String(sessionId), student_id: String(studentId), rating: dto.rating ?? null },
        actor.userId
      );

      return upserted.rows[0];
    });
  }

  async updateAttendeeRating(
    sessionId: string,
    studentId: string,
    dto: UpdatePeerSessionAttendeeRatingDto,
    user?: any
  ) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const upd = await query(
        `UPDATE peer_session_attendee
         SET rating = $1
         WHERE session_id = $2 AND student_id = $3
         RETURNING session_id::text, student_id::text, rating`,
        [dto.rating, Number(sessionId), Number(studentId)]
      );
      if (upd.rows.length === 0) {
        throw new HttpException(
          { title: 'Attendee Not Found', code: 'ATTENDEE_NOT_FOUND', message: 'Attendee record not found.' },
          HttpStatus.NOT_FOUND
        );
      }

      await this.writeAuditLogInTx(
        query,
        'peer_learning.peer_session_attendee',
        Number(sessionId),
        'RATE_SESSION',
        { student_id: studentId, rating: dto.rating },
        actor.userId
      );

      return upd.rows[0];
    });
  }

  async deleteAttendee(sessionId: string, studentId: string, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const del = await query(
        `DELETE FROM peer_session_attendee WHERE session_id = $1 AND student_id = $2`,
        [Number(sessionId), Number(studentId)]
      );
      if (del.rowCount === 0) {
        throw new HttpException(
          { title: 'Attendee Not Found', code: 'ATTENDEE_NOT_FOUND', message: 'Attendee record not found.' },
          HttpStatus.NOT_FOUND
        );
      }

      await this.writeAuditLogInTx(
        query,
        'peer_learning.peer_session_attendee',
        Number(sessionId),
        'DELETE',
        { student_id: studentId },
        actor.userId
      );

      return { session_id: sessionId, student_id: studentId, deleted: true };
    });
  }

  getAttendeesImportTemplateCsv(): string {
    return ['session_id,student_admission_no,rating', '1,ADM-002,5'].join('\n');
  }

  async exportAttendeesCsv(q: Record<string, any>, user?: any): Promise<string> {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const where: string[] = [];
      const params: any[] = [];
      if (q.session_id && q.session_id !== 'all') {
        params.push(Number(q.session_id));
        where.push(`psa.session_id = $${params.length}`);
      }
      const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
      const rowsRes = await query(
        `SELECT
           psa.session_id::text,
           ps.topic AS session_topic,
           st.admission_no AS student_admission_no,
           TRIM(CONCAT(p.first_name, ' ', COALESCE(p.last_name, ''))) AS student_name,
           psa.rating
         FROM peer_session_attendee psa
         JOIN peer_session ps ON ps.id = psa.session_id
         JOIN student st ON st.id = psa.student_id
         JOIN person p ON p.id = st.person_id
         ${whereSql}
         ORDER BY psa.session_id DESC, p.first_name ASC`,
        params
      );

      const header = ['session_id', 'session_topic', 'student_admission_no', 'student_name', 'rating'];
      const lines = [header.join(',')];
      for (const r of rowsRes.rows) {
        lines.push(header.map((h) => this.escapeCsv(r[h])).join(','));
      }
      const csv = lines.join('\n');
      await this.recordExportJobInTx(query, 'peer_attendees_export', 'csv', q, Buffer.from(csv, 'utf8'), actor.userId);
      return csv;
    });
  }

  async importAttendeesCsv(dto: PeerLearningImportCsvDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.resolveActorInTx(query, user);
      const { rows } = this.parseCsvWithHeaders(dto.csv);
      const mode = dto.mode || 'upsert';

      const errors: Array<{ row: number; field?: string; message: string }> = [];
      let okRows = 0;

      for (let idx = 0; idx < rows.length; idx++) {
        const rowNum = idx + 2;
        const r = rows[idx];
        const sessionId = Number(r.session_id);
        const admNo = (r.student_admission_no || '').trim();
        const rating = r.rating !== undefined && r.rating !== '' ? Number(r.rating) : null;

        if (!r.session_id || isNaN(sessionId)) {
          errors.push({ row: rowNum, field: 'session_id', message: 'Valid session_id is required.' });
          continue;
        }
        if (!admNo) {
          errors.push({
            row: rowNum,
            field: 'student_admission_no',
            message: 'student_admission_no is required.',
          });
          continue;
        }
        if (rating !== null && (isNaN(rating) || rating < 1 || rating > 5)) {
          errors.push({ row: rowNum, field: 'rating', message: 'rating must be between 1 and 5.' });
          continue;
        }

        const sRes = await query(`SELECT id, tutor_student_id FROM peer_session WHERE id = $1`, [sessionId]);
        if (sRes.rows.length === 0) {
          errors.push({ row: rowNum, field: 'session_id', message: `Session '${sessionId}' not found.` });
          continue;
        }

        const stRes = await query(`SELECT id FROM student WHERE LOWER(admission_no) = LOWER($1) LIMIT 1`, [admNo]);
        if (stRes.rows.length === 0) {
          errors.push({ row: rowNum, field: 'student_admission_no', message: `Student '${admNo}' not found.` });
          continue;
        }
        const studentId = Number(stRes.rows[0].id);

        if (Number(sRes.rows[0].tutor_student_id) === studentId) {
          errors.push({
            row: rowNum,
            field: 'student_admission_no',
            message: 'Tutor student cannot be registered as an attendee of their own session.',
          });
          continue;
        }

        await query(
          `INSERT INTO peer_session_attendee (session_id, student_id, rating)
           VALUES ($1, $2, $3)
           ON CONFLICT (session_id, student_id)
           DO UPDATE SET rating = COALESCE(EXCLUDED.rating, peer_session_attendee.rating)`,
          [sessionId, studentId, rating]
        );
        okRows++;
      }

      const importJobId = await this.recordImportJobInTx(
        query,
        'peer_session_attendee',
        mode,
        dto.csv,
        rows.length,
        okRows,
        errors,
        actor.userId
      );

      await this.writeAuditLogInTx(
        query,
        'peer_learning.peer_session_attendee',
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
  // 5. SELF-SERVICE WORKSPACE FOR FACULTY APP & STUDENT APP (/my/workspace)
  // =========================================================================

  async getMyWorkspace(user?: any) {
    const [overview, myPosts, myAnswers, sessions, help] = await Promise.all([
      this.getOverview(user),
      this.listPosts({ mine: 'true', is_active: 'all', limit: 50 }, user),
      this.listAnswers({ mine: 'true', limit: 50 }, user),
      this.listSessions({ limit: 25 }),
      this.getHelpGuide(),
    ]);

    return {
      actor: overview.actor,
      kpis: overview.kpis,
      my_summary: overview.my_summary,
      my_posts: myPosts.data,
      my_answers: myAnswers.data,
      sessions: sessions.data,
      lookups: overview.lookups,
      help,
    };
  }
}
