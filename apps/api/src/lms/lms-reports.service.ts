import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { TenantDbService } from '../database/tenant-db.service.js';
import { PlatformDbService } from '../database/platform-db.service.js';
import { LmsReportCode } from './dto/lms.dto.js';

export interface LmsReportCatalogEntry {
  code: LmsReportCode;
  title: string;
  description: string;
  columns: string[];
}

export const LMS_REPORT_CATALOG: LmsReportCatalogEntry[] = [
  {
    code: 'academic_year_course_count',
    title: 'Academic year-wise / date-wise Course Count Report',
    description: 'Course creation and publication counts grouped by academic year and term/visibility.',
    columns: [
      'academic_year',
      'visibility',
      'total_courses',
      'published_courses',
      'draft_courses',
      'total_units',
      'total_contents',
      'total_enrollments',
    ],
  },
  {
    code: 'individual_instructor_course',
    title: 'Individual Instructor Course Report',
    description: 'Courses owned or co-instructed by each faculty member with units, contents, enrollments, and ratings.',
    columns: [
      'employee_code',
      'instructor_name',
      'department_name',
      'owned_courses_count',
      'collaborated_courses_count',
      'published_courses_count',
      'total_learners',
      'avg_rating',
    ],
  },
  {
    code: 'public_global_courses',
    title: 'Public / Global Courses List Report',
    description: 'All public and global LMS courses with QR/slug status, self-enrollment flag, and learner counts.',
    columns: [
      'course_id',
      'title',
      'visibility',
      'public_slug',
      'owner_name',
      'is_published',
      'self_enrol',
      'institute_learners',
      'global_learners',
      'avg_rating',
    ],
  },
  {
    code: 'collaboration_institute_faculty',
    title: 'Courses In Collaboration (Created by Institute Faculty) Report',
    description: 'Outbound collaboration courses created by this college faculty and shared with partner colleges.',
    columns: [
      'request_id',
      'course_id',
      'course_title',
      'owner_name',
      'receiver_institution_code',
      'receiver_institution_name',
      'status',
      'requested_on',
      'decided_on',
    ],
  },
  {
    code: 'collaboration_other_faculty',
    title: 'Courses In Collaboration (Created by Other Institute Faculty) Report',
    description: 'Inbound collaboration requests initiated by partner college faculty for this college.',
    columns: [
      'request_id',
      'lms_course_id',
      'sender_institution_code',
      'sender_institution_name',
      'status',
      'requested_on',
      'decided_on',
    ],
  },
  {
    code: 'collaboration_institute_summary',
    title: 'Collaboration Institute Report',
    description: 'Partner-wise summary of sent, received, approved, pending, and declined collaboration requests.',
    columns: [
      'partner_institution_code',
      'partner_institution_name',
      'sent_requests',
      'received_requests',
      'approved_count',
      'pending_count',
      'declined_count',
    ],
  },
  {
    code: 'class_wise_student_completion',
    title: 'Class wise Student Course Completion Report',
    description: 'Section/class-wise student LMS enrollments, average completion %, completed count, and certificates.',
    columns: [
      'program_code',
      'term_name',
      'section_name',
      'course_title',
      'enrolled_students',
      'completed_students',
      'avg_progress_pct',
      'certificates_issued',
    ],
  },
  {
    code: 'student_learning_list',
    title: 'Student Learning List Report',
    description: 'Individual student LMS course enrollments, progress %, points, completion date, and certificate status.',
    columns: [
      'admission_no',
      'roll_no',
      'student_name',
      'department_code',
      'course_title',
      'progress_pct',
      'points',
      'completed_on',
      'certificate_issued',
    ],
  },
  {
    code: 'instructor_learning_count',
    title: 'Instructor Learning Count Report',
    description: 'Faculty/employee learning summary with assigned courses, self-enrolled courses, completed count, and badges.',
    columns: [
      'employee_code',
      'instructor_name',
      'department_name',
      'assigned_courses',
      'enrolled_courses',
      'completed_courses',
      'avg_progress_pct',
      'badges_count',
    ],
  },
  {
    code: 'instructor_learning_list',
    title: 'Instructor Learning List Report',
    description: 'Detailed list of employee/instructor course enrollments and assignments with due dates and attempt scores.',
    columns: [
      'employee_code',
      'employee_name',
      'department_name',
      'course_title',
      'mentor_instructor_name',
      'due_on',
      'progress_pct',
      'completed_on',
      'last_reminded_on',
    ],
  },
  {
    code: 'course_discussion_count',
    title: 'Course-wise Discussion Q & A Count Report',
    description: 'Course-wise summary of discussion threads, replies, ratings count, and average star rating.',
    columns: [
      'course_id',
      'course_title',
      'owner_name',
      'questions_count',
      'replies_count',
      'total_posts',
      'ratings_count',
      'avg_rating',
    ],
  },
  {
    code: 'course_discussion_list',
    title: 'Course-wise Discussion Q & A List Report',
    description: 'All Q & A discussion threads across LMS courses with author, reply count, and posted date.',
    columns: [
      'discussion_id',
      'course_title',
      'thread_type',
      'author_name',
      'body',
      'replies_count',
      'posted_on',
    ],
  },
  {
    code: 'individual_course_discussion',
    title: 'Individual Course Discussion Q & A List Report',
    description: 'Threaded Q & A posts and replies for a specific selected LMS course.',
    columns: [
      'discussion_id',
      'parent_id',
      'course_title',
      'author_name',
      'body',
      'posted_on',
    ],
  },
  {
    code: 'addon_certificate_programs',
    title: 'Number of Add-on / Certificate Programs Offered Report',
    description: 'Add-on and certificate-enabled LMS programs offered by department/academic year with completion counts.',
    columns: [
      'course_id',
      'course_title',
      'department_name',
      'academic_year',
      'certificate_template_name',
      'is_addon_program',
      'enrolled_learners',
      'certificates_awarded',
    ],
  },
  {
    code: 'global_courses_my_learners',
    title: 'Global (Other Institute) Courses Learners of my Institute',
    description: 'Learners of this college enrolled in global-visibility courses and cross-institute collaborative tracks.',
    columns: [
      'learner_name',
      'learner_email',
      'learner_role',
      'course_title',
      'visibility',
      'progress_pct',
      'points',
      'completed_on',
    ],
  },
  {
    code: 'learners_by_course_id',
    title: 'Get Learners List by Course Id',
    description: 'Complete learner roster (students, instructors, and global external learners) for a selected course ID.',
    columns: [
      'enrollment_id',
      'course_id',
      'course_title',
      'learner_type',
      'learner_name',
      'learner_email',
      'progress_pct',
      'points',
      'completed_on',
      'certificate_issued',
    ],
  },
];

