import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { TenantDbService } from '../database/tenant-db.service.js';
import {
  CreateSupportTicketDto,
  UpdateSupportTicketDto,
  ImportSupportTicketsDto,
  UpsertHelpdeskCoordinatorDto,
  ImportCoordinatorsDto,
} from './dto/help-desk.dto.js';

@Injectable()
export class HelpDeskCoreService {
  constructor(private tenantDb: TenantDbService) {}

  // =========================================================================
  // HELPERS: IST DATES, CSV, WORKER PDF BUFFER, IMPORT/EXPORT JOBS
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

  public formatIstDateTime(val?: string | Date | null): string | null {
    if (!val) return null;
    const d = typeof val === 'string' ? new Date(val) : val;
    if (Number.isNaN(d.getTime())) return String(val);
    const datePart = this.formatIstDate(d);
    const timePart = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d);
    return `${datePart}, ${timePart} IST`;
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

    const streamContent = `BT /F1 10 Tf 36 760 Td (${plainText || 'Campus ERP Help Desk Document'}) Tj ET`;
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
        `exports/help_desk/${Date.now()}_${reportCode}.${format}`,
        `${reportCode}.${format}`,
        mime,
        contentBuffer.byteLength,
        actorUserId ? Number(actorUserId) : null,
      ]
    );

    const jobRes = await query(
      `INSERT INTO export_job (module_code, report_code, format, filters, status, file_id, created_by)
       VALUES ('help_desk', $1, $2, $3::jsonb, 'done', $4, $5)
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

  public async recordImportJobInTx(
    query: (text: string, params?: any[]) => Promise<any>,
    entity: string,
    totalRows: number,
    okRows: number,
    errors: Array<{ row: number; field: string; value: string; message: string }>,
    actorUserId?: string
  ): Promise<string> {
    const res = await query(
      `INSERT INTO import_job (
         module_code, entity, mode, status, total_rows, ok_rows, error_rows, errors, created_by, finished_at
       )
       VALUES ('help_desk', $1, 'insert', 'done', $2, $3, $4, $5::jsonb, $6, now())
       RETURNING id`,
      [
        entity,
        totalRows,
        okRows,
        errors.length,
        JSON.stringify(errors),
        actorUserId ? Number(actorUserId) : null,
      ]
    );
    return String(res.rows[0].id);
  }

  async getImportJob(jobId: string): Promise<Record<string, any>> {
    const id = Number(jobId);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException(
        { title: 'Import Job Not Found', code: 'IMPORT_JOB_NOT_FOUND', message: `Import job '${jobId}' not found` },
        HttpStatus.NOT_FOUND
      );
    }
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT id, module_code, entity, mode, status, total_rows, ok_rows, error_rows, errors, created_at, finished_at
         FROM import_job
         WHERE id = $1 AND module_code = 'help_desk'`,
        [id]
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

  // =========================================================================
  // BUSINESS RULE 2: CO-ORDINATORS ARE THE ONLY USERS WHO CAN RAISE TICKETS FOR THEIR MODULES
  // =========================================================================

  public async getCallerCoordinatorProfileInTx(
    query: (text: string, params?: any[]) => Promise<any>,
    user: any
  ): Promise<{ employeeId: number | null; employeeCode: string | null; modules: string[] }> {
    if (!user?.userId) {
      return { employeeId: null, employeeCode: null, modules: [] };
    }
    const res = await query(
      `SELECT e.id AS employee_id, e.employee_code, hc.modules
       FROM app_user u
       JOIN employee e ON e.person_id = u.person_id
       LEFT JOIN helpdesk_coordinator hc ON hc.employee_id = e.id
       WHERE u.id = $1
       LIMIT 1`,
      [Number(user.userId)]
    );
    if (res.rows.length === 0) {
      return { employeeId: null, employeeCode: null, modules: [] };
    }
    const row = res.rows[0];
    return {
      employeeId: Number(row.employee_id),
      employeeCode: row.employee_code || null,
      modules: Array.isArray(row.modules) ? row.modules : [],
    };
  }

  public async assertCoordinatorForModuleInTx(
    query: (text: string, params?: any[]) => Promise<any>,
    user: any,
    moduleRaw?: string
  ): Promise<{ coordinatorEmployeeId: number; normalizedModule: string }> {
    const normalizedModule = (moduleRaw || '').trim().toLowerCase();
    if (!normalizedModule) {
      throw new HttpException(
        {
          title: 'Module Required',
          code: 'TICKET_MODULE_REQUIRED',
          message: 'A target module code is required when raising a support ticket.',
        },
        HttpStatus.BAD_REQUEST
      );
    }

    const profile = await this.getCallerCoordinatorProfileInTx(query, user);
    const lowerModules = profile.modules.map((m) => String(m).trim().toLowerCase());
    const isAuthorizedCoordinator =
      profile.employeeId !== null &&
      (lowerModules.includes(normalizedModule) || lowerModules.includes('*'));

    if (!isAuthorizedCoordinator || !profile.employeeId) {
      throw new HttpException(
        {
          title: 'Not Module Co-ordinator',
          code: 'NOT_MODULE_COORDINATOR',
          message: `Co-ordinators are the only users who can raise tickets for their modules. You are not an assigned co-ordinator for '${normalizedModule}'.`,
        },
        HttpStatus.FORBIDDEN
      );
    }

    return {
      coordinatorEmployeeId: profile.employeeId,
      normalizedModule,
    };
  }

  // =========================================================================
  // 1. DASHBOARD OVERVIEW & RECENT UPDATES (Admin Dashboard + Faculty App)
  // =========================================================================

  async getDashboardOverview(user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const ticketStatsRes = await query(
        `SELECT
           COUNT(*)::int AS total_tickets,
           COUNT(*) FILTER (WHERE status = 'open')::int AS open_tickets,
           COUNT(*) FILTER (WHERE status = 'in_progress')::int AS in_progress_tickets,
           COUNT(*) FILTER (WHERE status = 'resolved')::int AS resolved_tickets,
           COUNT(*) FILTER (WHERE status = 'closed')::int AS closed_tickets,
           COUNT(*) FILTER (WHERE raised_by = $1)::int AS my_raised_tickets
         FROM support_ticket`,
        [user?.userId ? Number(user.userId) : -1]
      );
      const trainingStatsRes = await query(
        `SELECT
           COUNT(*)::int AS total_trainings,
           COUNT(*) FILTER (WHERE status = 'scheduled')::int AS scheduled_trainings,
           COUNT(*) FILTER (WHERE status = 'done')::int AS completed_trainings,
           COUNT(*) FILTER (WHERE status = 'cancelled')::int AS cancelled_trainings
         FROM module_training_session`
      );
      const coordStatsRes = await query(
        `SELECT
           COUNT(*)::int AS coordinators_count,
           COALESCE((
             SELECT COUNT(DISTINCT mod)
             FROM helpdesk_coordinator hc2, unnest(hc2.modules) AS mod
           ), 0)::int AS covered_modules_count
         FROM helpdesk_coordinator`
      );
      const referralStatsRes = await query(
        `SELECT
           COUNT(*)::int AS total_referrals,
           COUNT(*) FILTER (WHERE status = 'converted')::int AS converted_referrals,
           COALESCE(SUM(reward_points), 0)::int AS total_reward_points
         FROM referral`
      );
      const kindBreakdownRes = await query(
        `SELECT COALESCE(kind, 'issue') AS kind, COUNT(*)::int AS count
         FROM support_ticket
         GROUP BY COALESCE(kind, 'issue')
         ORDER BY count DESC`
      );
      const statusBreakdownRes = await query(
        `SELECT status, COUNT(*)::int AS count
         FROM support_ticket
         GROUP BY status
         ORDER BY count DESC`
      );
      const moduleBreakdownRes = await query(
        `SELECT
           mc.code AS module_code,
           mc.name AS module_name,
           mc.suite,
           (SELECT COUNT(*)::int FROM support_ticket st WHERE st.module = mc.code) AS ticket_count,
           (SELECT COUNT(*)::int FROM support_ticket st WHERE st.module = mc.code AND st.status IN ('open', 'in_progress')) AS open_ticket_count,
           (SELECT COUNT(*)::int FROM module_training_session mts WHERE mts.module_code = mc.code AND mts.status != 'cancelled') AS training_count,
           EXISTS (
             SELECT 1 FROM helpdesk_coordinator hc
             WHERE mc.code = ANY(hc.modules) OR '*' = ANY(hc.modules)
           ) AS has_coordinator
         FROM module_catalog mc
         LEFT JOIN tenant_module tm ON tm.module_code = mc.code
         WHERE mc.is_core = true OR COALESCE(tm.enabled, false) = true
         ORDER BY ticket_count DESC, mc.name ASC
         LIMIT 25`
      );
      const enabledModulesRes = await query(
        `SELECT mc.code, mc.name, mc.suite, mc.is_core
         FROM module_catalog mc
         LEFT JOIN tenant_module tm ON tm.module_code = mc.code
         WHERE mc.is_core = true OR COALESCE(tm.enabled, false) = true
         ORDER BY mc.suite ASC, mc.name ASC`
      );
      const libSettingRes = await query(
        `SELECT value FROM module_setting
         WHERE module_code = 'help_desk' AND key = 'library_auto_scan_out'
         LIMIT 1`
      );
      const callerCoord = await this.getCallerCoordinatorProfileInTx(query, user);

      const recentUpdates = await this.queryRecentUpdatesInTx(query, { category: 'all', limit: 12 });

      return {
        moduleOverview: {
          enabledModulesCount: enabledModulesRes.rows.length,
          enabledModules: enabledModulesRes.rows,
          myCoordinatorProfile: {
            isCoordinator: callerCoord.modules.length > 0,
            employeeId: callerCoord.employeeId ? String(callerCoord.employeeId) : null,
            employeeCode: callerCoord.employeeCode,
            modules: callerCoord.modules,
          },
          libraryAutoScanOut: libSettingRes.rows[0]?.value || {
            enabled: true,
            scan_out_time: '20:00',
            grace_minutes: 15,
            notify_members: true,
            weekend_scan_out_time: '18:00',
          },
        },
        kpis: {
          ...ticketStatsRes.rows[0],
          ...trainingStatsRes.rows[0],
          ...coordStatsRes.rows[0],
          ...referralStatsRes.rows[0],
        },
        ticketsByKind: kindBreakdownRes.rows,
        ticketsByStatus: statusBreakdownRes.rows,
        moduleBreakdown: moduleBreakdownRes.rows,
        recentUpdates,
      };
    });
  }

  public async queryRecentUpdatesInTx(
    query: (text: string, params?: any[]) => Promise<any>,
    filters: { category?: string; status?: string; search?: string; limit?: number }
  ) {
    const limit = filters.limit && filters.limit > 0 ? Math.min(filters.limit, 50) : 20;
    const cat = (filters.category || 'all').toLowerCase();
    const sParam = filters.search?.trim() ? `%${filters.search.trim()}%` : null;
    const statusParam = filters.status && filters.status !== 'all' ? filters.status.trim() : null;

    const items: Array<Record<string, any>> = [];

    if (cat === 'all' || cat === 'tickets' || cat === 'resolved') {
      const ticketRes = await query(
        `SELECT st.id, st.module, COALESCE(mc.name, st.module, 'General') AS module_name,
                st.subject AS title, st.kind, st.status, st.created_at, st.resolved_at,
                TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) AS actor_name
         FROM support_ticket st
         LEFT JOIN module_catalog mc ON mc.code = st.module
         LEFT JOIN app_user u ON u.id = st.raised_by
         LEFT JOIN person p ON p.id = u.person_id
         WHERE ($1::text IS NULL OR st.subject ILIKE $1 OR st.body ILIKE $1)
           AND ($2::text IS NULL OR st.status = $2)
           AND ($3::boolean IS FALSE OR st.status IN ('resolved', 'closed'))
         ORDER BY COALESCE(st.resolved_at, st.created_at) DESC, st.id DESC
         LIMIT $4`,
        [sParam, statusParam, cat === 'resolved', limit]
      );
      for (const r of ticketRes.rows) {
        const ts = r.resolved_at || r.created_at;
        items.push({
          item_type: 'ticket',
          id: String(r.id),
          module_code: r.module,
          module_name: r.module_name,
          title: r.title,
          subtitle: `${(r.kind || 'issue').toUpperCase()} • Raised by ${r.actor_name || 'Staff'}`,
          status: r.status,
          timestamp: ts,
          timestamp_ist: this.formatIstDateTime(ts),
        });
      }
    }

    if (cat === 'all' || cat === 'demos') {
      const demoRes = await query(
        `SELECT mts.id, mts.module_code, COALESCE(mc.name, mts.module_code) AS module_name,
                mts.mode, mts.status, mts.scheduled_at, mts.meeting_link,
                TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) AS actor_name
         FROM module_training_session mts
         LEFT JOIN module_catalog mc ON mc.code = mts.module_code
         LEFT JOIN app_user u ON u.id = mts.requested_by
         LEFT JOIN person p ON p.id = u.person_id
         WHERE ($1::text IS NULL OR COALESCE(mc.name, mts.module_code) ILIKE $1 OR mts.mode ILIKE $1)
           AND ($2::text IS NULL OR mts.status = $2)
         ORDER BY mts.scheduled_at DESC, mts.id DESC
         LIMIT $3`,
        [sParam, statusParam, limit]
      );
      for (const r of demoRes.rows) {
        items.push({
          item_type: 'demo',
          id: String(r.id),
          module_code: r.module_code,
          module_name: r.module_name,
          title: `${r.module_name} Training / Demo (${r.mode})`,
          subtitle: `Requested by ${r.actor_name || 'Staff'}`,
          status: r.status,
          timestamp: r.scheduled_at,
          timestamp_ist: this.formatIstDateTime(r.scheduled_at),
        });
      }
    }

    items.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    return items.slice(0, limit);
  }

  async getRecentUpdates(filters: { category?: string; status?: string; search?: string; limit?: number }) {
    return this.tenantDb.execute(async ({ query }) => {
      const data = await this.queryRecentUpdatesInTx(query, filters);
      return { data, total: data.length };
    });
  }

  // =========================================================================
  // 2. SERVICE REQUESTS & QUERY LOGBOOK (support_ticket)
  // =========================================================================

  async listTickets(
    filters: {
      search?: string;
      module?: string;
      kind?: string;
      status?: string;
      coordinator_id?: string;
      scope?: string; // 'all' | 'my_raised' | 'my_coordinated'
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
      created_at: 'st.created_at',
      resolved_at: 'st.resolved_at',
      subject: 'st.subject',
      module: 'st.module',
      status: 'st.status',
      kind: 'st.kind',
      id: 'st.id',
    };
    const sortCol = allowedSort[filters.sortBy || 'id'] || 'st.id';
    const sortDir = filters.sortDir?.toLowerCase() === 'asc' ? 'ASC' : 'DESC';

    return this.tenantDb.execute(async ({ query }) => {
      const callerCoord = await this.getCallerCoordinatorProfileInTx(query, user);
      const params: any[] = [];
      const add = (v: any) => {
        params.push(v);
        return `$${params.length}`;
      };
      const clauses: string[] = ['1=1'];

      if (filters.search && filters.search.trim()) {
        const p = add(`%${filters.search.trim()}%`);
        clauses.push(
          `(st.subject ILIKE ${p} OR st.body ILIKE ${p} OR COALESCE(st.module, '') ILIKE ${p} OR COALESCE(mc.name, '') ILIKE ${p})`
        );
      }
      if (filters.module && filters.module !== 'all') {
        const p = add(filters.module.trim().toLowerCase());
        clauses.push(`LOWER(COALESCE(st.module, '')) = ${p}`);
      }
      if (filters.kind && filters.kind !== 'all') {
        const p = add(filters.kind.trim());
        clauses.push(`st.kind = ${p}`);
      }
      if (filters.status && filters.status !== 'all') {
        const p = add(filters.status.trim());
        clauses.push(`st.status = ${p}`);
      }
      if (filters.coordinator_id && filters.coordinator_id !== 'all') {
        const p = add(Number(filters.coordinator_id));
        clauses.push(`st.coordinator_id = ${p}`);
      }
      if (filters.scope === 'my_raised' && user?.userId) {
        const p = add(Number(user.userId));
        clauses.push(`st.raised_by = ${p}`);
      } else if (filters.scope === 'my_coordinated') {
        const p = add(callerCoord.employeeId || -1);
        clauses.push(`st.coordinator_id = ${p}`);
      }

      const whereSql = clauses.join(' AND ');
      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM support_ticket st
         LEFT JOIN module_catalog mc ON mc.code = st.module
         WHERE ${whereSql}`,
        params
      );
      const total = countRes.rows[0]?.total || 0;

      const limitIdx = params.length + 1;
      const offsetIdx = params.length + 2;
      const rowsRes = await query(
        `SELECT
           st.id, st.raised_by, st.module, st.subject, st.body, st.kind, st.status,
           st.created_at, st.coordinator_id, st.resolved_at,
           COALESCE(mc.name, st.module, 'General') AS module_name,
           TRIM(COALESCE(rp.first_name, '') || ' ' || COALESCE(rp.last_name, '')) AS raised_by_name,
           ru.username AS raised_by_username,
           TRIM(COALESCE(cp.first_name, '') || ' ' || COALESCE(cp.last_name, '')) AS coordinator_name,
           ce.employee_code AS coordinator_employee_code
         FROM support_ticket st
         LEFT JOIN module_catalog mc ON mc.code = st.module
         LEFT JOIN app_user ru ON ru.id = st.raised_by
         LEFT JOIN person rp ON rp.id = ru.person_id
         LEFT JOIN employee ce ON ce.id = st.coordinator_id
         LEFT JOIN person cp ON cp.id = ce.person_id
         WHERE ${whereSql}
         ORDER BY ${sortCol} ${sortDir}, st.id DESC
         LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
        [...params, limit, offset]
      );

      return {
        data: rowsRes.rows.map((r: any) => {
          const turnaroundHours =
            r.resolved_at && r.created_at
              ? Number(
                  ((new Date(r.resolved_at).getTime() - new Date(r.created_at).getTime()) / 3600000).toFixed(1)
                )
              : null;
          return {
            ...r,
            created_at_ist: this.formatIstDate(r.created_at),
            created_datetime_ist: this.formatIstDateTime(r.created_at),
            resolved_at_ist: this.formatIstDate(r.resolved_at),
            resolved_datetime_ist: this.formatIstDateTime(r.resolved_at),
            turnaround_hours: turnaroundHours,
          };
        }),
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      };
    });
  }

  async getTicket(idRaw: string): Promise<Record<string, any>> {
    const id = Number(idRaw);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException(
        { title: 'Ticket Not Found', code: 'SUPPORT_TICKET_NOT_FOUND', message: `Ticket '${idRaw}' not found` },
        HttpStatus.NOT_FOUND
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT
           st.id, st.raised_by, st.module, st.subject, st.body, st.kind, st.status,
           st.created_at, st.coordinator_id, st.resolved_at,
           COALESCE(mc.name, st.module, 'General') AS module_name,
           TRIM(COALESCE(rp.first_name, '') || ' ' || COALESCE(rp.last_name, '')) AS raised_by_name,
           ru.username AS raised_by_username,
           TRIM(COALESCE(cp.first_name, '') || ' ' || COALESCE(cp.last_name, '')) AS coordinator_name,
           ce.employee_code AS coordinator_employee_code
         FROM support_ticket st
         LEFT JOIN module_catalog mc ON mc.code = st.module
         LEFT JOIN app_user ru ON ru.id = st.raised_by
         LEFT JOIN person rp ON rp.id = ru.person_id
         LEFT JOIN employee ce ON ce.id = st.coordinator_id
         LEFT JOIN person cp ON cp.id = ce.person_id
         WHERE st.id = $1`,
        [id]
      );

      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Ticket Not Found', code: 'SUPPORT_TICKET_NOT_FOUND', message: `Ticket '${idRaw}' not found` },
          HttpStatus.NOT_FOUND
        );
      }

      const r = res.rows[0];
      return {
        ...r,
        created_at_ist: this.formatIstDate(r.created_at),
        created_datetime_ist: this.formatIstDateTime(r.created_at),
        resolved_at_ist: this.formatIstDate(r.resolved_at),
        resolved_datetime_ist: this.formatIstDateTime(r.resolved_at),
      };
    });
  }

  async createTicket(dto: CreateSupportTicketDto, user: any): Promise<Record<string, any>> {
    if (!dto.subject || !dto.subject.trim()) {
      throw new HttpException(
        { title: 'Subject Required', code: 'TICKET_SUBJECT_REQUIRED', message: 'Ticket subject is required.' },
        HttpStatus.BAD_REQUEST
      );
    }
    if (!dto.body || !dto.body.trim()) {
      throw new HttpException(
        { title: 'Description Required', code: 'TICKET_BODY_REQUIRED', message: 'Ticket description is required.' },
        HttpStatus.BAD_REQUEST
      );
    }

    const allowedKinds = new Set(['issue', 'question', 'enhancement']);
    const kind = dto.kind || 'issue';
    if (!allowedKinds.has(kind)) {
      throw new HttpException(
        {
          title: 'Invalid Ticket Kind',
          code: 'INVALID_TICKET_KIND',
          message: 'Ticket kind must be issue, question, or enhancement.',
        },
        HttpStatus.BAD_REQUEST
      );
    }

    const createdId = await this.tenantDb.execute(async ({ query }) => {
      // Business Rule 2: Co-ordinators are the only users who can raise tickets for their modules
      const { coordinatorEmployeeId, normalizedModule } = await this.assertCoordinatorForModuleInTx(
        query,
        user,
        dto.module
      );

      const ins = await query(
        `INSERT INTO support_ticket (raised_by, module, subject, body, kind, status, coordinator_id)
         VALUES ($1, $2, $3, $4, $5, 'open', $6)
         RETURNING id`,
        [
          Number(user.userId),
          normalizedModule,
          dto.subject.trim(),
          dto.body.trim(),
          kind,
          coordinatorEmployeeId,
        ]
      );
      return String(ins.rows[0].id);
    });

    return this.getTicket(createdId);
  }

  async updateTicket(idRaw: string, dto: UpdateSupportTicketDto): Promise<Record<string, any>> {
    const existing = await this.getTicket(idRaw);
    const id = Number(existing.id);

    if (dto.kind && !['issue', 'question', 'enhancement'].includes(dto.kind)) {
      throw new HttpException(
        { title: 'Invalid Ticket Kind', code: 'INVALID_TICKET_KIND', message: 'Invalid ticket kind.' },
        HttpStatus.BAD_REQUEST
      );
    }
    if (dto.status && !['open', 'in_progress', 'resolved', 'closed'].includes(dto.status)) {
      throw new HttpException(
        { title: 'Invalid Ticket Status', code: 'INVALID_TICKET_STATUS', message: 'Invalid ticket status.' },
        HttpStatus.BAD_REQUEST
      );
    }

    await this.tenantDb.execute(async ({ query }) => {
      const nextStatus = dto.status || existing.status;
      const shouldResolve = nextStatus === 'resolved' || nextStatus === 'closed';
      await query(
        `UPDATE support_ticket
         SET subject = COALESCE($1, subject),
             body = COALESCE($2, body),
             kind = COALESCE($3, kind),
             status = $4,
             resolved_at = CASE
               WHEN $5::boolean IS TRUE THEN COALESCE(resolved_at, now())
               ELSE NULL
             END
         WHERE id = $6`,
        [
          dto.subject?.trim() || null,
          dto.body?.trim() || null,
          dto.kind || null,
          nextStatus,
          shouldResolve,
          id,
        ]
      );
    });

    return this.getTicket(idRaw);
  }

  async deleteTicket(idRaw: string) {
    const existing = await this.getTicket(idRaw);
    return this.tenantDb.execute(async ({ query }) => {
      await query(`DELETE FROM support_ticket WHERE id = $1`, [Number(existing.id)]);
      return { deleted: true, id: idRaw };
    });
  }

  getTicketImportTemplate(): string {
    return [
      'module,kind,subject,body',
      'library,question,Library Scan-Out Grace Window Verification,Please confirm evening automatic scan-out job schedule for reading hall.',
    ].join('\n');
  }

  async importTickets(dto: ImportSupportTicketsDto, user: any) {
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
      const mod = String(r.module || '').trim();
      const subject = String(r.subject || '').trim();
      const body = String(r.body || '').trim();
      const kind = String(r.kind || 'issue').trim().toLowerCase() as any;

      if (!mod) {
        errors.push({ row: rowNum, field: 'module', value: '', message: 'module is required' });
        continue;
      }
      if (!subject) {
        errors.push({ row: rowNum, field: 'subject', value: '', message: 'subject is required' });
        continue;
      }
      if (!body) {
        errors.push({ row: rowNum, field: 'body', value: '', message: 'body is required' });
        continue;
      }
      if (!['issue', 'question', 'enhancement'].includes(kind)) {
        errors.push({
          row: rowNum,
          field: 'kind',
          value: kind,
          message: 'kind must be issue, question, or enhancement',
        });
        continue;
      }

      try {
        await this.createTicket({ module: mod, subject, body, kind }, user);
        okRows++;
      } catch (err: any) {
        errors.push({
          row: rowNum,
          field: 'module',
          value: mod,
          message: err?.response?.message || err?.message || 'Row validation failed',
        });
      }
    }

    const jobId = await this.tenantDb.execute(async ({ query }) =>
      this.recordImportJobInTx(query, 'support_ticket', rawRows.length, okRows, errors, user?.userId)
    );

    return {
      jobId,
      totalRows: rawRows.length,
      okRows,
      errorRows: errors.length,
      errors,
      errorDownloadPath: `/api/v1/help-desk/imports/${jobId}/errors`,
    };
  }

  async exportTickets(filters: Record<string, any>, user: any) {
    const listing = await this.listTickets({ ...filters, page: 1, limit: 250 }, user);
    const lines = [
      'id,module,module_name,kind,subject,status,raised_by_name,coordinator_name,created_at_ist,resolved_at_ist',
    ];
    for (const t of listing.data) {
      lines.push(
        [
          t.id,
          t.module || '',
          t.module_name || '',
          t.kind || 'issue',
          t.subject,
          t.status,
          t.raised_by_name || '',
          t.coordinator_name || '',
          t.created_at_ist || '',
          t.resolved_at_ist || '',
        ]
          .map((v) => this.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    const { jobId } = await this.tenantDb.execute(async ({ query }) =>
      this.recordExportJobInTx(query, 'support_tickets_export', 'csv', filters, Buffer.from(csv, 'utf8'), user?.userId)
    );
    return { jobId, rowCount: listing.data.length, csv };
  }

  // =========================================================================
  // 3. CO-ORDINATORS (helpdesk_coordinator)
  // =========================================================================

  async getCoordinatorOptions() {
    return this.tenantDb.execute(async ({ query }) => {
      const employeesRes = await query(
        `SELECT e.id AS employee_id, e.employee_code, e.designation, e.staff_type,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS full_name,
                p.email, p.phone,
                d.name AS department_name,
                u.id AS user_id
         FROM employee e
         JOIN person p ON p.id = e.person_id
         LEFT JOIN department d ON d.id = e.department_id
         LEFT JOIN app_user u ON u.person_id = p.id
         WHERE e.left_on IS NULL
         ORDER BY p.first_name ASC, e.id ASC`
      );
      const modulesRes = await query(
        `SELECT mc.code, mc.name, mc.suite, mc.is_core,
                COALESCE(tm.enabled, mc.is_core) AS enabled
         FROM module_catalog mc
         LEFT JOIN tenant_module tm ON tm.module_code = mc.code
         ORDER BY mc.suite ASC, mc.name ASC`
      );
      const usersRes = await query(
        `SELECT u.id, u.username,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS full_name
         FROM app_user u
         JOIN person p ON p.id = u.person_id
         WHERE u.status = 'active'
         ORDER BY p.first_name ASC
         LIMIT 200`
      );

      return {
        employees: employeesRes.rows,
        modules: modulesRes.rows,
        users: usersRes.rows,
      };
    });
  }

  async listCoordinators(filters: {
    search?: string;
    module?: string;
    page?: number;
    limit?: number;
  }) {
    const page = filters.page && filters.page > 0 ? filters.page : 1;
    const limit = filters.limit && filters.limit > 0 ? Math.min(filters.limit, 250) : 50;
    const offset = (page - 1) * limit;

    return this.tenantDb.execute(async ({ query }) => {
      const params: any[] = [];
      const add = (v: any) => {
        params.push(v);
        return `$${params.length}`;
      };
      const clauses: string[] = ['1=1'];

      if (filters.search && filters.search.trim()) {
        const p = add(`%${filters.search.trim()}%`);
        clauses.push(
          `(p.first_name ILIKE ${p} OR COALESCE(p.last_name, '') ILIKE ${p} OR e.employee_code ILIKE ${p} OR COALESCE(d.name, '') ILIKE ${p})`
        );
      }
      if (filters.module && filters.module !== 'all') {
        const p = add(filters.module.trim().toLowerCase());
        clauses.push(`(${p} = ANY(hc.modules) OR '*' = ANY(hc.modules))`);
      }

      const whereSql = clauses.join(' AND ');
      const countRes = await query(
        `SELECT COUNT(*)::int AS total
         FROM helpdesk_coordinator hc
         JOIN employee e ON e.id = hc.employee_id
         JOIN person p ON p.id = e.person_id
         LEFT JOIN department d ON d.id = e.department_id
         WHERE ${whereSql}`,
        params
      );
      const total = countRes.rows[0]?.total || 0;

      const limitIdx = params.length + 1;
      const offsetIdx = params.length + 2;
      const rowsRes = await query(
        `SELECT hc.employee_id, hc.modules,
                e.employee_code, e.designation,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS employee_name,
                p.email, p.phone,
                d.name AS department_name,
                u.id AS user_id,
                (SELECT COUNT(*)::int FROM support_ticket st WHERE st.coordinator_id = hc.employee_id) AS total_tickets,
                (SELECT COUNT(*)::int FROM support_ticket st WHERE st.coordinator_id = hc.employee_id AND st.status IN ('open', 'in_progress')) AS open_tickets
         FROM helpdesk_coordinator hc
         JOIN employee e ON e.id = hc.employee_id
         JOIN person p ON p.id = e.person_id
         LEFT JOIN department d ON d.id = e.department_id
         LEFT JOIN app_user u ON u.person_id = p.id
         WHERE ${whereSql}
         ORDER BY p.first_name ASC, hc.employee_id ASC
         LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
        [...params, limit, offset]
      );

      return {
        data: rowsRes.rows,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      };
    });
  }

  async getCoordinator(employeeIdRaw: string): Promise<Record<string, any>> {
    const empId = Number(employeeIdRaw);
    if (!Number.isFinite(empId) || empId <= 0) {
      throw new HttpException(
        {
          title: 'Coordinator Not Found',
          code: 'COORDINATOR_NOT_FOUND',
          message: `Coordinator '${employeeIdRaw}' not found`,
        },
        HttpStatus.NOT_FOUND
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT hc.employee_id, hc.modules,
                e.employee_code, e.designation,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS employee_name,
                p.email, p.phone,
                d.name AS department_name,
                u.id AS user_id
         FROM helpdesk_coordinator hc
         JOIN employee e ON e.id = hc.employee_id
         JOIN person p ON p.id = e.person_id
         LEFT JOIN department d ON d.id = e.department_id
         LEFT JOIN app_user u ON u.person_id = p.id
         WHERE hc.employee_id = $1`,
        [empId]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          {
            title: 'Coordinator Not Found',
            code: 'COORDINATOR_NOT_FOUND',
            message: `Coordinator '${employeeIdRaw}' not found`,
          },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async upsertCoordinator(dto: UpsertHelpdeskCoordinatorDto): Promise<Record<string, any>> {
    const empId = Number(dto.employee_id);
    if (!Number.isFinite(empId) || empId <= 0) {
      throw new HttpException(
        { title: 'Invalid Employee', code: 'INVALID_EMPLOYEE_ID', message: 'Valid employee_id is required' },
        HttpStatus.BAD_REQUEST
      );
    }
    const cleanModules = Array.from(
      new Set(
        (Array.isArray(dto.modules) ? dto.modules : [])
          .map((m) => String(m).trim().toLowerCase())
          .filter((m) => m.length > 0)
      )
    );
    if (cleanModules.length === 0) {
      throw new HttpException(
        {
          title: 'Modules Required',
          code: 'COORDINATOR_MODULES_REQUIRED',
          message: 'Assign at least one module code to the co-ordinator.',
        },
        HttpStatus.BAD_REQUEST
      );
    }

    await this.tenantDb.execute(async ({ query }) => {
      const empCheck = await query(`SELECT id FROM employee WHERE id = $1`, [empId]);
      if (empCheck.rows.length === 0) {
        throw new HttpException(
          { title: 'Employee Not Found', code: 'EMPLOYEE_NOT_FOUND', message: 'Employee not found in this college' },
          HttpStatus.NOT_FOUND
        );
      }

      await query(
        `INSERT INTO helpdesk_coordinator (employee_id, modules)
         VALUES ($1, $2::text[])
         ON CONFLICT (employee_id) DO UPDATE SET modules = EXCLUDED.modules`,
        [empId, cleanModules]
      );
    });

    return this.getCoordinator(String(empId));
  }

  async deleteCoordinator(employeeIdRaw: string) {
    const existing = await this.getCoordinator(employeeIdRaw);
    return this.tenantDb.execute(async ({ query }) => {
      await query(`DELETE FROM helpdesk_coordinator WHERE employee_id = $1`, [Number(existing.employee_id)]);
      return { deleted: true, employee_id: String(existing.employee_id) };
    });
  }

  getCoordinatorImportTemplate(): string {
    return ['employee_code,modules', 'EMP-001,library|notice_board'].join('\n');
  }

  async importCoordinators(dto: ImportCoordinatorsDto, user: any) {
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
      const empCode = String(r.employee_code || '').trim();
      const modsRaw = String(r.modules || '').trim();

      if (!empCode) {
        errors.push({ row: rowNum, field: 'employee_code', value: '', message: 'employee_code is required' });
        continue;
      }
      const modules = modsRaw
        .split(/[|;,]/)
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      if (modules.length === 0) {
        errors.push({ row: rowNum, field: 'modules', value: modsRaw, message: 'modules list is required' });
        continue;
      }

      const empRes = await this.tenantDb.execute(({ query }) =>
        query(`SELECT id FROM employee WHERE LOWER(employee_code) = LOWER($1) LIMIT 1`, [empCode])
      );
      if (empRes.rows.length === 0) {
        errors.push({
          row: rowNum,
          field: 'employee_code',
          value: empCode,
          message: `Employee '${empCode}' not found`,
        });
        continue;
      }

      await this.upsertCoordinator({ employee_id: empRes.rows[0].id, modules });
      okRows++;
    }

    const jobId = await this.tenantDb.execute(async ({ query }) =>
      this.recordImportJobInTx(query, 'helpdesk_coordinator', rawRows.length, okRows, errors, user?.userId)
    );

    return {
      jobId,
      totalRows: rawRows.length,
      okRows,
      errorRows: errors.length,
      errors,
      errorDownloadPath: `/api/v1/help-desk/imports/${jobId}/errors`,
    };
  }

  async exportCoordinators(filters: Record<string, any>, user: any) {
    const listing = await this.listCoordinators({ ...filters, page: 1, limit: 250 });
    const lines = ['employee_id,employee_code,employee_name,department_name,modules,open_tickets,total_tickets'];
    for (const c of listing.data) {
      lines.push(
        [
          c.employee_id,
          c.employee_code || '',
          c.employee_name || '',
          c.department_name || '',
          Array.isArray(c.modules) ? c.modules.join('|') : '',
          c.open_tickets || 0,
          c.total_tickets || 0,
        ]
          .map((v) => this.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    const { jobId } = await this.tenantDb.execute(async ({ query }) =>
      this.recordExportJobInTx(query, 'coordinators_export', 'csv', filters, Buffer.from(csv, 'utf8'), user?.userId)
    );
    return { jobId, rowCount: listing.data.length, csv };
  }
}
