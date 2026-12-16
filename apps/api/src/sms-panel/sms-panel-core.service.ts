import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { TenantDbService } from '../database/tenant-db.service.js';
import {
  CreateSmsSenderIdDto,
  UpdateSmsSenderIdDto,
  ImportSmsSendersDto,
  CreateMessageTemplateDto,
  UpdateMessageTemplateDto,
  ImportMessageTemplatesDto,
} from './dto/sms-panel.dto.js';

@Injectable()
export class SmsPanelCoreService {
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

    const streamContent = `BT /F1 10 Tf 36 760 Td (${plainText || 'Campus ERP Messaging Delivery Report'}) Tj ET`;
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
        `exports/sms_panel/${Date.now()}_${reportCode}.${format}`,
        `${reportCode}.${format}`,
        mime,
        contentBuffer.byteLength,
        actorUserId ? Number(actorUserId) : null,
      ]
    );

    const jobRes = await query(
      `INSERT INTO export_job (module_code, report_code, format, filters, status, file_id, created_by)
       VALUES ('sms_panel', $1, $2, $3::jsonb, 'done', $4, $5)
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
       VALUES ('sms_panel', $1, 'insert', 'done', $2, $3, $4, $5::jsonb, $6, now())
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
         WHERE id = $1 AND module_code = 'sms_panel'`,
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
  // 1. SMS DASHBOARD OVERVIEW (integration_account, sms_sender_id, message_template, message)
  // =========================================================================

  async getDashboardOverview() {
    return this.tenantDb.execute(async ({ query }) => {
      const accountsRes = await query(
        `SELECT id, kind, provider, public_config, secret_ref, is_active,
                (institution_id IS NULL) AS is_platform_default
         FROM integration_account
         WHERE kind IN ('sms', 'email', 'whatsapp')
         ORDER BY (institution_id IS NULL) ASC, kind ASC, id ASC`
      );

      const senderStatsRes = await query(
        `SELECT
           COUNT(*)::int AS total_senders,
           COUNT(*) FILTER (WHERE status = 'approved')::int AS approved_senders,
           COUNT(*) FILTER (WHERE status = 'pending')::int AS pending_senders,
           COUNT(*) FILTER (WHERE status = 'rejected')::int AS rejected_senders
         FROM sms_sender_id`
      );

      const templateStatsRes = await query(
        `SELECT
           COUNT(*)::int AS total_templates,
           COUNT(*) FILTER (WHERE channel = 'sms' AND is_approved = true)::int AS approved_sms_templates,
           COUNT(*) FILTER (WHERE channel = 'email')::int AS email_templates,
           COUNT(*) FILTER (WHERE channel = 'whatsapp')::int AS whatsapp_templates
         FROM message_template`
      );

      const msgStatsRes = await query(
        `SELECT
           COUNT(*)::int AS total_messages,
           COUNT(*) FILTER (WHERE status = 'queued')::int AS queued_messages,
           COUNT(*) FILTER (WHERE status = 'sent')::int AS sent_messages,
           COUNT(*) FILTER (WHERE status = 'delivered')::int AS delivered_messages,
           COUNT(*) FILTER (WHERE status = 'failed')::int AS failed_messages,
           COALESCE(SUM(COALESCE(credits_used, 0)), 0)::int AS total_credits_used
         FROM message`
      );

      const channelBreakdownRes = await query(
        `SELECT
           channel,
           COUNT(*)::int AS total,
           COUNT(*) FILTER (WHERE status = 'delivered')::int AS delivered,
           COUNT(*) FILTER (WHERE status = 'failed')::int AS failed,
           COALESCE(SUM(COALESCE(credits_used, 0)), 0)::int AS credits_used
         FROM message
         GROUP BY channel
         ORDER BY total DESC`
      );

      const usersCountRes = await query(
        `SELECT COUNT(*)::int AS registered_users_count
         FROM access_grant
         WHERE module_code = 'sms_panel'`
      );

      const recentRes = await query(
        `SELECT m.id, m.channel, m.to_address, m.body, m.status, m.provider_ref,
                m.provider_message_id, m.credits_used, m.sent_at, m.delivered_at, m.error,
                mt.name AS template_name
         FROM message m
         LEFT JOIN message_template mt ON mt.id = m.template_id
         ORDER BY COALESCE(m.sent_at, now()) DESC, m.id DESC
         LIMIT 10`
      );

      const ms = msgStatsRes.rows[0] || {};
      const totalMsgs = Number(ms.total_messages || 0);
      const deliveredMsgs = Number(ms.delivered_messages || 0);
      const deliveryRatePct = totalMsgs > 0 ? Number(((deliveredMsgs / totalMsgs) * 100).toFixed(2)) : 0;

      return {
        integrations: accountsRes.rows.map((a: any) => ({
          id: String(a.id),
          kind: a.kind,
          provider: a.provider,
          public_config: a.public_config || {},
          secret_ref_masked: a.secret_ref ? `${String(a.secret_ref).slice(0, 12)}•••` : 'vault://configured',
          is_active: a.is_active,
          is_platform_default: a.is_platform_default,
        })),
        kpis: {
          ...senderStatsRes.rows[0],
          ...templateStatsRes.rows[0],
          ...ms,
          delivery_rate_pct: deliveryRatePct,
          registered_users_count: usersCountRes.rows[0]?.registered_users_count || 0,
        },
        channelBreakdown: channelBreakdownRes.rows,
        recentMessages: recentRes.rows.map((r: any) => ({
          ...r,
          sent_at_ist: this.formatIstDateTime(r.sent_at),
          delivered_at_ist: this.formatIstDateTime(r.delivered_at),
        })),
      };
    });
  }

  // =========================================================================
  // 2. SENDER IDs (sms_sender_id) — India TRAI DLT Headers
  // =========================================================================

  async listSenders(filters: {
    search?: string;
    status?: string;
    sortBy?: string;
    sortDir?: string;
    page?: number;
    limit?: number;
  }) {
    const page = filters.page && filters.page > 0 ? filters.page : 1;
    const limit = filters.limit && filters.limit > 0 ? Math.min(filters.limit, 250) : 25;
    const offset = (page - 1) * limit;

    const allowedSort: Record<string, string> = {
      sender_id: 's.sender_id',
      dlt_entity_id: 's.dlt_entity_id',
      status: 's.status',
      id: 's.id',
    };
    const sortCol = allowedSort[filters.sortBy || 'id'] || 's.id';
    const sortDir = filters.sortDir?.toLowerCase() === 'asc' ? 'ASC' : 'DESC';

    return this.tenantDb.execute(async ({ query }) => {
      const params: any[] = [];
      const add = (v: any) => {
        params.push(v);
        return `$${params.length}`;
      };
      const clauses: string[] = ['1=1'];

      if (filters.search && filters.search.trim()) {
        const p = add(`%${filters.search.trim()}%`);
        clauses.push(`(s.sender_id ILIKE ${p} OR COALESCE(s.dlt_entity_id, '') ILIKE ${p})`);
      }
      if (filters.status && filters.status !== 'all') {
        const p = add(filters.status.trim());
        clauses.push(`s.status = ${p}`);
      }

      const whereSql = clauses.join(' AND ');
      const countRes = await query(`SELECT COUNT(*)::int AS total FROM sms_sender_id s WHERE ${whereSql}`, params);
      const total = countRes.rows[0]?.total || 0;

      const limitIdx = params.length + 1;
      const offsetIdx = params.length + 2;
      const rowsRes = await query(
        `SELECT s.id, s.integration_account_id, s.sender_id, s.dlt_entity_id, s.status,
                ia.provider AS account_provider,
                (SELECT COUNT(*)::int FROM message_template mt WHERE mt.sender_id = s.id) AS template_count
         FROM sms_sender_id s
         LEFT JOIN integration_account ia ON ia.id = s.integration_account_id
         WHERE ${whereSql}
         ORDER BY ${sortCol} ${sortDir}, s.id DESC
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

  async getSender(idRaw: string): Promise<Record<string, any>> {
    const id = Number(idRaw);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException(
        { title: 'Sender ID Not Found', code: 'SENDER_ID_NOT_FOUND', message: `Sender ID '${idRaw}' not found` },
        HttpStatus.NOT_FOUND
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT s.id, s.integration_account_id, s.sender_id, s.dlt_entity_id, s.status,
                ia.provider AS account_provider
         FROM sms_sender_id s
         LEFT JOIN integration_account ia ON ia.id = s.integration_account_id
         WHERE s.id = $1`,
        [id]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Sender ID Not Found', code: 'SENDER_ID_NOT_FOUND', message: `Sender ID '${idRaw}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async createSender(dto: CreateSmsSenderIdDto): Promise<Record<string, any>> {
    const cleanHeader = (dto.sender_id || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{3,11}$/.test(cleanHeader)) {
      throw new HttpException(
        {
          title: 'Invalid Sender ID',
          code: 'INVALID_SENDER_ID_FORMAT',
          message: 'DLT Sender ID header must be 3 to 11 alphanumeric characters (typically 6 characters, e.g. CMPERP).',
        },
        HttpStatus.BAD_REQUEST
      );
    }

    const status = dto.status || 'pending';
    if (!['pending', 'approved', 'rejected'].includes(status)) {
      throw new HttpException(
        { title: 'Invalid Status', code: 'INVALID_SENDER_STATUS', message: 'Invalid sender status' },
        HttpStatus.BAD_REQUEST
      );
    }

    if (status === 'approved' && (!dto.dlt_entity_id || !dto.dlt_entity_id.trim())) {
      throw new HttpException(
        {
          title: 'DLT Entity ID Required',
          code: 'DLT_ENTITY_ID_REQUIRED',
          message: 'A valid TRAI DLT Entity ID is required to mark a Sender ID as approved.',
        },
        HttpStatus.BAD_REQUEST
      );
    }

    const createdId = await this.tenantDb.execute(async ({ query }) => {
      const dup = await query(`SELECT id FROM sms_sender_id WHERE UPPER(sender_id) = $1 LIMIT 1`, [cleanHeader]);
      if (dup.rows.length > 0) {
        throw new HttpException(
          {
            title: 'Duplicate Sender ID',
            code: 'SENDER_ID_EXISTS',
            message: `Sender ID '${cleanHeader}' is already registered for this college.`,
          },
          HttpStatus.CONFLICT
        );
      }

      let accountId: number | null = null;
      if (dto.integration_account_id) {
        const accRes = await query(`SELECT id FROM integration_account WHERE id = $1`, [
          Number(dto.integration_account_id),
        ]);
        if (accRes.rows.length > 0) accountId = Number(accRes.rows[0].id);
      } else {
        const defTwilio = await query(
          `SELECT id FROM integration_account
           WHERE kind = 'sms' AND LOWER(provider) = 'twilio' AND is_active = true
           ORDER BY (institution_id IS NULL) ASC, id ASC LIMIT 1`
        );
        if (defTwilio.rows.length > 0) accountId = Number(defTwilio.rows[0].id);
      }

      const ins = await query(
        `INSERT INTO sms_sender_id (integration_account_id, sender_id, dlt_entity_id, status)
         VALUES ($1, $2, $3, $4)
         RETURNING id`,
        [accountId, cleanHeader, dto.dlt_entity_id?.trim() || null, status]
      );
      return String(ins.rows[0].id);
    });

    return this.getSender(createdId);
  }

  async updateSender(idRaw: string, dto: UpdateSmsSenderIdDto): Promise<Record<string, any>> {
    const existing = await this.getSender(idRaw);
    const nextHeader = dto.sender_id ? dto.sender_id.trim().toUpperCase() : existing.sender_id;
    if (!/^[A-Z0-9]{3,11}$/.test(nextHeader)) {
      throw new HttpException(
        {
          title: 'Invalid Sender ID',
          code: 'INVALID_SENDER_ID_FORMAT',
          message: 'DLT Sender ID header must be 3 to 11 alphanumeric characters.',
        },
        HttpStatus.BAD_REQUEST
      );
    }

    const nextDltEntity =
      dto.dlt_entity_id !== undefined ? dto.dlt_entity_id?.trim() || null : existing.dlt_entity_id;
    const nextStatus = dto.status || existing.status;

    if (nextStatus === 'approved' && !nextDltEntity) {
      throw new HttpException(
        {
          title: 'DLT Entity ID Required',
          code: 'DLT_ENTITY_ID_REQUIRED',
          message: 'A valid TRAI DLT Entity ID is required to approve a Sender ID.',
        },
        HttpStatus.BAD_REQUEST
      );
    }

    await this.tenantDb.execute(async ({ query }) => {
      await query(
        `UPDATE sms_sender_id
         SET sender_id = $1,
             dlt_entity_id = $2,
             status = $3,
             integration_account_id = CASE WHEN $4::boolean THEN $5 ELSE integration_account_id END
         WHERE id = $6`,
        [
          nextHeader,
          nextDltEntity,
          nextStatus,
          dto.integration_account_id !== undefined,
          dto.integration_account_id ? Number(dto.integration_account_id) : null,
          Number(existing.id),
        ]
      );
    });

    return this.getSender(idRaw);
  }

  async deleteSender(idRaw: string) {
    const existing = await this.getSender(idRaw);
    return this.tenantDb.execute(async ({ query }) => {
      await query(`UPDATE message_template SET sender_id = NULL WHERE sender_id = $1`, [Number(existing.id)]);
      await query(`DELETE FROM sms_sender_id WHERE id = $1`, [Number(existing.id)]);
      return { deleted: true, id: idRaw };
    });
  }

  getSenderImportTemplate(): string {
    return ['sender_id,dlt_entity_id,status', 'CMPERP,1201159000001234567,approved'].join('\n');
  }

  async importSenders(dto: ImportSmsSendersDto, user: any) {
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
      const senderHeader = String(r.sender_id || '').trim();
      const dltEntity = String(r.dlt_entity_id || '').trim();
      const status = (String(r.status || 'pending').trim().toLowerCase() || 'pending') as any;

      if (!senderHeader) {
        errors.push({ row: rowNum, field: 'sender_id', value: '', message: 'sender_id is required' });
        continue;
      }

      try {
        await this.createSender({
          sender_id: senderHeader,
          dlt_entity_id: dltEntity || undefined,
          status,
        });
        okRows++;
      } catch (err: any) {
        errors.push({
          row: rowNum,
          field: 'sender_id',
          value: senderHeader,
          message: err?.response?.message || err?.message || 'Row validation failed',
        });
      }
    }

    const jobId = await this.tenantDb.execute(async ({ query }) =>
      this.recordImportJobInTx(query, 'sms_sender_id', rawRows.length, okRows, errors, user?.userId)
    );

    return {
      jobId,
      totalRows: rawRows.length,
      okRows,
      errorRows: errors.length,
      errors,
      errorDownloadPath: `/api/v1/sms-panel/imports/${jobId}/errors`,
    };
  }

  async exportSenders(filters: Record<string, any>, user: any) {
    const listing = await this.listSenders({ ...filters, page: 1, limit: 250 });
    const lines = ['id,sender_id,dlt_entity_id,status,account_provider,template_count'];
    for (const s of listing.data) {
      lines.push(
        [
          s.id,
          s.sender_id,
          s.dlt_entity_id || '',
          s.status,
          s.account_provider || 'twilio',
          s.template_count || 0,
        ]
          .map((v) => this.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    const { jobId } = await this.tenantDb.execute(async ({ query }) =>
      this.recordExportJobInTx(query, 'sms_senders_export', 'csv', filters, Buffer.from(csv, 'utf8'), user?.userId)
    );
    return { jobId, rowCount: listing.data.length, csv };
  }

  // =========================================================================
  // 3. SMS, EMAIL & WHATSAPP TEMPLATES (message_template)
  // =========================================================================

  async listTemplates(filters: {
    search?: string;
    channel?: string;
    is_approved?: string;
    sender_id?: string;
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
      const clauses: string[] = [`mt.channel IN ('sms', 'email', 'whatsapp')`];

      if (filters.search && filters.search.trim()) {
        const p = add(`%${filters.search.trim()}%`);
        clauses.push(
          `(mt.name ILIKE ${p} OR mt.body ILIKE ${p} OR COALESCE(mt.dlt_template_id, '') ILIKE ${p})`
        );
      }
      if (filters.channel && filters.channel !== 'all') {
        const p = add(filters.channel.trim().toLowerCase());
        clauses.push(`mt.channel = ${p}`);
      }
      if (filters.is_approved === 'true' || filters.is_approved === 'false') {
        const p = add(filters.is_approved === 'true');
        clauses.push(`mt.is_approved = ${p}`);
      }
      if (filters.sender_id && filters.sender_id !== 'all') {
        const p = add(Number(filters.sender_id));
        clauses.push(`mt.sender_id = ${p}`);
      }

      const whereSql = clauses.join(' AND ');
      const countRes = await query(`SELECT COUNT(*)::int AS total FROM message_template mt WHERE ${whereSql}`, params);
      const total = countRes.rows[0]?.total || 0;

      const limitIdx = params.length + 1;
      const offsetIdx = params.length + 2;
      const rowsRes = await query(
        `SELECT mt.id, mt.channel, mt.name, mt.body, mt.dlt_template_id, mt.is_approved, mt.sender_id,
                s.sender_id AS sender_header, s.dlt_entity_id AS sender_dlt_entity_id, s.status AS sender_status
         FROM message_template mt
         LEFT JOIN sms_sender_id s ON s.id = mt.sender_id
         WHERE ${whereSql}
         ORDER BY mt.id DESC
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

  async getTemplate(idRaw: string): Promise<Record<string, any>> {
    const id = Number(idRaw);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException(
        { title: 'Template Not Found', code: 'MESSAGE_TEMPLATE_NOT_FOUND', message: `Template '${idRaw}' not found` },
        HttpStatus.NOT_FOUND
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT mt.id, mt.channel, mt.name, mt.body, mt.dlt_template_id, mt.is_approved, mt.sender_id,
                s.sender_id AS sender_header, s.dlt_entity_id AS sender_dlt_entity_id, s.status AS sender_status
         FROM message_template mt
         LEFT JOIN sms_sender_id s ON s.id = mt.sender_id
         WHERE mt.id = $1`,
        [id]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Template Not Found', code: 'MESSAGE_TEMPLATE_NOT_FOUND', message: `Template '${idRaw}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async createTemplate(dto: CreateMessageTemplateDto): Promise<Record<string, any>> {
    const channel = (dto.channel || 'sms').trim().toLowerCase();
    if (!['sms', 'email', 'whatsapp'].includes(channel)) {
      throw new HttpException(
        { title: 'Invalid Channel', code: 'INVALID_TEMPLATE_CHANNEL', message: 'Channel must be sms, email, or whatsapp' },
        HttpStatus.BAD_REQUEST
      );
    }
    if (!dto.name?.trim() || !dto.body?.trim()) {
      throw new HttpException(
        {
          title: 'Missing Template Fields',
          code: 'TEMPLATE_FIELDS_REQUIRED',
          message: 'Template name and body are required.',
        },
        HttpStatus.BAD_REQUEST
      );
    }

    const isApproved = Boolean(dto.is_approved);
    if (channel === 'sms' && isApproved && (!dto.dlt_template_id || !dto.dlt_template_id.trim())) {
      throw new HttpException(
        {
          title: 'DLT Template ID Required',
          code: 'DLT_TEMPLATE_ID_REQUIRED',
          message: 'An India TRAI dlt_template_id is required when marking an SMS template as approved.',
        },
        HttpStatus.BAD_REQUEST
      );
    }

    const createdId = await this.tenantDb.execute(async ({ query }) => {
      if (dto.sender_id) {
        const sCheck = await query(`SELECT id FROM sms_sender_id WHERE id = $1`, [Number(dto.sender_id)]);
        if (sCheck.rows.length === 0) {
          throw new HttpException(
            { title: 'Sender ID Not Found', code: 'SENDER_ID_NOT_FOUND', message: 'Linked Sender ID not found' },
            HttpStatus.NOT_FOUND
          );
        }
      }

      const ins = await query(
        `INSERT INTO message_template (channel, name, body, dlt_template_id, is_approved, sender_id)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [
          channel,
          dto.name.trim(),
          dto.body.trim(),
          dto.dlt_template_id?.trim() || null,
          isApproved,
          dto.sender_id ? Number(dto.sender_id) : null,
        ]
      );
      return String(ins.rows[0].id);
    });

    return this.getTemplate(createdId);
  }

  async updateTemplate(idRaw: string, dto: UpdateMessageTemplateDto): Promise<Record<string, any>> {
    const existing = await this.getTemplate(idRaw);
    const nextChannel = dto.channel ? dto.channel.trim().toLowerCase() : existing.channel;
    const nextDltId =
      dto.dlt_template_id !== undefined ? dto.dlt_template_id?.trim() || null : existing.dlt_template_id;
    const nextApproved = dto.is_approved !== undefined ? Boolean(dto.is_approved) : existing.is_approved;

    if (nextChannel === 'sms' && nextApproved && !nextDltId) {
      throw new HttpException(
        {
          title: 'DLT Template ID Required',
          code: 'DLT_TEMPLATE_ID_REQUIRED',
          message: 'An India TRAI dlt_template_id is required when marking an SMS template as approved.',
        },
        HttpStatus.BAD_REQUEST
      );
    }

    await this.tenantDb.execute(async ({ query }) => {
      if (dto.sender_id) {
        const sCheck = await query(`SELECT id FROM sms_sender_id WHERE id = $1`, [Number(dto.sender_id)]);
        if (sCheck.rows.length === 0) {
          throw new HttpException(
            { title: 'Sender ID Not Found', code: 'SENDER_ID_NOT_FOUND', message: 'Linked Sender ID not found' },
            HttpStatus.NOT_FOUND
          );
        }
      }

      await query(
        `UPDATE message_template
         SET channel = $1,
             name = COALESCE($2, name),
             body = COALESCE($3, body),
             dlt_template_id = $4,
             is_approved = $5,
             sender_id = CASE WHEN $6::boolean THEN $7 ELSE sender_id END
         WHERE id = $8`,
        [
          nextChannel,
          dto.name?.trim() || null,
          dto.body?.trim() || null,
          nextDltId,
          nextApproved,
          dto.sender_id !== undefined,
          dto.sender_id ? Number(dto.sender_id) : null,
          Number(existing.id),
        ]
      );
    });

    return this.getTemplate(idRaw);
  }

  async deleteTemplate(idRaw: string) {
    const existing = await this.getTemplate(idRaw);
    return this.tenantDb.execute(async ({ query }) => {
      await query(`UPDATE message SET template_id = NULL WHERE template_id = $1`, [Number(existing.id)]);
      await query(`DELETE FROM message_template WHERE id = $1`, [Number(existing.id)]);
      return { deleted: true, id: idRaw };
    });
  }

  getTemplateImportTemplate(): string {
    return [
      'channel,name,body,dlt_template_id,is_approved,sender_header',
      'sms,Attendance Shortage Alert,"Dear {{student_name}}, your attendance in {{course_code}} is {{pct}}%. - Campus ERP",1207161000001122334,true,CMPERP',
    ].join('\n');
  }

  async importTemplates(dto: ImportMessageTemplatesDto, user: any) {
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
      const channel = String(r.channel || 'sms').trim().toLowerCase() as any;
      const name = String(r.name || '').trim();
      const body = String(r.body || '').trim();
      const dltTemplateId = String(r.dlt_template_id || '').trim();
      const isApproved = String(r.is_approved || 'false').trim().toLowerCase() === 'true';
      const senderHeader = String(r.sender_header || '').trim().toUpperCase();

      if (!name) {
        errors.push({ row: rowNum, field: 'name', value: '', message: 'name is required' });
        continue;
      }
      if (!body) {
        errors.push({ row: rowNum, field: 'body', value: '', message: 'body is required' });
        continue;
      }

      let senderId: number | undefined;
      if (senderHeader) {
        const sRes = await this.tenantDb.execute(({ query }) =>
          query(`SELECT id FROM sms_sender_id WHERE UPPER(sender_id) = $1 LIMIT 1`, [senderHeader])
        );
        if (sRes.rows.length > 0) senderId = Number(sRes.rows[0].id);
      }

      try {
        await this.createTemplate({
          channel,
          name,
          body,
          dlt_template_id: dltTemplateId || undefined,
          is_approved: isApproved,
          sender_id: senderId,
        });
        okRows++;
      } catch (err: any) {
        errors.push({
          row: rowNum,
          field: 'dlt_template_id',
          value: dltTemplateId,
          message: err?.response?.message || err?.message || 'Row validation failed',
        });
      }
    }

    const jobId = await this.tenantDb.execute(async ({ query }) =>
      this.recordImportJobInTx(query, 'message_template', rawRows.length, okRows, errors, user?.userId)
    );

    return {
      jobId,
      totalRows: rawRows.length,
      okRows,
      errorRows: errors.length,
      errors,
      errorDownloadPath: `/api/v1/sms-panel/imports/${jobId}/errors`,
    };
  }

  async exportTemplates(filters: Record<string, any>, user: any) {
    const listing = await this.listTemplates({ ...filters, page: 1, limit: 250 });
    const lines = ['id,channel,name,dlt_template_id,is_approved,sender_header,body'];
    for (const t of listing.data) {
      lines.push(
        [
          t.id,
          t.channel,
          t.name,
          t.dlt_template_id || '',
          t.is_approved,
          t.sender_header || '',
          t.body,
        ]
          .map((v) => this.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    const { jobId } = await this.tenantDb.execute(async ({ query }) =>
      this.recordExportJobInTx(query, 'message_templates_export', 'csv', filters, Buffer.from(csv, 'utf8'), user?.userId)
    );
    return { jobId, rowCount: listing.data.length, csv };
  }
}
