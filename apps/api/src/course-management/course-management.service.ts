import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { TenantDbService } from '../database/tenant-db.service.js';
import {
  COURSE_KINDS,
  COURSE_TYPES,
  FACULTY_ROLES,
  ATTEMPT_TYPES,
  CreateCourseDto,
  UpdateCourseDto,
  SetExperientialTagDto,
  CreateCourseOfferingDto,
  UpdateCourseOfferingDto,
  CopyPreviousYearCoursesDto,
  CreateCurriculumCourseDto,
  UpdateCurriculumCourseDto,
  CreateCourseGroupDto,
  UpdateCourseGroupDto,
  CreateCourseGroupItemDto,
  UpdateCourseGroupItemDto,
  CreateOfferingBatchDto,
  UpdateOfferingBatchDto,
  CreateOfferingBatchMemberDto,
  UpdateOfferingBatchMemberDto,
  CreateCourseRegistrationDto,
  UpdateCourseRegistrationDto,
  CreateOfferingFacultyDto,
  UpdateOfferingFacultyDto,
  ImportFacultyAssignmentCsvDto,
  CreateSkillDto,
  UpdateSkillDto,
  CreateCourseSkillDto,
  UpdateCourseSkillDto,
  UpsertCustomCourseTypeDto,
  UpsertCourseManagementTemplateDto,
  PrintCourseManagementReportDto,
} from './dto/course-management.dto.js';

@Injectable()
export class CourseManagementService {
  constructor(private readonly tenantDb: TenantDbService) {}

  // =========================================================================
  // HELPERS: DECIMAL CREDITS, IST DATES, CSV, PERCENTAGES & PDF
  // =========================================================================

  /**
   * Business Rule 1: Credits allow one decimal (e.g. 1.5, 3, 4.0).
   * Rejects negative values, >999.9, non-numeric values, or more than 1 decimal place (e.g. 1.25).
   */
  validateAndNormalizeCredits(raw: number | string): string {
    const str = String(raw ?? '').trim();
    if (!/^\d{1,3}(\.\d)?$/.test(str)) {
      throw new HttpException(
        {
          title: 'Invalid Course Credits',
          code: 'INVALID_COURSE_CREDITS',
          message:
            'Course credits must be a non-negative number between 0 and 999.9 with at most one decimal place (for example 1.5).',
        },
        HttpStatus.BAD_REQUEST
      );
    }
    const [whole, dec] = str.split('.');
    return `${Number(whole)}.${dec ?? '0'}`;
  }

  formatPct(numerator: number, denominator: number): string {
    if (!denominator || denominator <= 0) return '0.00';
    const scaled = Math.round((numerator * 10000) / denominator);
    const whole = Math.floor(scaled / 100);
    const frac = String(scaled % 100).padStart(2, '0');
    return `${whole}.${frac}`;
  }

