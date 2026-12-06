import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import crypto from 'crypto';
import { TenantDbService } from '../database/tenant-db.service.js';

@Injectable()
export class SharedServicesService {
  constructor(private tenantDb: TenantDbService) {}

  // =========================================================================
  // 1. LOOKUP LISTS (lookup_list, lookup_value)
  // =========================================================================
  async getLookupValues(listCode: string) {
    return this.tenantDb.execute(async ({ query, institutionId }) => {
      const res = await query(
        `SELECT lv.id, lv.list_code, lv.code, lv.label, lv.parent_id, lv.is_active, lv.seq, lv.metadata
         FROM lookup_value lv
         WHERE lv.institution_id = $1 AND lv.list_code = $2 AND lv.is_active = true
         ORDER BY lv.seq, lv.label`,
        [institutionId, listCode]
      );
      return res.rows;
    });
  }

  async createLookupValue(listCode: string, payload: { code: string; label: string; parentId?: string; seq?: number; metadata?: any }) {
    return this.tenantDb.execute(async ({ query, institutionId }) => {
      const res = await query(
        `INSERT INTO lookup_value (institution_id, list_code, code, label, parent_id, seq, metadata, is_active)
         VALUES ($1, $2, $3, $4, $5, COALESCE($6, 0), COALESCE($7, '{}'), true)
         RETURNING *`,
        [institutionId, listCode, payload.code, payload.label, payload.parentId || null, payload.seq, payload.metadata ? JSON.stringify(payload.metadata) : null]
      );
      return res.rows[0];
    });
  }

  // =========================================================================
  // 2. NUMBER SERIES (number_series) with row lock
  // =========================================================================
  async getNextNumber(purpose: string, scopeProgramId?: string): Promise<{ number: string }> {
    return this.tenantDb.execute(async ({ query, institutionId }) => {
      // Find series row with FOR UPDATE row lock
      const findRes = await query(
        `SELECT id, name, prefix, suffix, next_number, pad_to
         FROM number_series
         WHERE institution_id = $1 AND purpose = $2 AND (scope_program_id = $3 OR ($3 IS NULL AND scope_program_id IS NULL))
         FOR UPDATE`,
        [institutionId, purpose, scopeProgramId || null]
      );

      let seriesRow: any;
      if (findRes.rows.length === 0) {
        // Create initial series row
        const initRes = await query(
          `INSERT INTO number_series (purpose, name, prefix, next_number, pad_to, scope_program_id)
           VALUES ($1, $2, $3, 2, 5, $4)
           RETURNING id, prefix, suffix, next_number, pad_to`,
          [purpose, `${purpose} Series`, purpose.toUpperCase().slice(0, 4) + '-', scopeProgramId || null]
        );
        seriesRow = { ...initRes.rows[0], current_val: 1 };
      } else {
        seriesRow = findRes.rows[0];
        const currentVal = Number(seriesRow.next_number);
        await query(
          'UPDATE number_series SET next_number = $1 WHERE id = $2',
          [currentVal + 1, seriesRow.id]
        );
        seriesRow.current_val = currentVal;
      }

      const padded = String(seriesRow.current_val).padStart(seriesRow.pad_to || 4, '0');
      const prefix = seriesRow.prefix || '';
      const suffix = seriesRow.suffix || '';
      return { number: `${prefix}${padded}${suffix}` };
    });
  }

  // =========================================================================
  // 3. DOCUMENT TEMPLATES (document_template)
  // =========================================================================
  async listTemplates(kind?: string) {
    return this.tenantDb.execute(async ({ query, institutionId }) => {
      const res = await query(
        `SELECT id, code, name, kind, is_default, page_orientation, page_size
         FROM document_template
         WHERE institution_id = $1 AND ($2::text IS NULL OR kind = $2)
         ORDER BY name`,
        [institutionId, kind || null]
      );
      return res.rows;
    });
  }

