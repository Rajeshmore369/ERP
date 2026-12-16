import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import crypto from 'crypto';
import { TenantDbService } from '../database/tenant-db.service.js';
import {
  UpdateStudentDetailsDto,
  ImportStudentRowsDto,
  SendStudentLoginDto,
  SendParentLoginDto,
  SendStudentMailDto,
} from './dto/student-details.dto.js';

export interface StudentDetailsPolicy {
  allowProfileEdit: boolean;
  allowDocumentDownload: boolean;
  lockDefaultersLogin: boolean;
  allowParentAccess: boolean;
  maskSensitiveFields: boolean;
  showFeeInformationToFaculty: boolean;
}

export interface CallerAccessScope {
  mode: 'all' | 'faculty_scoped' | 'student' | 'parent';
  isAdmin: boolean;
  isFaculty: boolean;
  hasWiderGrant: boolean;
  scopeLabel: string;
  employeeId: number | null;
  allowedSectionIds: number[];
  allowedStudentIds: number[];
  policy: StudentDetailsPolicy;
}

@Injectable()
export class StudentDetailsCoreService {
  constructor(private tenantDb: TenantDbService) {}

  // =========================================================================
  // HELPERS: IST DATE, EXACT PAISA/RUPEE DECIMAL MATH, CSV, PDF WORKER RENDER
  // =========================================================================

  public formatIstDate(val?: string | Date | null): string | null {
    if (!val) return null;
    const d = typeof val === 'string' ? new Date(val) : val;
    if (Number.isNaN(d.getTime())) return String(val);
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(d);
  }

  public toPaise(raw?: string | number | null): bigint {
    if (raw === null || raw === undefined || raw === '') return 0n;
    const cleaned = String(raw).trim();
    const neg = cleaned.startsWith('-');
    const unsigned = neg ? cleaned.slice(1) : cleaned;
    const [wholePart = '0', fracPart = ''] = unsigned.split('.');
    const whole = BigInt(wholePart.replace(/[^\d]/g, '') || '0');
    const paddedFrac = (fracPart.replace(/[^\d]/g, '') + '00').slice(0, 2);
    const paise = whole * 100n + BigInt(paddedFrac || '0');
    return neg ? -paise : paise;
  }

  public paiseToRupees(paise: bigint): string {
    const neg = paise < 0n;
    const abs = neg ? -paise : paise;
    const whole = abs / 100n;
    const frac = String(abs % 100n).padStart(2, '0');
    return `${neg ? '-' : ''}${whole.toString()}.${frac}`;
  }