  formatIsoDate(val: unknown): string | null {
    if (!val) return null;
    if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val)) return val;
    const d = val instanceof Date ? val : new Date(String(val));
    if (Number.isNaN(d.getTime())) return null;
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d);
    return parts;
  }

  formatIstDate(val: unknown): string | null {
    if (!val) return null;
    if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val)) {
      const [y, m, d] = val.split('-');
      return `${d}/${m}/${y}`;
    }
    const dt = val instanceof Date ? val : new Date(String(val));
    if (Number.isNaN(dt.getTime())) return null;
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(dt);
  }

  formatIstDateTime(val: unknown): string | null {
    if (!val) return null;
    const dt = val instanceof Date ? val : new Date(String(val));
    if (Number.isNaN(dt.getTime())) return null;
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(dt);
  }

  escapeCsv(val: unknown): string {
    const s = val === null || val === undefined ? '' : String(val);
    if (/[",\n\r]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  }

  parseCsvRows(csvRaw: string): Array<Record<string, string>> {
    const lines = (csvRaw || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (lines.length < 2) return [];

    const parseLine = (line: string): string[] => {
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

    const headers = parseLine(lines[0]).map((h) => h.toLowerCase().trim());
    const rows: Array<Record<string, string>> = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = parseLine(lines[i]);
      const obj: Record<string, string> = {};
      headers.forEach((h, idx) => {
        obj[h] = cols[idx] ?? '';
      });
      rows.push(obj);
    }
    return rows;
  }

  private parsePagination(q: Record<string, any>) {
    const page = Math.max(1, Number(q.page) || 1);
    const limit = Math.min(200, Math.max(1, Number(q.limit) || 50));
    const offset = (page - 1) * limit;
    return { page, limit, offset };
  }

  private interpolate(template: string, vars: Record<string, string>): string {
    return (template || '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key) => vars[key] ?? '');
  }

  private buildValidPdfBuffer(renderedHtml: string, orientation = 'portrait'): Buffer {
    const plainText = (renderedHtml || '')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 1800)
      .replace(/[()\\]/g, '');

    const streamContent = `BT /F1 10 Tf 36 760 Td (${plainText || 'Campus ERP Course Management Report'}) Tj ET`;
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

  private async recordExportJobInTx(
    query: any,
    reportCode: string,
    format: 'csv' | 'pdf',
    filters: Record<string, any>,
    payloadBytes: Buffer,
    userId?: string | number
  ) {
    const ext = format === 'pdf' ? 'pdf' : 'csv';
    const mime = format === 'pdf' ? 'application/pdf' : 'text/csv';
    const fileName = `${reportCode}_${Date.now()}.${ext}`;
    const storageKey = `exports/course_management/${fileName}`;
    const uid = userId ? Number(userId) : null;

    const fileRes = await query(
      `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [storageKey, fileName, mime, payloadBytes.byteLength, uid]
    );
    const fileId = String(fileRes.rows[0].id);

    const jobRes = await query(
      `INSERT INTO export_job (module_code, report_code, format, filters, status, file_id, created_by)
       VALUES ('course_management', $1, $2, $3::jsonb, 'done', $4, $5)
       RETURNING id`,
      [reportCode, format, JSON.stringify(filters || {}), Number(fileId), uid]
    );
    return { jobId: String(jobRes.rows[0].id), fileId, fileName };
  }

  private async ensureTenantRecord(query: any, table: string, id: string | number, code: string, label: string) {
    const res = await query(`SELECT id FROM ${table} WHERE id = $1`, [Number(id)]);
    if (res.rows.length === 0) {
      throw new HttpException(
        { title: `${label} Not Found`, code, message: `${label} '${id}' was not found in this institution.` },
        HttpStatus.NOT_FOUND
      );
    }
    return res.rows[0];
  }

  // =========================================================================
  // 1. COURSE MANAGEMENT OVERVIEW & REFERENCE LOOKUPS
  // =========================================================================

  async getOverview(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const ayId = q.academic_year_id ? Number(q.academic_year_id) : null;
      const termId = q.term_id ? Number(q.term_id) : null;
      const deptId = q.department_id ? Number(q.department_id) : null;
      const progId = q.program_id ? Number(q.program_id) : null;
      const sectionId = q.section_id ? Number(q.section_id) : null;

      const ayRes = await query(
        `SELECT id::text, label, starts_on, ends_on, is_current FROM academic_year ORDER BY starts_on DESC, id DESC`
      );
      const termsRes = await query(
        `SELECT t.id::text, t.academic_year_id::text, ay.label AS academic_year_label, t.name, t.seq, t.starts_on, t.ends_on
         FROM term t
         JOIN academic_year ay ON ay.id = t.academic_year_id
         ORDER BY ay.starts_on DESC, t.seq ASC, t.id ASC`
      );
      const deptsRes = await query(
        `SELECT id::text, code, name, kind FROM department WHERE is_active = true ORDER BY name ASC`
      );
      const progsRes = await query(
        `SELECT p.id::text, p.department_id::text, d.code AS department_code, d.name AS department_name,
                p.code, p.name, p.level, p.duration_terms
         FROM program p
         JOIN department d ON d.id = p.department_id
         WHERE p.is_active = true
         ORDER BY p.name ASC`
      );
      const sectionsRes = await query(
        `SELECT s.id::text, s.name, s.term_id::text, t.name AS term_name, t.seq AS term_seq,
                t.academic_year_id::text, ay.label AS academic_year_label,
                b.id::text AS batch_id, b.start_year, b.end_year,
                p.id::text AS program_id, p.code AS program_code, p.name AS program_name,
                p.department_id::text
         FROM section s
         JOIN term t ON t.id = s.term_id
         JOIN academic_year ay ON ay.id = t.academic_year_id
         JOIN batch b ON b.id = s.batch_id
         JOIN program p ON p.id = b.program_id
         WHERE s.is_active = true
         ORDER BY ay.starts_on DESC, p.code ASC, t.seq ASC, s.name ASC`
      );
      const employeesRes = await query(
        `SELECT e.id::text, e.employee_code, e.designation, e.staff_type, e.department_id::text,
                d.code AS department_code, p.first_name, p.last_name, p.email
         FROM employee e
         JOIN person p ON p.id = e.person_id
         LEFT JOIN department d ON d.id = e.department_id
         WHERE e.left_on IS NULL
         ORDER BY p.first_name ASC, p.last_name ASC`
      );
      const studentsRes = await query(
        `SELECT st.id::text, st.admission_no, st.roll_no, st.enrollment_no,
                p.first_name, p.last_name, p.email
         FROM student st
         JOIN person p ON p.id = st.person_id
         WHERE st.status = 'active'
         ORDER BY st.roll_no NULLS LAST, st.admission_no ASC
         LIMIT 300`
      );
      const customTypesRes = await query(
        `SELECT id::text, code, label, sort_order, is_active
         FROM lookup_value
         WHERE list_code = 'course_type' AND is_active = true
         ORDER BY sort_order ASC, label ASC`
      );
      const skillsRes = await query(`SELECT id::text, name, category FROM skill ORDER BY name ASC`);
      const templatesRes = await query(
        `SELECT id::text, name, orientation, layout, body_html, parameters, is_default
         FROM document_template
         WHERE module_code = 'course_management' AND is_active = true
         ORDER BY is_default DESC, id ASC`
      );
      const courseCountsRes = await query(
        `SELECT
           COUNT(*)::int AS total_courses,
           COUNT(*) FILTER (WHERE c.is_active = true)::int AS active_courses,
           COUNT(*) FILTER (WHERE c.course_kind = 'theory' AND c.is_elective = false AND c.is_active = true)::int AS theory_regular_courses,
           COUNT(*) FILTER (WHERE c.course_kind = 'theory' AND c.is_elective = true AND c.is_active = true)::int AS theory_elective_courses,
           COUNT(*) FILTER (WHERE c.course_kind = 'practical' AND c.is_elective = false AND c.is_active = true)::int AS practical_regular_courses,
           COUNT(*) FILTER (WHERE c.course_kind = 'practical' AND c.is_elective = true AND c.is_active = true)::int AS practical_elective_courses,
           COUNT(*) FILTER (WHERE c.is_experiential = true AND c.is_active = true)::int AS experiential_courses
         FROM course c
         WHERE ($1::bigint IS NULL OR c.department_id = $1)
           AND ($2::bigint IS NULL OR EXISTS (
             SELECT 1 FROM curriculum_course cc WHERE cc.course_id = c.id AND cc.program_id = $2
           ))`,
        [deptId, progId]
      );
      const offeringCountsRes = await query(
        `SELECT
           COUNT(DISTINCT co.id)::int AS total_offerings,
           COUNT(DISTINCT co.id) FILTER (WHERE EXISTS (
             SELECT 1 FROM offering_faculty ofa WHERE ofa.offering_id = co.id
           ))::int AS offerings_with_faculty,
           COUNT(DISTINCT co.id) FILTER (WHERE NOT EXISTS (
             SELECT 1 FROM offering_faculty ofa WHERE ofa.offering_id = co.id
           ))::int AS offerings_without_faculty,
           (SELECT COUNT(*)::int FROM course_group cg
            LEFT JOIN term gt ON gt.id = cg.term_id
            WHERE ($1::bigint IS NULL OR gt.academic_year_id = $1)
              AND ($2::bigint IS NULL OR cg.term_id = $2)
              AND ($3::bigint IS NULL OR cg.section_id = $3)) AS elective_groups_count,
           (SELECT COUNT(*)::int FROM offering_batch ob
            JOIN course_offering o2 ON o2.id = ob.offering_id
            JOIN term t2 ON t2.id = o2.term_id
            WHERE ($1::bigint IS NULL OR t2.academic_year_id = $1)
              AND ($2::bigint IS NULL OR o2.term_id = $2)
              AND ($3::bigint IS NULL OR o2.section_id = $3)) AS practical_batches_count,
           (SELECT COUNT(*)::int FROM course_registration cr
            JOIN course_offering o3 ON o3.id = cr.offering_id
            JOIN term t3 ON t3.id = o3.term_id
            WHERE ($1::bigint IS NULL OR t3.academic_year_id = $1)
              AND ($2::bigint IS NULL OR o3.term_id = $2)
              AND ($3::bigint IS NULL OR o3.section_id = $3)) AS student_registrations_count
         FROM course_offering co
         JOIN course c ON c.id = co.course_id
         JOIN term t ON t.id = co.term_id
         WHERE ($1::bigint IS NULL OR t.academic_year_id = $1)
           AND ($2::bigint IS NULL OR co.term_id = $2)
           AND ($3::bigint IS NULL OR co.section_id = $3)
           AND ($4::bigint IS NULL OR c.department_id = $4)`,
        [ayId, termId, sectionId, deptId]
      );
      const groupBreakdownRes = await query(
        `SELECT
           t.id::text AS term_id,
           t.name AS term_name,
           ay.label AS academic_year_label,
           s.id::text AS section_id,
           COALESCE(s.name, 'All Divisions') AS section_name,
           p.code AS program_code,
           p.name AS program_name,
           COUNT(DISTINCT co.id)::int AS total_offerings,
           COUNT(DISTINCT co.id) FILTER (WHERE c.course_kind = 'theory' AND c.is_elective = false)::int AS theory_regular_count,
           COUNT(DISTINCT co.id) FILTER (WHERE c.course_kind = 'theory' AND c.is_elective = true)::int AS theory_elective_count,
           COUNT(DISTINCT co.id) FILTER (WHERE c.course_kind = 'practical')::int AS practical_count,
           COUNT(DISTINCT co.id) FILTER (WHERE c.is_experiential = true)::int AS experiential_count,
           COUNT(DISTINCT co.id) FILTER (WHERE EXISTS (
             SELECT 1 FROM offering_faculty ofa WHERE ofa.offering_id = co.id
           ))::int AS faculty_assigned_count
         FROM course_offering co
         JOIN course c ON c.id = co.course_id
         JOIN term t ON t.id = co.term_id
         JOIN academic_year ay ON ay.id = t.academic_year_id
         LEFT JOIN section s ON s.id = co.section_id
         LEFT JOIN batch b ON b.id = s.batch_id
         LEFT JOIN program p ON p.id = b.program_id
         WHERE ($1::bigint IS NULL OR t.academic_year_id = $1)
           AND ($2::bigint IS NULL OR co.term_id = $2)
           AND ($3::bigint IS NULL OR co.section_id = $3)
           AND ($4::bigint IS NULL OR c.department_id = $4)
         GROUP BY t.id, t.name, t.seq, ay.label, ay.starts_on, s.id, s.name, p.code, p.name
         ORDER BY ay.starts_on DESC, t.seq ASC, s.name ASC NULLS LAST`,
        [ayId, termId, sectionId, deptId]
      );

      const cKpi = courseCountsRes.rows[0] || {};
      const oKpi = offeringCountsRes.rows[0] || {};

      return {
        kpis: {
          total_courses: cKpi.total_courses ?? 0,
          active_courses: cKpi.active_courses ?? 0,
          theory_regular_courses: cKpi.theory_regular_courses ?? 0,
          theory_elective_courses: cKpi.theory_elective_courses ?? 0,
          practical_regular_courses: cKpi.practical_regular_courses ?? 0,
          practical_elective_courses: cKpi.practical_elective_courses ?? 0,
          experiential_courses: cKpi.experiential_courses ?? 0,
          total_offerings: oKpi.total_offerings ?? 0,
          offerings_with_faculty: oKpi.offerings_with_faculty ?? 0,
          offerings_without_faculty: oKpi.offerings_without_faculty ?? 0,
          elective_groups_count: oKpi.elective_groups_count ?? 0,
          practical_batches_count: oKpi.practical_batches_count ?? 0,
          student_registrations_count: oKpi.student_registrations_count ?? 0,
          skills_count: skillsRes.rows.length,
        },
        semester_group_breakdown: groupBreakdownRes.rows,
        lookups: {
          academic_years: ayRes.rows.map((r: any) => ({
            ...r,
            starts_on: this.formatIsoDate(r.starts_on),
            ends_on: this.formatIsoDate(r.ends_on),
          })),
          terms: termsRes.rows.map((r: any) => ({
            ...r,
            starts_on: this.formatIsoDate(r.starts_on),
            ends_on: this.formatIsoDate(r.ends_on),
          })),
          departments: deptsRes.rows,
          programs: progsRes.rows,
          sections: sectionsRes.rows,
          employees: employeesRes.rows.map((e: any) => ({
            ...e,
            full_name: [e.first_name, e.last_name].filter(Boolean).join(' '),
          })),
          students: studentsRes.rows.map((s: any) => ({
            ...s,
            full_name: [s.first_name, s.last_name].filter(Boolean).join(' '),
          })),
          custom_course_types: customTypesRes.rows,
          skills: skillsRes.rows,
        },
        templates: templatesRes.rows,
      };
    });
  }

  // =========================================================================
  // 2. CUSTOM COURSE TYPES (lookup_value where list_code = 'course_type')
  // =========================================================================

  async listCustomCourseTypes() {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT id::text, list_code, code, label, sort_order, is_active
         FROM lookup_value
         WHERE list_code = 'course_type'
         ORDER BY sort_order ASC, label ASC`
      );
      return { data: res.rows, total: res.rows.length };
    });
  }

  async createCustomCourseType(dto: UpsertCustomCourseTypeDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const label = (dto.label || '').trim();
      if (!label) {
        throw new HttpException(
          { title: 'Invalid Label', code: 'INVALID_COURSE_TYPE_LABEL', message: 'Course type label is required.' },
          HttpStatus.BAD_REQUEST
        );
      }
      const res = await query(
        `INSERT INTO lookup_value (list_code, code, label, sort_order, is_active)
         VALUES ('course_type', $1, $2, $3, $4)
         RETURNING id::text, list_code, code, label, sort_order, is_active`,
        [dto.code?.trim() || null, label, dto.sort_order ?? 0, dto.is_active ?? true]
      );
      return res.rows[0];
    });
  }

  async updateCustomCourseType(id: string, dto: UpsertCustomCourseTypeDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE lookup_value
         SET code = COALESCE($1, code),
             label = COALESCE($2, label),
             sort_order = COALESCE($3, sort_order),
             is_active = COALESCE($4, is_active)
         WHERE id = $5 AND list_code = 'course_type'
         RETURNING id::text, list_code, code, label, sort_order, is_active`,
        [
          dto.code !== undefined ? dto.code?.trim() || null : null,
          dto.label ? dto.label.trim() : null,
          dto.sort_order ?? null,
          dto.is_active ?? null,
          Number(id),
        ]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Course Type Not Found', code: 'COURSE_TYPE_NOT_FOUND', message: 'Custom course type not found.' },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async deleteCustomCourseType(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE lookup_value SET is_active = false WHERE id = $1 AND list_code = 'course_type' RETURNING id::text`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Course Type Not Found', code: 'COURSE_TYPE_NOT_FOUND', message: 'Custom course type not found.' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: res.rows[0].id };
    });
  }

  // =========================================================================
  // 3. COURSES (course shared table + experiential learning tag + one-step planning)
  // =========================================================================

  private buildCourseFilterSql(q: Record<string, any>) {
    const params: any[] = [];
    const where: string[] = ['1 = 1'];

    if (q.search && String(q.search).trim()) {
      params.push(`%${String(q.search).trim()}%`);
      where.push(`(c.code ILIKE $${params.length} OR c.title ILIKE $${params.length} OR d.name ILIKE $${params.length})`);
    }
    if (q.department_id && q.department_id !== 'all') {
      params.push(Number(q.department_id));
      where.push(`c.department_id = $${params.length}`);
    }
    if (q.course_kind && q.course_kind !== 'all') {
      params.push(String(q.course_kind));
      where.push(`c.course_kind = $${params.length}`);
    }
    if (q.course_type && q.course_type !== 'all') {
      params.push(String(q.course_type));
      where.push(`c.course_type = $${params.length}`);
    }
    if (q.is_elective !== undefined && q.is_elective !== 'all' && q.is_elective !== '') {
      params.push(String(q.is_elective) === 'true');
      where.push(`c.is_elective = $${params.length}`);
    }
    if (q.is_experiential !== undefined && q.is_experiential !== 'all' && q.is_experiential !== '') {
      params.push(String(q.is_experiential) === 'true');
      where.push(`c.is_experiential = $${params.length}`);
    }
    if (q.is_active !== undefined && q.is_active !== 'all' && q.is_active !== '') {
      params.push(String(q.is_active) === 'true');
      where.push(`c.is_active = $${params.length}`);
    }
    if (q.program_id && q.program_id !== 'all') {
      params.push(Number(q.program_id));
      where.push(`EXISTS (SELECT 1 FROM curriculum_course cc WHERE cc.course_id = c.id AND cc.program_id = $${params.length})`);
    }

    const sortMap: Record<string, string> = {
      code: 'c.code',
      title: 'c.title',
      credits: 'c.credits',
      course_kind: 'c.course_kind',
      department: 'd.name',
      id: 'c.id',
    };
    const sortCol = sortMap[String(q.sort_by || 'code')] || 'c.code';
    const sortDir = String(q.sort_dir || 'asc').toLowerCase() === 'desc' ? 'DESC' : 'ASC';

    return { whereSql: where.join(' AND '), params, sortCol, sortDir };
  }

  async listCourses(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const { whereSql, params, sortCol, sortDir } = this.buildCourseFilterSql(q);

      const countRes = await query(
        `SELECT COUNT(*)::int AS cnt
         FROM course c
         JOIN department d ON d.id = c.department_id
         WHERE ${whereSql}`,
        params
      );
      const total = countRes.rows[0]?.cnt ?? 0;

      const listParams = [...params, limit, offset];
      const rowsRes = await query(
        `SELECT
           c.id::text,
           c.department_id::text,
           d.code AS department_code,
           d.name AS department_name,
           c.code,
           c.title,
           c.course_type,
           c.credits::text AS credits,
           c.course_kind,
           c.custom_type_id::text,
           lv.label AS custom_type_label,
           c.is_experiential,
           c.is_elective,
           c.is_active,
           COALESCE((
             SELECT json_agg(json_build_object('id', sk.id::text, 'name', sk.name, 'category', sk.category) ORDER BY sk.name)
             FROM course_skill cs JOIN skill sk ON sk.id = cs.skill_id
             WHERE cs.course_id = c.id
           ), '[]'::json) AS skills,
           COALESCE((
             SELECT COUNT(*)::int FROM course_offering co WHERE co.course_id = c.id
           ), 0) AS offerings_count
         FROM course c
         JOIN department d ON d.id = c.department_id
         LEFT JOIN lookup_value lv ON lv.id = c.custom_type_id
         WHERE ${whereSql}
         ORDER BY ${sortCol} ${sortDir}, c.id ASC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        listParams
      );

      return {
        data: rowsRes.rows,
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      };
    });
  }

  async exportCourses(q: Record<string, any> = {}, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const { whereSql, params, sortCol, sortDir } = this.buildCourseFilterSql(q);
      const rowsRes = await query(
        `SELECT
           c.code,
           c.title,
           d.code AS department_code,
           d.name AS department_name,
           c.course_kind,
           c.course_type,
           c.credits::text AS credits,
           c.is_elective,
           c.is_experiential,
           c.is_active,
           COALESCE(lv.label, '') AS custom_type_label
         FROM course c
         JOIN department d ON d.id = c.department_id
         LEFT JOIN lookup_value lv ON lv.id = c.custom_type_id
         WHERE ${whereSql}
         ORDER BY ${sortCol} ${sortDir}, c.id ASC`,
        params
      );

      const header = [
        'code',
        'title',
        'department_code',
        'department_name',
        'course_kind',
        'course_type',
        'credits',
        'is_elective',
        'is_experiential',
        'custom_course_type',
        'is_active',
      ];
      const lines = [
        header.join(','),
        ...rowsRes.rows.map((r: any) =>
          [
            r.code,
            r.title,
            r.department_code,
            r.department_name,
            r.course_kind,
            r.course_type,
            r.credits,
            r.is_elective,
            r.is_experiential,
            r.custom_type_label,
            r.is_active,
          ]
            .map((v) => this.escapeCsv(v))
            .join(',')
        ),
      ];
      const csv = lines.join('\n');
      const exp = await this.recordExportJobInTx(query, 'courses_export', 'csv', q, Buffer.from(csv, 'utf8'), user?.userId);
      return { csv, export_job_id: exp.jobId, file_id: exp.fileId, total_rows: rowsRes.rows.length };
    });
  }

  async getCourse(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT
           c.id::text,
           c.department_id::text,
           d.code AS department_code,
           d.name AS department_name,
           c.code,
           c.title,
           c.course_type,
           c.credits::text AS credits,
           c.course_kind,
           c.custom_type_id::text,
           lv.label AS custom_type_label,
           c.is_experiential,
           c.is_elective,
           c.is_active,
           COALESCE((
             SELECT json_agg(json_build_object('id', sk.id::text, 'name', sk.name, 'category', sk.category) ORDER BY sk.name)
             FROM course_skill cs JOIN skill sk ON sk.id = cs.skill_id
             WHERE cs.course_id = c.id
           ), '[]'::json) AS skills
         FROM course c
         JOIN department d ON d.id = c.department_id
         LEFT JOIN lookup_value lv ON lv.id = c.custom_type_id
         WHERE c.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Course Not Found', code: 'COURSE_NOT_FOUND', message: `Course '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async createCourse(dto: CreateCourseDto) {
    const normalizedCredits = this.validateAndNormalizeCredits(dto.credits);
    const code = (dto.code || '').trim();
    const title = (dto.title || '').trim();
    if (!code || !title) {
      throw new HttpException(
        { title: 'Missing Course Code or Title', code: 'INVALID_COURSE_INPUT', message: 'Course code and title are required.' },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      await this.ensureTenantRecord(query, 'department', dto.department_id, 'DEPARTMENT_NOT_FOUND', 'Department');
      if (dto.custom_type_id) {
        await this.ensureTenantRecord(query, 'lookup_value', dto.custom_type_id, 'COURSE_TYPE_NOT_FOUND', 'Custom course type');
      }

      const dup = await query(`SELECT id FROM course WHERE department_id = $1 AND lower(code) = lower($2)`, [
        Number(dto.department_id),
        code,
      ]);
      if (dup.rows.length > 0) {
        throw new HttpException(
          {
            title: 'Duplicate Course Code',
            code: 'DUPLICATE_COURSE_CODE',
            message: `Course code '${code}' already exists in this department.`,
          },
          HttpStatus.CONFLICT
        );
      }

      const isElective = Boolean(dto.is_elective);
      const courseKind = dto.course_kind || (dto.course_type === 'practical' ? 'practical' : dto.course_type === 'project' ? 'project' : 'theory');
      const courseType =
        dto.course_type ||
        (courseKind === 'practical' ? 'practical' : courseKind === 'project' ? 'project' : isElective ? 'elective' : 'theory');

      const insRes = await query(
        `INSERT INTO course (
           department_id, code, title, course_type, credits, course_kind,
           custom_type_id, is_experiential, is_elective, is_active
         )
         VALUES ($1, $2, $3, $4, $5::numeric(4,1), $6, $7, $8, $9, $10)
         RETURNING id::text`,
        [
          Number(dto.department_id),
          code,
          title,
          courseType,
          normalizedCredits,
          courseKind,
          dto.custom_type_id ? Number(dto.custom_type_id) : null,
          Boolean(dto.is_experiential),
          isElective,
          dto.is_active ?? true,
        ]
      );
      const courseId = insRes.rows[0].id;

      // Optional skill mappings
      if (Array.isArray(dto.skill_ids) && dto.skill_ids.length > 0) {
        for (const sid of dto.skill_ids) {
          await this.ensureTenantRecord(query, 'skill', sid, 'SKILL_NOT_FOUND', 'Skill');
          await query(
            `INSERT INTO course_skill (course_id, skill_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
            [Number(courseId), Number(sid)]
          );
        }
      }

      // Optional curriculum_course mapping
      let createdCurriculum: any = null;
      if (dto.program_id) {
        await this.ensureTenantRecord(query, 'program', dto.program_id, 'PROGRAM_NOT_FOUND', 'Program');
        const termNo = Number(dto.term_no) || 1;
        const ccRes = await query(
          `INSERT INTO curriculum_course (program_id, course_id, term_no, is_elective)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (program_id, course_id) DO UPDATE SET term_no = EXCLUDED.term_no, is_elective = EXCLUDED.is_elective
           RETURNING program_id::text, course_id::text, term_no, is_elective`,
          [Number(dto.program_id), Number(courseId), termNo, isElective]
        );
        createdCurriculum = ccRes.rows[0];
      }

      // Optional course_group_item mapping (Elective Basket)
      if (dto.course_group_id) {
        await this.ensureTenantRecord(query, 'course_group', dto.course_group_id, 'COURSE_GROUP_NOT_FOUND', 'Course group');
        await query(
          `INSERT INTO course_group_item (course_group_id, course_id)
           VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [Number(dto.course_group_id), Number(courseId)]
        );
      }

      // Optional immediate course_offering + offering_faculty assignment
      let createdOfferingId: string | null = null;
      if (dto.term_id) {
        const termRow = await query(`SELECT id, starts_on FROM term WHERE id = $1`, [Number(dto.term_id)]);
        if (termRow.rows.length === 0) {
          throw new HttpException(
            { title: 'Term Not Found', code: 'TERM_NOT_FOUND', message: `Term '${dto.term_id}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        if (dto.section_id) {
          await this.ensureTenantRecord(query, 'section', dto.section_id, 'SECTION_NOT_FOUND', 'Section');
        }
        const offRes = await query(
          `INSERT INTO course_offering (course_id, term_id, section_id, status)
           VALUES ($1, $2, $3, 'running')
           RETURNING id::text`,
          [Number(courseId), Number(dto.term_id), dto.section_id ? Number(dto.section_id) : null]
        );
        createdOfferingId = offRes.rows[0].id;

        if (dto.faculty_employee_id) {
          await this.ensureTenantRecord(query, 'employee', dto.faculty_employee_id, 'EMPLOYEE_NOT_FOUND', 'Employee');
          const fromDate =
            dto.faculty_from_date ||
            this.formatIsoDate(termRow.rows[0].starts_on) ||
            new Date().toISOString().slice(0, 10);
          const role = dto.faculty_role || (courseKind === 'practical' ? 'lab' : 'primary');
          await query(
            `INSERT INTO offering_faculty (offering_id, employee_id, role, from_date)
             VALUES ($1, $2, $3, $4)
             ON CONFLICT (offering_id, employee_id, from_date) DO UPDATE SET role = EXCLUDED.role`,
            [Number(createdOfferingId), Number(dto.faculty_employee_id), role, fromDate]
          );
        }
      }

      const detailRes = await query(
        `SELECT
           c.id::text, c.department_id::text, d.code AS department_code, d.name AS department_name,
           c.code, c.title, c.course_type, c.credits::text AS credits, c.course_kind,
           c.custom_type_id::text, c.is_experiential, c.is_elective, c.is_active
         FROM course c JOIN department d ON d.id = c.department_id
         WHERE c.id = $1`,
        [Number(courseId)]
      );

      return {
        ...detailRes.rows[0],
        curriculum_course: createdCurriculum,
        offering_id: createdOfferingId,
      };
    });
  }

  async updateCourse(id: string, dto: UpdateCourseDto) {
    const normalizedCredits = dto.credits !== undefined ? this.validateAndNormalizeCredits(dto.credits) : null;

    return this.tenantDb.execute(async ({ query }) => {
      const existing = await query(`SELECT * FROM course WHERE id = $1`, [Number(id)]);
      if (existing.rows.length === 0) {
        throw new HttpException(
          { title: 'Course Not Found', code: 'COURSE_NOT_FOUND', message: `Course '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      if (dto.department_id) {
        await this.ensureTenantRecord(query, 'department', dto.department_id, 'DEPARTMENT_NOT_FOUND', 'Department');
      }
      if (dto.custom_type_id) {
        await this.ensureTenantRecord(query, 'lookup_value', dto.custom_type_id, 'COURSE_TYPE_NOT_FOUND', 'Custom course type');
      }

      const targetDept = dto.department_id ? Number(dto.department_id) : Number(existing.rows[0].department_id);
      const targetCode = dto.code ? dto.code.trim() : existing.rows[0].code;
      const dup = await query(
        `SELECT id FROM course WHERE department_id = $1 AND lower(code) = lower($2) AND id <> $3`,
        [targetDept, targetCode, Number(id)]
      );
      if (dup.rows.length > 0) {
        throw new HttpException(
          {
            title: 'Duplicate Course Code',
            code: 'DUPLICATE_COURSE_CODE',
            message: `Course code '${targetCode}' already exists in this department.`,
          },
          HttpStatus.CONFLICT
        );
      }

      await query(
        `UPDATE course
         SET department_id = $1,
             code = $2,
             title = COALESCE($3, title),
             course_type = COALESCE($4, course_type),
             credits = COALESCE($5::numeric(4,1), credits),
             course_kind = COALESCE($6, course_kind),
             custom_type_id = $7,
             is_experiential = COALESCE($8, is_experiential),
             is_elective = COALESCE($9, is_elective),
             is_active = COALESCE($10, is_active)
         WHERE id = $11`,
        [
          targetDept,
          targetCode,
          dto.title ? dto.title.trim() : null,
          dto.course_type || null,
          normalizedCredits,
          dto.course_kind || null,
          dto.custom_type_id === null
            ? null
            : dto.custom_type_id !== undefined
            ? Number(dto.custom_type_id)
            : existing.rows[0].custom_type_id,
          dto.is_experiential !== undefined ? dto.is_experiential : null,
          dto.is_elective !== undefined ? dto.is_elective : null,
          dto.is_active !== undefined ? dto.is_active : null,
          Number(id),
        ]
      );

      if (Array.isArray(dto.skill_ids)) {
        await query(`DELETE FROM course_skill WHERE course_id = $1`, [Number(id)]);
        for (const sid of dto.skill_ids) {
          await this.ensureTenantRecord(query, 'skill', sid, 'SKILL_NOT_FOUND', 'Skill');
          await query(`INSERT INTO course_skill (course_id, skill_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [
            Number(id),
            Number(sid),
          ]);
        }
      }

      const detail = await query(
        `SELECT
           c.id::text, c.department_id::text, d.code AS department_code, d.name AS department_name,
           c.code, c.title, c.course_type, c.credits::text AS credits, c.course_kind,
           c.custom_type_id::text, c.is_experiential, c.is_elective, c.is_active
         FROM course c JOIN department d ON d.id = c.department_id
         WHERE c.id = $1`,
        [Number(id)]
      );
      return detail.rows[0];
    });
  }

  /**
   * Feature Points:
   * - Add / Remove Experiential Learning Tag to Theory (Regular / Elective) Course / Subject
   * - Add / Remove Experiential Learning Tag to Practical (Regular / Elective) Course / Subject
   */
  async setCourseExperientialTag(id: string, dto: SetExperientialTagDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE course
         SET is_experiential = $1
         WHERE id = $2
         RETURNING id::text, code, title, course_kind, course_type, credits::text AS credits, is_elective, is_experiential, is_active`,
        [Boolean(dto.is_experiential), Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Course Not Found', code: 'COURSE_NOT_FOUND', message: `Course '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async deleteOrDeactivateCourse(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const existing = await query(`SELECT id FROM course WHERE id = $1`, [Number(id)]);
      if (existing.rows.length === 0) {
        throw new HttpException(
          { title: 'Course Not Found', code: 'COURSE_NOT_FOUND', message: `Course '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      const usage = await query(`SELECT COUNT(*)::int AS cnt FROM course_offering WHERE course_id = $1`, [Number(id)]);
      if ((usage.rows[0]?.cnt ?? 0) > 0) {
        await query(`UPDATE course SET is_active = false WHERE id = $1`, [Number(id)]);
        return { id, deleted: false, deactivated: true };
      }

      await query(`DELETE FROM curriculum_course WHERE course_id = $1`, [Number(id)]);
      await query(`DELETE FROM course_group_item WHERE course_id = $1`, [Number(id)]);
      await query(`DELETE FROM course_skill WHERE course_id = $1`, [Number(id)]);
      await query(`DELETE FROM course WHERE id = $1`, [Number(id)]);
      return { id, deleted: true, deactivated: false };
    });
  }

  // =========================================================================
  // 4. COURSE OFFERINGS (Group / Semester subjects + Remove Theory from Group/Semester)
  // =========================================================================

  private buildOfferingFilterSql(q: Record<string, any>) {
    const params: any[] = [];
    const where: string[] = ['1 = 1'];

    if (q.search && String(q.search).trim()) {
      params.push(`%${String(q.search).trim()}%`);
      where.push(
        `(c.code ILIKE $${params.length} OR c.title ILIKE $${params.length} OR t.name ILIKE $${params.length} OR COALESCE(s.name, '') ILIKE $${params.length})`
      );
    }
    if (q.academic_year_id && q.academic_year_id !== 'all') {
      params.push(Number(q.academic_year_id));
      where.push(`t.academic_year_id = $${params.length}`);
    }
    if (q.term_id && q.term_id !== 'all') {
      params.push(Number(q.term_id));
      where.push(`co.term_id = $${params.length}`);
    }
    if (q.section_id && q.section_id !== 'all') {
      params.push(Number(q.section_id));
      where.push(`co.section_id = $${params.length}`);
    }
    if (q.department_id && q.department_id !== 'all') {
      params.push(Number(q.department_id));
      where.push(`c.department_id = $${params.length}`);
    }
    if (q.program_id && q.program_id !== 'all') {
      params.push(Number(q.program_id));
      where.push(
        `(b.program_id = $${params.length} OR EXISTS (SELECT 1 FROM curriculum_course cc WHERE cc.course_id = c.id AND cc.program_id = $${params.length}))`
      );
    }
    if (q.course_kind && q.course_kind !== 'all') {
      params.push(String(q.course_kind));
      where.push(`c.course_kind = $${params.length}`);
    }
    if (q.is_elective !== undefined && q.is_elective !== 'all' && q.is_elective !== '') {
      params.push(String(q.is_elective) === 'true');
      where.push(`c.is_elective = $${params.length}`);
    }
    if (q.is_experiential !== undefined && q.is_experiential !== 'all' && q.is_experiential !== '') {
      params.push(String(q.is_experiential) === 'true');
      where.push(`c.is_experiential = $${params.length}`);
    }
    if (q.status && q.status !== 'all') {
      params.push(String(q.status));
      where.push(`co.status = $${params.length}`);
    }

    const sortMap: Record<string, string> = {
      code: 'c.code',
      title: 'c.title',
      credits: 'c.credits',
      term: 't.seq',
      status: 'co.status',
      id: 'co.id',
    };
    const sortCol = sortMap[String(q.sort_by || 'code')] || 'c.code';
    const sortDir = String(q.sort_dir || 'asc').toLowerCase() === 'desc' ? 'DESC' : 'ASC';

    return { whereSql: where.join(' AND '), params, sortCol, sortDir };
  }

  async listOfferings(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const { whereSql, params, sortCol, sortDir } = this.buildOfferingFilterSql(q);

      const countRes = await query(
        `SELECT COUNT(*)::int AS cnt
         FROM course_offering co
         JOIN course c ON c.id = co.course_id
         JOIN department d ON d.id = c.department_id
         JOIN term t ON t.id = co.term_id
         JOIN academic_year ay ON ay.id = t.academic_year_id
         LEFT JOIN section s ON s.id = co.section_id
         LEFT JOIN batch b ON b.id = s.batch_id
         WHERE ${whereSql}`,
        params
      );
      const total = countRes.rows[0]?.cnt ?? 0;

      const listParams = [...params, limit, offset];
      const rowsRes = await query(
        `SELECT
           co.id::text,
           co.course_id::text,
           c.code AS course_code,
           c.title AS course_title,
           c.course_kind,
           c.course_type,
           c.credits::text AS credits,
           c.is_elective,
           c.is_experiential,
           c.department_id::text,
           d.code AS department_code,
           d.name AS department_name,
           co.term_id::text,
           t.name AS term_name,
           t.seq AS term_seq,
           t.academic_year_id::text,
           ay.label AS academic_year_label,
           co.section_id::text,
           s.name AS section_name,
           p.id::text AS program_id,
           p.code AS program_code,
           p.name AS program_name,
           co.status,
           COALESCE((
             SELECT json_agg(json_build_object(
               'employee_id', ofa.employee_id::text,
               'employee_code', emp.employee_code,
               'full_name', trim(concat(per.first_name, ' ', COALESCE(per.last_name, ''))),
               'role', ofa.role,
               'from_date', ofa.from_date::text,
               'to_date', ofa.to_date::text
             ) ORDER BY ofa.role ASC, per.first_name ASC)
             FROM offering_faculty ofa
             JOIN employee emp ON emp.id = ofa.employee_id
             JOIN person per ON per.id = emp.person_id
             WHERE ofa.offering_id = co.id
           ), '[]'::json) AS faculty,
           COALESCE((
             SELECT json_agg(json_build_object(
               'id', ob.id::text,
               'name', ob.name,
               'employee_id', ob.employee_id::text,
               'faculty_name', CASE WHEN per2.id IS NOT NULL THEN trim(concat(per2.first_name, ' ', COALESCE(per2.last_name, ''))) ELSE NULL END,
               'member_count', (SELECT COUNT(*)::int FROM offering_batch_member obm WHERE obm.batch_id = ob.id)
             ) ORDER BY ob.name ASC)
             FROM offering_batch ob
             LEFT JOIN employee emp2 ON emp2.id = ob.employee_id
             LEFT JOIN person per2 ON per2.id = emp2.person_id
             WHERE ob.offering_id = co.id
           ), '[]'::json) AS batches,
           (SELECT COUNT(*)::int FROM course_registration cr WHERE cr.offering_id = co.id) AS registered_students_count
         FROM course_offering co
         JOIN course c ON c.id = co.course_id
         JOIN department d ON d.id = c.department_id
         JOIN term t ON t.id = co.term_id
         JOIN academic_year ay ON ay.id = t.academic_year_id
         LEFT JOIN section s ON s.id = co.section_id
         LEFT JOIN batch b ON b.id = s.batch_id
         LEFT JOIN program p ON p.id = b.program_id
         WHERE ${whereSql}
         ORDER BY ${sortCol} ${sortDir}, co.id ASC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        listParams
      );

      return {
        data: rowsRes.rows,
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      };
    });
  }

  async exportOfferings(q: Record<string, any> = {}, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const { whereSql, params, sortCol, sortDir } = this.buildOfferingFilterSql(q);
      const rowsRes = await query(
        `SELECT
           c.code AS course_code,
           c.title AS course_title,
           c.course_kind,
           c.is_elective,
           c.is_experiential,
           c.credits::text AS credits,
           d.code AS department_code,
           ay.label AS academic_year_label,
           t.name AS term_name,
           COALESCE(s.name, 'All') AS section_name,
           co.status,
           (SELECT COUNT(*)::int FROM offering_faculty ofa WHERE ofa.offering_id = co.id) AS faculty_count,
           (SELECT COUNT(*)::int FROM course_registration cr WHERE cr.offering_id = co.id) AS student_count
         FROM course_offering co
         JOIN course c ON c.id = co.course_id
         JOIN department d ON d.id = c.department_id
         JOIN term t ON t.id = co.term_id
         JOIN academic_year ay ON ay.id = t.academic_year_id
         LEFT JOIN section s ON s.id = co.section_id
         LEFT JOIN batch b ON b.id = s.batch_id
         WHERE ${whereSql}
         ORDER BY ${sortCol} ${sortDir}, co.id ASC`,
        params
      );

      const header = [
        'course_code',
        'course_title',
        'course_kind',
        'is_elective',
        'is_experiential',
        'credits',
        'department_code',
        'academic_year',
        'term_name',
        'section_name',
        'status',
        'faculty_count',
        'registered_students',
      ];
      const csv = [
        header.join(','),
        ...rowsRes.rows.map((r: any) =>
          [
            r.course_code,
            r.course_title,
            r.course_kind,
            r.is_elective,
            r.is_experiential,
            r.credits,
            r.department_code,
            r.academic_year_label,
            r.term_name,
            r.section_name,
            r.status,
            r.faculty_count,
            r.student_count,
          ]
            .map((v) => this.escapeCsv(v))
            .join(',')
        ),
      ].join('\n');

      const exp = await this.recordExportJobInTx(query, 'course_offerings_export', 'csv', q, Buffer.from(csv, 'utf8'), user?.userId);
      return { csv, export_job_id: exp.jobId, file_id: exp.fileId, total_rows: rowsRes.rows.length };
    });
  }

  async getOffering(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT
           co.id::text, co.course_id::text, c.code AS course_code, c.title AS course_title,
           c.course_kind, c.course_type, c.credits::text AS credits, c.is_elective, c.is_experiential,
           co.term_id::text, t.name AS term_name, t.academic_year_id::text, ay.label AS academic_year_label,
           co.section_id::text, s.name AS section_name, co.status
         FROM course_offering co
         JOIN course c ON c.id = co.course_id
         JOIN term t ON t.id = co.term_id
         JOIN academic_year ay ON ay.id = t.academic_year_id
         LEFT JOIN section s ON s.id = co.section_id
         WHERE co.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Course Offering Not Found', code: 'OFFERING_NOT_FOUND', message: `Offering '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async createOffering(dto: CreateCourseOfferingDto) {
    return this.tenantDb.execute(async ({ query }) => {
      await this.ensureTenantRecord(query, 'course', dto.course_id, 'COURSE_NOT_FOUND', 'Course');
      await this.ensureTenantRecord(query, 'term', dto.term_id, 'TERM_NOT_FOUND', 'Term');
      const secId = dto.section_id ? Number(dto.section_id) : null;
      if (secId) {
        await this.ensureTenantRecord(query, 'section', secId, 'SECTION_NOT_FOUND', 'Section');
      }

      const dup = await query(
        `SELECT id::text FROM course_offering
         WHERE course_id = $1 AND term_id = $2 AND section_id IS NOT DISTINCT FROM $3`,
        [Number(dto.course_id), Number(dto.term_id), secId]
      );
      if (dup.rows.length > 0) {
        throw new HttpException(
          {
            title: 'Duplicate Course Offering',
            code: 'DUPLICATE_COURSE_OFFERING',
            message: 'This course is already added to the selected semester and group.',
          },
          HttpStatus.CONFLICT
        );
      }

      const ins = await query(
        `INSERT INTO course_offering (course_id, term_id, section_id, status)
         VALUES ($1, $2, $3, $4)
         RETURNING id::text, course_id::text, term_id::text, section_id::text, status`,
        [Number(dto.course_id), Number(dto.term_id), secId, dto.status || 'planned']
      );
      return ins.rows[0];
    });
  }

  async updateOffering(id: string, dto: UpdateCourseOfferingDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const existing = await query(`SELECT * FROM course_offering WHERE id = $1`, [Number(id)]);
      if (existing.rows.length === 0) {
        throw new HttpException(
          { title: 'Course Offering Not Found', code: 'OFFERING_NOT_FOUND', message: `Offering '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      if (dto.term_id) {
        await this.ensureTenantRecord(query, 'term', dto.term_id, 'TERM_NOT_FOUND', 'Term');
      }
      if (dto.section_id) {
        await this.ensureTenantRecord(query, 'section', dto.section_id, 'SECTION_NOT_FOUND', 'Section');
      }

      const targetTerm = dto.term_id ? Number(dto.term_id) : Number(existing.rows[0].term_id);
      const targetSection =
        dto.section_id === null
          ? null
          : dto.section_id !== undefined
          ? Number(dto.section_id)
          : existing.rows[0].section_id;

      const upd = await query(
        `UPDATE course_offering
         SET term_id = $1,
             section_id = $2,
             status = COALESCE($3, status)
         WHERE id = $4
         RETURNING id::text, course_id::text, term_id::text, section_id::text, status`,
        [targetTerm, targetSection, dto.status || null, Number(id)]
      );
      return upd.rows[0];
    });
  }

  /**
   * Feature Point: Remove Theory Subject / Course from Group / Semester (and general offering removal).
   * Prevents removing an offering that already has recorded class_session attendance history.
   */
  async removeOfferingFromGroup(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const existing = await query(
        `SELECT co.id::text, c.code, c.title, c.course_kind
         FROM course_offering co
         JOIN course c ON c.id = co.course_id
         WHERE co.id = $1`,
        [Number(id)]
      );
      if (existing.rows.length === 0) {
        throw new HttpException(
          { title: 'Course Offering Not Found', code: 'OFFERING_NOT_FOUND', message: `Offering '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      const sessionsCheck = await query(`SELECT COUNT(*)::int AS cnt FROM class_session WHERE offering_id = $1`, [
        Number(id),
      ]);
      if ((sessionsCheck.rows[0]?.cnt ?? 0) > 0) {
        throw new HttpException(
          {
            title: 'Offering Has Scheduled Class Sessions',
            code: 'OFFERING_HAS_CLASS_SESSIONS',
            message: 'Cannot remove a course from the group/semester once class sessions have been recorded against it.',
          },
          HttpStatus.CONFLICT
        );
      }

      await query(`DELETE FROM syllabus_edit_access WHERE offering_id = $1`, [Number(id)]);
      await query(`DELETE FROM course_registration WHERE offering_id = $1`, [Number(id)]);
      await query(`DELETE FROM course_offering WHERE id = $1`, [Number(id)]);

      return {
        removed: true,
        id: String(id),
        course_code: existing.rows[0].code,
        course_title: existing.rows[0].title,
        course_kind: existing.rows[0].course_kind,
      };
    });
  }

  // =========================================================================
  // 5. GET SUBJECTS / COURSES FROM PREVIOUS ACADEMIC YEAR (Business Rule 2)
  // =========================================================================

  async previewCopyFromPreviousYear(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const srcAyId = q.source_academic_year_id ? Number(q.source_academic_year_id) : null;
      const srcTermId = q.source_term_id ? Number(q.source_term_id) : null;
      const srcSecId = q.source_section_id ? Number(q.source_section_id) : null;
      const deptId = q.department_id ? Number(q.department_id) : null;

      if (!srcAyId && !srcTermId) {
        throw new HttpException(
          {
            title: 'Source Academic Year or Term Required',
            code: 'SOURCE_SCOPE_REQUIRED',
            message: 'Select a source academic year or semester to preview courses.',
          },
          HttpStatus.BAD_REQUEST
        );
      }

      const res = await query(
        `SELECT
           co.id::text AS source_offering_id,
           c.id::text AS course_id,
           c.code AS course_code,
           c.title AS course_title,
           c.course_kind,
           c.credits::text AS credits,
           c.is_elective,
           c.is_experiential,
           t.id::text AS source_term_id,
           t.name AS source_term_name,
           s.name AS source_section_name,
           (SELECT COUNT(*)::int FROM offering_faculty ofa WHERE ofa.offering_id = co.id) AS faculty_count,
           (SELECT COUNT(*)::int FROM syllabus_unit su WHERE su.course_id = c.id) AS syllabus_units_count,
           (SELECT COUNT(*)::int FROM syllabus_topic st JOIN syllabus_unit su ON su.id = st.unit_id WHERE su.course_id = c.id) AS syllabus_topics_count,
           (SELECT COUNT(*)::int FROM course_registration cr WHERE cr.offering_id = co.id) AS excluded_students_count
         FROM course_offering co
         JOIN course c ON c.id = co.course_id
         JOIN term t ON t.id = co.term_id
         LEFT JOIN section s ON s.id = co.section_id
         WHERE ($1::bigint IS NULL OR t.academic_year_id = $1)
           AND ($2::bigint IS NULL OR co.term_id = $2)
           AND ($3::bigint IS NULL OR co.section_id = $3)
           AND ($4::bigint IS NULL OR c.department_id = $4)
         ORDER BY t.seq ASC, c.code ASC`,
        [srcAyId, srcTermId, srcSecId, deptId]
      );

      return {
        items: res.rows,
        total_offerings: res.rows.length,
        will_copy_students: false,
      };
    });
  }

  /**
   * Business Rule 2: Copying from last year copies courses, faculty and syllabus but not students.
   */
  async copyCoursesFromPreviousYear(dto: CopyPreviousYearCoursesDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const srcAyId = dto.source_academic_year_id ? Number(dto.source_academic_year_id) : null;
      const srcTermId = dto.source_term_id ? Number(dto.source_term_id) : null;
      const srcSecId = dto.source_section_id ? Number(dto.source_section_id) : null;
      const tgtAyId = dto.target_academic_year_id ? Number(dto.target_academic_year_id) : null;
      const explicitTgtTermId = dto.target_term_id ? Number(dto.target_term_id) : null;
      const explicitTgtSecId = dto.target_section_id ? Number(dto.target_section_id) : null;
      const deptId = dto.department_id ? Number(dto.department_id) : null;
      const progId = dto.program_id ? Number(dto.program_id) : null;

      if (!srcAyId && !srcTermId) {
        throw new HttpException(
          {
            title: 'Source Academic Year or Term Required',
            code: 'SOURCE_SCOPE_REQUIRED',
            message: 'Provide source_academic_year_id or source_term_id.',
          },
          HttpStatus.BAD_REQUEST
        );
      }
      if (!tgtAyId && !explicitTgtTermId) {
        throw new HttpException(
          {
            title: 'Target Academic Year or Term Required',
            code: 'TARGET_SCOPE_REQUIRED',
            message: 'Provide target_academic_year_id or target_term_id.',
          },
          HttpStatus.BAD_REQUEST
        );
      }

      if (srcAyId) await this.ensureTenantRecord(query, 'academic_year', srcAyId, 'ACADEMIC_YEAR_NOT_FOUND', 'Source academic year');
      if (srcTermId) await this.ensureTenantRecord(query, 'term', srcTermId, 'TERM_NOT_FOUND', 'Source term');
      if (tgtAyId) await this.ensureTenantRecord(query, 'academic_year', tgtAyId, 'ACADEMIC_YEAR_NOT_FOUND', 'Target academic year');
      if (explicitTgtTermId) await this.ensureTenantRecord(query, 'term', explicitTgtTermId, 'TERM_NOT_FOUND', 'Target term');
      if (explicitTgtSecId) await this.ensureTenantRecord(query, 'section', explicitTgtSecId, 'SECTION_NOT_FOUND', 'Target section');

      const sourceOfferingsRes = await query(
        `SELECT
           co.id AS source_offering_id,
           co.course_id,
           co.term_id AS source_term_id,
           co.section_id AS source_section_id,
           t.seq AS source_term_seq,
           t.name AS source_term_name,
           s.name AS source_section_name,
           b.program_id AS source_program_id
         FROM course_offering co
         JOIN course c ON c.id = co.course_id
         JOIN term t ON t.id = co.term_id
         LEFT JOIN section s ON s.id = co.section_id
         LEFT JOIN batch b ON b.id = s.batch_id
         WHERE ($1::bigint IS NULL OR t.academic_year_id = $1)
           AND ($2::bigint IS NULL OR co.term_id = $2)
           AND ($3::bigint IS NULL OR co.section_id = $3)
           AND ($4::bigint IS NULL OR c.department_id = $4)
           AND ($5::bigint IS NULL OR b.program_id = $5 OR EXISTS (
             SELECT 1 FROM curriculum_course cc WHERE cc.course_id = c.id AND cc.program_id = $5
           ))
         ORDER BY co.id ASC`,
        [srcAyId, srcTermId, srcSecId, deptId, progId]
      );

      if (sourceOfferingsRes.rows.length === 0) {
        throw new HttpException(
          {
            title: 'No Source Courses Found',
            code: 'NO_SOURCE_COURSES_FOUND',
            message: 'No course offerings were found in the selected previous academic year / semester.',
          },
          HttpStatus.NOT_FOUND
        );
      }

      const clonedCourseMap = new Map<number, number>();
      let copiedCoursesCount = 0;
      let copiedOfferingsCount = 0;
      let copiedFacultyCount = 0;
      let copiedBatchesCount = 0;
      let copiedSyllabusUnitsCount = 0;
      let copiedSyllabusTopicsCount = 0;
      let copiedGroupsCount = 0;
      const createdOfferings: any[] = [];

      const processedSyllabusCourses = new Set<number>();

      for (const src of sourceOfferingsRes.rows) {
        const srcCourseId = Number(src.course_id);
        let targetCourseId = srcCourseId;

        // 1. Course & Syllabus handling
        if (dto.clone_courses) {
          if (clonedCourseMap.has(srcCourseId)) {
            targetCourseId = clonedCourseMap.get(srcCourseId)!;
          } else {
            const cRes = await query(`SELECT * FROM course WHERE id = $1`, [srcCourseId]);
            const cRow = cRes.rows[0];
            const suffix = (dto.code_suffix || '-COPY').trim();
            const candidateCode = `${cRow.code}${suffix}`;

            const existingClone = await query(
              `SELECT id FROM course WHERE department_id = $1 AND lower(code) = lower($2)`,
              [cRow.department_id, candidateCode]
            );

            if (existingClone.rows.length > 0) {
              targetCourseId = Number(existingClone.rows[0].id);
            } else {
              const insC = await query(
                `INSERT INTO course (
                   department_id, code, title, course_type, credits, course_kind,
                   custom_type_id, is_experiential, is_elective, is_active
                 )
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, true)
                 RETURNING id`,
                [
                  cRow.department_id,
                  candidateCode,
                  cRow.title,
                  cRow.course_type,
                  cRow.credits,
                  cRow.course_kind,
                  cRow.custom_type_id,
                  cRow.is_experiential,
                  cRow.is_elective,
                ]
              );
              targetCourseId = Number(insC.rows[0].id);
              copiedCoursesCount++;

              // Copy course_skill & curriculum_course
              await query(
                `INSERT INTO course_skill (course_id, skill_id)
                 SELECT $1, skill_id FROM course_skill WHERE course_id = $2
                 ON CONFLICT DO NOTHING`,
                [targetCourseId, srcCourseId]
              );
              await query(
                `INSERT INTO curriculum_course (program_id, course_id, term_no, is_elective)
                 SELECT program_id, $1, term_no, is_elective FROM curriculum_course WHERE course_id = $2
                 ON CONFLICT DO NOTHING`,
                [targetCourseId, srcCourseId]
              );

              // Deep-copy syllabus_unit and hierarchical syllabus_topic (resetting is_covered = false)
              const unitsRes = await query(
                `SELECT * FROM syllabus_unit WHERE course_id = $1 ORDER BY seq ASC, id ASC`,
                [srcCourseId]
              );
              for (const u of unitsRes.rows) {
                const insU = await query(
                  `INSERT INTO syllabus_unit (course_id, seq, title, planned_hours, syllabus_type_id)
                   VALUES ($1, $2, $3, $4, $5)
                   RETURNING id`,
                  [targetCourseId, u.seq, u.title, u.planned_hours, u.syllabus_type_id]
                );
                const newUnitId = Number(insU.rows[0].id);
                copiedSyllabusUnitsCount++;

                const topicsRes = await query(
                  `SELECT * FROM syllabus_topic WHERE unit_id = $1 ORDER BY parent_topic_id NULLS FIRST, seq ASC, id ASC`,
                  [u.id]
                );
                const topicIdMap = new Map<number, number>();
                for (const tp of topicsRes.rows) {
                  const mappedParent = tp.parent_topic_id ? topicIdMap.get(Number(tp.parent_topic_id)) ?? null : null;
                  const insT = await query(
                    `INSERT INTO syllabus_topic (unit_id, seq, title, parent_topic_id, instructor_employee_id, planned_hours, is_covered)
                     VALUES ($1, $2, $3, $4, $5, $6, false)
                     RETURNING id`,
                    [newUnitId, tp.seq, tp.title, mappedParent, tp.instructor_employee_id, tp.planned_hours]
                  );
                  topicIdMap.set(Number(tp.id), Number(insT.rows[0].id));
                  copiedSyllabusTopicsCount++;
                }
              }
            }
            clonedCourseMap.set(srcCourseId, targetCourseId);
          }
        } else if (!processedSyllabusCourses.has(srcCourseId)) {
          // Standard catalog course carry-forward: carry syllabus units & topics forward with is_covered reset to false
          processedSyllabusCourses.add(srcCourseId);
          copiedCoursesCount++;
          const uCntRes = await query(`SELECT COUNT(*)::int AS cnt FROM syllabus_unit WHERE course_id = $1`, [srcCourseId]);
          const tUpdRes = await query(
            `UPDATE syllabus_topic st
             SET is_covered = false
             FROM syllabus_unit su
             WHERE st.unit_id = su.id AND su.course_id = $1
             RETURNING st.id`,
            [srcCourseId]
          );
          copiedSyllabusUnitsCount += uCntRes.rows[0]?.cnt ?? 0;
          copiedSyllabusTopicsCount += tUpdRes.rows.length;
        }

        // 2. Resolve target term
        let resolvedTermId = explicitTgtTermId;
        let resolvedTermStart: string | null = null;
        if (resolvedTermId) {
          const tr = await query(`SELECT starts_on FROM term WHERE id = $1`, [resolvedTermId]);
          resolvedTermStart = this.formatIsoDate(tr.rows[0]?.starts_on);
        } else if (tgtAyId) {
          const matchTerm = await query(
            `SELECT id, starts_on FROM term
             WHERE academic_year_id = $1
             ORDER BY CASE WHEN seq = $2 THEN 0 ELSE 1 END, seq ASC
             LIMIT 1`,
            [tgtAyId, src.source_term_seq]
          );
          if (matchTerm.rows.length === 0) {
            throw new HttpException(
              {
                title: 'No Target Term Found',
                code: 'TARGET_TERM_NOT_FOUND',
                message: 'Target academic year has no semesters/terms configured.',
              },
              HttpStatus.BAD_REQUEST
            );
          }
          resolvedTermId = Number(matchTerm.rows[0].id);
          resolvedTermStart = this.formatIsoDate(matchTerm.rows[0].starts_on);
        }

        // 3. Resolve target section
        let resolvedSecId: number | null = explicitTgtSecId;
        if (resolvedSecId === null && src.source_section_id && resolvedTermId) {
          const matchSec = await query(
            `SELECT s.id
             FROM section s
             JOIN batch b ON b.id = s.batch_id
             WHERE s.term_id = $1
               AND lower(s.name) = lower($2)
               AND ($3::bigint IS NULL OR b.program_id = $3)
             LIMIT 1`,
            [resolvedTermId, src.source_section_name || '', src.source_program_id || null]
          );
          if (matchSec.rows[0]?.id) {
            resolvedSecId = Number(matchSec.rows[0].id);
          }
        }

        // 4. Create or find target course_offering
        const existingTargetOff = await query(
          `SELECT id FROM course_offering
           WHERE course_id = $1 AND term_id = $2 AND section_id IS NOT DISTINCT FROM $3
           LIMIT 1`,
          [targetCourseId, resolvedTermId, resolvedSecId]
        );

        let targetOffId: number;
        if (existingTargetOff.rows.length > 0) {
          targetOffId = Number(existingTargetOff.rows[0].id);
        } else {
          const insOff = await query(
            `INSERT INTO course_offering (course_id, term_id, section_id, status)
             VALUES ($1, $2, $3, 'planned')
             RETURNING id`,
            [targetCourseId, resolvedTermId, resolvedSecId]
          );
          targetOffId = Number(insOff.rows[0].id);
          copiedOfferingsCount++;
        }

        // 5. Copy offering_faculty (Faculty copied!)
        const srcFacRes = await query(
          `SELECT employee_id, role FROM offering_faculty WHERE offering_id = $1`,
          [src.source_offering_id]
        );
        const fromDate = resolvedTermStart || new Date().toISOString().slice(0, 10);
        for (const f of srcFacRes.rows) {
          const insF = await query(
            `INSERT INTO offering_faculty (offering_id, employee_id, role, from_date, to_date)
             VALUES ($1, $2, $3, $4, NULL)
             ON CONFLICT (offering_id, employee_id, from_date) DO NOTHING
             RETURNING offering_id`,
            [targetOffId, f.employee_id, f.role, fromDate]
          );
          if (insF.rows.length > 0) {
            copiedFacultyCount++;
          }
        }

        // 6. Copy offering_batch shells & batch faculty (WITHOUT offering_batch_member students!)
        const srcBatchesRes = await query(
          `SELECT name, employee_id FROM offering_batch WHERE offering_id = $1 ORDER BY id ASC`,
          [src.source_offering_id]
        );
        for (const b of srcBatchesRes.rows) {
          const exBatch = await query(
            `SELECT id FROM offering_batch WHERE offering_id = $1 AND lower(name) = lower($2)`,
            [targetOffId, b.name]
          );
          if (exBatch.rows.length === 0) {
            await query(
              `INSERT INTO offering_batch (offering_id, name, employee_id)
               VALUES ($1, $2, $3)`,
              [targetOffId, b.name, b.employee_id]
            );
            copiedBatchesCount++;
          }
        }

        // 7. Copy syllabus_edit_access for target offering
        const srcSea = await query(`SELECT is_open FROM syllabus_edit_access WHERE offering_id = $1`, [
          src.source_offering_id,
        ]);
        const isOpen = srcSea.rows[0]?.is_open ?? true;
        await query(
          `INSERT INTO syllabus_edit_access (offering_id, is_open, changed_by)
           VALUES ($1, $2, $3)
           ON CONFLICT (offering_id) DO NOTHING`,
          [targetOffId, isOpen, user?.userId ? Number(user.userId) : null]
        );

        // NOTE: course_registration and offering_batch_member are NEVER copied (Business Rule 2: "but not students")!
        createdOfferings.push({
          source_offering_id: String(src.source_offering_id),
          target_offering_id: String(targetOffId),
          course_id: String(targetCourseId),
          term_id: String(resolvedTermId),
          section_id: resolvedSecId ? String(resolvedSecId) : null,
        });
      }

      // 8. Copy course_group & course_group_item for the source terms
      const distinctSrcTerms = Array.from(new Set(sourceOfferingsRes.rows.map((r: any) => Number(r.source_term_id))));
      const firstTargetTermId = createdOfferings[0]?.term_id ? Number(createdOfferings[0].term_id) : explicitTgtTermId;
      const firstTargetSecId = createdOfferings[0]?.section_id ? Number(createdOfferings[0].section_id) : explicitTgtSecId;

      if (distinctSrcTerms.length > 0 && firstTargetTermId) {
        const srcGroups = await query(
          `SELECT * FROM course_group WHERE term_id = ANY($1::bigint[])`,
          [distinctSrcTerms]
        );
        for (const cg of srcGroups.rows) {
          const exCg = await query(
            `SELECT id FROM course_group
             WHERE term_id = $1 AND section_id IS NOT DISTINCT FROM $2 AND lower(name) = lower($3)`,
            [firstTargetTermId, firstTargetSecId, cg.name]
          );
          let targetGroupId: number;
          if (exCg.rows.length > 0) {
            targetGroupId = Number(exCg.rows[0].id);
          } else {
            const insCg = await query(
              `INSERT INTO course_group (name, term_id, section_id, min_select, max_select)
               VALUES ($1, $2, $3, $4, $5)
               RETURNING id`,
              [cg.name, firstTargetTermId, firstTargetSecId, cg.min_select, cg.max_select]
            );
            targetGroupId = Number(insCg.rows[0].id);
            copiedGroupsCount++;
          }

          const items = await query(`SELECT course_id FROM course_group_item WHERE course_group_id = $1`, [cg.id]);
          for (const it of items.rows) {
            const mappedCourse = clonedCourseMap.get(Number(it.course_id)) ?? Number(it.course_id);
            await query(
              `INSERT INTO course_group_item (course_group_id, course_id)
               VALUES ($1, $2)
               ON CONFLICT DO NOTHING`,
              [targetGroupId, mappedCourse]
            );
          }
        }
      }

      return {
        copied_courses_count: copiedCoursesCount,
        copied_offerings_count: copiedOfferingsCount,
        copied_faculty_assignments_count: copiedFacultyCount,
        copied_batches_count: copiedBatchesCount,
        copied_course_groups_count: copiedGroupsCount,
        copied_syllabus_units_count: copiedSyllabusUnitsCount,
        copied_syllabus_topics_count: copiedSyllabusTopicsCount,
        copied_students_count: 0,
        offerings: createdOfferings,
      };
    });
  }

  // =========================================================================
  // 6. CURRICULUM COURSES (curriculum_course)
  // =========================================================================

  async listCurriculumCourses(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const params: any[] = [];
      const where: string[] = ['1 = 1'];

      if (q.search && String(q.search).trim()) {
        params.push(`%${String(q.search).trim()}%`);
        where.push(`(c.code ILIKE $${params.length} OR c.title ILIKE $${params.length} OR p.name ILIKE $${params.length})`);
      }
      if (q.program_id && q.program_id !== 'all') {
        params.push(Number(q.program_id));
        where.push(`cc.program_id = $${params.length}`);
      }
      if (q.course_id && q.course_id !== 'all') {
        params.push(Number(q.course_id));
        where.push(`cc.course_id = $${params.length}`);
      }
      if (q.term_no && q.term_no !== 'all') {
        params.push(Number(q.term_no));
        where.push(`cc.term_no = $${params.length}`);
      }
      if (q.is_elective !== undefined && q.is_elective !== 'all' && q.is_elective !== '') {
        params.push(String(q.is_elective) === 'true');
        where.push(`cc.is_elective = $${params.length}`);
      }

      const whereSql = where.join(' AND ');
      const countRes = await query(
        `SELECT COUNT(*)::int AS cnt
         FROM curriculum_course cc
         JOIN program p ON p.id = cc.program_id
         JOIN course c ON c.id = cc.course_id
         WHERE ${whereSql}`,
        params
      );
      const total = countRes.rows[0]?.cnt ?? 0;

      const sortDir = String(q.sort_dir || 'asc').toLowerCase() === 'desc' ? 'DESC' : 'ASC';
      const rowsRes = await query(
        `SELECT
           cc.program_id::text,
           p.code AS program_code,
           p.name AS program_name,
           cc.course_id::text,
           c.code AS course_code,
           c.title AS course_title,
           c.course_kind,
           c.credits::text AS credits,
           c.is_experiential,
           cc.term_no,
           cc.is_elective
         FROM curriculum_course cc
         JOIN program p ON p.id = cc.program_id
         JOIN course c ON c.id = cc.course_id
         WHERE ${whereSql}
         ORDER BY p.code ASC, cc.term_no ${sortDir}, c.code ASC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      );

      return { data: rowsRes.rows, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
    });
  }

  async exportCurriculumCourses(q: Record<string, any> = {}, user?: any) {
    const list = await this.listCurriculumCourses({ ...q, page: 1, limit: 200 });
    return this.tenantDb.execute(async ({ query }) => {
      const header = ['program_code', 'program_name', 'term_no', 'course_code', 'course_title', 'course_kind', 'credits', 'is_elective', 'is_experiential'];
      const csv = [
        header.join(','),
        ...list.data.map((r: any) =>
          [r.program_code, r.program_name, r.term_no, r.course_code, r.course_title, r.course_kind, r.credits, r.is_elective, r.is_experiential]
            .map((v) => this.escapeCsv(v))
            .join(',')
        ),
      ].join('\n');
      const exp = await this.recordExportJobInTx(query, 'curriculum_courses_export', 'csv', q, Buffer.from(csv, 'utf8'), user?.userId);
      return { csv, export_job_id: exp.jobId, file_id: exp.fileId, total_rows: list.data.length };
    });
  }

  async getCurriculumCourse(programId: string, courseId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT cc.program_id::text, p.code AS program_code, p.name AS program_name,
                cc.course_id::text, c.code AS course_code, c.title AS course_title,
                cc.term_no, cc.is_elective
         FROM curriculum_course cc
         JOIN program p ON p.id = cc.program_id
         JOIN course c ON c.id = cc.course_id
         WHERE cc.program_id = $1 AND cc.course_id = $2`,
        [Number(programId), Number(courseId)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Curriculum Course Not Found', code: 'CURRICULUM_COURSE_NOT_FOUND', message: 'Curriculum course mapping not found.' },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async createCurriculumCourse(dto: CreateCurriculumCourseDto) {
    return this.tenantDb.execute(async ({ query }) => {
      await this.ensureTenantRecord(query, 'program', dto.program_id, 'PROGRAM_NOT_FOUND', 'Program');
      await this.ensureTenantRecord(query, 'course', dto.course_id, 'COURSE_NOT_FOUND', 'Course');

      const res = await query(
        `INSERT INTO curriculum_course (program_id, course_id, term_no, is_elective)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (program_id, course_id) DO UPDATE SET term_no = EXCLUDED.term_no, is_elective = EXCLUDED.is_elective
         RETURNING program_id::text, course_id::text, term_no, is_elective`,
        [Number(dto.program_id), Number(dto.course_id), Number(dto.term_no) || 1, Boolean(dto.is_elective)]
      );
      return res.rows[0];
    });
  }

  async updateCurriculumCourse(programId: string, courseId: string, dto: UpdateCurriculumCourseDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE curriculum_course
         SET term_no = COALESCE($1, term_no),
             is_elective = COALESCE($2, is_elective)
         WHERE program_id = $3 AND course_id = $4
         RETURNING program_id::text, course_id::text, term_no, is_elective`,
        [
          dto.term_no !== undefined ? Number(dto.term_no) : null,
          dto.is_elective !== undefined ? Boolean(dto.is_elective) : null,
          Number(programId),
          Number(courseId),
        ]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Curriculum Course Not Found', code: 'CURRICULUM_COURSE_NOT_FOUND', message: 'Curriculum course mapping not found.' },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async deleteCurriculumCourse(programId: string, courseId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `DELETE FROM curriculum_course WHERE program_id = $1 AND course_id = $2 RETURNING program_id::text, course_id::text`,
        [Number(programId), Number(courseId)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Curriculum Course Not Found', code: 'CURRICULUM_COURSE_NOT_FOUND', message: 'Curriculum course mapping not found.' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, program_id: programId, course_id: courseId };
    });
  }

  // =========================================================================
  // 7. COURSE GROUPS & COURSE GROUP ITEMS (course_group, course_group_item)
  // =========================================================================

  async listCourseGroups(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const params: any[] = [];
      const where: string[] = ['1 = 1'];

      if (q.search && String(q.search).trim()) {
        params.push(`%${String(q.search).trim()}%`);
        where.push(`cg.name ILIKE $${params.length}`);
      }
      if (q.term_id && q.term_id !== 'all') {
        params.push(Number(q.term_id));
        where.push(`cg.term_id = $${params.length}`);
      }
      if (q.section_id && q.section_id !== 'all') {
        params.push(Number(q.section_id));
        where.push(`cg.section_id = $${params.length}`);
      }

      const whereSql = where.join(' AND ');
      const countRes = await query(`SELECT COUNT(*)::int AS cnt FROM course_group cg WHERE ${whereSql}`, params);
      const total = countRes.rows[0]?.cnt ?? 0;

      const rowsRes = await query(
        `SELECT
           cg.id::text,
           cg.name,
           cg.term_id::text,
           t.name AS term_name,
           ay.label AS academic_year_label,
           cg.section_id::text,
           s.name AS section_name,
           cg.min_select,
           cg.max_select,
           COALESCE((
             SELECT json_agg(json_build_object(
               'course_id', c.id::text,
               'code', c.code,
               'title', c.title,
               'course_kind', c.course_kind,
               'credits', c.credits::text
             ) ORDER BY c.code ASC)
             FROM course_group_item cgi
             JOIN course c ON c.id = cgi.course_id
             WHERE cgi.course_group_id = cg.id
           ), '[]'::json) AS courses
         FROM course_group cg
         LEFT JOIN term t ON t.id = cg.term_id
         LEFT JOIN academic_year ay ON ay.id = t.academic_year_id
         LEFT JOIN section s ON s.id = cg.section_id
         WHERE ${whereSql}
         ORDER BY cg.id DESC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      );

      return { data: rowsRes.rows, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
    });
  }

  async exportCourseGroups(q: Record<string, any> = {}, user?: any) {
    const list = await this.listCourseGroups({ ...q, page: 1, limit: 200 });
    return this.tenantDb.execute(async ({ query }) => {
      const header = ['id', 'name', 'academic_year', 'term_name', 'section_name', 'min_select', 'max_select', 'courses_count'];
      const csv = [
        header.join(','),
        ...list.data.map((r: any) =>
          [
            r.id,
            r.name,
            r.academic_year_label || '',
            r.term_name || '',
            r.section_name || '',
            r.min_select,
            r.max_select,
            Array.isArray(r.courses) ? r.courses.length : 0,
          ]
            .map((v) => this.escapeCsv(v))
            .join(',')
        ),
      ].join('\n');
      const exp = await this.recordExportJobInTx(query, 'course_groups_export', 'csv', q, Buffer.from(csv, 'utf8'), user?.userId);
      return { csv, export_job_id: exp.jobId, file_id: exp.fileId, total_rows: list.data.length };
    });
  }

  async getCourseGroup(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT cg.id::text, cg.name, cg.term_id::text, cg.section_id::text, cg.min_select, cg.max_select
         FROM course_group cg WHERE cg.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Course Group Not Found', code: 'COURSE_GROUP_NOT_FOUND', message: `Course group '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async createCourseGroup(dto: CreateCourseGroupDto) {
    const minSel = dto.min_select ?? 1;
    const maxSel = dto.max_select ?? 1;
    if (minSel < 0 || maxSel < minSel) {
      throw new HttpException(
        {
          title: 'Invalid Selection Bounds',
          code: 'INVALID_COURSE_GROUP_BOUNDS',
          message: 'max_select must be greater than or equal to min_select (and non-negative).',
        },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      if (dto.term_id) await this.ensureTenantRecord(query, 'term', dto.term_id, 'TERM_NOT_FOUND', 'Term');
      if (dto.section_id) await this.ensureTenantRecord(query, 'section', dto.section_id, 'SECTION_NOT_FOUND', 'Section');

      const ins = await query(
        `INSERT INTO course_group (name, term_id, section_id, min_select, max_select)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id::text, name, term_id::text, section_id::text, min_select, max_select`,
        [
          dto.name.trim(),
          dto.term_id ? Number(dto.term_id) : null,
          dto.section_id ? Number(dto.section_id) : null,
          minSel,
          maxSel,
        ]
      );
      const groupId = ins.rows[0].id;

      if (Array.isArray(dto.course_ids)) {
        for (const cid of dto.course_ids) {
          await this.ensureTenantRecord(query, 'course', cid, 'COURSE_NOT_FOUND', 'Course');
          await query(
            `INSERT INTO course_group_item (course_group_id, course_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
            [Number(groupId), Number(cid)]
          );
        }
      }
      return ins.rows[0];
    });
  }

  async updateCourseGroup(id: string, dto: UpdateCourseGroupDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const ex = await query(`SELECT * FROM course_group WHERE id = $1`, [Number(id)]);
      if (ex.rows.length === 0) {
        throw new HttpException(
          { title: 'Course Group Not Found', code: 'COURSE_GROUP_NOT_FOUND', message: `Course group '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      if (dto.term_id) await this.ensureTenantRecord(query, 'term', dto.term_id, 'TERM_NOT_FOUND', 'Term');
      if (dto.section_id) await this.ensureTenantRecord(query, 'section', dto.section_id, 'SECTION_NOT_FOUND', 'Section');

      const minSel = dto.min_select !== undefined ? dto.min_select : Number(ex.rows[0].min_select);
      const maxSel = dto.max_select !== undefined ? dto.max_select : Number(ex.rows[0].max_select);
      if (minSel < 0 || maxSel < minSel) {
        throw new HttpException(
          {
            title: 'Invalid Selection Bounds',
            code: 'INVALID_COURSE_GROUP_BOUNDS',
            message: 'max_select must be greater than or equal to min_select.',
          },
          HttpStatus.BAD_REQUEST
        );
      }

      const upd = await query(
        `UPDATE course_group
         SET name = COALESCE($1, name),
             term_id = $2,
             section_id = $3,
             min_select = $4,
             max_select = $5
         WHERE id = $6
         RETURNING id::text, name, term_id::text, section_id::text, min_select, max_select`,
        [
          dto.name ? dto.name.trim() : null,
          dto.term_id === null ? null : dto.term_id !== undefined ? Number(dto.term_id) : ex.rows[0].term_id,
          dto.section_id === null ? null : dto.section_id !== undefined ? Number(dto.section_id) : ex.rows[0].section_id,
          minSel,
          maxSel,
          Number(id),
        ]
      );
      return upd.rows[0];
    });
  }

  async deleteCourseGroup(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`DELETE FROM course_group WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Course Group Not Found', code: 'COURSE_GROUP_NOT_FOUND', message: `Course group '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id };
    });
  }

  // --- course_group_item ---

  async listCourseGroupItems(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const params: any[] = [];
      const where: string[] = ['1 = 1'];

      if (q.course_group_id && q.course_group_id !== 'all') {
        params.push(Number(q.course_group_id));
        where.push(`cgi.course_group_id = $${params.length}`);
      }
      if (q.course_id && q.course_id !== 'all') {
        params.push(Number(q.course_id));
        where.push(`cgi.course_id = $${params.length}`);
      }
      if (q.search && String(q.search).trim()) {
        params.push(`%${String(q.search).trim()}%`);
        where.push(`(cg.name ILIKE $${params.length} OR c.code ILIKE $${params.length} OR c.title ILIKE $${params.length})`);
      }

      const whereSql = where.join(' AND ');
      const countRes = await query(
        `SELECT COUNT(*)::int AS cnt
         FROM course_group_item cgi
         JOIN course_group cg ON cg.id = cgi.course_group_id
         JOIN course c ON c.id = cgi.course_id
         WHERE ${whereSql}`,
        params
      );
      const total = countRes.rows[0]?.cnt ?? 0;

      const rowsRes = await query(
        `SELECT
           cgi.course_group_id::text,
           cg.name AS course_group_name,
           cgi.course_id::text,
           c.code AS course_code,
           c.title AS course_title,
           c.course_kind,
           c.credits::text AS credits
         FROM course_group_item cgi
         JOIN course_group cg ON cg.id = cgi.course_group_id
         JOIN course c ON c.id = cgi.course_id
         WHERE ${whereSql}
         ORDER BY cg.name ASC, c.code ASC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      );

      return { data: rowsRes.rows, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
    });
  }

  async exportCourseGroupItems(q: Record<string, any> = {}, user?: any) {
    const list = await this.listCourseGroupItems({ ...q, page: 1, limit: 200 });
    return this.tenantDb.execute(async ({ query }) => {
      const header = ['course_group_id', 'course_group_name', 'course_id', 'course_code', 'course_title', 'credits'];
      const csv = [
        header.join(','),
        ...list.data.map((r: any) =>
          [r.course_group_id, r.course_group_name, r.course_id, r.course_code, r.course_title, r.credits]
            .map((v) => this.escapeCsv(v))
            .join(',')
        ),
      ].join('\n');
      const exp = await this.recordExportJobInTx(query, 'course_group_items_export', 'csv', q, Buffer.from(csv, 'utf8'), user?.userId);
      return { csv, export_job_id: exp.jobId, file_id: exp.fileId, total_rows: list.data.length };
    });
  }

  async getCourseGroupItem(courseGroupId: string, courseId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT cgi.course_group_id::text, cg.name AS course_group_name,
                cgi.course_id::text, c.code AS course_code, c.title AS course_title
         FROM course_group_item cgi
         JOIN course_group cg ON cg.id = cgi.course_group_id
         JOIN course c ON c.id = cgi.course_id
         WHERE cgi.course_group_id = $1 AND cgi.course_id = $2`,
        [Number(courseGroupId), Number(courseId)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Course Group Item Not Found', code: 'COURSE_GROUP_ITEM_NOT_FOUND', message: 'Course group item not found.' },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async createCourseGroupItem(dto: CreateCourseGroupItemDto) {
    return this.tenantDb.execute(async ({ query }) => {
      await this.ensureTenantRecord(query, 'course_group', dto.course_group_id, 'COURSE_GROUP_NOT_FOUND', 'Course group');
      await this.ensureTenantRecord(query, 'course', dto.course_id, 'COURSE_NOT_FOUND', 'Course');
      await query(
        `INSERT INTO course_group_item (course_group_id, course_id)
         VALUES ($1, $2)
         ON CONFLICT DO NOTHING`,
        [Number(dto.course_group_id), Number(dto.course_id)]
      );
      return { course_group_id: String(dto.course_group_id), course_id: String(dto.course_id) };
    });
  }

  async updateCourseGroupItem(courseGroupId: string, courseId: string, dto: UpdateCourseGroupItemDto) {
    return this.tenantDb.execute(async ({ query }) => {
      await this.ensureTenantRecord(query, 'course', dto.course_id, 'COURSE_NOT_FOUND', 'Course');
      const res = await query(
        `UPDATE course_group_item
         SET course_id = $1
         WHERE course_group_id = $2 AND course_id = $3
         RETURNING course_group_id::text, course_id::text`,
        [Number(dto.course_id), Number(courseGroupId), Number(courseId)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Course Group Item Not Found', code: 'COURSE_GROUP_ITEM_NOT_FOUND', message: 'Course group item not found.' },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async deleteCourseGroupItem(courseGroupId: string, courseId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `DELETE FROM course_group_item WHERE course_group_id = $1 AND course_id = $2 RETURNING course_group_id::text`,
        [Number(courseGroupId), Number(courseId)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Course Group Item Not Found', code: 'COURSE_GROUP_ITEM_NOT_FOUND', message: 'Course group item not found.' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, course_group_id: courseGroupId, course_id: courseId };
    });
  }

  // =========================================================================
  // 8. OFFERING BATCHES & BATCH MEMBERS (offering_batch, offering_batch_member)
  // =========================================================================

  async listOfferingBatches(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const params: any[] = [];
      const where: string[] = ['1 = 1'];

      if (q.offering_id && q.offering_id !== 'all') {
        params.push(Number(q.offering_id));
        where.push(`ob.offering_id = $${params.length}`);
      }
      if (q.term_id && q.term_id !== 'all') {
        params.push(Number(q.term_id));
        where.push(`co.term_id = $${params.length}`);
      }
      if (q.search && String(q.search).trim()) {
        params.push(`%${String(q.search).trim()}%`);
        where.push(`(ob.name ILIKE $${params.length} OR c.code ILIKE $${params.length} OR c.title ILIKE $${params.length})`);
      }

      const whereSql = where.join(' AND ');
      const countRes = await query(
        `SELECT COUNT(*)::int AS cnt
         FROM offering_batch ob
         JOIN course_offering co ON co.id = ob.offering_id
         JOIN course c ON c.id = co.course_id
         WHERE ${whereSql}`,
        params
      );
      const total = countRes.rows[0]?.cnt ?? 0;

      const rowsRes = await query(
        `SELECT
           ob.id::text,
           ob.offering_id::text,
           ob.name,
           ob.employee_id::text,
           emp.employee_code,
           CASE WHEN per.id IS NOT NULL THEN trim(concat(per.first_name, ' ', COALESCE(per.last_name, ''))) ELSE NULL END AS faculty_name,
           c.id::text AS course_id,
           c.code AS course_code,
           c.title AS course_title,
           c.course_kind,
           c.is_elective,
           t.name AS term_name,
           s.name AS section_name,
           (SELECT COUNT(*)::int FROM offering_batch_member obm WHERE obm.batch_id = ob.id) AS member_count,
           COALESCE((
             SELECT json_agg(json_build_object(
               'student_id', st.id::text,
               'admission_no', st.admission_no,
               'roll_no', st.roll_no,
               'full_name', trim(concat(sp.first_name, ' ', COALESCE(sp.last_name, '')))
             ) ORDER BY st.roll_no NULLS LAST, st.admission_no ASC)
             FROM offering_batch_member obm
             JOIN student st ON st.id = obm.student_id
             JOIN person sp ON sp.id = st.person_id
             WHERE obm.batch_id = ob.id
           ), '[]'::json) AS members
         FROM offering_batch ob
         JOIN course_offering co ON co.id = ob.offering_id
         JOIN course c ON c.id = co.course_id
         JOIN term t ON t.id = co.term_id
         LEFT JOIN section s ON s.id = co.section_id
         LEFT JOIN employee emp ON emp.id = ob.employee_id
         LEFT JOIN person per ON per.id = emp.person_id
         WHERE ${whereSql}
         ORDER BY c.code ASC, ob.name ASC, ob.id ASC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      );

      return { data: rowsRes.rows, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
    });
  }

  async exportOfferingBatches(q: Record<string, any> = {}, user?: any) {
    const list = await this.listOfferingBatches({ ...q, page: 1, limit: 200 });
    return this.tenantDb.execute(async ({ query }) => {
      const header = ['batch_id', 'batch_name', 'course_code', 'course_title', 'term_name', 'section_name', 'faculty_name', 'member_count'];
      const csv = [
        header.join(','),
        ...list.data.map((r: any) =>
          [r.id, r.name, r.course_code, r.course_title, r.term_name, r.section_name || '', r.faculty_name || '', r.member_count]
            .map((v) => this.escapeCsv(v))
            .join(',')
        ),
      ].join('\n');
      const exp = await this.recordExportJobInTx(query, 'offering_batches_export', 'csv', q, Buffer.from(csv, 'utf8'), user?.userId);
      return { csv, export_job_id: exp.jobId, file_id: exp.fileId, total_rows: list.data.length };
    });
  }

  async getOfferingBatch(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT ob.id::text, ob.offering_id::text, ob.name, ob.employee_id::text,
                c.code AS course_code, c.title AS course_title
         FROM offering_batch ob
         JOIN course_offering co ON co.id = ob.offering_id
         JOIN course c ON c.id = co.course_id
         WHERE ob.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Offering Batch Not Found', code: 'OFFERING_BATCH_NOT_FOUND', message: `Batch '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async createOfferingBatch(dto: CreateOfferingBatchDto) {
    const name = (dto.name || '').trim();
    if (!name) {
      throw new HttpException(
        { title: 'Batch Name Required', code: 'INVALID_BATCH_NAME', message: 'Batch name cannot be empty.' },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      await this.ensureTenantRecord(query, 'course_offering', dto.offering_id, 'OFFERING_NOT_FOUND', 'Course offering');
      if (dto.employee_id) {
        await this.ensureTenantRecord(query, 'employee', dto.employee_id, 'EMPLOYEE_NOT_FOUND', 'Employee');
      }

      const dup = await query(
        `SELECT id FROM offering_batch WHERE offering_id = $1 AND lower(name) = lower($2)`,
        [Number(dto.offering_id), name]
      );
      if (dup.rows.length > 0) {
        throw new HttpException(
          {
            title: 'Duplicate Batch Name',
            code: 'DUPLICATE_OFFERING_BATCH',
            message: `Batch '${name}' already exists for this course offering.`,
          },
          HttpStatus.CONFLICT
        );
      }

      const ins = await query(
        `INSERT INTO offering_batch (offering_id, name, employee_id)
         VALUES ($1, $2, $3)
         RETURNING id::text, offering_id::text, name, employee_id::text`,
        [Number(dto.offering_id), name, dto.employee_id ? Number(dto.employee_id) : null]
      );
      return ins.rows[0];
    });
  }

  async updateOfferingBatch(id: string, dto: UpdateOfferingBatchDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const ex = await query(`SELECT * FROM offering_batch WHERE id = $1`, [Number(id)]);
      if (ex.rows.length === 0) {
        throw new HttpException(
          { title: 'Offering Batch Not Found', code: 'OFFERING_BATCH_NOT_FOUND', message: `Batch '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      if (dto.employee_id) {
        await this.ensureTenantRecord(query, 'employee', dto.employee_id, 'EMPLOYEE_NOT_FOUND', 'Employee');
      }

      const upd = await query(
        `UPDATE offering_batch
         SET name = COALESCE($1, name),
             employee_id = $2
         WHERE id = $3
         RETURNING id::text, offering_id::text, name, employee_id::text`,
        [
          dto.name ? dto.name.trim() : null,
          dto.employee_id === null ? null : dto.employee_id !== undefined ? Number(dto.employee_id) : ex.rows[0].employee_id,
          Number(id),
        ]
      );
      return upd.rows[0];
    });
  }

  async deleteOfferingBatch(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`DELETE FROM offering_batch WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Offering Batch Not Found', code: 'OFFERING_BATCH_NOT_FOUND', message: `Batch '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id };
    });
  }

  // --- offering_batch_member ---

  async listOfferingBatchMembers(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const params: any[] = [];
      const where: string[] = ['1 = 1'];

      if (q.batch_id && q.batch_id !== 'all') {
        params.push(Number(q.batch_id));
        where.push(`obm.batch_id = $${params.length}`);
      }
      if (q.offering_id && q.offering_id !== 'all') {
        params.push(Number(q.offering_id));
        where.push(`ob.offering_id = $${params.length}`);
      }
      if (q.search && String(q.search).trim()) {
        params.push(`%${String(q.search).trim()}%`);
        where.push(
          `(st.admission_no ILIKE $${params.length} OR COALESCE(st.roll_no, '') ILIKE $${params.length} OR p.first_name ILIKE $${params.length} OR COALESCE(p.last_name, '') ILIKE $${params.length})`
        );
      }

      const whereSql = where.join(' AND ');
      const countRes = await query(
        `SELECT COUNT(*)::int AS cnt
         FROM offering_batch_member obm
         JOIN offering_batch ob ON ob.id = obm.batch_id
         JOIN student st ON st.id = obm.student_id
         JOIN person p ON p.id = st.person_id
         WHERE ${whereSql}`,
        params
      );
      const total = countRes.rows[0]?.cnt ?? 0;

      const rowsRes = await query(
        `SELECT
           obm.batch_id::text,
           ob.name AS batch_name,
           ob.offering_id::text,
           c.code AS course_code,
           c.title AS course_title,
           obm.student_id::text,
           st.admission_no,
           st.roll_no,
           trim(concat(p.first_name, ' ', COALESCE(p.last_name, ''))) AS student_name,
           p.email AS student_email
         FROM offering_batch_member obm
         JOIN offering_batch ob ON ob.id = obm.batch_id
         JOIN course_offering co ON co.id = ob.offering_id
         JOIN course c ON c.id = co.course_id
         JOIN student st ON st.id = obm.student_id
         JOIN person p ON p.id = st.person_id
         WHERE ${whereSql}
         ORDER BY ob.name ASC, st.roll_no NULLS LAST, st.admission_no ASC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      );

      return { data: rowsRes.rows, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
    });
  }

  async exportOfferingBatchMembers(q: Record<string, any> = {}, user?: any) {
    const list = await this.listOfferingBatchMembers({ ...q, page: 1, limit: 200 });
    return this.tenantDb.execute(async ({ query }) => {
      const header = ['batch_name', 'course_code', 'course_title', 'student_id', 'admission_no', 'roll_no', 'student_name', 'student_email'];
      const csv = [
        header.join(','),
        ...list.data.map((r: any) =>
          [r.batch_name, r.course_code, r.course_title, r.student_id, r.admission_no, r.roll_no || '', r.student_name, r.student_email || '']
            .map((v) => this.escapeCsv(v))
            .join(',')
        ),
      ].join('\n');
      const exp = await this.recordExportJobInTx(query, 'offering_batch_members_export', 'csv', q, Buffer.from(csv, 'utf8'), user?.userId);
      return { csv, export_job_id: exp.jobId, file_id: exp.fileId, total_rows: list.data.length };
    });
  }

  async getOfferingBatchMember(batchId: string, studentId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT obm.batch_id::text, ob.name AS batch_name, obm.student_id::text,
                st.admission_no, st.roll_no, trim(concat(p.first_name, ' ', COALESCE(p.last_name, ''))) AS student_name
         FROM offering_batch_member obm
         JOIN offering_batch ob ON ob.id = obm.batch_id
         JOIN student st ON st.id = obm.student_id
         JOIN person p ON p.id = st.person_id
         WHERE obm.batch_id = $1 AND obm.student_id = $2`,
        [Number(batchId), Number(studentId)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Batch Member Not Found', code: 'BATCH_MEMBER_NOT_FOUND', message: 'Student is not a member of this batch.' },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async addOfferingBatchMembers(dto: CreateOfferingBatchMemberDto) {
    const rawIds = [
      ...(dto.student_id ? [dto.student_id] : []),
      ...(Array.isArray(dto.student_ids) ? dto.student_ids : []),
    ];
    const studentIds = Array.from(new Set(rawIds.map((x) => Number(x)).filter((n) => !Number.isNaN(n) && n > 0)));
    if (studentIds.length === 0) {
      throw new HttpException(
        { title: 'Students Required', code: 'STUDENT_IDS_REQUIRED', message: 'Provide student_id or student_ids.' },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      const batchRes = await query(
        `SELECT ob.id, ob.offering_id, c.is_elective
         FROM offering_batch ob
         JOIN course_offering co ON co.id = ob.offering_id
         JOIN course c ON c.id = co.course_id
         WHERE ob.id = $1`,
        [Number(dto.batch_id)]
      );
      if (batchRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Offering Batch Not Found', code: 'OFFERING_BATCH_NOT_FOUND', message: `Batch '${dto.batch_id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const offeringId = Number(batchRes.rows[0].offering_id);
      const isElective = Boolean(batchRes.rows[0].is_elective);

      const added: any[] = [];
      for (const sid of studentIds) {
        await this.ensureTenantRecord(query, 'student', sid, 'STUDENT_NOT_FOUND', 'Student');
        await query(
          `INSERT INTO offering_batch_member (batch_id, student_id)
           VALUES ($1, $2)
           ON CONFLICT (batch_id, student_id) DO NOTHING`,
          [Number(dto.batch_id), sid]
        );
        if (isElective) {
          await query(
            `INSERT INTO course_registration (student_id, offering_id, attempt_type)
             VALUES ($1, $2, 'regular')
             ON CONFLICT (student_id, offering_id) DO NOTHING`,
            [sid, offeringId]
          );
        }
        added.push({ batch_id: String(dto.batch_id), student_id: String(sid) });
      }

      return {
        batch_id: String(dto.batch_id),
        added_count: added.length,
        members: added,
      };
    });
  }

  async updateOfferingBatchMember(batchId: string, studentId: string, dto: UpdateOfferingBatchMemberDto) {
    return this.tenantDb.execute(async ({ query }) => {
      await this.ensureTenantRecord(query, 'offering_batch', dto.batch_id, 'OFFERING_BATCH_NOT_FOUND', 'Target offering batch');
      const res = await query(
        `UPDATE offering_batch_member
         SET batch_id = $1
         WHERE batch_id = $2 AND student_id = $3
         RETURNING batch_id::text, student_id::text`,
        [Number(dto.batch_id), Number(batchId), Number(studentId)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Batch Member Not Found', code: 'BATCH_MEMBER_NOT_FOUND', message: 'Student is not a member of this batch.' },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async removeOfferingBatchMember(batchId: string, studentId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `DELETE FROM offering_batch_member WHERE batch_id = $1 AND student_id = $2 RETURNING batch_id::text`,
        [Number(batchId), Number(studentId)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Batch Member Not Found', code: 'BATCH_MEMBER_NOT_FOUND', message: 'Student is not a member of this batch.' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, batch_id: batchId, student_id: studentId };
    });
  }

  // =========================================================================
  // 9. COURSE REGISTRATIONS (Add & View Students of Theory Elective Course)
  // =========================================================================

  async listCourseRegistrations(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const params: any[] = [];
      const where: string[] = ['1 = 1'];

      if (q.offering_id && q.offering_id !== 'all') {
        params.push(Number(q.offering_id));
        where.push(`cr.offering_id = $${params.length}`);
      }
      if (q.student_id && q.student_id !== 'all') {
        params.push(Number(q.student_id));
        where.push(`cr.student_id = $${params.length}`);
      }
      if (q.attempt_type && q.attempt_type !== 'all') {
        params.push(String(q.attempt_type));
        where.push(`cr.attempt_type = $${params.length}`);
      }
      if (q.course_kind && q.course_kind !== 'all') {
        params.push(String(q.course_kind));
        where.push(`c.course_kind = $${params.length}`);
      }
      if (q.is_elective !== undefined && q.is_elective !== 'all' && q.is_elective !== '') {
        params.push(String(q.is_elective) === 'true');
        where.push(`c.is_elective = $${params.length}`);
      }
      if (q.search && String(q.search).trim()) {
        params.push(`%${String(q.search).trim()}%`);
        where.push(
          `(st.admission_no ILIKE $${params.length} OR COALESCE(st.roll_no, '') ILIKE $${params.length} OR p.first_name ILIKE $${params.length} OR COALESCE(p.last_name, '') ILIKE $${params.length} OR c.code ILIKE $${params.length} OR c.title ILIKE $${params.length})`
        );
      }

      const whereSql = where.join(' AND ');
      const countRes = await query(
        `SELECT COUNT(*)::int AS cnt
         FROM course_registration cr
         JOIN course_offering co ON co.id = cr.offering_id
         JOIN course c ON c.id = co.course_id
         JOIN student st ON st.id = cr.student_id
         JOIN person p ON p.id = st.person_id
         WHERE ${whereSql}`,
        params
      );
      const total = countRes.rows[0]?.cnt ?? 0;

      const rowsRes = await query(
        `SELECT
           cr.id::text,
           cr.offering_id::text,
           cr.student_id::text,
           cr.attempt_type,
           st.admission_no,
           st.roll_no,
           st.enrollment_no,
           trim(concat(p.first_name, ' ', COALESCE(p.last_name, ''))) AS student_name,
           p.email AS student_email,
           p.phone AS student_phone,
           c.id::text AS course_id,
           c.code AS course_code,
           c.title AS course_title,
           c.course_kind,
           c.credits::text AS credits,
           c.is_elective,
           t.name AS term_name,
           s.name AS section_name
         FROM course_registration cr
         JOIN course_offering co ON co.id = cr.offering_id
         JOIN course c ON c.id = co.course_id
         JOIN term t ON t.id = co.term_id
         LEFT JOIN section s ON s.id = co.section_id
         JOIN student st ON st.id = cr.student_id
         JOIN person p ON p.id = st.person_id
         WHERE ${whereSql}
         ORDER BY c.code ASC, st.roll_no NULLS LAST, st.admission_no ASC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      );

      return { data: rowsRes.rows, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
    });
  }

  async exportCourseRegistrations(q: Record<string, any> = {}, user?: any) {
    const list = await this.listCourseRegistrations({ ...q, page: 1, limit: 200 });
    return this.tenantDb.execute(async ({ query }) => {
      const header = ['registration_id', 'course_code', 'course_title', 'term_name', 'section_name', 'admission_no', 'roll_no', 'student_name', 'attempt_type'];
      const csv = [
        header.join(','),
        ...list.data.map((r: any) =>
          [r.id, r.course_code, r.course_title, r.term_name, r.section_name || '', r.admission_no, r.roll_no || '', r.student_name, r.attempt_type]
            .map((v) => this.escapeCsv(v))
            .join(',')
        ),
      ].join('\n');
      const exp = await this.recordExportJobInTx(query, 'course_registrations_export', 'csv', q, Buffer.from(csv, 'utf8'), user?.userId);
      return { csv, export_job_id: exp.jobId, file_id: exp.fileId, total_rows: list.data.length };
    });
  }

  async getCourseRegistration(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT cr.id::text, cr.offering_id::text, cr.student_id::text, cr.attempt_type,
                st.admission_no, st.roll_no, trim(concat(p.first_name, ' ', COALESCE(p.last_name, ''))) AS student_name,
                c.code AS course_code, c.title AS course_title
         FROM course_registration cr
         JOIN course_offering co ON co.id = cr.offering_id
         JOIN course c ON c.id = co.course_id
         JOIN student st ON st.id = cr.student_id
         JOIN person p ON p.id = st.person_id
         WHERE cr.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Course Registration Not Found', code: 'COURSE_REGISTRATION_NOT_FOUND', message: `Registration '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async createCourseRegistrations(dto: CreateCourseRegistrationDto) {
    const rawIds = [
      ...(dto.student_id ? [dto.student_id] : []),
      ...(Array.isArray(dto.student_ids) ? dto.student_ids : []),
    ];
    const studentIds = Array.from(new Set(rawIds.map((x) => Number(x)).filter((n) => !Number.isNaN(n) && n > 0)));
    if (studentIds.length === 0) {
      throw new HttpException(
        { title: 'Students Required', code: 'STUDENT_IDS_REQUIRED', message: 'Provide student_id or student_ids.' },
        HttpStatus.BAD_REQUEST
      );
    }

    const attemptType = dto.attempt_type || 'regular';
    if (!ATTEMPT_TYPES.includes(attemptType)) {
      throw new HttpException(
        { title: 'Invalid Attempt Type', code: 'INVALID_ATTEMPT_TYPE', message: 'attempt_type must be regular, backlog, or improvement.' },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      await this.ensureTenantRecord(query, 'course_offering', dto.offering_id, 'OFFERING_NOT_FOUND', 'Course offering');

      const registrations: any[] = [];
      for (const sid of studentIds) {
        await this.ensureTenantRecord(query, 'student', sid, 'STUDENT_NOT_FOUND', 'Student');
        const ins = await query(
          `INSERT INTO course_registration (student_id, offering_id, attempt_type)
           VALUES ($1, $2, $3)
           ON CONFLICT (student_id, offering_id) DO UPDATE SET attempt_type = EXCLUDED.attempt_type
           RETURNING id::text, student_id::text, offering_id::text, attempt_type`,
          [sid, Number(dto.offering_id), attemptType]
        );
        registrations.push(ins.rows[0]);
      }

      return {
        id: registrations[0]?.id,
        offering_id: String(dto.offering_id),
        registered_count: registrations.length,
        registrations,
      };
    });
  }

  async updateCourseRegistration(id: string, dto: UpdateCourseRegistrationDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE course_registration
         SET attempt_type = $1
         WHERE id = $2
         RETURNING id::text, student_id::text, offering_id::text, attempt_type`,
        [dto.attempt_type, Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Course Registration Not Found', code: 'COURSE_REGISTRATION_NOT_FOUND', message: `Registration '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async deleteCourseRegistration(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`DELETE FROM course_registration WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Course Registration Not Found', code: 'COURSE_REGISTRATION_NOT_FOUND', message: `Registration '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id };
    });
  }

  // =========================================================================
  // 10. OFFERING FACULTY & BULK FACULTY IMPORT (Academic Planning V2 & V3)
  // =========================================================================

  async listOfferingFaculty(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const params: any[] = [];
      const where: string[] = ['1 = 1'];

      if (q.offering_id && q.offering_id !== 'all') {
        params.push(Number(q.offering_id));
        where.push(`ofa.offering_id = $${params.length}`);
      }
      if (q.employee_id && q.employee_id !== 'all') {
        params.push(Number(q.employee_id));
        where.push(`ofa.employee_id = $${params.length}`);
      }
      if (q.role && q.role !== 'all') {
        params.push(String(q.role));
        where.push(`ofa.role = $${params.length}`);
      }
      if (q.course_kind && q.course_kind !== 'all') {
        params.push(String(q.course_kind));
        where.push(`c.course_kind = $${params.length}`);
      }
      if (q.search && String(q.search).trim()) {
        params.push(`%${String(q.search).trim()}%`);
        where.push(
          `(c.code ILIKE $${params.length} OR c.title ILIKE $${params.length} OR emp.employee_code ILIKE $${params.length} OR per.first_name ILIKE $${params.length} OR COALESCE(per.last_name, '') ILIKE $${params.length})`
        );
      }

      const whereSql = where.join(' AND ');
      const countRes = await query(
        `SELECT COUNT(*)::int AS cnt
         FROM offering_faculty ofa
         JOIN course_offering co ON co.id = ofa.offering_id
         JOIN course c ON c.id = co.course_id
         JOIN employee emp ON emp.id = ofa.employee_id
         JOIN person per ON per.id = emp.person_id
         WHERE ${whereSql}`,
        params
      );
      const total = countRes.rows[0]?.cnt ?? 0;

      const rowsRes = await query(
        `SELECT
           ofa.offering_id::text,
           ofa.employee_id::text,
           ofa.role,
           ofa.from_date::text AS from_date,
           ofa.to_date::text AS to_date,
           emp.employee_code,
           emp.designation,
           trim(concat(per.first_name, ' ', COALESCE(per.last_name, ''))) AS faculty_name,
           per.email AS faculty_email,
           c.id::text AS course_id,
           c.code AS course_code,
           c.title AS course_title,
           c.course_kind,
           c.is_elective,
           t.name AS term_name,
           ay.label AS academic_year_label,
           s.name AS section_name
         FROM offering_faculty ofa
         JOIN course_offering co ON co.id = ofa.offering_id
         JOIN course c ON c.id = co.course_id
         JOIN term t ON t.id = co.term_id
         JOIN academic_year ay ON ay.id = t.academic_year_id
         LEFT JOIN section s ON s.id = co.section_id
         JOIN employee emp ON emp.id = ofa.employee_id
         JOIN person per ON per.id = emp.person_id
         WHERE ${whereSql}
         ORDER BY c.code ASC, ofa.from_date DESC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      );

      return {
        data: rowsRes.rows.map((r: any) => ({
          ...r,
          from_date_ist: this.formatIstDate(r.from_date),
          to_date_ist: this.formatIstDate(r.to_date),
        })),
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      };
    });
  }

  async exportOfferingFaculty(q: Record<string, any> = {}, user?: any) {
    const list = await this.listOfferingFaculty({ ...q, page: 1, limit: 200 });
    return this.tenantDb.execute(async ({ query }) => {
      const header = [
        'course_code',
        'course_title',
        'course_kind',
        'is_elective',
        'academic_year',
        'term_name',
        'section_name',
        'employee_code',
        'faculty_name',
        'role',
        'from_date',
        'to_date',
      ];
      const csv = [
        header.join(','),
        ...list.data.map((r: any) =>
          [
            r.course_code,
            r.course_title,
            r.course_kind,
            r.is_elective,
            r.academic_year_label,
            r.term_name,
            r.section_name || '',
            r.employee_code,
            r.faculty_name,
            r.role,
            r.from_date,
            r.to_date || '',
          ]
            .map((v) => this.escapeCsv(v))
            .join(',')
        ),
      ].join('\n');
      const exp = await this.recordExportJobInTx(query, 'offering_faculty_export', 'csv', q, Buffer.from(csv, 'utf8'), user?.userId);
      return { csv, export_job_id: exp.jobId, file_id: exp.fileId, total_rows: list.data.length };
    });
  }

  async getOfferingFacultyItem(offeringId: string, employeeId: string, fromDate: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT ofa.offering_id::text, ofa.employee_id::text, ofa.role,
                ofa.from_date::text AS from_date, ofa.to_date::text AS to_date,
                emp.employee_code, trim(concat(per.first_name, ' ', COALESCE(per.last_name, ''))) AS faculty_name,
                c.code AS course_code, c.title AS course_title
         FROM offering_faculty ofa
         JOIN course_offering co ON co.id = ofa.offering_id
         JOIN course c ON c.id = co.course_id
         JOIN employee emp ON emp.id = ofa.employee_id
         JOIN person per ON per.id = emp.person_id
         WHERE ofa.offering_id = $1 AND ofa.employee_id = $2 AND ofa.from_date = $3::date`,
        [Number(offeringId), Number(employeeId), fromDate]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Faculty Assignment Not Found', code: 'OFFERING_FACULTY_NOT_FOUND', message: 'Faculty assignment not found.' },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async assignOfferingFaculty(dto: CreateOfferingFacultyDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const offRes = await query(
        `SELECT co.id, t.starts_on, c.course_kind
         FROM course_offering co
         JOIN term t ON t.id = co.term_id
         JOIN course c ON c.id = co.course_id
         WHERE co.id = $1`,
        [Number(dto.offering_id)]
      );
      if (offRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Course Offering Not Found', code: 'OFFERING_NOT_FOUND', message: `Offering '${dto.offering_id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      await this.ensureTenantRecord(query, 'employee', dto.employee_id, 'EMPLOYEE_NOT_FOUND', 'Employee');

      const role = dto.role || (offRes.rows[0].course_kind === 'practical' ? 'lab' : 'primary');
      if (!FACULTY_ROLES.includes(role)) {
        throw new HttpException(
          { title: 'Invalid Faculty Role', code: 'INVALID_FACULTY_ROLE', message: 'Role must be primary, co_teacher, or lab.' },
          HttpStatus.BAD_REQUEST
        );
      }

      const fromDate =
        dto.from_date ||
        this.formatIsoDate(offRes.rows[0].starts_on) ||
        new Date().toISOString().slice(0, 10);

      const ins = await query(
        `INSERT INTO offering_faculty (offering_id, employee_id, role, from_date, to_date)
         VALUES ($1, $2, $3, $4::date, $5::date)
         ON CONFLICT (offering_id, employee_id, from_date) DO UPDATE
           SET role = EXCLUDED.role, to_date = EXCLUDED.to_date
         RETURNING offering_id::text, employee_id::text, role, from_date::text AS from_date, to_date::text AS to_date`,
        [Number(dto.offering_id), Number(dto.employee_id), role, fromDate, dto.to_date || null]
      );
      return ins.rows[0];
    });
  }

  async updateOfferingFaculty(offeringId: string, employeeId: string, fromDate: string, dto: UpdateOfferingFacultyDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE offering_faculty
         SET role = COALESCE($1, role),
             to_date = $2::date
         WHERE offering_id = $3 AND employee_id = $4 AND from_date = $5::date
         RETURNING offering_id::text, employee_id::text, role, from_date::text AS from_date, to_date::text AS to_date`,
        [
          dto.role || null,
          dto.to_date === undefined ? null : dto.to_date,
          Number(offeringId),
          Number(employeeId),
          fromDate,
        ]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Faculty Assignment Not Found', code: 'OFFERING_FACULTY_NOT_FOUND', message: 'Faculty assignment not found.' },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async removeOfferingFaculty(offeringId: string, employeeId: string, fromDate: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `DELETE FROM offering_faculty
         WHERE offering_id = $1 AND employee_id = $2 AND from_date = $3::date
         RETURNING offering_id::text`,
        [Number(offeringId), Number(employeeId), fromDate]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Faculty Assignment Not Found', code: 'OFFERING_FACULTY_NOT_FOUND', message: 'Faculty assignment not found.' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, offering_id: offeringId, employee_id: employeeId, from_date: fromDate };
    });
  }

  /**
   * Feature Point: Bulk Faculty Import for Subject Assignment (Academic Planning V2 & V3)
   */
  getFacultyAssignmentImportTemplate(): string {
    return [
      'course_code,term_name,section_name,employee_code,role,from_date,to_date,batch_name',
      'CSE-201,Semester 1,Division A,EMP-001,primary,2026-06-01,,',
      'CSE-303EL,Semester 1,Division A,EMP-002,lab,2026-06-01,,Elective Lab Batch P1',
    ].join('\n');
  }

  async importFacultyAssignments(dto: ImportFacultyAssignmentCsvDto, user?: any) {
    const parsedRows = this.parseCsvRows(dto.csv);
    if (parsedRows.length === 0) {
      throw new HttpException(
        { title: 'Empty CSV Import', code: 'EMPTY_CSV_IMPORT', message: 'CSV file must contain a header row and at least one data row.' },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      const csvBytes = Buffer.from(dto.csv, 'utf8');

      const sfRes = await query(
        `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
         VALUES ($1, $2, 'text/csv', $3, $4)
         RETURNING id`,
        [`imports/course_management/faculty_import_${Date.now()}.csv`, 'faculty_assignment_import.csv', csvBytes.byteLength, uid]
      );
      const fileId = Number(sfRes.rows[0].id);

      const errors: Array<{ row: number; course_code: string; employee_code: string; error: string }> = [];
      let okRows = 0;

      for (let idx = 0; idx < parsedRows.length; idx++) {
        const r = parsedRows[idx];
        const rowNo = idx + 2; // 1-indexed including header
        const offeringIdRaw = (r.offering_id || '').trim();
        const courseCode = (r.course_code || '').trim();
        const termName = (r.term_name || '').trim();
        const sectionName = (r.section_name || '').trim();
        const employeeCode = (r.employee_code || '').trim();
        const role = ((r.role || 'primary').trim().toLowerCase() || 'primary') as any;
        const fromDateRaw = (r.from_date || '').trim();
        const toDateRaw = (r.to_date || '').trim();
        const batchName = (r.batch_name || '').trim();

        if (!FACULTY_ROLES.includes(role)) {
          errors.push({
            row: rowNo,
            course_code: courseCode,
            employee_code: employeeCode,
            error: `Invalid role '${role}'. Allowed values: primary, co_teacher, lab.`,
          });
          continue;
        }

        if (fromDateRaw && !/^\d{4}-\d{2}-\d{2}$/.test(fromDateRaw)) {
          errors.push({
            row: rowNo,
            course_code: courseCode,
            employee_code: employeeCode,
            error: `Invalid from_date '${fromDateRaw}'. Expected YYYY-MM-DD.`,
          });
          continue;
        }
        if (toDateRaw && !/^\d{4}-\d{2}-\d{2}$/.test(toDateRaw)) {
          errors.push({
            row: rowNo,
            course_code: courseCode,
            employee_code: employeeCode,
            error: `Invalid to_date '${toDateRaw}'. Expected YYYY-MM-DD.`,
          });
          continue;
        }

        // Resolve employee
        if (!employeeCode) {
          errors.push({
            row: rowNo,
            course_code: courseCode,
            employee_code: '',
            error: 'Missing employee_code.',
          });
          continue;
        }

        const empRes = await query(
          `SELECT e.id
           FROM employee e
           JOIN person p ON p.id = e.person_id
           WHERE lower(e.employee_code) = lower($1) OR lower(COALESCE(p.email::text, '')) = lower($1)
           LIMIT 1`,
          [employeeCode]
        );
        if (empRes.rows.length === 0) {
          errors.push({
            row: rowNo,
            course_code: courseCode,
            employee_code: employeeCode,
            error: `Employee '${employeeCode}' not found.`,
          });
          continue;
        }
        const empId = Number(empRes.rows[0].id);

        // Resolve course_offering (supports V2 course_code+term_name+section_name OR direct offering_id)
        let offRow: any = null;
        if (offeringIdRaw && /^\d+$/.test(offeringIdRaw)) {
          const oRes = await query(
            `SELECT co.id, t.starts_on
             FROM course_offering co JOIN term t ON t.id = co.term_id
             WHERE co.id = $1`,
            [Number(offeringIdRaw)]
          );
          offRow = oRes.rows[0] || null;
        } else if (courseCode) {
          const oRes = await query(
            `SELECT co.id, t.starts_on
             FROM course_offering co
             JOIN course c ON c.id = co.course_id
             JOIN term t ON t.id = co.term_id
             JOIN academic_year ay ON ay.id = t.academic_year_id
             LEFT JOIN section s ON s.id = co.section_id
             WHERE lower(c.code) = lower($1)
               AND ($2::text = '' OR lower(t.name) = lower($2))
               AND ($3::text = '' OR lower(COALESCE(s.name, '')) = lower($3))
             ORDER BY ay.is_current DESC, ay.starts_on DESC, co.id DESC
             LIMIT 1`,
            [courseCode, termName, sectionName]
          );
          offRow = oRes.rows[0] || null;
        }

        if (!offRow) {
          errors.push({
            row: rowNo,
            course_code: courseCode || offeringIdRaw,
            employee_code: employeeCode,
            error: `Course offering not found for course '${courseCode || offeringIdRaw}'${termName ? ` in '${termName}'` : ''}${sectionName ? ` (${sectionName})` : ''}.`,
          });
          continue;
        }

        const fromDate = fromDateRaw || this.formatIsoDate(offRow.starts_on) || new Date().toISOString().slice(0, 10);
        await query(
          `INSERT INTO offering_faculty (offering_id, employee_id, role, from_date, to_date)
           VALUES ($1, $2, $3, $4::date, $5::date)
           ON CONFLICT (offering_id, employee_id, from_date) DO UPDATE
             SET role = EXCLUDED.role, to_date = EXCLUDED.to_date`,
          [Number(offRow.id), empId, role, fromDate, toDateRaw || null]
        );

        // Academic Planning V3: if batch_name is provided, assign faculty to that offering_batch (creating batch if needed)
        if (batchName) {
          const exBatch = await query(
            `SELECT id FROM offering_batch WHERE offering_id = $1 AND lower(name) = lower($2)`,
            [Number(offRow.id), batchName]
          );
          if (exBatch.rows.length > 0) {
            await query(`UPDATE offering_batch SET employee_id = $1 WHERE id = $2`, [empId, exBatch.rows[0].id]);
          } else {
            await query(`INSERT INTO offering_batch (offering_id, name, employee_id) VALUES ($1, $2, $3)`, [
              Number(offRow.id),
              batchName,
              empId,
            ]);
          }
        }

        okRows++;
      }

      const status = errors.length > 0 && okRows === 0 ? 'failed' : 'done';
      const jobRes = await query(
        `INSERT INTO import_job (
           module_code, entity, file_id, mode, status, total_rows, ok_rows, error_rows, errors, created_by, finished_at
         )
         VALUES ('course_management', 'offering_faculty', $1, $2, $3, $4, $5, $6, $7::jsonb, $8, now())
         RETURNING id::text`,
        [fileId, dto.mode || 'upsert', status, parsedRows.length, okRows, errors.length, JSON.stringify(errors), uid]
      );

      const errorCsv =
        errors.length > 0
          ? [
              'row,course_code,employee_code,error',
              ...errors.map((e) =>
                [e.row, e.course_code, e.employee_code, e.error].map((v) => this.escapeCsv(v)).join(',')
              ),
            ].join('\n')
          : null;

      return {
        import_job_id: jobRes.rows[0].id,
        status,
        total_rows: parsedRows.length,
        ok_rows: okRows,
        error_rows: errors.length,
        errors,
        error_csv: errorCsv,
      };
    });
  }

  async getImportJobErrorCsv(jobId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT id::text, errors FROM import_job WHERE id = $1 AND module_code = 'course_management'`,
        [Number(jobId)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Import Job Not Found', code: 'IMPORT_JOB_NOT_FOUND', message: `Import job '${jobId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const errs: any[] = Array.isArray(res.rows[0].errors) ? res.rows[0].errors : [];
      return [
        'row,course_code,employee_code,error',
        ...errs.map((e) => [e.row, e.course_code, e.employee_code, e.error].map((v) => this.escapeCsv(v)).join(',')),
      ].join('\n');
    });
  }

  // =========================================================================
  // 11. SKILLS & COURSE SKILLS (skill, course_skill)
  // =========================================================================

  async listSkills(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const params: any[] = [];
      const where: string[] = ['1 = 1'];

      if (q.search && String(q.search).trim()) {
        params.push(`%${String(q.search).trim()}%`);
        where.push(`(sk.name ILIKE $${params.length} OR COALESCE(sk.category, '') ILIKE $${params.length})`);
      }
      if (q.category && q.category !== 'all') {
        params.push(String(q.category));
        where.push(`sk.category = $${params.length}`);
      }

      const whereSql = where.join(' AND ');
      const countRes = await query(`SELECT COUNT(*)::int AS cnt FROM skill sk WHERE ${whereSql}`, params);
      const total = countRes.rows[0]?.cnt ?? 0;

      const rowsRes = await query(
        `SELECT
           sk.id::text,
           sk.name,
           sk.category,
           (SELECT COUNT(*)::int FROM course_skill cs WHERE cs.skill_id = sk.id) AS courses_count
         FROM skill sk
         WHERE ${whereSql}
         ORDER BY sk.name ASC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      );

      return { data: rowsRes.rows, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
    });
  }

  async exportSkills(q: Record<string, any> = {}, user?: any) {
    const list = await this.listSkills({ ...q, page: 1, limit: 200 });
    return this.tenantDb.execute(async ({ query }) => {
      const header = ['id', 'name', 'category', 'courses_count'];
      const csv = [
        header.join(','),
        ...list.data.map((r: any) =>
          [r.id, r.name, r.category || '', r.courses_count].map((v) => this.escapeCsv(v)).join(',')
        ),
      ].join('\n');
      const exp = await this.recordExportJobInTx(query, 'skills_export', 'csv', q, Buffer.from(csv, 'utf8'), user?.userId);
      return { csv, export_job_id: exp.jobId, file_id: exp.fileId, total_rows: list.data.length };
    });
  }

  async getSkill(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`SELECT id::text, name, category FROM skill WHERE id = $1`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Skill Not Found', code: 'SKILL_NOT_FOUND', message: `Skill '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async createSkill(dto: CreateSkillDto) {
    const name = (dto.name || '').trim();
    if (!name) {
      throw new HttpException(
        { title: 'Skill Name Required', code: 'INVALID_SKILL_NAME', message: 'Skill name is required.' },
        HttpStatus.BAD_REQUEST
      );
    }
    return this.tenantDb.execute(async ({ query }) => {
      const dup = await query(`SELECT id FROM skill WHERE lower(name) = lower($1)`, [name]);
      if (dup.rows.length > 0) {
        throw new HttpException(
          { title: 'Duplicate Skill', code: 'DUPLICATE_SKILL', message: `Skill '${name}' already exists.` },
          HttpStatus.CONFLICT
        );
      }
      const res = await query(
        `INSERT INTO skill (name, category) VALUES ($1, $2) RETURNING id::text, name, category`,
        [name, dto.category?.trim() || null]
      );
      return res.rows[0];
    });
  }

  async updateSkill(id: string, dto: UpdateSkillDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE skill
         SET name = COALESCE($1, name),
             category = CASE WHEN $2::boolean THEN $3 ELSE category END
         WHERE id = $4
         RETURNING id::text, name, category`,
        [dto.name ? dto.name.trim() : null, dto.category !== undefined, dto.category?.trim() || null, Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Skill Not Found', code: 'SKILL_NOT_FOUND', message: `Skill '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async deleteSkill(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      await query(`DELETE FROM course_skill WHERE skill_id = $1`, [Number(id)]);
      const res = await query(`DELETE FROM skill WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Skill Not Found', code: 'SKILL_NOT_FOUND', message: `Skill '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id };
    });
  }

  // --- course_skill ---

  async listCourseSkills(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const params: any[] = [];
      const where: string[] = ['1 = 1'];

      if (q.course_id && q.course_id !== 'all') {
        params.push(Number(q.course_id));
        where.push(`cs.course_id = $${params.length}`);
      }
      if (q.skill_id && q.skill_id !== 'all') {
        params.push(Number(q.skill_id));
        where.push(`cs.skill_id = $${params.length}`);
      }
      if (q.search && String(q.search).trim()) {
        params.push(`%${String(q.search).trim()}%`);
        where.push(`(c.code ILIKE $${params.length} OR c.title ILIKE $${params.length} OR sk.name ILIKE $${params.length})`);
      }

      const whereSql = where.join(' AND ');
      const countRes = await query(
        `SELECT COUNT(*)::int AS cnt
         FROM course_skill cs
         JOIN course c ON c.id = cs.course_id
         JOIN skill sk ON sk.id = cs.skill_id
         WHERE ${whereSql}`,
        params
      );
      const total = countRes.rows[0]?.cnt ?? 0;

      const rowsRes = await query(
        `SELECT
           cs.course_id::text,
           c.code AS course_code,
           c.title AS course_title,
           cs.skill_id::text,
           sk.name AS skill_name,
           sk.category AS skill_category
         FROM course_skill cs
         JOIN course c ON c.id = cs.course_id
         JOIN skill sk ON sk.id = cs.skill_id
         WHERE ${whereSql}
         ORDER BY c.code ASC, sk.name ASC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      );

      return { data: rowsRes.rows, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
    });
  }

  async exportCourseSkills(q: Record<string, any> = {}, user?: any) {
    const list = await this.listCourseSkills({ ...q, page: 1, limit: 200 });
    return this.tenantDb.execute(async ({ query }) => {
      const header = ['course_code', 'course_title', 'skill_name', 'skill_category'];
      const csv = [
        header.join(','),
        ...list.data.map((r: any) =>
          [r.course_code, r.course_title, r.skill_name, r.skill_category || ''].map((v) => this.escapeCsv(v)).join(',')
        ),
      ].join('\n');
      const exp = await this.recordExportJobInTx(query, 'course_skills_export', 'csv', q, Buffer.from(csv, 'utf8'), user?.userId);
      return { csv, export_job_id: exp.jobId, file_id: exp.fileId, total_rows: list.data.length };
    });
  }

  async getCourseSkill(courseId: string, skillId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT cs.course_id::text, c.code AS course_code, c.title AS course_title,
                cs.skill_id::text, sk.name AS skill_name, sk.category AS skill_category
         FROM course_skill cs
         JOIN course c ON c.id = cs.course_id
         JOIN skill sk ON sk.id = cs.skill_id
         WHERE cs.course_id = $1 AND cs.skill_id = $2`,
        [Number(courseId), Number(skillId)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Course Skill Mapping Not Found', code: 'COURSE_SKILL_NOT_FOUND', message: 'Course skill mapping not found.' },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async createCourseSkill(dto: CreateCourseSkillDto) {
    return this.tenantDb.execute(async ({ query }) => {
      await this.ensureTenantRecord(query, 'course', dto.course_id, 'COURSE_NOT_FOUND', 'Course');
      await this.ensureTenantRecord(query, 'skill', dto.skill_id, 'SKILL_NOT_FOUND', 'Skill');
      await query(
        `INSERT INTO course_skill (course_id, skill_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [Number(dto.course_id), Number(dto.skill_id)]
      );
      return { course_id: String(dto.course_id), skill_id: String(dto.skill_id) };
    });
  }

  async updateCourseSkill(courseId: string, skillId: string, dto: UpdateCourseSkillDto) {
    return this.tenantDb.execute(async ({ query }) => {
      await this.ensureTenantRecord(query, 'skill', dto.skill_id, 'SKILL_NOT_FOUND', 'Skill');
      const res = await query(
        `UPDATE course_skill
         SET skill_id = $1
         WHERE course_id = $2 AND skill_id = $3
         RETURNING course_id::text, skill_id::text`,
        [Number(dto.skill_id), Number(courseId), Number(skillId)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Course Skill Mapping Not Found', code: 'COURSE_SKILL_NOT_FOUND', message: 'Course skill mapping not found.' },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async deleteCourseSkill(courseId: string, skillId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `DELETE FROM course_skill WHERE course_id = $1 AND skill_id = $2 RETURNING course_id::text`,
        [Number(courseId), Number(skillId)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Course Skill Mapping Not Found', code: 'COURSE_SKILL_NOT_FOUND', message: 'Course skill mapping not found.' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, course_id: courseId, skill_id: skillId };
    });
  }

  // =========================================================================
  // 12. ACCREDITATION & ACADEMIC PLANNING REPORTS (CBCS & Experiential Learning)
  // =========================================================================

  /**
   * Report 1:
   * Average Percentage of Courses that include Experiential Learning through
   * Project work / Field work / Internship Report
   */
  async getExperientialLearningReport(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const ayId = q.academic_year_id && q.academic_year_id !== 'all' ? Number(q.academic_year_id) : null;
      const deptId = q.department_id && q.department_id !== 'all' ? Number(q.department_id) : null;
      const progId = q.program_id && q.program_id !== 'all' ? Number(q.program_id) : null;

      // Year-wise percentage across academic years having offerings
      const yearWiseRes = await query(
        `SELECT
           ay.id::text AS academic_year_id,
           ay.label AS academic_year_label,
           COUNT(DISTINCT c.id)::int AS total_courses,
           COUNT(DISTINCT c.id) FILTER (WHERE c.is_experiential = true)::int AS experiential_courses
         FROM academic_year ay
         JOIN term t ON t.academic_year_id = ay.id
         JOIN course_offering co ON co.term_id = t.id
         JOIN course c ON c.id = co.course_id
         WHERE c.is_active = true
           AND ($1::bigint IS NULL OR ay.id = $1)
           AND ($2::bigint IS NULL OR c.department_id = $2)
           AND ($3::bigint IS NULL OR EXISTS (
             SELECT 1 FROM curriculum_course cc WHERE cc.course_id = c.id AND cc.program_id = $3
           ))
         GROUP BY ay.id, ay.label, ay.starts_on
         ORDER BY ay.starts_on DESC, ay.id DESC`,
        [ayId, deptId, progId]
      );

      const yearWise = yearWiseRes.rows.map((yr: any) => ({
        ...yr,
        percentage: this.formatPct(yr.experiential_courses, yr.total_courses),
      }));

      // Overall catalog summary & itemized active courses matching filters
      const coursesRes = await query(
        `SELECT
           c.id::text,
           c.code,
           c.title,
           c.course_kind,
           c.course_type,
           c.credits::text AS credits,
           c.is_elective,
           c.is_experiential,
           d.code AS department_code,
           d.name AS department_name,
           COALESCE((
             SELECT string_agg(DISTINCT p.code, ', ' ORDER BY p.code)
             FROM curriculum_course cc JOIN program p ON p.id = cc.program_id
             WHERE cc.course_id = c.id
           ), '') AS programme_codes,
           COALESCE((
             SELECT string_agg(DISTINCT sk.name, ', ' ORDER BY sk.name)
             FROM course_skill cs JOIN skill sk ON sk.id = cs.skill_id
             WHERE cs.course_id = c.id
           ), '') AS mapped_skills
         FROM course c
         JOIN department d ON d.id = c.department_id
         WHERE c.is_active = true
           AND ($1::bigint IS NULL OR EXISTS (
             SELECT 1 FROM course_offering co JOIN term t ON t.id = co.term_id
             WHERE co.course_id = c.id AND t.academic_year_id = $1
           ))
           AND ($2::bigint IS NULL OR c.department_id = $2)
           AND ($3::bigint IS NULL OR EXISTS (
             SELECT 1 FROM curriculum_course cc WHERE cc.course_id = c.id AND cc.program_id = $3
           ))
         ORDER BY c.is_experiential DESC, d.code ASC, c.code ASC`,
        [ayId, deptId, progId]
      );

      const totalCatalogCourses = coursesRes.rows.length;
      const experientialCatalogCourses = coursesRes.rows.filter((c: any) => c.is_experiential).length;

      let averagePercentage: string;
      if (yearWise.length > 0) {
        const sumScaled = yearWise.reduce(
          (acc: number, yr: any) => acc + Math.round((yr.experiential_courses * 10000) / Math.max(1, yr.total_courses)),
          0
        );
        const avgScaled = Math.round(sumScaled / yearWise.length);
        averagePercentage = `${Math.floor(avgScaled / 100)}.${String(avgScaled % 100).padStart(2, '0')}`;
      } else {
        averagePercentage = this.formatPct(experientialCatalogCourses, totalCatalogCourses);
      }

      return {
        summary: {
          academic_years_evaluated: yearWise.length,
          total_distinct_courses: totalCatalogCourses,
          experiential_courses_count: experientialCatalogCourses,
          catalog_percentage: this.formatPct(experientialCatalogCourses, totalCatalogCourses),
          average_percentage: averagePercentage,
        },
        year_wise: yearWise,
        courses: coursesRes.rows,
      };
    });
  }

  async exportExperientialLearningReport(q: Record<string, any> = {}, user?: any) {
    const rep = await this.getExperientialLearningReport(q);
    return this.tenantDb.execute(async ({ query }) => {
      const header = [
        'course_code',
        'course_title',
        'department_code',
        'programme_codes',
        'course_kind',
        'credits',
        'is_elective',
        'is_experiential',
        'mapped_skills',
      ];
      const csv = [
        `# Average Percentage of Experiential Learning Courses: ${rep.summary.average_percentage}%`,
        header.join(','),
        ...rep.courses.map((c: any) =>
          [
            c.code,
            c.title,
            c.department_code,
            c.programme_codes,
            c.course_kind,
            c.credits,
            c.is_elective,
            c.is_experiential,
            c.mapped_skills,
          ]
            .map((v) => this.escapeCsv(v))
            .join(',')
        ),
      ].join('\n');
      const exp = await this.recordExportJobInTx(
        query,
        'experiential_learning_report',
        'csv',
        q,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { csv, export_job_id: exp.jobId, file_id: exp.fileId, summary: rep.summary };
    });
  }

  /**
   * Report 2:
   * Percentage of Programmes in which Choice Based Credit System (CBCS) /
   * Elective Course System Implemented Report
   */
  async getCbcsImplementationReport(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const ayId = q.academic_year_id && q.academic_year_id !== 'all' ? Number(q.academic_year_id) : null;
      const deptId = q.department_id && q.department_id !== 'all' ? Number(q.department_id) : null;
      const level = q.level && q.level !== 'all' ? String(q.level) : null;

      const progsRes = await query(
        `SELECT
           p.id::text AS program_id,
           p.code AS program_code,
           p.name AS program_name,
           p.level,
           p.duration_terms,
           d.code AS department_code,
           d.name AS department_name,
           COUNT(DISTINCT cc.course_id)::int AS curriculum_courses_count,
           COALESCE(SUM(c.credits), 0)::numeric(8,1)::text AS total_curriculum_credits,
           COUNT(DISTINCT cc.course_id) FILTER (WHERE cc.is_elective = true OR c.is_elective = true)::int AS elective_courses_count,
           (
             SELECT COUNT(DISTINCT cg.id)::int
             FROM course_group cg
             LEFT JOIN section s ON s.id = cg.section_id
             LEFT JOIN batch b ON b.id = s.batch_id
             LEFT JOIN term t ON t.id = cg.term_id
             WHERE (
               b.program_id = p.id
               OR EXISTS (
                 SELECT 1 FROM course_group_item cgi
                 JOIN curriculum_course cc2 ON cc2.course_id = cgi.course_id
                 WHERE cgi.course_group_id = cg.id AND cc2.program_id = p.id
               )
             )
             AND ($1::bigint IS NULL OR t.academic_year_id = $1 OR cg.term_id IS NULL)
           ) AS elective_groups_count,
           (
             SELECT COUNT(DISTINCT cr.id)::int
             FROM course_registration cr
             JOIN course_offering co ON co.id = cr.offering_id
             JOIN course c2 ON c2.id = co.course_id
             JOIN term t2 ON t2.id = co.term_id
             LEFT JOIN section s2 ON s2.id = co.section_id
             LEFT JOIN batch b2 ON b2.id = s2.batch_id
             WHERE c2.is_elective = true
               AND (
                 b2.program_id = p.id
                 OR EXISTS (SELECT 1 FROM curriculum_course cc3 WHERE cc3.course_id = c2.id AND cc3.program_id = p.id)
               )
               AND ($1::bigint IS NULL OR t2.academic_year_id = $1)
           ) AS elective_registrations_count
         FROM program p
         JOIN department d ON d.id = p.department_id
         LEFT JOIN curriculum_course cc ON cc.program_id = p.id
         LEFT JOIN course c ON c.id = cc.course_id AND c.is_active = true
         WHERE p.is_active = true
           AND ($2::bigint IS NULL OR p.department_id = $2)
           AND ($3::text IS NULL OR p.level = $3)
         GROUP BY p.id, p.code, p.name, p.level, p.duration_terms, d.code, d.name
         ORDER BY d.code ASC, p.code ASC`,
        [ayId, deptId, level]
      );

      const programmes = progsRes.rows.map((r: any) => {
        const hasCredits = Number(r.total_curriculum_credits || '0') > 0;
        const hasElectives = (r.elective_courses_count ?? 0) > 0 || (r.elective_groups_count ?? 0) > 0;
        return {
          ...r,
          cbcs_implemented: hasCredits && hasElectives,
        };
      });

      const totalProgrammes = programmes.length;
      const cbcsProgrammes = programmes.filter((p: any) => p.cbcs_implemented).length;

      return {
        summary: {
          total_programmes: totalProgrammes,
          cbcs_implemented_programmes: cbcsProgrammes,
          non_cbcs_programmes: totalProgrammes - cbcsProgrammes,
          cbcs_percentage: this.formatPct(cbcsProgrammes, totalProgrammes),
        },
        programmes,
      };
    });
  }

  async exportCbcsImplementationReport(q: Record<string, any> = {}, user?: any) {
    const rep = await this.getCbcsImplementationReport(q);
    return this.tenantDb.execute(async ({ query }) => {
      const header = [
        'program_code',
        'program_name',
        'department_code',
        'level',
        'duration_terms',
        'curriculum_courses_count',
        'total_credits',
        'elective_courses_count',
        'elective_groups_count',
        'elective_registrations_count',
        'cbcs_implemented',
      ];
      const csv = [
        `# Percentage of Programmes Implementing CBCS / Elective System: ${rep.summary.cbcs_percentage}%`,
        header.join(','),
        ...rep.programmes.map((p: any) =>
          [
            p.program_code,
            p.program_name,
            p.department_code,
            p.level,
            p.duration_terms,
            p.curriculum_courses_count,
            p.total_curriculum_credits,
            p.elective_courses_count,
            p.elective_groups_count,
            p.elective_registrations_count,
            p.cbcs_implemented ? 'Yes' : 'No',
          ]
            .map((v) => this.escapeCsv(v))
            .join(',')
        ),
      ].join('\n');

      const exp = await this.recordExportJobInTx(
        query,
        'cbcs_implementation_report',
        'csv',
        q,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { csv, export_job_id: exp.jobId, file_id: exp.fileId, summary: rep.summary };
    });
  }

  // =========================================================================
  // 13. EDITABLE DOCUMENT_TEMPLATE & WORKER PDF PRINT
  // =========================================================================

  private async ensureDefaultPrintTemplateInTx(query: any, userId?: number | null) {
    const res = await query(
      `SELECT * FROM document_template
       WHERE module_code = 'course_management' AND is_active = true
       ORDER BY is_default DESC, id ASC
       LIMIT 1`
    );
    if (res.rows.length > 0) return res.rows[0];

    const ins = await query(
      `INSERT INTO document_template (
         module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
       )
       VALUES (
         'course_management', 'other', 'Official Academic Course Planning, CBCS & Experiential Learning Report',
         'A4', 'portrait',
         jsonb_build_object(
           'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}}) — {{report_title}}</h2><p style="font-size:11px;color:#5D676E;margin:2px 0;">Academic Scope: {{academic_year_label}}</p></header>',
           'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Campus ERP Academic Planning & Accreditation Dossier | Printed {{printed_timestamp}}</footer>'
         ),
         '<div><h3>Summary Indicators</h3>{{summary_kpis_html}}<h3>Detailed Academic Breakdown</h3>{{report_table_html}}</div>',
         ARRAY['institute_name','institute_code','academic_year_label','report_title','summary_kpis_html','report_table_html','printed_timestamp'],
         true, true, $1
       )
       RETURNING *`,
      [userId || null]
    );
    return ins.rows[0];
  }

  async listTemplates() {
    return this.tenantDb.execute(async ({ query }) => {
      await this.ensureDefaultPrintTemplateInTx(query);
      const res = await query(
        `SELECT id::text, name, kind, page_size, orientation, layout, body_html, parameters, is_default, is_active
         FROM document_template
         WHERE module_code = 'course_management' AND is_active = true
         ORDER BY is_default DESC, id ASC`
      );
      return { data: res.rows, total: res.rows.length };
    });
  }

  async upsertTemplate(dto: UpsertCourseManagementTemplateDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      if (dto.is_default) {
        await query(`UPDATE document_template SET is_default = false WHERE module_code = 'course_management'`);
      }

      const layout = {
        header_html:
          dto.header_html ||
          '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}}) — {{report_title}}</h2></header>',
        footer_html:
          dto.footer_html ||
          '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Printed {{printed_timestamp}}</footer>',
      };
      const defaultBody =
        '<div><h3>Summary Indicators</h3>{{summary_kpis_html}}<h3>Detailed Academic Breakdown</h3>{{report_table_html}}</div>';

      if (dto.id) {
        const upd = await query(
          `UPDATE document_template
           SET name = $1,
               orientation = COALESCE($2, orientation),
               layout = $3::jsonb,
               body_html = COALESCE($4, body_html),
               is_default = COALESCE($5, is_default)
           WHERE id = $6 AND module_code = 'course_management'
           RETURNING id::text, name, orientation, layout, body_html, is_default`,
          [
            dto.name.trim(),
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
           'course_management', 'other', $1, 'A4', $2, $3::jsonb, $4,
           ARRAY['institute_name','institute_code','academic_year_label','report_title','summary_kpis_html','report_table_html','printed_timestamp'],
           $5, true, $6
         )
         RETURNING id::text, name, orientation, layout, body_html, is_default`,
        [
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

  async printReport(dto: PrintCourseManagementReportDto, user?: any) {
    const reportType = dto.report_type || 'experiential_learning';

    const expReport =
      reportType === 'experiential_learning' ? await this.getExperientialLearningReport(dto as any) : null;
    const cbcsReport =
      reportType === 'cbcs_implementation' ? await this.getCbcsImplementationReport(dto as any) : null;
    const overviewData =
      reportType === 'course_overview' ? await this.listOfferings({ ...(dto as any), page: 1, limit: 150 }) : null;

    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      let tmplRow = await this.ensureDefaultPrintTemplateInTx(query, uid);
      if (dto.template_id) {
        const tRes = await query(
          `SELECT * FROM document_template WHERE id = $1 AND module_code = 'course_management'`,
          [Number(dto.template_id)]
        );
        if (tRes.rows[0]) tmplRow = tRes.rows[0];
      }

      const instRes = await query(`SELECT code, name FROM institution WHERE id = app_current_institution()`);
      const instName = instRes.rows[0]?.name || 'Campus ERP Institution';
      const instCode = instRes.rows[0]?.code || 'CAMPUS';

      let ayLabel = 'All Academic Years';
      if (dto.academic_year_id) {
        const ayR = await query(`SELECT label FROM academic_year WHERE id = $1`, [Number(dto.academic_year_id)]);
        if (ayR.rows[0]?.label) ayLabel = ayR.rows[0].label;
      }

      let reportTitle = 'Experiential Learning Courses Report';
      let summaryHtml = '';
      let tableHtml = '';

      if (expReport) {
        reportTitle =
          'Average Percentage of Courses Including Experiential Learning (Project / Field Work / Internship)';
        summaryHtml = `<p><strong>Average Percentage Across Academic Years:</strong> ${expReport.summary.average_percentage}% | <strong>Experiential Courses:</strong> ${expReport.summary.experiential_courses_count} of ${expReport.summary.total_distinct_courses}</p>`;
        tableHtml = `<table border="1" cellspacing="0" cellpadding="5" width="100%"><thead><tr><th>Code</th><th>Course Title</th><th>Department</th><th>Kind</th><th>Credits</th><th>Experiential</th></tr></thead><tbody>${expReport.courses
          .map(
            (c: any) =>
              `<tr><td>${c.code}</td><td>${c.title}</td><td>${c.department_code}</td><td>${c.course_kind}</td><td>${c.credits}</td><td>${
                c.is_experiential ? 'Yes' : 'No'
              }</td></tr>`
          )
          .join('')}</tbody></table>`;
      } else if (cbcsReport) {
        reportTitle = 'Percentage of Programmes Implementing CBCS / Elective Course System';
        summaryHtml = `<p><strong>CBCS Implementation Percentage:</strong> ${cbcsReport.summary.cbcs_percentage}% | <strong>CBCS Programmes:</strong> ${cbcsReport.summary.cbcs_implemented_programmes} of ${cbcsReport.summary.total_programmes}</p>`;
        tableHtml = `<table border="1" cellspacing="0" cellpadding="5" width="100%"><thead><tr><th>Programme</th><th>Department</th><th>Total Courses</th><th>Total Credits</th><th>Elective Courses</th><th>CBCS Status</th></tr></thead><tbody>${cbcsReport.programmes
          .map(
            (p: any) =>
              `<tr><td>${p.program_code} — ${p.program_name}</td><td>${p.department_code}</td><td>${p.curriculum_courses_count}</td><td>${p.total_curriculum_credits}</td><td>${p.elective_courses_count}</td><td>${
                p.cbcs_implemented ? 'Implemented' : 'Not Implemented'
              }</td></tr>`
          )
          .join('')}</tbody></table>`;
      } else if (overviewData) {
        reportTitle = 'Semester Course Planning & Faculty Allocation Summary';
        summaryHtml = `<p><strong>Total Offerings:</strong> ${overviewData.total}</p>`;
        tableHtml = `<table border="1" cellspacing="0" cellpadding="5" width="100%"><thead><tr><th>Code</th><th>Title</th><th>Kind</th><th>Credits</th><th>Semester / Group</th><th>Registered Students</th></tr></thead><tbody>${overviewData.data
          .map(
            (o: any) =>
              `<tr><td>${o.course_code}</td><td>${o.course_title}</td><td>${o.course_kind}</td><td>${o.credits}</td><td>${o.term_name} (${
                o.section_name || 'All'
              })</td><td>${o.registered_students_count}</td></tr>`
          )
          .join('')}</tbody></table>`;
      }

      const vars = {
        institute_name: instName,
        institute_code: instCode,
        academic_year_label: ayLabel,
        report_title: reportTitle,
        summary_kpis_html: summaryHtml,
        report_table_html: tableHtml,
        printed_timestamp: this.formatIstDateTime(new Date()) || '',
      };

      const headerHtml = this.interpolate(tmplRow.layout?.header_html || '', vars);
      const bodyHtml = this.interpolate(tmplRow.body_html || '', vars);
      const footerHtml = this.interpolate(tmplRow.layout?.footer_html || '', vars);

      const renderedHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>${headerHtml}${bodyHtml}${footerHtml}</body></html>`;
      const pdfBuf = this.buildValidPdfBuffer(renderedHtml, tmplRow.orientation || 'portrait');
      const exp = await this.recordExportJobInTx(
        query,
        `print_${reportType}`,
        'pdf',
        dto as any,
        pdfBuf,
        user?.userId
      );

      return {
        template_id: String(tmplRow.id),
        template_name: tmplRow.name,
        orientation: tmplRow.orientation || 'portrait',
        export_job_id: exp.jobId,
        file_id: exp.fileId,
        rendered_html: renderedHtml,
        pdf_base64: pdfBuf.toString('base64'),
      };
    });
  }
}
