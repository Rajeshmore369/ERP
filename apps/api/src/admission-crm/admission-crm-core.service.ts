import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import crypto from 'crypto';
import { TenantDbService } from '../database/tenant-db.service.js';
import {
  CreateCrmLeadDto,
  UpdateCrmLeadDto,
  ImportCrmLeadsDto,
  CreateEnquiryFollowupDto,
  UpdateEnquiryFollowupDto,
  CreateCrmActivityDto,
  UpdateCrmActivityDto,
  CreateCrmRawLeadDto,
  UpdateCrmRawLeadDto,
  ImportCrmRawLeadsDto,
  BulkConvertRawLeadsDto,
} from './dto/admission-crm.dto.js';

export interface VisibilityScope {
  roleTier: 'admin' | 'team_lead' | 'counsellor';
  userIds: number[] | null;
  employeeIds: number[] | null;
  teamIds: number[];
}

@Injectable()
export class AdmissionCrmCoreService {
  constructor(private readonly tenantDb: TenantDbService) {}

  // =========================================================================
  // 1. SHARED UTILITIES: DECIMAL MONEY, IST DATES, CSV, PDF, AUDIT & JOBS
  // =========================================================================

  formatIstDate(val: any): string | null {
    if (!val) return null;
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return null;
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(d);
  }

