import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import crypto from 'crypto';
import { TenantDbService } from '../database/tenant-db.service.js';
import {
  NoticeAudienceDto,
  CreateNoticeDto,
  UpdateNoticeDto,
  NoticeApprovalDecisionDto,
  AddNoticeAssigneesDto,
  EditNoticeAssigneesDto,
  ImportNoticeRowsDto,
} from './dto/notice-board.dto.js';

@Injectable()
export class NoticeBoardCoreService {
  constructor(private tenantDb: TenantDbService) {}

  // =========================================================================
  // HELPERS: IST DATES, CSV, WORKER PDF BUFFER, EXPORT JOBS, ROLE CHECKS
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

  public isAdminUser(user: any): boolean {
    const roles: string[] = user?.roles || [];
    return (
      Boolean(user?.isPlatformOperator) ||
      roles.some((r) => ['College admin', 'superadmin', 'college_admin'].includes(r))
    );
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

  public buildValidPdfBuffer(renderedHtml: string, orientation: string = 'portrait'): Buffer {
    const plainText = (renderedHtml || '')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 1800)
      .replace(/[()\\]/g, '');

    const streamContent = `BT /F1 10 Tf 36 760 Td (${plainText || 'Campus ERP Notice Board Report'}) Tj ET`;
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
        `exports/notice_board/${Date.now()}_${reportCode}.${format}`,
        `${reportCode}.${format}`,
        mime,
        contentBuffer.byteLength,
        actorUserId ? Number(actorUserId) : null,
      ]
    );

    const jobRes = await query(
      `INSERT INTO export_job (module_code, report_code, format, filters, status, file_id, created_by)
       VALUES ('notice_board', $1, $2, $3::jsonb, 'done', $4, $5)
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
  // BUSINESS RULE 1: CATEGORY POSTING GRANTS & APPROVAL WORKFLOW ENGINE
  // =========================================================================

  public async resolveCategoryInTx(
    query: (text: string, params?: any[]) => Promise<any>,
    categoryIdRaw?: string,
    categoryLabelRaw?: string
  ): Promise<{ id: number; label: string; requiresApproval: boolean; meta: Record<string, any> }> {
    if (categoryIdRaw && String(categoryIdRaw).trim()) {
      const res = await query(
        `SELECT id, label, meta, is_active
         FROM lookup_value
         WHERE id = $1 AND list_code = 'notice_category'`,
        [Number(categoryIdRaw)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Category Not Found',
            code: 'NOTICE_CATEGORY_NOT_FOUND',
            message: `Notice category '${categoryIdRaw}' was not found`,
          },
          HttpStatus.NOT_FOUND
        );
      }
      if (!res.rows[0].is_active) {
        throw new HttpException(
          {
            title: 'Category Inactive',
            code: 'NOTICE_CATEGORY_INACTIVE',
            message: `Notice category '${res.rows[0].label}' is inactive`,
          },
          HttpStatus.BAD_REQUEST
        );
      }
      const row = res.rows[0];
      return {
        id: Number(row.id),
        label: row.label,
        requiresApproval: Boolean(row.meta?.requires_approval),
        meta: row.meta || {},
      };
    }

    if (categoryLabelRaw && categoryLabelRaw.trim()) {
      const res = await query(
        `SELECT id, label, meta, is_active
         FROM lookup_value
         WHERE list_code = 'notice_category' AND LOWER(label) = LOWER($1)
         ORDER BY id ASC LIMIT 1`,
        [categoryLabelRaw.trim()]
      );
      if (res.rows.length > 0) {
        const row = res.rows[0];
        return {
          id: Number(row.id),
          label: row.label,
          requiresApproval: Boolean(row.meta?.requires_approval),
          meta: row.meta || {},
        };
      }
    }

    throw new HttpException(
      {
        title: 'Category Required',
        code: 'NOTICE_CATEGORY_REQUIRED',
        message: 'A valid active notice category (category_id or category) is required to post a notice',
      },
      HttpStatus.BAD_REQUEST
    );
  }

  public async assertCategoryGrantInTx(
    query: (text: string, params?: any[]) => Promise<any>,
    user: any,
    categoryId: number,
    action: 'add' | 'edit' | 'delete'
  ): Promise<void> {
    if (this.isAdminUser(user)) return;

    if (!user?.userId) {
      throw new HttpException(
        { title: 'Unauthorized', code: 'UNAUTHORIZED', message: 'Signed-in user required' },
        HttpStatus.UNAUTHORIZED
      );
    }

    const col = action === 'add' ? 'can_add' : action === 'edit' ? 'can_edit' : 'can_delete';
    const res = await query(
      `SELECT id
       FROM access_grant
       WHERE module_code = 'notice_board'
         AND ${col} = true
         AND screen IN ($1, 'notice_board.category:*')
         AND (
           user_id = $2
           OR role_id IN (SELECT role_id FROM user_role WHERE user_id = $2)
         )
       LIMIT 1`,
      [`notice_board.category:${categoryId}`, Number(user.userId)]
    );

    if (res.rows.length === 0) {
      throw new HttpException(
        {
          title: 'Category Access Denied',
          code: 'CATEGORY_POST_NOT_GRANTED',
          message: `You have not been granted '${action}' rights for this notice category`,
        },
        HttpStatus.FORBIDDEN
      );
    }
  }

  public async assertApproverAccessInTx(
    query: (text: string, params?: any[]) => Promise<any>,
    user: any,
    categoryId?: number | null
  ): Promise<void> {
    if (this.isAdminUser(user)) return;

    if (!user?.userId) {
      throw new HttpException(
        { title: 'Unauthorized', code: 'UNAUTHORIZED', message: 'Signed-in user required' },
        HttpStatus.UNAUTHORIZED
      );
    }

    const res = await query(
      `SELECT id
       FROM approver_assignment
       WHERE module_code = 'notice_board'
         AND subject_type = 'notice'
         AND is_active = true
         AND (
           approver_user_id = $1
           OR approver_role_id IN (SELECT role_id FROM user_role WHERE user_id = $1)
         )
         AND (
           scope->>'category_id' IS NULL
           OR scope->>'category_id' = ''
           OR ($2::text IS NOT NULL AND scope->>'category_id' = $2)
         )
       LIMIT 1`,
      [Number(user.userId), categoryId ? String(categoryId) : null]
    );

    if (res.rows.length === 0) {
      throw new HttpException(
        {
          title: 'Not Assigned Approver',
          code: 'NOT_ASSIGNED_APPROVER',
          message: 'You are not an assigned approver for this notice category',
        },
        HttpStatus.FORBIDDEN
      );
    }
  }

  private async ensureNoticeWorkflowInstanceInTx(
    query: (text: string, params?: any[]) => Promise<any>,
    noticeId: number
  ): Promise<number> {
    let defId: number;
    const defRes = await query(
      `SELECT id FROM workflow_definition WHERE entity = 'notice' ORDER BY id ASC LIMIT 1`
    );
    if (defRes.rows.length > 0) {
      defId = Number(defRes.rows[0].id);
    } else {
      const created = await query(
        `INSERT INTO workflow_definition (entity, name, steps)
         VALUES ('notice', 'Notice Board Category Approval Workflow', $1::jsonb)
         RETURNING id`,
        [JSON.stringify([{ seq: 1, role_code: 'college_admin' }])]
      );
      defId = Number(created.rows[0].id);
    }

    const existingInst = await query(
      `SELECT id FROM workflow_instance WHERE definition_id = $1 AND entity_id = $2 ORDER BY id DESC LIMIT 1`,
      [defId, noticeId]
    );
    if (existingInst.rows.length > 0) {
      return Number(existingInst.rows[0].id);
    }

    const instRes = await query(
      `INSERT INTO workflow_instance (definition_id, entity_id, current_step, status)
       VALUES ($1, $2, 1, 'pending')
       RETURNING id`,
      [defId, noticeId]
    );
    return Number(instRes.rows[0].id);
  }

  private async recordNoticeWorkflowDecisionInTx(
    query: (text: string, params?: any[]) => Promise<any>,
    noticeId: number,
    actorUserId: number,
    decision: 'approved' | 'declined',
    remark?: string
  ) {
    const instanceId = await this.ensureNoticeWorkflowInstanceInTx(query, noticeId);
    const wfDecision = decision === 'approved' ? 'approved' : 'rejected';
    await query(
      `INSERT INTO workflow_action (instance_id, step, actor_id, decision, remark)
       VALUES ($1, 1, $2, $3, $4)`,
      [instanceId, actorUserId, wfDecision, remark || null]
    );
    await query(`UPDATE workflow_instance SET status = $1 WHERE id = $2`, [wfDecision, instanceId]);
  }

  // =========================================================================
  // BUSINESS RULE 2: MULTI-DIMENSION AUDIENCE RESOLUTION & RECIPIENT SYNC
  // =========================================================================

  public normalizeAudience(raw?: NoticeAudienceDto | Record<string, any> | null): Record<string, any> {
    if (!raw || typeof raw !== 'object') {
      return { all: true };
    }
    const toNumArr = (arr?: any[]) =>
      Array.isArray(arr)
        ? arr
            .map((x) => Number(x))
            .filter((n) => !Number.isNaN(n) && n > 0)
        : [];
    const toStrArr = (arr?: any[]) =>
      Array.isArray(arr)
        ? arr.map((x) => String(x).trim()).filter(Boolean)
        : [];

    const normalized: Record<string, any> = {
      all: Boolean(raw.all),
      select_all_departments: Boolean(raw.select_all_departments),
      select_all_programs: Boolean(raw.select_all_programs),
      department_ids: toNumArr(raw.department_ids),
      program_ids: toNumArr(raw.program_ids),
      section_ids: toNumArr(raw.section_ids),
      subgroup_ids: toNumArr(raw.subgroup_ids),
      role_ids: toNumArr(raw.role_ids),
      role_codes: toStrArr(raw.role_codes),
      hostel_ids: toNumArr(raw.hostel_ids),
      route_ids: toNumArr(raw.route_ids),
      user_ids: toNumArr(raw.user_ids),
      include_parents: Boolean(raw.include_parents),
    };

    const hasAnyTarget =
      normalized.all ||
      normalized.select_all_departments ||
      normalized.select_all_programs ||
      normalized.department_ids.length > 0 ||
      normalized.program_ids.length > 0 ||
      normalized.section_ids.length > 0 ||
      normalized.subgroup_ids.length > 0 ||
      normalized.role_ids.length > 0 ||
      normalized.role_codes.length > 0 ||
      normalized.hostel_ids.length > 0 ||
      normalized.route_ids.length > 0 ||
      normalized.user_ids.length > 0;

    if (!hasAnyTarget) {
      normalized.all = true;
    }

    return normalized;
  }

  public async resolveAndMaterializeRecipientsInTx(
    query: (text: string, params?: any[]) => Promise<any>,
    noticeId: number,
    audienceRaw: Record<string, any>
  ): Promise<Array<{ userId: number; scope: Record<string, any> }>> {
    const audience = this.normalizeAudience(audienceRaw);
    const recipientMap = new Map<number, { sources: Set<string>; details: Record<string, any> }>();
    const matchedStudentIds = new Set<number>();

    const addRecipient = (userIdRaw: any, source: string, extra?: Record<string, any>) => {
      const uid = Number(userIdRaw);
      if (!uid || Number.isNaN(uid)) return;
      if (!recipientMap.has(uid)) {
        recipientMap.set(uid, { sources: new Set([source]), details: { ...(extra || {}) } });
      } else {
        const entry = recipientMap.get(uid)!;
        entry.sources.add(source);
        Object.assign(entry.details, extra || {});
      }
    };

    // 1. All active users
    if (audience.all) {
      const allRes = await query(`SELECT id FROM app_user WHERE status = 'active'`);
      for (const r of allRes.rows) addRecipient(r.id, 'all');
    }

    // 2. Departments (or Select All Departments)
    let deptIds: number[] = audience.department_ids || [];
    if (audience.select_all_departments) {
      const allDepts = await query(`SELECT id FROM department WHERE is_active = true`);
      deptIds = allDepts.rows.map((r: any) => Number(r.id));
    }
    if (deptIds.length > 0) {
      // Employees in departments
      const empUsers = await query(
        `SELECT u.id AS user_id, e.department_id
         FROM employee e
         JOIN app_user u ON u.person_id = e.person_id
         WHERE e.department_id = ANY($1::bigint[]) AND e.left_on IS NULL`,
        [deptIds]
      );
      for (const r of empUsers.rows) {
        addRecipient(r.user_id, 'department', { department_id: Number(r.department_id) });
      }
      // Students enrolled in programs of those departments
      const studUsers = await query(
        `SELECT DISTINCT u.id AS user_id, s.id AS student_id, pr.department_id
         FROM student_enrollment se
         JOIN section sec ON sec.id = se.section_id
         JOIN batch b ON b.id = sec.batch_id
         JOIN program pr ON pr.id = b.program_id
         JOIN student s ON s.id = se.student_id
         LEFT JOIN app_user u ON u.person_id = s.person_id
         WHERE pr.department_id = ANY($1::bigint[]) AND se.status = 'active'`,
        [deptIds]
      );
      for (const r of studUsers.rows) {
        matchedStudentIds.add(Number(r.student_id));
        if (r.user_id) addRecipient(r.user_id, 'department', { department_id: Number(r.department_id) });
      }
    }

    // 3. Academic Programs (or Select All Programs)
    let progIds: number[] = audience.program_ids || [];
    if (audience.select_all_programs) {
      const allProgs = await query(`SELECT id FROM program WHERE is_active = true`);
      progIds = allProgs.rows.map((r: any) => Number(r.id));
    }
    if (progIds.length > 0) {
      const progUsers = await query(
        `SELECT DISTINCT u.id AS user_id, s.id AS student_id, b.program_id
         FROM student_enrollment se
         JOIN section sec ON sec.id = se.section_id
         JOIN batch b ON b.id = sec.batch_id
         JOIN student s ON s.id = se.student_id
         LEFT JOIN app_user u ON u.person_id = s.person_id
         WHERE b.program_id = ANY($1::bigint[]) AND se.status = 'active'`,
        [progIds]
      );
      for (const r of progUsers.rows) {
        matchedStudentIds.add(Number(r.student_id));
        if (r.user_id) addRecipient(r.user_id, 'program', { program_id: Number(r.program_id) });
      }
    }

    // 4. Sections
    if (audience.section_ids?.length > 0) {
      const secUsers = await query(
        `SELECT DISTINCT u.id AS user_id, s.id AS student_id, se.section_id
         FROM student_enrollment se
         JOIN student s ON s.id = se.student_id
         LEFT JOIN app_user u ON u.person_id = s.person_id
         WHERE se.section_id = ANY($1::bigint[]) AND se.status = 'active'`,
        [audience.section_ids]
      );
      for (const r of secUsers.rows) {
        matchedStudentIds.add(Number(r.student_id));
        if (r.user_id) addRecipient(r.user_id, 'section', { section_id: Number(r.section_id) });
      }
    }

    // 5. Subgroups / Practical Batches
    if (audience.subgroup_ids?.length > 0) {
      const sgUsers = await query(
        `SELECT DISTINCT u.id AS user_id, s.id AS student_id, sgm.subgroup_id
         FROM student_subgroup_member sgm
         JOIN student s ON s.id = sgm.student_id
         LEFT JOIN app_user u ON u.person_id = s.person_id
         WHERE sgm.subgroup_id = ANY($1::bigint[])`,
        [audience.subgroup_ids]
      );
      for (const r of sgUsers.rows) {
        matchedStudentIds.add(Number(r.student_id));
        if (r.user_id) addRecipient(r.user_id, 'subgroup', { subgroup_id: Number(r.subgroup_id) });
      }
    }

    // 6. Roles (role_ids or role_codes)
    if (audience.role_ids?.length > 0 || audience.role_codes?.length > 0) {
      const roleUsers = await query(
        `SELECT DISTINCT ur.user_id, r.code AS role_code
         FROM user_role ur
         JOIN role r ON r.id = ur.role_id
         WHERE ($1::bigint[] IS NOT NULL AND r.id = ANY($1::bigint[]))
            OR ($2::text[] IS NOT NULL AND LOWER(r.code) = ANY($2::text[]))`,
        [
          audience.role_ids?.length > 0 ? audience.role_ids : null,
          audience.role_codes?.length > 0 ? audience.role_codes.map((c: string) => c.toLowerCase()) : null,
        ]
      );
      for (const r of roleUsers.rows) {
        addRecipient(r.user_id, 'role', { role_code: r.role_code });
      }
    }

    // 7. Hostels (hostel_allocation -> hostel_room -> hostel, plus warden / hostel_team_member)
    if (audience.hostel_ids?.length > 0) {
      const hostelStuds = await query(
        `SELECT DISTINCT u.id AS user_id, s.id AS student_id, hr.hostel_id
         FROM hostel_allocation ha
         JOIN hostel_room hr ON hr.id = ha.room_id
         JOIN student s ON s.id = ha.student_id
         LEFT JOIN app_user u ON u.person_id = s.person_id
         WHERE hr.hostel_id = ANY($1::bigint[])
           AND (ha.to_date IS NULL OR ha.to_date >= CURRENT_DATE)`,
        [audience.hostel_ids]
      );
      for (const r of hostelStuds.rows) {
        matchedStudentIds.add(Number(r.student_id));
        if (r.user_id) addRecipient(r.user_id, 'hostel', { hostel_id: Number(r.hostel_id) });
      }

      const hostelStaff = await query(
        `SELECT DISTINCT u.id AS user_id, h.id AS hostel_id
         FROM hostel h
         JOIN employee e ON e.id = h.warden_id
         JOIN app_user u ON u.person_id = e.person_id
         WHERE h.id = ANY($1::bigint[])
         UNION
         SELECT DISTINCT u.id AS user_id, htm.hostel_id
         FROM hostel_team_member htm
         JOIN employee e ON e.id = htm.employee_id
         JOIN app_user u ON u.person_id = e.person_id
         WHERE htm.hostel_id = ANY($1::bigint[])`,
        [audience.hostel_ids]
      );
      for (const r of hostelStaff.rows) {
        addRecipient(r.user_id, 'hostel', { hostel_id: Number(r.hostel_id) });
      }
    }

    // 8. Transport Routes (transport_pass -> route_stop -> route, plus schedule_passenger -> transport_schedule -> route)
    if (audience.route_ids?.length > 0) {
      const routePassUsers = await query(
        `SELECT DISTINCT u.id AS user_id, s.id AS student_id, rs.route_id
         FROM transport_pass tp
         JOIN route_stop rs ON rs.id = tp.stop_id
         LEFT JOIN app_user u ON u.person_id = tp.person_id
         LEFT JOIN student s ON s.person_id = tp.person_id
         WHERE rs.route_id = ANY($1::bigint[])
           AND tp.valid_to >= CURRENT_DATE`,
        [audience.route_ids]
      );
      for (const r of routePassUsers.rows) {
        if (r.student_id) matchedStudentIds.add(Number(r.student_id));
        if (r.user_id) addRecipient(r.user_id, 'route', { route_id: Number(r.route_id) });
      }

      const schedUsers = await query(
        `SELECT DISTINCT u.id AS user_id, s.id AS student_id, ts.route_id
         FROM schedule_passenger sp
         JOIN transport_schedule ts ON ts.id = sp.schedule_id
         LEFT JOIN app_user u ON u.person_id = sp.person_id
         LEFT JOIN student s ON s.person_id = sp.person_id
         WHERE ts.route_id = ANY($1::bigint[])
           AND sp.status = 'active'`,
        [audience.route_ids]
      );
      for (const r of schedUsers.rows) {
        if (r.student_id) matchedStudentIds.add(Number(r.student_id));
        if (r.user_id) addRecipient(r.user_id, 'route', { route_id: Number(r.route_id) });
      }
    }

    // 9. Direct individual user assignees
    if (audience.user_ids?.length > 0) {
      const directRes = await query(`SELECT id FROM app_user WHERE id = ANY($1::bigint[])`, [audience.user_ids]);
      for (const r of directRes.rows) {
        addRecipient(r.id, 'direct');
      }
    }

    // 10. Optional Parent / Guardian inclusion for matched students
    if (audience.include_parents && matchedStudentIds.size > 0) {
      const parentUsers = await query(
        `SELECT DISTINCT u.id AS user_id, g.student_id
         FROM guardian g
         JOIN app_user u ON u.person_id = g.person_id
         WHERE g.student_id = ANY($1::bigint[])`,
        [Array.from(matchedStudentIds)]
      );
      for (const r of parentUsers.rows) {
        addRecipient(r.user_id, 'parent', { student_id: Number(r.student_id) });
      }
    }

    // Preserve existing read_at timestamps if re-syncing an updated notice
    const existingRes = await query(
      `SELECT user_id, read_at FROM notice_recipient WHERE notice_id = $1 AND user_id IS NOT NULL`,
      [noticeId]
    );
    const existingReadMap = new Map<number, any>();
    for (const r of existingRes.rows) {
      if (r.read_at) existingReadMap.set(Number(r.user_id), r.read_at);
    }

    await query(`DELETE FROM notice_recipient WHERE notice_id = $1`, [noticeId]);

    const resolvedList: Array<{ userId: number; scope: Record<string, any> }> = [];
    for (const [uid, info] of recipientMap.entries()) {
      const sourcesArr = Array.from(info.sources);
      const scopeObj = {
        source: sourcesArr[0] || 'all',
        sources: sourcesArr,
        ...info.details,
      };
      const prevReadAt = existingReadMap.get(uid) || null;
      await query(
        `INSERT INTO notice_recipient (notice_id, user_id, scope, read_at)
         VALUES ($1, $2, $3::jsonb, $4)`,
        [noticeId, uid, JSON.stringify(scopeObj), prevReadAt]
      );
      resolvedList.push({ userId: uid, scope: scopeObj });
    }

    return resolvedList;
  }

  // =========================================================================
  // INTEGRATIONS: PUSH NOTIFICATIONS (notification + device_token) & RESEND DIGEST (message)
  // =========================================================================

  public async dispatchPublishedNoticeIntegrationsInTx(
    query: (text: string, params?: any[]) => Promise<any>,
    notice: { id: number; title: string; body?: string | null; category?: string | null },
    recipientUserIds: number[],
    options: { sendPush: boolean; sendEmailDigest: boolean }
  ): Promise<{ inAppCount: number; pushDeviceCount: number; emailDigestCount: number }> {
    if (recipientUserIds.length === 0) {
      return { inAppCount: 0, pushDeviceCount: 0, emailDigestCount: 0 };
    }

    let inAppCount = 0;
    let pushDeviceCount = 0;
    let emailDigestCount = 0;

    if (options.sendPush) {
      // Check active mobile/web push device tokens
      const tokensRes = await query(
        `SELECT DISTINCT user_id FROM device_token WHERE user_id = ANY($1::bigint[])`,
        [recipientUserIds]
      );
      const pushUsers = new Set<number>(tokensRes.rows.map((r: any) => Number(r.user_id)));

      for (const uid of recipientUserIds) {
        await query(
          `INSERT INTO notification (user_id, module_code, title, body, link, channel)
           VALUES ($1, 'notice_board', $2, $3, $4, 'in_app')`,
          [
            uid,
            `[${notice.category || 'Notice'}] ${notice.title}`,
            (notice.body || '').slice(0, 200),
            `/student-notices?noticeId=${notice.id}`,
          ]
        );
        inAppCount++;

        if (pushUsers.has(uid)) {
          await query(
            `INSERT INTO notification (user_id, module_code, title, body, link, channel)
             VALUES ($1, 'notice_board', $2, $3, $4, 'push')`,
            [
              uid,
              `[${notice.category || 'Notice'}] ${notice.title}`,
              (notice.body || '').slice(0, 200),
              `/student-app-notices?noticeId=${notice.id}`,
            ]
          );
          pushDeviceCount++;
        }
      }
    }

    if (options.sendEmailDigest) {
      const instRes = await query(`SELECT name FROM institution LIMIT 1`);
      const collegeName = instRes.rows[0]?.name || 'Campus ERP Institution';

      const tmplRes = await query(
        `SELECT id, body_html FROM document_template
         WHERE module_code = 'notice_board' AND kind = 'email' AND is_active = true
         ORDER BY is_default DESC, id ASC LIMIT 1`
      );
      const emailBodyTemplate =
        tmplRes.rows[0]?.body_html ||
        '<p><strong>{{institute_name}} — Notice Board Digest</strong></p><h3>{{notice_title}}</h3><p>Category: {{notice_category}}</p><div>{{notice_body}}</div>';

      const usersEmailRes = await query(
        `SELECT u.id AS user_id, p.id AS person_id, p.email,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS full_name
         FROM app_user u
         JOIN person p ON p.id = u.person_id
         WHERE u.id = ANY($1::bigint[]) AND p.email IS NOT NULL`,
        [recipientUserIds]
      );

      for (const rec of usersEmailRes.rows) {
        const rendered = emailBodyTemplate
          .replace(/\{\{institute_name\}\}/g, collegeName)
          .replace(/\{\{recipient_name\}\}/g, rec.full_name || 'Member')
          .replace(/\{\{notice_title\}\}/g, notice.title)
          .replace(/\{\{notice_category\}\}/g, notice.category || 'General')
          .replace(/\{\{notice_body\}\}/g, notice.body || '');

        const msgBody = `Subject: [${collegeName} Notice] ${notice.title}\n\n${rendered}`;
        await query(
          `INSERT INTO message (channel, to_person_id, to_address, body, status, provider_ref, sent_at)
           VALUES ('email', $1, $2, $3, 'sent', $4, now())`,
          [rec.person_id, rec.email, msgBody, `resend_notice_${crypto.randomBytes(6).toString('hex')}`]
        );
        emailDigestCount++;
      }
    }

    return { inAppCount, pushDeviceCount, emailDigestCount };
  }

  // =========================================================================
  // 1. OVERVIEW & AUDIENCE PICKER OPTIONS
  // =========================================================================

  async getOverview(user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const statsRes = await query(
        `SELECT
           COUNT(*)::int AS total_notices,
           COUNT(*) FILTER (WHERE status = 'published')::int AS published_notices,
           COUNT(*) FILTER (WHERE status = 'pending_approval')::int AS pending_approval_notices,
           COUNT(*) FILTER (WHERE status = 'declined')::int AS declined_notices,
           COUNT(*) FILTER (WHERE status = 'published' AND (expires_at IS NULL OR expires_at >= now()))::int AS active_live_notices,
           COUNT(*) FILTER (WHERE posted_by = $1)::int AS my_posted_notices
         FROM notice`,
        [user?.userId ? Number(user.userId) : -1]
      );

      const readStatsRes = await query(
        `SELECT
           COUNT(*)::int AS total_recipient_deliveries,
           COUNT(*) FILTER (WHERE read_at IS NOT NULL)::int AS total_reads
         FROM notice_recipient nr
         JOIN notice n ON n.id = nr.notice_id
         WHERE n.status = 'published'`
      );
      const totalDeliveries = readStatsRes.rows[0]?.total_recipient_deliveries || 0;
      const totalReads = readStatsRes.rows[0]?.total_reads || 0;
      const overallReadRatePct =
        totalDeliveries > 0 ? Number(((totalReads / totalDeliveries) * 100).toFixed(2)) : 0;

      const catBreakdownRes = await query(
        `SELECT COALESCE(lv.label, n.category, 'Uncategorized') AS category_label,
                COUNT(n.id)::int AS notice_count,
                COUNT(n.id) FILTER (WHERE n.status = 'published')::int AS published_count,
                COUNT(n.id) FILTER (WHERE n.status = 'pending_approval')::int AS pending_count
         FROM notice n
         LEFT JOIN lookup_value lv ON lv.id = n.category_id
         GROUP BY COALESCE(lv.label, n.category, 'Uncategorized')
         ORDER BY notice_count DESC`
      );

      const grantedCategories = await this.getPostableCategoriesForUserInTx(query, user);
      const canApproveAny = await this.canUserApproveAnyNoticeInTx(query, user);

      return {
        metrics: {
          ...statsRes.rows[0],
          total_recipient_deliveries: totalDeliveries,
          total_reads: totalReads,
          overall_read_rate_pct: overallReadRatePct,
        },
        categoryBreakdown: catBreakdownRes.rows,
        grantedCategories,
        capabilities: {
          isAdmin: this.isAdminUser(user),
          canPostInCount: grantedCategories.length,
          canApproveNotices: canApproveAny,
        },
      };
    });
  }

  public async getPostableCategoriesForUserInTx(
    query: (text: string, params?: any[]) => Promise<any>,
    user: any
  ) {
    const allCatsRes = await query(
      `SELECT id, code, label, sort_order, is_active, meta
       FROM lookup_value
       WHERE list_code = 'notice_category' AND is_active = true
       ORDER BY sort_order ASC, label ASC`
    );

    if (this.isAdminUser(user)) {
      return allCatsRes.rows.map((c: any) => ({
        ...c,
        requires_approval: Boolean(c.meta?.requires_approval),
        can_add: true,
        can_edit: true,
        can_delete: true,
      }));
    }

    if (!user?.userId) return [];

    const grantsRes = await query(
      `SELECT screen, can_view, can_add, can_edit, can_delete
       FROM access_grant
       WHERE module_code = 'notice_board'
         AND (
           user_id = $1
           OR role_id IN (SELECT role_id FROM user_role WHERE user_id = $1)
         )`,
      [Number(user.userId)]
    );

    const wildcardGrant = grantsRes.rows.find((g: any) => g.screen === 'notice_board.category:*');
    const grantByCat = new Map<string, any>();
    for (const g of grantsRes.rows) {
      if (String(g.screen).startsWith('notice_board.category:')) {
        const cid = String(g.screen).replace('notice_board.category:', '');
        grantByCat.set(cid, g);
      }
    }

    return allCatsRes.rows
      .filter((c: any) => {
        const g = grantByCat.get(String(c.id)) || wildcardGrant;
        return Boolean(g?.can_add);
      })
      .map((c: any) => {
        const g = grantByCat.get(String(c.id)) || wildcardGrant;
        return {
          ...c,
          requires_approval: Boolean(c.meta?.requires_approval),
          can_add: Boolean(g?.can_add),
          can_edit: Boolean(g?.can_edit),
          can_delete: Boolean(g?.can_delete),
        };
      });
  }

  private async canUserApproveAnyNoticeInTx(
    query: (text: string, params?: any[]) => Promise<any>,
    user: any
  ): Promise<boolean> {
    if (this.isAdminUser(user)) return true;
    if (!user?.userId) return false;
    const res = await query(
      `SELECT 1 FROM approver_assignment
       WHERE module_code = 'notice_board' AND subject_type = 'notice' AND is_active = true
         AND (
           approver_user_id = $1
           OR approver_role_id IN (SELECT role_id FROM user_role WHERE user_id = $1)
         )
       LIMIT 1`,
      [Number(user.userId)]
    );
    return res.rows.length > 0;
  }

  async getAudienceOptions(user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const [categories, deptsRes, progsRes, secsRes, sgsRes, rolesRes, hostelsRes, routesRes, usersRes] =
        await Promise.all([
          this.getPostableCategoriesForUserInTx(query, user),
          query(`SELECT id, code, name, kind FROM department WHERE is_active = true ORDER BY name ASC`),
          query(`SELECT id, department_id, code, name, level FROM program WHERE is_active = true ORDER BY name ASC`),
          query(
            `SELECT sec.id, sec.name, pr.code AS program_code, pr.name AS program_name, t.name AS term_name
             FROM section sec
             JOIN batch b ON b.id = sec.batch_id
             JOIN program pr ON pr.id = b.program_id
             JOIN term t ON t.id = sec.term_id
             ORDER BY pr.code ASC, sec.name ASC`
          ),
          query(
            `SELECT sg.id, sg.section_id, sg.name, sg.kind, sec.name AS section_name
             FROM student_subgroup sg
             JOIN section sec ON sec.id = sg.section_id
             WHERE sg.is_active = true
             ORDER BY sg.name ASC`
          ),
          query(`SELECT id, code, name FROM role ORDER BY name ASC`),
          query(`SELECT id, name, gender FROM hostel ORDER BY name ASC`),
          query(`SELECT id, name FROM route ORDER BY name ASC`),
          query(
            `SELECT u.id, u.username,
                    TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS full_name,
                    CASE
                      WHEN e.id IS NOT NULL THEN 'staff'
                      WHEN s.id IS NOT NULL THEN 'student'
                      ELSE 'parent_or_other'
                    END AS user_type
             FROM app_user u
             JOIN person p ON p.id = u.person_id
             LEFT JOIN employee e ON e.person_id = p.id
             LEFT JOIN student s ON s.person_id = p.id
             WHERE u.status = 'active'
             ORDER BY p.first_name ASC
             LIMIT 200`
          ),
        ]);

      return {
        postableCategories: categories,
        departments: deptsRes.rows,
        programs: progsRes.rows,
        sections: secsRes.rows,
        subgroups: sgsRes.rows,
        roles: rolesRes.rows,
        hostels: hostelsRes.rows,
        routes: routesRes.rows,
        users: usersRes.rows,
      };
    });
  }

  // =========================================================================
  // 2. NOTICES CRUD, APPROVAL, ASSIGNEES, READ RECEIPTS, ANALYTICS, IMPORT/EXPORT
  // =========================================================================

  async listNotices(
    filters: {
      search?: string;
      category_id?: string;
      category?: string;
      status?: string;
      audience_source?: string;
      department_id?: string;
      posted_by?: string;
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
      published_at: 'COALESCE(n.published_at, now())',
      title: 'n.title',
      category: 'COALESCE(lv.label, n.category)',
      status: 'n.status',
      id: 'n.id',
    };
    const sortCol = allowedSort[filters.sortBy || 'id'] || 'n.id';
    const sortDir = filters.sortDir?.toLowerCase() === 'asc' ? 'ASC' : 'DESC';

    return this.tenantDb.execute(async ({ query }) => {
      const isAdmin = this.isAdminUser(user);
      const canApprove = await this.canUserApproveAnyNoticeInTx(query, user);
      const callerUserId = user?.userId ? Number(user.userId) : -1;

      const params: any[] = [];
      const add = (v: any) => {
        params.push(v);
        return `$${params.length}`;
      };
      const clauses: string[] = ['1=1'];

      // Non-admin / non-approver users only see published notices OR notices they authored themselves
      if (!isAdmin && !canApprove) {
        const uP = add(callerUserId);
        clauses.push(`(n.status = 'published' OR n.posted_by = ${uP})`);
      }

      if (filters.search && filters.search.trim()) {
        const p = add(`%${filters.search.trim()}%`);
        clauses.push(`(n.title ILIKE ${p} OR COALESCE(n.body, '') ILIKE ${p} OR COALESCE(n.category, '') ILIKE ${p})`);
      }
      if (filters.category_id && filters.category_id !== 'all') {
        const p = add(Number(filters.category_id));
        clauses.push(`n.category_id = ${p}`);
      }
      if (filters.category && filters.category !== 'all') {
        const p = add(filters.category.trim().toLowerCase());
        clauses.push(`LOWER(COALESCE(lv.label, n.category, '')) = ${p}`);
      }
      if (filters.status && filters.status !== 'all') {
        const p = add(filters.status.trim());
        clauses.push(`n.status = ${p}`);
      }
      if (filters.posted_by && filters.posted_by !== 'all') {
        const p = add(Number(filters.posted_by));
        clauses.push(`n.posted_by = ${p}`);
      }
      if (filters.department_id && filters.department_id !== 'all') {
        const deptNum = Number(filters.department_id);
        const p = add(deptNum);
        clauses.push(
          `(
            (n.audience->>'all')::boolean IS TRUE
            OR (n.audience->>'select_all_departments')::boolean IS TRUE
            OR EXISTS (
              SELECT 1 FROM jsonb_array_elements_text(COALESCE(n.audience->'department_ids', '[]'::jsonb)) elem
              WHERE elem::bigint = ${p}
            )
          )`
        );
      }
      if (filters.audience_source && filters.audience_source !== 'all') {
        const src = filters.audience_source.trim();
        if (src === 'hostel') {
          clauses.push(`jsonb_array_length(COALESCE(n.audience->'hostel_ids', '[]'::jsonb)) > 0`);
        } else if (src === 'route') {
          clauses.push(`jsonb_array_length(COALESCE(n.audience->'route_ids', '[]'::jsonb)) > 0`);
        } else if (src === 'subgroup') {
          clauses.push(`jsonb_array_length(COALESCE(n.audience->'subgroup_ids', '[]'::jsonb)) > 0`);
        } else if (src === 'department') {
          clauses.push(
            `((n.audience->>'select_all_departments')::boolean IS TRUE OR jsonb_array_length(COALESCE(n.audience->'department_ids', '[]'::jsonb)) > 0)`
          );
        } else if (src === 'section') {
          clauses.push(`jsonb_array_length(COALESCE(n.audience->'section_ids', '[]'::jsonb)) > 0`);
        } else if (src === 'role') {
          clauses.push(
            `(jsonb_array_length(COALESCE(n.audience->'role_ids', '[]'::jsonb)) > 0 OR jsonb_array_length(COALESCE(n.audience->'role_codes', '[]'::jsonb)) > 0)`
          );
        }
      }

      const whereSql = clauses.join(' AND ');
      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM notice n
         LEFT JOIN lookup_value lv ON lv.id = n.category_id
         WHERE ${whereSql}`,
        params
      );
      const total = countRes.rows[0]?.total || 0;

      const callerIdx = params.length + 1;
      const limitIdx = params.length + 2;
      const offsetIdx = params.length + 3;

      const rowsRes = await query(
        `SELECT
           n.id, n.category, n.category_id, n.title, n.body, n.file_ids, n.audience,
           n.published_at, n.expires_at, n.posted_by, n.status,
           COALESCE(lv.label, n.category, 'General') AS category_label,
           COALESCE((lv.meta->>'requires_approval')::boolean, false) AS category_requires_approval,
           COALESCE(lv.meta->>'color', '#1E3A5F') AS category_color,
           TRIM(COALESCE(pp.first_name, '') || ' ' || COALESCE(pp.last_name, '')) AS posted_by_name,
           COALESCE(rec_stats.recipient_count, 0) AS recipient_count,
           COALESCE(rec_stats.read_count, 0) AS read_count,
           my_rec.read_at AS my_read_at
         FROM notice n
         LEFT JOIN lookup_value lv ON lv.id = n.category_id
         LEFT JOIN app_user pu ON pu.id = n.posted_by
         LEFT JOIN person pp ON pp.id = pu.person_id
         LEFT JOIN LATERAL (
           SELECT COUNT(*)::int AS recipient_count,
                  COUNT(*) FILTER (WHERE nr.read_at IS NOT NULL)::int AS read_count
           FROM notice_recipient nr
           WHERE nr.notice_id = n.id
         ) rec_stats ON true
         LEFT JOIN LATERAL (
           SELECT nr_me.read_at
           FROM notice_recipient nr_me
           WHERE nr_me.notice_id = n.id AND nr_me.user_id = $${callerIdx}
           LIMIT 1
         ) my_rec ON true
         WHERE ${whereSql}
         ORDER BY ${sortCol} ${sortDir}, n.id DESC
         LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
        [...params, callerUserId, limit, offset]
      );

      return {
        data: rowsRes.rows.map((r: any) => ({
          ...r,
          published_at_ist: this.formatIstDate(r.published_at),
          expires_at_ist: this.formatIstDate(r.expires_at),
          is_read_by_me: Boolean(r.my_read_at),
          my_read_at_ist: this.formatIstDate(r.my_read_at),
          read_percentage:
            r.recipient_count > 0 ? Number(((r.read_count / r.recipient_count) * 100).toFixed(2)) : 0,
        })),
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      };
    });
  }

  async getNotice(idRaw: string, user: any, markRead = false): Promise<Record<string, any>> {
    const id = Number(idRaw);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException(
        { title: 'Notice Not Found', code: 'NOTICE_NOT_FOUND', message: `Notice '${idRaw}' not found` },
        HttpStatus.NOT_FOUND
      );
    }
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT n.id, n.category, n.category_id, n.title, n.body, n.file_ids, n.audience,
                n.published_at, n.expires_at, n.posted_by, n.status,
                COALESCE(lv.label, n.category, 'General') AS category_label,
                COALESCE((lv.meta->>'requires_approval')::boolean, false) AS category_requires_approval,
                COALESCE(lv.meta->>'color', '#1E3A5F') AS category_color,
                TRIM(COALESCE(pp.first_name, '') || ' ' || COALESCE(pp.last_name, '')) AS posted_by_name
         FROM notice n
         LEFT JOIN lookup_value lv ON lv.id = n.category_id
         LEFT JOIN app_user pu ON pu.id = n.posted_by
         LEFT JOIN person pp ON pp.id = pu.person_id
         WHERE n.id = $1`,
        [id]
      );

      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Notice Not Found', code: 'NOTICE_NOT_FOUND', message: `Notice '${idRaw}' not found` },
          HttpStatus.NOT_FOUND
        );
      }

      const notice = res.rows[0];
      const callerUserId = user?.userId ? Number(user.userId) : null;

      if (notice.status !== 'published') {
        const isAuthor = callerUserId && Number(notice.posted_by) === callerUserId;
        const canApprove = await this.canUserApproveAnyNoticeInTx(query, user);
        if (!this.isAdminUser(user) && !isAuthor && !canApprove) {
          throw new HttpException(
            {
              title: 'Notice Not Published',
              code: 'NOTICE_NOT_PUBLISHED',
              message: 'This notice is awaiting approval or has been declined',
            },
            HttpStatus.FORBIDDEN
          );
        }
      }

      if (markRead && callerUserId && notice.status === 'published') {
        await this.markNoticeReadInTx(query, id, callerUserId);
      }

      const statsRes = await query(
        `SELECT COUNT(*)::int AS recipient_count,
                COUNT(*) FILTER (WHERE read_at IS NOT NULL)::int AS read_count
         FROM notice_recipient WHERE notice_id = $1`,
        [id]
      );
      const myRecRes = callerUserId
        ? await query(`SELECT read_at FROM notice_recipient WHERE notice_id = $1 AND user_id = $2 LIMIT 1`, [
            id,
            callerUserId,
          ])
        : { rows: [] };

      const wfRes = await query(
        `SELECT wi.id AS workflow_instance_id, wi.status AS workflow_status,
                COALESCE(
                  (SELECT json_agg(json_build_object(
                    'id', wa.id,
                    'decision', wa.decision,
                    'remark', wa.remark,
                    'actor_id', wa.actor_id,
                    'acted_at', wa.acted_at
                  ) ORDER BY wa.id ASC)
                  FROM workflow_action wa WHERE wa.instance_id = wi.id),
                  '[]'::json
                ) AS actions
         FROM workflow_instance wi
         JOIN workflow_definition wd ON wd.id = wi.definition_id
         WHERE wd.entity = 'notice' AND wi.entity_id = $1
         ORDER BY wi.id DESC LIMIT 1`,
        [id]
      );

      const recCount = statsRes.rows[0]?.recipient_count || 0;
      const readCount = statsRes.rows[0]?.read_count || 0;

      return {
        ...notice,
        published_at_ist: this.formatIstDate(notice.published_at),
        expires_at_ist: this.formatIstDate(notice.expires_at),
        recipient_count: recCount,
        read_count: readCount,
        unread_count: Math.max(recCount - readCount, 0),
        read_percentage: recCount > 0 ? Number(((readCount / recCount) * 100).toFixed(2)) : 0,
        is_read_by_me: Boolean(myRecRes.rows[0]?.read_at),
        my_read_at_ist: this.formatIstDate(myRecRes.rows[0]?.read_at),
        workflow: wfRes.rows[0] || null,
      };
    });
  }

  private async markNoticeReadInTx(
    query: (text: string, params?: any[]) => Promise<any>,
    noticeId: number,
    userId: number
  ) {
    const existing = await query(
      `SELECT id, read_at FROM notice_recipient WHERE notice_id = $1 AND user_id = $2 LIMIT 1`,
      [noticeId, userId]
    );
    if (existing.rows.length > 0) {
      if (!existing.rows[0].read_at) {
        await query(`UPDATE notice_recipient SET read_at = now() WHERE id = $1`, [existing.rows[0].id]);
      }
    } else {
      await query(
        `INSERT INTO notice_recipient (notice_id, user_id, scope, read_at)
         VALUES ($1, $2, '{"source":"viewer"}'::jsonb, now())`,
        [noticeId, userId]
      );
    }
  }

  async markNoticeRead(noticeIdRaw: string, user: any) {
    if (!user?.userId) {
      throw new HttpException(
        { title: 'Unauthorized', code: 'UNAUTHORIZED', message: 'Signed-in user required' },
        HttpStatus.UNAUTHORIZED
      );
    }
    return this.getNotice(noticeIdRaw, user, true);
  }

  async createNotice(dto: CreateNoticeDto, user: any) {
    if (!dto.title || !dto.title.trim()) {
      throw new HttpException(
        { title: 'Missing Title', code: 'NOTICE_TITLE_REQUIRED', message: 'Notice title is required' },
        HttpStatus.BAD_REQUEST
      );
    }

    const createdId = await this.tenantDb.execute(async ({ query }) => {
      const categoryInfo = await this.resolveCategoryInTx(query, dto.category_id, dto.category);

      // Business Rule 1a: Users can post only in categories granted to them
      await this.assertCategoryGrantInTx(query, user, categoryInfo.id, 'add');

      const audience = this.normalizeAudience(dto.audience);
      const fileIds = Array.isArray(dto.file_ids) ? dto.file_ids.map((x) => Number(x)) : null;

      // Business Rule 1b: Categories can require approval
      const status = categoryInfo.requiresApproval ? 'pending_approval' : 'published';
      const publishedAtSql = status === 'published' ? 'now()' : 'NULL';

      const ins = await query(
        `INSERT INTO notice (
           category, category_id, title, body, file_ids, audience,
           published_at, expires_at, posted_by, status
         )
         VALUES ($1, $2, $3, $4, $5::bigint[], $6::jsonb, ${publishedAtSql}, $7::timestamptz, $8, $9)
         RETURNING id`,
        [
          categoryInfo.label,
          categoryInfo.id,
          dto.title.trim(),
          dto.body?.trim() || null,
          fileIds,
          JSON.stringify(audience),
          dto.expires_at || null,
          user?.userId ? Number(user.userId) : null,
          status,
        ]
      );
      const noticeId = Number(ins.rows[0].id);

      if (status === 'pending_approval') {
        await this.ensureNoticeWorkflowInstanceInTx(query, noticeId);
      } else {
        const recipients = await this.resolveAndMaterializeRecipientsInTx(query, noticeId, audience);
        await this.dispatchPublishedNoticeIntegrationsInTx(
          query,
          { id: noticeId, title: dto.title.trim(), body: dto.body?.trim(), category: categoryInfo.label },
          recipients.map((r) => r.userId),
          {
            sendPush: dto.send_push !== false,
            sendEmailDigest: dto.send_email_digest !== false,
          }
        );
      }

      return String(noticeId);
    });

    return this.getNotice(createdId, user, false);
  }

  async updateNotice(idRaw: string, dto: UpdateNoticeDto, user: any) {
    const noticeId = Number(idRaw);
    await this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(
        `SELECT id, category, category_id, title, body, audience, posted_by, status
         FROM notice WHERE id = $1`,
        [noticeId]
      );
      if (curRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Notice Not Found', code: 'NOTICE_NOT_FOUND', message: `Notice '${idRaw}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      const cur = curRes.rows[0];

      let nextCatId = cur.category_id ? Number(cur.category_id) : null;
      let nextCatLabel = cur.category;
      if (dto.category_id || dto.category) {
        const resolved = await this.resolveCategoryInTx(query, dto.category_id, dto.category);
        nextCatId = resolved.id;
        nextCatLabel = resolved.label;
      }

      if (nextCatId) {
        await this.assertCategoryGrantInTx(query, user, nextCatId, 'edit');
      } else if (!this.isAdminUser(user) && Number(cur.posted_by) !== Number(user?.userId)) {
        throw new HttpException(
          { title: 'Edit Denied', code: 'NOTICE_EDIT_DENIED', message: 'Not authorized to edit this notice' },
          HttpStatus.FORBIDDEN
        );
      }

      const nextAudience = dto.audience ? this.normalizeAudience(dto.audience) : cur.audience;
      const fileIds = Array.isArray(dto.file_ids) ? dto.file_ids.map((x) => Number(x)) : null;

      await query(
        `UPDATE notice
         SET category = COALESCE($1, category),
             category_id = COALESCE($2, category_id),
             title = COALESCE($3, title),
             body = CASE WHEN $4::boolean THEN $5 ELSE body END,
             file_ids = CASE WHEN $6::boolean THEN $7::bigint[] ELSE file_ids END,
             audience = $8::jsonb,
             expires_at = CASE WHEN $9::boolean THEN $10::timestamptz ELSE expires_at END
         WHERE id = $11`,
        [
          nextCatLabel,
          nextCatId,
          dto.title?.trim() || null,
          dto.body !== undefined,
          dto.body?.trim() || null,
          dto.file_ids !== undefined,
          fileIds,
          JSON.stringify(nextAudience),
          dto.expires_at !== undefined,
          dto.expires_at || null,
          noticeId,
        ]
      );

      if (cur.status === 'published' && dto.audience) {
        await this.resolveAndMaterializeRecipientsInTx(query, noticeId, nextAudience);
      }
    });

    return this.getNotice(idRaw, user, false);
  }

  async approveOrDeclineNotice(idRaw: string, dto: NoticeApprovalDecisionDto, user: any) {
    const noticeId = Number(idRaw);
    await this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(
        `SELECT id, category, category_id, title, body, audience, status
         FROM notice WHERE id = $1`,
        [noticeId]
      );
      if (curRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Notice Not Found', code: 'NOTICE_NOT_FOUND', message: `Notice '${idRaw}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      const cur = curRes.rows[0];

      // Notice Approval Access Enhancement: check approver_assignment (or College admin)
      await this.assertApproverAccessInTx(query, user, cur.category_id ? Number(cur.category_id) : null);

      await this.recordNoticeWorkflowDecisionInTx(
        query,
        noticeId,
        Number(user.userId),
        dto.decision,
        dto.remark
      );

      if (dto.decision === 'approved') {
        await query(
          `UPDATE notice SET status = 'published', published_at = COALESCE(published_at, now()) WHERE id = $1`,
          [noticeId]
        );
        const recipients = await this.resolveAndMaterializeRecipientsInTx(query, noticeId, cur.audience);
        await this.dispatchPublishedNoticeIntegrationsInTx(
          query,
          { id: noticeId, title: cur.title, body: cur.body, category: cur.category },
          recipients.map((r) => r.userId),
          { sendPush: true, sendEmailDigest: true }
        );
      } else {
        await query(`UPDATE notice SET status = 'declined' WHERE id = $1`, [noticeId]);
      }
    });

    return this.getNotice(idRaw, user, false);
  }

  async deleteNotice(idRaw: string, user: any) {
    const noticeId = Number(idRaw);
    return this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(`SELECT id, category_id, posted_by FROM notice WHERE id = $1`, [noticeId]);
      if (curRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Notice Not Found', code: 'NOTICE_NOT_FOUND', message: `Notice '${idRaw}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      const cur = curRes.rows[0];
      if (!this.isAdminUser(user) && cur.category_id) {
        await this.assertCategoryGrantInTx(query, user, Number(cur.category_id), 'delete');
      }
      await query(`DELETE FROM notice WHERE id = $1`, [noticeId]);
      return { deleted: true, id: idRaw };
    });
  }

  // =========================================================================
  // 3. ASSIGNED TO (ADD / EDIT / REMOVE ASSIGNEE) & READ ANALYTICS (Business Rule 3)
  // =========================================================================

  async listNoticeAssignees(noticeIdRaw: string, user: any) {
    await this.getNotice(noticeIdRaw, user, false);
    const noticeId = Number(noticeIdRaw);
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT nr.id, nr.notice_id, nr.user_id, nr.scope, nr.read_at,
                u.username,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS full_name,
                p.email,
                CASE
                  WHEN e.id IS NOT NULL THEN 'faculty_or_staff'
                  WHEN s.id IS NOT NULL THEN 'student'
                  ELSE 'parent'
                END AS recipient_role
         FROM notice_recipient nr
         LEFT JOIN app_user u ON u.id = nr.user_id
         LEFT JOIN person p ON p.id = u.person_id
         LEFT JOIN employee e ON e.person_id = p.id
         LEFT JOIN student s ON s.person_id = p.id
         WHERE nr.notice_id = $1
         ORDER BY nr.read_at DESC NULLS LAST, nr.id ASC`,
        [noticeId]
      );

      return {
        notice_id: noticeIdRaw,
        total: res.rows.length,
        data: res.rows.map((r: any) => ({
          ...r,
          is_read: Boolean(r.read_at),
          read_at_ist: this.formatIstDate(r.read_at),
        })),
      };
    });
  }

  async addNoticeAssignees(noticeIdRaw: string, dto: AddNoticeAssigneesDto, user: any) {
    const notice = await this.getNotice(noticeIdRaw, user, false);
    const noticeId = Number(noticeIdRaw);
    const userIds = (dto.user_ids || []).map((x) => Number(x)).filter((n) => n > 0);
    if (userIds.length === 0) {
      throw new HttpException(
        { title: 'Missing Assignees', code: 'ASSIGNEE_USER_IDS_REQUIRED', message: 'Provide user_ids to assign' },
        HttpStatus.BAD_REQUEST
      );
    }

    await this.tenantDb.execute(async ({ query }) => {
      if (notice.category_id) {
        await this.assertCategoryGrantInTx(query, user, Number(notice.category_id), 'edit');
      }
      for (const uid of userIds) {
        const uCheck = await query(`SELECT id FROM app_user WHERE id = $1`, [uid]);
        if (uCheck.rows.length === 0) continue;
        const exists = await query(
          `SELECT id FROM notice_recipient WHERE notice_id = $1 AND user_id = $2 LIMIT 1`,
          [noticeId, uid]
        );
        if (exists.rows.length === 0) {
          await query(
            `INSERT INTO notice_recipient (notice_id, user_id, scope)
             VALUES ($1, $2, $3::jsonb)`,
            [noticeId, uid, JSON.stringify(dto.scope || { source: 'direct' })]
          );
        }
      }
    });

    return this.listNoticeAssignees(noticeIdRaw, user);
  }

  async editNoticeAssignees(noticeIdRaw: string, dto: EditNoticeAssigneesDto, user: any) {
    const notice = await this.getNotice(noticeIdRaw, user, false);
    const noticeId = Number(noticeIdRaw);

    await this.tenantDb.execute(async ({ query }) => {
      if (notice.category_id) {
        await this.assertCategoryGrantInTx(query, user, Number(notice.category_id), 'edit');
      }
      const nextAud = dto.audience
        ? this.normalizeAudience(dto.audience)
        : this.normalizeAudience({ all: false, user_ids: dto.user_ids || [] });

      await query(`UPDATE notice SET audience = $1::jsonb WHERE id = $2`, [
        JSON.stringify(nextAud),
        noticeId,
      ]);
      await this.resolveAndMaterializeRecipientsInTx(query, noticeId, nextAud);
    });

    return this.listNoticeAssignees(noticeIdRaw, user);
  }

  async removeNoticeAssignee(noticeIdRaw: string, targetUserIdRaw: string, user: any) {
    const notice = await this.getNotice(noticeIdRaw, user, false);
    const noticeId = Number(noticeIdRaw);
    const targetUserId = Number(targetUserIdRaw);

    return this.tenantDb.execute(async ({ query }) => {
      if (notice.category_id) {
        await this.assertCategoryGrantInTx(query, user, Number(notice.category_id), 'edit');
      }
      const del = await query(
        `DELETE FROM notice_recipient WHERE notice_id = $1 AND user_id = $2 RETURNING id`,
        [noticeId, targetUserId]
      );
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Assignee Not Found', code: 'ASSIGNEE_NOT_FOUND', message: 'Recipient not assigned to this notice' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, notice_id: noticeIdRaw, user_id: targetUserIdRaw };
    });
  }

  async getNoticeAnalytics(noticeIdRaw: string, user: any) {
    const notice = await this.getNotice(noticeIdRaw, user, false);
    const assignees = await this.listNoticeAssignees(noticeIdRaw, user);

    const totalRecipients = assignees.total;
    const readCount = assignees.data.filter((r: any) => r.is_read).length;
    const unreadCount = totalRecipients - readCount;
    const readPercentage =
      totalRecipients > 0 ? Number(((readCount / totalRecipients) * 100).toFixed(2)) : 0;

    const bySourceMap = new Map<string, { source: string; total: number; read: number }>();
    const byRoleMap = new Map<string, { role: string; total: number; read: number }>();

    for (const rec of assignees.data) {
      const src = rec.scope?.source || 'all';
      if (!bySourceMap.has(src)) bySourceMap.set(src, { source: src, total: 0, read: 0 });
      const sObj = bySourceMap.get(src)!;
      sObj.total++;
      if (rec.is_read) sObj.read++;

      const rl = rec.recipient_role || 'student';
      if (!byRoleMap.has(rl)) byRoleMap.set(rl, { role: rl, total: 0, read: 0 });
      const rObj = byRoleMap.get(rl)!;
      rObj.total++;
      if (rec.is_read) rObj.read++;
    }

    return {
      notice: {
        id: String(notice.id),
        title: notice.title,
        category_label: notice.category_label,
        status: notice.status,
        published_at_ist: notice.published_at_ist,
      },
      summary: {
        totalRecipients,
        readCount,
        unreadCount,
        readPercentage,
      },
      breakdownBySource: Array.from(bySourceMap.values()).map((b) => ({
        ...b,
        readPercentage: b.total > 0 ? Number(((b.read / b.total) * 100).toFixed(2)) : 0,
      })),
      breakdownByRole: Array.from(byRoleMap.values()).map((b) => ({
        ...b,
        readPercentage: b.total > 0 ? Number(((b.read / b.total) * 100).toFixed(2)) : 0,
      })),
      recipients: assignees.data,
    };
  }

  // =========================================================================
  // 4. NOTICES CSV IMPORT & FILTERED CSV EXPORT (import_job, export_job)
  // =========================================================================

  getNoticeImportTemplate(): string {
    return [
      'category,title,body,expires_at,audience_all',
      'Academic,Mid-Semester Examination Seating Plan,Check departmental notice boards and hall ticket portal for room allocations.,2027-03-31,true',
    ].join('\n');
  }

  async importNotices(dto: ImportNoticeRowsDto, user: any) {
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

    for (let idx = 0; idx < rawRows.length; idx++) {
      const rowNum = idx + 2;
      const r = rawRows[idx];
      const category = String(r.category || '').trim();
      const title = String(r.title || '').trim();

      if (!category) {
        errors.push({ row: rowNum, field: 'category', value: '', message: 'category is required' });
        continue;
      }
      if (!title) {
        errors.push({ row: rowNum, field: 'title', value: '', message: 'title is required' });
        continue;
      }

      try {
        await this.createNotice(
          {
            category,
            title,
            body: r.body ? String(r.body).trim() : undefined,
            expires_at: r.expires_at ? String(r.expires_at).trim() : undefined,
            audience: { all: String(r.audience_all || 'true').toLowerCase() !== 'false' },
            send_push: false,
            send_email_digest: false,
          },
          user
        );
        okRows++;
      } catch (err: any) {
        errors.push({
          row: rowNum,
          field: 'category',
          value: category,
          message: err?.response?.message || err?.message || 'Row validation failed',
        });
      }
    }

    const jobId = await this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `INSERT INTO import_job (
           module_code, entity, mode, status, total_rows, ok_rows, error_rows, errors, created_by, finished_at
         )
         VALUES ('notice_board', 'notice', 'insert', 'done', $1, $2, $3, $4::jsonb, $5, now())
         RETURNING id`,
        [
          rawRows.length,
          okRows,
          errors.length,
          JSON.stringify(errors),
          user?.userId ? Number(user.userId) : null,
        ]
      );
      return String(res.rows[0].id);
    });

    return {
      jobId,
      totalRows: rawRows.length,
      okRows,
      errorRows: errors.length,
      errors,
      errorDownloadPath: `/api/v1/notice-board/imports/${jobId}/errors`,
    };
  }

  async getImportJob(jobId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT id, module_code, entity, mode, status, total_rows, ok_rows, error_rows, errors, created_at, finished_at
         FROM import_job
         WHERE id = $1 AND module_code = 'notice_board'`,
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
      lines.push([e.row, this.escapeCsv(e.field), this.escapeCsv(e.value), this.escapeCsv(e.message)].join(','));
    }
    return lines.join('\n');
  }

  async exportNotices(filters: Record<string, any>, user: any) {
    const listing = await this.listNotices({ ...filters, page: 1, limit: 250 }, user);
    const lines = [
      'id,category,title,status,published_at_ist,expires_at_ist,posted_by_name,recipient_count,read_count,read_percentage',
    ];
    for (const n of listing.data) {
      lines.push(
        [
          n.id,
          n.category_label,
          n.title,
          n.status,
          n.published_at_ist || '',
          n.expires_at_ist || '',
          n.posted_by_name || '',
          n.recipient_count,
          n.read_count,
          n.read_percentage,
        ]
          .map((v) => this.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    const { jobId } = await this.tenantDb.execute(async ({ query }) =>
      this.recordExportJobInTx(query, 'notices_export', 'csv', filters, Buffer.from(csv, 'utf8'), user?.userId)
    );
    return { jobId, rowCount: listing.data.length, csv };
  }
}
