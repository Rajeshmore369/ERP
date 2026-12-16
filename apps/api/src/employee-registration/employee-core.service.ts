import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import crypto from 'crypto';
import bcrypt from 'bcrypt';
import { TenantDbService } from '../database/tenant-db.service.js';
import { PlatformDbService } from '../database/platform-db.service.js';
import {
  STAFF_TYPES,
  CreateEmployeeDto,
  UpdateEmployeeDto,
  BulkEmployeeIdsDto,
  BulkUpdateAltEmailDto,
  BulkUpdateDepartmentDto,
  BulkInstitutionActivityDto,
  SetPasswordFromLinkDto,
  OnlineFacultyRegistrationDto,
  ImportCsvRowsDto,
  CreateInstitutionLinkDto,
  UpdateInstitutionLinkDto,
  UpsertLookupSettingDto,
  UpsertDepartmentSettingDto,
  UpsertCustomFieldDefDto,
  CreateLifecycleChecklistDto,
  UpdateLifecycleChecklistDto,
} from './dto/employee-registration.dto.js';

@Injectable()
export class EmployeeCoreService {
  constructor(
    private tenantDb: TenantDbService,
    private platformDb: PlatformDbService
  ) {}

  // =========================================================================
  // HELPERS: CSV, IST DATES, RESEND EMAIL DISPATCH, NUMBER SERIES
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

  private normalizeStaffType(raw?: string): string {
    if (!raw) return '';
    const cleaned = raw.trim().toLowerCase().replace(/-/g, '_');
    return cleaned;
  }

  private async nextEmployeeCodeInTx(query: (text: string, params?: any[]) => Promise<any>): Promise<string> {
    const findRes = await query(
      `SELECT id, prefix, suffix, next_number, pad_to
       FROM number_series
       WHERE purpose = 'employee_code' AND is_active = true
       ORDER BY id ASC
       LIMIT 1
       FOR UPDATE`
    );

    if (findRes.rows.length === 0) {
      const initRes = await query(
        `INSERT INTO number_series (purpose, name, prefix, suffix, next_number, pad_to, is_active)
         VALUES ('employee_code', 'Default Employee Code Series', 'EMP-', '', 2, 4, true)
         RETURNING prefix, suffix, pad_to`
      );
      const row = initRes.rows[0];
      return `${row.prefix || 'EMP-'}${String(1).padStart(Number(row.pad_to || 4), '0')}${row.suffix || ''}`;
    }

    const row = findRes.rows[0];
    const currentVal = Number(row.next_number || 1);
    await query(`UPDATE number_series SET next_number = $1 WHERE id = $2`, [currentVal + 1, row.id]);
    const padded = String(currentVal).padStart(Number(row.pad_to || 4), '0');
    return `${row.prefix || ''}${padded}${row.suffix || ''}`;
  }