  formatIstDateTime(val: any): string | null {
    if (!val) return null;
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return null;
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d);
  }

  toPaise(val: string | number | null | undefined): bigint {
    if (val === null || val === undefined || val === '') return 0n;
    const clean = String(val).trim().replace(/,/g, '');
    if (!clean) return 0n;
    const neg = clean.startsWith('-');
    const unsigned = neg ? clean.slice(1) : clean;
    const [wholePart = '0', fracPart = ''] = unsigned.split('.');
    const whole = BigInt(wholePart.replace(/\D/g, '') || '0');
    const paddedFrac = (fracPart.replace(/\D/g, '') + '00').slice(0, 2);
    const frac = BigInt(paddedFrac || '0');
    const total = whole * 100n + frac;
    return neg ? -total : total;
  }

  paiseToRupees(paise: bigint): string {
    const neg = paise < 0n;
    const abs = neg ? -paise : paise;
    const whole = abs / 100n;
    const frac = abs % 100n;
    return `${neg ? '-' : ''}${whole.toString()}.${frac.toString().padStart(2, '0')}`;
  }

  calcCommissionPaise(feePaise: bigint, pctRaw: string | number | null | undefined): bigint {
    const basisPoints = this.toPaise(pctRaw); // e.g. 5.50% => 550 basis points
    if (basisPoints <= 0n || feePaise <= 0n) return 0n;
    return (feePaise * basisPoints + 5000n) / 10000n;
  }

  calcPct(part: number, whole: number): number {
    if (!whole || whole <= 0) return 0;
    return Math.round((part * 10000) / whole) / 100;
  }

  escapeCsv(val: any): string {
    if (val === null || val === undefined) return '';
    const s = String(val);
    if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  }

  parseCsvRows(csvText: string): Array<Record<string, string>> {
    const lines = (csvText || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (lines.length < 2) return [];

    const splitLine = (line: string): string[] => {
      const cols: string[] = [];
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
          cols.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      cols.push(cur.trim());
      return cols;
    };

    const headers = splitLine(lines[0]).map((h) => h.toLowerCase().trim());
    const rows: Array<Record<string, string>> = [];
    for (let idx = 1; idx < lines.length; idx++) {
      const vals = splitLine(lines[idx]);
      const obj: Record<string, string> = {};
      headers.forEach((h, colIdx) => {
        obj[h] = vals[colIdx] ?? '';
      });
      rows.push(obj);
    }
    return rows;
  }

  buildValidPdfBuffer(renderedHtml: string, orientation = 'portrait'): Buffer {
    const plainText = (renderedHtml || '')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 1800)
      .replace(/[()\\]/g, '');

    const streamContent = `BT /F1 10 Tf 36 760 Td (${plainText || 'Campus ERP Admission CRM Document'}) Tj ET`;
    const mediaBox = orientation === 'landscape' ? '842 595' : '595 842';
    const pdf = [
      '%PDF-1.4',
      '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
      '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
      `3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 ${mediaBox}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj`,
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
    return Buffer.from(pdf, 'utf8');
  }

  async recordExportJobInTx(
    query: (sql: string, params?: any[]) => Promise<any>,
    reportCode: string,
    format: 'csv' | 'pdf' | 'xlsx',
    filters: Record<string, any>,
    buffer: Buffer,
    userId?: string | number | null
  ): Promise<{ jobId: string; fileId: string }> {
    const uid = userId ? Number(userId) : null;
    const ext = format === 'pdf' ? 'pdf' : 'csv';
    const mime = format === 'pdf' ? 'application/pdf' : 'text/csv';
    const fileRes = await query(
      `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [
        `admission_crm/exports/${reportCode}_${Date.now()}.${ext}`,
        `${reportCode}.${ext}`,
        mime,
        buffer.byteLength,
        uid,
      ]
    );
    const fileId = String(fileRes.rows[0].id);

    const jobRes = await query(
      `INSERT INTO export_job (module_code, report_code, format, filters, status, file_id, created_by)
       VALUES ('admission_crm', $1, $2, $3::jsonb, 'done', $4, $5)
       RETURNING id`,
      [reportCode, format, JSON.stringify(filters || {}), Number(fileId), uid]
    );
    return { jobId: String(jobRes.rows[0].id), fileId };
  }

  async recordImportJobInTx(
    query: (sql: string, params?: any[]) => Promise<any>,
    entity: string,
    csvText: string,
    totalRows: number,
    okRows: number,
    errorRows: number,
    errors: any[],
    userId?: string | number | null
  ): Promise<string> {
    const uid = userId ? Number(userId) : null;
    const buf = Buffer.from(csvText || '', 'utf8');
    const fileRes = await query(
      `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
       VALUES ($1, $2, 'text/csv', $3, $4)
       RETURNING id`,
      [`admission_crm/imports/${entity}_${Date.now()}.csv`, `${entity}_import.csv`, buf.byteLength, uid]
    );
    const jobRes = await query(
      `INSERT INTO import_job (
         module_code, entity, file_id, mode, status, total_rows, ok_rows, error_rows, errors, created_by, finished_at
       )
       VALUES ('admission_crm', $1, $2, 'insert', $3, $4, $5, $6, $7::jsonb, $8, now())
       RETURNING id`,
      [
        entity,
        fileRes.rows[0].id,
        errorRows > 0 && okRows === 0 ? 'failed' : 'done',
        totalRows,
        okRows,
        errorRows,
        JSON.stringify(errors || []),
        uid,
      ]
    );
    return String(jobRes.rows[0].id);
  }

  // =========================================================================
  // 2. COUNTRY CODE AUTO-APPLY, VISIBILITY RBAC, DUPLICATE & ASSIGNMENT ENGINE
  // =========================================================================

  async getCrmModuleSettingsInTx(query: (sql: string, params?: any[]) => Promise<any>) {
    const res = await query(
      `SELECT value, updated_at FROM module_setting
       WHERE module_code = 'admission_crm' AND key = 'crm_settings'
       LIMIT 1`
    );
    const defaults = {
      default_country_code: '+91',
      allow_multiple_programs_in_application: true,
      max_programs_per_application: 3,
      duplicate_owner_in_app_alert: true,
      meta_verify_token: 'campus_erp_meta_verify_2026',
      meta_app_secret_ref: 'meta_webhook_secret_2026',
      facebook_auto_convert_to_lead: false,
      ivr_enabled: true,
      ivr_helpline_number: '+918040001122',
    };
    return {
      ...defaults,
      ...(res.rows[0]?.value || {}),
      updated_at_ist: this.formatIstDateTime(res.rows[0]?.updated_at),
    };
  }

  normalizePhoneAndCountryCode(
    rawPhone?: string | null,
    explicitCountryCode?: string | null,
    defaultCountryCode = '+91'
  ): { phone: string | null; country_code: string; digits10: string | null } {
    const fallbackCc =
      defaultCountryCode && defaultCountryCode.trim().startsWith('+')
        ? defaultCountryCode.trim()
        : `+${(defaultCountryCode || '91').replace(/\D/g, '') || '91'}`;

    let cc =
      explicitCountryCode && explicitCountryCode.trim()
        ? explicitCountryCode.trim().startsWith('+')
          ? explicitCountryCode.trim()
          : `+${explicitCountryCode.replace(/\D/g, '')}`
        : fallbackCc;

    if (!rawPhone || !String(rawPhone).trim()) {
      return { phone: null, country_code: cc, digits10: null };
    }

    const trimmed = String(rawPhone).trim();
    const knownCodes = ['+971', '+966', '+974', '+968', '+977', '+880', '+94', '+91', '+65', '+61', '+60', '+49', '+44', '+1'];
    if (!explicitCountryCode && trimmed.startsWith('+')) {
      const matched = knownCodes.find((k) => trimmed.startsWith(k));
      if (matched) {
        cc = matched;
      } else {
        const m = trimmed.match(/^\+(\d{1,3})/);
        if (m) cc = `+${m[1]}`;
      }
    }

    const onlyDigits = trimmed.replace(/\D/g, '');
    const ccDigits = cc.replace(/\D/g, '');
    let localDigits = onlyDigits;
    if (trimmed.startsWith('+') && localDigits.startsWith(ccDigits) && localDigits.length > ccDigits.length + 6) {
      localDigits = localDigits.slice(ccDigits.length);
    } else if (!trimmed.startsWith('+') && ccDigits === '91' && localDigits.length === 12 && localDigits.startsWith('91')) {
      localDigits = localDigits.slice(2);
    } else if (localDigits.length === 11 && localDigits.startsWith('0')) {
      localDigits = localDigits.slice(1);
    }

    const formattedPhone = localDigits ? `${cc}${localDigits}` : null;
    const digits10 = localDigits.length >= 10 ? localDigits.slice(-10) : localDigits || null;
    return { phone: formattedPhone, country_code: cc, digits10 };
  }

  /**
   * Business Rule 4: Counsellors see only their leads; team leads see their team; admins see all.
   */
  async resolveVisibilityScopeInTx(
    query: (sql: string, params?: any[]) => Promise<any>,
    user?: any
  ): Promise<VisibilityScope> {
    if (!user) {
      return { roleTier: 'admin', userIds: null, employeeIds: null, teamIds: [] };
    }
    if (user.isPlatformOperator) {
      return { roleTier: 'admin', userIds: null, employeeIds: null, teamIds: [] };
    }
    const roles: string[] = Array.isArray(user.roles) ? user.roles : [];
    if (roles.includes('College admin') || roles.includes('superadmin')) {
      return { roleTier: 'admin', userIds: null, employeeIds: null, teamIds: [] };
    }
    const perms: string[] = Array.isArray(user.permissions) ? user.permissions : [];
    if (perms.includes('*') || perms.includes('admission_crm.settings.configure')) {
      return { roleTier: 'admin', userIds: null, employeeIds: null, teamIds: [] };
    }

    const uid = Number(user.userId);
    if (!Number.isFinite(uid) || uid <= 0) {
      return { roleTier: 'counsellor', userIds: [], employeeIds: [], teamIds: [] };
    }

    // Check explicit RBAC admin grant in access_grant
    const grantRes = await query(
      `SELECT scope FROM access_grant
       WHERE module_code = 'admission_crm'
         AND can_view = true
         AND (user_id = $1 OR role_id IN (SELECT role_id FROM user_role WHERE user_id = $1))`,
      [uid]
    );
    if (grantRes.rows.some((r: any) => r.scope?.role_level === 'admin')) {
      return { roleTier: 'admin', userIds: null, employeeIds: null, teamIds: [] };
    }

    // Check if user is a Team Lead in crm_team
    const ledTeamsRes = await query(`SELECT id FROM crm_team WHERE lead_user_id = $1`, [uid]);
    if (ledTeamsRes.rows.length > 0) {
      const teamIds = ledTeamsRes.rows.map((r: any) => Number(r.id));
      const membersRes = await query(
        `SELECT DISTINCT user_id FROM crm_team_member WHERE team_id = ANY($1::bigint[])`,
        [teamIds]
      );
      const userIdSet = new Set<number>([uid]);
      for (const m of membersRes.rows) {
        userIdSet.add(Number(m.user_id));
      }
      const userIds = Array.from(userIdSet);
      const empRes = await query(
        `SELECT e.id FROM employee e
         JOIN app_user u ON u.person_id = e.person_id
         WHERE u.id = ANY($1::bigint[])`,
        [userIds]
      );
      return {
        roleTier: 'team_lead',
        userIds,
        employeeIds: empRes.rows.map((r: any) => Number(r.id)),
        teamIds,
      };
    }

    // Regular Counsellor: sees ONLY their own leads
    const empRes = await query(
      `SELECT e.id FROM employee e
       JOIN app_user u ON u.person_id = e.person_id
       WHERE u.id = $1`,
      [uid]
    );
    return {
      roleTier: 'counsellor',
      userIds: [uid],
      employeeIds: empRes.rows.map((r: any) => Number(r.id)),
      teamIds: [],
    };
  }

  async assertCanAccessEnquiryInTx(
    query: (sql: string, params?: any[]) => Promise<any>,
    user: any,
    enquiryIdRaw: string | number
  ): Promise<Record<string, any>> {
    const id = Number(enquiryIdRaw);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException(
        { title: 'Lead Not Found', code: 'ENQUIRY_NOT_FOUND', message: `Lead '${enquiryIdRaw}' not found` },
        HttpStatus.NOT_FOUND
      );
    }
    const res = await query(`SELECT * FROM admission_enquiry WHERE id = $1`, [id]);
    if (res.rows.length === 0) {
      throw new HttpException(
        { title: 'Lead Not Found', code: 'ENQUIRY_NOT_FOUND', message: `Lead '${enquiryIdRaw}' not found` },
        HttpStatus.NOT_FOUND
      );
    }
    const row = res.rows[0];
    const scope = await this.resolveVisibilityScopeInTx(query, user);
    if (scope.employeeIds !== null) {
      const assignedEmpId = row.assigned_to ? Number(row.assigned_to) : null;
      if (!assignedEmpId || !scope.employeeIds.includes(assignedEmpId)) {
        throw new HttpException(
          {
            title: 'Lead Access Denied',
            code: 'LEAD_ACCESS_DENIED',
            message: 'You only have permission to access leads assigned to you or your counselling team.',
          },
          HttpStatus.FORBIDDEN
        );
      }
    }
    return row;
  }

  async resolveOrEnsureEmployeeIdForUserInTx(
    query: (sql: string, params?: any[]) => Promise<any>,
    userIdRaw: number | string
  ): Promise<number | null> {
    const uid = Number(userIdRaw);
    if (!Number.isFinite(uid) || uid <= 0) return null;

    const existing = await query(
      `SELECT e.id AS employee_id, u.person_id
       FROM app_user u
       LEFT JOIN employee e ON e.person_id = u.person_id
       WHERE u.id = $1`,
      [uid]
    );
    if (existing.rows.length === 0) return null;
    if (existing.rows[0].employee_id) return Number(existing.rows[0].employee_id);

    // Ensure counsellor user has an employee record so admission_enquiry.assigned_to FK succeeds
    const insEmp = await query(
      `INSERT INTO employee (person_id, employee_code, designation, staff_type)
       VALUES ($1, $2, 'Admission Counsellor', 'non_teaching')
       RETURNING id`,
      [existing.rows[0].person_id, `CRM-CNS-${uid}`]
    );
    return Number(insEmp.rows[0].id);
  }

  /**
   * Business Rule 1: New leads are matched on phone and email; a match marks duplicate_of_id and notifies the owner.
   */
  async detectDuplicateEnquiryInTx(
    query: (sql: string, params?: any[]) => Promise<any>,
    opts: {
      phone?: string | null;
      digits10?: string | null;
      email?: string | null;
      excludeId?: number | null;
    }
  ): Promise<{ original: Record<string, any>; matchedOn: string } | null> {
    const cleanEmail = opts.email && opts.email.trim() ? opts.email.trim().toLowerCase() : null;
    const cleanPhone = opts.phone && opts.phone.trim() ? opts.phone.trim() : null;
    const digits10 = opts.digits10 && opts.digits10.trim() ? opts.digits10.trim() : null;

    if (!cleanEmail && !cleanPhone && !digits10) return null;

    const res = await query(
      `SELECT ae.*,
              u.id AS owner_user_id,
              TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) AS owner_name
       FROM admission_enquiry ae
       LEFT JOIN employee e ON e.id = ae.assigned_to
       LEFT JOIN person p ON p.id = e.person_id
       LEFT JOIN app_user u ON u.person_id = e.person_id
       WHERE ($1::bigint IS NULL OR ae.id <> $1)
         AND (
           ($2::text IS NOT NULL AND ae.email IS NOT NULL AND LOWER(ae.email::text) = $2)
           OR ($3::text IS NOT NULL AND ae.phone IS NOT NULL AND ae.phone = $3)
           OR ($4::text IS NOT NULL AND ae.phone IS NOT NULL AND RIGHT(REGEXP_REPLACE(ae.phone, '\\D', '', 'g'), 10) = $4)
         )
       ORDER BY (ae.duplicate_of_id IS NULL) DESC, ae.id ASC
       LIMIT 1`,
      [opts.excludeId ?? null, cleanEmail, cleanPhone, digits10]
    );

    if (res.rows.length === 0) return null;
    const orig = res.rows[0];
    const emailMatch = cleanEmail && orig.email && String(orig.email).toLowerCase() === cleanEmail;
    const phoneMatch =
      (cleanPhone && orig.phone === cleanPhone) ||
      (digits10 && orig.phone && String(orig.phone).replace(/\D/g, '').slice(-10) === digits10);
    const matchedOn = emailMatch && phoneMatch ? 'phone_and_email' : phoneMatch ? 'phone' : 'email';
    return { original: orig, matchedOn };
  }

  async notifyDuplicateLeadOwnerInTx(
    query: (sql: string, params?: any[]) => Promise<any>,
    originalEnquiry: Record<string, any>,
    newLeadId: number | string,
    applicantName: string,
    matchedOn: string,
    fallbackUserId?: number | null
  ): Promise<number | null> {
    let targetUserId: number | null = originalEnquiry.owner_user_id
      ? Number(originalEnquiry.owner_user_id)
      : null;

    if (!targetUserId && originalEnquiry.assigned_to) {
      const uRes = await query(
        `SELECT u.id FROM employee e JOIN app_user u ON u.person_id = e.person_id WHERE e.id = $1 LIMIT 1`,
        [Number(originalEnquiry.assigned_to)]
      );
      targetUserId = uRes.rows[0]?.id ? Number(uRes.rows[0].id) : null;
    }
    if (!targetUserId && fallbackUserId) {
      targetUserId = Number(fallbackUserId);
    }
    if (!targetUserId) {
      const anyUser = await query(`SELECT id FROM app_user WHERE status = 'active' ORDER BY id ASC LIMIT 1`);
      targetUserId = anyUser.rows[0]?.id ? Number(anyUser.rows[0].id) : null;
    }
    if (!targetUserId) return null;

    const notif = await query(
      `INSERT INTO notification (user_id, module_code, title, body, link, channel)
       VALUES ($1, 'admission_crm', $2, $3, $4, 'in_app')
       RETURNING id`,
      [
        targetUserId,
        `Duplicate lead detected: ${applicantName}`,
        `A new enquiry (#${newLeadId}) matched existing lead #${originalEnquiry.id} (${originalEnquiry.applicant_name}) on ${matchedOn.replace(/_/g, ' ')}.`,
        `/admission-crm?tab=leads&enquiry_id=${originalEnquiry.id}`,
      ]
    );
    return Number(notif.rows[0].id);
  }

  /**
   * Business Rule 2: Assignment rules run in priority order; the default rule catches everything else.
   */
  async assignLeadByRulesInTx(
    query: (sql: string, params?: any[]) => Promise<any>,
    opts: { lead_source_id?: number | null; program_id?: number | null }
  ): Promise<{ assignedEmployeeId: number | null; assignedUserId: number | null; matchedRuleId: number | null }> {
    const rulesRes = await query(
      `SELECT id, name, lead_source_ids, program_ids, counsellor_user_ids, strategy, is_default, priority
       FROM crm_assignment_rule
       WHERE is_active = true
       ORDER BY is_default ASC, priority ASC, id ASC`
    );

    if (rulesRes.rows.length === 0) {
      return { assignedEmployeeId: null, assignedUserId: null, matchedRuleId: null };
    }

    const nonDefaultRules = rulesRes.rows.filter((r: any) => !r.is_default);
    const defaultRule = rulesRes.rows.find((r: any) => r.is_default === true) || null;

    let selectedRule: any = null;
    for (const rule of nonDefaultRules) {
      const ruleSources: number[] = Array.isArray(rule.lead_source_ids)
        ? rule.lead_source_ids.map(Number).filter((n: number) => n > 0)
        : [];
      const rulePrograms: number[] = Array.isArray(rule.program_ids)
        ? rule.program_ids.map(Number).filter((n: number) => n > 0)
        : [];

      const sourceMatches =
        ruleSources.length === 0 || (opts.lead_source_id != null && ruleSources.includes(Number(opts.lead_source_id)));
      const programMatches =
        rulePrograms.length === 0 || (opts.program_id != null && rulePrograms.includes(Number(opts.program_id)));

      if (sourceMatches && programMatches) {
        selectedRule = rule;
        break;
      }
    }

    if (!selectedRule && defaultRule) {
      selectedRule = defaultRule;
    }
    if (!selectedRule) {
      return { assignedEmployeeId: null, assignedUserId: null, matchedRuleId: null };
    }

    const counsellorUserIds: number[] = (selectedRule.counsellor_user_ids || [])
      .map(Number)
      .filter((n: number) => Number.isFinite(n) && n > 0);
    if (counsellorUserIds.length === 0) {
      return { assignedEmployeeId: null, assignedUserId: null, matchedRuleId: Number(selectedRule.id) };
    }

    // Resolve user_id -> employee_id map for candidate counsellors
    const userToEmp = new Map<number, number>();
    const empToUser = new Map<number, number>();
    for (const cuid of counsellorUserIds) {
      const eid = await this.resolveOrEnsureEmployeeIdForUserInTx(query, cuid);
      if (eid) {
        userToEmp.set(cuid, eid);
        empToUser.set(eid, cuid);
      }
    }
    const validUserIds = counsellorUserIds.filter((u) => userToEmp.has(u));
    if (validUserIds.length === 0) {
      return { assignedEmployeeId: null, assignedUserId: null, matchedRuleId: Number(selectedRule.id) };
    }

    let chosenUserId = validUserIds[0];
    const candidateEmpIds = validUserIds.map((u) => userToEmp.get(u)!);

    if (selectedRule.strategy === 'fixed' || validUserIds.length === 1) {
      chosenUserId = validUserIds[0];
    } else if (selectedRule.strategy === 'load_balanced') {
      const countsRes = await query(
        `SELECT assigned_to, COUNT(*)::int AS open_cnt
         FROM admission_enquiry
         WHERE assigned_to = ANY($1::bigint[])
           AND status NOT IN ('registered', 'lost', 'rejected')
         GROUP BY assigned_to`,
        [candidateEmpIds]
      );
      const countByEmp = new Map<number, number>();
      for (const r of countsRes.rows) {
        countByEmp.set(Number(r.assigned_to), Number(r.open_cnt));
      }
      let minLoad = Number.MAX_SAFE_INTEGER;
      for (const uid of validUserIds) {
        const load = countByEmp.get(userToEmp.get(uid)!) || 0;
        if (load < minLoad) {
          minLoad = load;
          chosenUserId = uid;
        }
      }
    } else {
      // round_robin
      const lastRes = await query(
        `SELECT assigned_to FROM admission_enquiry
         WHERE assigned_to = ANY($1::bigint[])
         ORDER BY id DESC LIMIT 1`,
        [candidateEmpIds]
      );
      if (lastRes.rows.length > 0) {
        const lastUserId = empToUser.get(Number(lastRes.rows[0].assigned_to));
        const lastIdx = lastUserId ? validUserIds.indexOf(lastUserId) : -1;
        chosenUserId = validUserIds[(lastIdx + 1) % validUserIds.length];
      } else {
        chosenUserId = validUserIds[0];
      }
    }

    return {
      assignedEmployeeId: userToEmp.get(chosenUserId)!,
      assignedUserId: chosenUserId,
      matchedRuleId: Number(selectedRule.id),
    };
  }

  async autoEnrollDripSequencesForStageInTx(
    query: (sql: string, params?: any[]) => Promise<any>,
    enquiryId: number,
    stage: string
  ) {
    const seqRes = await query(
      `SELECT cs.id,
              (SELECT delay_hours FROM crm_sequence_step css WHERE css.sequence_id = cs.id ORDER BY css.seq ASC LIMIT 1) AS first_delay
       FROM crm_sequence cs
       WHERE cs.is_active = true AND cs.trigger_stage = $1`,
      [stage]
    );
    for (const seq of seqRes.rows) {
      const delayHours = seq.first_delay != null ? Number(seq.first_delay) : 24;
      await query(
        `INSERT INTO crm_sequence_enrollment (sequence_id, enquiry_id, next_step, next_run_at, stopped_at)
         VALUES ($1, $2, 1, now() + ($3 || ' hours')::interval, NULL)
         ON CONFLICT (sequence_id, enquiry_id) DO NOTHING`,
        [seq.id, enquiryId, String(delayHours)]
      );
    }
  }

  async triggerWorkflowsForEnquiryInTx(
    query: (sql: string, params?: any[]) => Promise<any>,
    trigger: string,
    enquiryId: number,
    actorUserId?: number | null
  ) {
    const wfRes = await query(
      `SELECT * FROM crm_workflow WHERE is_active = true AND trigger = $1 ORDER BY id ASC`,
      [trigger]
    );
    if (wfRes.rows.length === 0) return;

    const enqRes = await query(`SELECT * FROM admission_enquiry WHERE id = $1`, [enquiryId]);
    if (enqRes.rows.length === 0) return;
    let enq = enqRes.rows[0];

    for (const wf of wfRes.rows) {
      const cond = wf.conditions || {};
      if (cond.source && enq.source !== cond.source) continue;
      if (cond.stage && enq.stage !== cond.stage) continue;
      if (cond.program_id && Number(enq.program_id) !== Number(cond.program_id)) continue;
      if (cond.min_score != null && Number(enq.score || 0) < Number(cond.min_score)) continue;

      const actionsList = Array.isArray(wf.actions) ? wf.actions : wf.actions ? [wf.actions] : [];
      for (const act of actionsList) {
        if (!act || typeof act !== 'object') continue;
        if (act.type === 'change_stage' && act.stage) {
          const upd = await query(
            `UPDATE admission_enquiry SET stage = $1 WHERE id = $2 RETURNING *`,
            [act.stage, enquiryId]
          );
          if (upd.rows[0]) enq = upd.rows[0];
        } else if (act.type === 'add_score' && act.points != null) {
          const upd = await query(
            `UPDATE admission_enquiry SET score = COALESCE(score, 0) + $1 WHERE id = $2 RETURNING *`,
            [Number(act.points), enquiryId]
          );
          if (upd.rows[0]) enq = upd.rows[0];
        } else if (act.type === 'create_followup') {
          const delayDays = Number(act.delay_days || 1);
          await query(
            `INSERT INTO enquiry_followup (enquiry_id, channel, note, next_on, by_user)
             VALUES ($1, $2, $3, CURRENT_DATE + ($4 || ' days')::interval, $5)`,
            [
              enquiryId,
              act.channel || 'call',
              act.note || `Automated follow-up from workflow: ${wf.name}`,
              String(delayDays),
              actorUserId || null,
            ]
          );
        } else if (act.type === 'log_note' && act.body) {
          await query(
            `INSERT INTO crm_activity (enquiry_id, kind, by_user_id, outcome, body)
             VALUES ($1, 'note', $2, 'workflow_executed', $3)`,
            [enquiryId, actorUserId || null, act.body]
          );
        }
      }
    }
  }

  // =========================================================================
  // 3. DASHBOARD & FILTER OPTIONS (Screen 1)
  // =========================================================================

  async getFilterOptions(user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const scope = await this.resolveVisibilityScopeInTx(query, user);
      const ayRes = await query(`SELECT id, label, is_current FROM academic_year ORDER BY starts_on DESC, id DESC`);
      const progRes = await query(`SELECT id, code, name, level FROM program WHERE is_active = true ORDER BY code ASC`);
      const pubRes = await query(`SELECT id, name, kind, tracking_code, is_active FROM crm_publisher ORDER BY name ASC`);
      const campRes = await query(`SELECT id, name, channel, academic_year_id FROM crm_campaign ORDER BY id DESC`);
      const leadSourcesRes = await query(
        `SELECT id, code, label, sort_order, is_active, meta
         FROM lookup_value WHERE list_code = 'lead_source' ORDER BY sort_order ASC, label ASC`
      );
      const funnelRes = await query(
        `SELECT id, code, label, sort_order, is_active, meta
         FROM lookup_value WHERE list_code = 'crm_funnel_stage' ORDER BY sort_order ASC, id ASC`
      );
      const counsellorsRes = await query(
        `SELECT u.id AS user_id, e.id AS employee_id, u.username,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS full_name,
                e.employee_code, e.designation
         FROM app_user u
         JOIN person p ON p.id = u.person_id
         LEFT JOIN employee e ON e.person_id = p.id
         WHERE u.status = 'active'
         ORDER BY p.first_name ASC LIMIT 200`
      );
      const templatesRes = await query(
        `SELECT id, channel, name, body, dlt_template_id, is_approved, sender_id
         FROM message_template ORDER BY channel ASC, name ASC`
      );
      const sendersRes = await query(`SELECT id, sender_id, dlt_entity_id, status FROM sms_sender_id ORDER BY sender_id ASC`);
      const formsRes = await query(
        `SELECT id, title, purpose, status FROM form_definition
         WHERE is_active = true ORDER BY id DESC LIMIT 100`
      );

      const defaultFunnel = [
        { code: 'lead', label: 'New Lead', canonical_stage: 'lead', colour: '#1E3A5F', sort_order: 1 },
        { code: 'qualified', label: 'Counselled & Qualified', canonical_stage: 'qualified', colour: '#E3A21A', sort_order: 2 },
        { code: 'applied', label: 'Application Submitted', canonical_stage: 'applied', colour: '#2563EB', sort_order: 3 },
        { code: 'offered', label: 'Admission Offered', canonical_stage: 'offered', colour: '#7C3AED', sort_order: 4 },
        { code: 'admitted', label: 'Admitted & Enrolled', canonical_stage: 'admitted', colour: '#1F7A4D', sort_order: 5 },
        { code: 'dropped', label: 'Dropped / Lost', canonical_stage: 'dropped', colour: '#B42318', sort_order: 6 },
      ];

      return {
        roleTier: scope.roleTier,
        academicYears: ayRes.rows.map((r: any) => ({ ...r, id: String(r.id) })),
        programs: progRes.rows.map((r: any) => ({ ...r, id: String(r.id) })),
        publishers: pubRes.rows.map((r: any) => ({ ...r, id: String(r.id) })),
        campaigns: campRes.rows.map((r: any) => ({ ...r, id: String(r.id) })),
        leadSources: leadSourcesRes.rows.map((r: any) => ({ ...r, id: String(r.id) })),
        funnelStages:
          funnelRes.rows.length > 0
            ? funnelRes.rows.map((r: any) => ({
                id: String(r.id),
                code: r.code || r.meta?.canonical_stage || 'lead',
                label: r.label,
                canonical_stage: r.meta?.canonical_stage || r.code || 'lead',
                colour: r.meta?.colour || '#1E3A5F',
                sort_order: r.sort_order,
                is_active: r.is_active,
              }))
            : defaultFunnel,
        counsellors: counsellorsRes.rows.map((r: any) => ({
          ...r,
          user_id: String(r.user_id),
          employee_id: r.employee_id ? String(r.employee_id) : null,
        })),
        messageTemplates: templatesRes.rows.map((r: any) => ({ ...r, id: String(r.id) })),
        smsSenders: sendersRes.rows.map((r: any) => ({ ...r, id: String(r.id) })),
        forms: formsRes.rows.map((r: any) => ({ ...r, id: String(r.id) })),
      };
    });
  }

  async getDashboard(
    params: {
      academic_year_ids?: string;
      role_view?: string;
      drill_stage?: string;
      drill_source?: string;
    },
    user?: any
  ) {
    return this.tenantDb.execute(async ({ query }) => {
      const scope = await this.resolveVisibilityScopeInTx(query, user);
      const effectiveRoleView =
        scope.roleTier === 'admin' &&
        params.role_view &&
        ['admin', 'team_lead', 'counsellor'].includes(params.role_view)
          ? (params.role_view as 'admin' | 'team_lead' | 'counsellor')
          : scope.roleTier;

      const ayIds = (params.academic_year_ids || '')
        .split(',')
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isFinite(n) && n > 0);
      const ayFilter = ayIds.length > 0 ? ayIds : null;

      // Build lead visibility clause
      const whereParts: string[] = ['1=1'];
      const qParams: any[] = [];
      const addP = (v: any) => {
        qParams.push(v);
        return `$${qParams.length}`;
      };

      if (ayFilter) {
        const p = addP(ayFilter);
        whereParts.push(`(ae.academic_year_id = ANY(${p}::bigint[]) OR ae.academic_year_id IS NULL)`);
      }
      if (scope.employeeIds !== null) {
        if (scope.employeeIds.length === 0) {
          whereParts.push('1=0');
        } else {
          const p = addP(scope.employeeIds);
          whereParts.push(`ae.assigned_to = ANY(${p}::bigint[])`);
        }
      }

      const whereSql = whereParts.join(' AND ');

      const kpiRes = await query(
        `SELECT
           COUNT(*)::int AS total_leads,
           COUNT(*) FILTER (WHERE ae.is_verified = true)::int AS verified_leads,
           COUNT(*) FILTER (WHERE ae.duplicate_of_id IS NOT NULL)::int AS duplicate_leads,
           COUNT(*) FILTER (WHERE ae.stage = 'admitted' OR ae.status = 'registered')::int AS admitted_leads,
           COUNT(*) FILTER (WHERE ae.stage = 'offered')::int AS offered_leads,
           COUNT(*) FILTER (WHERE ae.stage = 'applied')::int AS applied_leads,
           COUNT(*) FILTER (WHERE ae.stage = 'qualified')::int AS qualified_leads,
           COALESCE(ROUND(AVG(ae.score), 1), 0) AS avg_lead_score
         FROM admission_enquiry ae
         WHERE ${whereSql}`,
        qParams
      );

      const stageRes = await query(
        `SELECT ae.stage, COUNT(*)::int AS count
         FROM admission_enquiry ae
         WHERE ${whereSql}
         GROUP BY ae.stage`,
        qParams
      );

      const sourceRes = await query(
        `SELECT COALESCE(lv.label, ae.source, 'Direct / Unspecified') AS source_label,
                COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE ae.stage = 'admitted' OR ae.status = 'registered')::int AS admitted
         FROM admission_enquiry ae
         LEFT JOIN lookup_value lv ON lv.id = ae.lead_source_id
         WHERE ${whereSql}
         GROUP BY COALESCE(lv.label, ae.source, 'Direct / Unspecified')
         ORDER BY total DESC`,
        qParams
      );

      const sysCountsRes = await query(
        `SELECT
           (SELECT COUNT(*)::int FROM crm_raw_lead WHERE status = 'new') AS pending_raw_leads,
           (SELECT COUNT(*)::int FROM crm_raw_lead) AS total_raw_leads,
           (SELECT COUNT(*)::int FROM crm_publisher WHERE is_active = true AND kind <> 'consultancy') AS active_publishers,
           (SELECT COUNT(*)::int FROM crm_publisher WHERE is_active = true AND kind IN ('consultancy', 'agent')) AS active_consultancies,
           (SELECT COUNT(*)::int FROM crm_campaign WHERE ($1::bigint[] IS NULL OR academic_year_id = ANY($1::bigint[]))) AS active_campaigns,
           (SELECT COALESCE(SUM(budget), 0)::text FROM crm_campaign WHERE ($1::bigint[] IS NULL OR academic_year_id = ANY($1::bigint[]))) AS total_campaign_budget,
           (SELECT COUNT(*)::int FROM crm_sequence WHERE is_active = true) AS active_sequences,
           (SELECT COUNT(*)::int FROM crm_sequence_enrollment WHERE stopped_at IS NULL) AS active_enrollments,
           (SELECT COUNT(*)::int FROM crm_assignment_rule WHERE is_active = true) AS active_assignment_rules,
           (SELECT COUNT(*)::int FROM crm_team) AS total_teams,
           (SELECT COUNT(*)::int FROM crm_team_member) AS total_team_members,
           (SELECT COUNT(*)::int FROM crm_activity) AS total_activities,
           (SELECT COUNT(*)::int FROM crm_call) AS total_calls,
           (SELECT COUNT(*)::int FROM crm_workflow WHERE is_active = true) AS active_workflows,
           (SELECT COUNT(*)::int FROM crm_query WHERE status = 'open') AS open_queries,
           (SELECT COUNT(*)::int FROM crm_evaluation_round) AS evaluation_rounds,
           (SELECT COUNT(*)::int FROM website_widget WHERE is_active = true AND kind IN ('crm_web_widget', 'enquiry_form')) AS active_widgets`,
        [ayFilter]
      );

      // Interactive drill-down leads for selected stage / source
      const drillClauses = [...whereParts];
      const drillParams = [...qParams];
      if (params.drill_stage && params.drill_stage !== 'all') {
        drillParams.push(params.drill_stage);
        drillClauses.push(`ae.stage = $${drillParams.length}`);
      }
      if (params.drill_source && params.drill_source !== 'all') {
        drillParams.push(params.drill_source);
        drillClauses.push(`COALESCE(ae.source, '') ILIKE $${drillParams.length}`);
      }

      const drillRes = await query(
        `SELECT ae.id, ae.applicant_name, ae.phone, ae.country_code, ae.email, ae.source,
                ae.status, ae.stage, ae.score, ae.is_verified, ae.duplicate_of_id, ae.created_at,
                pr.code AS program_code,
                TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) AS counsellor_name
         FROM admission_enquiry ae
         LEFT JOIN program pr ON pr.id = ae.program_id
         LEFT JOIN employee e ON e.id = ae.assigned_to
         LEFT JOIN person p ON p.id = e.person_id
         WHERE ${drillClauses.join(' AND ')}
         ORDER BY ae.id DESC
         LIMIT 15`,
        drillParams
      );

      // Funnel stages from lookup_value or defaults
      const funnelLookup = await query(
        `SELECT code, label, sort_order, meta
         FROM lookup_value
         WHERE list_code = 'crm_funnel_stage' AND is_active = true
         ORDER BY sort_order ASC, id ASC`
      );
      const stageCounts = new Map<string, number>();
      for (const r of stageRes.rows) {
        stageCounts.set(r.stage, Number(r.count));
      }
      const totalLeads = Number(kpiRes.rows[0]?.total_leads || 0);
      const canonicalOrder = [
        { code: 'lead', label: 'New Lead', colour: '#1E3A5F' },
        { code: 'qualified', label: 'Counselled & Qualified', colour: '#E3A21A' },
        { code: 'applied', label: 'Application Submitted', colour: '#2563EB' },
        { code: 'offered', label: 'Admission Offered', colour: '#7C3AED' },
        { code: 'admitted', label: 'Admitted & Enrolled', colour: '#1F7A4D' },
        { code: 'dropped', label: 'Dropped / Lost', colour: '#B42318' },
      ];
      const stageDefs =
        funnelLookup.rows.length > 0
          ? funnelLookup.rows.map((f: any) => ({
              code: f.meta?.canonical_stage || f.code || 'lead',
              label: f.label,
              colour: f.meta?.colour || '#1E3A5F',
            }))
          : canonicalOrder;

      const funnel = stageDefs.map((st: any) => {
        const cnt = stageCounts.get(st.code) || 0;
        return {
          stage: st.code,
          label: st.label,
          colour: st.colour,
          count: cnt,
          percentage: this.calcPct(cnt, totalLeads),
        };
      });

      const k = kpiRes.rows[0] || {};
      const sys = sysCountsRes.rows[0] || {};

      return {
        roleTier: scope.roleTier,
        activeRoleView: effectiveRoleView,
        selectedAcademicYearIds: ayIds.map(String),
        kpis: {
          total_leads: totalLeads,
          verified_leads: Number(k.verified_leads || 0),
          verified_leads_pct: this.calcPct(Number(k.verified_leads || 0), totalLeads),
          duplicate_leads: Number(k.duplicate_leads || 0),
          admitted_leads: Number(k.admitted_leads || 0),
          offered_leads: Number(k.offered_leads || 0),
          applied_leads: Number(k.applied_leads || 0),
          qualified_leads: Number(k.qualified_leads || 0),
          conversion_rate_pct: this.calcPct(Number(k.admitted_leads || 0), totalLeads),
          avg_lead_score: Number(k.avg_lead_score || 0),
          pending_raw_leads: Number(sys.pending_raw_leads || 0),
          total_raw_leads: Number(sys.total_raw_leads || 0),
          active_publishers: Number(sys.active_publishers || 0),
          active_consultancies: Number(sys.active_consultancies || 0),
          active_campaigns: Number(sys.active_campaigns || 0),
          total_campaign_budget: this.paiseToRupees(this.toPaise(sys.total_campaign_budget)),
          active_sequences: Number(sys.active_sequences || 0),
          active_enrollments: Number(sys.active_enrollments || 0),
          active_assignment_rules: Number(sys.active_assignment_rules || 0),
          total_teams: Number(sys.total_teams || 0),
          total_team_members: Number(sys.total_team_members || 0),
          total_activities: Number(sys.total_activities || 0),
          total_calls: Number(sys.total_calls || 0),
          active_workflows: Number(sys.active_workflows || 0),
          open_queries: Number(sys.open_queries || 0),
          evaluation_rounds: Number(sys.evaluation_rounds || 0),
          active_widgets: Number(sys.active_widgets || 0),
        },
        funnel,
        sourceBreakdown: sourceRes.rows.map((s: any) => ({
          source: s.source_label,
          total: Number(s.total),
          admitted: Number(s.admitted),
          conversion_pct: this.calcPct(Number(s.admitted), Number(s.total)),
        })),
        featureEnhancementSummary: [
          {
            key: 'dedup_alerts',
            title: 'Duplicate Lead Identification & Owner Alerts',
            status: 'active',
            metric: `${Number(k.duplicate_leads || 0)} duplicates linked`,
          },
          {
            key: 'meta_webhook',
            title: 'Facebook Lead Ads Auto-Sync Webhook',
            status: 'active',
            metric: `${Number(sys.total_raw_leads || 0)} raw leads captured`,
          },
          {
            key: 'priority_rules',
            title: 'Multi-Source & Multi-Program Priority Assignment',
            status: 'active',
            metric: `${Number(sys.active_assignment_rules || 0)} active rules`,
          },
          {
            key: 'drip_workflows',
            title: 'Drip Lead Marketing & Workflow Automation',
            status: 'active',
            metric: `${Number(sys.active_sequences || 0)} sequences, ${Number(sys.active_workflows || 0)} workflows`,
          },
          {
            key: 'ivr_whatsapp',
            title: 'IVR Calling & WhatsApp Business Analytics',
            status: 'active',
            metric: `${Number(sys.total_calls || 0)} calls, ${Number(sys.total_activities || 0)} activities`,
          },
          {
            key: 'multi_eval',
            title: 'Multi-Round Applicant Evaluation & Offer Letters',
            status: 'active',
            metric: `${Number(sys.evaluation_rounds || 0)} evaluation rounds`,
          },
        ],
        interactiveDrilldown: drillRes.rows.map((r: any) => ({
          ...r,
          id: String(r.id),
          duplicate_of_id: r.duplicate_of_id ? String(r.duplicate_of_id) : null,
          created_at_ist: this.formatIstDateTime(r.created_at),
        })),
      };
    });
  }

  // =========================================================================
  // 4. LEADS (admission_enquiry), FOLLOW-UPS (enquiry_followup), ACTIVITIES (crm_activity)
  // =========================================================================

  async listLeads(filters: Record<string, any>, user?: any) {
    const page = filters.page && Number(filters.page) > 0 ? Number(filters.page) : 1;
    const limit = filters.limit && Number(filters.limit) > 0 ? Math.min(Number(filters.limit), 250) : 25;
    const offset = (page - 1) * limit;

    const allowedSort: Record<string, string> = {
      created_at: 'ae.created_at',
      applicant_name: 'ae.applicant_name',
      score: 'COALESCE(ae.score, 0)',
      stage: 'ae.stage',
      status: 'ae.status',
      id: 'ae.id',
    };
    const sortCol = allowedSort[filters.sortBy || 'id'] || 'ae.id';
    const sortDir = String(filters.sortDir || 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';

    return this.tenantDb.execute(async ({ query }) => {
      const scope = await this.resolveVisibilityScopeInTx(query, user);
      const clauses: string[] = ['1=1'];
      const params: any[] = [];
      const add = (v: any) => {
        params.push(v);
        return `$${params.length}`;
      };

      if (scope.employeeIds !== null) {
        if (scope.employeeIds.length === 0) {
          clauses.push('1=0');
        } else {
          const p = add(scope.employeeIds);
          clauses.push(`ae.assigned_to = ANY(${p}::bigint[])`);
        }
      }

      if (filters.search && String(filters.search).trim()) {
        const p = add(`%${String(filters.search).trim()}%`);
        clauses.push(
          `(ae.applicant_name ILIKE ${p} OR COALESCE(ae.email::text, '') ILIKE ${p} OR COALESCE(ae.phone, '') ILIKE ${p} OR COALESCE(ae.source, '') ILIKE ${p})`
        );
      }
      if (filters.stage && filters.stage !== 'all') {
        clauses.push(`ae.stage = ${add(String(filters.stage).trim())}`);
      }
      if (filters.status && filters.status !== 'all') {
        clauses.push(`ae.status = ${add(String(filters.status).trim())}`);
      }
      if (filters.program_id && filters.program_id !== 'all') {
        clauses.push(`ae.program_id = ${add(Number(filters.program_id))}`);
      }
      if (filters.academic_year_ids) {
        const ayList = String(filters.academic_year_ids)
          .split(',')
          .map((x) => Number(x.trim()))
          .filter((n) => n > 0);
        if (ayList.length > 0) {
          clauses.push(`ae.academic_year_id = ANY(${add(ayList)}::bigint[])`);
        }
      } else if (filters.academic_year_id && filters.academic_year_id !== 'all') {
        clauses.push(`ae.academic_year_id = ${add(Number(filters.academic_year_id))}`);
      }
      if (filters.publisher_id && filters.publisher_id !== 'all') {
        clauses.push(`ae.publisher_id = ${add(Number(filters.publisher_id))}`);
      }
      if (filters.lead_source_id && filters.lead_source_id !== 'all') {
        clauses.push(`ae.lead_source_id = ${add(Number(filters.lead_source_id))}`);
      }
      if (filters.campaign_id && filters.campaign_id !== 'all') {
        clauses.push(`ae.campaign_id = ${add(Number(filters.campaign_id))}`);
      }
      if (filters.assigned_to && filters.assigned_to !== 'all') {
        clauses.push(`ae.assigned_to = ${add(Number(filters.assigned_to))}`);
      }
      if (filters.is_verified === 'true' || filters.is_verified === true) {
        clauses.push(`ae.is_verified = true`);
      } else if (filters.is_verified === 'false' || filters.is_verified === false) {
        clauses.push(`ae.is_verified = false`);
      }
      if (filters.duplicates_only === 'true' || filters.duplicates_only === true) {
        clauses.push(`ae.duplicate_of_id IS NOT NULL`);
      }

      const whereSql = clauses.join(' AND ');
      const cntRes = await query(`SELECT COUNT(*)::int AS total FROM admission_enquiry ae WHERE ${whereSql}`, params);
      const total = cntRes.rows[0]?.total || 0;

      const limP = add(limit);
      const offP = add(offset);
      const rowsRes = await query(
        `SELECT ae.*,
                pr.code AS program_code, pr.name AS program_name,
                ay.label AS academic_year_label,
                pub.name AS publisher_name,
                camp.name AS campaign_name,
                lv.label AS lead_source_label,
                u.id AS counsellor_user_id,
                TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) AS counsellor_name,
                orig.applicant_name AS duplicate_of_name,
                (SELECT COUNT(*)::int FROM crm_activity ca WHERE ca.enquiry_id = ae.id) AS activity_count,
                (SELECT COUNT(*)::int FROM enquiry_followup ef WHERE ef.enquiry_id = ae.id) AS followup_count,
                (SELECT MIN(ef.next_on) FROM enquiry_followup ef WHERE ef.enquiry_id = ae.id AND ef.next_on >= CURRENT_DATE) AS next_followup_on
         FROM admission_enquiry ae
         LEFT JOIN program pr ON pr.id = ae.program_id
         LEFT JOIN academic_year ay ON ay.id = ae.academic_year_id
         LEFT JOIN crm_publisher pub ON pub.id = ae.publisher_id
         LEFT JOIN crm_campaign camp ON camp.id = ae.campaign_id
         LEFT JOIN lookup_value lv ON lv.id = ae.lead_source_id
         LEFT JOIN employee e ON e.id = ae.assigned_to
         LEFT JOIN person p ON p.id = e.person_id
         LEFT JOIN app_user u ON u.person_id = e.person_id
         LEFT JOIN admission_enquiry orig ON orig.id = ae.duplicate_of_id
         WHERE ${whereSql}
         ORDER BY ${sortCol} ${sortDir}, ae.id DESC
         LIMIT ${limP} OFFSET ${offP}`,
        params
      );

      return {
        roleTier: scope.roleTier,
        data: rowsRes.rows.map((r: any) => ({
          ...r,
          id: String(r.id),
          program_id: r.program_id ? String(r.program_id) : null,
          academic_year_id: r.academic_year_id ? String(r.academic_year_id) : null,
          assigned_to: r.assigned_to ? String(r.assigned_to) : null,
          counsellor_user_id: r.counsellor_user_id ? String(r.counsellor_user_id) : null,
          publisher_id: r.publisher_id ? String(r.publisher_id) : null,
          campaign_id: r.campaign_id ? String(r.campaign_id) : null,
          lead_source_id: r.lead_source_id ? String(r.lead_source_id) : null,
          student_id: r.student_id ? String(r.student_id) : null,
          form_response_id: r.form_response_id ? String(r.form_response_id) : null,
          duplicate_of_id: r.duplicate_of_id ? String(r.duplicate_of_id) : null,
          created_at_ist: this.formatIstDateTime(r.created_at),
          next_followup_on_ist: this.formatIstDate(r.next_followup_on),
        })),
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      };
    });
  }

  async getLeadWithTimeline(idRaw: string, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      await this.assertCanAccessEnquiryInTx(query, user, idRaw);
      const id = Number(idRaw);

      const leadRes = await query(
        `SELECT ae.*,
                pr.code AS program_code, pr.name AS program_name,
                ay.label AS academic_year_label,
                pub.name AS publisher_name,
                camp.name AS campaign_name,
                lv.label AS lead_source_label,
                u.id AS counsellor_user_id,
                TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) AS counsellor_name,
                orig.applicant_name AS duplicate_of_name
         FROM admission_enquiry ae
         LEFT JOIN program pr ON pr.id = ae.program_id
         LEFT JOIN academic_year ay ON ay.id = ae.academic_year_id
         LEFT JOIN crm_publisher pub ON pub.id = ae.publisher_id
         LEFT JOIN crm_campaign camp ON camp.id = ae.campaign_id
         LEFT JOIN lookup_value lv ON lv.id = ae.lead_source_id
         LEFT JOIN employee e ON e.id = ae.assigned_to
         LEFT JOIN person p ON p.id = e.person_id
         LEFT JOIN app_user u ON u.person_id = e.person_id
         LEFT JOIN admission_enquiry orig ON orig.id = ae.duplicate_of_id
         WHERE ae.id = $1`,
        [id]
      );

      const actRes = await query(
        `SELECT ca.*, TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) AS actor_name
         FROM crm_activity ca
         LEFT JOIN app_user u ON u.id = ca.by_user_id
         LEFT JOIN person p ON p.id = u.person_id
         WHERE ca.enquiry_id = $1
         ORDER BY ca.occurred_at DESC, ca.id DESC`,
        [id]
      );
      const folRes = await query(
        `SELECT ef.*, TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) AS actor_name
         FROM enquiry_followup ef
         LEFT JOIN app_user u ON u.id = ef.by_user
         LEFT JOIN person p ON p.id = u.person_id
         WHERE ef.enquiry_id = $1
         ORDER BY ef.at DESC, ef.id DESC`,
        [id]
      );
      const callRes = await query(
        `SELECT cc.*, TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) AS counsellor_name
         FROM crm_call cc
         LEFT JOIN app_user u ON u.id = cc.counsellor_user_id
         LEFT JOIN person p ON p.id = u.person_id
         WHERE cc.enquiry_id = $1
         ORDER BY cc.started_at DESC, cc.id DESC`,
        [id]
      );
      const qryRes = await query(`SELECT * FROM crm_query WHERE enquiry_id = $1 ORDER BY id DESC`, [id]);
      const notifRes = await query(
        `SELECT id, user_id, title, body, sent_at, read_at
         FROM notification
         WHERE module_code = 'admission_crm'
           AND (link LIKE $1 OR body LIKE $2)
         ORDER BY id DESC LIMIT 10`,
        [`%enquiry_id=${id}%`, `%#${id}%`]
      );

      const lead = leadRes.rows[0];
      return {
        ...lead,
        id: String(lead.id),
        program_id: lead.program_id ? String(lead.program_id) : null,
        academic_year_id: lead.academic_year_id ? String(lead.academic_year_id) : null,
        assigned_to: lead.assigned_to ? String(lead.assigned_to) : null,
        counsellor_user_id: lead.counsellor_user_id ? String(lead.counsellor_user_id) : null,
        duplicate_of_id: lead.duplicate_of_id ? String(lead.duplicate_of_id) : null,
        created_at_ist: this.formatIstDateTime(lead.created_at),
        activities: actRes.rows.map((a: any) => ({
          ...a,
          id: String(a.id),
          occurred_at_ist: this.formatIstDateTime(a.occurred_at),
        })),
        followups: folRes.rows.map((f: any) => ({
          ...f,
          id: String(f.id),
          next_on_ist: this.formatIstDate(f.next_on),
          at_ist: this.formatIstDateTime(f.at),
        })),
        calls: callRes.rows.map((c: any) => ({
          ...c,
          id: String(c.id),
          started_at_ist: this.formatIstDateTime(c.started_at),
        })),
        queries: qryRes.rows.map((q: any) => ({ ...q, id: String(q.id) })),
        duplicateNotifications: notifRes.rows.map((n: any) => ({
          ...n,
          id: String(n.id),
          sent_at_ist: this.formatIstDateTime(n.sent_at),
        })),
      };
    });
  }

  async createLeadInTx(
    query: (sql: string, params?: any[]) => Promise<any>,
    dto: CreateCrmLeadDto,
    user?: any
  ) {
    const settings = await this.getCrmModuleSettingsInTx(query);
    const { phone, country_code, digits10 } = this.normalizePhoneAndCountryCode(
      dto.phone,
      dto.country_code,
      settings.default_country_code
    );
    const cleanEmail = dto.email?.trim() ? dto.email.trim().toLowerCase() : null;
    const progId = dto.program_id ? Number(dto.program_id) : null;
    let ayId = dto.academic_year_id ? Number(dto.academic_year_id) : null;
    if (!ayId) {
      const curAy = await query(`SELECT id FROM academic_year WHERE is_current = true ORDER BY id DESC LIMIT 1`);
      ayId = curAy.rows[0]?.id ? Number(curAy.rows[0].id) : null;
    }

    const leadSourceId = dto.lead_source_id ? Number(dto.lead_source_id) : null;
    const publisherId = dto.publisher_id ? Number(dto.publisher_id) : null;
    const campaignId = dto.campaign_id ? Number(dto.campaign_id) : null;
    const formResponseId = dto.form_response_id ? Number(dto.form_response_id) : null;

    // 1. Check Duplicate on phone and email
    const dupMatch = await this.detectDuplicateEnquiryInTx(query, {
      phone,
      digits10,
      email: cleanEmail,
    });
    const duplicateOfId = dupMatch ? Number(dupMatch.original.id) : null;

    // 2. Resolve assigned_to (explicit override -> counsellor_user_id -> priority assignment rules -> counsellor caller)
    let assignedEmployeeId: number | null = dto.assigned_to ? Number(dto.assigned_to) : null;
    let matchedRuleId: number | null = null;

    if (!assignedEmployeeId && dto.counsellor_user_id) {
      assignedEmployeeId = await this.resolveOrEnsureEmployeeIdForUserInTx(query, dto.counsellor_user_id);
    }
    if (!assignedEmployeeId) {
      const ruleResult = await this.assignLeadByRulesInTx(query, {
        lead_source_id: leadSourceId,
        program_id: progId,
      });
      assignedEmployeeId = ruleResult.assignedEmployeeId;
      matchedRuleId = ruleResult.matchedRuleId;
    }
    if (!assignedEmployeeId && user?.userId) {
      const scope = await this.resolveVisibilityScopeInTx(query, user);
      if (scope.roleTier === 'counsellor') {
        assignedEmployeeId = await this.resolveOrEnsureEmployeeIdForUserInTx(query, user.userId);
      }
    }

    const stage = dto.stage || 'lead';
    const status = dto.status || 'new';

    const ins = await query(
      `INSERT INTO admission_enquiry (
         form_response_id, program_id, academic_year_id, applicant_name, email, phone,
         source, status, assigned_to, campaign_id, stage, score, publisher_id,
         lead_source_id, is_verified, duplicate_of_id, country_code
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
       RETURNING *`,
      [
        formResponseId,
        progId,
        ayId,
        dto.applicant_name.trim(),
        cleanEmail,
        phone,
        dto.source?.trim() || 'website',
        status,
        assignedEmployeeId,
        campaignId,
        stage,
        dto.score ?? null,
        publisherId,
        leadSourceId,
        Boolean(dto.is_verified),
        duplicateOfId,
        country_code,
      ]
    );

    const created = ins.rows[0];
    const newId = Number(created.id);

    // 3. Notify original owner if duplicate detected
    let duplicateNotificationId: number | null = null;
    if (dupMatch && settings.duplicate_owner_in_app_alert !== false) {
      duplicateNotificationId = await this.notifyDuplicateLeadOwnerInTx(
        query,
        dupMatch.original,
        newId,
        created.applicant_name,
        dupMatch.matchedOn,
        user?.userId ? Number(user.userId) : null
      );
    }

    // 4. Auto-enroll in active drip sequences for initial stage & trigger workflows
    await this.autoEnrollDripSequencesForStageInTx(query, newId, stage);
    await this.triggerWorkflowsForEnquiryInTx(
      query,
      'lead_created',
      newId,
      user?.userId ? Number(user.userId) : null
    );

    const refreshed = await query(`SELECT * FROM admission_enquiry WHERE id = $1`, [newId]);
    const row = refreshed.rows[0];

    return {
      ...row,
      id: String(row.id),
      assigned_to: row.assigned_to ? String(row.assigned_to) : null,
      duplicate_of_id: row.duplicate_of_id ? String(row.duplicate_of_id) : null,
      matched_assignment_rule_id: matchedRuleId ? String(matchedRuleId) : null,
      duplicate_notification_id: duplicateNotificationId ? String(duplicateNotificationId) : null,
      duplicate_matched_on: dupMatch?.matchedOn || null,
      created_at_ist: this.formatIstDateTime(row.created_at),
    };
  }

  async createLead(dto: CreateCrmLeadDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => this.createLeadInTx(query, dto, user));
  }

  async updateLead(idRaw: string, dto: UpdateCrmLeadDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const existing = await this.assertCanAccessEnquiryInTx(query, user, idRaw);
      const id = Number(existing.id);
      const settings = await this.getCrmModuleSettingsInTx(query);

      let nextPhone = existing.phone;
      let nextCc = existing.country_code || settings.default_country_code;
      if (dto.phone !== undefined || dto.country_code !== undefined) {
        const norm = this.normalizePhoneAndCountryCode(
          dto.phone !== undefined ? dto.phone : existing.phone,
          dto.country_code !== undefined ? dto.country_code : existing.country_code,
          settings.default_country_code
        );
        nextPhone = norm.phone;
        nextCc = norm.country_code;
      }

      let nextAssigned = existing.assigned_to;
      if (dto.assigned_to !== undefined) {
        nextAssigned = dto.assigned_to ? Number(dto.assigned_to) : null;
      } else if (dto.counsellor_user_id !== undefined) {
        nextAssigned = dto.counsellor_user_id
          ? await this.resolveOrEnsureEmployeeIdForUserInTx(query, dto.counsellor_user_id)
          : null;
      }

      const nextStage = dto.stage ?? existing.stage;
      const upd = await query(
        `UPDATE admission_enquiry
         SET applicant_name = COALESCE($1, applicant_name),
             email = $2,
             phone = $3,
             country_code = $4,
             source = COALESCE($5, source),
             program_id = $6,
             academic_year_id = $7,
             campaign_id = $8,
             publisher_id = $9,
             lead_source_id = $10,
             assigned_to = $11,
             status = COALESCE($12, status),
             stage = $13,
             score = $14,
             is_verified = COALESCE($15, is_verified)
         WHERE id = $16
         RETURNING *`,
        [
          dto.applicant_name?.trim() || null,
          dto.email !== undefined ? (dto.email?.trim() ? dto.email.trim().toLowerCase() : null) : existing.email,
          nextPhone,
          nextCc,
          dto.source?.trim() || null,
          dto.program_id !== undefined ? (dto.program_id ? Number(dto.program_id) : null) : existing.program_id,
          dto.academic_year_id !== undefined
            ? dto.academic_year_id
              ? Number(dto.academic_year_id)
              : null
            : existing.academic_year_id,
          dto.campaign_id !== undefined ? (dto.campaign_id ? Number(dto.campaign_id) : null) : existing.campaign_id,
          dto.publisher_id !== undefined ? (dto.publisher_id ? Number(dto.publisher_id) : null) : existing.publisher_id,
          dto.lead_source_id !== undefined
            ? dto.lead_source_id
              ? Number(dto.lead_source_id)
              : null
            : existing.lead_source_id,
          nextAssigned,
          dto.status || null,
          nextStage,
          dto.score !== undefined ? dto.score : existing.score,
          dto.is_verified !== undefined ? dto.is_verified : null,
          id,
        ]
      );

      if (nextStage !== existing.stage) {
        await this.autoEnrollDripSequencesForStageInTx(query, id, nextStage);
        await this.triggerWorkflowsForEnquiryInTx(
          query,
          'stage_changed',
          id,
          user?.userId ? Number(user.userId) : null
        );
      }

      const row = upd.rows[0];
      return {
        ...row,
        id: String(row.id),
        assigned_to: row.assigned_to ? String(row.assigned_to) : null,
        duplicate_of_id: row.duplicate_of_id ? String(row.duplicate_of_id) : null,
        created_at_ist: this.formatIstDateTime(row.created_at),
      };
    });
  }

  async deleteLead(idRaw: string, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const existing = await this.assertCanAccessEnquiryInTx(query, user, idRaw);
      const id = Number(existing.id);

      // Clean dependent pointers without ON DELETE CASCADE
      await query(`UPDATE crm_raw_lead SET duplicate_of_enquiry_id = NULL WHERE duplicate_of_enquiry_id = $1`, [id]);
      await query(`UPDATE crm_raw_lead SET converted_enquiry_id = NULL WHERE converted_enquiry_id = $1`, [id]);
      await query(`UPDATE admission_enquiry SET duplicate_of_id = NULL WHERE duplicate_of_id = $1`, [id]);
      await query(`DELETE FROM crm_query WHERE enquiry_id = $1`, [id]);
      await query(`DELETE FROM crm_call WHERE enquiry_id = $1`, [id]);
      await query(`DELETE FROM admission_offer WHERE enquiry_id = $1`, [id]);
      await query(`DELETE FROM merit_list_entry WHERE enquiry_id = $1`, [id]);
      await query(`DELETE FROM admission_enquiry WHERE id = $1`, [id]);
      return { deleted: true, id: String(id) };
    });
  }

  getLeadImportTemplate(): string {
    return [
      'applicant_name,phone,country_code,email,source,stage,score',
      'Vikramaditya Deshmukh,9845099101,+91,vikram.deshmukh@example.in,website,lead,75',
      'Nandini Iyer,9845099102,,nandini.iyer@example.in,fair,qualified,88',
    ].join('\n');
  }

  async importLeads(dto: ImportCrmLeadsDto, user?: any) {
    const parsed = this.parseCsvRows(dto.csv);
    if (parsed.length === 0) {
      throw new HttpException(
        { title: 'Empty Import CSV', code: 'EMPTY_IMPORT_CSV', message: 'CSV contains no data rows' },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      const errors: Array<{ row: number; message: string }> = [];
      const importedIds: string[] = [];

      for (let i = 0; i < parsed.length; i++) {
        const r = parsed[i];
        const rowNo = i + 2;
        if (!r.applicant_name || !r.applicant_name.trim()) {
          errors.push({ row: rowNo, message: 'applicant_name is required' });
          continue;
        }
        if (r.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email.trim())) {
          errors.push({ row: rowNo, message: `Invalid email '${r.email}'` });
          continue;
        }
        if (!r.phone && !r.email) {
          errors.push({ row: rowNo, message: 'At least one of phone or email is required' });
          continue;
        }

        const created = await this.createLeadInTx(
          query,
          {
            applicant_name: r.applicant_name,
            phone: r.phone || undefined,
            country_code: r.country_code || undefined,
            email: r.email || undefined,
            source: r.source || 'import',
            stage: ['lead', 'qualified', 'applied', 'offered', 'admitted', 'dropped'].includes(r.stage)
              ? r.stage
              : 'lead',
            score: r.score && Number.isFinite(Number(r.score)) ? Number(r.score) : undefined,
            academic_year_id: dto.academic_year_id,
            program_id: dto.program_id,
          },
          user
        );
        importedIds.push(created.id);
      }

      const jobId = await this.recordImportJobInTx(
        query,
        'admission_enquiry',
        dto.csv,
        parsed.length,
        importedIds.length,
        errors.length,
        errors,
        user?.userId
      );

      const errorCsv =
        errors.length > 0
          ? ['row,error_message', ...errors.map((e) => `${e.row},${this.escapeCsv(e.message)}`)].join('\n')
          : null;

      return {
        import_job_id: jobId,
        total_rows: parsed.length,
        ok_rows: importedIds.length,
        error_rows: errors.length,
        errors,
        error_csv: errorCsv,
        imported_ids: importedIds,
      };
    });
  }

  async exportLeads(filters: Record<string, any>, user?: any) {
    const listing = await this.listLeads({ ...filters, page: 1, limit: 250 }, user);
    const lines = [
      'id,applicant_name,country_code,phone,email,source,program_code,stage,status,score,is_verified,duplicate_of_id,counsellor_name,created_at_ist',
    ];
    for (const r of listing.data) {
      lines.push(
        [
          r.id,
          r.applicant_name,
          r.country_code || '+91',
          r.phone || '',
          r.email || '',
          r.source || '',
          r.program_code || '',
          r.stage,
          r.status,
          r.score ?? '',
          r.is_verified ? 'Yes' : 'No',
          r.duplicate_of_id || '',
          r.counsellor_name || '',
          r.created_at_ist || '',
        ]
          .map((v) => this.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    const { jobId } = await this.tenantDb.execute(async ({ query }) =>
      this.recordExportJobInTx(query, 'crm_leads_export', 'csv', filters, Buffer.from(csv, 'utf8'), user?.userId)
    );
    return { export_job_id: jobId, rowCount: listing.data.length, csv };
  }

  // Follow-ups (enquiry_followup)
  async listFollowups(filters: Record<string, any>, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const scope = await this.resolveVisibilityScopeInTx(query, user);
      const clauses: string[] = ['1=1'];
      const params: any[] = [];
      const add = (v: any) => {
        params.push(v);
        return `$${params.length}`;
      };
      if (scope.employeeIds !== null) {
        if (scope.employeeIds.length === 0) clauses.push('1=0');
        else clauses.push(`ae.assigned_to = ANY(${add(scope.employeeIds)}::bigint[])`);
      }
      if (filters.enquiry_id) {
        clauses.push(`ef.enquiry_id = ${add(Number(filters.enquiry_id))}`);
      }
      if (filters.channel && filters.channel !== 'all') {
        clauses.push(`ef.channel = ${add(String(filters.channel))}`);
      }

      const res = await query(
        `SELECT ef.*, ae.applicant_name, ae.phone,
                TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) AS actor_name
         FROM enquiry_followup ef
         JOIN admission_enquiry ae ON ae.id = ef.enquiry_id
         LEFT JOIN app_user u ON u.id = ef.by_user
         LEFT JOIN person p ON p.id = u.person_id
         WHERE ${clauses.join(' AND ')}
         ORDER BY COALESCE(ef.next_on, CURRENT_DATE) ASC, ef.id DESC
         LIMIT 200`,
        params
      );
      return {
        data: res.rows.map((r: any) => ({
          ...r,
          id: String(r.id),
          enquiry_id: String(r.enquiry_id),
          next_on_ist: this.formatIstDate(r.next_on),
          at_ist: this.formatIstDateTime(r.at),
        })),
        total: res.rows.length,
      };
    });
  }

  async createFollowup(dto: CreateEnquiryFollowupDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      await this.assertCanAccessEnquiryInTx(query, user, dto.enquiry_id);
      const ins = await query(
        `INSERT INTO enquiry_followup (enquiry_id, channel, note, next_on, by_user)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [
          Number(dto.enquiry_id),
          dto.channel || 'call',
          dto.note?.trim() || null,
          dto.next_on || null,
          user?.userId ? Number(user.userId) : null,
        ]
      );
      const r = ins.rows[0];
      return {
        ...r,
        id: String(r.id),
        enquiry_id: String(r.enquiry_id),
        next_on_ist: this.formatIstDate(r.next_on),
        at_ist: this.formatIstDateTime(r.at),
      };
    });
  }

  async updateFollowup(idRaw: string, dto: UpdateEnquiryFollowupDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const fRes = await query(`SELECT * FROM enquiry_followup WHERE id = $1`, [Number(idRaw)]);
      if (fRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Follow-up Not Found', code: 'FOLLOWUP_NOT_FOUND', message: 'Follow-up not found' },
          HttpStatus.NOT_FOUND
        );
      }
      await this.assertCanAccessEnquiryInTx(query, user, fRes.rows[0].enquiry_id);
      const upd = await query(
        `UPDATE enquiry_followup
         SET channel = COALESCE($1, channel),
             note = COALESCE($2, note),
             next_on = $3
         WHERE id = $4
         RETURNING *`,
        [
          dto.channel || null,
          dto.note !== undefined ? dto.note : null,
          dto.next_on !== undefined ? dto.next_on : fRes.rows[0].next_on,
          Number(idRaw),
        ]
      );
      return { ...upd.rows[0], id: String(upd.rows[0].id) };
    });
  }

  async deleteFollowup(idRaw: string, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const fRes = await query(`SELECT * FROM enquiry_followup WHERE id = $1`, [Number(idRaw)]);
      if (fRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Follow-up Not Found', code: 'FOLLOWUP_NOT_FOUND', message: 'Follow-up not found' },
          HttpStatus.NOT_FOUND
        );
      }
      await this.assertCanAccessEnquiryInTx(query, user, fRes.rows[0].enquiry_id);
      await query(`DELETE FROM enquiry_followup WHERE id = $1`, [Number(idRaw)]);
      return { deleted: true, id: String(idRaw) };
    });
  }

  // Activities (crm_activity)
  async listActivities(filters: Record<string, any>, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const scope = await this.resolveVisibilityScopeInTx(query, user);
      const clauses: string[] = ['1=1'];
      const params: any[] = [];
      const add = (v: any) => {
        params.push(v);
        return `$${params.length}`;
      };
      if (scope.employeeIds !== null) {
        if (scope.employeeIds.length === 0) clauses.push('1=0');
        else clauses.push(`ae.assigned_to = ANY(${add(scope.employeeIds)}::bigint[])`);
      }
      if (filters.enquiry_id) {
        clauses.push(`ca.enquiry_id = ${add(Number(filters.enquiry_id))}`);
      }
      if (filters.kind && filters.kind !== 'all') {
        clauses.push(`ca.kind = ${add(String(filters.kind))}`);
      }

      const res = await query(
        `SELECT ca.*, ae.applicant_name,
                TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) AS actor_name
         FROM crm_activity ca
         JOIN admission_enquiry ae ON ae.id = ca.enquiry_id
         LEFT JOIN app_user u ON u.id = ca.by_user_id
         LEFT JOIN person p ON p.id = u.person_id
         WHERE ${clauses.join(' AND ')}
         ORDER BY ca.occurred_at DESC, ca.id DESC
         LIMIT 250`,
        params
      );
      return {
        data: res.rows.map((r: any) => ({
          ...r,
          id: String(r.id),
          enquiry_id: String(r.enquiry_id),
          occurred_at_ist: this.formatIstDateTime(r.occurred_at),
        })),
        total: res.rows.length,
      };
    });
  }

  async createActivity(dto: CreateCrmActivityDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      await this.assertCanAccessEnquiryInTx(query, user, dto.enquiry_id);
      const ins = await query(
        `INSERT INTO crm_activity (enquiry_id, kind, by_user_id, duration_s, recording_file_id, outcome, body)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [
          Number(dto.enquiry_id),
          dto.kind,
          user?.userId ? Number(user.userId) : null,
          dto.duration_s ?? null,
          dto.recording_file_id ? Number(dto.recording_file_id) : null,
          dto.outcome?.trim() || null,
          dto.body?.trim() || null,
        ]
      );
      const r = ins.rows[0];
      return {
        ...r,
        id: String(r.id),
        enquiry_id: String(r.enquiry_id),
        occurred_at_ist: this.formatIstDateTime(r.occurred_at),
      };
    });
  }

  async updateActivity(idRaw: string, dto: UpdateCrmActivityDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const aRes = await query(`SELECT * FROM crm_activity WHERE id = $1`, [Number(idRaw)]);
      if (aRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Activity Not Found', code: 'ACTIVITY_NOT_FOUND', message: 'Activity not found' },
          HttpStatus.NOT_FOUND
        );
      }
      await this.assertCanAccessEnquiryInTx(query, user, aRes.rows[0].enquiry_id);
      const upd = await query(
        `UPDATE crm_activity
         SET kind = COALESCE($1, kind),
             duration_s = COALESCE($2, duration_s),
             outcome = COALESCE($3, outcome),
             body = COALESCE($4, body)
         WHERE id = $5
         RETURNING *`,
        [dto.kind || null, dto.duration_s ?? null, dto.outcome ?? null, dto.body ?? null, Number(idRaw)]
      );
      return { ...upd.rows[0], id: String(upd.rows[0].id) };
    });
  }

  async deleteActivity(idRaw: string, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const aRes = await query(`SELECT * FROM crm_activity WHERE id = $1`, [Number(idRaw)]);
      if (aRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Activity Not Found', code: 'ACTIVITY_NOT_FOUND', message: 'Activity not found' },
          HttpStatus.NOT_FOUND
        );
      }
      await this.assertCanAccessEnquiryInTx(query, user, aRes.rows[0].enquiry_id);
      await query(`DELETE FROM crm_activity WHERE id = $1`, [Number(idRaw)]);
      return { deleted: true, id: String(idRaw) };
    });
  }

  // =========================================================================
  // 5. RAW LEADS (crm_raw_lead), BULK IMPORT, BULK CONVERSION & META WEBHOOK
  // =========================================================================

  async listRawLeads(filters: Record<string, any>) {
    const page = filters.page && Number(filters.page) > 0 ? Number(filters.page) : 1;
    const limit = filters.limit && Number(filters.limit) > 0 ? Math.min(Number(filters.limit), 250) : 25;
    const offset = (page - 1) * limit;

    return this.tenantDb.execute(async ({ query }) => {
      const clauses: string[] = ['1=1'];
      const params: any[] = [];
      const add = (v: any) => {
        params.push(v);
        return `$${params.length}`;
      };

      if (filters.search && String(filters.search).trim()) {
        const p = add(`%${String(filters.search).trim()}%`);
        clauses.push(
          `(COALESCE(rl.phone, '') ILIKE ${p} OR COALESCE(rl.email::text, '') ILIKE ${p} OR rl.source ILIKE ${p} OR rl.payload::text ILIKE ${p})`
        );
      }
      if (filters.status && filters.status !== 'all') {
        clauses.push(`rl.status = ${add(String(filters.status))}`);
      }
      if (filters.source && filters.source !== 'all') {
        clauses.push(`rl.source = ${add(String(filters.source))}`);
      }
      if (filters.publisher_id && filters.publisher_id !== 'all') {
        clauses.push(`rl.publisher_id = ${add(Number(filters.publisher_id))}`);
      }

      const whereSql = clauses.join(' AND ');
      const cntRes = await query(`SELECT COUNT(*)::int AS total FROM crm_raw_lead rl WHERE ${whereSql}`, params);
      const total = cntRes.rows[0]?.total || 0;

      const limP = add(limit);
      const offP = add(offset);
      const rowsRes = await query(
        `SELECT rl.*,
                pub.name AS publisher_name,
                dup.applicant_name AS duplicate_enquiry_name,
                conv.applicant_name AS converted_enquiry_name
         FROM crm_raw_lead rl
         LEFT JOIN crm_publisher pub ON pub.id = rl.publisher_id
         LEFT JOIN admission_enquiry dup ON dup.id = rl.duplicate_of_enquiry_id
         LEFT JOIN admission_enquiry conv ON conv.id = rl.converted_enquiry_id
         WHERE ${whereSql}
         ORDER BY rl.id DESC
         LIMIT ${limP} OFFSET ${offP}`,
        params
      );

      const importJobsRes = await query(
        `SELECT id, entity, status, total_rows, ok_rows, error_rows, errors, created_at, finished_at
         FROM import_job
         WHERE module_code = 'admission_crm'
         ORDER BY id DESC LIMIT 15`
      );

      return {
        data: rowsRes.rows.map((r: any) => ({
          ...r,
          id: String(r.id),
          publisher_id: r.publisher_id ? String(r.publisher_id) : null,
          duplicate_of_enquiry_id: r.duplicate_of_enquiry_id ? String(r.duplicate_of_enquiry_id) : null,
          converted_enquiry_id: r.converted_enquiry_id ? String(r.converted_enquiry_id) : null,
          import_job_id: r.import_job_id ? String(r.import_job_id) : null,
          applicant_name: r.payload?.applicant_name || r.payload?.full_name || r.payload?.name || 'Prospect',
          received_at_ist: this.formatIstDateTime(r.received_at),
        })),
        importJobs: importJobsRes.rows.map((j: any) => ({
          ...j,
          id: String(j.id),
          created_at_ist: this.formatIstDateTime(j.created_at),
        })),
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      };
    });
  }

  async getRawLead(idRaw: string) {
    const id = Number(idRaw);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException(
        { title: 'Raw Lead Not Found', code: 'RAW_LEAD_NOT_FOUND', message: `Raw lead '${idRaw}' not found` },
        HttpStatus.NOT_FOUND
      );
    }
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`SELECT * FROM crm_raw_lead WHERE id = $1`, [id]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Raw Lead Not Found', code: 'RAW_LEAD_NOT_FOUND', message: `Raw lead '${idRaw}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return { ...res.rows[0], id: String(res.rows[0].id) };
    });
  }

  async createRawLead(dto: CreateCrmRawLeadDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const settings = await this.getCrmModuleSettingsInTx(query);
      const norm = this.normalizePhoneAndCountryCode(dto.phone, undefined, settings.default_country_code);
      const cleanEmail = dto.email?.trim() ? dto.email.trim().toLowerCase() : null;
      const dup = await this.detectDuplicateEnquiryInTx(query, {
        phone: norm.phone,
        digits10: norm.digits10,
        email: cleanEmail,
      });

      const ins = await query(
        `INSERT INTO crm_raw_lead (
           source, publisher_id, payload, phone, email, duplicate_of_enquiry_id, status
         )
         VALUES ($1, $2, $3::jsonb, $4, $5, $6, $7)
         RETURNING *`,
        [
          dto.source.trim(),
          dto.publisher_id ? Number(dto.publisher_id) : null,
          JSON.stringify(dto.payload || {}),
          norm.phone,
          cleanEmail,
          dup ? Number(dup.original.id) : null,
          dup ? 'duplicate' : 'new',
        ]
      );
      return {
        ...ins.rows[0],
        id: String(ins.rows[0].id),
        duplicate_of_enquiry_id: ins.rows[0].duplicate_of_enquiry_id
          ? String(ins.rows[0].duplicate_of_enquiry_id)
          : null,
      };
    });
  }

  async updateRawLead(idRaw: string, dto: UpdateCrmRawLeadDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(`SELECT * FROM crm_raw_lead WHERE id = $1`, [Number(idRaw)]);
      if (curRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Raw Lead Not Found', code: 'RAW_LEAD_NOT_FOUND', message: 'Raw lead not found' },
          HttpStatus.NOT_FOUND
        );
      }
      const cur = curRes.rows[0];
      const upd = await query(
        `UPDATE crm_raw_lead
         SET source = COALESCE($1, source),
             publisher_id = $2,
             phone = COALESCE($3, phone),
             email = COALESCE($4, email),
             status = COALESCE($5, status),
             payload = COALESCE($6::jsonb, payload)
         WHERE id = $7
         RETURNING *`,
        [
          dto.source || null,
          dto.publisher_id !== undefined ? (dto.publisher_id ? Number(dto.publisher_id) : null) : cur.publisher_id,
          dto.phone || null,
          dto.email ? dto.email.trim().toLowerCase() : null,
          dto.status || null,
          dto.payload ? JSON.stringify(dto.payload) : null,
          Number(idRaw),
        ]
      );
      return { ...upd.rows[0], id: String(upd.rows[0].id) };
    });
  }

  async deleteRawLead(idRaw: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(`DELETE FROM crm_raw_lead WHERE id = $1 RETURNING id`, [Number(idRaw)]);
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Raw Lead Not Found', code: 'RAW_LEAD_NOT_FOUND', message: 'Raw lead not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: String(idRaw) };
    });
  }

  getRawLeadImportTemplate(): string {
    return [
      'applicant_name,phone,email,source,city,program_code,utm_campaign',
      'Siddharth Nair,9845122301,siddharth.nair@example.in,education_fair,Bengaluru,BTECH-CSE,cet_2026',
      'Priya Sharma,9845122302,priya.sharma@example.in,publisher_portal,Pune,BTECH-CSE,ug_counseling',
    ].join('\n');
  }

  async importRawLeads(dto: ImportCrmRawLeadsDto, user?: any) {
    const rows = this.parseCsvRows(dto.csv);
    if (rows.length === 0) {
      throw new HttpException(
        { title: 'Empty Import CSV', code: 'EMPTY_IMPORT_CSV', message: 'Raw lead CSV contains no rows' },
        HttpStatus.BAD_REQUEST
      );
    }

    const dupHandling = dto.duplicate_handling || 'flag';
    return this.tenantDb.execute(async ({ query }) => {
      const settings = await this.getCrmModuleSettingsInTx(query);
      const errors: Array<{ row: number; message: string }> = [];
      const createdIds: string[] = [];
      let duplicateCount = 0;

      // Create import_job upfront so crm_raw_lead.import_job_id links to it
      const uid = user?.userId ? Number(user.userId) : null;
      const buf = Buffer.from(dto.csv, 'utf8');
      const fileRes = await query(
        `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
         VALUES ($1, 'crm_raw_leads_import.csv', 'text/csv', $2, $3)
         RETURNING id`,
        [`admission_crm/imports/crm_raw_lead_${Date.now()}.csv`, buf.byteLength, uid]
      );
      const jobIns = await query(
        `INSERT INTO import_job (module_code, entity, file_id, mode, status, total_rows, created_by)
         VALUES ('admission_crm', 'crm_raw_lead', $1, 'insert', 'running', $2, $3)
         RETURNING id`,
        [fileRes.rows[0].id, rows.length, uid]
      );
      const jobId = Number(jobIns.rows[0].id);

      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const rowNo = i + 2;
        const rawPhone = (r.phone || '').trim();
        const rawEmail = (r.email || '').trim().toLowerCase();

        if (!rawPhone && !rawEmail) {
          errors.push({ row: rowNo, message: 'Either phone or email is required' });
          continue;
        }
        if (rawEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
          errors.push({ row: rowNo, message: `Invalid email address '${rawEmail}'` });
          continue;
        }
        const digitsCheck = rawPhone.replace(/\D/g, '');
        if (rawPhone && digitsCheck.length < 7) {
          errors.push({ row: rowNo, message: `Invalid phone number '${rawPhone}'` });
          continue;
        }

        const norm = this.normalizePhoneAndCountryCode(rawPhone, r.country_code, settings.default_country_code);
        const dupEnq = await this.detectDuplicateEnquiryInTx(query, {
          phone: norm.phone,
          digits10: norm.digits10,
          email: rawEmail || null,
        });

        // Also check duplicate inside crm_raw_lead
        const dupRawRes = await query(
          `SELECT id, duplicate_of_enquiry_id FROM crm_raw_lead
           WHERE ($1::text IS NOT NULL AND email IS NOT NULL AND LOWER(email::text) = $1)
              OR ($2::text IS NOT NULL AND phone IS NOT NULL AND phone = $2)
           ORDER BY id ASC LIMIT 1`,
          [rawEmail || null, norm.phone]
        );
        const isDuplicate = Boolean(dupEnq || dupRawRes.rows.length > 0);
        if (isDuplicate) duplicateCount++;

        if (isDuplicate && dupHandling === 'skip') {
          errors.push({ row: rowNo, message: 'Skipped duplicate raw lead matching existing phone/email' });
          continue;
        }

        if (dupRawRes.rows.length > 0 && dupHandling === 'update_payload') {
          const upd = await query(
            `UPDATE crm_raw_lead
             SET payload = COALESCE(payload, '{}'::jsonb) || $1::jsonb,
                 import_job_id = $2
             WHERE id = $3
             RETURNING id`,
            [JSON.stringify(r), jobId, dupRawRes.rows[0].id]
          );
          createdIds.push(String(upd.rows[0].id));
          continue;
        }

        const ins = await query(
          `INSERT INTO crm_raw_lead (
             source, publisher_id, payload, phone, email, duplicate_of_enquiry_id, status, import_job_id
           )
           VALUES ($1, $2, $3::jsonb, $4, $5, $6, $7, $8)
           RETURNING id`,
          [
            r.source || dto.source || 'import',
            dto.publisher_id ? Number(dto.publisher_id) : null,
            JSON.stringify(r),
            norm.phone,
            rawEmail || null,
            dupEnq ? Number(dupEnq.original.id) : null,
            isDuplicate ? 'duplicate' : 'new',
            jobId,
          ]
        );
        createdIds.push(String(ins.rows[0].id));
      }

      await query(
        `UPDATE import_job
         SET status = $1, ok_rows = $2, error_rows = $3, errors = $4::jsonb, finished_at = now()
         WHERE id = $5`,
        [
          errors.length > 0 && createdIds.length === 0 ? 'failed' : 'done',
          createdIds.length,
          errors.length,
          JSON.stringify(errors),
          jobId,
        ]
      );

      const errorCsv =
        errors.length > 0
          ? ['row,error_message', ...errors.map((e) => `${e.row},${this.escapeCsv(e.message)}`)].join('\n')
          : null;

      return {
        import_job_id: String(jobId),
        total_rows: rows.length,
        ok_rows: createdIds.length,
        duplicate_rows: duplicateCount,
        error_rows: errors.length,
        errors,
        error_csv: errorCsv,
        raw_lead_ids: createdIds,
      };
    });
  }

  async bulkConvertRawLeads(dto: BulkConvertRawLeadsDto, user?: any) {
    const ids = (dto.raw_lead_ids || []).map(Number).filter((n) => Number.isFinite(n) && n > 0);
    if (ids.length === 0) {
      throw new HttpException(
        { title: 'No Raw Leads Selected', code: 'RAW_LEADS_REQUIRED', message: 'Select at least one raw lead to convert' },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      const rawRes = await query(
        `SELECT * FROM crm_raw_lead WHERE id = ANY($1::bigint[]) ORDER BY id ASC`,
        [ids]
      );
      const converted: Array<{ raw_lead_id: string; enquiry_id: string; duplicate_of_id: string | null }> = [];
      const skipped: Array<{ raw_lead_id: string; reason: string }> = [];

      for (const rl of rawRes.rows) {
        if (rl.status === 'converted' && rl.converted_enquiry_id) {
          skipped.push({ raw_lead_id: String(rl.id), reason: 'Already converted' });
          continue;
        }
        if (rl.status === 'discarded') {
          skipped.push({ raw_lead_id: String(rl.id), reason: 'Raw lead is discarded' });
          continue;
        }
        if (rl.status === 'duplicate' && dto.include_duplicates === false) {
          skipped.push({ raw_lead_id: String(rl.id), reason: 'Skipped duplicate raw lead' });
          continue;
        }

        const payload = rl.payload || {};
        const applicantName =
          payload.applicant_name || payload.full_name || payload.name || rl.email || rl.phone || `Applicant #${rl.id}`;

        let progId = dto.program_id ? Number(dto.program_id) : null;
        if (!progId && payload.program_code) {
          const pRes = await query(`SELECT id FROM program WHERE UPPER(code) = UPPER($1) LIMIT 1`, [
            String(payload.program_code).trim(),
          ]);
          progId = pRes.rows[0]?.id ? Number(pRes.rows[0].id) : null;
        }

        const createdLead = await this.createLeadInTx(
          query,
          {
            applicant_name: String(applicantName),
            phone: rl.phone || payload.phone || undefined,
            country_code: payload.country_code || undefined,
            email: rl.email || payload.email || undefined,
            source: rl.source || 'raw_lead_conversion',
            publisher_id: rl.publisher_id || undefined,
            academic_year_id: dto.academic_year_id,
            program_id: progId || undefined,
            lead_source_id: dto.lead_source_id,
            campaign_id: dto.campaign_id,
          },
          user
        );

        await query(
          `UPDATE crm_raw_lead
           SET status = 'converted',
               converted_enquiry_id = $1,
               duplicate_of_enquiry_id = COALESCE(duplicate_of_enquiry_id, $2)
           WHERE id = $3`,
          [
            Number(createdLead.id),
            createdLead.duplicate_of_id ? Number(createdLead.duplicate_of_id) : null,
            rl.id,
          ]
        );

        converted.push({
          raw_lead_id: String(rl.id),
          enquiry_id: createdLead.id,
          duplicate_of_id: createdLead.duplicate_of_id,
        });
      }

      return {
        converted_count: converted.length,
        skipped_count: skipped.length,
        converted,
        skipped,
      };
    });
  }

  async exportRawLeads(filters: Record<string, any>, user?: any) {
    const listing = await this.listRawLeads({ ...filters, page: 1, limit: 250 });
    const lines = ['id,applicant_name,source,publisher_name,phone,email,status,duplicate_of_enquiry_id,converted_enquiry_id,received_at_ist'];
    for (const r of listing.data) {
      lines.push(
        [
          r.id,
          r.applicant_name,
          r.source,
          r.publisher_name || '',
          r.phone || '',
          r.email || '',
          r.status,
          r.duplicate_of_enquiry_id || '',
          r.converted_enquiry_id || '',
          r.received_at_ist || '',
        ]
          .map((v) => this.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    const { jobId } = await this.tenantDb.execute(async ({ query }) =>
      this.recordExportJobInTx(query, 'crm_raw_leads_export', 'csv', filters, Buffer.from(csv, 'utf8'), user?.userId)
    );
    return { export_job_id: jobId, rowCount: listing.data.length, csv };
  }

  /**
   * Business Rule 3: Facebook lead ads arrive through a verified webhook into crm_raw_lead.
   */
  async verifyMetaWebhookChallenge(mode?: string, verifyToken?: string, challenge?: string): Promise<string> {
    return this.tenantDb.execute(async ({ query }) => {
      const settings = await this.getCrmModuleSettingsInTx(query);
      if (mode !== 'subscribe' || !verifyToken || verifyToken !== settings.meta_verify_token) {
        throw new HttpException(
          {
            title: 'Invalid Meta Webhook Verify Token',
            code: 'INVALID_WEBHOOK_VERIFY_TOKEN',
            message: 'Meta Lead Ads hub.verify_token verification failed.',
          },
          HttpStatus.FORBIDDEN
        );
      }
      return challenge || 'verified';
    });
  }

  async handleMetaLeadAdsWebhook(payload: Record<string, any>, signatureHeader?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const settings = await this.getCrmModuleSettingsInTx(query);
      const secret = settings.meta_app_secret_ref || 'meta_webhook_secret_2026';

      if (!signatureHeader || !signatureHeader.startsWith('sha256=')) {
        throw new HttpException(
          {
            title: 'Missing Meta Webhook Signature',
            code: 'INVALID_META_WEBHOOK_SIGNATURE',
            message: 'X-Hub-Signature-256 header is required for Facebook Lead Ads webhook.',
          },
          HttpStatus.UNAUTHORIZED
        );
      }

      const rawJson = JSON.stringify(payload || {});
      const expectedSig = `sha256=${crypto.createHmac('sha256', secret).update(rawJson).digest('hex')}`;
      const providedBuf = Buffer.from(signatureHeader, 'utf8');
      const expectedBuf = Buffer.from(expectedSig, 'utf8');
      if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
        throw new HttpException(
          {
            title: 'Invalid Meta Webhook Signature',
            code: 'INVALID_META_WEBHOOK_SIGNATURE',
            message: 'HMAC-SHA256 signature check failed for Facebook Lead Ads webhook.',
          },
          HttpStatus.UNAUTHORIZED
        );
      }

      // Extract lead entries from Meta format: entry[].changes[].value
      const entries = Array.isArray(payload?.entry) ? payload.entry : [];
      const extractedLeads: Array<Record<string, any>> = [];

      for (const ent of entries) {
        const changes = Array.isArray(ent?.changes) ? ent.changes : [];
        for (const ch of changes) {
          const val = ch?.value || {};
          const fieldMap: Record<string, string> = {};
          if (Array.isArray(val.field_data)) {
            for (const fd of val.field_data) {
              if (fd?.name && Array.isArray(fd.values) && fd.values[0] !== undefined) {
                fieldMap[String(fd.name).toLowerCase()] = String(fd.values[0]);
              }
            }
          }
          extractedLeads.push({
            leadgen_id: String(val.leadgen_id || ent.id || `fb_${Date.now()}_${extractedLeads.length}`),
            applicant_name:
              fieldMap.full_name || fieldMap.applicant_name || val.full_name || val.applicant_name || 'Facebook Lead',
            email: fieldMap.email || val.email || null,
            phone: fieldMap.phone_number || fieldMap.phone || val.phone_number || val.phone || null,
            city: fieldMap.city || val.city || null,
            form_id: val.form_id || null,
            ad_id: val.ad_id || null,
            campaign_name: val.campaign_name || fieldMap.campaign_name || null,
            raw_value: val,
          });
        }
      }

      if (extractedLeads.length === 0 && (payload?.leadgen_id || payload?.phone || payload?.email)) {
        extractedLeads.push({
          leadgen_id: String(payload.leadgen_id || `fb_${Date.now()}`),
          applicant_name: payload.full_name || payload.applicant_name || 'Facebook Lead',
          email: payload.email || null,
          phone: payload.phone_number || payload.phone || null,
          raw_value: payload,
        });
      }

      if (extractedLeads.length === 0) {
        throw new HttpException(
          {
            title: 'Invalid Meta Lead Ads Payload',
            code: 'INVALID_META_PAYLOAD',
            message: 'No leadgen entries found in webhook payload.',
          },
          HttpStatus.BAD_REQUEST
        );
      }

      const createdRawLeads: Array<Record<string, any>> = [];
      let duplicatesSkipped = 0;

      for (const item of extractedLeads) {
        const eventId = `leadgen:${item.leadgen_id}`;
        const existingEvt = await query(
          `SELECT id FROM webhook_event WHERE provider = 'meta_lead_ads' AND event_id = $1 LIMIT 1`,
          [eventId]
        );
        if (existingEvt.rows.length > 0) {
          duplicatesSkipped++;
          continue;
        }

        await query(
          `INSERT INTO webhook_event (provider, event_id, event_type, payload, processed_at)
           VALUES ('meta_lead_ads', $1, 'leadgen', $2::jsonb, now())`,
          [eventId, JSON.stringify(item)]
        );

        const norm = this.normalizePhoneAndCountryCode(item.phone, undefined, settings.default_country_code);
        const cleanEmail = item.email ? String(item.email).trim().toLowerCase() : null;
        const dupEnq = await this.detectDuplicateEnquiryInTx(query, {
          phone: norm.phone,
          digits10: norm.digits10,
          email: cleanEmail,
        });

        let convertedEnquiryId: number | null = null;
        let status = dupEnq ? 'duplicate' : 'new';

        if (settings.facebook_auto_convert_to_lead && !dupEnq) {
          const conv = await this.createLeadInTx(query, {
            applicant_name: item.applicant_name,
            phone: norm.phone || undefined,
            country_code: norm.country_code,
            email: cleanEmail || undefined,
            source: 'facebook_webhook',
          });
          convertedEnquiryId = Number(conv.id);
          status = 'converted';
        }

        const ins = await query(
          `INSERT INTO crm_raw_lead (
             source, payload, phone, email, duplicate_of_enquiry_id, converted_enquiry_id, status
           )
           VALUES ('facebook_webhook', $1::jsonb, $2, $3, $4, $5, $6)
           RETURNING *`,
          [
            JSON.stringify(item),
            norm.phone,
            cleanEmail,
            dupEnq ? Number(dupEnq.original.id) : null,
            convertedEnquiryId,
            status,
          ]
        );

        const rawRow = ins.rows[0];
        if (dupEnq && settings.duplicate_owner_in_app_alert !== false) {
          await this.notifyDuplicateLeadOwnerInTx(
            query,
            dupEnq.original,
            `RAW-${rawRow.id}`,
            item.applicant_name,
            dupEnq.matchedOn
          );
        }

        await query(
          `INSERT INTO audit_log (user_id, entity, entity_id, action, diff)
           VALUES (NULL, 'admission_crm.meta_lead_ads', $1, 'WEBHOOK', $2::jsonb)`,
          [rawRow.id, JSON.stringify({ leadgen_id: item.leadgen_id, status })]
        );

        createdRawLeads.push({
          ...rawRow,
          id: String(rawRow.id),
          duplicate_of_enquiry_id: rawRow.duplicate_of_enquiry_id ? String(rawRow.duplicate_of_enquiry_id) : null,
          converted_enquiry_id: rawRow.converted_enquiry_id ? String(rawRow.converted_enquiry_id) : null,
        });
      }

      return {
        verified: true,
        received: extractedLeads.length,
        inserted: createdRawLeads.length,
        idempotent_duplicates: duplicatesSkipped,
        raw_leads: createdRawLeads,
      };
    });
  }
}