  public validateDecimalRupees(raw: string, fieldName: string): string {
    const trimmed = String(raw ?? '').trim();
    if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
      throw new HttpException(
        {
          title: 'Invalid Amount',
          code: 'INVALID_DECIMAL_AMOUNT',
          message: `${fieldName} must be a non-negative INR decimal string with up to 2 decimal places (e.g. "450000.00")`,
        },
        HttpStatus.BAD_REQUEST
      );
    }
    return this.paiseToRupees(this.toPaise(trimmed));
  }

  public escapeCsv(val: any): string {
    if (val === null || val === undefined) return '';
    const str = typeof val === 'object' ? JSON.stringify(val) : String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  public parseCsvToObjects(csvContent: string): Array<Record<string, string>> {
    const lines = csvContent
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (lines.length < 2) return [];

    const parseLine = (line: string): string[] => {
      const result: string[] = [];
      let current = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') {
            current += '"';
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (ch === ',' && !inQuotes) {
          result.push(current.trim());
          current = '';
        } else {
          current += ch;
        }
      }
      result.push(current.trim());
      return result;
    };

    const headers = parseLine(lines[0]).map((h) => h.trim());
    const rows: Array<Record<string, string>> = [];
    for (let i = 1; i < lines.length; i++) {
      const vals = parseLine(lines[i]);
      const obj: Record<string, string> = {};
      headers.forEach((h, idx) => {
        obj[h] = vals[idx] ?? '';
      });
      rows.push(obj);
    }
    return rows;
  }

  public maskPhone(phone?: string | null): string | null {
    if (!phone) return null;
    const digits = phone.trim();
    if (digits.length <= 4) return '****';
    return `${digits.slice(0, 3)}******${digits.slice(-4)}`;
  }

  public maskEmail(email?: string | null): string | null {
    if (!email) return null;
    const [local, domain] = email.split('@');
    if (!domain) return '***';
    return `${local.slice(0, 2)}***@${domain}`;
  }

  public buildValidPdfBuffer(renderedHtml: string, orientation: string = 'portrait'): Buffer {
    const plainText = (renderedHtml || '')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 1800)
      .replace(/[()\\]/g, '');

    const streamContent = `BT /F1 10 Tf 36 760 Td (${plainText || 'Campus ERP Student Report'}) Tj ET`;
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

  public async recordExportJobInTx(
    query: (text: string, params?: any[]) => Promise<any>,
    reportCode: string,
    format: 'csv' | 'xlsx' | 'pdf',
    filters: Record<string, any>,
    contentBuffer: Buffer,
    actorUserId?: string
  ): Promise<{ jobId: string; fileId: string }> {
    const ext = format;
    const mime =
      format === 'csv'
        ? 'text/csv'
        : format === 'pdf'
        ? 'application/pdf'
        : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

    const fileRes = await query(
      `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [
        `exports/student_details/${Date.now()}_${reportCode}.${ext}`,
        `${reportCode}.${ext}`,
        mime,
        contentBuffer.byteLength,
        actorUserId ? Number(actorUserId) : null,
      ]
    );

    const jobRes = await query(
      `INSERT INTO export_job (module_code, report_code, format, filters, status, file_id, created_by)
       VALUES ('student_details', $1, $2, $3::jsonb, 'done', $4, $5)
       RETURNING id`,
      [
        reportCode,
        format,
        JSON.stringify(filters || {}),
        fileRes.rows[0].id,
        actorUserId ? Number(actorUserId) : null,
      ]
    );

    return {
      jobId: String(jobRes.rows[0].id),
      fileId: String(fileRes.rows[0].id),
    };
  }

  // =========================================================================
  // ACCESS POLICY & CALLER SCOPE RESOLUTION (Business Rules 1 & 2)
  // =========================================================================

  public async getPolicyInTx(query: (text: string, params?: any[]) => Promise<any>): Promise<StudentDetailsPolicy> {
    const defaults: StudentDetailsPolicy = {
      allowProfileEdit: true,
      allowDocumentDownload: true,
      lockDefaultersLogin: false,
      allowParentAccess: true,
      maskSensitiveFields: false,
      showFeeInformationToFaculty: true,
    };

    const tmRes = await query(
      `SELECT settings FROM tenant_module WHERE module_code = 'access_management' LIMIT 1`
    );
    const fromTm = tmRes.rows[0]?.settings?.studentDetailsAccessControl || {};

    const msRes = await query(
      `SELECT value FROM module_setting WHERE module_code = 'student_details' AND key = 'access_policy' LIMIT 1`
    );
    const fromMs = msRes.rows[0]?.value || {};

    return {
      ...defaults,
      ...fromTm,
      ...fromMs,
    };
  }

  public async resolveCallerScopeInTx(
    query: (text: string, params?: any[]) => Promise<any>,
    user: any
  ): Promise<CallerAccessScope> {
    const policy = await this.getPolicyInTx(query);
    const roles: string[] = user?.roles || [];
    const isAdmin =
      Boolean(user?.isPlatformOperator) ||
      roles.some((r) => ['College admin', 'superadmin', 'college_admin'].includes(r));

    if (isAdmin || !user?.userId) {
      return {
        mode: 'all',
        isAdmin: true,
        isFaculty: false,
        hasWiderGrant: true,
        scopeLabel: 'Institution-wide Administrative Access',
        employeeId: null,
        allowedSectionIds: [],
        allowedStudentIds: [],
        policy,
      };
    }

    const userId = Number(user.userId);
    const identityRes = await query(
      `SELECT u.id AS user_id, u.person_id,
              e.id AS employee_id, e.staff_type, e.department_id,
              s.id AS student_id
       FROM app_user u
       LEFT JOIN employee e ON e.person_id = u.person_id
       LEFT JOIN student s ON s.person_id = u.person_id
       WHERE u.id = $1`,
      [userId]
    );

    const ident = identityRes.rows[0];
    if (!ident) {
      return {
        mode: 'faculty_scoped',
        isAdmin: false,
        isFaculty: true,
        hasWiderGrant: false,
        scopeLabel: 'Restricted Scope',
        employeeId: null,
        allowedSectionIds: [],
        allowedStudentIds: [],
        policy,
      };
    }

    // Check if caller is a Student
    const hasFacultyRole = roles.some((r) =>
      ['faculty', 'faculty member', 'teaching faculty'].includes(r.toLowerCase())
    );
    if (ident.student_id && !ident.employee_id && !hasFacultyRole) {
      const studentId = Number(ident.student_id);
      const secRes = await query(
        `SELECT section_id FROM student_enrollment WHERE student_id = $1`,
        [studentId]
      );
      return {
        mode: 'student',
        isAdmin: false,
        isFaculty: false,
        hasWiderGrant: false,
        scopeLabel: 'Student Self Access',
        employeeId: null,
        allowedSectionIds: secRes.rows.map((r: any) => Number(r.section_id)),
        allowedStudentIds: [studentId],
        policy,
      };
    }

    // Check if caller is a Parent / Guardian
    const guardianRes = await query(
      `SELECT student_id FROM guardian WHERE person_id = $1`,
      [ident.person_id]
    );
    if (guardianRes.rows.length > 0 && !ident.employee_id && !hasFacultyRole) {
      if (!policy.allowParentAccess) {
        throw new HttpException(
          {
            title: 'Parent Access Disabled',
            code: 'PARENT_ACCESS_DISABLED',
            message: 'Parent access to Student Details is currently disabled by institution policy',
          },
          HttpStatus.FORBIDDEN
        );
      }
      const childIds = guardianRes.rows.map((r: any) => Number(r.student_id));
      const secRes = await query(
        `SELECT DISTINCT section_id FROM student_enrollment WHERE student_id = ANY($1::bigint[])`,
        [childIds]
      );
      return {
        mode: 'parent',
        isAdmin: false,
        isFaculty: false,
        hasWiderGrant: false,
        scopeLabel: 'Parent / Guardian Ward Access',
        employeeId: null,
        allowedSectionIds: secRes.rows.map((r: any) => Number(r.section_id)),
        allowedStudentIds: childIds,
        policy,
      };
    }

    // Check if caller is a Faculty member (teaching employee or faculty role)
    const isFaculty =
      hasFacultyRole || (Boolean(ident.employee_id) && ident.staff_type === 'teaching');

    // Non-faculty administrative staff (e.g. office/admission clerk granted explicit permissions)
    if (!isFaculty) {
      return {
        mode: 'all',
        isAdmin: false,
        isFaculty: false,
        hasWiderGrant: true,
        scopeLabel: 'Administrative Role Access',
        employeeId: ident.employee_id ? Number(ident.employee_id) : null,
        allowedSectionIds: [],
        allowedStudentIds: [],
        policy,
      };
    }

    // Business Rule 1: A faculty member sees only the sections they teach or mentor unless granted wider access
    const grantsRes = await query(
      `SELECT ag.id, ag.screen, ag.scope, ag.can_view, ag.can_add, ag.can_edit, ag.can_delete
       FROM access_grant ag
       WHERE ag.module_code = 'student_details'
         AND ag.can_view = true
         AND (
           ag.user_id = $1
           OR ag.role_id IN (SELECT role_id FROM user_role WHERE user_id = $1)
         )`,
      [userId]
    );

    const sectionSet = new Set<number>();
    const studentSet = new Set<number>();
    let hasWiderGrant = false;

    for (const g of grantsRes.rows) {
      const sc = g.scope || {};
      if (
        sc.all === true ||
        (g.screen === 'student_details.all_sections' &&
          !sc.department_ids &&
          !sc.program_ids &&
          !sc.section_ids)
      ) {
        return {
          mode: 'all',
          isAdmin: false,
          isFaculty: true,
          hasWiderGrant: true,
          scopeLabel: 'Wider Institution Access Grant',
          employeeId: ident.employee_id ? Number(ident.employee_id) : null,
          allowedSectionIds: [],
          allowedStudentIds: [],
          policy,
        };
      }

      if (Array.isArray(sc.section_ids) && sc.section_ids.length > 0) {
        hasWiderGrant = true;
        for (const sid of sc.section_ids) sectionSet.add(Number(sid));
      }

      if (Array.isArray(sc.program_ids) && sc.program_ids.length > 0) {
        hasWiderGrant = true;
        const pSecs = await query(
          `SELECT s.id
           FROM section s
           JOIN batch b ON b.id = s.batch_id
           WHERE b.program_id = ANY($1::bigint[])`,
          [sc.program_ids.map((x: any) => Number(x))]
        );
        for (const r of pSecs.rows) sectionSet.add(Number(r.id));
      }

      if (Array.isArray(sc.department_ids) && sc.department_ids.length > 0) {
        hasWiderGrant = true;
        const dSecs = await query(
          `SELECT s.id
           FROM section s
           JOIN batch b ON b.id = s.batch_id
           JOIN program pr ON pr.id = b.program_id
           WHERE pr.department_id = ANY($1::bigint[])`,
          [sc.department_ids.map((x: any) => Number(x))]
        );
        for (const r of dSecs.rows) sectionSet.add(Number(r.id));
      }
    }

    if (ident.employee_id) {
      const empId = Number(ident.employee_id);

      // 1. Sections taught (class teacher, offering_faculty, or class_session)
      const taughtRes = await query(
        `SELECT id AS section_id FROM section WHERE class_teacher_id = $1
         UNION
         SELECT co.section_id
         FROM offering_faculty ofac
         JOIN course_offering co ON co.id = ofac.offering_id
         WHERE ofac.employee_id = $1
           AND co.section_id IS NOT NULL
           AND (ofac.to_date IS NULL OR ofac.to_date >= CURRENT_DATE)
         UNION
         SELECT co.section_id
         FROM class_session cs
         JOIN course_offering co ON co.id = cs.offering_id
         WHERE cs.employee_id = $1
           AND co.section_id IS NOT NULL`,
        [empId]
      );
      for (const r of taughtRes.rows) {
        if (r.section_id) sectionSet.add(Number(r.section_id));
      }

      // 2. Students mentored + sections those mentees belong to
      const mentorRes = await query(
        `SELECT ma.student_id, se.section_id
         FROM mentor_assignment ma
         LEFT JOIN student_enrollment se ON se.student_id = ma.student_id
         WHERE ma.mentor_id = $1
           AND (ma.to_date IS NULL OR ma.to_date >= CURRENT_DATE)`,
        [empId]
      );
      for (const r of mentorRes.rows) {
        if (r.student_id) studentSet.add(Number(r.student_id));
        if (r.section_id) sectionSet.add(Number(r.section_id));
      }
    }

    return {
      mode: 'faculty_scoped',
      isAdmin: false,
      isFaculty: true,
      hasWiderGrant,
      scopeLabel: hasWiderGrant
        ? 'Taught / Mentored Sections + Scoped Access Grant'
        : 'My Taught & Mentored Sections Only',
      employeeId: ident.employee_id ? Number(ident.employee_id) : null,
      allowedSectionIds: Array.from(sectionSet),
      allowedStudentIds: Array.from(studentSet),
      policy,
    };
  }

  public buildStudentScopeSqlClause(
    scope: CallerAccessScope,
    studentIdExpr: string,
    addParam: (val: any) => string
  ): string {
    if (scope.mode === 'all') {
      return '1=1';
    }
    const secParam = addParam(scope.allowedSectionIds.length > 0 ? scope.allowedSectionIds : [-1]);
    const studParam = addParam(scope.allowedStudentIds.length > 0 ? scope.allowedStudentIds : [-1]);
    return `(
      ${studentIdExpr} = ANY(${studParam}::bigint[])
      OR EXISTS (
        SELECT 1 FROM student_enrollment se_scope
        WHERE se_scope.student_id = ${studentIdExpr}
          AND se_scope.section_id = ANY(${secParam}::bigint[])
      )
    )`;
  }

  public async assertStudentAccessibleInTx(
    query: (text: string, params?: any[]) => Promise<any>,
    scope: CallerAccessScope,
    studentId: number
  ): Promise<void> {
    const existsRes = await query(`SELECT id FROM student WHERE id = $1`, [studentId]);
    if (existsRes.rows.length === 0) {
      throw new HttpException(
        { title: 'Student Not Found', code: 'STUDENT_NOT_FOUND', message: `Student '${studentId}' not found` },
        HttpStatus.NOT_FOUND
      );
    }

    if (scope.mode === 'all') return;

    if (scope.allowedStudentIds.includes(studentId)) return;

    if (scope.allowedSectionIds.length > 0) {
      const secCheck = await query(
        `SELECT 1 FROM student_enrollment
         WHERE student_id = $1 AND section_id = ANY($2::bigint[])
         LIMIT 1`,
        [studentId, scope.allowedSectionIds]
      );
      if (secCheck.rows.length > 0) return;
    }

    throw new HttpException(
      {
        title: 'Section Access Restricted',
        code: 'SECTION_ACCESS_RESTRICTED',
        message: 'You can access only students in sections you teach or mentor unless granted wider access',
      },
      HttpStatus.FORBIDDEN
    );
  }

  public async assertSectionAccessibleInTx(
    query: (text: string, params?: any[]) => Promise<any>,
    scope: CallerAccessScope,
    sectionId: number
  ): Promise<void> {
    const existsRes = await query(`SELECT id FROM section WHERE id = $1`, [sectionId]);
    if (existsRes.rows.length === 0) {
      throw new HttpException(
        { title: 'Section Not Found', code: 'SECTION_NOT_FOUND', message: `Section '${sectionId}' not found` },
        HttpStatus.NOT_FOUND
      );
    }

    if (scope.mode === 'all') return;

    if (scope.allowedSectionIds.includes(sectionId)) return;

    throw new HttpException(
      {
        title: 'Section Access Restricted',
        code: 'SECTION_ACCESS_RESTRICTED',
        message: 'You can access only sections you teach or mentor unless granted wider access',
      },
      HttpStatus.FORBIDDEN
    );
  }

  // =========================================================================
  // 1. OVERVIEW, DEPARTMENT-WISE SUMMARY, FACULTY APP OVERVIEW & FILTER OPTIONS
  // =========================================================================

  async getOverview(user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const scope = await this.resolveCallerScopeInTx(query, user);
      const params: any[] = [];
      const add = (v: any) => {
        params.push(v);
        return `$${params.length}`;
      };
      const scopeClause = this.buildStudentScopeSqlClause(scope, 's.id', add);

      const metricsRes = await query(
        `SELECT
           COUNT(*)::int AS total_students,
           COUNT(*) FILTER (WHERE s.status = 'active')::int AS active_students,
           COUNT(*) FILTER (WHERE LOWER(COALESCE(p.gender, '')) = 'male')::int AS male_count,
           COUNT(*) FILTER (WHERE LOWER(COALESCE(p.gender, '')) = 'female')::int AS female_count,
           COUNT(*) FILTER (WHERE LOWER(COALESCE(p.gender, '')) NOT IN ('male', 'female') AND p.gender IS NOT NULL)::int AS other_gender_count,
           COUNT(*) FILTER (WHERE s.is_differently_abled = true)::int AS differently_abled_count,
           COUNT(*) FILTER (WHERE s.is_lateral_entry = true)::int AS lateral_entry_count,
           COUNT(*) FILTER (WHERE s.is_login_locked = true)::int AS locked_logins_count
         FROM student s
         JOIN person p ON p.id = s.person_id
         WHERE ${scopeClause}`,
        params
      );

      const catParams: any[] = [];
      const addCat = (v: any) => {
        catParams.push(v);
        return `$${catParams.length}`;
      };
      const catScope = this.buildStudentScopeSqlClause(scope, 's.id', addCat);
      const categoryBreakdownRes = await query(
        `SELECT COALESCE(UPPER(s.category), 'GENERAL') AS category, COUNT(*)::int AS student_count
         FROM student s
         WHERE ${catScope}
         GROUP BY COALESCE(UPPER(s.category), 'GENERAL')
         ORDER BY student_count DESC, category ASC`,
        catParams
      );

      let subgroupCount = 0;
      let diaryCount = 0;
      if (scope.mode === 'all') {
        const sgR = await query(`SELECT COUNT(*)::int AS c FROM student_subgroup WHERE is_active = true`);
        subgroupCount = sgR.rows[0]?.c || 0;
        const dyR = await query(`SELECT COUNT(*)::int AS c FROM student_diary_entry`);
        diaryCount = dyR.rows[0]?.c || 0;
      } else {
        const secIds = scope.allowedSectionIds.length > 0 ? scope.allowedSectionIds : [-1];
        const studIds = scope.allowedStudentIds.length > 0 ? scope.allowedStudentIds : [-1];
        const sgR = await query(
          `SELECT COUNT(*)::int AS c FROM student_subgroup WHERE is_active = true AND section_id = ANY($1::bigint[])`,
          [secIds]
        );
        subgroupCount = sgR.rows[0]?.c || 0;
        const dyR = await query(
          `SELECT COUNT(*)::int AS c FROM student_diary_entry
           WHERE section_id = ANY($1::bigint[]) OR student_id = ANY($2::bigint[])`,
          [secIds, studIds]
        );
        diaryCount = dyR.rows[0]?.c || 0;
      }

      const commRes = await query(
        `SELECT COUNT(*)::int AS c
         FROM message m
         WHERE m.to_person_id IN (
           SELECT person_id FROM student
           UNION
           SELECT person_id FROM guardian
         )`
      );

      const departments = await this.getDepartmentsSummaryInTx(query, scope);

      return {
        scope: {
          mode: scope.mode,
          isAdmin: scope.isAdmin,
          isFaculty: scope.isFaculty,
          hasWiderGrant: scope.hasWiderGrant,
          scopeLabel: scope.scopeLabel,
          allowedSectionCount: scope.allowedSectionIds.length,
          mentoredStudentCount: scope.allowedStudentIds.length,
          policy: scope.policy,
        },
        metrics: {
          ...metricsRes.rows[0],
          active_subgroups_count: subgroupCount,
          diary_entries_count: diaryCount,
          communications_count: commRes.rows[0]?.c || 0,
        },
        categoryBreakdown: categoryBreakdownRes.rows,
        departmentBreakdown: departments,
      };
    });
  }

  private async getDepartmentsSummaryInTx(
    query: (text: string, params?: any[]) => Promise<any>,
    scope: CallerAccessScope
  ) {
    const params: any[] = [];
    const add = (v: any) => {
      params.push(v);
      return `$${params.length}`;
    };

    let sectionFilter = '1=1';
    if (scope.mode !== 'all') {
      const secParam = add(scope.allowedSectionIds.length > 0 ? scope.allowedSectionIds : [-1]);
      sectionFilter = `sec.id = ANY(${secParam}::bigint[])`;
    }

    const res = await query(
      `SELECT
         d.id AS department_id,
         d.code AS department_code,
         d.name AS department_name,
         COUNT(DISTINCT pr.id)::int AS program_count,
         COUNT(DISTINCT sec.id)::int AS section_count,
         COUNT(DISTINCT se.student_id)::int AS student_count,
         COUNT(DISTINCT sg.id) FILTER (WHERE sg.is_active = true)::int AS active_subgroup_count
       FROM department d
       LEFT JOIN program pr ON pr.department_id = d.id AND pr.is_active = true
       LEFT JOIN batch b ON b.program_id = pr.id
       LEFT JOIN section sec ON sec.batch_id = b.id AND (${sectionFilter})
       LEFT JOIN student_enrollment se ON se.section_id = sec.id AND se.status = 'active'
       LEFT JOIN student_subgroup sg ON sg.section_id = sec.id
       WHERE d.kind = 'academic' AND d.is_active = true
       GROUP BY d.id, d.code, d.name
       HAVING (${scope.mode === 'all' ? 'true' : 'COUNT(DISTINCT sec.id) > 0'})
       ORDER BY student_count DESC, d.name ASC`,
      params
    );

    return res.rows;
  }

  async getDepartmentsSummary(user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const scope = await this.resolveCallerScopeInTx(query, user);
      const departments = await this.getDepartmentsSummaryInTx(query, scope);
      return {
        scopeLabel: scope.scopeLabel,
        departments,
      };
    });
  }

  async getFacultyAppOverview(user: any) {
    const overview = await this.getOverview(user);
    const filterOpts = await this.getFilterOptions(user);
    return {
      ...overview,
      sections: filterOpts.sections,
      subgroups: filterOpts.subgroups,
      programs: filterOpts.programs,
    };
  }

  async getFilterOptions(user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const scope = await this.resolveCallerScopeInTx(query, user);
      const secFilter =
        scope.mode === 'all'
          ? ''
          : `WHERE sec.id = ANY(ARRAY[${
              scope.allowedSectionIds.length > 0 ? scope.allowedSectionIds.join(',') : '-1'
            }]::bigint[])`;

      const sectionsRes = await query(
        `SELECT sec.id, sec.name, sec.batch_id, sec.term_id, sec.class_teacher_id,
                b.start_year, b.end_year, b.program_id,
                pr.code AS program_code, pr.name AS program_name, pr.department_id,
                d.code AS department_code, d.name AS department_name,
                t.name AS term_name
         FROM section sec
         JOIN batch b ON b.id = sec.batch_id
         JOIN program pr ON pr.id = b.program_id
         JOIN department d ON d.id = pr.department_id
         JOIN term t ON t.id = sec.term_id
         ${secFilter}
         ORDER BY d.code ASC, pr.code ASC, sec.name ASC`
      );

      const allowedDeptIds = new Set<string>(sectionsRes.rows.map((r: any) => String(r.department_id)));
      const allowedProgIds = new Set<string>(sectionsRes.rows.map((r: any) => String(r.program_id)));

      const deptsRes = await query(
        `SELECT id, code, name FROM department WHERE kind = 'academic' AND is_active = true ORDER BY name ASC`
      );
      const progsRes = await query(
        `SELECT id, department_id, code, name, level FROM program WHERE is_active = true ORDER BY name ASC`
      );
      const subgroupsRes = await query(
        `SELECT sg.id, sg.section_id, sg.name, sg.kind, sg.is_active,
                sec.name AS section_name
         FROM student_subgroup sg
         JOIN section sec ON sec.id = sg.section_id
         ${
           scope.mode === 'all'
             ? ''
             : `WHERE sg.section_id = ANY(ARRAY[${
                 scope.allowedSectionIds.length > 0 ? scope.allowedSectionIds.join(',') : '-1'
               }]::bigint[])`
         }
         ORDER BY sg.is_active DESC, sg.name ASC`
      );
      const customFieldsRes = await query(
        `SELECT id, entity, section, key, label, field_type, options, is_required, max_length, sort_order, is_active
         FROM custom_field_def
         WHERE entity = 'student' AND is_active = true
         ORDER BY sort_order ASC, id ASC`
      );

      return {
        scope: {
          mode: scope.mode,
          scopeLabel: scope.scopeLabel,
          hasWiderGrant: scope.hasWiderGrant,
          policy: scope.policy,
        },
        departments:
          scope.mode === 'all'
            ? deptsRes.rows
            : deptsRes.rows.filter((d: any) => allowedDeptIds.has(String(d.id))),
        programs:
          scope.mode === 'all'
            ? progsRes.rows
            : progsRes.rows.filter((p: any) => allowedProgIds.has(String(p.id))),
        sections: sectionsRes.rows,
        subgroups: subgroupsRes.rows,
        customFields: customFieldsRes.rows,
      };
    });
  }

  // =========================================================================
  // 2. STUDENTS LIST, VIEW PROFILE (WITH FEES & ASSESSMENT RESULTS), PHOTO & UPDATE
  // =========================================================================

  private buildStudentListWhere(
    filters: {
      search?: string;
      department_id?: string;
      program_id?: string;
      section_id?: string;
      subgroup_id?: string;
      status?: string;
      category?: string;
      gender?: string;
      is_login_locked?: string;
      custom_field_key?: string;
      custom_field_value?: string;
    },
    scope: CallerAccessScope
  ) {
    const params: any[] = [];
    const add = (val: any) => {
      params.push(val);
      return `$${params.length}`;
    };
    const clauses: string[] = [this.buildStudentScopeSqlClause(scope, 's.id', add)];

    if (filters.search && filters.search.trim()) {
      const p = add(`%${filters.search.trim()}%`);
      clauses.push(
        `(
          p.first_name ILIKE ${p}
          OR COALESCE(p.last_name, '') ILIKE ${p}
          OR (p.first_name || ' ' || COALESCE(p.last_name, '')) ILIKE ${p}
          OR s.admission_no ILIKE ${p}
          OR COALESCE(s.enrollment_no, '') ILIKE ${p}
          OR COALESCE(s.erp_id, '') ILIKE ${p}
          OR COALESCE(s.prn, '') ILIKE ${p}
          OR COALESCE(s.roll_no, '') ILIKE ${p}
          OR COALESCE(p.email, '') ILIKE ${p}
          OR COALESCE(p.phone, '') ILIKE ${p}
        )`
      );
    }

    if (filters.department_id && filters.department_id !== 'all') {
      const p = add(Number(filters.department_id));
      clauses.push(
        `EXISTS (
          SELECT 1 FROM student_enrollment se_f
          JOIN section sec_f ON sec_f.id = se_f.section_id
          JOIN batch b_f ON b_f.id = sec_f.batch_id
          JOIN program pr_f ON pr_f.id = b_f.program_id
          WHERE se_f.student_id = s.id AND pr_f.department_id = ${p}
        )`
      );
    }

    if (filters.program_id && filters.program_id !== 'all') {
      const p = add(Number(filters.program_id));
      clauses.push(
        `EXISTS (
          SELECT 1 FROM student_enrollment se_f
          JOIN section sec_f ON sec_f.id = se_f.section_id
          JOIN batch b_f ON b_f.id = sec_f.batch_id
          WHERE se_f.student_id = s.id AND b_f.program_id = ${p}
        )`
      );
    }

    if (filters.section_id && filters.section_id !== 'all') {
      const p = add(Number(filters.section_id));
      clauses.push(
        `EXISTS (
          SELECT 1 FROM student_enrollment se_f
          WHERE se_f.student_id = s.id AND se_f.section_id = ${p}
        )`
      );
    }

    if (filters.subgroup_id && filters.subgroup_id !== 'all') {
      const p = add(Number(filters.subgroup_id));
      clauses.push(
        `EXISTS (
          SELECT 1 FROM student_subgroup_member sgm_f
          WHERE sgm_f.student_id = s.id AND sgm_f.subgroup_id = ${p}
        )`
      );
    }

    if (filters.status && filters.status !== 'all') {
      const p = add(filters.status.trim());
      clauses.push(`s.status = ${p}`);
    }

    if (filters.category && filters.category !== 'all') {
      const p = add(filters.category.trim().toLowerCase());
      clauses.push(`LOWER(COALESCE(s.category, '')) = ${p}`);
    }

    if (filters.gender && filters.gender !== 'all') {
      const p = add(filters.gender.trim().toLowerCase());
      clauses.push(`LOWER(COALESCE(p.gender, '')) = ${p}`);
    }

    if (filters.is_login_locked === 'true' || filters.is_login_locked === 'false') {
      const p = add(filters.is_login_locked === 'true');
      clauses.push(`s.is_login_locked = ${p}`);
    }

    if (
      filters.custom_field_key &&
      filters.custom_field_key.trim() &&
      filters.custom_field_value !== undefined &&
      filters.custom_field_value !== ''
    ) {
      const kP = add(filters.custom_field_key.trim());
      const vP = add(`%${filters.custom_field_value.trim()}%`);
      clauses.push(`COALESCE(s.custom_fields->>${kP}, '') ILIKE ${vP}`);
    }

    return { whereSql: clauses.join(' AND '), params };
  }

  async listStudents(
    filters: {
      search?: string;
      department_id?: string;
      program_id?: string;
      section_id?: string;
      subgroup_id?: string;
      status?: string;
      category?: string;
      gender?: string;
      is_login_locked?: string;
      custom_field_key?: string;
      custom_field_value?: string;
      sortBy?: string;
      sortDir?: string;
      page?: number;
      limit?: number;
    },
    user: any
  ) {
    const page = filters.page && filters.page > 0 ? filters.page : 1;
    const limit = filters.limit && filters.limit > 0 ? Math.min(filters.limit, 250) : 25;
    const offset = (page - 1) * limit;

    const allowedSort: Record<string, string> = {
      admission_no: 's.admission_no',
      name: 'p.first_name',
      roll_no: 'COALESCE(s.roll_no, primary_enr.roll_no)',
      status: 's.status',
      admitted_on: 's.admitted_on',
      id: 's.id',
    };
    const sortCol = allowedSort[filters.sortBy || 'id'] || 's.id';
    const sortDir = filters.sortDir?.toLowerCase() === 'asc' ? 'ASC' : 'DESC';

    return this.tenantDb.execute(async ({ query }) => {
      const scope = await this.resolveCallerScopeInTx(query, user);
      const { whereSql, params } = this.buildStudentListWhere(filters, scope);

      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM student s
         JOIN person p ON p.id = s.person_id
         WHERE ${whereSql}`,
        params
      );
      const total = countRes.rows[0]?.total || 0;

      const limitIdx = params.length + 1;
      const offsetIdx = params.length + 2;

      const rowsRes = await query(
        `SELECT
           s.id, s.person_id, s.admission_no, s.enrollment_no, s.category,
           s.is_differently_abled, s.is_lateral_entry, s.domicile_state, s.nationality,
           s.status, s.admitted_on, s.erp_id, s.grn_no, s.prn, s.abc_id,
           s.roll_no AS student_roll_no, s.serial_no, s.is_login_locked, s.custom_fields,
           p.first_name, p.last_name,
           TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS full_name,
           p.gender, p.date_of_birth, p.email, p.phone, p.address, p.photo_file_id,
           sf.file_name AS photo_file_name, sf.storage_key AS photo_storage_key,
           primary_enr.enrollment_id, primary_enr.section_id,
           COALESCE(s.roll_no, primary_enr.roll_no) AS roll_no,
           primary_enr.section_name, primary_enr.term_name,
           primary_enr.program_id, primary_enr.program_code, primary_enr.program_name,
           primary_enr.department_id, primary_enr.department_code, primary_enr.department_name,
           COALESCE(sg_agg.subgroups, '[]'::json) AS subgroups,
           primary_g.guardian_name, primary_g.guardian_relation, primary_g.guardian_phone, primary_g.guardian_email,
           COALESCE(fee_agg.total_invoiced, '0.00') AS fee_total_invoiced,
           COALESCE(fee_agg.pending_balance, '0.00') AS fee_pending_balance,
           COALESCE(res_agg.latest_sgpa, NULL) AS latest_sgpa,
           COALESCE(res_agg.latest_cgpa, NULL) AS latest_cgpa
         FROM student s
         JOIN person p ON p.id = s.person_id
         LEFT JOIN stored_file sf ON sf.id = p.photo_file_id
         LEFT JOIN LATERAL (
           SELECT se.id AS enrollment_id, se.section_id, se.roll_no,
                  sec.name AS section_name, t.name AS term_name,
                  pr.id AS program_id, pr.code AS program_code, pr.name AS program_name,
                  d.id AS department_id, d.code AS department_code, d.name AS department_name
           FROM student_enrollment se
           JOIN section sec ON sec.id = se.section_id
           JOIN term t ON t.id = sec.term_id
           JOIN batch b ON b.id = sec.batch_id
           JOIN program pr ON pr.id = b.program_id
           JOIN department d ON d.id = pr.department_id
           WHERE se.student_id = s.id
           ORDER BY se.id DESC
           LIMIT 1
         ) primary_enr ON true
         LEFT JOIN LATERAL (
           SELECT json_agg(json_build_object('id', sg.id, 'name', sg.name, 'kind', sg.kind, 'is_active', sg.is_active)) AS subgroups
           FROM student_subgroup_member sgm
           JOIN student_subgroup sg ON sg.id = sgm.subgroup_id
           WHERE sgm.student_id = s.id
         ) sg_agg ON true
         LEFT JOIN LATERAL (
           SELECT TRIM(gp.first_name || ' ' || COALESCE(gp.last_name, '')) AS guardian_name,
                  g.relation AS guardian_relation,
                  gp.phone AS guardian_phone,
                  gp.email AS guardian_email
           FROM guardian g
           JOIN person gp ON gp.id = g.person_id
           WHERE g.student_id = s.id
           ORDER BY g.id ASC
           LIMIT 1
         ) primary_g ON true
         LEFT JOIN LATERAL (
           SELECT COALESCE(SUM(fi.total), 0)::numeric(12,2)::text AS total_invoiced,
                  COALESCE(SUM(fi.balance), 0)::numeric(12,2)::text AS pending_balance
           FROM fee_invoice fi
           WHERE fi.student_id = s.id AND fi.status <> 'cancelled'
         ) fee_agg ON true
         LEFT JOIN LATERAL (
           SELECT tr.sgpa::text AS latest_sgpa, tr.cgpa::text AS latest_cgpa
           FROM term_result tr
           WHERE tr.student_id = s.id
           ORDER BY tr.term_id DESC
           LIMIT 1
         ) res_agg ON true
         WHERE ${whereSql}
         ORDER BY ${sortCol} ${sortDir}, s.id DESC
         LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
        [...params, limit, offset]
      );

      const shouldMask = scope.policy.maskSensitiveFields && !scope.isAdmin;
      const showFees = scope.isAdmin || scope.policy.showFeeInformationToFaculty;

      const data = rowsRes.rows.map((r: any) => {
        const totalPaise = this.toPaise(r.fee_total_invoiced);
        const balPaise = this.toPaise(r.fee_pending_balance);
        const paidPaise = totalPaise > balPaise ? totalPaise - balPaise : 0n;
        const feeStatus =
          totalPaise === 0n
            ? 'no_invoices'
            : balPaise === 0n
            ? 'paid'
            : paidPaise > 0n
            ? 'partially_paid'
            : 'dues_pending';

        return {
          ...r,
          email: shouldMask ? this.maskEmail(r.email) : r.email,
          phone: shouldMask ? this.maskPhone(r.phone) : r.phone,
          guardian_phone: shouldMask ? this.maskPhone(r.guardian_phone) : r.guardian_phone,
          guardian_email: shouldMask ? this.maskEmail(r.guardian_email) : r.guardian_email,
          abc_id: shouldMask && r.abc_id ? `********${String(r.abc_id).slice(-4)}` : r.abc_id,
          masked_by_compliance: shouldMask,
          admitted_on_ist: this.formatIstDate(r.admitted_on),
          date_of_birth_ist: this.formatIstDate(r.date_of_birth),
          photo_preview_url: this.buildStudentAvatarDataUrl(r.full_name, r.admission_no, r.photo_file_name),
          fee_summary: showFees
            ? {
                visible: true,
                total_invoiced: this.paiseToRupees(totalPaise),
                total_paid: this.paiseToRupees(paidPaise),
                pending_balance: this.paiseToRupees(balPaise),
                fee_status: feeStatus,
              }
            : { visible: false },
        };
      });

      return {
        scope: {
          mode: scope.mode,
          scopeLabel: scope.scopeLabel,
          hasWiderGrant: scope.hasWiderGrant,
          maskedByCompliance: shouldMask,
          feeVisibilityEnabled: showFees,
        },
        data,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      };
    });
  }

  public buildStudentAvatarDataUrl(fullName: string, admissionNo: string, photoFileName?: string | null): string {
    const initials = (fullName || 'ST')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || '')
      .join('');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 320 320"><rect width="320" height="320" rx="24" fill="#23362F"/><circle cx="160" cy="122" r="56" fill="#34503F" stroke="#E3A21A" stroke-width="4"/><text x="160" y="138" text-anchor="middle" font-family="Public Sans, Arial, sans-serif" font-size="44" font-weight="700" fill="#E9EFEA">${initials}</text><text x="160" y="226" text-anchor="middle" font-family="Public Sans, Arial, sans-serif" font-size="18" font-weight="600" fill="#FFFFFF">${(
      fullName || 'Student'
    )
      .replace(/[<>&"]/g, '')
      .slice(0, 24)}</text><text x="160" y="254" text-anchor="middle" font-family="Public Sans, Arial, sans-serif" font-size="13" fill="#9DB3A7">${(
      admissionNo || ''
    ).replace(/[<>&"]/g, '')}</text><text x="160" y="284" text-anchor="middle" font-family="Public Sans, Arial, sans-serif" font-size="11" fill="#E3A21A">${(
      photoFileName || 'Campus ERP ID Portrait'
    )
      .replace(/[<>&"]/g, '')
      .slice(0, 28)}</text></svg>`;
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  }

  async getStudentProfile(studentIdRaw: string, user: any): Promise<Record<string, any>> {
    const studentId = Number(studentIdRaw);
    return this.tenantDb.execute(async ({ query }) => {
      const scope = await this.resolveCallerScopeInTx(query, user);
      await this.assertStudentAccessibleInTx(query, scope, studentId);

      const res = await query(
        `SELECT
           s.id, s.person_id, s.admission_no, s.enrollment_no, s.category,
           s.is_differently_abled, s.is_lateral_entry, s.domicile_state, s.nationality,
           s.status, s.admitted_on, s.erp_id, s.grn_series_id, s.grn_no, s.prn, s.abc_id,
           s.admission_series_id, s.admission_type_id, s.admission_batch_id, s.student_type_id,
           s.payment_category_id, s.religion_id, s.caste_category_id,
           s.roll_no, s.serial_no, s.is_login_locked, s.custom_fields,
           p.first_name, p.last_name,
           TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS full_name,
           p.gender, p.date_of_birth, p.email, p.phone, p.address, p.photo_file_id, p.extra,
           sf.file_name AS photo_file_name, sf.mime_type AS photo_mime_type, sf.storage_key AS photo_storage_key,
           u.id AS user_id, u.username, u.status AS user_status, u.last_login_at,
           lv_adm.label AS admission_type_label,
           lv_st.label AS student_type_label,
           lv_pay.label AS payment_category_label,
           lv_rel.label AS religion_label,
           lv_caste.label AS caste_category_label
         FROM student s
         JOIN person p ON p.id = s.person_id
         LEFT JOIN stored_file sf ON sf.id = p.photo_file_id
         LEFT JOIN app_user u ON u.person_id = p.id
         LEFT JOIN lookup_value lv_adm ON lv_adm.id = s.admission_type_id
         LEFT JOIN lookup_value lv_st ON lv_st.id = s.student_type_id
         LEFT JOIN lookup_value lv_pay ON lv_pay.id = s.payment_category_id
         LEFT JOIN lookup_value lv_rel ON lv_rel.id = s.religion_id
         LEFT JOIN lookup_value lv_caste ON lv_caste.id = s.caste_category_id
         WHERE s.id = $1`,
        [studentId]
      );

      const student = res.rows[0];
      const shouldMask = scope.policy.maskSensitiveFields && !scope.isAdmin;
      const showFees = scope.isAdmin || scope.policy.showFeeInformationToFaculty;

      // 1. Guardians
      const guardiansRes = await query(
        `SELECT g.id, g.person_id, g.student_id, g.relation, g.occupation,
                g.annual_income::text AS annual_income,
                gp.first_name, gp.last_name,
                TRIM(gp.first_name || ' ' || COALESCE(gp.last_name, '')) AS full_name,
                gp.email, gp.phone, gp.address,
                gu.id AS user_id, gu.username
         FROM guardian g
         JOIN person gp ON gp.id = g.person_id
         LEFT JOIN app_user gu ON gu.person_id = gp.id
         WHERE g.student_id = $1
         ORDER BY g.id ASC`,
        [studentId]
      );

      // 2. Enrollments
      const enrollmentsRes = await query(
        `SELECT se.id, se.student_id, se.section_id, se.roll_no, se.status,
                sec.name AS section_name,
                t.id AS term_id, t.name AS term_name,
                b.id AS batch_id, b.start_year, b.end_year,
                pr.id AS program_id, pr.code AS program_code, pr.name AS program_name,
                d.id AS department_id, d.code AS department_code, d.name AS department_name
         FROM student_enrollment se
         JOIN section sec ON sec.id = se.section_id
         JOIN term t ON t.id = sec.term_id
         JOIN batch b ON b.id = sec.batch_id
         JOIN program pr ON pr.id = b.program_id
         JOIN department d ON d.id = pr.department_id
         WHERE se.student_id = $1
         ORDER BY se.id DESC`,
        [studentId]
      );

      // 3. Subgroups / Practical Batches
      const subgroupsRes = await query(
        `SELECT sg.id, sg.section_id, sg.name, sg.kind, sg.is_active,
                sec.name AS section_name
         FROM student_subgroup_member sgm
         JOIN student_subgroup sg ON sg.id = sgm.subgroup_id
         JOIN section sec ON sec.id = sg.section_id
         WHERE sgm.student_id = $1
         ORDER BY sg.name ASC`,
        [studentId]
      );

      // 4. Fee Information Visibility (exact NUMERIC(12,2) paise arithmetic)
      let feeSummary: any = { visible: false };
      if (showFees) {
        const invRes = await query(
          `SELECT fi.id, fi.invoice_no, fi.issued_on, fi.due_on,
                  fi.total::text AS total, fi.balance::text AS balance,
                  fi.is_challan, fi.status,
                  ay.label AS academic_year_label
           FROM fee_invoice fi
           LEFT JOIN academic_year ay ON ay.id = fi.academic_year_id
           WHERE fi.student_id = $1 AND fi.status <> 'cancelled'
           ORDER BY fi.issued_on DESC, fi.id DESC`,
          [studentId]
        );
        const concRes = await query(
          `SELECT COALESCE(SUM(amount), 0)::numeric(12,2)::text AS total_concession
           FROM concession
           WHERE student_id = $1`,
          [studentId]
        );

        let totalPaise = 0n;
        let balPaise = 0n;
        for (const inv of invRes.rows) {
          totalPaise += this.toPaise(inv.total);
          balPaise += this.toPaise(inv.balance);
        }
        const paidPaise = totalPaise > balPaise ? totalPaise - balPaise : 0n;
        const concPaise = this.toPaise(concRes.rows[0]?.total_concession || '0.00');

        feeSummary = {
          visible: true,
          total_invoiced: this.paiseToRupees(totalPaise),
          total_concession: this.paiseToRupees(concPaise),
          total_paid: this.paiseToRupees(paidPaise),
          pending_balance: this.paiseToRupees(balPaise),
          fee_status:
            totalPaise === 0n
              ? 'no_invoices'
              : balPaise === 0n
              ? 'paid'
              : paidPaise > 0n
              ? 'partially_paid'
              : 'dues_pending',
          invoices: invRes.rows.map((inv: any) => ({
            ...inv,
            issued_on_ist: this.formatIstDate(inv.issued_on),
            due_on_ist: this.formatIstDate(inv.due_on),
          })),
        };
      }

      // 5. Assessment Results Now Visible in Student Profile (term_result, course_result, exam_attempt)
      const termResultsRes = await query(
        `SELECT tr.id, tr.term_id, t.name AS term_name,
                tr.sgpa::text AS sgpa, tr.cgpa::text AS cgpa,
                tr.credits_earned::text AS credits_earned,
                tr.published_at
         FROM term_result tr
         JOIN term t ON t.id = tr.term_id
         WHERE tr.student_id = $1
         ORDER BY t.seq ASC, tr.id ASC`,
        [studentId]
      );

      const courseResultsRes = await query(
        `SELECT cr.id, c.code AS course_code, c.title AS course_title, c.credits::text AS credits,
                t.name AS term_name,
                cr.internal_marks::text AS internal_marks,
                cr.external_marks::text AS external_marks,
                cr.total_marks::text AS total_marks,
                cr.grade, cr.grade_points::text AS grade_points, cr.result
         FROM course_result cr
         JOIN course_registration reg ON reg.id = cr.registration_id
         JOIN course_offering co ON co.id = reg.offering_id
         JOIN course c ON c.id = co.course_id
         JOIN term t ON t.id = co.term_id
         WHERE reg.student_id = $1
         ORDER BY t.seq ASC, c.code ASC`,
        [studentId]
      );

      const examAttemptsRes = await query(
        `SELECT ea.id, ex.name AS exam_name, ex.category AS exam_category,
                c.code AS course_code, c.title AS course_title,
                ep.max_marks::text AS max_marks, ep.pass_marks::text AS pass_marks,
                ea.total_marks::text AS total_marks, ea.status, ea.submitted_at
         FROM exam_attempt ea
         JOIN exam_paper ep ON ep.id = ea.paper_id
         JOIN exam ex ON ex.id = ep.exam_id
         JOIN course_offering co ON co.id = ep.offering_id
         JOIN course c ON c.id = co.course_id
         WHERE ea.student_id = $1
         ORDER BY ea.id DESC`,
        [studentId]
      );

      // 6. Student Diary Entries (individual + enrolled section entries)
      const enrolledSectionIds = enrollmentsRes.rows.map((e: any) => Number(e.section_id));
      const diaryRes = await query(
        `SELECT d.id, d.student_id, d.section_id, d.author_user_id, d.entry_date, d.kind, d.body,
                d.file_ids, d.acknowledged_at,
                sec.name AS section_name,
                TRIM(ap.first_name || ' ' || COALESCE(ap.last_name, '')) AS author_name
         FROM student_diary_entry d
         LEFT JOIN section sec ON sec.id = d.section_id
         LEFT JOIN app_user au ON au.id = d.author_user_id
         LEFT JOIN person ap ON ap.id = au.person_id
         WHERE d.student_id = $1
            OR (d.student_id IS NULL AND d.section_id = ANY($2::bigint[]))
         ORDER BY d.entry_date DESC, d.id DESC`,
        [studentId, enrolledSectionIds.length > 0 ? enrolledSectionIds : [-1]]
      );

      // 7. Communication History (messages sent to student or their guardians)
      const personIds = [
        Number(student.person_id),
        ...guardiansRes.rows.map((g: any) => Number(g.person_id)),
      ];
      const commsRes = await query(
        `SELECT m.id, m.channel, m.to_person_id, m.to_address, m.body, m.status,
                m.provider_ref, m.sent_at, m.delivered_at, m.error,
                TRIM(rp.first_name || ' ' || COALESCE(rp.last_name, '')) AS recipient_name,
                CASE WHEN m.to_person_id = $1 THEN 'student' ELSE 'parent' END AS recipient_role
         FROM message m
         LEFT JOIN person rp ON rp.id = m.to_person_id
         WHERE m.to_person_id = ANY($2::bigint[])
         ORDER BY m.id DESC
         LIMIT 50`,
        [Number(student.person_id), personIds]
      );

      return {
        ...student,
        email: shouldMask ? this.maskEmail(student.email) : student.email,
        phone: shouldMask ? this.maskPhone(student.phone) : student.phone,
        abc_id:
          shouldMask && student.abc_id ? `********${String(student.abc_id).slice(-4)}` : student.abc_id,
        address:
          shouldMask && student.address
            ? { city: student.address?.city, state: student.address?.state, masked: true }
            : student.address,
        masked_by_compliance: shouldMask,
        admitted_on_ist: this.formatIstDate(student.admitted_on),
        date_of_birth_ist: this.formatIstDate(student.date_of_birth),
        photo: {
          photo_file_id: student.photo_file_id,
          file_name: student.photo_file_name || 'student_portrait.svg',
          mime_type: student.photo_mime_type || 'image/svg+xml',
          enlarged_url: this.buildStudentAvatarDataUrl(
            student.full_name,
            student.admission_no,
            student.photo_file_name
          ),
        },
        guardians: guardiansRes.rows.map((g: any) => ({
          ...g,
          email: shouldMask ? this.maskEmail(g.email) : g.email,
          phone: shouldMask ? this.maskPhone(g.phone) : g.phone,
          annual_income: shouldMask && g.annual_income ? 'MASKED' : g.annual_income,
        })),
        enrollments: enrollmentsRes.rows,
        subgroups: subgroupsRes.rows,
        fee_summary: feeSummary,
        assessment_results: {
          term_results: termResultsRes.rows.map((tr: any) => ({
            ...tr,
            published_at_ist: this.formatIstDate(tr.published_at),
          })),
          course_results: courseResultsRes.rows,
          exam_attempts: examAttemptsRes.rows.map((ea: any) => ({
            ...ea,
            submitted_at_ist: this.formatIstDate(ea.submitted_at),
          })),
        },
        diary_entries: diaryRes.rows.map((d: any) => ({
          ...d,
          entry_date_ist: this.formatIstDate(d.entry_date),
          acknowledged_at_ist: this.formatIstDate(d.acknowledged_at),
        })),
        communications: commsRes.rows.map((m: any) => ({
          ...m,
          sent_at_ist: this.formatIstDate(m.sent_at),
          delivered_at_ist: this.formatIstDate(m.delivered_at),
        })),
      };
    });
  }

  async getStudentPhoto(studentIdRaw: string, user: any) {
    const profile = await this.getStudentProfile(studentIdRaw, user);
    return {
      student_id: String(profile.id),
      full_name: profile.full_name,
      admission_no: profile.admission_no,
      roll_no: profile.roll_no || profile.enrollments?.[0]?.roll_no || null,
      section_name: profile.enrollments?.[0]?.section_name || null,
      program_name: profile.enrollments?.[0]?.program_name || null,
      photo_file_id: profile.photo.photo_file_id,
      file_name: profile.photo.file_name,
      enlarged_url: profile.photo.enlarged_url,
    };
  }

  async updateStudentDetails(studentIdRaw: string, dto: UpdateStudentDetailsDto, user: any) {
    const studentId = Number(studentIdRaw);
    await this.tenantDb.execute(async ({ query }) => {
      const scope = await this.resolveCallerScopeInTx(query, user);
      await this.assertStudentAccessibleInTx(query, scope, studentId);

      if (!scope.isAdmin && !scope.policy.allowProfileEdit) {
        throw new HttpException(
          {
            title: 'Profile Edit Disabled',
            code: 'STUDENT_PROFILE_EDIT_DISABLED',
            message: 'Student profile editing is currently disabled by Student Details Access Control policy',
          },
          HttpStatus.FORBIDDEN
        );
      }

      const curRes = await query(`SELECT id, person_id, custom_fields FROM student WHERE id = $1`, [studentId]);
      const cur = curRes.rows[0];

      // Update person fields
      await query(
        `UPDATE person
         SET first_name = COALESCE($1, first_name),
             last_name = COALESCE($2, last_name),
             gender = COALESCE($3, gender),
             date_of_birth = COALESCE($4::date, date_of_birth),
             email = COALESCE($5, email),
             phone = COALESCE($6, phone),
             address = COALESCE($7::jsonb, address),
             photo_file_id = CASE WHEN $8::boolean THEN $9::bigint ELSE photo_file_id END,
             updated_at = now()
         WHERE id = $10`,
        [
          dto.first_name?.trim() || null,
          dto.last_name !== undefined ? dto.last_name?.trim() || null : null,
          dto.gender || null,
          dto.date_of_birth || null,
          dto.email ? dto.email.trim().toLowerCase() : null,
          dto.phone !== undefined ? dto.phone?.trim() || null : null,
          dto.address ? JSON.stringify(dto.address) : null,
          dto.photo_file_id !== undefined,
          dto.photo_file_id ? Number(dto.photo_file_id) : null,
          cur.person_id,
        ]
      );

      const mergedCustomFields =
        dto.custom_fields !== undefined
          ? { ...(cur.custom_fields || {}), ...dto.custom_fields }
          : cur.custom_fields || {};

      await query(
        `UPDATE student
         SET admission_no = COALESCE($1, admission_no),
             enrollment_no = COALESCE($2, enrollment_no),
             erp_id = COALESCE($3, erp_id),
             grn_no = COALESCE($4, grn_no),
             prn = COALESCE($5, prn),
             abc_id = COALESCE($6, abc_id),
             roll_no = COALESCE($7, roll_no),
             serial_no = COALESCE($8, serial_no),
             category = COALESCE($9, category),
             status = COALESCE($10, status),
             is_differently_abled = COALESCE($11, is_differently_abled),
             is_lateral_entry = COALESCE($12, is_lateral_entry),
             domicile_state = COALESCE($13, domicile_state),
             nationality = COALESCE($14, nationality),
             admitted_on = COALESCE($15::date, admitted_on),
             is_login_locked = COALESCE($16, is_login_locked),
             custom_fields = $17::jsonb
         WHERE id = $18`,
        [
          dto.admission_no?.trim() || null,
          dto.enrollment_no !== undefined ? dto.enrollment_no?.trim() || null : null,
          dto.erp_id !== undefined ? dto.erp_id?.trim() || null : null,
          dto.grn_no !== undefined ? dto.grn_no?.trim() || null : null,
          dto.prn !== undefined ? dto.prn?.trim() || null : null,
          dto.abc_id !== undefined ? dto.abc_id?.trim() || null : null,
          dto.roll_no !== undefined ? dto.roll_no?.trim() || null : null,
          dto.serial_no !== undefined ? dto.serial_no : null,
          dto.category?.trim() || null,
          dto.status || null,
          dto.is_differently_abled !== undefined ? dto.is_differently_abled : null,
          dto.is_lateral_entry !== undefined ? dto.is_lateral_entry : null,
          dto.domicile_state || null,
          dto.nationality || null,
          dto.admitted_on || null,
          dto.is_login_locked !== undefined ? dto.is_login_locked : null,
          JSON.stringify(mergedCustomFields),
          studentId,
        ]
      );

      if (dto.section_id) {
        const targetSecId = Number(dto.section_id);
        await this.assertSectionAccessibleInTx(query, scope, targetSecId);
        await query(
          `INSERT INTO student_enrollment (student_id, section_id, roll_no, status)
           VALUES ($1, $2, $3, 'active')
           ON CONFLICT (student_id, section_id) DO UPDATE
           SET roll_no = COALESCE(EXCLUDED.roll_no, student_enrollment.roll_no),
               status = 'active'`,
          [studentId, targetSecId, dto.roll_no?.trim() || null]
        );
      }
    });

    return this.getStudentProfile(String(studentId), user);
  }

  // =========================================================================
  // 3. IMPORT & EXPORT STUDENT DETAILS (import_job, export_job)
  // =========================================================================

  getStudentImportTemplate(): string {
    return [
      'admission_no,first_name,last_name,email,phone,gender,date_of_birth,roll_no,erp_id,prn,abc_id,category,status,section_name,guardian_name,guardian_relation,guardian_email,guardian_phone',
      'ADM-2026-901,Rohan,Deshmukh,rohan.deshmukh@student.edu,+91 9845123401,male,2006-04-12,R-201,ERP-2026-901,PRN2026901,ABC123456789012,general,active,Division A,Suresh Deshmukh,father,suresh.deshmukh@parent.edu,+91 9845123402',
    ].join('\n');
  }

  async importStudents(dto: ImportStudentRowsDto, user: any) {
    const rawRows: Array<Record<string, any>> =
      dto.rows && dto.rows.length > 0
        ? dto.rows
        : dto.csvContent
        ? this.parseCsvToObjects(dto.csvContent)
        : [];

    if (rawRows.length === 0) {
      throw new HttpException(
        {
          title: 'Empty Import Payload',
          code: 'EMPTY_IMPORT_PAYLOAD',
          message: 'Provide non-empty csvContent or rows for student import',
        },
        HttpStatus.BAD_REQUEST
      );
    }

    const mode = dto.mode || 'upsert';
    const errors: Array<{ row: number; field: string; value: string; message: string }> = [];
    let okRows = 0;

    return this.tenantDb.execute(async ({ query }) => {
      const scope = await this.resolveCallerScopeInTx(query, user);

      // Load custom fields for student
      const cfRes = await query(
        `SELECT key, label, is_required FROM custom_field_def WHERE entity = 'student' AND is_active = true`
      );
      const customFieldDefs = cfRes.rows;

      for (let idx = 0; idx < rawRows.length; idx++) {
        const rowNum = idx + 2;
        const r = rawRows[idx];
        const admissionNo = String(r.admission_no || '').trim();
        const firstName = String(r.first_name || '').trim();
        const email = String(r.email || '').trim().toLowerCase();

        if (!admissionNo) {
          errors.push({ row: rowNum, field: 'admission_no', value: '', message: 'admission_no is required' });
          continue;
        }
        if (!firstName) {
          errors.push({ row: rowNum, field: 'first_name', value: '', message: 'first_name is required' });
          continue;
        }
        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          errors.push({ row: rowNum, field: 'email', value: email, message: 'Invalid email format' });
          continue;
        }
        if (r.status && !['active', 'passed_out', 'dropped', 'rusticated', 'on_hold'].includes(String(r.status).trim())) {
          errors.push({
            row: rowNum,
            field: 'status',
            value: String(r.status),
            message: 'status must be active, passed_out, dropped, rusticated, or on_hold',
          });
          continue;
        }

        // Resolve optional section by section_id or section_name
        let sectionId: number | null = null;
        if (r.section_id && String(r.section_id).trim()) {
          sectionId = Number(r.section_id);
        } else if (r.section_name && String(r.section_name).trim()) {
          const secLookup = await query(
            `SELECT id FROM section WHERE LOWER(name) = LOWER($1) ORDER BY id ASC LIMIT 1`,
            [String(r.section_name).trim()]
          );
          if (secLookup.rows.length === 0) {
            errors.push({
              row: rowNum,
              field: 'section_name',
              value: String(r.section_name),
              message: `Section '${r.section_name}' was not found`,
            });
            continue;
          }
          sectionId = Number(secLookup.rows[0].id);
        }

        if (sectionId && scope.mode !== 'all' && !scope.allowedSectionIds.includes(sectionId)) {
          errors.push({
            row: rowNum,
            field: 'section_name',
            value: String(r.section_name || sectionId),
            message: 'Faculty cannot import students into a section outside their taught/mentored scope',
          });
          continue;
        }

        // Collect custom field values if present in CSV
        const customFieldsPayload: Record<string, any> = {};
        let missingReqCf = false;
        for (const cf of customFieldDefs) {
          if (r[cf.key] !== undefined && String(r[cf.key]).trim() !== '') {
            customFieldsPayload[cf.key] = String(r[cf.key]).trim();
          } else if (cf.is_required) {
            errors.push({
              row: rowNum,
              field: cf.key,
              value: '',
              message: `Required custom field '${cf.label}' is missing`,
            });
            missingReqCf = true;
            break;
          }
        }
        if (missingReqCf) continue;

        try {
          const existingStud = await query(
            `SELECT id, person_id, custom_fields FROM student WHERE LOWER(admission_no) = LOWER($1) LIMIT 1`,
            [admissionNo]
          );

          let studentId: number;
          if (existingStud.rows.length > 0) {
            if (mode === 'insert') {
              errors.push({
                row: rowNum,
                field: 'admission_no',
                value: admissionNo,
                message: `Duplicate admission_no '${admissionNo}' in insert-only mode`,
              });
              continue;
            }
            studentId = Number(existingStud.rows[0].id);
            const personId = Number(existingStud.rows[0].person_id);
            await query(
              `UPDATE person
               SET first_name = $1,
                   last_name = COALESCE($2, last_name),
                   email = COALESCE($3, email),
                   phone = COALESCE($4, phone),
                   gender = COALESCE($5, gender),
                   date_of_birth = COALESCE($6::date, date_of_birth),
                   updated_at = now()
               WHERE id = $7`,
              [
                firstName,
                r.last_name ? String(r.last_name).trim() : null,
                email || null,
                r.phone ? String(r.phone).trim() : null,
                r.gender ? String(r.gender).trim() : null,
                r.date_of_birth ? String(r.date_of_birth).trim() : null,
                personId,
              ]
            );

            await query(
              `UPDATE student
               SET roll_no = COALESCE($1, roll_no),
                   erp_id = COALESCE($2, erp_id),
                   prn = COALESCE($3, prn),
                   abc_id = COALESCE($4, abc_id),
                   category = COALESCE($5, category),
                   status = COALESCE($6, status),
                   custom_fields = $7::jsonb
               WHERE id = $8`,
              [
                r.roll_no ? String(r.roll_no).trim() : null,
                r.erp_id ? String(r.erp_id).trim() : null,
                r.prn ? String(r.prn).trim() : null,
                r.abc_id ? String(r.abc_id).trim() : null,
                r.category ? String(r.category).trim().toLowerCase() : null,
                r.status ? String(r.status).trim() : null,
                JSON.stringify({ ...(existingStud.rows[0].custom_fields || {}), ...customFieldsPayload }),
                studentId,
              ]
            );
          } else {
            const pRes = await query(
              `INSERT INTO person (first_name, last_name, gender, date_of_birth, email, phone)
               VALUES ($1, $2, $3, $4::date, $5, $6)
               RETURNING id`,
              [
                firstName,
                r.last_name ? String(r.last_name).trim() : null,
                r.gender ? String(r.gender).trim() : null,
                r.date_of_birth ? String(r.date_of_birth).trim() : null,
                email || null,
                r.phone ? String(r.phone).trim() : null,
              ]
            );
            const sRes = await query(
              `INSERT INTO student (
                 person_id, admission_no, roll_no, erp_id, prn, abc_id,
                 category, status, admitted_on, custom_fields
               )
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, CURRENT_DATE, $9::jsonb)
               RETURNING id`,
              [
                pRes.rows[0].id,
                admissionNo,
                r.roll_no ? String(r.roll_no).trim() : null,
                r.erp_id ? String(r.erp_id).trim() : null,
                r.prn ? String(r.prn).trim() : null,
                r.abc_id ? String(r.abc_id).trim() : null,
                r.category ? String(r.category).trim().toLowerCase() : 'general',
                r.status ? String(r.status).trim() : 'active',
                JSON.stringify(customFieldsPayload),
              ]
            );
            studentId = Number(sRes.rows[0].id);
          }

          if (sectionId) {
            await query(
              `INSERT INTO student_enrollment (student_id, section_id, roll_no, status)
               VALUES ($1, $2, $3, 'active')
               ON CONFLICT (student_id, section_id) DO UPDATE
               SET roll_no = COALESCE(EXCLUDED.roll_no, student_enrollment.roll_no)`,
              [studentId, sectionId, r.roll_no ? String(r.roll_no).trim() : null]
            );
          }

          // Optional guardian import on same row
          if (r.guardian_name && String(r.guardian_name).trim()) {
            const gParts = String(r.guardian_name).trim().split(/\s+/);
            const gFirst = gParts[0];
            const gLast = gParts.slice(1).join(' ') || null;
            const gRelation = r.guardian_relation ? String(r.guardian_relation).trim() : 'guardian';
            const existingG = await query(
              `SELECT id, person_id FROM guardian WHERE student_id = $1 AND LOWER(relation) = LOWER($2) LIMIT 1`,
              [studentId, gRelation]
            );
            if (existingG.rows.length === 0) {
              const gpRes = await query(
                `INSERT INTO person (first_name, last_name, email, phone)
                 VALUES ($1, $2, $3, $4)
                 RETURNING id`,
                [
                  gFirst,
                  gLast,
                  r.guardian_email ? String(r.guardian_email).trim().toLowerCase() : null,
                  r.guardian_phone ? String(r.guardian_phone).trim() : null,
                ]
              );
              await query(
                `INSERT INTO guardian (person_id, student_id, relation)
                 VALUES ($1, $2, $3)`,
                [gpRes.rows[0].id, studentId, gRelation]
              );
            }
          }

          okRows++;
        } catch (err: any) {
          errors.push({
            row: rowNum,
            field: 'admission_no',
            value: admissionNo,
            message: err?.message || 'Database validation failed for row',
          });
        }
      }

      const jobRes = await query(
        `INSERT INTO import_job (
           module_code, entity, mode, status, total_rows, ok_rows, error_rows, errors, created_by, finished_at
         )
         VALUES ('student_details', 'student', $1, 'done', $2, $3, $4, $5::jsonb, $6, now())
         RETURNING id`,
        [
          mode,
          rawRows.length,
          okRows,
          errors.length,
          JSON.stringify(errors),
          user?.userId ? Number(user.userId) : null,
        ]
      );
      const jobId = String(jobRes.rows[0].id);

      return {
        jobId,
        totalRows: rawRows.length,
        okRows,
        errorRows: errors.length,
        errors,
        errorDownloadPath: `/api/v1/student-details/imports/${jobId}/errors`,
      };
    });
  }

  async getImportJob(jobId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT id, module_code, entity, mode, status, total_rows, ok_rows, error_rows, errors, created_at, finished_at
         FROM import_job
         WHERE id = $1 AND module_code = 'student_details'`,
        [Number(jobId)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Import Job Not Found', code: 'IMPORT_JOB_NOT_FOUND', message: `Import job '${jobId}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async getImportErrorsCsv(jobId: string): Promise<string> {
    const job = await this.getImportJob(jobId);
    const errors: Array<{ row: number; field: string; value: string; message: string }> = job.errors || [];
    const lines = ['row,field,value,message'];
    for (const e of errors) {
      lines.push(
        [e.row, this.escapeCsv(e.field), this.escapeCsv(e.value), this.escapeCsv(e.message)].join(',')
      );
    }
    return lines.join('\n');
  }

  async exportStudents(filters: Record<string, any>, user: any) {
    const listing = await this.listStudents(
      {
        ...filters,
        page: 1,
        limit: 250,
      },
      user
    );

    const customFieldsRes = await this.tenantDb.execute(async ({ query }) =>
      query(`SELECT key, label FROM custom_field_def WHERE entity = 'student' AND is_active = true ORDER BY sort_order ASC`)
    );
    const cfKeys: string[] = customFieldsRes.rows.map((r: any) => String(r.key));

    const baseHeaders = [
      'admission_no',
      'roll_no',
      'full_name',
      'email',
      'phone',
      'gender',
      'category',
      'status',
      'erp_id',
      'prn',
      'abc_id',
      'department_name',
      'program_name',
      'section_name',
      'subgroups',
      'guardian_name',
      'fee_pending_balance',
      'latest_cgpa',
    ];
    const allHeaders = [...baseHeaders, ...cfKeys];
    const lines = [allHeaders.join(',')];

    for (const row of listing.data) {
      const sgLabels = Array.isArray(row.subgroups)
        ? row.subgroups.map((s: any) => s.name).join('; ')
        : '';
      const vals = [
        row.admission_no,
        row.roll_no,
        row.full_name,
        row.email,
        row.phone,
        row.gender,
        row.category,
        row.status,
        row.erp_id,
        row.prn,
        row.abc_id,
        row.department_name,
        row.program_name,
        row.section_name,
        sgLabels,
        row.guardian_name,
        row.fee_summary?.visible ? row.fee_summary.pending_balance : '',
        row.latest_cgpa || '',
        ...cfKeys.map((k) => row.custom_fields?.[k] ?? ''),
      ];
      lines.push(vals.map((v) => this.escapeCsv(v)).join(','));
    }

    const csv = lines.join('\n');
    const { jobId } = await this.tenantDb.execute(async ({ query }) =>
      this.recordExportJobInTx(query, 'student_details_export', 'csv', filters, Buffer.from(csv, 'utf8'), user?.userId)
    );

    return {
      jobId,
      rowCount: listing.data.length,
      csv,
    };
  }

  // =========================================================================
  // 4. SEND LOGIN DETAILS (STUDENT / PARENT) & SEND MAIL TO STUDENT / PARENTS
  // =========================================================================

  async sendStudentLoginDetails(dto: SendStudentLoginDto, tenantDomain: string, user: any) {
    const ids = (dto.student_ids || []).map((x) => Number(x)).filter((n) => n > 0);
    if (ids.length === 0) {
      throw new HttpException(
        { title: 'No Students Selected', code: 'NO_STUDENTS_SELECTED', message: 'Provide at least one student_id' },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      const scope = await this.resolveCallerScopeInTx(query, user);
      const instRes = await query(`SELECT name FROM institution LIMIT 1`);
      const collegeName = instRes.rows[0]?.name || 'Campus ERP Institution';

      let sentCount = 0;
      const skipped: Array<{ student_id: string; reason: string }> = [];
      const messageIds: string[] = [];

      for (const sid of ids) {
        await this.assertStudentAccessibleInTx(query, scope, sid);
        const sRes = await query(
          `SELECT s.id, s.person_id, s.admission_no, s.is_login_locked,
                  TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS full_name,
                  p.email,
                  u.id AS user_id, u.username
           FROM student s
           JOIN person p ON p.id = s.person_id
           LEFT JOIN app_user u ON u.person_id = p.id
           WHERE s.id = $1`,
          [sid]
        );
        const st = sRes.rows[0];
        if (!st?.email) {
          skipped.push({ student_id: String(sid), reason: 'Missing student email address' });
          continue;
        }
        if (st.is_login_locked) {
          skipped.push({ student_id: String(sid), reason: 'Student login is locked' });
          continue;
        }

        let userId = st.user_id;
        let username = st.username;
        if (!userId) {
          username = st.email.toLowerCase();
          const uIns = await query(
            `INSERT INTO app_user (person_id, username, password_hash, status)
             VALUES ($1, $2, NULL, 'invited')
             RETURNING id, username`,
            [st.person_id, username]
          );
          userId = uIns.rows[0].id;
          username = uIns.rows[0].username;
        }

        const rawToken = crypto.randomBytes(20).toString('hex');
        const activateUrl = `https://${tenantDomain}/login?activate=${rawToken}&user=${encodeURIComponent(username)}`;
        const body = [
          `Subject: ${collegeName} — Your Campus ERP Student Login Details`,
          `Dear ${st.full_name} (Admission No: ${st.admission_no}),`,
          `Your Campus ERP student portal login username is ${username}.`,
          `Use this one-time activation link within 24 hours to sign in and set your password: ${activateUrl}`,
        ].join('\n');

        const msgRes = await query(
          `INSERT INTO message (channel, to_person_id, to_address, body, status, provider_ref, sent_at)
           VALUES ('email', $1, $2, $3, 'sent', $4, now())
           RETURNING id`,
          [st.person_id, st.email, body, `resend_stud_login_${crypto.randomBytes(6).toString('hex')}`]
        );
        messageIds.push(String(msgRes.rows[0].id));
        sentCount++;
      }

      return {
        sentCount,
        skippedCount: skipped.length,
        skipped,
        messageIds,
      };
    });
  }

  async sendParentLoginDetails(dto: SendParentLoginDto, tenantDomain: string, user: any) {
    const ids = (dto.student_ids || []).map((x) => Number(x)).filter((n) => n > 0);
    if (ids.length === 0) {
      throw new HttpException(
        { title: 'No Students Selected', code: 'NO_STUDENTS_SELECTED', message: 'Provide at least one student_id' },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      const scope = await this.resolveCallerScopeInTx(query, user);
      const instRes = await query(`SELECT name FROM institution LIMIT 1`);
      const collegeName = instRes.rows[0]?.name || 'Campus ERP Institution';

      // Ensure parent role exists with diary view permission
      const parentRoleRes = await query(
        `INSERT INTO role (code, name)
         VALUES ('parent', 'Parent / Guardian')
         ON CONFLICT (institution_id, code) DO UPDATE SET name = 'Parent / Guardian'
         RETURNING id`
      );
      const parentRoleId = parentRoleRes.rows[0]?.id;

      let sentCount = 0;
      const skipped: Array<{ student_id: string; reason: string }> = [];
      const messageIds: string[] = [];

      for (const sid of ids) {
        await this.assertStudentAccessibleInTx(query, scope, sid);
        const gRes = await query(
          `SELECT g.id AS guardian_id, g.person_id, g.relation,
                  TRIM(gp.first_name || ' ' || COALESCE(gp.last_name, '')) AS guardian_name,
                  gp.email AS guardian_email,
                  TRIM(sp.first_name || ' ' || COALESCE(sp.last_name, '')) AS student_name,
                  s.admission_no,
                  gu.id AS user_id, gu.username
           FROM guardian g
           JOIN person gp ON gp.id = g.person_id
           JOIN student s ON s.id = g.student_id
           JOIN person sp ON sp.id = s.person_id
           LEFT JOIN app_user gu ON gu.person_id = gp.id
           WHERE g.student_id = $1
           ORDER BY g.id ASC`,
          [sid]
        );

        const withEmail = gRes.rows.filter((r: any) => Boolean(r.guardian_email));
        if (withEmail.length === 0) {
          skipped.push({ student_id: String(sid), reason: 'No guardian with email address configured' });
          continue;
        }

        for (const g of withEmail) {
          let gUserId = g.user_id;
          let gUsername = g.username;
          if (!gUserId) {
            gUsername = g.guardian_email.toLowerCase();
            const uIns = await query(
              `INSERT INTO app_user (person_id, username, password_hash, status)
               VALUES ($1, $2, NULL, 'invited')
               ON CONFLICT (username) DO UPDATE SET status = app_user.status
               RETURNING id, username`,
              [g.person_id, gUsername]
            );
            gUserId = uIns.rows[0].id;
            gUsername = uIns.rows[0].username;
          }
          if (parentRoleId && gUserId) {
            await query(
              `INSERT INTO user_role (user_id, role_id, scope_type)
               VALUES ($1, $2, 'institution')
               ON CONFLICT DO NOTHING`,
              [gUserId, parentRoleId]
            );
          }

          const rawToken = crypto.randomBytes(20).toString('hex');
          const activateUrl = `https://${tenantDomain}/login?activate=${rawToken}&user=${encodeURIComponent(gUsername)}`;
          const body = [
            `Subject: ${collegeName} — Parent Portal Login Details (${g.student_name})`,
            `Dear ${g.guardian_name},`,
            `Your Campus ERP Parent Portal login (${gUsername}) for ward ${g.student_name} (${g.admission_no}) is ready.`,
            `Activate your parent login with this one-time link: ${activateUrl}`,
          ].join('\n');

          const msgRes = await query(
            `INSERT INTO message (channel, to_person_id, to_address, body, status, provider_ref, sent_at)
             VALUES ('email', $1, $2, $3, 'sent', $4, now())
             RETURNING id`,
            [g.person_id, g.guardian_email, body, `resend_parent_login_${crypto.randomBytes(6).toString('hex')}`]
          );
          messageIds.push(String(msgRes.rows[0].id));
          sentCount++;
        }
      }

      return {
        sentCount,
        skippedCount: skipped.length,
        skipped,
        messageIds,
      };
    });
  }

  async sendMail(dto: SendStudentMailDto, user: any) {
    const ids = (dto.student_ids || []).map((x) => Number(x)).filter((n) => n > 0);
    if (ids.length === 0) {
      throw new HttpException(
        { title: 'No Students Selected', code: 'NO_STUDENTS_SELECTED', message: 'Provide at least one student_id' },
        HttpStatus.BAD_REQUEST
      );
    }
    if (!dto.subject?.trim() || !dto.body?.trim()) {
      throw new HttpException(
        { title: 'Missing Mail Content', code: 'MAIL_CONTENT_REQUIRED', message: 'Subject and body are required' },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      const scope = await this.resolveCallerScopeInTx(query, user);
      const messageIds: string[] = [];
      let sentCount = 0;

      for (const sid of ids) {
        await this.assertStudentAccessibleInTx(query, scope, sid);

        if (dto.recipient_type === 'student' || dto.recipient_type === 'both') {
          const sRes = await query(
            `SELECT s.person_id, p.email, TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS full_name
             FROM student s JOIN person p ON p.id = s.person_id
             WHERE s.id = $1`,
            [sid]
          );
          const st = sRes.rows[0];
          if (st?.email) {
            const formattedBody = `Subject: ${dto.subject.trim()}\n\n${dto.body.trim()}`;
            const mRes = await query(
              `INSERT INTO message (template_id, channel, to_person_id, to_address, body, status, provider_ref, sent_at)
               VALUES ($1, 'email', $2, $3, $4, 'sent', $5, now())
               RETURNING id`,
              [
                dto.template_id ? Number(dto.template_id) : null,
                st.person_id,
                st.email,
                formattedBody,
                `resend_mail_${crypto.randomBytes(6).toString('hex')}`,
              ]
            );
            messageIds.push(String(mRes.rows[0].id));
            sentCount++;
          }
        }

        if (dto.recipient_type === 'parent' || dto.recipient_type === 'both') {
          const gRes = await query(
            `SELECT g.person_id, gp.email
             FROM guardian g JOIN person gp ON gp.id = g.person_id
             WHERE g.student_id = $1 AND gp.email IS NOT NULL`,
            [sid]
          );
          for (const g of gRes.rows) {
            const formattedBody = `Subject: ${dto.subject.trim()}\n\n${dto.body.trim()}`;
            const mRes = await query(
              `INSERT INTO message (template_id, channel, to_person_id, to_address, body, status, provider_ref, sent_at)
               VALUES ($1, 'email', $2, $3, $4, 'sent', $5, now())
               RETURNING id`,
              [
                dto.template_id ? Number(dto.template_id) : null,
                g.person_id,
                g.email,
                formattedBody,
                `resend_parent_mail_${crypto.randomBytes(6).toString('hex')}`,
              ]
            );
            messageIds.push(String(mRes.rows[0].id));
            sentCount++;
          }
        }
      }

      return {
        recipientType: dto.recipient_type,
        sentCount,
        messageIds,
      };
    });
  }
}
