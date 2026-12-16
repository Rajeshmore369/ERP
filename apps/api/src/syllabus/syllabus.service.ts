import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { TenantDbService } from '../database/tenant-db.service.js';
import {
  CreateSyllabusUnitDto,
  UpdateSyllabusUnitDto,
  CreateSyllabusTopicDto,
  UpdateSyllabusTopicDto,
  AssignTopicInstructorDto,
  BulkAssignTopicInstructorDto,
  UpsertSyllabusEditAccessDto,
  ToggleSyllabusEditAccessDto,
  BulkToggleSyllabusEditAccessDto,
  CreateCourseOutcomeDto,
  UpdateCourseOutcomeDto,
  ReorderCourseOutcomesDto,
  CreateLearningOutcomeDto,
  UpdateLearningOutcomeDto,
  ImportSyllabusCsvDto,
  UpdateStudentOutcomeVisibilityDto,
  UpsertCustomSyllabusTypeDto,
  UpsertSyllabusTemplateDto,
  PrintSyllabusDto,
} from './dto/syllabus.dto.js';

@Injectable()
export class SyllabusService {
  constructor(private readonly tenantDb: TenantDbService) {}

  // =========================================================================
  // HELPERS: ADMIN CHECK, EDIT-ACCESS ENFORCEMENT, HOURS, DATES, CSV & PDF
  // =========================================================================

  isCollegeAdminUser(user?: any): boolean {
    if (!user) return false;
    if (user.isPlatformOperator) return true;
    const roles: string[] = Array.isArray(user.roles) ? user.roles : [];
    return roles.some((r) => ['College admin', 'college_admin', 'superadmin', 'Admin'].includes(r));
  }

  /**
   * Business Rule 1:
   * When syllabus_edit_access is closed only admins can change units and topics.
   */
  private async assertSyllabusEditAccessOpenInTx(
    query: any,
    user: any,
    courseId: number,
    offeringId?: string | number | null
  ): Promise<void> {
    if (this.isCollegeAdminUser(user)) {
      return;
    }

    if (offeringId) {
      const offAccess = await query(
        `SELECT is_open FROM syllabus_edit_access WHERE offering_id = $1`,
        [Number(offeringId)]
      );
      if (offAccess.rows.length > 0 && offAccess.rows[0].is_open === false) {
        throw new HttpException(
          {
            title: 'Syllabus Edit Access Closed',
            code: 'SYLLABUS_EDIT_ACCESS_CLOSED',
            message:
              'Syllabus addition and editing access is closed for this course offering. Only college administrators can change units and topics.',
          },
          HttpStatus.FORBIDDEN
        );
      }
    }

    const closedCourseOff = await query(
      `SELECT sea.offering_id
       FROM syllabus_edit_access sea
       JOIN course_offering co ON co.id = sea.offering_id
       WHERE co.course_id = $1 AND sea.is_open = false
       LIMIT 1`,
      [courseId]
    );

    if (closedCourseOff.rows.length > 0) {
      throw new HttpException(
        {
          title: 'Syllabus Edit Access Closed',
          code: 'SYLLABUS_EDIT_ACCESS_CLOSED',
          message:
            'Syllabus addition and editing access is closed for this course. Only college administrators can change units and topics.',
        },
        HttpStatus.FORBIDDEN
      );
    }
  }

  validateOptionalHours(raw?: number | string | null): string | null {
    if (raw === undefined || raw === null || String(raw).trim() === '') return null;
    const str = String(raw).trim();
    if (!/^\d{1,4}(\.\d)?$/.test(str)) {
      throw new HttpException(
        {
          title: 'Invalid Planned Hours',
          code: 'INVALID_PLANNED_HOURS',
          message: 'Planned hours must be a non-negative number with at most one decimal place (for example 2.5 or 12).',
        },
        HttpStatus.BAD_REQUEST
      );
    }
    const [w, d] = str.split('.');
    return `${Number(w)}.${d ?? '0'}`;
  }

  validateOptionalBloomLevel(val?: number | null): number | null {
    if (val === undefined || val === null) return null;
    const n = Number(val);
    if (!Number.isInteger(n) || n < 1 || n > 6) {
      throw new HttpException(
        {
          title: 'Invalid Bloom Level',
          code: 'INVALID_BLOOM_LEVEL',
          message: 'Course outcome Bloom taxonomy level must be an integer between 1 and 6.',
        },
        HttpStatus.BAD_REQUEST
      );
    }
    return n;
  }