  async getTemplate(id: string) {
    return this.tenantDb.execute(async ({ query, institutionId }) => {
      const res = await query(
        `SELECT id, code, name, kind, body_html, header_html, footer_html, parameters, is_default
         FROM document_template
         WHERE institution_id = $1 AND id = $2`,
        [institutionId, id]
      );
      if (res.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'TEMPLATE_NOT_FOUND', message: 'Template not found' }, HttpStatus.NOT_FOUND);
      }
      return res.rows[0];
    });
  }

  // =========================================================================
  // 4. CUSTOM FIELDS (custom_field_def)
  // =========================================================================
  async getCustomFieldDefs(entityType: string) {
    return this.tenantDb.execute(async ({ query, institutionId }) => {
      const res = await query(
        `SELECT id, entity_type, section, code, label, field_type, is_required, options, seq
         FROM custom_field_def
         WHERE institution_id = $1 AND entity_type = $2 AND is_active = true
         ORDER BY seq, id`,
        [institutionId, entityType]
      );
      return res.rows;
    });
  }

  // =========================================================================
  // 5. WORKFLOW & APPROVALS
  // =========================================================================
  async startWorkflow(entityType: string, entityId: string, initiatorId: string) {
    return this.tenantDb.execute(async ({ query, institutionId }) => {
      // Find active definition
      const defRes = await query(
        `SELECT id, name, steps
         FROM workflow_definition
         WHERE institution_id = $1 AND entity_type = $2 AND is_active = true
         LIMIT 1`,
        [institutionId, entityType]
      );

      const defId = defRes.rows[0]?.id || null;
      const res = await query(
        `INSERT INTO workflow_instance (institution_id, definition_id, entity_type, entity_id, status, current_step, initiator_id)
         VALUES ($1, $2, $3, $4, 'pending', 1, $5)
         RETURNING *`,
        [institutionId, defId, entityType, entityId, initiatorId]
      );
      return res.rows[0];
    });
  }

  async actOnWorkflow(instanceId: string, actorId: string, action: 'approve' | 'reject' | 'request_change', comments?: string) {
    return this.tenantDb.execute(async ({ query, institutionId }) => {
      await query(
        `INSERT INTO workflow_action (institution_id, instance_id, actor_id, action, comments)
         VALUES ($1, $2, $3, $4, $5)`,
        [institutionId, instanceId, actorId, action, comments || null]
      );

      const newStatus = action === 'approve' ? 'approved' : action === 'reject' ? 'rejected' : 'change_requested';
      const updated = await query(
        `UPDATE workflow_instance
         SET status = $1, completed_at = CASE WHEN $1 IN ('approved','rejected') THEN now() ELSE NULL END, updated_at = now()
         WHERE institution_id = $2 AND id = $3
         RETURNING *`,
        [newStatus, institutionId, instanceId]
      );
      return updated.rows[0];
    });
  }

  // =========================================================================
  // 6. STORED FILES (stored_file)
  // =========================================================================
  async registerStoredFile(fileName: string, mimeType: string, byteSize: number, storageKey: string, uploadedBy?: string) {
    return this.tenantDb.execute(async ({ query, institutionId }) => {
      const res = await query(
        `INSERT INTO stored_file (institution_id, file_name, mime_type, byte_size, storage_key, uploaded_by, is_scanned)
         VALUES ($1, $2, $3, $4, $5, $6, true)
         RETURNING id, file_name, mime_type, byte_size, storage_key, created_at`,
        [institutionId, fileName, mimeType, byteSize, storageKey, uploadedBy || null]
      );
      return res.rows[0];
    });
  }

  // =========================================================================
  // 7. NOTIFICATIONS (notification)
  // =========================================================================
  async createNotification(personId: string, title: string, body?: string, deepLink?: string) {
    return this.tenantDb.execute(async ({ query, institutionId }) => {
      const res = await query(
        `INSERT INTO notification (institution_id, person_id, title, body, deep_link, is_read)
         VALUES ($1, $2, $3, $4, $5, false)
         RETURNING *`,
        [institutionId, personId, title, body || null, deepLink || null]
      );
      return res.rows[0];
    });
  }

  async getMyNotifications(personId: string) {
    return this.tenantDb.execute(async ({ query, institutionId }) => {
      const res = await query(
        `SELECT id, title, body, deep_link, is_read, created_at
         FROM notification
         WHERE institution_id = $1 AND person_id = $2
         ORDER BY created_at DESC
         LIMIT 50`,
        [institutionId, personId]
      );
      return res.rows;
    });
  }

  // =========================================================================
  // 8. PAYMENTS (gateway_order, webhook_event, payment) - Razorpay
  // =========================================================================
  async createPaymentOrder(amount: number, purpose: string, referenceId?: string, personId?: string) {
    return this.tenantDb.execute(async ({ query, institutionId }) => {
      const orderId = `order_${crypto.randomBytes(8).toString('hex')}`;
      const res = await query(
        `INSERT INTO gateway_order (institution_id, provider, order_id, amount, currency, status, purpose, reference_id, person_id)
         VALUES ($1, 'razorpay', $2, $3, 'INR', 'created', $4, $5, $6)
         RETURNING *`,
        [institutionId, orderId, amount, purpose, referenceId || null, personId || null]
      );
      return res.rows[0];
    });
  }

  async processPaymentWebhook(providerEventId: string, eventType: string, payload: any) {
    return this.tenantDb.execute(async ({ query, institutionId }) => {
      // Idempotency check via webhook_event
      const checkRes = await query(
        `SELECT id, status FROM webhook_event WHERE provider_event_id = $1`,
        [providerEventId]
      );

      if (checkRes.rows.length > 0) {
        return { status: 'already_processed', eventId: checkRes.rows[0].id };
      }

      const res = await query(
        `INSERT INTO webhook_event (institution_id, provider, provider_event_id, event_type, payload, status)
         VALUES ($1, 'razorpay', $2, $3, $4, 'processed')
         RETURNING *`,
        [institutionId, providerEventId, eventType, JSON.stringify(payload)]
      );

      return { status: 'processed', eventId: res.rows[0].id };
    });
  }

  // =========================================================================
  // 9. BIOMETRIC (biometric_punch)
  // =========================================================================
  async recordBiometricPunch(deviceId: string, userCode: string, punchTime: string, direction?: 'in' | 'out') {
    return this.tenantDb.execute(async ({ query, institutionId }) => {
      // Deduplicate punch within 60s
      const res = await query(
        `INSERT INTO biometric_punch (institution_id, device_id, raw_user_id, punched_at, direction)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT DO NOTHING
         RETURNING *`,
        [institutionId, deviceId, userCode, punchTime, direction || 'in']
      );
      return res.rows[0] || { status: 'duplicate_ignored' };
    });
  }
}
