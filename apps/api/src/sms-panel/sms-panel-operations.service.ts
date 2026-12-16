import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import crypto from 'crypto';
import { TenantDbService } from '../database/tenant-db.service.js';
import { SmsPanelCoreService } from './sms-panel-core.service.js';
import {
  RegisterSmsUserDto,
  SendPanelMessageDto,
  UpdateSmsPanelSettingsDto,
  TwilioStatusCallbackDto,
  ResendWebhookDto,
  UpdateSmsPrintTemplateDto,
  PrintSmsReportPdfDto,
} from './dto/sms-panel.dto.js';

@Injectable()
export class SmsPanelOperationsService {
  constructor(
    private tenantDb: TenantDbService,
    private coreService: SmsPanelCoreService
  ) {}

  // =========================================================================
  // 1. USER REGISTRATION (access_grant for module_code = 'sms_panel')
  // =========================================================================

  async getRegistrationOptions() {
    return this.tenantDb.execute(async ({ query }) => {
      const usersRes = await query(
        `SELECT u.id, u.username,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS full_name,
                p.email, p.phone,
                e.employee_code, e.designation
         FROM app_user u
         JOIN person p ON p.id = u.person_id
         LEFT JOIN employee e ON e.person_id = p.id
         WHERE u.status = 'active'
         ORDER BY p.first_name ASC
         LIMIT 200`
      );
      const rolesRes = await query(`SELECT id, code, name FROM role ORDER BY name ASC`);
      const deptsRes = await query(`SELECT id, code, name FROM department WHERE is_active = true ORDER BY name ASC`);
      const sectionsRes = await query(
        `SELECT sec.id, sec.name, pr.code AS program_code
         FROM section sec
         JOIN batch b ON b.id = sec.batch_id
         JOIN program pr ON pr.id = b.program_id
         ORDER BY pr.code ASC, sec.name ASC`
      );

      return {
        users: usersRes.rows,
        roles: rolesRes.rows,
        departments: deptsRes.rows,
        sections: sectionsRes.rows,
      };
    });
  }