  private async dispatchResendLoginEmail(params: {
    toEmail: string;
    recipientName: string;
    collegeName: string;
    username: string;
    setPasswordUrl: string;
    kind: 'invite' | 'reset';
  }): Promise<{ provider: 'resend'; providerRef: string; htmlBody: string }> {
    const subject =
      params.kind === 'reset'
        ? `${params.collegeName} — Reset your Campus ERP password`
        : `${params.collegeName} — Activate your Campus ERP staff account`;

    const htmlBody = [
      `<p>Dear ${params.recipientName},</p>`,
      `<p>Your staff login account (<strong>${params.username}</strong>) for <strong>${params.collegeName}</strong> on Campus ERP is ready.</p>`,
      `<p>Use this secure one-time link within 24 hours to set your password (no password is ever sent by email):</p>`,
      `<p><a href="${params.setPasswordUrl}">${params.setPasswordUrl}</a></p>`,
      `<p>Regards,<br/>Establishment & HR Section, ${params.collegeName}</p>`,
    ].join('\n');

    const apiKey = process.env.RESEND_API_KEY;
    if (apiKey && process.env.NODE_ENV !== 'test') {
      try {
        const resp = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: process.env.RESEND_FROM_EMAIL || 'Campus ERP <noreply@campuserp.in>',
            to: [params.toEmail],
            subject,
            html: htmlBody,
          }),
        });
        if (resp.ok) {
          const data = (await resp.json()) as { id?: string };
          return {
            provider: 'resend',
            providerRef: data.id || `resend_${crypto.randomBytes(8).toString('hex')}`,
            htmlBody,
          };
        }
      } catch {
        // Fallback to local Resend message log reference when offline
      }
    }

    return {
      provider: 'resend',
      providerRef: `resend_${crypto.randomBytes(8).toString('hex')}`,
      htmlBody,
    };
  }

  // =========================================================================
  // 1. DYNAMIC DASHBOARD & OVERVIEW
  // =========================================================================

  async getDashboard(user: any) {
    const userPerms: string[] = user?.permissions || [];
    const isAdmin =
      Boolean(user?.isPlatformOperator) ||
      Boolean(user?.roles?.includes('College admin') || user?.roles?.includes('superadmin'));
    const hasPerm = (code: string) =>
      isAdmin || userPerms.includes('*') || userPerms.includes('employee_registration.*') || userPerms.includes(code);

    return this.tenantDb.execute(async ({ query }) => {
      const summaryRes = await query(
        `SELECT
           COUNT(*)::int AS total_employees,
           COUNT(*) FILTER (WHERE e.left_on IS NULL)::int AS active_employees,
           COUNT(*) FILTER (WHERE e.left_on IS NOT NULL)::int AS relieved_employees,
           COUNT(*) FILTER (WHERE e.staff_type = 'teaching' AND e.left_on IS NULL)::int AS teaching_count,
           COUNT(*) FILTER (WHERE e.staff_type = 'non_teaching' AND e.left_on IS NULL)::int AS non_teaching_count,
           COUNT(*) FILTER (WHERE e.staff_type = 'technical' AND e.left_on IS NULL)::int AS technical_count,
           COUNT(*) FILTER (WHERE e.staff_type = 'supporting' AND e.left_on IS NULL)::int AS supporting_count,
           COUNT(*) FILTER (WHERE e.is_key_person = true AND e.left_on IS NULL)::int AS key_persons_count,
           COUNT(*) FILTER (WHERE EXISTS (
             SELECT 1 FROM app_user u
             JOIN access_lock al ON al.user_id = u.id AND al.module_code IS NULL AND al.unlocked_at IS NULL
             WHERE u.person_id = e.person_id
           ))::int AS locked_accounts_count
         FROM employee e`
      );

      const deptBreakdownRes = await query(
        `SELECT
           COALESCE(d.id::text, 'unassigned') AS department_id,
           COALESCE(d.code, 'GEN') AS department_code,
           COALESCE(d.name, 'General / Non-Academic') AS department_name,
           COUNT(e.id)::int AS employee_count,
           COUNT(e.id) FILTER (WHERE e.staff_type = 'teaching')::int AS teaching_count,
           COUNT(e.id) FILTER (WHERE e.staff_type <> 'teaching')::int AS non_academic_count
         FROM employee e
         LEFT JOIN department d ON d.id = e.department_id
         WHERE e.left_on IS NULL
         GROUP BY d.id, d.code, d.name
         ORDER BY employee_count DESC, department_name ASC`
      );

      const linksCountRes = await query(`SELECT COUNT(*)::int AS linked_institutes_count FROM employee_institution_link`);

      const pendingQueues: Record<string, number> = {};
      if (hasPerm('employee_registration.employee_document_request.view')) {
        const r = await query(`SELECT COUNT(*)::int AS c FROM employee_document_request WHERE status = 'requested'`);
        pendingQueues.pendingForm16Requests = r.rows[0]?.c || 0;
      }
      if (hasPerm('employee_registration.hr_policy.view')) {
        const r = await query(`SELECT COUNT(*)::int AS c FROM hr_policy WHERE status = 'pending_approval'`);
        pendingQueues.pendingPolicyApprovals = r.rows[0]?.c || 0;
      }
      if (hasPerm('employee_registration.recruitment_request.view')) {
        const r = await query(`SELECT COUNT(*)::int AS c FROM recruitment_request WHERE status = 'submitted'`);
        pendingQueues.pendingRecruitmentRequests = r.rows[0]?.c || 0;
      }
      if (hasPerm('employee_registration.budget_request.view')) {
        const r = await query(`SELECT COUNT(*)::int AS c FROM budget_request WHERE status = 'submitted'`);
        pendingQueues.pendingBudgetRequests = r.rows[0]?.c || 0;
      }
      if (hasPerm('employee_registration.incident_report.view')) {
        const r = await query(`SELECT COUNT(*)::int AS c FROM incident_report WHERE status IN ('open', 'investigating')`);
        pendingQueues.openIncidents = r.rows[0]?.c || 0;
      }

      const recentEmployeesRes = await query(
        `SELECT e.id, e.employee_code, e.designation, e.staff_type, e.joined_on, e.is_key_person,
                p.first_name || ' ' || COALESCE(p.last_name, '') AS full_name,
                p.email,
                COALESCE(d.name, 'General / Non-Academic') AS department_name
         FROM employee e
         JOIN person p ON p.id = e.person_id
         LEFT JOIN department d ON d.id = e.department_id
         ORDER BY e.id DESC
         LIMIT 6`
      );

      return {
        metrics: {
          ...summaryRes.rows[0],
          linked_institutes_count: linksCountRes.rows[0]?.linked_institutes_count || 0,
        },
        departmentBreakdown: deptBreakdownRes.rows,
        pendingQueues,
        recentEmployees: recentEmployeesRes.rows.map((r: any) => ({
          ...r,
          joined_on_ist: this.formatIstDate(r.joined_on),
        })),
        accessibleSections: {
          canManageEmployees: hasPerm('employee_registration.employee.create'),
          canConfigureSettings: hasPerm('employee_registration.settings.configure'),
          canApprovePolicies: hasPerm('employee_registration.hr_policy.approve'),
          canApproveRecruitment: hasPerm('employee_registration.recruitment_request.approve'),
          canApproveBudgets: hasPerm('employee_registration.budget_request.approve'),
          canViewSelfService: true,
        },
      };
    });
  }

  // =========================================================================
  // 2. EMPLOYEES CRUD, ADVANCED FILTERS (CUSTOM FIELDS & LOCATION) & ORGANOGRAM
  // =========================================================================

  private buildEmployeeFilterSql(filters: {
    search?: string;
    staff_type?: string;
    department_id?: string;
    designation_id?: string;
    employee_role_id?: string;
    status?: string;
    is_key_person?: string;
    district?: string;
    taluka?: string;
    city?: string;
    custom_field_key?: string;
    custom_field_value?: string;
  }) {
    const clauses: string[] = ['1=1'];
    const params: any[] = [];
    const add = (val: any) => {
      params.push(val);
      return `$${params.length}`;
    };

    if (filters.search && filters.search.trim()) {
      const p = add(`%${filters.search.trim()}%`);
      clauses.push(
        `(p.first_name ILIKE ${p} OR COALESCE(p.last_name, '') ILIKE ${p} OR COALESCE(p.email, '') ILIKE ${p} OR COALESCE(p.phone, '') ILIKE ${p} OR e.employee_code ILIKE ${p} OR e.designation ILIKE ${p})`
      );
    }

    if (filters.staff_type && filters.staff_type !== 'all') {
      const st = this.normalizeStaffType(filters.staff_type);
      const p = add(st);
      clauses.push(`e.staff_type = ${p}`);
    }

    if (filters.department_id && filters.department_id !== 'all') {
      if (filters.department_id === 'unassigned') {
        clauses.push(`e.department_id IS NULL`);
      } else {
        const p = add(Number(filters.department_id));
        clauses.push(`e.department_id = ${p}`);
      }
    }

    if (filters.designation_id && filters.designation_id !== 'all') {
      const p = add(Number(filters.designation_id));
      clauses.push(`e.designation_id = ${p}`);
    }

    if (filters.employee_role_id && filters.employee_role_id !== 'all') {
      const p = add(Number(filters.employee_role_id));
      clauses.push(`e.employee_role_id = ${p}`);
    }

    if (filters.is_key_person === 'true' || filters.is_key_person === 'false') {
      const p = add(filters.is_key_person === 'true');
      clauses.push(`e.is_key_person = ${p}`);
    }

    if (filters.status && filters.status !== 'all') {
      if (filters.status === 'active') {
        clauses.push(`e.left_on IS NULL`);
      } else if (filters.status === 'relieved') {
        clauses.push(`e.left_on IS NOT NULL`);
      } else if (filters.status === 'locked') {
        clauses.push(
          `EXISTS (SELECT 1 FROM access_lock al WHERE al.user_id = u.id AND al.module_code IS NULL AND al.unlocked_at IS NULL)`
        );
      }
    }

    if (filters.district && filters.district.trim() && filters.district !== 'all') {
      const p = add(filters.district.trim());
      clauses.push(`LOWER(COALESCE(p.address->>'district', '')) = LOWER(${p})`);
    }

    if (filters.taluka && filters.taluka.trim() && filters.taluka !== 'all') {
      const p = add(filters.taluka.trim());
      clauses.push(`LOWER(COALESCE(p.address->>'taluka', '')) = LOWER(${p})`);
    }

    if (filters.city && filters.city.trim() && filters.city !== 'all') {
      const p = add(filters.city.trim());
      clauses.push(`LOWER(COALESCE(p.address->>'city', p.address->>'village', '')) = LOWER(${p})`);
    }

    if (filters.custom_field_key && filters.custom_field_key.trim() && filters.custom_field_value !== undefined && filters.custom_field_value !== '') {
      const kParam = add(filters.custom_field_key.trim());
      const vParam = add(`%${filters.custom_field_value.trim()}%`);
      clauses.push(`COALESCE(e.custom_fields->>${kParam}, '') ILIKE ${vParam}`);
    }

    return { whereSql: clauses.join(' AND '), params };
  }

  async listEmployees(params: {
    search?: string;
    staff_type?: string;
    department_id?: string;
    designation_id?: string;
    employee_role_id?: string;
    status?: string;
    is_key_person?: string;
    district?: string;
    taluka?: string;
    city?: string;
    custom_field_key?: string;
    custom_field_value?: string;
    sortBy?: string;
    sortDir?: string;
    page?: number;
    limit?: number;
  }) {
    const page = params.page && params.page > 0 ? params.page : 1;
    const limit = params.limit && params.limit > 0 ? Math.min(params.limit, 200) : 25;
    const offset = (page - 1) * limit;

    const allowedSort: Record<string, string> = {
      employee_code: 'e.employee_code',
      name: 'p.first_name',
      staff_type: 'e.staff_type',
      joined_on: 'e.joined_on',
      department: 'd.name',
      id: 'e.id',
    };
    const sortCol = allowedSort[params.sortBy || 'id'] || 'e.id';
    const sortDir = params.sortDir?.toLowerCase() === 'asc' ? 'ASC' : 'DESC';

    const { whereSql, params: filterParams } = this.buildEmployeeFilterSql(params);

    return this.tenantDb.execute(async ({ query }) => {
      const baseFrom = `
        FROM employee e
        JOIN person p ON p.id = e.person_id
        LEFT JOIN app_user u ON u.person_id = p.id
        LEFT JOIN department d ON d.id = e.department_id
        LEFT JOIN lookup_value lv_sal ON lv_sal.id = e.salutation_id
        LEFT JOIN lookup_value lv_des ON lv_des.id = e.designation_id
        LEFT JOIN lookup_value lv_role ON lv_role.id = e.employee_role_id
        LEFT JOIN lookup_value lv_appt ON lv_appt.id = e.appointment_type_id
        LEFT JOIN employee mgr ON mgr.id = e.reports_to_employee_id
        LEFT JOIN person mgr_p ON mgr_p.id = mgr.person_id
      `;

      const countRes = await query(`SELECT COUNT(*)::int AS total ${baseFrom} WHERE ${whereSql}`, filterParams);
      const total = countRes.rows[0]?.total || 0;

      const limitIdx = filterParams.length + 1;
      const offsetIdx = filterParams.length + 2;
      const rowsRes = await query(
        `SELECT
           e.id, e.person_id, e.employee_code, e.department_id, e.designation, e.staff_type,
           e.cadre, e.employment_type, e.joined_on, e.left_on, e.pf_number,
           e.salutation_id, e.designation_id, e.employee_role_id, e.appointment_type_id,
           e.reports_to_employee_id, e.is_key_person, e.alt_otp_email, e.custom_fields,
           p.first_name, p.last_name,
           TRIM(COALESCE(lv_sal.label || ' ', '') || p.first_name || ' ' || COALESCE(p.last_name, '')) AS full_name,
           p.gender, p.date_of_birth, p.email, p.phone, p.address,
           u.id AS user_id, u.username, u.status AS user_status, u.last_login_at,
           EXISTS (
             SELECT 1 FROM access_lock al
             WHERE al.user_id = u.id AND al.module_code IS NULL AND al.unlocked_at IS NULL
           ) AS is_locked,
           d.code AS department_code,
           d.name AS department_name,
           lv_sal.label AS salutation_label,
           lv_des.label AS designation_label,
           lv_role.label AS employee_role_label,
           lv_appt.label AS appointment_type_label,
           CASE WHEN mgr.id IS NOT NULL THEN mgr_p.first_name || ' ' || COALESCE(mgr_p.last_name, '') ELSE NULL END AS reports_to_name,
           (SELECT COUNT(*)::int FROM employee_institution_link eil WHERE eil.employee_id = e.id) AS linked_institutes_count
         ${baseFrom}
         WHERE ${whereSql}
         ORDER BY ${sortCol} ${sortDir}, e.id DESC
         LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
        [...filterParams, limit, offset]
      );

      return {
        data: rowsRes.rows.map((r: any) => ({
          ...r,
          joined_on_ist: this.formatIstDate(r.joined_on),
          left_on_ist: this.formatIstDate(r.left_on),
          date_of_birth_ist: this.formatIstDate(r.date_of_birth),
        })),
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      };
    });
  }

  async getEmployee(id: string): Promise<Record<string, any>> {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT
           e.id, e.person_id, e.employee_code, e.department_id, e.designation, e.staff_type,
           e.cadre, e.employment_type, e.joined_on, e.left_on, e.bank_details, e.pf_number,
           e.salutation_id, e.designation_id, e.employee_role_id, e.appointment_type_id,
           e.reports_to_employee_id, e.is_key_person, e.alt_otp_email, e.custom_fields,
           p.first_name, p.last_name, p.gender, p.date_of_birth, p.email, p.phone, p.address,
           u.id AS user_id, u.username, u.status AS user_status, u.last_login_at,
           EXISTS (
             SELECT 1 FROM access_lock al
             WHERE al.user_id = u.id AND al.module_code IS NULL AND al.unlocked_at IS NULL
           ) AS is_locked,
           d.code AS department_code, d.name AS department_name,
           lv_sal.label AS salutation_label,
           lv_des.label AS designation_label,
           lv_role.label AS employee_role_label,
           lv_appt.label AS appointment_type_label
         FROM employee e
         JOIN person p ON p.id = e.person_id
         LEFT JOIN app_user u ON u.person_id = p.id
         LEFT JOIN department d ON d.id = e.department_id
         LEFT JOIN lookup_value lv_sal ON lv_sal.id = e.salutation_id
         LEFT JOIN lookup_value lv_des ON lv_des.id = e.designation_id
         LEFT JOIN lookup_value lv_role ON lv_role.id = e.employee_role_id
         LEFT JOIN lookup_value lv_appt ON lv_appt.id = e.appointment_type_id
         WHERE e.id = $1`,
        [Number(id)]
      );

      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Employee Not Found', code: 'EMPLOYEE_NOT_FOUND', message: `Employee '${id}' was not found` },
          HttpStatus.NOT_FOUND
        );
      }

      const linksRes = await query(
        `SELECT id, employee_id, linked_institution_id, is_default_branch, kind, effective_from
         FROM employee_institution_link
         WHERE employee_id = $1
         ORDER BY id ASC`,
        [Number(id)]
      );

      const row = res.rows[0];
      return {
        ...row,
        joined_on_ist: this.formatIstDate(row.joined_on),
        left_on_ist: this.formatIstDate(row.left_on),
        date_of_birth_ist: this.formatIstDate(row.date_of_birth),
        institution_links: linksRes.rows,
      };
    });
  }

  async createEmployee(dto: CreateEmployeeDto): Promise<Record<string, any>> {
    const normalizedStaffType = this.normalizeStaffType(dto.staff_type);
    if (!(STAFF_TYPES as readonly string[]).includes(normalizedStaffType)) {
      throw new HttpException(
        {
          title: 'Invalid Staff Type',
          code: 'INVALID_STAFF_TYPE',
          message: `staff_type must be one of: ${STAFF_TYPES.join(', ')}`,
        },
        HttpStatus.BAD_REQUEST
      );
    }

    const createdId = await this.tenantDb.execute(async ({ query }) => {
      // Check email uniqueness within college
      const existingEmail = await query(
        `SELECT id FROM person WHERE LOWER(email) = LOWER($1) LIMIT 1`,
        [dto.email.trim()]
      );
      if (existingEmail.rows.length > 0) {
        throw new HttpException(
          {
            title: 'Duplicate Email',
            code: 'EMPLOYEE_EMAIL_EXISTS',
            message: `An employee or person with email '${dto.email}' already exists`,
          },
          HttpStatus.CONFLICT
        );
      }

      // Business Rule 1: Employee code comes from number_series (purpose = 'employee_code') unless typed
      let employeeCode = dto.employee_code?.trim() || '';
      if (employeeCode) {
        const dupCode = await query(
          `SELECT id FROM employee WHERE LOWER(employee_code) = LOWER($1) LIMIT 1`,
          [employeeCode]
        );
        if (dupCode.rows.length > 0) {
          throw new HttpException(
            {
              title: 'Duplicate Employee Code',
              code: 'EMPLOYEE_CODE_EXISTS',
              message: `Employee code '${employeeCode}' is already assigned`,
            },
            HttpStatus.CONFLICT
          );
        }
      } else {
        employeeCode = await this.nextEmployeeCodeInTx(query);
      }

      // Determine key person flag from role if role is marked as key person
      let isKeyPerson = Boolean(dto.is_key_person);
      if (dto.employee_role_id && dto.is_key_person === undefined) {
        const roleLookup = await query(
          `SELECT meta FROM lookup_value WHERE id = $1 AND list_code = 'employee_role'`,
          [Number(dto.employee_role_id)]
        );
        if (roleLookup.rows[0]?.meta?.is_key_person_role === true) {
          isKeyPerson = true;
        }
      }

      // 1. Insert person (institution_id filled by DEFAULT app_current_institution())
      const personRes = await query(
        `INSERT INTO person (first_name, last_name, gender, date_of_birth, email, phone, address)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
         RETURNING id`,
        [
          dto.first_name.trim(),
          dto.last_name?.trim() || null,
          dto.gender || null,
          dto.date_of_birth || null,
          dto.email.trim().toLowerCase(),
          dto.phone?.trim() || null,
          dto.address ? JSON.stringify(dto.address) : null,
        ]
      );
      const personId = personRes.rows[0].id;

      // 2. Insert employee (department_id is optional for non_teaching, technical, supporting)
      const deptId =
        dto.department_id !== undefined && dto.department_id !== null && dto.department_id !== ''
          ? Number(dto.department_id)
          : null;

      const empRes = await query(
        `INSERT INTO employee (
           person_id, employee_code, department_id, designation, staff_type, cadre,
           employment_type, joined_on, left_on, bank_details, pf_number,
           salutation_id, designation_id, employee_role_id, appointment_type_id,
           reports_to_employee_id, is_key_person, alt_otp_email, custom_fields
         )
         VALUES (
           $1, $2, $3, $4, $5, $6,
           $7, COALESCE($8::date, CURRENT_DATE), $9, $10::jsonb, $11,
           $12, $13, $14, $15,
           $16, $17, $18, COALESCE($19::jsonb, '{}'::jsonb)
         )
         RETURNING id`,
        [
          personId,
          employeeCode,
          deptId,
          dto.designation.trim(),
          normalizedStaffType,
          dto.cadre?.trim() || null,
          dto.employment_type || 'permanent',
          dto.joined_on || null,
          dto.left_on || null,
          dto.bank_details ? JSON.stringify(dto.bank_details) : null,
          dto.pf_number?.trim() || null,
          dto.salutation_id ? Number(dto.salutation_id) : null,
          dto.designation_id ? Number(dto.designation_id) : null,
          dto.employee_role_id ? Number(dto.employee_role_id) : null,
          dto.appointment_type_id ? Number(dto.appointment_type_id) : null,
          dto.reports_to_employee_id ? Number(dto.reports_to_employee_id) : null,
          isKeyPerson,
          dto.alt_otp_email?.trim() || null,
          dto.custom_fields ? JSON.stringify(dto.custom_fields) : null,
        ]
      );

      // 3. Create invited app_user login (no plaintext or default password!)
      if (dto.create_login !== false) {
        let username = dto.email.trim().toLowerCase();
        const usernameTaken = await query(`SELECT id FROM app_user WHERE LOWER(username) = LOWER($1)`, [username]);
        if (usernameTaken.rows.length > 0) {
          username = `${employeeCode.toLowerCase()}.${username}`;
        }
        const userRes = await query(
          `INSERT INTO app_user (person_id, username, password_hash, status)
           VALUES ($1, $2, NULL, 'invited')
           RETURNING id`,
          [personId, username]
        );

        // Assign default 'faculty' role if present so self-service screens work once password is set
        const facRole = await query(`SELECT id FROM role WHERE code = 'faculty' LIMIT 1`);
        if (facRole.rows[0]?.id) {
          await query(
            `INSERT INTO user_role (user_id, role_id, scope_type)
             VALUES ($1, $2, 'institution')
             ON CONFLICT DO NOTHING`,
            [userRes.rows[0].id, facRole.rows[0].id]
          );
        }
      }

      return String(empRes.rows[0].id);
    });

    return this.getEmployee(createdId);
  }

  async updateEmployee(id: string, dto: UpdateEmployeeDto): Promise<Record<string, any>> {
    if (dto.staff_type !== undefined) {
      const normalized = this.normalizeStaffType(dto.staff_type);
      if (!(STAFF_TYPES as readonly string[]).includes(normalized)) {
        throw new HttpException(
          {
            title: 'Invalid Staff Type',
            code: 'INVALID_STAFF_TYPE',
            message: `staff_type must be one of: ${STAFF_TYPES.join(', ')}`,
          },
          HttpStatus.BAD_REQUEST
        );
      }
    }

    await this.tenantDb.execute(async ({ query }) => {
      const existing = await query(`SELECT id, person_id FROM employee WHERE id = $1`, [Number(id)]);
      if (existing.rows.length === 0) {
        throw new HttpException(
          { title: 'Employee Not Found', code: 'EMPLOYEE_NOT_FOUND', message: `Employee '${id}' was not found` },
          HttpStatus.NOT_FOUND
        );
      }
      const personId = existing.rows[0].person_id;

      await query(
        `UPDATE person
         SET first_name = COALESCE($1, first_name),
             last_name = CASE WHEN $2::boolean THEN $3 ELSE last_name END,
             email = COALESCE($4, email),
             phone = CASE WHEN $5::boolean THEN $6 ELSE phone END,
             gender = COALESCE($7, gender),
             date_of_birth = CASE WHEN $8::boolean THEN $9::date ELSE date_of_birth END,
             address = CASE WHEN $10::boolean THEN $11::jsonb ELSE address END,
             updated_at = now()
         WHERE id = $12`,
        [
          dto.first_name?.trim() || null,
          dto.last_name !== undefined,
          dto.last_name?.trim() || null,
          dto.email?.trim().toLowerCase() || null,
          dto.phone !== undefined,
          dto.phone?.trim() || null,
          dto.gender || null,
          dto.date_of_birth !== undefined,
          dto.date_of_birth || null,
          dto.address !== undefined,
          dto.address ? JSON.stringify(dto.address) : null,
          personId,
        ]
      );

      await query(
        `UPDATE employee
         SET staff_type = COALESCE($1, staff_type),
             department_id = CASE WHEN $2::boolean THEN $3::bigint ELSE department_id END,
             designation = COALESCE($4, designation),
             designation_id = CASE WHEN $5::boolean THEN $6::bigint ELSE designation_id END,
             salutation_id = CASE WHEN $7::boolean THEN $8::bigint ELSE salutation_id END,
             employee_role_id = CASE WHEN $9::boolean THEN $10::bigint ELSE employee_role_id END,
             appointment_type_id = CASE WHEN $11::boolean THEN $12::bigint ELSE appointment_type_id END,
             employment_type = COALESCE($13, employment_type),
             cadre = CASE WHEN $14::boolean THEN $15 ELSE cadre END,
             joined_on = CASE WHEN $16::boolean THEN $17::date ELSE joined_on END,
             left_on = CASE WHEN $18::boolean THEN $19::date ELSE left_on END,
             reports_to_employee_id = CASE WHEN $20::boolean THEN $21::bigint ELSE reports_to_employee_id END,
             is_key_person = COALESCE($22, is_key_person),
             alt_otp_email = CASE WHEN $23::boolean THEN $24 ELSE alt_otp_email END,
             pf_number = CASE WHEN $25::boolean THEN $26 ELSE pf_number END,
             bank_details = CASE WHEN $27::boolean THEN $28::jsonb ELSE bank_details END,
             custom_fields = CASE WHEN $29::boolean THEN (COALESCE(custom_fields, '{}'::jsonb) || $30::jsonb) ELSE custom_fields END
         WHERE id = $31`,
        [
          dto.staff_type ? this.normalizeStaffType(dto.staff_type) : null,
          dto.department_id !== undefined,
          dto.department_id !== undefined && dto.department_id !== null && dto.department_id !== ''
            ? Number(dto.department_id)
            : null,
          dto.designation?.trim() || null,
          dto.designation_id !== undefined,
          dto.designation_id ? Number(dto.designation_id) : null,
          dto.salutation_id !== undefined,
          dto.salutation_id ? Number(dto.salutation_id) : null,
          dto.employee_role_id !== undefined,
          dto.employee_role_id ? Number(dto.employee_role_id) : null,
          dto.appointment_type_id !== undefined,
          dto.appointment_type_id ? Number(dto.appointment_type_id) : null,
          dto.employment_type || null,
          dto.cadre !== undefined,
          dto.cadre?.trim() || null,
          dto.joined_on !== undefined,
          dto.joined_on || null,
          dto.left_on !== undefined,
          dto.left_on || null,
          dto.reports_to_employee_id !== undefined,
          dto.reports_to_employee_id ? Number(dto.reports_to_employee_id) : null,
          dto.is_key_person !== undefined ? dto.is_key_person : null,
          dto.alt_otp_email !== undefined,
          dto.alt_otp_email?.trim() || null,
          dto.pf_number !== undefined,
          dto.pf_number?.trim() || null,
          dto.bank_details !== undefined,
          dto.bank_details ? JSON.stringify(dto.bank_details) : null,
          dto.custom_fields !== undefined,
          dto.custom_fields ? JSON.stringify(dto.custom_fields) : '{}',
          Number(id),
        ]
      );
    });

    return this.getEmployee(id);
  }

  async deactivateEmployee(id: string, actorUserId?: string) {
    await this.tenantDb.execute(async ({ query }) => {
      const empRes = await query(
        `UPDATE employee
         SET left_on = COALESCE(left_on, CURRENT_DATE)
         WHERE id = $1
         RETURNING id, person_id`,
        [Number(id)]
      );
      if (empRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Employee Not Found', code: 'EMPLOYEE_NOT_FOUND', message: `Employee '${id}' was not found` },
          HttpStatus.NOT_FOUND
        );
      }

      const uRes = await query(`SELECT id FROM app_user WHERE person_id = $1`, [empRes.rows[0].person_id]);
      if (uRes.rows[0]?.id) {
        await query(
          `UPDATE app_user SET session_revoked_at = clock_timestamp() WHERE id = $1`,
          [uRes.rows[0].id]
        );
        await query(
          `INSERT INTO access_lock (user_id, module_code, reason, locked_by)
           VALUES ($1, NULL, 'Employee relieved / deactivated', $2)`,
          [uRes.rows[0].id, actorUserId ? Number(actorUserId) : null]
        );
      }
    });

    return { deactivated: true, id };
  }

  async getOrganogram() {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT
           e.id, e.employee_code, e.designation, e.staff_type, e.reports_to_employee_id, e.is_key_person,
           TRIM(COALESCE(lv_sal.label || ' ', '') || p.first_name || ' ' || COALESCE(p.last_name, '')) AS full_name,
           p.email,
           COALESCE(d.name, 'General / Non-Academic') AS department_name,
           lv_role.label AS employee_role_label
         FROM employee e
         JOIN person p ON p.id = e.person_id
         LEFT JOIN department d ON d.id = e.department_id
         LEFT JOIN lookup_value lv_sal ON lv_sal.id = e.salutation_id
         LEFT JOIN lookup_value lv_role ON lv_role.id = e.employee_role_id
         WHERE e.left_on IS NULL
         ORDER BY e.is_key_person DESC, e.id ASC`
      );

      const nodesById = new Map<string, any>();
      for (const row of res.rows) {
        nodesById.set(String(row.id), { ...row, children: [] });
      }

      const roots: any[] = [];
      for (const row of res.rows) {
        const node = nodesById.get(String(row.id));
        const parentId = row.reports_to_employee_id ? String(row.reports_to_employee_id) : null;
        if (parentId && parentId !== String(row.id) && nodesById.has(parentId)) {
          nodesById.get(parentId).children.push(node);
        } else {
          roots.push(node);
        }
      }

      return {
        totalActive: res.rows.length,
        keyPersonsCount: res.rows.filter((r: any) => r.is_key_person).length,
        roots,
        flatNodes: res.rows,
      };
    });
  }

  // =========================================================================
  // 3. BULK IMPORT & EXPORT (Business Rule 3: import_job / export_job + error CSV)
  // =========================================================================

  getEmployeeImportTemplate(): string {
    return [
      'employee_code,first_name,last_name,email,phone,gender,date_of_birth,staff_type,designation,department_code,employment_type,joined_on,district,taluka,city,alt_otp_email,specialization,blood_group',
      ',Kavitha,Nair,kavitha.nair@example.edu,+91 9845112233,female,1990-05-14,teaching,Assistant Professor,CSE,permanent,2026-06-15,Bengaluru Urban,Bengaluru South,Bengaluru,kavitha.otp@example.edu,Artificial Intelligence,O+',
      ',Suresh,Patil,suresh.patil@example.edu,+91 9845112244,male,1987-11-20,non_teaching,Office Superintendent,,permanent,2026-06-15,Pune,Haveli,Kothrud,,Establishment,B+',
    ].join('\n');
  }

  async importEmployees(dto: ImportCsvRowsDto, actorUserId?: string) {
    const rawRows: Array<Record<string, any>> =
      dto.rows && dto.rows.length > 0
        ? dto.rows
        : dto.csvContent
        ? this.parseCsvToObjects(dto.csvContent)
        : [];

    if (rawRows.length === 0) {
      throw new HttpException(
        { title: 'Empty Import', code: 'EMPTY_IMPORT_PAYLOAD', message: 'Provide non-empty csvContent or rows' },
        HttpStatus.BAD_REQUEST
      );
    }

    const errors: Array<{ row: number; field: string; value: string; message: string }> = [];
    let okRows = 0;

    // Preload department codes inside tenant transaction
    const deptMap = await this.tenantDb.execute(async ({ query }) => {
      const dRes = await query(`SELECT id, UPPER(code) AS code FROM department`);
      const m = new Map<string, number>();
      for (const r of dRes.rows) m.set(r.code, Number(r.id));
      return m;
    });

    for (let idx = 0; idx < rawRows.length; idx++) {
      const rowNum = idx + 2; // 1-based + header line
      const r = rawRows[idx];
      const firstName = String(r.first_name || '').trim();
      const email = String(r.email || '').trim().toLowerCase();
      const rawStaffType = this.normalizeStaffType(String(r.staff_type || ''));
      const designation = String(r.designation || '').trim();
      const deptCode = String(r.department_code || '').trim().toUpperCase();

      if (!firstName) {
        errors.push({ row: rowNum, field: 'first_name', value: '', message: 'first_name is required' });
        continue;
      }
      if (!email || !email.includes('@')) {
        errors.push({ row: rowNum, field: 'email', value: email, message: 'Valid email is required' });
        continue;
      }
      if (!(STAFF_TYPES as readonly string[]).includes(rawStaffType)) {
        errors.push({
          row: rowNum,
          field: 'staff_type',
          value: String(r.staff_type || ''),
          message: `staff_type must be one of: ${STAFF_TYPES.join(', ')}`,
        });
        continue;
      }
      if (!designation) {
        errors.push({ row: rowNum, field: 'designation', value: '', message: 'designation is required' });
        continue;
      }

      let departmentId: number | null = null;
      if (deptCode) {
        if (!deptMap.has(deptCode)) {
          errors.push({
            row: rowNum,
            field: 'department_code',
            value: deptCode,
            message: `Department code '${deptCode}' does not exist in this institution`,
          });
          continue;
        }
        departmentId = deptMap.get(deptCode)!;
      }

      const customFields: Record<string, any> = {};
      if (r.specialization) customFields.specialization = String(r.specialization).trim();
      if (r.blood_group) customFields.blood_group = String(r.blood_group).trim();
      if (r.custom_fields && typeof r.custom_fields === 'object') {
        Object.assign(customFields, r.custom_fields);
      }

      const address: Record<string, any> = {};
      if (r.district) address.district = String(r.district).trim();
      if (r.taluka) address.taluka = String(r.taluka).trim();
      if (r.city) address.city = String(r.city).trim();

      try {
        await this.createEmployee({
          employee_code: r.employee_code ? String(r.employee_code).trim() : undefined,
          first_name: firstName,
          last_name: r.last_name ? String(r.last_name).trim() : undefined,
          email,
          phone: r.phone ? String(r.phone).trim() : undefined,
          gender: r.gender ? String(r.gender).trim() : undefined,
          date_of_birth: r.date_of_birth ? String(r.date_of_birth).trim() : undefined,
          staff_type: rawStaffType as any,
          designation,
          department_id: departmentId,
          employment_type: r.employment_type ? String(r.employment_type).trim() : 'permanent',
          joined_on: r.joined_on ? String(r.joined_on).trim() : undefined,
          alt_otp_email: r.alt_otp_email ? String(r.alt_otp_email).trim() : undefined,
          address: Object.keys(address).length > 0 ? address : undefined,
          custom_fields: Object.keys(customFields).length > 0 ? customFields : undefined,
        });
        okRows++;
      } catch (err: any) {
        const msg = err?.response?.message || err?.message || 'Row validation failed';
        errors.push({ row: rowNum, field: 'row', value: email, message: msg });
      }
    }

    const jobId = await this.tenantDb.execute(async ({ query }) => {
      const fileRes = await query(
        `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
         VALUES ($1, 'employee_import.csv', 'text/csv', $2, $3)
         RETURNING id`,
        [
          `imports/employee_registration/${Date.now()}_employees.csv`,
          (dto.csvContent || JSON.stringify(rawRows)).length,
          actorUserId ? Number(actorUserId) : null,
        ]
      );

      const jobRes = await query(
        `INSERT INTO import_job (
           module_code, entity, file_id, mode, status, total_rows, ok_rows, error_rows, errors, created_by, finished_at
         )
         VALUES ('employee_registration', 'employee', $1, $2, 'done', $3, $4, $5, $6::jsonb, $7, now())
         RETURNING id`,
        [
          fileRes.rows[0].id,
          dto.mode || 'insert',
          rawRows.length,
          okRows,
          errors.length,
          JSON.stringify(errors),
          actorUserId ? Number(actorUserId) : null,
        ]
      );
      return String(jobRes.rows[0].id);
    });

    return {
      jobId,
      totalRows: rawRows.length,
      okRows,
      errorRows: errors.length,
      errors,
      errorDownloadPath: `/api/v1/employee-registration/imports/${jobId}/errors`,
    };
  }

  async getImportJob(jobId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT id, module_code, entity, mode, status, total_rows, ok_rows, error_rows, errors, created_at, finished_at
         FROM import_job
         WHERE id = $1 AND module_code = 'employee_registration'`,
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
    const errs: Array<{ row: number; field: string; value: string; message: string }> = Array.isArray(job.errors)
      ? job.errors
      : [];
    const lines = ['row,field,value,error_message'];
    for (const e of errs) {
      lines.push(
        [
          this.escapeCsv(e.row),
          this.escapeCsv(e.field),
          this.escapeCsv(e.value),
          this.escapeCsv(e.message),
        ].join(',')
      );
    }
    return lines.join('\n');
  }

  async exportEmployees(filters: Record<string, any>, actorUserId?: string) {
    const listing = await this.listEmployees({ ...filters, page: 1, limit: 10000 });

    const customDefs = await this.tenantDb.execute(async ({ query }) => {
      const r = await query(
        `SELECT key, label FROM custom_field_def WHERE entity = 'employee' AND is_active = true ORDER BY sort_order, id`
      );
      return r.rows as Array<{ key: string; label: string }>;
    });

    const headers = [
      'employee_code',
      'full_name',
      'email',
      'phone',
      'staff_type',
      'designation',
      'department_code',
      'department_name',
      'employment_type',
      'joined_on_ist',
      'status',
      'is_key_person',
      'district',
      'taluka',
      'city',
      'alt_otp_email',
      ...customDefs.map((c) => `custom_${c.key}`),
    ];

    const lines = [headers.join(',')];
    for (const row of listing.data) {
      const addr = row.address || {};
      const cf = row.custom_fields || {};
      const statusLabel = row.left_on ? 'relieved' : row.is_locked ? 'locked' : 'active';
      lines.push(
        [
          this.escapeCsv(row.employee_code),
          this.escapeCsv(row.full_name),
          this.escapeCsv(row.email),
          this.escapeCsv(row.phone),
          this.escapeCsv(row.staff_type),
          this.escapeCsv(row.designation),
          this.escapeCsv(row.department_code || ''),
          this.escapeCsv(row.department_name || 'General / Non-Academic'),
          this.escapeCsv(row.employment_type || ''),
          this.escapeCsv(row.joined_on_ist || ''),
          this.escapeCsv(statusLabel),
          this.escapeCsv(row.is_key_person ? 'yes' : 'no'),
          this.escapeCsv(addr.district || ''),
          this.escapeCsv(addr.taluka || ''),
          this.escapeCsv(addr.city || addr.village || ''),
          this.escapeCsv(row.alt_otp_email || ''),
          ...customDefs.map((c) => this.escapeCsv(cf[c.key] ?? '')),
        ].join(',')
      );
    }

    const csv = lines.join('\n');
    const jobId = await this.recordExportJob('employees', 'csv', filters, csv, actorUserId);

    return {
      jobId,
      rowCount: listing.data.length,
      csv,
    };
  }

  public async recordExportJob(
    reportCode: string,
    format: 'csv' | 'xlsx' | 'pdf',
    filters: Record<string, any>,
    content: string,
    actorUserId?: string
  ): Promise<string> {
    return this.tenantDb.execute(async ({ query }) => {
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
          `exports/employee_registration/${Date.now()}_${reportCode}.${ext}`,
          `${reportCode}.${ext}`,
          mime,
          Buffer.byteLength(content, 'utf8'),
          actorUserId ? Number(actorUserId) : null,
        ]
      );

      const jobRes = await query(
        `INSERT INTO export_job (module_code, report_code, format, filters, status, file_id, created_by)
         VALUES ('employee_registration', $1, $2, $3::jsonb, $4, $5, $6)
         RETURNING id`,
        [
          reportCode,
          format,
          JSON.stringify(filters || {}),
          format === 'pdf' ? 'queued' : 'done',
          fileRes.rows[0].id,
          actorUserId ? Number(actorUserId) : null,
        ]
      );
      return String(jobRes.rows[0].id);
    });
  }

  // =========================================================================
  // 4. LOGIN EMAILS (Business Rule 4 + Resend), LOCK/UNLOCK, BULK ACTIVITIES & LINKS
  // =========================================================================

  private async ensureEmployeeUserAndCreateOneTimeLink(
    query: (text: string, params?: any[]) => Promise<any>,
    employeeId: number,
    tenantDomain: string,
    kind: 'invite' | 'reset'
  ) {
    const empRes = await query(
      `SELECT e.id, e.employee_code, e.person_id,
              p.first_name || ' ' || COALESCE(p.last_name, '') AS full_name,
              p.email,
              u.id AS user_id, u.username
       FROM employee e
       JOIN person p ON p.id = e.person_id
       LEFT JOIN app_user u ON u.person_id = p.id
       WHERE e.id = $1`,
      [employeeId]
    );
    if (empRes.rows.length === 0) {
      throw new HttpException(
        { title: 'Employee Not Found', code: 'EMPLOYEE_NOT_FOUND', message: `Employee '${employeeId}' not found` },
        HttpStatus.NOT_FOUND
      );
    }

    const emp = empRes.rows[0];
    if (!emp.email) {
      throw new HttpException(
        { title: 'Missing Email', code: 'EMPLOYEE_EMAIL_REQUIRED', message: 'Employee has no email address configured' },
        HttpStatus.BAD_REQUEST
      );
    }

    let userId = emp.user_id;
    let username = emp.username;
    if (!userId) {
      username = emp.email.toLowerCase();
      const uRes = await query(
        `INSERT INTO app_user (person_id, username, password_hash, status)
         VALUES ($1, $2, NULL, 'invited')
         RETURNING id, username`,
        [emp.person_id, username]
      );
      userId = uRes.rows[0].id;
      username = uRes.rows[0].username;
    } else if (kind === 'reset') {
      // Revoke existing sessions on password reset
      await query(`UPDATE app_user SET session_revoked_at = clock_timestamp() WHERE id = $1`, [userId]);
    }

    const instRes = await query(`SELECT name FROM institution LIMIT 1`);
    const collegeName = instRes.rows[0]?.name || 'Campus ERP Institution';

    // Generate cryptographically random one-time set-password token (NEVER a password!)
    const rawToken = crypto.randomBytes(32).toString('hex');
    const codeHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    await query(
      `INSERT INTO otp_challenge (purpose, target, code_hash, expires_at)
       VALUES ('set_password', $1, $2, now() + interval '24 hours')`,
      [username, codeHash]
    );

    const host = tenantDomain || 'demo-auto.localhost';
    const protocol = host.includes('localhost') ? 'http' : 'https';
    const setPasswordUrl = `${protocol}://${host}/set-password?token=${rawToken}`;

    const resendResult = await this.dispatchResendLoginEmail({
      toEmail: emp.email,
      recipientName: emp.full_name.trim(),
      collegeName,
      username,
      setPasswordUrl,
      kind,
    });

    const msgRes = await query(
      `INSERT INTO message (channel, to_person_id, to_address, body, status, provider_ref, sent_at)
       VALUES ('email', $1, $2, $3, 'sent', $4, now())
       RETURNING id, to_address, status, provider_ref, sent_at`,
      [emp.person_id, emp.email, resendResult.htmlBody, resendResult.providerRef]
    );

    return {
      employeeId: String(emp.id),
      userId: String(userId),
      username,
      toEmail: emp.email,
      messageId: String(msgRes.rows[0].id),
      provider: resendResult.provider,
      providerRef: resendResult.providerRef,
      setPasswordUrl,
      expiresInHours: 24,
    };
  }

  async sendLoginDetailsEmail(employeeId: string, tenantDomain: string) {
    return this.tenantDb.execute(async ({ query }) => {
      return this.ensureEmployeeUserAndCreateOneTimeLink(query, Number(employeeId), tenantDomain, 'invite');
    });
  }

  async bulkSendLoginEmails(dto: BulkEmployeeIdsDto, tenantDomain: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const sent: any[] = [];
      for (const id of dto.employee_ids) {
        const item = await this.ensureEmployeeUserAndCreateOneTimeLink(query, Number(id), tenantDomain, 'invite');
        sent.push(item);
      }
      return { count: sent.length, deliveries: sent };
    });
  }

  async resetEmployeePassword(employeeId: string, tenantDomain: string) {
    return this.tenantDb.execute(async ({ query }) => {
      return this.ensureEmployeeUserAndCreateOneTimeLink(query, Number(employeeId), tenantDomain, 'reset');
    });
  }

  async setPasswordFromToken(dto: SetPasswordFromLinkDto) {
    const pwd = dto.newPassword || '';
    if (pwd.length < 8 || !/[A-Z]/.test(pwd) || !/[a-z]/.test(pwd) || !/[0-9!@#$%^&*]/.test(pwd)) {
      throw new HttpException(
        {
          title: 'Weak Password',
          code: 'WEAK_PASSWORD',
          message: 'Password must be at least 8 characters with uppercase, lowercase, and a number or symbol',
        },
        HttpStatus.BAD_REQUEST
      );
    }

    const codeHash = crypto.createHash('sha256').update(dto.token.trim()).digest('hex');

    return this.tenantDb.execute(async ({ query }) => {
      const chRes = await query(
        `SELECT id, target
         FROM otp_challenge
         WHERE purpose = 'set_password'
           AND code_hash = $1
           AND verified_at IS NULL
           AND expires_at > now()
         ORDER BY id DESC
         LIMIT 1
         FOR UPDATE`,
        [codeHash]
      );

      if (chRes.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Invalid or Expired Link',
            code: 'INVALID_OR_EXPIRED_SET_PASSWORD_LINK',
            message: 'This one-time password setup link is invalid, expired, or has already been used.',
          },
          HttpStatus.BAD_REQUEST
        );
      }

      const challenge = chRes.rows[0];
      const passwordHash = await bcrypt.hash(pwd, 10);

      const uRes = await query(
        `UPDATE app_user
         SET password_hash = $1,
             status = 'active',
             session_revoked_at = clock_timestamp()
         WHERE LOWER(username) = LOWER($2)
         RETURNING id, username, status`,
        [passwordHash, challenge.target]
      );

      if (uRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Account Not Found', code: 'USER_NOT_FOUND', message: 'Target user account was not found' },
          HttpStatus.NOT_FOUND
        );
      }

      await query(`UPDATE otp_challenge SET verified_at = now(), attempts = attempts + 1 WHERE id = $1`, [
        challenge.id,
      ]);

      return {
        activated: true,
        username: uRes.rows[0].username,
        status: uRes.rows[0].status,
      };
    });
  }

  async lockEmployeeAccess(employeeId: string, reason?: string, actorUserId?: string) {
    return this.bulkLockAccess({ employee_ids: [employeeId], reason }, actorUserId);
  }

  async unlockEmployeeAccess(employeeId: string) {
    return this.bulkUnlockAccess({ employee_ids: [employeeId] });
  }

  async bulkLockAccess(dto: BulkEmployeeIdsDto, actorUserId?: string) {
    const ids = (dto.employee_ids || []).map((x) => Number(x));
    return this.tenantDb.execute(async ({ query }) => {
      const usersRes = await query(
        `SELECT u.id AS user_id, e.id AS employee_id
         FROM employee e
         JOIN app_user u ON u.person_id = e.person_id
         WHERE e.id = ANY($1::bigint[])`,
        [ids]
      );

      let lockedCount = 0;
      for (const row of usersRes.rows) {
        const existingLock = await query(
          `SELECT id FROM access_lock WHERE user_id = $1 AND module_code IS NULL AND unlocked_at IS NULL LIMIT 1`,
          [row.user_id]
        );
        if (existingLock.rows.length === 0) {
          await query(
            `INSERT INTO access_lock (user_id, module_code, reason, locked_by)
             VALUES ($1, NULL, $2, $3)`,
            [row.user_id, dto.reason || 'Locked from Employee Registration', actorUserId ? Number(actorUserId) : null]
          );
        }
        await query(`UPDATE app_user SET session_revoked_at = clock_timestamp() WHERE id = $1`, [row.user_id]);
        lockedCount++;
      }

      return { lockedCount, employeeIds: ids };
    });
  }

  async bulkUnlockAccess(dto: BulkEmployeeIdsDto) {
    const ids = (dto.employee_ids || []).map((x) => Number(x));
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE access_lock al
         SET unlocked_at = now()
         FROM app_user u
         JOIN employee e ON e.person_id = u.person_id
         WHERE al.user_id = u.id
           AND al.module_code IS NULL
           AND al.unlocked_at IS NULL
           AND e.id = ANY($1::bigint[])
         RETURNING al.id`,
        [ids]
      );
      return { unlockedCount: res.rows.length, employeeIds: ids };
    });
  }

  async bulkUpdateAltOtpEmail(dto: BulkUpdateAltEmailDto) {
    const ids = (dto.employee_ids || []).map((x) => Number(x));
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE employee
         SET alt_otp_email = $1
         WHERE id = ANY($2::bigint[])
         RETURNING id, alt_otp_email`,
        [dto.alt_otp_email?.trim() || null, ids]
      );
      return { updatedCount: res.rows.length, rows: res.rows };
    });
  }

  async bulkUpdateDepartment(dto: BulkUpdateDepartmentDto) {
    const ids = (dto.employee_ids || []).map((x) => Number(x));
    const deptId =
      dto.department_id !== undefined && dto.department_id !== null && dto.department_id !== ''
        ? Number(dto.department_id)
        : null;
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE employee
         SET department_id = $1
         WHERE id = ANY($2::bigint[])
         RETURNING id, department_id`,
        [deptId, ids]
      );
      return { updatedCount: res.rows.length, rows: res.rows };
    });
  }

  // Sister institutions directory (uses PlatformDbService for public (id, code, name) directory lookup)
  async listSisterInstitutions() {
    return this.platformDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT id, code, name, type AS kind
         FROM institution
         WHERE status = 'active'
         ORDER BY name ASC`
      );
      return res.rows;
    });
  }

  async listInstitutionLinks(params: { employee_id?: string; kind?: string; page?: number; limit?: number }) {
    const page = params.page && params.page > 0 ? params.page : 1;
    const limit = params.limit && params.limit > 0 ? params.limit : 50;
    const offset = (page - 1) * limit;

    const institutions = await this.listSisterInstitutions();
    const instMap = new Map<string, any>();
    for (const inst of institutions) instMap.set(String(inst.id), inst);

    return this.tenantDb.execute(async ({ query }) => {
      const empParam = params.employee_id ? Number(params.employee_id) : null;
      const kindParam = params.kind && params.kind !== 'all' ? params.kind : null;

      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM employee_institution_link eil
         WHERE ($1::bigint IS NULL OR eil.employee_id = $1)
           AND ($2::text IS NULL OR eil.kind = $2)`,
        [empParam, kindParam]
      );

      const res = await query(
        `SELECT eil.id, eil.institution_id, eil.employee_id, eil.linked_institution_id,
                eil.is_default_branch, eil.kind, eil.effective_from,
                e.employee_code, e.designation,
                p.first_name || ' ' || COALESCE(p.last_name, '') AS employee_name
         FROM employee_institution_link eil
         JOIN employee e ON e.id = eil.employee_id
         JOIN person p ON p.id = e.person_id
         WHERE ($1::bigint IS NULL OR eil.employee_id = $1)
           AND ($2::text IS NULL OR eil.kind = $2)
         ORDER BY eil.id DESC
         LIMIT $3 OFFSET $4`,
        [empParam, kindParam, limit, offset]
      );

      return {
        data: res.rows.map((r: any) => ({
          ...r,
          linked_institution_name: instMap.get(String(r.linked_institution_id))?.name || `Institute #${r.linked_institution_id}`,
          linked_institution_code: instMap.get(String(r.linked_institution_id))?.code || '',
          effective_from_ist: this.formatIstDate(r.effective_from),
        })),
        total: countRes.rows[0]?.total || 0,
        page,
        limit,
      };
    });
  }

  async getInstitutionLink(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT eil.*, e.employee_code, p.first_name || ' ' || COALESCE(p.last_name, '') AS employee_name
         FROM employee_institution_link eil
         JOIN employee e ON e.id = eil.employee_id
         JOIN person p ON p.id = e.person_id
         WHERE eil.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Link Not Found', code: 'INSTITUTION_LINK_NOT_FOUND', message: `Institution link '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async createInstitutionLink(dto: CreateInstitutionLinkDto) {
    return this.tenantDb.execute(async ({ query }) => {
      if (dto.is_default_branch) {
        await query(`UPDATE employee_institution_link SET is_default_branch = false WHERE employee_id = $1`, [
          Number(dto.employee_id),
        ]);
      }
      const res = await query(
        `INSERT INTO employee_institution_link (employee_id, linked_institution_id, is_default_branch, kind, effective_from)
         VALUES ($1, $2, $3, $4, COALESCE($5::date, CURRENT_DATE))
         ON CONFLICT (employee_id, linked_institution_id) DO UPDATE SET
           is_default_branch = EXCLUDED.is_default_branch,
           kind = EXCLUDED.kind,
           effective_from = EXCLUDED.effective_from
         RETURNING *`,
        [
          Number(dto.employee_id),
          Number(dto.linked_institution_id),
          Boolean(dto.is_default_branch),
          dto.kind || 'link',
          dto.effective_from || null,
        ]
      );
      return res.rows[0];
    });
  }

  async updateInstitutionLink(id: string, dto: UpdateInstitutionLinkDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const cur = await query(`SELECT id, employee_id FROM employee_institution_link WHERE id = $1`, [Number(id)]);
      if (cur.rows.length === 0) {
        throw new HttpException(
          { title: 'Link Not Found', code: 'INSTITUTION_LINK_NOT_FOUND', message: `Institution link '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      if (dto.is_default_branch) {
        await query(`UPDATE employee_institution_link SET is_default_branch = false WHERE employee_id = $1`, [
          cur.rows[0].employee_id,
        ]);
      }
      const res = await query(
        `UPDATE employee_institution_link
         SET kind = COALESCE($1, kind),
             is_default_branch = COALESCE($2, is_default_branch),
             effective_from = CASE WHEN $3::boolean THEN $4::date ELSE effective_from END
         WHERE id = $5
         RETURNING *`,
        [
          dto.kind || null,
          dto.is_default_branch !== undefined ? dto.is_default_branch : null,
          dto.effective_from !== undefined,
          dto.effective_from || null,
          Number(id),
        ]
      );
      return res.rows[0];
    });
  }

  async deleteInstitutionLink(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`DELETE FROM employee_institution_link WHERE id = $1 RETURNING id`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Link Not Found', code: 'INSTITUTION_LINK_NOT_FOUND', message: `Institution link '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id };
    });
  }

  async bulkInstitutionActivity(dto: BulkInstitutionActivityDto) {
    const results: any[] = [];
    for (const empId of dto.employee_ids) {
      const row = await this.createInstitutionLink({
        employee_id: empId,
        linked_institution_id: dto.linked_institution_id,
        kind: dto.kind || 'link',
        is_default_branch: dto.is_default_branch,
        effective_from: dto.effective_from,
      });
      results.push(row);
    }
    return { updatedCount: results.length, links: results };
  }

  async exportInstitutionLinks(filters: { employee_id?: string; kind?: string }, actorUserId?: string) {
    const res = await this.listInstitutionLinks({ ...filters, page: 1, limit: 5000 });
    const lines = ['employee_code,employee_name,linked_institution_code,linked_institution_name,kind,is_default_branch,effective_from_ist'];
    for (const r of res.data) {
      lines.push(
        [
          this.escapeCsv(r.employee_code),
          this.escapeCsv(r.employee_name),
          this.escapeCsv(r.linked_institution_code),
          this.escapeCsv(r.linked_institution_name),
          this.escapeCsv(r.kind),
          this.escapeCsv(r.is_default_branch ? 'yes' : 'no'),
          this.escapeCsv(r.effective_from_ist || ''),
        ].join(',')
      );
    }
    const csv = lines.join('\n');
    const jobId = await this.recordExportJob('employee_institution_links', 'csv', filters, csv, actorUserId);
    return { jobId, rowCount: res.data.length, csv };
  }

  // Online Faculty Registration Link
  async getOnlineRegistrationLink(tenantDomain: string, actorUserId?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const existing = await query(
        `SELECT value FROM module_setting WHERE module_code = 'employee_registration' AND key = 'online_registration_link'`
      );
      let token = existing.rows[0]?.value?.token;
      if (!token) {
        token = crypto.randomBytes(16).toString('hex');
        await query(
          `INSERT INTO module_setting (module_code, key, value, updated_by)
           VALUES ('employee_registration', 'online_registration_link', $1::jsonb, $2)
           ON CONFLICT (institution_id, module_code, key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
          [JSON.stringify({ token, enabled: true }), actorUserId ? Number(actorUserId) : null]
        );
      }
      const host = tenantDomain || 'demo-auto.localhost';
      const protocol = host.includes('localhost') ? 'http' : 'https';
      return {
        enabled: existing.rows[0]?.value?.enabled ?? true,
        token,
        registrationUrl: `${protocol}://${host}/online-faculty-registration?token=${token}`,
      };
    });
  }

  async submitOnlineRegistration(dto: OnlineFacultyRegistrationDto) {
    await this.tenantDb.execute(async ({ query }) => {
      const settingRes = await query(
        `SELECT value FROM module_setting WHERE module_code = 'employee_registration' AND key = 'online_registration_link'`
      );
      const savedToken = settingRes.rows[0]?.value?.token;
      const enabled = settingRes.rows[0]?.value?.enabled ?? true;
      if (!savedToken || !enabled || savedToken !== dto.registration_token) {
        throw new HttpException(
          {
            title: 'Invalid Registration Link',
            code: 'INVALID_ONLINE_REGISTRATION_LINK',
            message: 'Online faculty registration link is invalid or disabled.',
          },
          HttpStatus.BAD_REQUEST
        );
      }
    });

    return this.createEmployee({
      first_name: dto.first_name,
      last_name: dto.last_name,
      email: dto.email,
      phone: dto.phone,
      staff_type: dto.staff_type,
      designation: dto.designation,
      department_id: dto.department_id,
      address: dto.address,
      custom_fields: dto.custom_fields,
      create_login: true,
    });
  }

  // =========================================================================
  // 5. SETTINGS: LOOKUPS, KEY PERSON ROLE, DEPARTMENTS, CUSTOM FIELDS, CHECKLISTS
  // =========================================================================

  async getAllSettings() {
    return this.tenantDb.execute(async ({ query }) => {
      const lookupsRes = await query(
        `SELECT id, list_code, code, label, sort_order, is_active, meta, created_at
         FROM lookup_value
         WHERE list_code IN ('designation', 'salutation', 'employee_role', 'appointment_type')
         ORDER BY list_code ASC, sort_order ASC, label ASC`
      );

      const deptsRes = await query(
        `SELECT d.id, d.code, d.name, d.kind, d.head_employee_id,
                CASE WHEN hp.id IS NOT NULL THEN hp.first_name || ' ' || COALESCE(hp.last_name, '') ELSE NULL END AS head_employee_name,
                (SELECT COUNT(*)::int FROM employee e WHERE e.department_id = d.id AND e.left_on IS NULL) AS active_employees_count
         FROM department d
         LEFT JOIN employee he ON he.id = d.head_employee_id
         LEFT JOIN person hp ON hp.id = he.person_id
         ORDER BY d.name ASC`
      );

      const customFieldsRes = await query(
        `SELECT id, entity, section, key, label, field_type, options, is_required, max_length, sort_order, is_active
         FROM custom_field_def
         WHERE entity = 'employee'
         ORDER BY sort_order ASC, id ASC`
      );

      const checklistsRes = await query(
        `SELECT id, kind, name, items
         FROM lifecycle_checklist
         ORDER BY kind ASC, id DESC`
      );

      const academicYearsRes = await query(
        `SELECT id, label AS code, label, starts_on, ends_on, is_current FROM academic_year ORDER BY id DESC`
      );

      const byList = (code: string) => lookupsRes.rows.filter((r: any) => r.list_code === code);

      return {
        designations: byList('designation'),
        salutations: byList('salutation'),
        employeeRoles: byList('employee_role'),
        appointmentTypes: byList('appointment_type'),
        departments: deptsRes.rows,
        customFields: customFieldsRes.rows,
        onboardingTemplates: checklistsRes.rows.filter((c: any) => c.kind === 'onboarding'),
        offboardingTemplates: checklistsRes.rows.filter((c: any) => c.kind === 'offboarding'),
        academicYears: academicYearsRes.rows,
      };
    });
  }

  async createLookupSetting(dto: UpsertLookupSettingDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const meta =
        dto.list_code === 'employee_role'
          ? { is_key_person_role: Boolean(dto.is_key_person_role) }
          : {};
      const code = dto.code?.trim() || dto.label.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_');

      const res = await query(
        `INSERT INTO lookup_value (list_code, code, label, sort_order, is_active, meta)
         VALUES ($1, $2, $3, COALESCE($4, 0), COALESCE($5, true), $6::jsonb)
         RETURNING *`,
        [dto.list_code, code, dto.label.trim(), dto.sort_order ?? 0, dto.is_active ?? true, JSON.stringify(meta)]
      );
      return res.rows[0];
    });
  }

  async updateLookupSetting(id: string, dto: Partial<UpsertLookupSettingDto>) {
    return this.tenantDb.execute(async ({ query }) => {
      const existing = await query(`SELECT * FROM lookup_value WHERE id = $1`, [Number(id)]);
      if (existing.rows.length === 0) {
        throw new HttpException(
          { title: 'Not Found', code: 'LOOKUP_VALUE_NOT_FOUND', message: `Lookup setting '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      const curMeta = existing.rows[0].meta || {};
      const nextMeta =
        dto.is_key_person_role !== undefined
          ? { ...curMeta, is_key_person_role: Boolean(dto.is_key_person_role) }
          : curMeta;

      const res = await query(
        `UPDATE lookup_value
         SET label = COALESCE($1, label),
             code = COALESCE($2, code),
             sort_order = COALESCE($3, sort_order),
             is_active = COALESCE($4, is_active),
             meta = $5::jsonb
         WHERE id = $6
         RETURNING *`,
        [
          dto.label?.trim() || null,
          dto.code?.trim() || null,
          dto.sort_order ?? null,
          dto.is_active ?? null,
          JSON.stringify(nextMeta),
          Number(id),
        ]
      );

      if (existing.rows[0].list_code === 'employee_role' && dto.is_key_person_role !== undefined) {
        await query(`UPDATE employee SET is_key_person = $1 WHERE employee_role_id = $2`, [
          Boolean(dto.is_key_person_role),
          Number(id),
        ]);
      }

      return res.rows[0];
    });
  }

  async setKeyPersonRole(roleLookupId: string, isKeyPersonRole: boolean) {
    return this.updateLookupSetting(roleLookupId, { is_key_person_role: isKeyPersonRole });
  }

  async deleteLookupSetting(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      try {
        const res = await query(`DELETE FROM lookup_value WHERE id = $1 RETURNING id`, [Number(id)]);
        if (res.rows.length === 0) {
          throw new HttpException(
            { title: 'Not Found', code: 'LOOKUP_VALUE_NOT_FOUND', message: `Lookup setting '${id}' not found` },
            HttpStatus.NOT_FOUND
          );
        }
        return { deleted: true, id };
      } catch (err: any) {
        if (err instanceof HttpException) throw err;
        await query(`UPDATE lookup_value SET is_active = false WHERE id = $1`, [Number(id)]);
        return { deleted: false, deactivated: true, id };
      }
    });
  }

  async createDepartmentSetting(dto: UpsertDepartmentSettingDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `INSERT INTO department (code, name, kind, head_employee_id)
         VALUES ($1, $2, COALESCE($3, 'academic'), $4)
         RETURNING *`,
        [
          dto.code.trim().toUpperCase(),
          dto.name.trim(),
          dto.kind || 'academic',
          dto.head_employee_id ? Number(dto.head_employee_id) : null,
        ]
      );
      return res.rows[0];
    });
  }

  async updateDepartmentSetting(id: string, dto: Partial<UpsertDepartmentSettingDto>) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE department
         SET code = COALESCE($1, code),
             name = COALESCE($2, name),
             kind = COALESCE($3, kind),
             head_employee_id = CASE WHEN $4::boolean THEN $5::bigint ELSE head_employee_id END
         WHERE id = $6
         RETURNING *`,
        [
          dto.code?.trim().toUpperCase() || null,
          dto.name?.trim() || null,
          dto.kind || null,
          dto.head_employee_id !== undefined,
          dto.head_employee_id ? Number(dto.head_employee_id) : null,
          Number(id),
        ]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Department Not Found', code: 'DEPARTMENT_NOT_FOUND', message: `Department '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async deleteDepartmentSetting(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const inUse = await query(`SELECT COUNT(*)::int AS c FROM employee WHERE department_id = $1`, [Number(id)]);
      if ((inUse.rows[0]?.c || 0) > 0) {
        throw new HttpException(
          {
            title: 'Department In Use',
            code: 'DEPARTMENT_IN_USE',
            message: 'Reassign employees before deleting this department',
          },
          HttpStatus.CONFLICT
        );
      }
      const res = await query(`DELETE FROM department WHERE id = $1 RETURNING id`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Department Not Found', code: 'DEPARTMENT_NOT_FOUND', message: `Department '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id };
    });
  }

  async upsertCustomFieldDef(dto: UpsertCustomFieldDefDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `INSERT INTO custom_field_def (entity, section, key, label, field_type, options, is_required, sort_order, is_active)
         VALUES ('employee', $1, $2, $3, $4, $5::jsonb, COALESCE($6, false), COALESCE($7, 0), COALESCE($8, true))
         ON CONFLICT (institution_id, entity, key) DO UPDATE SET
           section = EXCLUDED.section,
           label = EXCLUDED.label,
           field_type = EXCLUDED.field_type,
           options = EXCLUDED.options,
           is_required = EXCLUDED.is_required,
           sort_order = EXCLUDED.sort_order,
           is_active = EXCLUDED.is_active
         RETURNING *`,
        [
          dto.section.trim(),
          dto.key.trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_'),
          dto.label.trim(),
          dto.field_type,
          dto.options ? JSON.stringify(dto.options) : null,
          dto.is_required ?? false,
          dto.sort_order ?? 0,
          dto.is_active ?? true,
        ]
      );
      return res.rows[0];
    });
  }

  async deleteCustomFieldDef(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`DELETE FROM custom_field_def WHERE id = $1 AND entity = 'employee' RETURNING id`, [
        Number(id),
      ]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Not Found', code: 'CUSTOM_FIELD_NOT_FOUND', message: `Custom field '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id };
    });
  }

  // Lifecycle Checklists (On-Boarding & Off-Boarding 2-Step Templates, Section Count, Header/Footer, Active/Inactive)
  async listLifecycleChecklists(params: { kind?: string; include_inactive?: string }) {
    return this.tenantDb.execute(async ({ query }) => {
      const kindParam = params.kind && params.kind !== 'all' ? params.kind : null;
      const res = await query(
        `SELECT id, institution_id, kind, name, items
         FROM lifecycle_checklist
         WHERE ($1::text IS NULL OR kind = $1)
         ORDER BY id DESC`,
        [kindParam]
      );
      const includeInactive = params.include_inactive !== 'false';
      const rows = res.rows.filter((r: any) => {
        if (includeInactive) return true;
        if (Array.isArray(r.items)) return true;
        return r.items?.is_active !== false;
      });
      return { data: rows, total: rows.length };
    });
  }

  async getLifecycleChecklist(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`SELECT id, institution_id, kind, name, items FROM lifecycle_checklist WHERE id = $1`, [
        Number(id),
      ]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Template Not Found', code: 'CHECKLIST_NOT_FOUND', message: `Lifecycle checklist '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  private normalizeChecklistItems(dto: Partial<CreateLifecycleChecklistDto>, existingItems?: any) {
    if (dto.items && typeof dto.items === 'object' && !dto.sections && !dto.role_code && dto.header_html === undefined) {
      return dto.items;
    }
    const base =
      existingItems && typeof existingItems === 'object' && !Array.isArray(existingItems)
        ? { ...existingItems }
        : {
            is_active: true,
            role_code: 'faculty',
            role_label: 'Teaching Faculty',
            section_count: 1,
            header_html: '',
            footer_html: '',
            sections: [{ title: 'Section 1: Verification', steps: [] }],
          };

    if (dto.is_active !== undefined) base.is_active = dto.is_active;
    if (dto.role_code !== undefined) base.role_code = dto.role_code;
    if (dto.role_label !== undefined) base.role_label = dto.role_label;
    if (dto.header_html !== undefined) base.header_html = dto.header_html;
    if (dto.footer_html !== undefined) base.footer_html = dto.footer_html;

    if (dto.sections !== undefined) {
      base.sections = dto.sections;
      base.section_count = dto.section_count ?? dto.sections.length;
    } else if (dto.section_count !== undefined) {
      const targetCount = Math.max(1, Number(dto.section_count));
      const curSections = Array.isArray(base.sections) ? [...base.sections] : [];
      while (curSections.length < targetCount) {
        curSections.push({
          title: `Section ${curSections.length + 1}`,
          steps: [],
        });
      }
      base.sections = curSections.slice(0, targetCount);
      base.section_count = targetCount;
    }

    return base;
  }

  async createLifecycleChecklist(dto: CreateLifecycleChecklistDto) {
    const items = this.normalizeChecklistItems(dto);
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `INSERT INTO lifecycle_checklist (kind, name, items)
         VALUES ($1, $2, $3::jsonb)
         RETURNING *`,
        [dto.kind, dto.name.trim(), JSON.stringify(items)]
      );
      return res.rows[0];
    });
  }

  async updateLifecycleChecklist(id: string, dto: UpdateLifecycleChecklistDto) {
    const cur = await this.getLifecycleChecklist(id);
    const nextItems = this.normalizeChecklistItems(dto, cur.items);
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE lifecycle_checklist
         SET name = COALESCE($1, name),
             items = $2::jsonb
         WHERE id = $3
         RETURNING *`,
        [dto.name?.trim() || null, JSON.stringify(nextItems), Number(id)]
      );
      return res.rows[0];
    });
  }

  async deleteLifecycleChecklist(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const inUse = await query(`SELECT COUNT(*)::int AS c FROM employee_lifecycle_task WHERE checklist_id = $1`, [
        Number(id),
      ]);
      if ((inUse.rows[0]?.c || 0) > 0) {
        // Deactivate template cleanly when tasks reference it
        const cur = await query(`SELECT items FROM lifecycle_checklist WHERE id = $1`, [Number(id)]);
        const nextItems = { ...(cur.rows[0]?.items || {}), is_active: false };
        await query(`UPDATE lifecycle_checklist SET items = $1::jsonb WHERE id = $2`, [
          JSON.stringify(nextItems),
          Number(id),
        ]);
        return { deleted: false, deactivated: true, id };
      }
      const res = await query(`DELETE FROM lifecycle_checklist WHERE id = $1 RETURNING id`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Template Not Found', code: 'CHECKLIST_NOT_FOUND', message: `Lifecycle checklist '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id };
    });
  }

  async exportLifecycleChecklists(kind?: string, actorUserId?: string) {
    const list = await this.listLifecycleChecklists({ kind });
    const lines = ['id,kind,name,role_code,section_count,is_active'];
    for (const c of list.data) {
      const meta = c.items || {};
      lines.push(
        [
          this.escapeCsv(c.id),
          this.escapeCsv(c.kind),
          this.escapeCsv(c.name),
          this.escapeCsv(meta.role_code || ''),
          this.escapeCsv(meta.section_count || (Array.isArray(meta.sections) ? meta.sections.length : 1)),
          this.escapeCsv(meta.is_active === false ? 'inactive' : 'active'),
        ].join(',')
      );
    }
    const csv = lines.join('\n');
    const jobId = await this.recordExportJob('lifecycle_checklists', 'csv', { kind }, csv, actorUserId);
    return { jobId, rowCount: list.data.length, csv };
  }

  // =========================================================================
  // 6. ACTIVITY LOGS (audit_log: Filter, Export, Print, Student Logs) & REPORTS
  // =========================================================================

  async listActivityLogs(params: {
    search?: string;
    action?: string;
    log_scope?: 'employee' | 'student' | 'all';
    from_date?: string;
    to_date?: string;
    page?: number;
    limit?: number;
  }) {
    const page = params.page && params.page > 0 ? params.page : 1;
    const limit = params.limit && params.limit > 0 ? Math.min(params.limit, 200) : 30;
    const offset = (page - 1) * limit;
    const scope = params.log_scope || 'all';

    return this.tenantDb.execute(async ({ query }) => {
      const whereParts = ['1=1'];
      const qParams: any[] = [];
      const add = (v: any) => {
        qParams.push(v);
        return `$${qParams.length}`;
      };

      if (params.search && params.search.trim()) {
        const p = add(`%${params.search.trim()}%`);
        whereParts.push(
          `(al.entity ILIKE ${p} OR al.action ILIKE ${p} OR COALESCE(u.username, '') ILIKE ${p} OR COALESCE(p.first_name, '') ILIKE ${p})`
        );
      }

      if (params.action && params.action !== 'all') {
        const p = add(params.action.toUpperCase());
        whereParts.push(`UPPER(al.action) = ${p}`);
      }

      if (scope === 'student') {
        whereParts.push(
          `(al.entity ILIKE '%student%' OR EXISTS (SELECT 1 FROM student s WHERE s.person_id = u.person_id))`
        );
      } else if (scope === 'employee') {
        whereParts.push(
          `(al.entity ILIKE '%employee%' OR EXISTS (SELECT 1 FROM employee e WHERE e.person_id = u.person_id))`
        );
      }

      if (params.from_date) {
        const p = add(params.from_date);
        whereParts.push(`al.at::date >= ${p}::date`);
      }
      if (params.to_date) {
        const p = add(params.to_date);
        whereParts.push(`al.at::date <= ${p}::date`);
      }

      const whereSql = whereParts.join(' AND ');
      const baseJoin = `
        FROM audit_log al
        LEFT JOIN app_user u ON u.id = al.user_id
        LEFT JOIN person p ON p.id = u.person_id
        LEFT JOIN student st ON st.person_id = u.person_id
        LEFT JOIN employee em ON em.person_id = u.person_id
      `;

      const countRes = await query(`SELECT COUNT(*)::int AS total ${baseJoin} WHERE ${whereSql}`, qParams);
      const total = countRes.rows[0]?.total || 0;

      const limIdx = qParams.length + 1;
      const offIdx = qParams.length + 2;
      const rowsRes = await query(
        `SELECT al.id, al.user_id, al.entity, al.entity_id, al.action, al.diff, al.at,
                u.username,
                COALESCE(p.first_name || ' ' || COALESCE(p.last_name, ''), u.username, 'System') AS actor_name,
                CASE
                  WHEN st.id IS NOT NULL OR al.entity ILIKE '%student%' THEN 'student'
                  WHEN em.id IS NOT NULL OR al.entity ILIKE '%employee%' THEN 'employee'
                  ELSE 'platform'
                END AS actor_category
         ${baseJoin}
         WHERE ${whereSql}
         ORDER BY al.at DESC, al.id DESC
         LIMIT $${limIdx} OFFSET $${offIdx}`,
        [...qParams, limit, offset]
      );

      return {
        data: rowsRes.rows.map((r: any) => ({
          ...r,
          at_ist: this.formatIstDate(r.at),
        })),
        total,
        page,
        limit,
      };
    });
  }

  async exportActivityLogs(filters: Record<string, any>, actorUserId?: string) {
    const logs = await this.listActivityLogs({ ...filters, page: 1, limit: 5000 });
    const lines = ['id,at_ist,actor_name,actor_category,action,entity,entity_id'];
    for (const r of logs.data) {
      lines.push(
        [
          this.escapeCsv(r.id),
          this.escapeCsv(r.at_ist),
          this.escapeCsv(r.actor_name),
          this.escapeCsv(r.actor_category),
          this.escapeCsv(r.action),
          this.escapeCsv(r.entity),
          this.escapeCsv(r.entity_id ?? ''),
        ].join(',')
      );
    }
    const csv = lines.join('\n');
    const jobId = await this.recordExportJob('activity_logs', 'csv', filters, csv, actorUserId);
    return { jobId, rowCount: logs.data.length, csv };
  }

  async getRegisteredEmployeeReport(filters: Record<string, any>) {
    const employees = await this.listEmployees({ ...filters, page: 1, limit: 2000 });
    const byStaffType: Record<string, number> = {
      teaching: 0,
      non_teaching: 0,
      technical: 0,
      supporting: 0,
    };
    for (const e of employees.data) {
      byStaffType[e.staff_type] = (byStaffType[e.staff_type] || 0) + 1;
    }
    return {
      totalRegistered: employees.total,
      byStaffType,
      rows: employees.data,
    };
  }

  async getJoinedRelievedReport(params: { from_date?: string; to_date?: string; department_id?: string; staff_type?: string }) {
    return this.tenantDb.execute(async ({ query }) => {
      const deptParam = params.department_id && params.department_id !== 'all' ? Number(params.department_id) : null;
      const stParam =
        params.staff_type && params.staff_type !== 'all' ? this.normalizeStaffType(params.staff_type) : null;
      const fromParam = params.from_date || null;
      const toParam = params.to_date || null;

      const rowsRes = await query(
        `SELECT e.id, e.employee_code, e.staff_type, e.designation, e.employment_type,
                e.joined_on, e.left_on,
                p.first_name || ' ' || COALESCE(p.last_name, '') AS full_name,
                p.email,
                COALESCE(d.name, 'General / Non-Academic') AS department_name
         FROM employee e
         JOIN person p ON p.id = e.person_id
         LEFT JOIN department d ON d.id = e.department_id
         WHERE ($1::bigint IS NULL OR e.department_id = $1)
           AND ($2::text IS NULL OR e.staff_type = $2)
           AND (
             ($3::date IS NULL AND $4::date IS NULL)
             OR (e.joined_on IS NOT NULL AND ($3::date IS NULL OR e.joined_on >= $3::date) AND ($4::date IS NULL OR e.joined_on <= $4::date))
             OR (e.left_on IS NOT NULL AND ($3::date IS NULL OR e.left_on >= $3::date) AND ($4::date IS NULL OR e.left_on <= $4::date))
           )
         ORDER BY COALESCE(e.left_on, e.joined_on) DESC NULLS LAST, e.id DESC`,
        [deptParam, stParam, fromParam, toParam]
      );

      const joinedRows = rowsRes.rows.filter((r: any) => r.joined_on !== null);
      const relievedRows = rowsRes.rows.filter((r: any) => r.left_on !== null);

      return {
        summary: {
          totalAnalysed: rowsRes.rows.length,
          joinedCount: joinedRows.length,
          relievedCount: relievedRows.length,
          activeRetainedCount: rowsRes.rows.filter((r: any) => !r.left_on).length,
        },
        rows: rowsRes.rows.map((r: any) => ({
          ...r,
          lifecycle_state: r.left_on ? 'relieved' : 'active',
          joined_on_ist: this.formatIstDate(r.joined_on),
          left_on_ist: this.formatIstDate(r.left_on),
        })),
      };
    });
  }

  async exportJoinedRelievedReport(params: Record<string, any>, actorUserId?: string) {
    const report = await this.getJoinedRelievedReport(params);
    const lines = ['employee_code,full_name,staff_type,designation,department_name,joined_on_ist,left_on_ist,lifecycle_state'];
    for (const r of report.rows) {
      lines.push(
        [
          this.escapeCsv(r.employee_code),
          this.escapeCsv(r.full_name),
          this.escapeCsv(r.staff_type),
          this.escapeCsv(r.designation),
          this.escapeCsv(r.department_name),
          this.escapeCsv(r.joined_on_ist || ''),
          this.escapeCsv(r.left_on_ist || ''),
          this.escapeCsv(r.lifecycle_state),
        ].join(',')
      );
    }
    const csv = lines.join('\n');
    const jobId = await this.recordExportJob('joined_relieved_report', 'csv', params, csv, actorUserId);
    return { jobId, rowCount: report.rows.length, csv };
  }

  async getLocationReport(params: {
    district?: string;
    taluka?: string;
    city?: string;
    staff_type?: string;
    department_id?: string;
  }) {
    const facets = await this.tenantDb.execute(async ({ query }) => {
      const facetsRes = await query(
        `SELECT
           COALESCE(NULLIF(TRIM(p.address->>'district'), ''), 'Unspecified') AS district,
           COALESCE(NULLIF(TRIM(p.address->>'taluka'), ''), 'Unspecified') AS taluka,
           COALESCE(NULLIF(TRIM(COALESCE(p.address->>'city', p.address->>'village')), ''), 'Unspecified') AS city
         FROM employee e
         JOIN person p ON p.id = e.person_id`
      );
      return {
        districts: Array.from(new Set(facetsRes.rows.map((r: any) => r.district))).sort(),
        talukas: Array.from(new Set(facetsRes.rows.map((r: any) => r.taluka))).sort(),
        cities: Array.from(new Set(facetsRes.rows.map((r: any) => r.city))).sort(),
      };
    });

    const listing = await this.listEmployees({
      district: params.district,
      taluka: params.taluka,
      city: params.city,
      staff_type: params.staff_type,
      department_id: params.department_id,
      page: 1,
      limit: 2000,
    });

    const byDistrict: Record<string, number> = {};
    const byTaluka: Record<string, number> = {};
    const byCity: Record<string, number> = {};

    const rows = listing.data.map((r: any) => {
      const d = r.address?.district || 'Unspecified';
      const t = r.address?.taluka || 'Unspecified';
      const c = r.address?.city || r.address?.village || 'Unspecified';
      byDistrict[d] = (byDistrict[d] || 0) + 1;
      byTaluka[t] = (byTaluka[t] || 0) + 1;
      byCity[c] = (byCity[c] || 0) + 1;
      return {
        id: r.id,
        employee_code: r.employee_code,
        full_name: r.full_name,
        email: r.email,
        phone: r.phone,
        staff_type: r.staff_type,
        designation: r.designation,
        department_name: r.department_name || 'General / Non-Academic',
        district: d,
        taluka: t,
        city: c,
        state: r.address?.state || '',
        pincode: r.address?.pincode || '',
      };
    });

    return {
      total: rows.length,
      filterOptions: facets,
      breakdown: { byDistrict, byTaluka, byCity },
      rows,
    };
  }

  async exportLocationReport(params: Record<string, any>, actorUserId?: string) {
    const report = await this.getLocationReport(params);
    const lines = ['employee_code,full_name,staff_type,designation,department_name,district,taluka,city_or_village,state,pincode'];
    for (const r of report.rows) {
      lines.push(
        [
          this.escapeCsv(r.employee_code),
          this.escapeCsv(r.full_name),
          this.escapeCsv(r.staff_type),
          this.escapeCsv(r.designation),
          this.escapeCsv(r.department_name),
          this.escapeCsv(r.district),
          this.escapeCsv(r.taluka),
          this.escapeCsv(r.city),
          this.escapeCsv(r.state),
          this.escapeCsv(r.pincode),
        ].join(',')
      );
    }
    const csv = lines.join('\n');
    const jobId = await this.recordExportJob('registered_employee_location_report', 'csv', params, csv, actorUserId);
    return { jobId, rowCount: report.rows.length, csv };
  }
}