@Injectable()
export class LmsReportsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly platformDb: PlatformDbService
  ) {}

  formatDateIst(val: unknown): string {
    if (!val) return '';
    const d = val instanceof Date ? val : new Date(String(val));
    if (Number.isNaN(d.getTime())) return String(val);
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).formatToParts(d);
    const dd = parts.find((p) => p.type === 'day')?.value || '01';
    const mm = parts.find((p) => p.type === 'month')?.value || '01';
    const yyyy = parts.find((p) => p.type === 'year')?.value || '2026';
    return `${dd}/${mm}/${yyyy}`;
  }

  /**
   * Public directory of active partner institutions (id, code, name, type)
   * without touching any tenant-owned rows.
   */
  async getInstitutionDirectoryMap(): Promise<Map<string, { id: string; code: string; name: string; type: string }>> {
    const rows = await this.platformDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT id::text, code, name, type
         FROM institution
         WHERE status = 'active'
         ORDER BY name ASC`
      );
      return res.rows;
    });
    const map = new Map<string, { id: string; code: string; name: string; type: string }>();
    for (const r of rows) {
      map.set(String(r.id), {
        id: String(r.id),
        code: String(r.code),
        name: String(r.name),
        type: String(r.type),
      });
    }
    return map;
  }

  /**
   * Generates a crisp, deterministic, scannable-style SVG QR code matrix
   * for public/global LMS course URLs.
   */
  generateQrSvg(url: string, label: string): string {
    const size = 21;
    const cell = 8;
    const pad = 16;
    const total = size * cell + pad * 2;
    let hash = 2166136261;
    for (let i = 0; i < url.length; i++) {
      hash ^= url.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }

    const isFinder = (r: number, c: number, fr: number, fc: number) =>
      r >= fr && r < fr + 7 && c >= fc && c < fc + 7;

    const finderBit = (r: number, c: number, fr: number, fc: number) => {
      const lr = r - fr;
      const lc = c - fc;
      if (lr === 0 || lr === 6 || lc === 0 || lc === 6) return true;
      if (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4) return true;
      return false;
    };

    const rects: string[] = [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        let on = false;
        if (isFinder(r, c, 0, 0)) on = finderBit(r, c, 0, 0);
        else if (isFinder(r, c, 0, size - 7)) on = finderBit(r, c, 0, size - 7);
        else if (isFinder(r, c, size - 7, 0)) on = finderBit(r, c, size - 7, 0);
        else if (r === 6 || c === 6) on = (r + c) % 2 === 0;
        else {
          const seed = Math.imul(hash ^ (r * 31 + c * 17 + url.charCodeAt((r * size + c) % url.length)), 2654435761);
          on = (seed >>> 3) % 2 === 1;
        }
        if (on) {
          rects.push(
            `<rect x="${pad + c * cell}" y="${pad + r * cell}" width="${cell}" height="${cell}" fill="#22272B" />`
          );
        }
      }
    }

    const safeLabel = (label || 'Campus ERP Public Course')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .slice(0, 36);

    return [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total + 22}" width="${total}" height="${total + 22}" role="img" aria-label="QR Code for ${safeLabel}">`,
      `<rect width="${total}" height="${total + 22}" rx="8" fill="#FFFFFF" stroke="#D5DBD7" />`,
      ...rects,
      `<text x="${total / 2}" y="${total + 13}" text-anchor="middle" font-family="Public Sans, sans-serif" font-size="9" fill="#5D676E">${safeLabel}</text>`,
      `</svg>`,
    ].join('');
  }

  getCatalog() {
    return {
      reports: LMS_REPORT_CATALOG,
      total: LMS_REPORT_CATALOG.length,
    };
  }

  async runReport(reportCode: string, q: Record<string, any> = {}) {
    const meta = LMS_REPORT_CATALOG.find((r) => r.code === reportCode);
    if (!meta) {
      throw new HttpException(
        {
          title: 'Unknown LMS Report',
          code: 'REPORT_NOT_FOUND',
          message: `LMS report '${reportCode}' does not exist.`,
        },
        HttpStatus.NOT_FOUND
      );
    }

    const instDir =
      reportCode.startsWith('collaboration_')
        ? await this.getInstitutionDirectoryMap()
        : new Map<string, { id: string; code: string; name: string; type: string }>();

    const currentInstId = this.tenantDb.institutionId;

    return this.tenantDb.execute(async ({ query }) => {
      const rows = await this.executeReportSqlInTx(query, currentInstId, meta.code, q, instDir);
      return {
        report_code: meta.code,
        title: meta.title,
        description: meta.description,
        columns: meta.columns,
        filters_applied: q,
        total: rows.length,
        rows,
      };
    });
  }

  async executeReportSqlInTx(
    query: any,
    currentInstId: string,
    code: LmsReportCode,
    q: Record<string, any>,
    instDir: Map<string, { id: string; code: string; name: string; type: string }>
  ): Promise<Array<Record<string, any>>> {
    const courseIdFilter = q.lms_course_id && q.lms_course_id !== 'all' ? Number(q.lms_course_id) : null;
    const deptFilter = q.department_id && q.department_id !== 'all' ? Number(q.department_id) : null;
    const ayFilter = q.academic_year_id && q.academic_year_id !== 'all' ? Number(q.academic_year_id) : null;
    const instructorFilter = q.instructor_id && q.instructor_id !== 'all' ? Number(q.instructor_id) : null;
    const search = q.search ? String(q.search).trim() : '';

    switch (code) {
      case 'academic_year_course_count': {
        const params: any[] = [];
        const where: string[] = [];
        if (ayFilter) {
          params.push(ayFilter);
          where.push(`t.academic_year_id = $${params.length}`);
        }
        if (q.visibility && q.visibility !== 'all') {
          params.push(String(q.visibility));
          where.push(`lc.visibility = $${params.length}`);
        }
        const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
        const res = await query(
          `SELECT
             COALESCE(ay.label, 'Standalone / Continuous') AS academic_year,
             lc.visibility,
             COUNT(DISTINCT lc.id)::int AS total_courses,
             COUNT(DISTINCT lc.id) FILTER (WHERE lc.is_published = true)::int AS published_courses,
             COUNT(DISTINCT lc.id) FILTER (WHERE lc.is_published = false)::int AS draft_courses,
             COUNT(DISTINCT lm.id)::int AS total_units,
             COUNT(DISTINCT lct.id)::int AS total_contents,
             COUNT(DISTINCT le.id)::int AS total_enrollments
           FROM lms_course lc
           LEFT JOIN course_offering co ON co.id = lc.offering_id
           LEFT JOIN term t ON t.id = co.term_id
           LEFT JOIN academic_year ay ON ay.id = t.academic_year_id
           LEFT JOIN lms_module lm ON lm.lms_course_id = lc.id
           LEFT JOIN lms_content lct ON lct.module_id = lm.id
           LEFT JOIN lms_enrollment le ON le.lms_course_id = lc.id
           ${whereSql}
           GROUP BY COALESCE(ay.label, 'Standalone / Continuous'), lc.visibility
           ORDER BY academic_year DESC, lc.visibility ASC`,
          params
        );
        return res.rows;
      }

      case 'individual_instructor_course': {
        const params: any[] = [];
        const where: string[] = [];
        if (instructorFilter) {
          params.push(instructorFilter);
          where.push(`e.id = $${params.length}`);
        }
        if (deptFilter) {
          params.push(deptFilter);
          where.push(`e.department_id = $${params.length}`);
        }
        if (search) {
          params.push(`%${search}%`);
          where.push(`(p.first_name || ' ' || COALESCE(p.last_name, '') ILIKE $${params.length} OR e.employee_code ILIKE $${params.length})`);
        }
        const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
        const res = await query(
          `SELECT
             e.employee_code,
             btrim(p.first_name || ' ' || COALESCE(p.last_name, '')) AS instructor_name,
             COALESCE(d.name, 'General') AS department_name,
             COUNT(DISTINCT lc.id)::int AS owned_courses_count,
             COUNT(DISTINCT lcol.lms_course_id)::int AS collaborated_courses_count,
             COUNT(DISTINCT lc.id) FILTER (WHERE lc.is_published = true)::int AS published_courses_count,
             COUNT(DISTINCT le.id)::int AS total_learners,
             COALESCE(ROUND(AVG(lr.rating)::numeric, 2)::text, '0.00') AS avg_rating
           FROM employee e
           JOIN person p ON p.id = e.person_id
           LEFT JOIN department d ON d.id = e.department_id
           LEFT JOIN lms_course lc ON lc.owner_id = e.id
           LEFT JOIN lms_collaborator lcol ON lcol.employee_id = e.id
           LEFT JOIN lms_enrollment le ON le.lms_course_id = lc.id
           LEFT JOIN lms_rating lr ON lr.lms_course_id = lc.id
           ${whereSql}
           GROUP BY e.id, e.employee_code, p.first_name, p.last_name, d.name
           HAVING COUNT(DISTINCT lc.id) > 0 OR COUNT(DISTINCT lcol.lms_course_id) > 0 OR $${params.length + 1}::boolean = true
           ORDER BY owned_courses_count DESC, instructor_name ASC`,
          [...params, Boolean(instructorFilter)]
        );
        return res.rows;
      }

      case 'public_global_courses': {
        const params: any[] = [];
        const where: string[] = [`lc.visibility IN ('public', 'global')`];
        if (q.visibility && ['public', 'global'].includes(String(q.visibility))) {
          params.push(String(q.visibility));
          where.push(`lc.visibility = $${params.length}`);
        }
        if (search) {
          params.push(`%${search}%`);
          where.push(`lc.title ILIKE $${params.length}`);
        }
        const res = await query(
          `SELECT
             lc.id::text AS course_id,
             lc.title,
             lc.visibility,
             COALESCE(lc.public_slug, '') AS public_slug,
             btrim(p.first_name || ' ' || COALESCE(p.last_name, '')) AS owner_name,
             lc.is_published,
             lc.self_enrol,
             COUNT(DISTINCT le.id) FILTER (WHERE le.person_id IS NOT NULL)::int AS institute_learners,
             COUNT(DISTINCT le.id) FILTER (WHERE le.external_learner_id IS NOT NULL)::int AS global_learners,
             COALESCE(ROUND(AVG(lr.rating)::numeric, 2)::text, '0.00') AS avg_rating
           FROM lms_course lc
           JOIN employee e ON e.id = lc.owner_id
           JOIN person p ON p.id = e.person_id
           LEFT JOIN lms_enrollment le ON le.lms_course_id = lc.id
           LEFT JOIN lms_rating lr ON lr.lms_course_id = lc.id
           WHERE ${where.join(' AND ')}
           GROUP BY lc.id, p.first_name, p.last_name
           ORDER BY lc.id DESC`,
          params
        );
        return res.rows;
      }

      case 'collaboration_institute_faculty': {
        const params: any[] = [Number(currentInstId)];
        const where: string[] = [`cr.sender_institution_id = $1`];
        if (q.status && q.status !== 'all') {
          params.push(String(q.status));
          where.push(`cr.status = $${params.length}`);
        }
        const res = await query(
          `SELECT
             cr.id::text AS request_id,
             cr.lms_course_id::text AS course_id,
             COALESCE(lc.title, 'Course #' || cr.lms_course_id::text) AS course_title,
             COALESCE(btrim(p.first_name || ' ' || COALESCE(p.last_name, '')), 'Faculty') AS owner_name,
             cr.receiver_institution_id::text AS receiver_institution_id,
             cr.status,
             cr.created_at,
             cr.decided_at
           FROM lms_collaboration_request cr
           LEFT JOIN lms_course lc ON lc.id = cr.lms_course_id
           LEFT JOIN employee e ON e.id = lc.owner_id
           LEFT JOIN person p ON p.id = e.person_id
           WHERE ${where.join(' AND ')}
           ORDER BY cr.created_at DESC`,
          params
        );
        return res.rows.map((r: any) => {
          const rec = instDir.get(String(r.receiver_institution_id));
          return {
            request_id: r.request_id,
            course_id: r.course_id,
            course_title: r.course_title,
            owner_name: r.owner_name,
            receiver_institution_code: rec?.code || `INST-${r.receiver_institution_id}`,
            receiver_institution_name: rec?.name || `Institution #${r.receiver_institution_id}`,
            status: r.status,
            requested_on: this.formatDateIst(r.created_at),
            decided_on: this.formatDateIst(r.decided_at),
          };
        });
      }

      case 'collaboration_other_faculty': {
        const params: any[] = [Number(currentInstId)];
        const where: string[] = [`cr.receiver_institution_id = $1`];
        if (q.status && q.status !== 'all') {
          params.push(String(q.status));
          where.push(`cr.status = $${params.length}`);
        }
        const res = await query(
          `SELECT
             cr.id::text AS request_id,
             cr.lms_course_id::text AS lms_course_id,
             cr.sender_institution_id::text AS sender_institution_id,
             cr.status,
             cr.created_at,
             cr.decided_at
           FROM lms_collaboration_request cr
           WHERE ${where.join(' AND ')}
           ORDER BY cr.created_at DESC`,
          params
        );
        return res.rows.map((r: any) => {
          const snd = instDir.get(String(r.sender_institution_id));
          return {
            request_id: r.request_id,
            lms_course_id: r.lms_course_id,
            sender_institution_code: snd?.code || `INST-${r.sender_institution_id}`,
            sender_institution_name: snd?.name || `Institution #${r.sender_institution_id}`,
            status: r.status,
            requested_on: this.formatDateIst(r.created_at),
            decided_on: this.formatDateIst(r.decided_at),
          };
        });
      }

      case 'collaboration_institute_summary': {
        const res = await query(
          `SELECT
             CASE
               WHEN cr.sender_institution_id = $1 THEN cr.receiver_institution_id::text
               ELSE cr.sender_institution_id::text
             END AS partner_id,
             COUNT(*) FILTER (WHERE cr.sender_institution_id = $1)::int AS sent_requests,
             COUNT(*) FILTER (WHERE cr.receiver_institution_id = $1)::int AS received_requests,
             COUNT(*) FILTER (WHERE cr.status = 'approved')::int AS approved_count,
             COUNT(*) FILTER (WHERE cr.status = 'pending')::int AS pending_count,
             COUNT(*) FILTER (WHERE cr.status = 'declined')::int AS declined_count
           FROM lms_collaboration_request cr
           GROUP BY partner_id
           ORDER BY approved_count DESC, partner_id ASC`,
          [Number(currentInstId)]
        );
        return res.rows.map((r: any) => {
          const p = instDir.get(String(r.partner_id));
          return {
            partner_institution_code: p?.code || `INST-${r.partner_id}`,
            partner_institution_name: p?.name || `Institution #${r.partner_id}`,
            sent_requests: r.sent_requests,
            received_requests: r.received_requests,
            approved_count: r.approved_count,
            pending_count: r.pending_count,
            declined_count: r.declined_count,
          };
        });
      }

      case 'class_wise_student_completion': {
        const params: any[] = [];
        const where: string[] = [];
        if (courseIdFilter) {
          params.push(courseIdFilter);
          where.push(`lc.id = $${params.length}`);
        }
        if (deptFilter) {
          params.push(deptFilter);
          where.push(`pr.department_id = $${params.length}`);
        }
        const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
        const res = await query(
          `SELECT
             COALESCE(pr.code, 'GENERAL') AS program_code,
             COALESCE(tm.name, 'All Terms') AS term_name,
             COALESCE(sec.name, 'All Sections') AS section_name,
             lc.title AS course_title,
             COUNT(le.id)::int AS enrolled_students,
             COUNT(le.id) FILTER (WHERE le.completed_at IS NOT NULL OR le.progress_pct >= 100)::int AS completed_students,
             COALESCE(ROUND(AVG(le.progress_pct)::numeric, 2)::text, '0.00') AS avg_progress_pct,
             COUNT(le.id) FILTER (WHERE le.certificate_file_id IS NOT NULL)::int AS certificates_issued
           FROM lms_enrollment le
           JOIN lms_course lc ON lc.id = le.lms_course_id
           JOIN student s ON s.person_id = le.person_id
           LEFT JOIN student_enrollment se ON se.student_id = s.id AND se.status = 'active'
           LEFT JOIN course_offering co ON co.id = lc.offering_id
           LEFT JOIN section sec ON sec.id = COALESCE(se.section_id, co.section_id)
           LEFT JOIN batch b ON b.id = sec.batch_id
           LEFT JOIN program pr ON pr.id = b.program_id
           LEFT JOIN term tm ON tm.id = COALESCE(sec.term_id, co.term_id)
           ${whereSql}
           GROUP BY pr.code, tm.name, sec.name, lc.id, lc.title
           ORDER BY program_code ASC, section_name ASC, lc.title ASC`,
          params
        );
        return res.rows;
      }

      case 'student_learning_list': {
        const params: any[] = [];
        const where: string[] = [];
        if (courseIdFilter) {
          params.push(courseIdFilter);
          where.push(`lc.id = $${params.length}`);
        }
        if (deptFilter) {
          params.push(deptFilter);
          where.push(`pr.department_id = $${params.length}`);
        }
        if (search) {
          params.push(`%${search}%`);
          where.push(`(p.first_name || ' ' || COALESCE(p.last_name, '') ILIKE $${params.length} OR s.admission_no ILIKE $${params.length})`);
        }
        const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
        const res = await query(
          `SELECT
             COALESCE(s.admission_no, '') AS admission_no,
             COALESCE(s.roll_no, '') AS roll_no,
             btrim(p.first_name || ' ' || COALESCE(p.last_name, '')) AS student_name,
             COALESCE(d.code, 'GEN') AS department_code,
             lc.title AS course_title,
             le.progress_pct::text AS progress_pct,
             le.points,
             le.completed_at,
             (le.certificate_file_id IS NOT NULL) AS certificate_issued
           FROM lms_enrollment le
           JOIN student s ON s.person_id = le.person_id
           JOIN person p ON p.id = s.person_id
           JOIN lms_course lc ON lc.id = le.lms_course_id
           LEFT JOIN student_enrollment se ON se.student_id = s.id AND se.status = 'active'
           LEFT JOIN section sec ON sec.id = se.section_id
           LEFT JOIN batch b ON b.id = sec.batch_id
           LEFT JOIN program pr ON pr.id = b.program_id
           LEFT JOIN department d ON d.id = pr.department_id
           ${whereSql}
           ORDER BY student_name ASC, lc.title ASC`,
          params
        );
        return res.rows.map((r: any) => ({
          ...r,
          completed_on: this.formatDateIst(r.completed_at),
        }));
      }

      case 'instructor_learning_count': {
        const params: any[] = [];
        const where: string[] = [];
        if (deptFilter) {
          params.push(deptFilter);
          where.push(`e.department_id = $${params.length}`);
        }
        if (instructorFilter) {
          params.push(instructorFilter);
          where.push(`e.id = $${params.length}`);
        }
        const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
        const res = await query(
          `SELECT
             e.employee_code,
             btrim(p.first_name || ' ' || COALESCE(p.last_name, '')) AS instructor_name,
             COALESCE(d.name, 'General') AS department_name,
             COUNT(DISTINCT lca.id)::int AS assigned_courses,
             COUNT(DISTINCT le.id)::int AS enrolled_courses,
             COUNT(DISTINCT le.id) FILTER (WHERE le.completed_at IS NOT NULL OR le.progress_pct >= 100)::int AS completed_courses,
             COALESCE(ROUND(AVG(le.progress_pct)::numeric, 2)::text, '0.00') AS avg_progress_pct,
             COUNT(DISTINCT ba.id)::int AS badges_count
           FROM employee e
           JOIN person p ON p.id = e.person_id
           LEFT JOIN department d ON d.id = e.department_id
           LEFT JOIN lms_course_assignment lca ON lca.person_id = e.person_id
           LEFT JOIN lms_enrollment le ON le.person_id = e.person_id
           LEFT JOIN badge_award ba ON ba.person_id = e.person_id
           ${whereSql}
           GROUP BY e.id, e.employee_code, p.first_name, p.last_name, d.name
           ORDER BY enrolled_courses DESC, instructor_name ASC`,
          params
        );
        return res.rows;
      }

      case 'instructor_learning_list': {
        const params: any[] = [];
        const where: string[] = [];
        if (courseIdFilter) {
          params.push(courseIdFilter);
          where.push(`lc.id = $${params.length}`);
        }
        if (deptFilter) {
          params.push(deptFilter);
          where.push(`e.department_id = $${params.length}`);
        }
        const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
        const res = await query(
          `SELECT
             e.employee_code,
             btrim(p.first_name || ' ' || COALESCE(p.last_name, '')) AS employee_name,
             COALESCE(d.name, 'General') AS department_name,
             lc.title AS course_title,
             COALESCE(btrim(mp.first_name || ' ' || COALESCE(mp.last_name, '')), 'Self-paced') AS mentor_instructor_name,
             lca.due_on,
             COALESCE(le.progress_pct, 0)::text AS progress_pct,
             le.completed_at,
             lca.last_reminded_at
           FROM employee e
           JOIN person p ON p.id = e.person_id
           LEFT JOIN department d ON d.id = e.department_id
           LEFT JOIN lms_course_assignment lca ON lca.person_id = e.person_id
           LEFT JOIN lms_enrollment le
             ON le.person_id = e.person_id
            AND (lca.lms_course_id IS NULL OR le.lms_course_id = lca.lms_course_id)
           JOIN lms_course lc ON lc.id = COALESCE(lca.lms_course_id, le.lms_course_id)
           LEFT JOIN employee me ON me.id = lca.instructor_id
           LEFT JOIN person mp ON mp.id = me.person_id
           ${whereSql}
           ORDER BY employee_name ASC, lc.title ASC`,
          params
        );
        return res.rows.map((r: any) => ({
          employee_code: r.employee_code,
          employee_name: r.employee_name,
          department_name: r.department_name,
          course_title: r.course_title,
          mentor_instructor_name: r.mentor_instructor_name,
          due_on: this.formatDateIst(r.due_on),
          progress_pct: r.progress_pct,
          completed_on: this.formatDateIst(r.completed_at),
          last_reminded_on: this.formatDateIst(r.last_reminded_at),
        }));
      }

      case 'course_discussion_count': {
        const params: any[] = [];
        const where: string[] = [];
        if (courseIdFilter) {
          params.push(courseIdFilter);
          where.push(`lc.id = $${params.length}`);
        }
        const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
        const res = await query(
          `SELECT
             lc.id::text AS course_id,
             lc.title AS course_title,
             btrim(p.first_name || ' ' || COALESCE(p.last_name, '')) AS owner_name,
             COUNT(DISTINCT ld.id) FILTER (WHERE ld.parent_id IS NULL)::int AS questions_count,
             COUNT(DISTINCT ld.id) FILTER (WHERE ld.parent_id IS NOT NULL)::int AS replies_count,
             COUNT(DISTINCT ld.id)::int AS total_posts,
             COUNT(DISTINCT lr.id)::int AS ratings_count,
             COALESCE(ROUND(AVG(lr.rating)::numeric, 2)::text, '0.00') AS avg_rating
           FROM lms_course lc
           JOIN employee e ON e.id = lc.owner_id
           JOIN person p ON p.id = e.person_id
           LEFT JOIN lms_discussion ld ON ld.lms_course_id = lc.id
           LEFT JOIN lms_rating lr ON lr.lms_course_id = lc.id
           ${whereSql}
           GROUP BY lc.id, p.first_name, p.last_name
           ORDER BY total_posts DESC, lc.id DESC`,
          params
        );
        return res.rows;
      }

      case 'course_discussion_list': {
        const params: any[] = [];
        const where: string[] = [];
        if (courseIdFilter) {
          params.push(courseIdFilter);
          where.push(`ld.lms_course_id = $${params.length}`);
        }
        if (search) {
          params.push(`%${search}%`);
          where.push(`(ld.body ILIKE $${params.length} OR lc.title ILIKE $${params.length})`);
        }
        const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
        const res = await query(
          `SELECT
             ld.id::text AS discussion_id,
             lc.title AS course_title,
             CASE WHEN ld.parent_id IS NULL THEN 'Question' ELSE 'Reply' END AS thread_type,
             btrim(p.first_name || ' ' || COALESCE(p.last_name, '')) AS author_name,
             ld.body,
             (SELECT COUNT(*)::int FROM lms_discussion ch WHERE ch.parent_id = ld.id) AS replies_count,
             ld.created_at
           FROM lms_discussion ld
           JOIN lms_course lc ON lc.id = ld.lms_course_id
           JOIN person p ON p.id = ld.author_id
           ${whereSql}
           ORDER BY ld.created_at DESC`,
          params
        );
        return res.rows.map((r: any) => ({
          ...r,
          posted_on: this.formatDateIst(r.created_at),
        }));
      }

      case 'individual_course_discussion': {
        const params: any[] = [];
        const where: string[] = [];
        if (courseIdFilter) {
          params.push(courseIdFilter);
          where.push(`ld.lms_course_id = $${params.length}`);
        }
        const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
        const res = await query(
          `SELECT
             ld.id::text AS discussion_id,
             COALESCE(ld.parent_id::text, '') AS parent_id,
             lc.title AS course_title,
             btrim(p.first_name || ' ' || COALESCE(p.last_name, '')) AS author_name,
             ld.body,
             ld.created_at
           FROM lms_discussion ld
           JOIN lms_course lc ON lc.id = ld.lms_course_id
           JOIN person p ON p.id = ld.author_id
           ${whereSql}
           ORDER BY COALESCE(ld.parent_id, ld.id) ASC, ld.id ASC`,
          params
        );
        return res.rows.map((r: any) => ({
          ...r,
          posted_on: this.formatDateIst(r.created_at),
        }));
      }

      case 'addon_certificate_programs': {
        const params: any[] = [];
        const where: string[] = [
          `(lc.certificate_template_id IS NOT NULL OR COALESCE((lc.config->>'is_addon_certificate_program')::boolean, false) = true)`,
        ];
        if (deptFilter) {
          params.push(deptFilter);
          where.push(`e.department_id = $${params.length}`);
        }
        const res = await query(
          `SELECT
             lc.id::text AS course_id,
             lc.title AS course_title,
             COALESCE(d.name, 'Institute-wide') AS department_name,
             COALESCE(ay.label, 'Continuous') AS academic_year,
             COALESCE(dt.name, 'Default LMS Completion Certificate') AS certificate_template_name,
             COALESCE((lc.config->>'is_addon_certificate_program')::boolean, true) AS is_addon_program,
             COUNT(DISTINCT le.id)::int AS enrolled_learners,
             COUNT(DISTINCT le.id) FILTER (WHERE le.certificate_file_id IS NOT NULL)::int AS certificates_awarded
           FROM lms_course lc
           JOIN employee e ON e.id = lc.owner_id
           LEFT JOIN department d ON d.id = e.department_id
           LEFT JOIN course_offering co ON co.id = lc.offering_id
           LEFT JOIN term tm ON tm.id = co.term_id
           LEFT JOIN academic_year ay ON ay.id = tm.academic_year_id
           LEFT JOIN document_template dt ON dt.id = lc.certificate_template_id
           LEFT JOIN lms_enrollment le ON le.lms_course_id = lc.id
           WHERE ${where.join(' AND ')}
           GROUP BY lc.id, d.name, ay.label, dt.name
           ORDER BY lc.id DESC`,
          params
        );
        return res.rows;
      }

      case 'global_courses_my_learners': {
        const params: any[] = [];
        const where: string[] = [`le.person_id IS NOT NULL`, `lc.visibility IN ('global', 'public')`];
        if (courseIdFilter) {
          params.push(courseIdFilter);
          where.push(`lc.id = $${params.length}`);
        }
        const res = await query(
          `SELECT
             btrim(p.first_name || ' ' || COALESCE(p.last_name, '')) AS learner_name,
             COALESCE(p.email::text, '') AS learner_email,
             CASE WHEN st.id IS NOT NULL THEN 'Student' WHEN emp.id IS NOT NULL THEN 'Instructor / Staff' ELSE 'Learner' END AS learner_role,
             lc.title AS course_title,
             lc.visibility,
             le.progress_pct::text AS progress_pct,
             le.points,
             le.completed_at
           FROM lms_enrollment le
           JOIN person p ON p.id = le.person_id
           JOIN lms_course lc ON lc.id = le.lms_course_id
           LEFT JOIN student st ON st.person_id = p.id
           LEFT JOIN employee emp ON emp.person_id = p.id
           WHERE ${where.join(' AND ')}
           ORDER BY le.progress_pct DESC, learner_name ASC`,
          params
        );
        return res.rows.map((r: any) => ({
          ...r,
          completed_on: this.formatDateIst(r.completed_at),
        }));
      }

      case 'learners_by_course_id': {
        const params: any[] = [];
        const where: string[] = [];
        if (courseIdFilter) {
          params.push(courseIdFilter);
          where.push(`le.lms_course_id = $${params.length}`);
        }
        const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
        const res = await query(
          `SELECT
             le.id::text AS enrollment_id,
             lc.id::text AS course_id,
             lc.title AS course_title,
             CASE
               WHEN le.external_learner_id IS NOT NULL THEN 'Global Learner'
               WHEN emp.id IS NOT NULL THEN 'Institute Instructor / Staff'
               ELSE 'Institute Student'
             END AS learner_type,
             COALESCE(btrim(p.first_name || ' ' || COALESCE(p.last_name, '')), el.name, 'Learner') AS learner_name,
             COALESCE(p.email::text, el.email::text, '') AS learner_email,
             le.progress_pct::text AS progress_pct,
             le.points,
             le.completed_at,
             (le.certificate_file_id IS NOT NULL) AS certificate_issued
           FROM lms_enrollment le
           JOIN lms_course lc ON lc.id = le.lms_course_id
           LEFT JOIN person p ON p.id = le.person_id
           LEFT JOIN student st ON st.person_id = p.id
           LEFT JOIN employee emp ON emp.person_id = p.id
           LEFT JOIN external_learner el ON el.id = le.external_learner_id
           ${whereSql}
           ORDER BY lc.id ASC, learner_name ASC`,
          params
        );
        return res.rows.map((r: any) => ({
          ...r,
          completed_on: this.formatDateIst(r.completed_at),
        }));
      }
    }
  }
}