  async listRegisteredUsers(search?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const sParam = search?.trim() ? `%${search.trim()}%` : null;
      const res = await query(
        `SELECT ag.id, ag.module_code, ag.screen, ag.user_id, ag.role_id, ag.scope,
                ag.can_view, ag.can_add, ag.can_edit, ag.can_delete, ag.granted_at,
                u.username,
                CASE WHEN p.id IS NOT NULL THEN TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) ELSE NULL END AS user_name,
                e.employee_code, e.designation,
                r.code AS role_code, r.name AS role_name
         FROM access_grant ag
         LEFT JOIN app_user u ON u.id = ag.user_id
         LEFT JOIN person p ON p.id = u.person_id
         LEFT JOIN employee e ON e.person_id = p.id
         LEFT JOIN role r ON r.id = ag.role_id
         WHERE ag.module_code = 'sms_panel'
           AND ($1::text IS NULL OR COALESCE(p.first_name, '') ILIKE $1 OR COALESCE(p.last_name, '') ILIKE $1 OR COALESCE(u.username, '') ILIKE $1 OR COALESCE(r.name, '') ILIKE $1)
         ORDER BY ag.id DESC`,
        [sParam]
      );

      return {
        data: res.rows.map((r: any) => ({
          ...r,
          channels: Array.isArray(r.scope?.channels) ? r.scope.channels : ['sms', 'email', 'whatsapp'],
          daily_limit: r.scope?.daily_limit ?? 500,
          granted_at_ist: this.coreService.formatIstDate(r.granted_at),
        })),
        total: res.rows.length,
      };
    });
  }

  async registerUser(dto: RegisterSmsUserDto, actorUserId?: string): Promise<Record<string, any>> {
    if (!dto.user_id && !dto.role_id) {
      throw new HttpException(
        {
          title: 'Principal Required',
          code: 'SMS_USER_PRINCIPAL_REQUIRED',
          message: 'Provide user_id or role_id to register for SMS/Email/WhatsApp dispatch.',
        },
        HttpStatus.BAD_REQUEST
      );
    }

    const channels = Array.isArray(dto.channels) && dto.channels.length > 0 ? dto.channels : ['sms', 'email', 'whatsapp'];
    const scope = {
      channels: channels.map((c) => String(c).toLowerCase()),
      daily_limit: dto.daily_limit ?? 500,
    };

    return this.tenantDb.execute(async ({ query }) => {
      if (dto.user_id) {
        const uCheck = await query(`SELECT id FROM app_user WHERE id = $1`, [Number(dto.user_id)]);
        if (uCheck.rows.length === 0) {
          throw new HttpException(
            { title: 'User Not Found', code: 'USER_NOT_FOUND', message: 'User not found in this college' },
            HttpStatus.NOT_FOUND
          );
        }
      }

      const existing = await query(
        `SELECT id FROM access_grant
         WHERE module_code = 'sms_panel' AND screen = 'sms_panel.send'
           AND (
             ($1::bigint IS NOT NULL AND user_id = $1)
             OR ($2::bigint IS NOT NULL AND role_id = $2)
           )
         LIMIT 1`,
        [dto.user_id ? Number(dto.user_id) : null, dto.role_id ? Number(dto.role_id) : null]
      );

      if (existing.rows.length > 0) {
        const upd = await query(
          `UPDATE access_grant
           SET scope = $1::jsonb, can_view = $2, can_add = $3, can_edit = $4, can_delete = $5,
               granted_by = $6, granted_at = now()
           WHERE id = $7
           RETURNING *`,
          [
            JSON.stringify(scope),
            dto.can_view !== false,
            dto.can_add !== false,
            Boolean(dto.can_edit),
            Boolean(dto.can_delete),
            actorUserId ? Number(actorUserId) : null,
            existing.rows[0].id,
          ]
        );
        return upd.rows[0];
      }

      const ins = await query(
        `INSERT INTO access_grant (
           module_code, screen, user_id, role_id, scope, can_view, can_add, can_edit, can_delete, granted_by
         )
         VALUES ('sms_panel', 'sms_panel.send', $1, $2, $3::jsonb, $4, $5, $6, $7, $8)
         RETURNING *`,
        [
          dto.user_id ? Number(dto.user_id) : null,
          dto.role_id ? Number(dto.role_id) : null,
          JSON.stringify(scope),
          dto.can_view !== false,
          dto.can_add !== false,
          Boolean(dto.can_edit),
          Boolean(dto.can_delete),
          actorUserId ? Number(actorUserId) : null,
        ]
      );
      return ins.rows[0];
    });
  }

  async deleteRegisteredUser(grantIdRaw: string) {
    const id = Number(grantIdRaw);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException(
        { title: 'Grant Not Found', code: 'GRANT_NOT_FOUND', message: 'User registration not found' },
        HttpStatus.NOT_FOUND
      );
    }
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(
        `DELETE FROM access_grant WHERE id = $1 AND module_code = 'sms_panel' RETURNING id`,
        [id]
      );
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Grant Not Found', code: 'GRANT_NOT_FOUND', message: 'User registration not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: grantIdRaw };
    });
  }

  private async assertCallerRegisteredToSendInTx(
    query: (text: string, params?: any[]) => Promise<any>,
    user: any,
    channel: string
  ) {
    if (this.coreService.isAdminUser(user)) return;
    if (!user?.userId) {
      throw new HttpException(
        { title: 'Unauthorized', code: 'UNAUTHORIZED', message: 'Signed-in user required' },
        HttpStatus.UNAUTHORIZED
      );
    }

    const res = await query(
      `SELECT scope, can_add
       FROM access_grant
       WHERE module_code = 'sms_panel'
         AND can_add = true
         AND (
           user_id = $1
           OR role_id IN (SELECT role_id FROM user_role WHERE user_id = $1)
         )`,
      [Number(user.userId)]
    );

    const allowed = res.rows.some((g: any) => {
      const chs: string[] = Array.isArray(g.scope?.channels) ? g.scope.channels : ['sms', 'email', 'whatsapp'];
      return chs.includes(channel);
    });

    if (!allowed) {
      throw new HttpException(
        {
          title: 'User Not Registered for Messaging',
          code: 'SMS_USER_NOT_REGISTERED',
          message: `You are not registered in SMS Panel User Registration to send '${channel}' messages.`,
        },
        HttpStatus.FORBIDDEN
      );
    }
  }

  // =========================================================================
  // 2. SEND SMS, EMAIL & WHATSAPP (Business Rules 1, 2 & 3)
  // =========================================================================

  private renderTemplateVariables(templateBody: string, vars: Record<string, string>): string {
    let rendered = templateBody;
    for (const [k, v] of Object.entries(vars || {})) {
      rendered = rendered.replace(new RegExp(`\\{\\{\\s*${k}\\s*\\}\\}`, 'g'), String(v ?? ''));
    }
    // Also support DLT {#var#} positional replacement if 'var' is supplied
    if (vars?.var !== undefined) {
      rendered = rendered.replace(/\{#var#\}/g, String(vars.var));
    }
    return rendered;
  }

  async sendMessages(dto: SendPanelMessageDto, user: any) {
    const channel = (dto.channel || 'sms').trim().toLowerCase();
    if (!['sms', 'email', 'whatsapp'].includes(channel)) {
      throw new HttpException(
        { title: 'Invalid Channel', code: 'INVALID_MESSAGE_CHANNEL', message: 'Channel must be sms, email, or whatsapp' },
        HttpStatus.BAD_REQUEST
      );
    }

    // Business Rule 3: Email always goes through Resend; SMS through Twilio
    if (dto.requested_provider) {
      const reqProv = dto.requested_provider.trim().toLowerCase();
      if (channel === 'sms' && reqProv !== 'twilio') {
        throw new HttpException(
          {
            title: 'Invalid SMS Provider',
            code: 'INVALID_CHANNEL_PROVIDER',
            message: 'SMS must always go through Twilio.',
          },
          HttpStatus.UNPROCESSABLE_ENTITY
        );
      }
      if (channel === 'email' && reqProv !== 'resend') {
        throw new HttpException(
          {
            title: 'Invalid Email Provider',
            code: 'INVALID_CHANNEL_PROVIDER',
            message: 'Email must always go through Resend.',
          },
          HttpStatus.UNPROCESSABLE_ENTITY
        );
      }
    }

    return this.tenantDb.execute(async ({ query }) => {
      await this.assertCallerRegisteredToSendInTx(query, user, channel);

      let templateRow: any = null;
      let senderRow: any = null;

      // Business Rule 1: SMS can only be sent with an approved template and sender ID (India DLT)
      if (channel === 'sms') {
        if (!dto.template_id) {
          throw new HttpException(
            {
              title: 'DLT Template Required',
              code: 'DLT_TEMPLATE_REQUIRED',
              message: 'India DLT requires an approved SMS template to send SMS.',
            },
            HttpStatus.UNPROCESSABLE_ENTITY
          );
        }

        const tRes = await query(
          `SELECT id, channel, name, body, dlt_template_id, is_approved, sender_id
           FROM message_template WHERE id = $1`,
          [Number(dto.template_id)]
        );
        if (tRes.rows.length === 0) {
          throw new HttpException(
            { title: 'Template Not Found', code: 'MESSAGE_TEMPLATE_NOT_FOUND', message: 'SMS template not found' },
            HttpStatus.NOT_FOUND
          );
        }
        templateRow = tRes.rows[0];

        if (
          templateRow.channel !== 'sms' ||
          !templateRow.is_approved ||
          !templateRow.dlt_template_id ||
          !String(templateRow.dlt_template_id).trim()
        ) {
          throw new HttpException(
            {
              title: 'DLT Template Not Approved',
              code: 'DLT_TEMPLATE_NOT_APPROVED',
              message: 'SMS can only be sent with a DLT-approved SMS template carrying a valid dlt_template_id.',
            },
            HttpStatus.UNPROCESSABLE_ENTITY
          );
        }

        const effectiveSenderId = dto.sender_id ? Number(dto.sender_id) : templateRow.sender_id ? Number(templateRow.sender_id) : null;
        if (!effectiveSenderId) {
          throw new HttpException(
            {
              title: 'DLT Sender ID Required',
              code: 'DLT_SENDER_REQUIRED',
              message: 'India DLT requires an approved 6-character Sender ID to send SMS.',
            },
            HttpStatus.UNPROCESSABLE_ENTITY
          );
        }

        const sRes = await query(
          `SELECT id, integration_account_id, sender_id, dlt_entity_id, status
           FROM sms_sender_id WHERE id = $1`,
          [effectiveSenderId]
        );
        if (sRes.rows.length === 0) {
          throw new HttpException(
            { title: 'Sender ID Not Found', code: 'SENDER_ID_NOT_FOUND', message: 'SMS Sender ID not found' },
            HttpStatus.NOT_FOUND
          );
        }
        senderRow = sRes.rows[0];

        if (
          senderRow.status !== 'approved' ||
          !senderRow.dlt_entity_id ||
          !String(senderRow.dlt_entity_id).trim()
        ) {
          throw new HttpException(
            {
              title: 'DLT Sender ID Not Approved',
              code: 'DLT_SENDER_NOT_APPROVED',
              message: 'SMS can only be sent with an approved DLT Sender ID carrying a valid dlt_entity_id.',
            },
            HttpStatus.UNPROCESSABLE_ENTITY
          );
        }
      } else if (dto.template_id) {
        const tRes = await query(
          `SELECT id, channel, name, body, dlt_template_id, is_approved
           FROM message_template WHERE id = $1`,
          [Number(dto.template_id)]
        );
        if (tRes.rows.length === 0) {
          throw new HttpException(
            { title: 'Template Not Found', code: 'MESSAGE_TEMPLATE_NOT_FOUND', message: 'Template not found' },
            HttpStatus.NOT_FOUND
          );
        }
        templateRow = tRes.rows[0];
        if (channel === 'whatsapp' && (!templateRow.is_approved || templateRow.channel !== 'whatsapp')) {
          throw new HttpException(
            {
              title: 'WhatsApp Template Not Approved',
              code: 'WHATSAPP_TEMPLATE_NOT_APPROVED',
              message: 'WhatsApp messages require an approved WhatsApp template.',
            },
            HttpStatus.UNPROCESSABLE_ENTITY
          );
        }
      } else if (channel === 'whatsapp') {
        throw new HttpException(
          {
            title: 'WhatsApp Template Required',
            code: 'WHATSAPP_TEMPLATE_REQUIRED',
            message: 'Select an approved WhatsApp template to send WhatsApp messages.',
          },
          HttpStatus.UNPROCESSABLE_ENTITY
        );
      }

      // Resolve provider integration_account strictly: SMS -> Twilio, Email -> Resend
      let providerName = channel === 'sms' ? 'twilio' : channel === 'email' ? 'resend' : 'twilio_whatsapp';
      let accountId: number | null = null;

      if (channel === 'sms') {
        providerName = 'twilio';
        const twRes = await query(
          `SELECT id FROM integration_account
           WHERE kind = 'sms' AND LOWER(provider) = 'twilio' AND is_active = true
           ORDER BY (institution_id IS NULL) ASC, id ASC LIMIT 1`
        );
        accountId = twRes.rows[0]?.id ? Number(twRes.rows[0].id) : null;
      } else if (channel === 'email') {
        providerName = 'resend';
        const reRes = await query(
          `SELECT id FROM integration_account
           WHERE kind = 'email' AND LOWER(provider) = 'resend' AND is_active = true
           ORDER BY (institution_id IS NULL) ASC, id ASC LIMIT 1`
        );
        accountId = reRes.rows[0]?.id ? Number(reRes.rows[0].id) : null;
      } else {
        const waRes = await query(
          `SELECT id, provider FROM integration_account
           WHERE kind = 'whatsapp' AND is_active = true
           ORDER BY (institution_id IS NULL) ASC, id ASC LIMIT 1`
        );
        if (waRes.rows.length > 0) {
          accountId = Number(waRes.rows[0].id);
          providerName = waRes.rows[0].provider;
        }
      }

      // Collect recipients from explicit list, to_addresses, and/or audience
      const targets: Array<{ to_address: string; to_person_id: number | null; variables: Record<string, string> }> = [];
      const seenAddresses = new Set<string>();
      const pushTarget = (addr?: string | null, personId?: number | null, vars?: Record<string, string>) => {
        const clean = (addr || '').trim();
        if (!clean) return;
        const key = clean.toLowerCase();
        if (seenAddresses.has(key)) return;
        seenAddresses.add(key);
        targets.push({ to_address: clean, to_person_id: personId || null, variables: vars || {} });
      };

      if (Array.isArray(dto.recipients)) {
        for (const r of dto.recipients) {
          pushTarget(r.to_address, r.to_person_id ? Number(r.to_person_id) : null, r.variables);
        }
      }
      if (Array.isArray(dto.to_addresses)) {
        for (const addr of dto.to_addresses) {
          pushTarget(addr, null, {});
        }
      }

      if (dto.audience) {
        const deptIds = (dto.audience.department_ids || []).map(Number).filter((n) => n > 0);
        const secIds = (dto.audience.section_ids || []).map(Number).filter((n) => n > 0);
        const targetGroup = dto.audience.target_group || 'all';
        const addressCol = channel === 'email' ? 'p.email::text' : 'p.phone';

        if (targetGroup === 'staff' || targetGroup === 'all') {
          const staffRes = await query(
            `SELECT p.id AS person_id, TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS full_name,
                    ${addressCol} AS addr
             FROM employee e
             JOIN person p ON p.id = e.person_id
             WHERE e.left_on IS NULL
               AND ($1::bigint[] IS NULL OR e.department_id = ANY($1::bigint[]))
               AND ${addressCol} IS NOT NULL`,
            [deptIds.length > 0 ? deptIds : null]
          );
          for (const sr of staffRes.rows) {
            pushTarget(sr.addr, Number(sr.person_id), { student_name: sr.full_name, name: sr.full_name });
          }
        }

        if (targetGroup === 'students' || targetGroup === 'all') {
          const studRes = await query(
            `SELECT DISTINCT p.id AS person_id, TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS full_name,
                    ${addressCol} AS addr
             FROM student s
             JOIN person p ON p.id = s.person_id
             LEFT JOIN student_enrollment se ON se.student_id = s.id AND se.status = 'active'
             LEFT JOIN section sec ON sec.id = se.section_id
             LEFT JOIN batch b ON b.id = sec.batch_id
             LEFT JOIN program pr ON pr.id = b.program_id
             WHERE s.status = 'active'
               AND ($1::bigint[] IS NULL OR se.section_id = ANY($1::bigint[]))
               AND ($2::bigint[] IS NULL OR pr.department_id = ANY($2::bigint[]))
               AND ${addressCol} IS NOT NULL`,
            [secIds.length > 0 ? secIds : null, deptIds.length > 0 ? deptIds : null]
          );
          for (const st of studRes.rows) {
            pushTarget(st.addr, Number(st.person_id), { student_name: st.full_name, name: st.full_name });
          }
        }
      }

      if (targets.length === 0) {
        throw new HttpException(
          {
            title: 'Recipients Required',
            code: 'RECIPIENTS_REQUIRED',
            message: 'Specify at least one recipient address or matching audience.',
          },
          HttpStatus.BAD_REQUEST
        );
      }

      const baseBody = templateRow ? templateRow.body : dto.body?.trim() || '';
      if (!baseBody) {
        throw new HttpException(
          { title: 'Message Body Required', code: 'MESSAGE_BODY_REQUIRED', message: 'Message body is required' },
          HttpStatus.BAD_REQUEST
        );
      }

      // Business Rule 2: Every send writes a message row
      const createdMessages: Array<Record<string, any>> = [];
      let totalCreditsUsed = 0;

      for (const target of targets) {
        const mergedVars = { ...(dto.variables || {}), ...(target.variables || {}) };
        let renderedBody = this.renderTemplateVariables(baseBody, mergedVars);
        if (channel === 'email' && dto.subject?.trim()) {
          renderedBody = `Subject: ${dto.subject.trim()}\n\n${renderedBody}`;
        }

        const credits = channel === 'sms' ? Math.max(1, Math.ceil(renderedBody.length / 160)) : 1;
        totalCreditsUsed += credits;

        const providerMessageId =
          channel === 'sms'
            ? `SM${crypto.randomBytes(16).toString('hex')}`
            : channel === 'email'
            ? `re_${crypto.randomBytes(12).toString('hex')}`
            : `WA${crypto.randomBytes(16).toString('hex')}`;

        const ins = await query(
          `INSERT INTO message (
             template_id, channel, to_person_id, to_address, body, status,
             provider_ref, credits_used, sent_at, account_id, provider_message_id
           )
           VALUES ($1, $2, $3, $4, $5, 'sent', $6, $7, now(), $8, $9)
           RETURNING *`,
          [
            templateRow ? Number(templateRow.id) : null,
            channel,
            target.to_person_id,
            target.to_address,
            renderedBody,
            providerName,
            credits,
            accountId,
            providerMessageId,
          ]
        );
        createdMessages.push({
          ...ins.rows[0],
          sender_header: senderRow?.sender_id || null,
          dlt_template_id: templateRow?.dlt_template_id || null,
          sent_at_ist: this.coreService.formatIstDateTime(ins.rows[0].sent_at),
        });
      }

      return {
        channel,
        provider: providerName,
        sender_header: senderRow?.sender_id || null,
        dlt_entity_id: senderRow?.dlt_entity_id || null,
        dlt_template_id: templateRow?.dlt_template_id || null,
        sentCount: createdMessages.length,
        totalCreditsUsed,
        messages: createdMessages,
      };
    });
  }

  // =========================================================================
  // 3. TWILIO STATUS CALLBACKS & RESEND EMAIL WEBHOOKS (webhook_event + message)
  // =========================================================================

  async handleTwilioStatusCallback(dto: TwilioStatusCallbackDto) {
    const messageSid = (dto.MessageSid || dto.SmsSid || '').trim();
    const rawStatus = (dto.MessageStatus || dto.SmsStatus || '').trim().toLowerCase();

    if (!messageSid || !rawStatus) {
      throw new HttpException(
        {
          title: 'Invalid Twilio Callback',
          code: 'INVALID_TWILIO_CALLBACK',
          message: 'MessageSid and MessageStatus are required.',
        },
        HttpStatus.BAD_REQUEST
      );
    }

    const eventId = dto.EventId?.trim() || `${messageSid}:${rawStatus}`;

    return this.tenantDb.execute(async ({ query }) => {
      const existingEvt = await query(
        `SELECT id FROM webhook_event WHERE provider = 'twilio' AND event_id = $1 LIMIT 1`,
        [eventId]
      );
      if (existingEvt.rows.length > 0) {
        return { duplicate: true, eventId, messageSid };
      }

      const evtIns = await query(
        `INSERT INTO webhook_event (provider, event_id, event_type, payload, processed_at)
         VALUES ('twilio', $1, $2, $3::jsonb, now())
         RETURNING id`,
        [eventId, `sms.${rawStatus}`, JSON.stringify(dto)]
      );

      let mappedStatus: 'queued' | 'sent' | 'delivered' | 'failed' = 'sent';
      let errorText: string | null = null;
      if (rawStatus === 'delivered') {
        mappedStatus = 'delivered';
      } else if (rawStatus === 'failed' || rawStatus === 'undelivered') {
        mappedStatus = 'failed';
        errorText =
          dto.ErrorMessage?.trim() ||
          (dto.ErrorCode ? `Twilio Error ${dto.ErrorCode}` : 'Twilio SMS delivery failed');
      } else if (rawStatus === 'queued' || rawStatus === 'accepted') {
        mappedStatus = 'queued';
      }

      const upd = await query(
        `UPDATE message
         SET status = $1,
             delivered_at = CASE WHEN $1 = 'delivered' THEN COALESCE(delivered_at, now()) ELSE delivered_at END,
             error = CASE WHEN $1 = 'failed' THEN $2 WHEN $1 = 'delivered' THEN NULL ELSE error END
         WHERE provider_message_id = $3
         RETURNING id, status, delivered_at, error`,
        [mappedStatus, errorText, messageSid]
      );

      return {
        processed: true,
        webhookEventId: String(evtIns.rows[0].id),
        matchedMessage: upd.rows[0] || null,
      };
    });
  }

  async handleResendWebhook(dto: ResendWebhookDto) {
    const eventType = (dto.type || '').trim().toLowerCase();
    const emailId = (dto.data?.email_id || '').trim();
    if (!eventType || !emailId) {
      throw new HttpException(
        {
          title: 'Invalid Resend Webhook',
          code: 'INVALID_RESEND_WEBHOOK',
          message: 'type and data.email_id are required.',
        },
        HttpStatus.BAD_REQUEST
      );
    }

    const eventId = dto.event_id?.trim() || `${emailId}:${eventType}`;

    return this.tenantDb.execute(async ({ query }) => {
      const existingEvt = await query(
        `SELECT id FROM webhook_event WHERE provider = 'resend' AND event_id = $1 LIMIT 1`,
        [eventId]
      );
      if (existingEvt.rows.length > 0) {
        return { duplicate: true, eventId, emailId };
      }

      const evtIns = await query(
        `INSERT INTO webhook_event (provider, event_id, event_type, payload, processed_at)
         VALUES ('resend', $1, $2, $3::jsonb, now())
         RETURNING id`,
        [eventId, eventType, JSON.stringify(dto)]
      );

      let mappedStatus: 'sent' | 'delivered' | 'failed' = 'sent';
      let errorText: string | null = null;
      if (eventType === 'email.delivered') {
        mappedStatus = 'delivered';
      } else if (
        eventType === 'email.bounced' ||
        eventType === 'email.complained' ||
        eventType === 'email.failed'
      ) {
        mappedStatus = 'failed';
        errorText = dto.data?.bounce?.message || dto.data?.error || `Resend ${eventType}`;
      }

      const upd = await query(
        `UPDATE message
         SET status = $1,
             delivered_at = CASE WHEN $1 = 'delivered' THEN COALESCE(delivered_at, now()) ELSE delivered_at END,
             error = CASE WHEN $1 = 'failed' THEN $2 WHEN $1 = 'delivered' THEN NULL ELSE error END
         WHERE provider_message_id = $3 AND channel = 'email'
         RETURNING id, status, delivered_at, error`,
        [mappedStatus, errorText, emailId]
      );

      return {
        processed: true,
        webhookEventId: String(evtIns.rows[0].id),
        matchedMessage: upd.rows[0] || null,
      };
    });
  }

  // =========================================================================
  // 4. SMS DELIVERY REPORTS (message)
  // =========================================================================

  async listDeliveryReports(filters: {
    search?: string;
    channel?: string;
    status?: string;
    provider_ref?: string;
    template_id?: string;
    sortBy?: string;
    sortDir?: string;
    page?: number;
    limit?: number;
  }) {
    const page = filters.page && filters.page > 0 ? filters.page : 1;
    const limit = filters.limit && filters.limit > 0 ? Math.min(filters.limit, 250) : 25;
    const offset = (page - 1) * limit;

    const allowedSort: Record<string, string> = {
      sent_at: 'COALESCE(m.sent_at, now())',
      delivered_at: 'm.delivered_at',
      channel: 'm.channel',
      status: 'm.status',
      to_address: 'm.to_address',
      id: 'm.id',
    };
    const sortCol = allowedSort[filters.sortBy || 'id'] || 'm.id';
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
        clauses.push(
          `(m.to_address ILIKE ${p} OR m.body ILIKE ${p} OR COALESCE(m.provider_message_id, '') ILIKE ${p} OR COALESCE(m.error, '') ILIKE ${p})`
        );
      }
      if (filters.channel && filters.channel !== 'all') {
        const p = add(filters.channel.trim().toLowerCase());
        clauses.push(`m.channel = ${p}`);
      }
      if (filters.status && filters.status !== 'all') {
        const p = add(filters.status.trim());
        clauses.push(`m.status = ${p}`);
      }
      if (filters.provider_ref && filters.provider_ref !== 'all') {
        const p = add(filters.provider_ref.trim().toLowerCase());
        clauses.push(`LOWER(COALESCE(m.provider_ref, '')) = ${p}`);
      }
      if (filters.template_id && filters.template_id !== 'all') {
        const p = add(Number(filters.template_id));
        clauses.push(`m.template_id = ${p}`);
      }

      const whereSql = clauses.join(' AND ');
      const countRes = await query(`SELECT COUNT(*)::int AS total FROM message m WHERE ${whereSql}`, params);
      const total = countRes.rows[0]?.total || 0;

      const limitIdx = params.length + 1;
      const offsetIdx = params.length + 2;
      const rowsRes = await query(
        `SELECT m.id, m.template_id, m.channel, m.to_person_id, m.to_address, m.body,
                m.status, m.provider_ref, m.credits_used, m.sent_at, m.account_id,
                m.provider_message_id, m.delivered_at, m.error,
                mt.name AS template_name, mt.dlt_template_id,
                TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) AS recipient_name
         FROM message m
         LEFT JOIN message_template mt ON mt.id = m.template_id
         LEFT JOIN person p ON p.id = m.to_person_id
         WHERE ${whereSql}
         ORDER BY ${sortCol} ${sortDir}, m.id DESC
         LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
        [...params, limit, offset]
      );

      return {
        data: rowsRes.rows.map((r: any) => ({
          ...r,
          sent_at_ist: this.coreService.formatIstDateTime(r.sent_at),
          delivered_at_ist: this.coreService.formatIstDateTime(r.delivered_at),
        })),
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      };
    });
  }

  async getDeliveryReport(idRaw: string): Promise<Record<string, any>> {
    const id = Number(idRaw);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException(
        { title: 'Message Not Found', code: 'MESSAGE_NOT_FOUND', message: `Message '${idRaw}' not found` },
        HttpStatus.NOT_FOUND
      );
    }
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT m.*, mt.name AS template_name, mt.dlt_template_id,
                TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) AS recipient_name
         FROM message m
         LEFT JOIN message_template mt ON mt.id = m.template_id
         LEFT JOIN person p ON p.id = m.to_person_id
         WHERE m.id = $1`,
        [id]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Message Not Found', code: 'MESSAGE_NOT_FOUND', message: `Message '${idRaw}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      const r = res.rows[0];
      return {
        ...r,
        sent_at_ist: this.coreService.formatIstDateTime(r.sent_at),
        delivered_at_ist: this.coreService.formatIstDateTime(r.delivered_at),
      };
    });
  }

  async exportDeliveryReports(filters: Record<string, any>, user: any) {
    const listing = await this.listDeliveryReports({ ...filters, page: 1, limit: 250 });
    const lines = [
      'id,channel,to_address,recipient_name,template_name,provider_ref,provider_message_id,status,credits_used,sent_at_ist,delivered_at_ist,error',
    ];
    for (const m of listing.data) {
      lines.push(
        [
          m.id,
          m.channel,
          m.to_address,
          m.recipient_name || '',
          m.template_name || '',
          m.provider_ref || '',
          m.provider_message_id || '',
          m.status,
          m.credits_used ?? 0,
          m.sent_at_ist || '',
          m.delivered_at_ist || '',
          m.error || '',
        ]
          .map((v) => this.coreService.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    const { jobId } = await this.tenantDb.execute(async ({ query }) =>
      this.coreService.recordExportJobInTx(
        query,
        'sms_delivery_reports_export',
        'csv',
        filters,
        Buffer.from(csv, 'utf8'),
        user?.userId
      )
    );
    return { jobId, rowCount: listing.data.length, csv };
  }

  // =========================================================================
  // 5. SMS SETTINGS (integration_account + module_setting) & EDITABLE PDF PRINT
  // =========================================================================

  async getSettings() {
    return this.tenantDb.execute(async ({ query }) => {
      const accountsRes = await query(
        `SELECT id, kind, provider, public_config, secret_ref, is_active,
                (institution_id IS NULL) AS is_platform_default
         FROM integration_account
         WHERE kind IN ('sms', 'email', 'whatsapp')
         ORDER BY (institution_id IS NULL) ASC, kind ASC, id ASC`
      );
      const setRes = await query(
        `SELECT value, updated_at FROM module_setting
         WHERE module_code = 'sms_panel' AND key = 'messaging_settings'
         LIMIT 1`
      );
      const defaults = {
        default_sender_id: null,
        dlt_principal_entity_id: '',
        daily_sms_cap: 10000,
        credit_low_threshold: 500,
        unicode_sms_enabled: true,
        enable_whatsapp_fallback: false,
        default_reply_to_email: 'noreply@campus-erp.in',
      };

      return {
        integrations: accountsRes.rows.map((a: any) => ({
          id: String(a.id),
          kind: a.kind,
          provider: a.provider,
          public_config: a.public_config || {},
          secret_ref: a.secret_ref,
          is_active: a.is_active,
          is_platform_default: a.is_platform_default,
        })),
        settings: {
          ...defaults,
          ...(setRes.rows[0]?.value || {}),
          updated_at_ist: this.coreService.formatIstDateTime(setRes.rows[0]?.updated_at),
        },
        webhooks: {
          twilio_status_callback_path: '/api/v1/sms-panel/webhooks/twilio-status',
          resend_webhook_path: '/api/v1/sms-panel/webhooks/resend',
        },
      };
    });
  }

  async updateSettings(dto: UpdateSmsPanelSettingsDto, user: any) {
    const current = await this.getSettings();
    const merged = {
      default_sender_id:
        dto.default_sender_id !== undefined ? dto.default_sender_id : current.settings.default_sender_id,
      dlt_principal_entity_id:
        dto.dlt_principal_entity_id !== undefined
          ? dto.dlt_principal_entity_id.trim()
          : current.settings.dlt_principal_entity_id,
      daily_sms_cap: dto.daily_sms_cap ?? current.settings.daily_sms_cap,
      credit_low_threshold: dto.credit_low_threshold ?? current.settings.credit_low_threshold,
      unicode_sms_enabled:
        dto.unicode_sms_enabled !== undefined ? Boolean(dto.unicode_sms_enabled) : current.settings.unicode_sms_enabled,
      enable_whatsapp_fallback:
        dto.enable_whatsapp_fallback !== undefined
          ? Boolean(dto.enable_whatsapp_fallback)
          : current.settings.enable_whatsapp_fallback,
      default_reply_to_email:
        dto.default_reply_to_email !== undefined
          ? dto.default_reply_to_email.trim()
          : current.settings.default_reply_to_email,
    };

    await this.tenantDb.execute(async ({ query }) => {
      await query(
        `INSERT INTO module_setting (module_code, key, value, updated_by, updated_at)
         VALUES ('sms_panel', 'messaging_settings', $1::jsonb, $2, now())
         ON CONFLICT (institution_id, module_code, key)
         DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
        [JSON.stringify(merged), user?.userId ? Number(user.userId) : null]
      );
    });

    return this.getSettings();
  }

  async getOrEnsurePrintTemplate() {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT id, module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active
         FROM document_template
         WHERE module_code = 'sms_panel' AND kind = 'other'
         ORDER BY is_default DESC, id ASC LIMIT 1`
      );
      if (res.rows.length > 0) return res.rows[0];

      const ins = await query(
        `INSERT INTO document_template (
           module_code, kind, name, page_size, orientation, body_html, layout, is_default, parameters
         )
         VALUES (
           'sms_panel', 'other', 'Official SMS, Email & WhatsApp Delivery Audit Register',
           'A4', 'landscape',
           '<div class="sms-delivery-print"><h2>{{report_title}}</h2><p>Generated on {{generated_at}}</p>{{content_html}}</div>',
           jsonb_build_object(
             'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}}</h2><p>{{institute_code}} | Messaging & DLT Compliance Register</p></header>',
             'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;text-align:center;font-size:10px;">Generated by Campus ERP SMS, Email and WhatsApp Panel</footer>'
           ),
           true,
           ARRAY['institute_name', 'institute_code', 'report_title', 'generated_at', 'content_html']
         )
         RETURNING *`
      );
      return ins.rows[0];
    });
  }

  async listPrintTemplates() {
    await this.getOrEnsurePrintTemplate();
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT id, module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active
         FROM document_template
         WHERE module_code = 'sms_panel'
         ORDER BY id ASC`
      );
      return { data: res.rows };
    });
  }

  async updatePrintTemplate(idRaw: string, dto: UpdateSmsPrintTemplateDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(
        `SELECT * FROM document_template WHERE id = $1 AND module_code = 'sms_panel'`,
        [Number(idRaw)]
      );
      if (curRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Template Not Found', code: 'TEMPLATE_NOT_FOUND', message: 'Print template not found' },
          HttpStatus.NOT_FOUND
        );
      }
      const cur = curRes.rows[0];
      const curLayout = cur.layout || {};
      const nextLayout = {
        ...curLayout,
        header_html: dto.header_html !== undefined ? dto.header_html : curLayout.header_html || '',
        footer_html: dto.footer_html !== undefined ? dto.footer_html : curLayout.footer_html || '',
      };

      const upd = await query(
        `UPDATE document_template
         SET name = COALESCE($1, name),
             orientation = COALESCE($2, orientation),
             body_html = COALESCE($3, body_html),
             layout = $4::jsonb
         WHERE id = $5 AND module_code = 'sms_panel'
         RETURNING *`,
        [
          dto.name?.trim() || null,
          dto.orientation || null,
          dto.body_html || null,
          JSON.stringify(nextLayout),
          Number(idRaw),
        ]
      );
      return upd.rows[0];
    });
  }

  async renderPdfPrintJob(dto: PrintSmsReportPdfDto, user: any) {
    const template = dto.template_id
      ? await this.tenantDb.execute(async ({ query }) => {
          const r = await query(`SELECT * FROM document_template WHERE id = $1 AND module_code = 'sms_panel'`, [
            Number(dto.template_id),
          ]);
          return r.rows[0];
        })
      : await this.getOrEnsurePrintTemplate();

    if (!template) {
      throw new HttpException(
        { title: 'Template Not Found', code: 'TEMPLATE_NOT_FOUND', message: 'Print template not found' },
        HttpStatus.NOT_FOUND
      );
    }

    const instInfo = await this.tenantDb.execute(async ({ query }) => {
      const r = await query(
        `SELECT i.name, i.code, ip.institute_code
         FROM institution i LEFT JOIN institution_profile ip ON ip.institution_id = i.id LIMIT 1`
      );
      return r.rows[0] || { name: 'Campus ERP Institution', code: 'INST' };
    });

    const reportCode = dto.report_code || 'delivery_report';
    const generatedAt = this.coreService.formatIstDate(new Date()) || '';
    let reportTitle = 'SMS, Email & WhatsApp Delivery Report';
    let contentHtml = '';

    if (reportCode === 'senders_register') {
      reportTitle = 'TRAI DLT Registered Sender IDs';
      const senders = await this.coreService.listSenders({ ...(dto.filters || {}), page: 1, limit: 150 });
      contentHtml = `<table border="1" cellspacing="0" cellpadding="6" width="100%">
        <thead><tr><th>Sender ID</th><th>DLT Entity ID</th><th>Status</th><th>Templates</th></tr></thead>
        <tbody>${senders.data
          .map(
            (s: any) =>
              `<tr><td>${s.sender_id}</td><td>${s.dlt_entity_id || '—'}</td><td>${s.status}</td><td>${s.template_count || 0}</td></tr>`
          )
          .join('')}</tbody>
      </table>`;
    } else {
      const reports = await this.listDeliveryReports({ ...(dto.filters || {}), page: 1, limit: 150 });
      contentHtml = `<table border="1" cellspacing="0" cellpadding="6" width="100%">
        <thead><tr><th>Channel</th><th>Recipient</th><th>Provider</th><th>Provider SID</th><th>Status</th><th>Sent (IST)</th><th>Delivered (IST)</th></tr></thead>
        <tbody>${reports.data
          .map(
            (m: any) =>
              `<tr><td>${m.channel}</td><td>${m.to_address}</td><td>${m.provider_ref || ''}</td><td>${m.provider_message_id || ''}</td><td>${m.status}</td><td>${m.sent_at_ist || ''}</td><td>${m.delivered_at_ist || m.error || '—'}</td></tr>`
          )
          .join('')}</tbody>
      </table>`;
    }

    const replaceVars = (html: string) =>
      (html || '')
        .replace(/\{\{institute_name\}\}/g, instInfo.name || '')
        .replace(/\{\{institute_code\}\}/g, instInfo.institute_code || instInfo.code || '')
        .replace(/\{\{report_title\}\}/g, reportTitle)
        .replace(/\{\{generated_at\}\}/g, generatedAt)
        .replace(/\{\{content_html\}\}/g, contentHtml);

    const renderedHtml = [
      replaceVars(template.layout?.header_html || ''),
      replaceVars(template.body_html || '<div><h2>{{report_title}}</h2>{{content_html}}</div>'),
      replaceVars(template.layout?.footer_html || ''),
    ].join('\n');

    const pdfBuffer = this.coreService.buildValidPdfBuffer(renderedHtml, template.orientation || 'landscape');
    const { jobId, fileId } = await this.tenantDb.execute(async ({ query }) =>
      this.coreService.recordExportJobInTx(
        query,
        `sms_panel_${reportCode}`,
        'pdf',
        { ...(dto.filters || {}), templateId: template.id },
        pdfBuffer,
        user?.userId
      )
    );

    return {
      jobId,
      fileId,
      status: 'done',
      format: 'pdf',
      reportCode,
      templateId: String(template.id),
      templateName: template.name,
      renderedHtml,
      pdfBase64: pdfBuffer.toString('base64'),
      byteLength: pdfBuffer.byteLength,
    };
  }
}