  validateOptionalTargetPct(raw?: number | string | null): string | null {
    if (raw === undefined || raw === null || String(raw).trim() === '') return '60.00';
    const num = Number(raw);
    if (Number.isNaN(num) || num < 0 || num > 100) {
      throw new HttpException(
        {
          title: 'Invalid Target Percentage',
          code: 'INVALID_TARGET_PCT',
          message: 'Target percentage must be between 0 and 100.',
        },
        HttpStatus.BAD_REQUEST
      );
    }
    return num.toFixed(2);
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

    const streamContent = `BT /F1 10 Tf 36 760 Td (${plainText || 'Campus ERP Syllabus Dossier'}) Tj ET`;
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
    const storageKey = `exports/syllabus/${fileName}`;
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
       VALUES ('syllabus', $1, $2, $3::jsonb, 'done', $4, $5)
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

  private async readOutcomeVisibilityInTx(query: any) {
    const res = await query(
      `SELECT value FROM module_setting
       WHERE module_code = 'syllabus' AND key = 'student_outcome_visibility'`
    );
    const val = res.rows[0]?.value || {};
    return {
      show_co_to_students: val.show_co_to_students !== undefined ? Boolean(val.show_co_to_students) : true,
      show_lo_to_students: val.show_lo_to_students !== undefined ? Boolean(val.show_lo_to_students) : true,
      hidden_course_ids: Array.isArray(val.hidden_course_ids)
        ? val.hidden_course_ids.map((x: any) => String(x))
        : [],
    };
  }

  // =========================================================================
  // 1. SYLLABUS MANAGEMENT OVERVIEW & COURSE SYLLABUS TREE
  // =========================================================================

  async getOverview(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const deptId = q.department_id && q.department_id !== 'all' ? Number(q.department_id) : null;
      const courseId = q.course_id && q.course_id !== 'all' ? Number(q.course_id) : null;

      const deptsRes = await query(
        `SELECT id::text, code, name FROM department WHERE is_active = true ORDER BY name ASC`
      );
      const coursesRes = await query(
        `SELECT c.id::text, c.code, c.title, c.course_kind, c.credits::text AS credits,
                c.is_elective, c.is_experiential, c.department_id::text,
                d.code AS department_code, d.name AS department_name
         FROM course c
         JOIN department d ON d.id = c.department_id
         WHERE c.is_active = true
           AND ($1::bigint IS NULL OR c.department_id = $1)
         ORDER BY c.code ASC`,
        [deptId]
      );
      const employeesRes = await query(
        `SELECT e.id::text, e.employee_code, e.designation,
                trim(concat(p.first_name, ' ', COALESCE(p.last_name, ''))) AS full_name
         FROM employee e
         JOIN person p ON p.id = e.person_id
         WHERE e.left_on IS NULL
         ORDER BY p.first_name ASC, p.last_name ASC`
      );
      const customTypesRes = await query(
        `SELECT id::text, code, label, sort_order, is_active
         FROM lookup_value
         WHERE list_code = 'syllabus_type' AND is_active = true
         ORDER BY sort_order ASC, label ASC`
      );
      const templatesRes = await query(
        `SELECT id::text, name, orientation, layout, body_html, parameters, is_default
         FROM document_template
         WHERE module_code = 'syllabus' AND is_active = true
         ORDER BY is_default DESC, id ASC`
      );

      const kpiRes = await query(
        `SELECT
           (SELECT COUNT(DISTINCT su.course_id)::int
            FROM syllabus_unit su JOIN course c ON c.id = su.course_id
            WHERE ($1::bigint IS NULL OR c.department_id = $1)
              AND ($2::bigint IS NULL OR c.id = $2)) AS courses_with_syllabus,
           (SELECT COUNT(*)::int
            FROM syllabus_unit su JOIN course c ON c.id = su.course_id
            WHERE ($1::bigint IS NULL OR c.department_id = $1)
              AND ($2::bigint IS NULL OR c.id = $2)) AS total_units,
           (SELECT COUNT(*)::int
            FROM syllabus_topic st JOIN syllabus_unit su ON su.id = st.unit_id JOIN course c ON c.id = su.course_id
            WHERE st.parent_topic_id IS NULL
              AND ($1::bigint IS NULL OR c.department_id = $1)
              AND ($2::bigint IS NULL OR c.id = $2)) AS total_topics,
           (SELECT COUNT(*)::int
            FROM syllabus_topic st JOIN syllabus_unit su ON su.id = st.unit_id JOIN course c ON c.id = su.course_id
            WHERE st.parent_topic_id IS NOT NULL
              AND ($1::bigint IS NULL OR c.department_id = $1)
              AND ($2::bigint IS NULL OR c.id = $2)) AS total_subtopics,
           (SELECT COUNT(*)::int
            FROM syllabus_topic st JOIN syllabus_unit su ON su.id = st.unit_id JOIN course c ON c.id = su.course_id
            WHERE st.instructor_employee_id IS NOT NULL
              AND ($1::bigint IS NULL OR c.department_id = $1)
              AND ($2::bigint IS NULL OR c.id = $2)) AS topics_with_instructor,
           (SELECT COUNT(*)::int
            FROM syllabus_topic st JOIN syllabus_unit su ON su.id = st.unit_id JOIN course c ON c.id = su.course_id
            WHERE st.is_covered = true
              AND ($1::bigint IS NULL OR c.department_id = $1)
              AND ($2::bigint IS NULL OR c.id = $2)) AS covered_topics,
           (SELECT COALESCE(SUM(su.planned_hours), 0)::numeric(8,1)::text
            FROM syllabus_unit su JOIN course c ON c.id = su.course_id
            WHERE ($1::bigint IS NULL OR c.department_id = $1)
              AND ($2::bigint IS NULL OR c.id = $2)) AS total_planned_hours,
           (SELECT COUNT(*)::int
            FROM course_outcome co JOIN course c ON c.id = co.course_id
            WHERE ($1::bigint IS NULL OR c.department_id = $1)
              AND ($2::bigint IS NULL OR c.id = $2)) AS total_course_outcomes,
           (SELECT COUNT(*)::int
            FROM learning_outcome lo JOIN course c ON c.id = lo.course_id
            WHERE ($1::bigint IS NULL OR c.department_id = $1)
              AND ($2::bigint IS NULL OR c.id = $2)) AS total_learning_outcomes,
           (SELECT COUNT(*)::int
            FROM course_offering cof
            LEFT JOIN syllabus_edit_access sea ON sea.offering_id = cof.id
            JOIN course c ON c.id = cof.course_id
            WHERE COALESCE(sea.is_open, true) = true
              AND ($1::bigint IS NULL OR c.department_id = $1)
              AND ($2::bigint IS NULL OR c.id = $2)) AS open_offerings_count,
           (SELECT COUNT(*)::int
            FROM course_offering cof
            JOIN syllabus_edit_access sea ON sea.offering_id = cof.id
            JOIN course c ON c.id = cof.course_id
            WHERE sea.is_open = false
              AND ($1::bigint IS NULL OR c.department_id = $1)
              AND ($2::bigint IS NULL OR c.id = $2)) AS closed_offerings_count`,
        [deptId, courseId]
      );

      const courseMatrixRes = await query(
        `SELECT
           c.id::text AS course_id,
           c.code AS course_code,
           c.title AS course_title,
           c.course_kind,
           c.credits::text AS credits,
           d.code AS department_code,
           (SELECT COUNT(*)::int FROM syllabus_unit su WHERE su.course_id = c.id) AS units_count,
           (SELECT COUNT(*)::int FROM syllabus_topic st JOIN syllabus_unit su ON su.id = st.unit_id WHERE su.course_id = c.id AND st.parent_topic_id IS NULL) AS topics_count,
           (SELECT COUNT(*)::int FROM syllabus_topic st JOIN syllabus_unit su ON su.id = st.unit_id WHERE su.course_id = c.id AND st.parent_topic_id IS NOT NULL) AS subtopics_count,
           (SELECT COALESCE(SUM(su.planned_hours), 0)::numeric(8,1)::text FROM syllabus_unit su WHERE su.course_id = c.id) AS planned_hours,
           (SELECT COUNT(*)::int FROM course_outcome co WHERE co.course_id = c.id) AS co_count,
           (SELECT COUNT(*)::int FROM learning_outcome lo WHERE lo.course_id = c.id) AS lo_count,
           NOT EXISTS (
             SELECT 1 FROM syllabus_edit_access sea
             JOIN course_offering cof ON cof.id = sea.offering_id
             WHERE cof.course_id = c.id AND sea.is_open = false
           ) AS edit_access_open
         FROM course c
         JOIN department d ON d.id = c.department_id
         WHERE c.is_active = true
           AND ($1::bigint IS NULL OR c.department_id = $1)
           AND ($2::bigint IS NULL OR c.id = $2)
         ORDER BY c.code ASC`,
        [deptId, courseId]
      );

      const visibility = await this.readOutcomeVisibilityInTx(query);

      return {
        kpis: kpiRes.rows[0] || {},
        course_syllabus_summary: courseMatrixRes.rows,
        outcome_visibility: visibility,
        lookups: {
          departments: deptsRes.rows,
          courses: coursesRes.rows,
          employees: employeesRes.rows,
          custom_syllabus_types: customTypesRes.rows,
        },
        templates: templatesRes.rows,
      };
    });
  }

  async getCourseSyllabusTree(courseId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const cRes = await query(
        `SELECT c.id::text, c.code, c.title, c.course_kind, c.course_type, c.credits::text AS credits,
                c.is_elective, c.is_experiential, d.code AS department_code, d.name AS department_name
         FROM course c
         JOIN department d ON d.id = c.department_id
         WHERE c.id = $1`,
        [Number(courseId)]
      );
      if (cRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Course Not Found', code: 'COURSE_NOT_FOUND', message: `Course '${courseId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      const unitsRes = await query(
        `SELECT su.id::text, su.course_id::text, su.seq, su.title,
                su.planned_hours::text AS planned_hours,
                su.syllabus_type_id::text, lv.label AS syllabus_type_label
         FROM syllabus_unit su
         LEFT JOIN lookup_value lv ON lv.id = su.syllabus_type_id
         WHERE su.course_id = $1
         ORDER BY su.seq ASC, su.id ASC`,
        [Number(courseId)]
      );

      const topicsRes = await query(
        `SELECT st.id::text, st.unit_id::text, st.seq, st.title,
                st.parent_topic_id::text,
                st.instructor_employee_id::text,
                emp.employee_code AS instructor_code,
                CASE WHEN per.id IS NOT NULL THEN trim(concat(per.first_name, ' ', COALESCE(per.last_name, ''))) ELSE NULL END AS instructor_name,
                st.planned_hours::text AS planned_hours,
                st.is_covered
         FROM syllabus_topic st
         JOIN syllabus_unit su ON su.id = st.unit_id
         LEFT JOIN employee emp ON emp.id = st.instructor_employee_id
         LEFT JOIN person per ON per.id = emp.person_id
         WHERE su.course_id = $1
         ORDER BY st.parent_topic_id NULLS FIRST, st.seq ASC, st.id ASC`,
        [Number(courseId)]
      );

      const cosRes = await query(
        `SELECT id::text, course_id::text, code, statement, bloom_level,
                target_pct::text AS target_pct, seq
         FROM course_outcome
         WHERE course_id = $1
         ORDER BY seq ASC, code ASC, id ASC`,
        [Number(courseId)]
      );

      const losRes = await query(
        `SELECT lo.id::text, lo.course_id::text, lo.unit_id::text, su.title AS unit_title,
                lo.code, lo.statement, lo.bloom_level, lo.co_id::text, co.code AS co_code, lo.seq
         FROM learning_outcome lo
         LEFT JOIN syllabus_unit su ON su.id = lo.unit_id
         LEFT JOIN course_outcome co ON co.id = lo.co_id
         WHERE lo.course_id = $1
         ORDER BY COALESCE(su.seq, 0) ASC, lo.seq ASC, lo.code ASC, lo.id ASC`,
        [Number(courseId)]
      );

      const offeringsRes = await query(
        `SELECT cof.id::text AS offering_id, t.name AS term_name, ay.label AS academic_year_label,
                s.name AS section_name, cof.status,
                COALESCE(sea.is_open, true) AS is_open,
                sea.changed_at
         FROM course_offering cof
         JOIN term t ON t.id = cof.term_id
         JOIN academic_year ay ON ay.id = t.academic_year_id
         LEFT JOIN section s ON s.id = cof.section_id
         LEFT JOIN syllabus_edit_access sea ON sea.offering_id = cof.id
         WHERE cof.course_id = $1
         ORDER BY ay.starts_on DESC, t.seq ASC, cof.id ASC`,
        [Number(courseId)]
      );

      // Build hierarchical units -> topics -> subtopics
      const subtopicsByParent = new Map<string, any[]>();
      const topTopicsByUnit = new Map<string, any[]>();

      for (const tp of topicsRes.rows) {
        if (tp.parent_topic_id) {
          const arr = subtopicsByParent.get(tp.parent_topic_id) || [];
          arr.push(tp);
          subtopicsByParent.set(tp.parent_topic_id, arr);
        } else {
          const arr = topTopicsByUnit.get(tp.unit_id) || [];
          arr.push({ ...tp, subtopics: [] });
          topTopicsByUnit.set(tp.unit_id, arr);
        }
      }

      const units = unitsRes.rows.map((u: any) => {
        const unitTopics = (topTopicsByUnit.get(u.id) || []).map((t: any) => ({
          ...t,
          subtopics: subtopicsByParent.get(t.id) || [],
        }));
        return {
          ...u,
          topics: unitTopics,
          learning_outcomes: losRes.rows.filter((lo: any) => lo.unit_id === u.id),
        };
      });

      const editAccessOpen = !offeringsRes.rows.some((o: any) => o.is_open === false);

      return {
        course: cRes.rows[0],
        edit_access_open: editAccessOpen,
        offerings: offeringsRes.rows.map((o: any) => ({
          ...o,
          changed_at_ist: this.formatIstDateTime(o.changed_at),
        })),
        units,
        course_outcomes: cosRes.rows,
        learning_outcomes: losRes.rows,
      };
    });
  }

  // =========================================================================
  // 2. CUSTOM SYLLABUS TYPES (lookup_value: syllabus_type)
  // =========================================================================

  async listCustomSyllabusTypes() {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT id::text, list_code, code, label, sort_order, is_active
         FROM lookup_value
         WHERE list_code = 'syllabus_type'
         ORDER BY sort_order ASC, label ASC`
      );
      return { data: res.rows, total: res.rows.length };
    });
  }

  async createCustomSyllabusType(dto: UpsertCustomSyllabusTypeDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const label = (dto.label || '').trim();
      if (!label) {
        throw new HttpException(
          { title: 'Invalid Label', code: 'INVALID_SYLLABUS_TYPE', message: 'Syllabus type label is required.' },
          HttpStatus.BAD_REQUEST
        );
      }
      const res = await query(
        `INSERT INTO lookup_value (list_code, code, label, sort_order, is_active)
         VALUES ('syllabus_type', $1, $2, $3, $4)
         RETURNING id::text, list_code, code, label, sort_order, is_active`,
        [dto.code?.trim() || null, label, dto.sort_order ?? 0, dto.is_active ?? true]
      );
      return res.rows[0];
    });
  }

  async updateCustomSyllabusType(id: string, dto: UpsertCustomSyllabusTypeDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE lookup_value
         SET code = COALESCE($1, code),
             label = COALESCE($2, label),
             sort_order = COALESCE($3, sort_order),
             is_active = COALESCE($4, is_active)
         WHERE id = $5 AND list_code = 'syllabus_type'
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
          { title: 'Syllabus Type Not Found', code: 'SYLLABUS_TYPE_NOT_FOUND', message: 'Custom syllabus type not found.' },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async deleteCustomSyllabusType(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE lookup_value SET is_active = false WHERE id = $1 AND list_code = 'syllabus_type' RETURNING id::text`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Syllabus Type Not Found', code: 'SYLLABUS_TYPE_NOT_FOUND', message: 'Custom syllabus type not found.' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id };
    });
  }

  // =========================================================================
  // 3. SYLLABUS UNITS (syllabus_unit)
  // =========================================================================

  async listUnits(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const params: any[] = [];
      const where: string[] = ['1 = 1'];

      if (q.course_id && q.course_id !== 'all') {
        params.push(Number(q.course_id));
        where.push(`su.course_id = $${params.length}`);
      }
      if (q.syllabus_type_id && q.syllabus_type_id !== 'all') {
        params.push(Number(q.syllabus_type_id));
        where.push(`su.syllabus_type_id = $${params.length}`);
      }
      if (q.search && String(q.search).trim()) {
        params.push(`%${String(q.search).trim()}%`);
        where.push(`(su.title ILIKE $${params.length} OR c.code ILIKE $${params.length} OR c.title ILIKE $${params.length})`);
      }

      const whereSql = where.join(' AND ');
      const countRes = await query(
        `SELECT COUNT(*)::int AS cnt
         FROM syllabus_unit su JOIN course c ON c.id = su.course_id
         WHERE ${whereSql}`,
        params
      );
      const total = countRes.rows[0]?.cnt ?? 0;

      const sortDir = String(q.sort_dir || 'asc').toLowerCase() === 'desc' ? 'DESC' : 'ASC';
      const rowsRes = await query(
        `SELECT
           su.id::text,
           su.course_id::text,
           c.code AS course_code,
           c.title AS course_title,
           su.seq,
           su.title,
           su.planned_hours::text AS planned_hours,
           su.syllabus_type_id::text,
           lv.label AS syllabus_type_label,
           (SELECT COUNT(*)::int FROM syllabus_topic st WHERE st.unit_id = su.id AND st.parent_topic_id IS NULL) AS topics_count,
           (SELECT COUNT(*)::int FROM syllabus_topic st WHERE st.unit_id = su.id AND st.parent_topic_id IS NOT NULL) AS subtopics_count
         FROM syllabus_unit su
         JOIN course c ON c.id = su.course_id
         LEFT JOIN lookup_value lv ON lv.id = su.syllabus_type_id
         WHERE ${whereSql}
         ORDER BY c.code ASC, su.seq ${sortDir}, su.id ASC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      );

      return { data: rowsRes.rows, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
    });
  }

  async exportUnits(q: Record<string, any> = {}, user?: any) {
    const list = await this.listUnits({ ...q, page: 1, limit: 200 });
    return this.tenantDb.execute(async ({ query }) => {
      const header = ['unit_id', 'course_code', 'course_title', 'seq', 'unit_title', 'planned_hours', 'syllabus_type', 'topics_count', 'subtopics_count'];
      const csv = [
        header.join(','),
        ...list.data.map((r: any) =>
          [
            r.id,
            r.course_code,
            r.course_title,
            r.seq,
            r.title,
            r.planned_hours || '',
            r.syllabus_type_label || '',
            r.topics_count,
            r.subtopics_count,
          ]
            .map((v) => this.escapeCsv(v))
            .join(',')
        ),
      ].join('\n');
      const exp = await this.recordExportJobInTx(query, 'syllabus_units_export', 'csv', q, Buffer.from(csv, 'utf8'), user?.userId);
      return { csv, export_job_id: exp.jobId, file_id: exp.fileId, total_rows: list.data.length };
    });
  }

  async getUnit(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT su.id::text, su.course_id::text, c.code AS course_code, c.title AS course_title,
                su.seq, su.title, su.planned_hours::text AS planned_hours,
                su.syllabus_type_id::text, lv.label AS syllabus_type_label
         FROM syllabus_unit su
         JOIN course c ON c.id = su.course_id
         LEFT JOIN lookup_value lv ON lv.id = su.syllabus_type_id
         WHERE su.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Syllabus Unit Not Found', code: 'SYLLABUS_UNIT_NOT_FOUND', message: `Unit '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async createUnit(dto: CreateSyllabusUnitDto, user?: any) {
    const plannedHours = this.validateOptionalHours(dto.planned_hours);
    const title = (dto.title || '').trim();
    if (!title) {
      throw new HttpException(
        { title: 'Unit Title Required', code: 'INVALID_UNIT_TITLE', message: 'Syllabus unit title is required.' },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      await this.ensureTenantRecord(query, 'course', dto.course_id, 'COURSE_NOT_FOUND', 'Course');
      if (dto.syllabus_type_id) {
        await this.ensureTenantRecord(query, 'lookup_value', dto.syllabus_type_id, 'SYLLABUS_TYPE_NOT_FOUND', 'Syllabus type');
      }

      // Business Rule 1 check
      await this.assertSyllabusEditAccessOpenInTx(query, user, Number(dto.course_id), dto.offering_id);

      const ins = await query(
        `INSERT INTO syllabus_unit (course_id, seq, title, planned_hours, syllabus_type_id)
         VALUES ($1, $2, $3, $4::numeric(5,1), $5)
         RETURNING id::text, course_id::text, seq, title, planned_hours::text AS planned_hours, syllabus_type_id::text`,
        [
          Number(dto.course_id),
          Number(dto.seq) || 1,
          title,
          plannedHours,
          dto.syllabus_type_id ? Number(dto.syllabus_type_id) : null,
        ]
      );
      return ins.rows[0];
    });
  }

  async updateUnit(id: string, dto: UpdateSyllabusUnitDto, user?: any) {
    const plannedHours = dto.planned_hours !== undefined ? this.validateOptionalHours(dto.planned_hours) : undefined;

    return this.tenantDb.execute(async ({ query }) => {
      const ex = await query(`SELECT * FROM syllabus_unit WHERE id = $1`, [Number(id)]);
      if (ex.rows.length === 0) {
        throw new HttpException(
          { title: 'Syllabus Unit Not Found', code: 'SYLLABUS_UNIT_NOT_FOUND', message: `Unit '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      if (dto.syllabus_type_id) {
        await this.ensureTenantRecord(query, 'lookup_value', dto.syllabus_type_id, 'SYLLABUS_TYPE_NOT_FOUND', 'Syllabus type');
      }

      // Business Rule 1 check
      await this.assertSyllabusEditAccessOpenInTx(query, user, Number(ex.rows[0].course_id), dto.offering_id);

      const upd = await query(
        `UPDATE syllabus_unit
         SET seq = COALESCE($1, seq),
             title = COALESCE($2, title),
             planned_hours = $3::numeric(5,1),
             syllabus_type_id = $4
         WHERE id = $5
         RETURNING id::text, course_id::text, seq, title, planned_hours::text AS planned_hours, syllabus_type_id::text`,
        [
          dto.seq !== undefined ? Number(dto.seq) : null,
          dto.title ? dto.title.trim() : null,
          plannedHours !== undefined ? plannedHours : ex.rows[0].planned_hours,
          dto.syllabus_type_id === null
            ? null
            : dto.syllabus_type_id !== undefined
            ? Number(dto.syllabus_type_id)
            : ex.rows[0].syllabus_type_id,
          Number(id),
        ]
      );
      return upd.rows[0];
    });
  }

  async deleteUnit(id: string, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const ex = await query(`SELECT id, course_id FROM syllabus_unit WHERE id = $1`, [Number(id)]);
      if (ex.rows.length === 0) {
        throw new HttpException(
          { title: 'Syllabus Unit Not Found', code: 'SYLLABUS_UNIT_NOT_FOUND', message: `Unit '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      // Business Rule 1 check
      await this.assertSyllabusEditAccessOpenInTx(query, user, Number(ex.rows[0].course_id));

      await query(`UPDATE learning_outcome SET unit_id = NULL WHERE unit_id = $1`, [Number(id)]);
      await query(`DELETE FROM syllabus_unit WHERE id = $1`, [Number(id)]);
      return { deleted: true, id };
    });
  }

  // =========================================================================
  // 4. SYLLABUS TOPICS, SUBTOPICS & ASSIGN INSTRUCTOR (syllabus_topic)
  // =========================================================================

  async listTopics(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const params: any[] = [];
      const where: string[] = ['1 = 1'];

      if (q.course_id && q.course_id !== 'all') {
        params.push(Number(q.course_id));
        where.push(`su.course_id = $${params.length}`);
      }
      if (q.unit_id && q.unit_id !== 'all') {
        params.push(Number(q.unit_id));
        where.push(`st.unit_id = $${params.length}`);
      }
      if (q.instructor_employee_id && q.instructor_employee_id !== 'all') {
        params.push(Number(q.instructor_employee_id));
        where.push(`st.instructor_employee_id = $${params.length}`);
      }
      if (q.kind === 'topic') {
        where.push(`st.parent_topic_id IS NULL`);
      } else if (q.kind === 'subtopic') {
        where.push(`st.parent_topic_id IS NOT NULL`);
      }
      if (q.is_covered !== undefined && q.is_covered !== 'all' && q.is_covered !== '') {
        params.push(String(q.is_covered) === 'true');
        where.push(`st.is_covered = $${params.length}`);
      }
      if (q.search && String(q.search).trim()) {
        params.push(`%${String(q.search).trim()}%`);
        where.push(
          `(st.title ILIKE $${params.length} OR su.title ILIKE $${params.length} OR c.code ILIKE $${params.length})`
        );
      }

      const whereSql = where.join(' AND ');
      const countRes = await query(
        `SELECT COUNT(*)::int AS cnt
         FROM syllabus_topic st
         JOIN syllabus_unit su ON su.id = st.unit_id
         JOIN course c ON c.id = su.course_id
         WHERE ${whereSql}`,
        params
      );
      const total = countRes.rows[0]?.cnt ?? 0;

      const rowsRes = await query(
        `SELECT
           st.id::text,
           st.unit_id::text,
           su.seq AS unit_seq,
           su.title AS unit_title,
           su.course_id::text,
           c.code AS course_code,
           c.title AS course_title,
           st.seq,
           st.title,
           st.parent_topic_id::text,
           pt.title AS parent_topic_title,
           st.instructor_employee_id::text,
           emp.employee_code AS instructor_code,
           CASE WHEN per.id IS NOT NULL THEN trim(concat(per.first_name, ' ', COALESCE(per.last_name, ''))) ELSE NULL END AS instructor_name,
           st.planned_hours::text AS planned_hours,
           st.is_covered
         FROM syllabus_topic st
         JOIN syllabus_unit su ON su.id = st.unit_id
         JOIN course c ON c.id = su.course_id
         LEFT JOIN syllabus_topic pt ON pt.id = st.parent_topic_id
         LEFT JOIN employee emp ON emp.id = st.instructor_employee_id
         LEFT JOIN person per ON per.id = emp.person_id
         WHERE ${whereSql}
         ORDER BY c.code ASC, su.seq ASC, COALESCE(pt.seq, st.seq) ASC, st.parent_topic_id NULLS FIRST, st.seq ASC, st.id ASC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      );

      return { data: rowsRes.rows, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
    });
  }

  async exportTopics(q: Record<string, any> = {}, user?: any) {
    const list = await this.listTopics({ ...q, page: 1, limit: 200 });
    return this.tenantDb.execute(async ({ query }) => {
      const header = [
        'course_code',
        'unit_seq',
        'unit_title',
        'topic_kind',
        'parent_topic',
        'seq',
        'title',
        'planned_hours',
        'instructor_code',
        'instructor_name',
        'is_covered',
      ];
      const csv = [
        header.join(','),
        ...list.data.map((r: any) =>
          [
            r.course_code,
            r.unit_seq,
            r.unit_title,
            r.parent_topic_id ? 'subtopic' : 'topic',
            r.parent_topic_title || '',
            r.seq,
            r.title,
            r.planned_hours || '',
            r.instructor_code || '',
            r.instructor_name || '',
            r.is_covered,
          ]
            .map((v) => this.escapeCsv(v))
            .join(',')
        ),
      ].join('\n');
      const exp = await this.recordExportJobInTx(query, 'syllabus_topics_export', 'csv', q, Buffer.from(csv, 'utf8'), user?.userId);
      return { csv, export_job_id: exp.jobId, file_id: exp.fileId, total_rows: list.data.length };
    });
  }

  async getTopic(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT st.id::text, st.unit_id::text, su.course_id::text, su.title AS unit_title,
                c.code AS course_code, st.seq, st.title, st.parent_topic_id::text,
                st.instructor_employee_id::text,
                CASE WHEN per.id IS NOT NULL THEN trim(concat(per.first_name, ' ', COALESCE(per.last_name, ''))) ELSE NULL END AS instructor_name,
                st.planned_hours::text AS planned_hours, st.is_covered
         FROM syllabus_topic st
         JOIN syllabus_unit su ON su.id = st.unit_id
         JOIN course c ON c.id = su.course_id
         LEFT JOIN employee emp ON emp.id = st.instructor_employee_id
         LEFT JOIN person per ON per.id = emp.person_id
         WHERE st.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Syllabus Topic Not Found', code: 'SYLLABUS_TOPIC_NOT_FOUND', message: `Topic '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async createTopic(dto: CreateSyllabusTopicDto, user?: any) {
    const plannedHours = this.validateOptionalHours(dto.planned_hours);
    const title = (dto.title || '').trim();
    if (!title) {
      throw new HttpException(
        { title: 'Topic Title Required', code: 'INVALID_TOPIC_TITLE', message: 'Syllabus topic title is required.' },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      let resolvedUnitId = dto.unit_id ? Number(dto.unit_id) : null;
      let parentTopicId = dto.parent_topic_id ? Number(dto.parent_topic_id) : null;

      if (parentTopicId) {
        const pRes = await query(`SELECT id, unit_id FROM syllabus_topic WHERE id = $1`, [parentTopicId]);
        if (pRes.rows.length === 0) {
          throw new HttpException(
            { title: 'Parent Topic Not Found', code: 'PARENT_TOPIC_NOT_FOUND', message: `Parent topic '${parentTopicId}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        const pUnitId = Number(pRes.rows[0].unit_id);
        if (resolvedUnitId && resolvedUnitId !== pUnitId) {
          throw new HttpException(
            {
              title: 'Subtopic Unit Mismatch',
              code: 'SUBTOPIC_UNIT_MISMATCH',
              message: 'Subtopic must belong to the same syllabus unit as its parent topic.',
            },
            HttpStatus.BAD_REQUEST
          );
        }
        resolvedUnitId = pUnitId;
      }

      if (!resolvedUnitId) {
        throw new HttpException(
          { title: 'Syllabus Unit Required', code: 'UNIT_ID_REQUIRED', message: 'Provide unit_id or parent_topic_id.' },
          HttpStatus.BAD_REQUEST
        );
      }

      const unitRes = await query(`SELECT id, course_id FROM syllabus_unit WHERE id = $1`, [resolvedUnitId]);
      if (unitRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Syllabus Unit Not Found', code: 'SYLLABUS_UNIT_NOT_FOUND', message: `Unit '${resolvedUnitId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      const courseId = Number(unitRes.rows[0].course_id);

      if (dto.instructor_employee_id) {
        await this.ensureTenantRecord(query, 'employee', dto.instructor_employee_id, 'EMPLOYEE_NOT_FOUND', 'Instructor');
      }

      // Business Rule 1 check
      await this.assertSyllabusEditAccessOpenInTx(query, user, courseId, dto.offering_id);

      let seq = dto.seq !== undefined ? Number(dto.seq) : null;
      if (!seq) {
        const nextSeqRes = await query(
          `SELECT COALESCE(MAX(seq), 0)::int + 1 AS next_seq
           FROM syllabus_topic
           WHERE unit_id = $1 AND parent_topic_id IS NOT DISTINCT FROM $2`,
          [resolvedUnitId, parentTopicId]
        );
        seq = nextSeqRes.rows[0]?.next_seq || 1;
      }

      const ins = await query(
        `INSERT INTO syllabus_topic (
           unit_id, seq, title, parent_topic_id, instructor_employee_id, planned_hours, is_covered
         )
         VALUES ($1, $2, $3, $4, $5, $6::numeric(5,1), $7)
         RETURNING id::text, unit_id::text, seq, title, parent_topic_id::text,
                   instructor_employee_id::text, planned_hours::text AS planned_hours, is_covered`,
        [
          resolvedUnitId,
          seq,
          title,
          parentTopicId,
          dto.instructor_employee_id ? Number(dto.instructor_employee_id) : null,
          plannedHours,
          Boolean(dto.is_covered),
        ]
      );
      return ins.rows[0];
    });
  }

  async addSubtopic(parentTopicId: string, dto: CreateSyllabusTopicDto, user?: any) {
    return this.createTopic({ ...dto, parent_topic_id: parentTopicId }, user);
  }

  async updateTopic(id: string, dto: UpdateSyllabusTopicDto, user?: any) {
    const plannedHours = dto.planned_hours !== undefined ? this.validateOptionalHours(dto.planned_hours) : undefined;

    return this.tenantDb.execute(async ({ query }) => {
      const ex = await query(
        `SELECT st.*, su.course_id
         FROM syllabus_topic st
         JOIN syllabus_unit su ON su.id = st.unit_id
         WHERE st.id = $1`,
        [Number(id)]
      );
      if (ex.rows.length === 0) {
        throw new HttpException(
          { title: 'Syllabus Topic Not Found', code: 'SYLLABUS_TOPIC_NOT_FOUND', message: `Topic '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      // Business Rule 1 check
      await this.assertSyllabusEditAccessOpenInTx(query, user, Number(ex.rows[0].course_id), dto.offering_id);

      if (dto.instructor_employee_id) {
        await this.ensureTenantRecord(query, 'employee', dto.instructor_employee_id, 'EMPLOYEE_NOT_FOUND', 'Instructor');
      }
      if (dto.parent_topic_id) {
        if (Number(dto.parent_topic_id) === Number(id)) {
          throw new HttpException(
            { title: 'Invalid Parent Topic', code: 'SELF_PARENT_TOPIC', message: 'A topic cannot be its own subtopic.' },
            HttpStatus.BAD_REQUEST
          );
        }
        await this.ensureTenantRecord(query, 'syllabus_topic', dto.parent_topic_id, 'PARENT_TOPIC_NOT_FOUND', 'Parent topic');
      }

      const upd = await query(
        `UPDATE syllabus_topic
         SET seq = COALESCE($1, seq),
             title = COALESCE($2, title),
             parent_topic_id = $3,
             instructor_employee_id = $4,
             planned_hours = $5::numeric(5,1),
             is_covered = COALESCE($6, is_covered)
         WHERE id = $7
         RETURNING id::text, unit_id::text, seq, title, parent_topic_id::text,
                   instructor_employee_id::text, planned_hours::text AS planned_hours, is_covered`,
        [
          dto.seq !== undefined ? Number(dto.seq) : null,
          dto.title ? dto.title.trim() : null,
          dto.parent_topic_id === null
            ? null
            : dto.parent_topic_id !== undefined
            ? Number(dto.parent_topic_id)
            : ex.rows[0].parent_topic_id,
          dto.instructor_employee_id === null
            ? null
            : dto.instructor_employee_id !== undefined
            ? Number(dto.instructor_employee_id)
            : ex.rows[0].instructor_employee_id,
          plannedHours !== undefined ? plannedHours : ex.rows[0].planned_hours,
          dto.is_covered !== undefined ? Boolean(dto.is_covered) : null,
          Number(id),
        ]
      );
      return upd.rows[0];
    });
  }

  /**
   * Feature Point: Assign Instructor to topic
   */
  async assignTopicInstructor(topicId: string, dto: AssignTopicInstructorDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const ex = await query(
        `SELECT st.id, su.course_id
         FROM syllabus_topic st JOIN syllabus_unit su ON su.id = st.unit_id
         WHERE st.id = $1`,
        [Number(topicId)]
      );
      if (ex.rows.length === 0) {
        throw new HttpException(
          { title: 'Syllabus Topic Not Found', code: 'SYLLABUS_TOPIC_NOT_FOUND', message: `Topic '${topicId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      await this.assertSyllabusEditAccessOpenInTx(query, user, Number(ex.rows[0].course_id), dto.offering_id);

      const empId = dto.instructor_employee_id ? Number(dto.instructor_employee_id) : null;
      if (empId) {
        await this.ensureTenantRecord(query, 'employee', empId, 'EMPLOYEE_NOT_FOUND', 'Instructor');
      }

      const upd = await query(
        `UPDATE syllabus_topic
         SET instructor_employee_id = $1
         WHERE id = $2
         RETURNING id::text, unit_id::text, seq, title, parent_topic_id::text, instructor_employee_id::text`,
        [empId, Number(topicId)]
      );
      return upd.rows[0];
    });
  }

  async bulkAssignTopicInstructor(dto: BulkAssignTopicInstructorDto, user?: any) {
    const ids = Array.from(new Set((dto.topic_ids || []).map((x) => Number(x)).filter((n) => n > 0)));
    if (ids.length === 0) {
      throw new HttpException(
        { title: 'Topics Required', code: 'TOPIC_IDS_REQUIRED', message: 'Provide at least one topic ID.' },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      const empId = dto.instructor_employee_id ? Number(dto.instructor_employee_id) : null;
      if (empId) {
        await this.ensureTenantRecord(query, 'employee', empId, 'EMPLOYEE_NOT_FOUND', 'Instructor');
      }

      for (const tid of ids) {
        const ex = await query(
          `SELECT st.id, su.course_id
           FROM syllabus_topic st JOIN syllabus_unit su ON su.id = st.unit_id
           WHERE st.id = $1`,
          [tid]
        );
        if (ex.rows.length === 0) {
          throw new HttpException(
            { title: 'Syllabus Topic Not Found', code: 'SYLLABUS_TOPIC_NOT_FOUND', message: `Topic '${tid}' not found.` },
            HttpStatus.NOT_FOUND
          );
        }
        await this.assertSyllabusEditAccessOpenInTx(query, user, Number(ex.rows[0].course_id));
      }

      await query(
        `UPDATE syllabus_topic SET instructor_employee_id = $1 WHERE id = ANY($2::bigint[])`,
        [empId, ids]
      );
      return { updated_count: ids.length, instructor_employee_id: empId ? String(empId) : null };
    });
  }

  async deleteTopic(id: string, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const ex = await query(
        `SELECT st.id, su.course_id
         FROM syllabus_topic st JOIN syllabus_unit su ON su.id = st.unit_id
         WHERE st.id = $1`,
        [Number(id)]
      );
      if (ex.rows.length === 0) {
        throw new HttpException(
          { title: 'Syllabus Topic Not Found', code: 'SYLLABUS_TOPIC_NOT_FOUND', message: `Topic '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      // Business Rule 1 check
      await this.assertSyllabusEditAccessOpenInTx(query, user, Number(ex.rows[0].course_id));

      await query(`DELETE FROM syllabus_topic WHERE parent_topic_id = $1`, [Number(id)]);
      await query(`DELETE FROM syllabus_topic WHERE id = $1`, [Number(id)]);
      return { deleted: true, id };
    });
  }

  // =========================================================================
  // 5. IMPORT SYLLABUS (CSV template, validation errors & error CSV round-trip)
  // =========================================================================

  getSyllabusImportTemplate(): string {
    return [
      'course_code,unit_seq,unit_title,unit_planned_hours,syllabus_type_code,topic_seq,topic_title,subtopic_seq,subtopic_title,planned_hours,instructor_employee_code',
      'CSE-101,1,Unit 1: Linear Data Structures,12.0,THEORY_UNIT,1,Arrays and Linked Lists,1,Doubly & Circular Linked Lists,2.5,FAC-001',
      'CSE-101,1,Unit 1: Linear Data Structures,12.0,THEORY_UNIT,2,Stacks and Queues,,,3.0,FAC-001',
    ].join('\n');
  }

  async importSyllabus(dto: ImportSyllabusCsvDto, user?: any) {
    const parsedRows = this.parseCsvRows(dto.csv);
    if (parsedRows.length === 0) {
      throw new HttpException(
        { title: 'Empty CSV Import', code: 'EMPTY_CSV_IMPORT', message: 'CSV must contain a header row and at least one syllabus row.' },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      const csvBytes = Buffer.from(dto.csv, 'utf8');

      // Pre-check Business Rule 1 for non-admins on every referenced course in the CSV
      if (!this.isCollegeAdminUser(user)) {
        const distinctCodes = Array.from(
          new Set(parsedRows.map((r) => (r.course_code || '').trim()).filter((x) => x.length > 0))
        );
        for (const cCode of distinctCodes) {
          const cRes = await query(`SELECT id FROM course WHERE lower(code) = lower($1) LIMIT 1`, [cCode]);
          if (cRes.rows[0]?.id) {
            await this.assertSyllabusEditAccessOpenInTx(query, user, Number(cRes.rows[0].id));
          }
        }
      }

      const sfRes = await query(
        `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
         VALUES ($1, 'syllabus_import.csv', 'text/csv', $2, $3)
         RETURNING id`,
        [`imports/syllabus/syllabus_import_${Date.now()}.csv`, csvBytes.byteLength, uid]
      );
      const fileId = Number(sfRes.rows[0].id);

      const errors: Array<{ row: number; course_code: string; unit_title: string; error: string }> = [];
      let okRows = 0;

      for (let idx = 0; idx < parsedRows.length; idx++) {
        const r = parsedRows[idx];
        const rowNo = idx + 2;
        const courseCode = (r.course_code || '').trim();
        const unitSeqRaw = (r.unit_seq || '').trim();
        const unitTitle = (r.unit_title || '').trim();
        const unitHoursRaw = (r.unit_planned_hours || '').trim();
        const sylTypeCode = (r.syllabus_type_code || '').trim();
        const topicSeqRaw = (r.topic_seq || '').trim();
        const topicTitle = (r.topic_title || '').trim();
        const subtopicSeqRaw = (r.subtopic_seq || '').trim();
        const subtopicTitle = (r.subtopic_title || '').trim();
        const topicHoursRaw = (r.planned_hours || '').trim();
        const instructorCode = (r.instructor_employee_code || '').trim();

        if (!courseCode || !unitTitle) {
          errors.push({
            row: rowNo,
            course_code: courseCode,
            unit_title: unitTitle,
            error: 'Both course_code and unit_title are required.',
          });
          continue;
        }

        const unitSeq = Number(unitSeqRaw || '1');
        if (!Number.isInteger(unitSeq) || unitSeq < 1) {
          errors.push({
            row: rowNo,
            course_code: courseCode,
            unit_title: unitTitle,
            error: `Invalid unit_seq '${unitSeqRaw}'. Must be a positive integer.`,
          });
          continue;
        }

        if (unitHoursRaw && !/^\d{1,4}(\.\d)?$/.test(unitHoursRaw)) {
          errors.push({
            row: rowNo,
            course_code: courseCode,
            unit_title: unitTitle,
            error: `Invalid unit_planned_hours '${unitHoursRaw}'. Expected non-negative number with at most 1 decimal.`,
          });
          continue;
        }

        if (topicHoursRaw && !/^\d{1,4}(\.\d)?$/.test(topicHoursRaw)) {
          errors.push({
            row: rowNo,
            course_code: courseCode,
            unit_title: unitTitle,
            error: `Invalid planned_hours '${topicHoursRaw}'. Expected non-negative number with at most 1 decimal.`,
          });
          continue;
        }

        const cRes = await query(`SELECT id FROM course WHERE lower(code) = lower($1) LIMIT 1`, [courseCode]);
        if (cRes.rows.length === 0) {
          errors.push({
            row: rowNo,
            course_code: courseCode,
            unit_title: unitTitle,
            error: `Course '${courseCode}' not found.`,
          });
          continue;
        }
        const courseId = Number(cRes.rows[0].id);

        let sylTypeId: number | null = null;
        if (sylTypeCode) {
          const stRes = await query(
            `SELECT id FROM lookup_value
             WHERE list_code = 'syllabus_type'
               AND (lower(COALESCE(code, '')) = lower($1) OR lower(label) = lower($1))
             LIMIT 1`,
            [sylTypeCode]
          );
          if (stRes.rows.length === 0) {
            errors.push({
              row: rowNo,
              course_code: courseCode,
              unit_title: unitTitle,
              error: `Custom syllabus type '${sylTypeCode}' not found.`,
            });
            continue;
          }
          sylTypeId = Number(stRes.rows[0].id);
        }

        let instructorId: number | null = null;
        if (instructorCode) {
          const empRes = await query(
            `SELECT e.id
             FROM employee e JOIN person p ON p.id = e.person_id
             WHERE lower(e.employee_code) = lower($1) OR lower(COALESCE(p.email::text, '')) = lower($1)
             LIMIT 1`,
            [instructorCode]
          );
          if (empRes.rows.length === 0) {
            errors.push({
              row: rowNo,
              course_code: courseCode,
              unit_title: unitTitle,
              error: `Instructor '${instructorCode}' not found.`,
            });
            continue;
          }
          instructorId = Number(empRes.rows[0].id);
        }

        // Upsert or find syllabus_unit
        const exUnit = await query(
          `SELECT id FROM syllabus_unit WHERE course_id = $1 AND seq = $2 LIMIT 1`,
          [courseId, unitSeq]
        );
        let unitId: number;
        if (exUnit.rows.length > 0) {
          unitId = Number(exUnit.rows[0].id);
          await query(
            `UPDATE syllabus_unit
             SET title = $1,
                 planned_hours = COALESCE($2::numeric(5,1), planned_hours),
                 syllabus_type_id = COALESCE($3, syllabus_type_id)
             WHERE id = $4`,
            [unitTitle, unitHoursRaw || null, sylTypeId, unitId]
          );
        } else {
          const insU = await query(
            `INSERT INTO syllabus_unit (course_id, seq, title, planned_hours, syllabus_type_id)
             VALUES ($1, $2, $3, $4::numeric(5,1), $5)
             RETURNING id`,
            [courseId, unitSeq, unitTitle, unitHoursRaw || null, sylTypeId]
          );
          unitId = Number(insU.rows[0].id);
        }

        // Upsert topic (and optional subtopic)
        if (topicTitle) {
          const tSeq = Number(topicSeqRaw || '1') || 1;
          const exTop = await query(
            `SELECT id FROM syllabus_topic
             WHERE unit_id = $1 AND parent_topic_id IS NULL AND (lower(title) = lower($2) OR seq = $3)
             LIMIT 1`,
            [unitId, topicTitle, tSeq]
          );
          let parentTopicId: number;
          if (exTop.rows.length > 0) {
            parentTopicId = Number(exTop.rows[0].id);
            if (!subtopicTitle) {
              await query(
                `UPDATE syllabus_topic
                 SET title = $1,
                     planned_hours = COALESCE($2::numeric(5,1), planned_hours),
                     instructor_employee_id = COALESCE($3, instructor_employee_id)
                 WHERE id = $4`,
                [topicTitle, topicHoursRaw || null, instructorId, parentTopicId]
              );
            }
          } else {
            const insT = await query(
              `INSERT INTO syllabus_topic (unit_id, seq, title, parent_topic_id, instructor_employee_id, planned_hours, is_covered)
               VALUES ($1, $2, $3, NULL, $4, $5::numeric(5,1), false)
               RETURNING id`,
              [unitId, tSeq, topicTitle, subtopicTitle ? null : instructorId, subtopicTitle ? null : topicHoursRaw || null]
            );
            parentTopicId = Number(insT.rows[0].id);
          }

          if (subtopicTitle) {
            const stSeq = Number(subtopicSeqRaw || '1') || 1;
            const exSub = await query(
              `SELECT id FROM syllabus_topic
               WHERE unit_id = $1 AND parent_topic_id = $2 AND lower(title) = lower($3)
               LIMIT 1`,
              [unitId, parentTopicId, subtopicTitle]
            );
            if (exSub.rows.length > 0) {
              await query(
                `UPDATE syllabus_topic
                 SET seq = $1,
                     planned_hours = COALESCE($2::numeric(5,1), planned_hours),
                     instructor_employee_id = COALESCE($3, instructor_employee_id)
                 WHERE id = $4`,
                [stSeq, topicHoursRaw || null, instructorId, exSub.rows[0].id]
              );
            } else {
              await query(
                `INSERT INTO syllabus_topic (unit_id, seq, title, parent_topic_id, instructor_employee_id, planned_hours, is_covered)
                 VALUES ($1, $2, $3, $4, $5, $6::numeric(5,1), false)`,
                [unitId, stSeq, subtopicTitle, parentTopicId, instructorId, topicHoursRaw || null]
              );
            }
          }
        }

        okRows++;
      }

      const status = errors.length > 0 && okRows === 0 ? 'failed' : 'done';
      const jobRes = await query(
        `INSERT INTO import_job (
           module_code, entity, file_id, mode, status, total_rows, ok_rows, error_rows, errors, created_by, finished_at
         )
         VALUES ('syllabus', 'syllabus_unit_topic', $1, $2, $3, $4, $5, $6, $7::jsonb, $8, now())
         RETURNING id::text`,
        [fileId, dto.mode || 'upsert', status, parsedRows.length, okRows, errors.length, JSON.stringify(errors), uid]
      );

      const errorCsv =
        errors.length > 0
          ? [
              'row,course_code,unit_title,error',
              ...errors.map((e) =>
                [e.row, e.course_code, e.unit_title, e.error].map((v) => this.escapeCsv(v)).join(',')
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
        `SELECT id::text, errors FROM import_job WHERE id = $1 AND module_code = 'syllabus'`,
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
        'row,course_code,unit_title,error',
        ...errs.map((e) => [e.row, e.course_code, e.unit_title, e.error].map((v) => this.escapeCsv(v)).join(',')),
      ].join('\n');
    });
  }

  // =========================================================================
  // 6. SYLLABUS EDIT ACCESS ("Toggle Syllabus Addition Access")
  // =========================================================================

  async listEditAccess(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const params: any[] = [];
      const where: string[] = ['1 = 1'];

      if (q.course_id && q.course_id !== 'all') {
        params.push(Number(q.course_id));
        where.push(`cof.course_id = $${params.length}`);
      }
      if (q.department_id && q.department_id !== 'all') {
        params.push(Number(q.department_id));
        where.push(`c.department_id = $${params.length}`);
      }
      if (q.is_open !== undefined && q.is_open !== 'all' && q.is_open !== '') {
        params.push(String(q.is_open) === 'true');
        where.push(`COALESCE(sea.is_open, true) = $${params.length}`);
      }
      if (q.search && String(q.search).trim()) {
        params.push(`%${String(q.search).trim()}%`);
        where.push(`(c.code ILIKE $${params.length} OR c.title ILIKE $${params.length} OR t.name ILIKE $${params.length})`);
      }

      const whereSql = where.join(' AND ');
      const countRes = await query(
        `SELECT COUNT(*)::int AS cnt
         FROM course_offering cof
         JOIN course c ON c.id = cof.course_id
         JOIN term t ON t.id = cof.term_id
         LEFT JOIN syllabus_edit_access sea ON sea.offering_id = cof.id
         WHERE ${whereSql}`,
        params
      );
      const total = countRes.rows[0]?.cnt ?? 0;

      const rowsRes = await query(
        `SELECT
           cof.id::text AS offering_id,
           cof.course_id::text,
           c.code AS course_code,
           c.title AS course_title,
           c.course_kind,
           d.code AS department_code,
           t.name AS term_name,
           ay.label AS academic_year_label,
           s.name AS section_name,
           cof.status AS offering_status,
           COALESCE(sea.is_open, true) AS is_open,
           sea.changed_by::text,
           sea.changed_at
         FROM course_offering cof
         JOIN course c ON c.id = cof.course_id
         JOIN department d ON d.id = c.department_id
         JOIN term t ON t.id = cof.term_id
         JOIN academic_year ay ON ay.id = t.academic_year_id
         LEFT JOIN section s ON s.id = cof.section_id
         LEFT JOIN syllabus_edit_access sea ON sea.offering_id = cof.id
         WHERE ${whereSql}
         ORDER BY ay.starts_on DESC, c.code ASC, cof.id ASC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      );

      return {
        data: rowsRes.rows.map((r: any) => ({
          ...r,
          changed_at_ist: this.formatIstDateTime(r.changed_at),
        })),
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      };
    });
  }

  async exportEditAccess(q: Record<string, any> = {}, user?: any) {
    const list = await this.listEditAccess({ ...q, page: 1, limit: 200 });
    return this.tenantDb.execute(async ({ query }) => {
      const header = ['offering_id', 'course_code', 'course_title', 'academic_year', 'term_name', 'section_name', 'is_open', 'changed_at_ist'];
      const csv = [
        header.join(','),
        ...list.data.map((r: any) =>
          [
            r.offering_id,
            r.course_code,
            r.course_title,
            r.academic_year_label,
            r.term_name,
            r.section_name || '',
            r.is_open ? 'Open' : 'Closed',
            r.changed_at_ist || '',
          ]
            .map((v) => this.escapeCsv(v))
            .join(',')
        ),
      ].join('\n');
      const exp = await this.recordExportJobInTx(query, 'syllabus_edit_access_export', 'csv', q, Buffer.from(csv, 'utf8'), user?.userId);
      return { csv, export_job_id: exp.jobId, file_id: exp.fileId, total_rows: list.data.length };
    });
  }

  async getEditAccess(offeringId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT cof.id::text AS offering_id, cof.course_id::text, c.code AS course_code, c.title AS course_title,
                COALESCE(sea.is_open, true) AS is_open, sea.changed_by::text, sea.changed_at
         FROM course_offering cof
         JOIN course c ON c.id = cof.course_id
         LEFT JOIN syllabus_edit_access sea ON sea.offering_id = cof.id
         WHERE cof.id = $1`,
        [Number(offeringId)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Course Offering Not Found', code: 'OFFERING_NOT_FOUND', message: `Offering '${offeringId}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return {
        ...res.rows[0],
        changed_at_ist: this.formatIstDateTime(res.rows[0].changed_at),
      };
    });
  }

  async upsertEditAccess(dto: UpsertSyllabusEditAccessDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      await this.ensureTenantRecord(query, 'course_offering', dto.offering_id, 'OFFERING_NOT_FOUND', 'Course offering');
      const uid = user?.userId ? Number(user.userId) : null;

      const res = await query(
        `INSERT INTO syllabus_edit_access (offering_id, is_open, changed_by, changed_at)
         VALUES ($1, $2, $3, now())
         ON CONFLICT (offering_id) DO UPDATE
           SET is_open = EXCLUDED.is_open,
               changed_by = EXCLUDED.changed_by,
               changed_at = now()
         RETURNING offering_id::text, is_open, changed_by::text, changed_at`,
        [Number(dto.offering_id), Boolean(dto.is_open), uid]
      );
      return {
        ...res.rows[0],
        changed_at_ist: this.formatIstDateTime(res.rows[0].changed_at),
      };
    });
  }

  async toggleEditAccess(offeringId: string, dto: ToggleSyllabusEditAccessDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      await this.ensureTenantRecord(query, 'course_offering', offeringId, 'OFFERING_NOT_FOUND', 'Course offering');
      const cur = await query(`SELECT is_open FROM syllabus_edit_access WHERE offering_id = $1`, [Number(offeringId)]);
      const currentOpen = cur.rows.length > 0 ? Boolean(cur.rows[0].is_open) : true;
      const nextOpen = dto.is_open !== undefined ? Boolean(dto.is_open) : !currentOpen;
      const uid = user?.userId ? Number(user.userId) : null;

      const res = await query(
        `INSERT INTO syllabus_edit_access (offering_id, is_open, changed_by, changed_at)
         VALUES ($1, $2, $3, now())
         ON CONFLICT (offering_id) DO UPDATE
           SET is_open = EXCLUDED.is_open,
               changed_by = EXCLUDED.changed_by,
               changed_at = now()
         RETURNING offering_id::text, is_open, changed_by::text, changed_at`,
        [Number(offeringId), nextOpen, uid]
      );
      return {
        ...res.rows[0],
        changed_at_ist: this.formatIstDateTime(res.rows[0].changed_at),
      };
    });
  }

  async bulkToggleEditAccess(dto: BulkToggleSyllabusEditAccessDto, user?: any) {
    const ids = Array.from(new Set((dto.offering_ids || []).map((x) => Number(x)).filter((n) => n > 0)));
    if (ids.length === 0) {
      throw new HttpException(
        { title: 'Offerings Required', code: 'OFFERING_IDS_REQUIRED', message: 'Provide offering_ids.' },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      for (const oid of ids) {
        await this.ensureTenantRecord(query, 'course_offering', oid, 'OFFERING_NOT_FOUND', 'Course offering');
        await query(
          `INSERT INTO syllabus_edit_access (offering_id, is_open, changed_by, changed_at)
           VALUES ($1, $2, $3, now())
           ON CONFLICT (offering_id) DO UPDATE
             SET is_open = EXCLUDED.is_open,
                 changed_by = EXCLUDED.changed_by,
                 changed_at = now()`,
          [oid, Boolean(dto.is_open), uid]
        );
      }
      return { updated_count: ids.length, is_open: Boolean(dto.is_open) };
    });
  }

  async deleteEditAccess(offeringId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      await this.ensureTenantRecord(query, 'course_offering', offeringId, 'OFFERING_NOT_FOUND', 'Course offering');
      await query(`DELETE FROM syllabus_edit_access WHERE offering_id = $1`, [Number(offeringId)]);
      return { deleted: true, offering_id: offeringId, is_open: true };
    });
  }

  // =========================================================================
  // 7. COURSE OUTCOMES & CO ORDERING FEATURE FOR FACULTY ACCESS (course_outcome)
  // =========================================================================

  async listCourseOutcomes(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const params: any[] = [];
      const where: string[] = ['1 = 1'];

      if (q.course_id && q.course_id !== 'all') {
        params.push(Number(q.course_id));
        where.push(`co.course_id = $${params.length}`);
      }
      if (q.bloom_level && q.bloom_level !== 'all') {
        params.push(Number(q.bloom_level));
        where.push(`co.bloom_level = $${params.length}`);
      }
      if (q.search && String(q.search).trim()) {
        params.push(`%${String(q.search).trim()}%`);
        where.push(`(co.code ILIKE $${params.length} OR co.statement ILIKE $${params.length} OR c.code ILIKE $${params.length})`);
      }

      const whereSql = where.join(' AND ');
      const countRes = await query(
        `SELECT COUNT(*)::int AS cnt
         FROM course_outcome co JOIN course c ON c.id = co.course_id
         WHERE ${whereSql}`,
        params
      );
      const total = countRes.rows[0]?.cnt ?? 0;

      const rowsRes = await query(
        `SELECT
           co.id::text,
           co.course_id::text,
           c.code AS course_code,
           c.title AS course_title,
           co.code,
           co.statement,
           co.bloom_level,
           co.target_pct::text AS target_pct,
           co.seq,
           (SELECT COUNT(*)::int FROM learning_outcome lo WHERE lo.co_id = co.id) AS linked_lo_count
         FROM course_outcome co
         JOIN course c ON c.id = co.course_id
         WHERE ${whereSql}
         ORDER BY c.code ASC, co.seq ASC, co.code ASC, co.id ASC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      );

      return { data: rowsRes.rows, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
    });
  }

  async exportCourseOutcomes(q: Record<string, any> = {}, user?: any) {
    const list = await this.listCourseOutcomes({ ...q, page: 1, limit: 200 });
    return this.tenantDb.execute(async ({ query }) => {
      const header = ['course_code', 'course_title', 'seq', 'co_code', 'statement', 'bloom_level', 'target_pct'];
      const csv = [
        header.join(','),
        ...list.data.map((r: any) =>
          [r.course_code, r.course_title, r.seq, r.code, r.statement, r.bloom_level ?? '', r.target_pct ?? '']
            .map((v) => this.escapeCsv(v))
            .join(',')
        ),
      ].join('\n');
      const exp = await this.recordExportJobInTx(query, 'course_outcomes_export', 'csv', q, Buffer.from(csv, 'utf8'), user?.userId);
      return { csv, export_job_id: exp.jobId, file_id: exp.fileId, total_rows: list.data.length };
    });
  }

  async getCourseOutcome(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT co.id::text, co.course_id::text, c.code AS course_code, co.code,
                co.statement, co.bloom_level, co.target_pct::text AS target_pct, co.seq
         FROM course_outcome co JOIN course c ON c.id = co.course_id
         WHERE co.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Course Outcome Not Found', code: 'COURSE_OUTCOME_NOT_FOUND', message: `CO '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async createCourseOutcome(dto: CreateCourseOutcomeDto) {
    const bloom = this.validateOptionalBloomLevel(dto.bloom_level);
    const targetPct = this.validateOptionalTargetPct(dto.target_pct);
    const code = (dto.code || '').trim();
    const statement = (dto.statement || '').trim();

    if (!code || !statement) {
      throw new HttpException(
        { title: 'Invalid Course Outcome', code: 'INVALID_COURSE_OUTCOME', message: 'CO code and statement are required.' },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      await this.ensureTenantRecord(query, 'course', dto.course_id, 'COURSE_NOT_FOUND', 'Course');

      const dup = await query(
        `SELECT id FROM course_outcome WHERE course_id = $1 AND lower(code) = lower($2)`,
        [Number(dto.course_id), code]
      );
      if (dup.rows.length > 0) {
        throw new HttpException(
          { title: 'Duplicate Course Outcome Code', code: 'DUPLICATE_COURSE_OUTCOME', message: `CO '${code}' already exists for this course.` },
          HttpStatus.CONFLICT
        );
      }

      let seq = dto.seq !== undefined ? Number(dto.seq) : null;
      if (seq === null) {
        const sRes = await query(
          `SELECT COALESCE(MAX(seq), 0)::int + 1 AS next_seq FROM course_outcome WHERE course_id = $1`,
          [Number(dto.course_id)]
        );
        seq = sRes.rows[0]?.next_seq || 1;
      }

      const ins = await query(
        `INSERT INTO course_outcome (course_id, code, statement, bloom_level, target_pct, seq)
         VALUES ($1, $2, $3, $4, $5::numeric(5,2), $6)
         RETURNING id::text, course_id::text, code, statement, bloom_level, target_pct::text AS target_pct, seq`,
        [Number(dto.course_id), code, statement, bloom, targetPct, seq]
      );
      return ins.rows[0];
    });
  }

  async updateCourseOutcome(id: string, dto: UpdateCourseOutcomeDto) {
    const bloom = dto.bloom_level !== undefined ? this.validateOptionalBloomLevel(dto.bloom_level) : undefined;
    const targetPct = dto.target_pct !== undefined ? this.validateOptionalTargetPct(dto.target_pct) : undefined;

    return this.tenantDb.execute(async ({ query }) => {
      const ex = await query(`SELECT * FROM course_outcome WHERE id = $1`, [Number(id)]);
      if (ex.rows.length === 0) {
        throw new HttpException(
          { title: 'Course Outcome Not Found', code: 'COURSE_OUTCOME_NOT_FOUND', message: `CO '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }

      const upd = await query(
        `UPDATE course_outcome
         SET code = COALESCE($1, code),
             statement = COALESCE($2, statement),
             bloom_level = $3,
             target_pct = COALESCE($4::numeric(5,2), target_pct),
             seq = COALESCE($5, seq)
         WHERE id = $6
         RETURNING id::text, course_id::text, code, statement, bloom_level, target_pct::text AS target_pct, seq`,
        [
          dto.code ? dto.code.trim() : null,
          dto.statement ? dto.statement.trim() : null,
          bloom !== undefined ? bloom : ex.rows[0].bloom_level,
          targetPct !== undefined ? targetPct : null,
          dto.seq !== undefined ? Number(dto.seq) : null,
          Number(id),
        ]
      );
      return upd.rows[0];
    });
  }

  /**
   * Feature Point: Academic Planning – CO Ordering Feature (Faculty Access)
   */
  async reorderCourseOutcomes(dto: ReorderCourseOutcomesDto) {
    const orderedIds = Array.from(
      new Set((dto.ordered_co_ids || []).map((x) => Number(x)).filter((n) => !Number.isNaN(n) && n > 0))
    );
    if (orderedIds.length === 0) {
      throw new HttpException(
        { title: 'CO IDs Required', code: 'CO_IDS_REQUIRED', message: 'Provide ordered_co_ids to reorder.' },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      await this.ensureTenantRecord(query, 'course', dto.course_id, 'COURSE_NOT_FOUND', 'Course');

      const existing = await query(
        `SELECT id FROM course_outcome WHERE course_id = $1`,
        [Number(dto.course_id)]
      );
      const validSet = new Set(existing.rows.map((r: any) => Number(r.id)));
      for (const cid of orderedIds) {
        if (!validSet.has(cid)) {
          throw new HttpException(
            {
              title: 'Course Outcome Mismatch',
              code: 'COURSE_OUTCOME_NOT_FOUND',
              message: `Course outcome '${cid}' does not belong to course '${dto.course_id}'.`,
            },
            HttpStatus.NOT_FOUND
          );
        }
      }

      for (let i = 0; i < orderedIds.length; i++) {
        await query(`UPDATE course_outcome SET seq = $1 WHERE id = $2 AND course_id = $3`, [
          i + 1,
          orderedIds[i],
          Number(dto.course_id),
        ]);
      }

      const outRes = await query(
        `SELECT id::text, course_id::text, code, statement, bloom_level, target_pct::text AS target_pct, seq
         FROM course_outcome
         WHERE course_id = $1
         ORDER BY seq ASC, code ASC, id ASC`,
        [Number(dto.course_id)]
      );
      return { course_id: String(dto.course_id), course_outcomes: outRes.rows };
    });
  }

  async deleteCourseOutcome(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      await query(`UPDATE learning_outcome SET co_id = NULL WHERE co_id = $1`, [Number(id)]);
      const res = await query(`DELETE FROM course_outcome WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Course Outcome Not Found', code: 'COURSE_OUTCOME_NOT_FOUND', message: `CO '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id };
    });
  }

  // =========================================================================
  // 8. LEARNING OUTCOMES (learning_outcome)
  // =========================================================================

  async listLearningOutcomes(q: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const { page, limit, offset } = this.parsePagination(q);
      const params: any[] = [];
      const where: string[] = ['1 = 1'];

      if (q.course_id && q.course_id !== 'all') {
        params.push(Number(q.course_id));
        where.push(`lo.course_id = $${params.length}`);
      }
      if (q.unit_id && q.unit_id !== 'all') {
        params.push(Number(q.unit_id));
        where.push(`lo.unit_id = $${params.length}`);
      }
      if (q.co_id && q.co_id !== 'all') {
        params.push(Number(q.co_id));
        where.push(`lo.co_id = $${params.length}`);
      }
      if (q.search && String(q.search).trim()) {
        params.push(`%${String(q.search).trim()}%`);
        where.push(`(lo.code ILIKE $${params.length} OR lo.statement ILIKE $${params.length} OR c.code ILIKE $${params.length})`);
      }

      const whereSql = where.join(' AND ');
      const countRes = await query(
        `SELECT COUNT(*)::int AS cnt
         FROM learning_outcome lo JOIN course c ON c.id = lo.course_id
         WHERE ${whereSql}`,
        params
      );
      const total = countRes.rows[0]?.cnt ?? 0;

      const rowsRes = await query(
        `SELECT
           lo.id::text,
           lo.course_id::text,
           c.code AS course_code,
           c.title AS course_title,
           lo.unit_id::text,
           su.title AS unit_title,
           lo.code,
           lo.statement,
           lo.bloom_level,
           lo.co_id::text,
           co.code AS co_code,
           lo.seq
         FROM learning_outcome lo
         JOIN course c ON c.id = lo.course_id
         LEFT JOIN syllabus_unit su ON su.id = lo.unit_id
         LEFT JOIN course_outcome co ON co.id = lo.co_id
         WHERE ${whereSql}
         ORDER BY c.code ASC, COALESCE(su.seq, 0) ASC, lo.seq ASC, lo.code ASC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      );

      return { data: rowsRes.rows, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
    });
  }

  async exportLearningOutcomes(q: Record<string, any> = {}, user?: any) {
    const list = await this.listLearningOutcomes({ ...q, page: 1, limit: 200 });
    return this.tenantDb.execute(async ({ query }) => {
      const header = ['course_code', 'unit_title', 'seq', 'lo_code', 'statement', 'bloom_level', 'mapped_co'];
      const csv = [
        header.join(','),
        ...list.data.map((r: any) =>
          [r.course_code, r.unit_title || '', r.seq, r.code, r.statement, r.bloom_level || '', r.co_code || '']
            .map((v) => this.escapeCsv(v))
            .join(',')
        ),
      ].join('\n');
      const exp = await this.recordExportJobInTx(query, 'learning_outcomes_export', 'csv', q, Buffer.from(csv, 'utf8'), user?.userId);
      return { csv, export_job_id: exp.jobId, file_id: exp.fileId, total_rows: list.data.length };
    });
  }

  async getLearningOutcome(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT lo.id::text, lo.course_id::text, lo.unit_id::text, lo.code, lo.statement,
                lo.bloom_level, lo.co_id::text, lo.seq, c.code AS course_code, co.code AS co_code
         FROM learning_outcome lo
         JOIN course c ON c.id = lo.course_id
         LEFT JOIN course_outcome co ON co.id = lo.co_id
         WHERE lo.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Learning Outcome Not Found', code: 'LEARNING_OUTCOME_NOT_FOUND', message: `LO '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async createLearningOutcome(dto: CreateLearningOutcomeDto) {
    const code = (dto.code || '').trim();
    const statement = (dto.statement || '').trim();
    if (!code || !statement) {
      throw new HttpException(
        { title: 'Invalid Learning Outcome', code: 'INVALID_LEARNING_OUTCOME', message: 'LO code and statement are required.' },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      await this.ensureTenantRecord(query, 'course', dto.course_id, 'COURSE_NOT_FOUND', 'Course');
      if (dto.unit_id) {
        await this.ensureTenantRecord(query, 'syllabus_unit', dto.unit_id, 'SYLLABUS_UNIT_NOT_FOUND', 'Syllabus unit');
      }
      if (dto.co_id) {
        await this.ensureTenantRecord(query, 'course_outcome', dto.co_id, 'COURSE_OUTCOME_NOT_FOUND', 'Course outcome');
      }

      const ins = await query(
        `INSERT INTO learning_outcome (course_id, unit_id, code, statement, bloom_level, co_id, seq)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id::text, course_id::text, unit_id::text, code, statement, bloom_level, co_id::text, seq`,
        [
          Number(dto.course_id),
          dto.unit_id ? Number(dto.unit_id) : null,
          code,
          statement,
          dto.bloom_level?.trim() || null,
          dto.co_id ? Number(dto.co_id) : null,
          dto.seq ?? 1,
        ]
      );
      return ins.rows[0];
    });
  }

  async updateLearningOutcome(id: string, dto: UpdateLearningOutcomeDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const ex = await query(`SELECT * FROM learning_outcome WHERE id = $1`, [Number(id)]);
      if (ex.rows.length === 0) {
        throw new HttpException(
          { title: 'Learning Outcome Not Found', code: 'LEARNING_OUTCOME_NOT_FOUND', message: `LO '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      if (dto.unit_id) {
        await this.ensureTenantRecord(query, 'syllabus_unit', dto.unit_id, 'SYLLABUS_UNIT_NOT_FOUND', 'Syllabus unit');
      }
      if (dto.co_id) {
        await this.ensureTenantRecord(query, 'course_outcome', dto.co_id, 'COURSE_OUTCOME_NOT_FOUND', 'Course outcome');
      }

      const upd = await query(
        `UPDATE learning_outcome
         SET unit_id = $1,
             code = COALESCE($2, code),
             statement = COALESCE($3, statement),
             bloom_level = $4,
             co_id = $5,
             seq = COALESCE($6, seq)
         WHERE id = $7
         RETURNING id::text, course_id::text, unit_id::text, code, statement, bloom_level, co_id::text, seq`,
        [
          dto.unit_id === null ? null : dto.unit_id !== undefined ? Number(dto.unit_id) : ex.rows[0].unit_id,
          dto.code ? dto.code.trim() : null,
          dto.statement ? dto.statement.trim() : null,
          dto.bloom_level === null
            ? null
            : dto.bloom_level !== undefined
            ? dto.bloom_level.trim()
            : ex.rows[0].bloom_level,
          dto.co_id === null ? null : dto.co_id !== undefined ? Number(dto.co_id) : ex.rows[0].co_id,
          dto.seq !== undefined ? Number(dto.seq) : null,
          Number(id),
        ]
      );
      return upd.rows[0];
    });
  }

  async deleteLearningOutcome(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`DELETE FROM learning_outcome WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Learning Outcome Not Found', code: 'LEARNING_OUTCOME_NOT_FOUND', message: `LO '${id}' not found.` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id };
    });
  }

  // =========================================================================
  // 9. STUDENT WEB APP – CO & LO OUTCOME VISIBILITY
  // =========================================================================

  async getOutcomeVisibilitySettings() {
    return this.tenantDb.execute(async ({ query }) => {
      return this.readOutcomeVisibilityInTx(query);
    });
  }

  async updateOutcomeVisibilitySettings(dto: UpdateStudentOutcomeVisibilityDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      const hiddenIds = Array.isArray(dto.hidden_course_ids)
        ? dto.hidden_course_ids.map((x) => String(x))
        : [];
      const payload = {
        show_co_to_students: Boolean(dto.show_co_to_students),
        show_lo_to_students: Boolean(dto.show_lo_to_students),
        hidden_course_ids: hiddenIds,
      };

      await query(
        `INSERT INTO module_setting (module_code, key, value, updated_by, updated_at)
         VALUES ('syllabus', 'student_outcome_visibility', $1::jsonb, $2, now())
         ON CONFLICT (institution_id, module_code, key) DO UPDATE
           SET value = EXCLUDED.value,
               updated_by = EXCLUDED.updated_by,
               updated_at = now()`,
        [JSON.stringify(payload), uid]
      );
      return payload;
    });
  }

  async listStudentCourses(user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const visibility = await this.readOutcomeVisibilityInTx(query);
      let studentId: number | null = null;

      if (user?.userId) {
        const sRes = await query(
          `SELECT st.id
           FROM app_user au
           JOIN student st ON st.person_id = au.person_id
           WHERE au.id = $1
           LIMIT 1`,
          [Number(user.userId)]
        );
        if (sRes.rows[0]?.id) {
          studentId = Number(sRes.rows[0].id);
        } else {
          // Check parent guardian -> student mapping
          const gRes = await query(
            `SELECT g.student_id
             FROM app_user au
             JOIN guardian g ON g.person_id = au.person_id
             WHERE au.id = $1
             ORDER BY g.id ASC
             LIMIT 1`,
            [Number(user.userId)]
          );
          if (gRes.rows[0]?.student_id) {
            studentId = Number(gRes.rows[0].student_id);
          }
        }
      }

      let coursesRes: any;
      if (studentId) {
        coursesRes = await query(
          `SELECT DISTINCT c.id::text, c.code, c.title, c.course_kind, c.credits::text AS credits,
                  d.code AS department_code, d.name AS department_name
           FROM course c
           JOIN department d ON d.id = c.department_id
           WHERE c.is_active = true
             AND (
               EXISTS (
                 SELECT 1 FROM course_registration cr
                 JOIN course_offering cof ON cof.id = cr.offering_id
                 WHERE cr.student_id = $1 AND cof.course_id = c.id
               )
               OR EXISTS (
                 SELECT 1 FROM student_enrollment se
                 JOIN course_offering cof ON cof.section_id = se.section_id
                 WHERE se.student_id = $1 AND cof.course_id = c.id
               )
             )
           ORDER BY c.code ASC`,
          [studentId]
        );
      }

      if (!coursesRes || coursesRes.rows.length === 0) {
        coursesRes = await query(
          `SELECT c.id::text, c.code, c.title, c.course_kind, c.credits::text AS credits,
                  d.code AS department_code, d.name AS department_name
           FROM course c
           JOIN department d ON d.id = c.department_id
           WHERE c.is_active = true
           ORDER BY c.code ASC
           LIMIT 30`
        );
      }

      return {
        outcome_visibility: {
          show_co_to_students: visibility.show_co_to_students,
          show_lo_to_students: visibility.show_lo_to_students,
        },
        courses: coursesRes.rows.map((c: any) => {
          const courseHidden = visibility.hidden_course_ids.includes(c.id);
          return {
            ...c,
            co_visible: visibility.show_co_to_students && !courseHidden,
            lo_visible: visibility.show_lo_to_students && !courseHidden,
          };
        }),
      };
    });
  }

  async getStudentCourseSyllabus(courseId: string) {
    const tree = await this.getCourseSyllabusTree(courseId);
    const visibility = await this.getOutcomeVisibilitySettings();

    const courseHidden = visibility.hidden_course_ids.includes(String(courseId));
    const coVisible = visibility.show_co_to_students && !courseHidden;
    const loVisible = visibility.show_lo_to_students && !courseHidden;

    return {
      course: tree.course,
      co_visible: coVisible,
      lo_visible: loVisible,
      units: tree.units.map((u: any) => ({
        ...u,
        learning_outcomes: loVisible ? u.learning_outcomes : [],
      })),
      course_outcomes: coVisible ? tree.course_outcomes : [],
      learning_outcomes: loVisible ? tree.learning_outcomes : [],
    };
  }

  // =========================================================================
  // 10. EDITABLE DOCUMENT_TEMPLATE & WORKER PDF PRINT
  // =========================================================================

  private async ensureDefaultPrintTemplateInTx(query: any, userId?: number | null) {
    const res = await query(
      `SELECT * FROM document_template
       WHERE module_code = 'syllabus' AND is_active = true
       ORDER BY is_default DESC, id ASC
       LIMIT 1`
    );
    if (res.rows.length > 0) return res.rows[0];

    const ins = await query(
      `INSERT INTO document_template (
         module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
       )
       VALUES (
         'syllabus', 'other', 'Official Course Syllabus, Topic Schedule & CO-LO Mapping Dossier',
         'A4', 'portrait',
         jsonb_build_object(
           'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}}) — Course Syllabus</h2><p style="font-size:11px;color:#5D676E;margin:2px 0;">{{course_code}} — {{course_title}} | Credits: {{course_credits}}</p></header>',
           'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Campus ERP Academic Syllabus Dossier | Printed {{printed_timestamp}}</footer>'
         ),
         '<div><h3>Course Outcomes (CO) &amp; Learning Outcomes (LO)</h3>{{outcomes_html}}<h3>Syllabus Units, Topics, Sub-topics &amp; Assigned Instructors</h3>{{units_topics_html}}</div>',
         ARRAY['institute_name','institute_code','course_code','course_title','course_credits','outcomes_html','units_topics_html','printed_timestamp'],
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
         WHERE module_code = 'syllabus' AND is_active = true
         ORDER BY is_default DESC, id ASC`
      );
      return { data: res.rows, total: res.rows.length };
    });
  }

  async upsertTemplate(dto: UpsertSyllabusTemplateDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      if (dto.is_default) {
        await query(`UPDATE document_template SET is_default = false WHERE module_code = 'syllabus'`);
      }

      const layout = {
        header_html:
          dto.header_html ||
          '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}} ({{institute_code}}) — {{course_code}} {{course_title}}</h2></header>',
        footer_html:
          dto.footer_html ||
          '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;font-size:10px;text-align:center;">Printed {{printed_timestamp}}</footer>',
      };
      const defaultBody =
        '<div><h3>Course Outcomes (CO) &amp; Learning Outcomes (LO)</h3>{{outcomes_html}}<h3>Syllabus Units, Topics &amp; Sub-topics</h3>{{units_topics_html}}</div>';

      if (dto.id) {
        const upd = await query(
          `UPDATE document_template
           SET name = $1,
               orientation = COALESCE($2, orientation),
               layout = $3::jsonb,
               body_html = COALESCE($4, body_html),
               is_default = COALESCE($5, is_default)
           WHERE id = $6 AND module_code = 'syllabus'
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
           'syllabus', 'other', $1, 'A4', $2, $3::jsonb, $4,
           ARRAY['institute_name','institute_code','course_code','course_title','course_credits','outcomes_html','units_topics_html','printed_timestamp'],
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

  async printSyllabus(dto: PrintSyllabusDto, user?: any) {
    const tree = await this.getCourseSyllabusTree(String(dto.course_id));

    return this.tenantDb.execute(async ({ query }) => {
      const uid = user?.userId ? Number(user.userId) : null;
      let tmplRow = await this.ensureDefaultPrintTemplateInTx(query, uid);
      if (dto.template_id) {
        const tRes = await query(
          `SELECT * FROM document_template WHERE id = $1 AND module_code = 'syllabus'`,
          [Number(dto.template_id)]
        );
        if (tRes.rows[0]) tmplRow = tRes.rows[0];
      }

      const instRes = await query(`SELECT code, name FROM institution WHERE id = app_current_institution()`);
      const instName = instRes.rows[0]?.name || 'Campus ERP Institution';
      const instCode = instRes.rows[0]?.code || 'CAMPUS';

      const coRowsHtml = tree.course_outcomes
        .map(
          (co: any) =>
            `<li><strong>${co.code} (Seq ${co.seq}, Bloom L${co.bloom_level ?? '-'}):</strong> ${co.statement}</li>`
        )
        .join('');
      const loRowsHtml = tree.learning_outcomes
        .map(
          (lo: any) =>
            `<li><strong>${lo.code}${lo.co_code ? ` [${lo.co_code}]` : ''}:</strong> ${lo.statement}</li>`
        )
        .join('');
      const outcomesHtml = `<div><ul>${coRowsHtml || '<li>No COs defined</li>'}</ul><ul>${loRowsHtml}</ul></div>`;

      const unitsHtml = tree.units
        .map((u: any) => {
          const topicsHtml = (u.topics || [])
            .map((t: any) => {
              const subs = (t.subtopics || [])
                .map(
                  (st: any) =>
                    `<li>${st.seq}. ${st.title}${st.instructor_name ? ` — ${st.instructor_name}` : ''}</li>`
                )
                .join('');
              return `<li><strong>${t.seq}. ${t.title}</strong> (${t.planned_hours || '0'} hrs${
                t.instructor_name ? ` · ${t.instructor_name}` : ''
              })${subs ? `<ul>${subs}</ul>` : ''}</li>`;
            })
            .join('');
          return `<section><h4>Unit ${u.seq}: ${u.title} (${u.planned_hours || '0'} hrs)</h4><ul>${topicsHtml}</ul></section>`;
        })
        .join('');

      const vars = {
        institute_name: instName,
        institute_code: instCode,
        course_code: tree.course.code,
        course_title: tree.course.title,
        course_credits: tree.course.credits,
        outcomes_html: outcomesHtml,
        units_topics_html: unitsHtml,
        printed_timestamp: this.formatIstDateTime(new Date()) || '',
      };

      const headerHtml = this.interpolate(tmplRow.layout?.header_html || '', vars);
      const bodyHtml = this.interpolate(tmplRow.body_html || '', vars);
      const footerHtml = this.interpolate(tmplRow.layout?.footer_html || '', vars);

      const renderedHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>${headerHtml}${bodyHtml}${footerHtml}</body></html>`;
      const pdfBuf = this.buildValidPdfBuffer(renderedHtml, tmplRow.orientation || 'portrait');
      const exp = await this.recordExportJobInTx(
        query,
        `print_course_syllabus_${tree.course.code}`,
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
