import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import crypto from 'crypto';
import { TenantDbService } from '../database/tenant-db.service.js';
import { AdmissionCrmCoreService } from './admission-crm-core.service.js';
import {
  CreateCrmSequenceDto,
  UpdateCrmSequenceDto,
  CreateCrmSequenceStepDto,
  UpdateCrmSequenceStepDto,
  EnrollCrmSequenceDto,
  CreateCrmPublisherDto,
  UpdateCrmPublisherDto,
  CreateCrmCampaignDto,
  UpdateCrmCampaignDto,
  DispatchCrmCommunicationDto,
  CreateCrmCallDto,
  UpdateCrmCallDto,
  InitiateIvrCallDto,
  CreateCrmWorkflowDto,
  UpdateCrmWorkflowDto,
  CreateCrmQueryDto,
  UpdateCrmQueryDto,
  AnswerCrmQueryDto,
} from './dto/admission-crm.dto.js';

@Injectable()
export class AdmissionCrmEngagementService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly core: AdmissionCrmCoreService
  ) {}

  // =========================================================================
  // 1. DRIP LEAD MARKETING (crm_sequence, crm_sequence_step, crm_sequence_enrollment)
  // =========================================================================

  async listSequences(filters: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const search = filters.search?.trim() ? `%${filters.search.trim()}%` : null;
      const seqRes = await query(
        `SELECT cs.*,
                (SELECT COUNT(*)::int FROM crm_sequence_step css WHERE css.sequence_id = cs.id) AS step_count,
                (SELECT COUNT(*)::int FROM crm_sequence_enrollment cse WHERE cse.sequence_id = cs.id AND cse.stopped_at IS NULL) AS active_enrollments,
                (SELECT COUNT(*)::int FROM crm_sequence_enrollment cse WHERE cse.sequence_id = cs.id) AS total_enrollments
         FROM crm_sequence cs
         WHERE ($1::text IS NULL OR cs.name ILIKE $1 OR cs.trigger_stage ILIKE $1)
         ORDER BY cs.id DESC`,
        [search]
      );

      const stepsRes = await query(
        `SELECT css.*, mt.name AS template_name, mt.channel AS template_channel
         FROM crm_sequence_step css
         LEFT JOIN message_template mt ON mt.id = css.template_id
         ORDER BY css.sequence_id ASC, css.seq ASC`
      );

      const enrollmentsRes = await query(
        `SELECT cse.*, cs.name AS sequence_name, ae.applicant_name, ae.email, ae.phone, ae.stage
         FROM crm_sequence_enrollment cse
         JOIN crm_sequence cs ON cs.id = cse.sequence_id
         JOIN admission_enquiry ae ON ae.id = cse.enquiry_id
         ORDER BY cse.next_run_at ASC NULLS LAST, cse.enquiry_id DESC
         LIMIT 150`
      );

      const stepsBySeq = new Map<string, any[]>();
      for (const st of stepsRes.rows) {
        const sid = String(st.sequence_id);
        if (!stepsBySeq.has(sid)) stepsBySeq.set(sid, []);
        stepsBySeq.get(sid)!.push({
          ...st,
          id: String(st.id),
          sequence_id: sid,
          template_id: String(st.template_id),
        });
      }

      return {
        data: seqRes.rows.map((s: any) => ({
          ...s,
          id: String(s.id),
          steps: stepsBySeq.get(String(s.id)) || [],
        })),
        enrollments: enrollmentsRes.rows.map((e: any) => ({
          ...e,
          sequence_id: String(e.sequence_id),
          enquiry_id: String(e.enquiry_id),
          next_run_at_ist: this.core.formatIstDateTime(e.next_run_at),
          stopped_at_ist: this.core.formatIstDateTime(e.stopped_at),
        })),
        total: seqRes.rows.length,
      };
    });
  }

  async getSequence(idRaw: string) {
    const id = Number(idRaw);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException(
        { title: 'Sequence Not Found', code: 'SEQUENCE_NOT_FOUND', message: 'Drip sequence not found' },
        HttpStatus.NOT_FOUND
      );
    }
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`SELECT * FROM crm_sequence WHERE id = $1`, [id]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Sequence Not Found', code: 'SEQUENCE_NOT_FOUND', message: 'Drip sequence not found' },
          HttpStatus.NOT_FOUND
        );
      }
      const steps = await query(
        `SELECT css.*, mt.name AS template_name, mt.channel AS template_channel
         FROM crm_sequence_step css
         LEFT JOIN message_template mt ON mt.id = css.template_id
         WHERE css.sequence_id = $1
         ORDER BY css.seq ASC`,
        [Number(idRaw)]
      );
      return {
        ...res.rows[0],
        id: String(res.rows[0].id),
        steps: steps.rows.map((s: any) => ({
          ...s,
          id: String(s.id),
          sequence_id: String(s.sequence_id),
          template_id: String(s.template_id),
        })),
      };
    });
  }

  async createSequence(dto: CreateCrmSequenceDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const ins = await query(
        `INSERT INTO crm_sequence (name, trigger_stage, is_active)
         VALUES ($1, $2, $3)
         RETURNING *`,
        [dto.name.trim(), dto.trigger_stage.trim(), dto.is_active !== false]
      );
      return { ...ins.rows[0], id: String(ins.rows[0].id) };
    });
  }

  async updateSequence(idRaw: string, dto: UpdateCrmSequenceDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const upd = await query(
        `UPDATE crm_sequence
         SET name = COALESCE($1, name),
             trigger_stage = COALESCE($2, trigger_stage),
             is_active = COALESCE($3, is_active)
         WHERE id = $4
         RETURNING *`,
        [
          dto.name?.trim() || null,
          dto.trigger_stage?.trim() || null,
          dto.is_active !== undefined ? dto.is_active : null,
          Number(idRaw),
        ]
      );
      if (upd.rows.length === 0) {
        throw new HttpException(
          { title: 'Sequence Not Found', code: 'SEQUENCE_NOT_FOUND', message: 'Drip sequence not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return { ...upd.rows[0], id: String(upd.rows[0].id) };
    });
  }

  async deleteSequence(idRaw: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(`DELETE FROM crm_sequence WHERE id = $1 RETURNING id`, [Number(idRaw)]);
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Sequence Not Found', code: 'SEQUENCE_NOT_FOUND', message: 'Drip sequence not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: String(idRaw) };
    });
  }

  async exportSequences(user?: any) {
    const listing = await this.listSequences();
    const lines = ['id,name,trigger_stage,is_active,step_count,active_enrollments,total_enrollments'];
    for (const s of listing.data) {
      lines.push(
        [
          s.id,
          s.name,
          s.trigger_stage,
          s.is_active ? 'Yes' : 'No',
          s.step_count,
          s.active_enrollments,
          s.total_enrollments,
        ]
          .map((v) => this.core.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    const { jobId } = await this.tenantDb.execute(async ({ query }) =>
      this.core.recordExportJobInTx(query, 'crm_sequences_export', 'csv', {}, Buffer.from(csv, 'utf8'), user?.userId)
    );
    return { export_job_id: jobId, rowCount: listing.data.length, csv };
  }

  async createSequenceStep(dto: CreateCrmSequenceStepDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const ins = await query(
        `INSERT INTO crm_sequence_step (sequence_id, seq, delay_hours, template_id)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (sequence_id, seq)
         DO UPDATE SET delay_hours = EXCLUDED.delay_hours, template_id = EXCLUDED.template_id
         RETURNING *`,
        [Number(dto.sequence_id), Number(dto.seq), Number(dto.delay_hours), Number(dto.template_id)]
      );
      return {
        ...ins.rows[0],
        id: String(ins.rows[0].id),
        sequence_id: String(ins.rows[0].sequence_id),
        template_id: String(ins.rows[0].template_id),
      };
    });
  }

  async updateSequenceStep(idRaw: string, dto: UpdateCrmSequenceStepDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const upd = await query(
        `UPDATE crm_sequence_step
         SET seq = COALESCE($1, seq),
             delay_hours = COALESCE($2, delay_hours),
             template_id = COALESCE($3, template_id)
         WHERE id = $4
         RETURNING *`,
        [
          dto.seq ?? null,
          dto.delay_hours ?? null,
          dto.template_id ? Number(dto.template_id) : null,
          Number(idRaw),
        ]
      );
      if (upd.rows.length === 0) {
        throw new HttpException(
          { title: 'Step Not Found', code: 'SEQUENCE_STEP_NOT_FOUND', message: 'Sequence step not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return { ...upd.rows[0], id: String(upd.rows[0].id) };
    });
  }

  async deleteSequenceStep(idRaw: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(`DELETE FROM crm_sequence_step WHERE id = $1 RETURNING id`, [Number(idRaw)]);
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Step Not Found', code: 'SEQUENCE_STEP_NOT_FOUND', message: 'Sequence step not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: String(idRaw) };
    });
  }

  async enrollInSequence(dto: EnrollCrmSequenceDto) {
    const ids: number[] = [];
    if (dto.enquiry_id) ids.push(Number(dto.enquiry_id));
    if (Array.isArray(dto.enquiry_ids)) {
      for (const x of dto.enquiry_ids) ids.push(Number(x));
    }
    const cleanIds = Array.from(new Set(ids.filter((n) => Number.isFinite(n) && n > 0)));
    if (cleanIds.length === 0) {
      throw new HttpException(
        { title: 'Lead Required', code: 'ENQUIRY_REQUIRED', message: 'Provide enquiry_id or enquiry_ids' },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      const seqId = Number(dto.sequence_id);
      const stepRes = await query(
        `SELECT delay_hours FROM crm_sequence_step WHERE sequence_id = $1 ORDER BY seq ASC LIMIT 1`,
        [seqId]
      );
      const delayHours = stepRes.rows[0]?.delay_hours != null ? Number(stepRes.rows[0].delay_hours) : 0;
      const enrolled: any[] = [];

      for (const eid of cleanIds) {
        const ins = await query(
          `INSERT INTO crm_sequence_enrollment (sequence_id, enquiry_id, next_step, next_run_at, stopped_at)
           VALUES ($1, $2, 1, now() + ($3 || ' hours')::interval, NULL)
           ON CONFLICT (sequence_id, enquiry_id)
           DO UPDATE SET stopped_at = NULL, next_step = 1, next_run_at = now() + ($3 || ' hours')::interval
           RETURNING *`,
          [seqId, eid, String(delayHours)]
        );
        enrolled.push({
          ...ins.rows[0],
          sequence_id: String(ins.rows[0].sequence_id),
          enquiry_id: String(ins.rows[0].enquiry_id),
        });
      }
      return { enrolled_count: enrolled.length, enrollments: enrolled };
    });
  }

  async stopSequenceEnrollment(sequenceIdRaw: string, enquiryIdRaw: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const upd = await query(
        `UPDATE crm_sequence_enrollment
         SET stopped_at = now()
         WHERE sequence_id = $1 AND enquiry_id = $2
         RETURNING *`,
        [Number(sequenceIdRaw), Number(enquiryIdRaw)]
      );
      if (upd.rows.length === 0) {
        throw new HttpException(
          { title: 'Enrollment Not Found', code: 'ENROLLMENT_NOT_FOUND', message: 'Drip enrollment not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return {
        ...upd.rows[0],
        sequence_id: String(upd.rows[0].sequence_id),
        enquiry_id: String(upd.rows[0].enquiry_id),
      };
    });
  }

  async runDueSequenceSteps(user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const dueRes = await query(
        `SELECT cse.sequence_id, cse.enquiry_id, cse.next_step,
                ae.applicant_name, ae.email, ae.phone,
                css.id AS step_id, css.template_id,
                mt.channel, mt.body, mt.name AS template_name
         FROM crm_sequence_enrollment cse
         JOIN crm_sequence cs ON cs.id = cse.sequence_id AND cs.is_active = true
         JOIN admission_enquiry ae ON ae.id = cse.enquiry_id
         JOIN crm_sequence_step css ON css.sequence_id = cse.sequence_id AND css.seq = cse.next_step
         JOIN message_template mt ON mt.id = css.template_id
         WHERE cse.stopped_at IS NULL
           AND (cse.next_run_at IS NULL OR cse.next_run_at <= now() + interval '365 days')
         LIMIT 50`
      );

      let dispatched = 0;
      for (const row of dueRes.rows) {
        const toAddr = row.channel === 'email' ? row.email : row.phone;
        if (toAddr) {
          const rendered = String(row.body || '').replace(/\{\{\s*applicant_name\s*\}\}/g, row.applicant_name || 'Applicant');
          const provider = row.channel === 'email' ? 'resend' : row.channel === 'sms' ? 'twilio' : 'whatsapp_business';
          await query(
            `INSERT INTO message (template_id, channel, to_address, body, status, provider_ref, credits_used, sent_at, provider_message_id)
             VALUES ($1, $2, $3, $4, 'sent', $5, 1, now(), $6)`,
            [row.template_id, row.channel, toAddr, rendered, provider, `drip_${crypto.randomBytes(8).toString('hex')}`]
          );
          const actKind = ['email', 'sms', 'whatsapp'].includes(row.channel) ? row.channel : 'note';
          await query(
            `INSERT INTO crm_activity (enquiry_id, kind, by_user_id, outcome, body)
             VALUES ($1, $2, $3, 'drip_sent', $4)`,
            [
              row.enquiry_id,
              actKind,
              user?.userId ? Number(user.userId) : null,
              `Drip step #${row.next_step} (${row.template_name}): ${rendered.slice(0, 240)}`,
            ]
          );
          dispatched++;
        }

        // Advance to next step or stop if complete
        const nextStepRes = await query(
          `SELECT seq, delay_hours FROM crm_sequence_step
           WHERE sequence_id = $1 AND seq > $2
           ORDER BY seq ASC LIMIT 1`,
          [row.sequence_id, row.next_step]
        );
        if (nextStepRes.rows.length > 0) {
          await query(
            `UPDATE crm_sequence_enrollment
             SET next_step = $1, next_run_at = now() + ($2 || ' hours')::interval
             WHERE sequence_id = $3 AND enquiry_id = $4`,
            [
              nextStepRes.rows[0].seq,
              String(nextStepRes.rows[0].delay_hours || 24),
              row.sequence_id,
              row.enquiry_id,
            ]
          );
        } else {
          await query(
            `UPDATE crm_sequence_enrollment SET stopped_at = now() WHERE sequence_id = $1 AND enquiry_id = $2`,
            [row.sequence_id, row.enquiry_id]
          );
        }
      }
      return { processed: dueRes.rows.length, dispatched };
    });
  }

  // =========================================================================
  // 2. PUBLISHERS & CONSULTANCY (crm_publisher)
  // =========================================================================

  async listPublishers(filters: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const search = filters.search?.trim() ? `%${filters.search.trim()}%` : null;
      const kindFilter = filters.kind && filters.kind !== 'all' ? String(filters.kind) : null;
      const consultancyOnly = filters.consultancy_only === 'true' || filters.consultancy_only === true;

      const res = await query(
        `SELECT pub.*,
                COUNT(ae.id)::int AS total_leads,
                COUNT(ae.id) FILTER (WHERE ae.is_verified = true)::int AS verified_leads,
                COUNT(ae.id) FILTER (WHERE ae.duplicate_of_id IS NOT NULL)::int AS duplicate_leads,
                COUNT(ae.id) FILTER (WHERE ae.stage = 'qualified')::int AS qualified_leads,
                COUNT(ae.id) FILTER (WHERE ae.stage = 'applied')::int AS applied_leads,
                COUNT(ae.id) FILTER (WHERE ae.stage = 'offered')::int AS offered_leads,
                COUNT(ae.id) FILTER (WHERE ae.stage = 'admitted' OR ae.status = 'registered')::int AS admitted_leads,
                COALESCE(ROUND(AVG(ae.score), 1), 0) AS avg_score,
                (SELECT COUNT(*)::int FROM crm_raw_lead rl WHERE rl.publisher_id = pub.id) AS raw_leads_count
         FROM crm_publisher pub
         LEFT JOIN admission_enquiry ae ON ae.publisher_id = pub.id
         WHERE ($1::text IS NULL OR pub.name ILIKE $1 OR COALESCE(pub.tracking_code, '') ILIKE $1)
           AND ($2::text IS NULL OR pub.kind = $2)
           AND ($3::boolean = false OR pub.kind IN ('consultancy', 'agent'))
         GROUP BY pub.id
         ORDER BY pub.id DESC`,
        [search, kindFilter, consultancyOnly]
      );

      // Standard annual tuition estimate per admitted student for commission calculation if invoice not yet booked
      const avgFeeRes = await query(`SELECT COALESCE(AVG(total), 85000.00)::numeric(12,2)::text AS avg_total FROM fee_invoice`);
      const avgFeePaise = this.core.toPaise(avgFeeRes.rows[0]?.avg_total || '85000.00');

      const data = res.rows.map((r: any) => {
        const totalLeads = Number(r.total_leads || 0);
        const verifiedLeads = Number(r.verified_leads || 0);
        const admittedLeads = Number(r.admitted_leads || 0);
        const cplPaise = this.core.toPaise(r.cost_per_lead);
        const totalLeadSpendPaise = cplPaise * BigInt(totalLeads);
        const commissionPerAdmitted = this.core.calcCommissionPaise(avgFeePaise, r.commission_pct);
        const totalCommissionPaise = commissionPerAdmitted * BigInt(admittedLeads);
        const costPerAdmissionPaise =
          admittedLeads > 0 ? (totalLeadSpendPaise + totalCommissionPaise) / BigInt(admittedLeads) : 0n;

        return {
          ...r,
          id: String(r.id),
          cost_per_lead: r.cost_per_lead != null ? this.core.paiseToRupees(cplPaise) : null,
          commission_pct: r.commission_pct != null ? String(r.commission_pct) : null,
          total_leads: totalLeads,
          verified_leads: verifiedLeads,
          verified_leads_pct: this.core.calcPct(verifiedLeads, totalLeads),
          duplicate_leads: Number(r.duplicate_leads || 0),
          duplicate_leads_pct: this.core.calcPct(Number(r.duplicate_leads || 0), totalLeads),
          qualified_leads: Number(r.qualified_leads || 0),
          applied_leads: Number(r.applied_leads || 0),
          offered_leads: Number(r.offered_leads || 0),
          admitted_leads: admittedLeads,
          conversion_pct: this.core.calcPct(admittedLeads, totalLeads),
          avg_score: Number(r.avg_score || 0),
          raw_leads_count: Number(r.raw_leads_count || 0),
          estimated_cpl_spend: this.core.paiseToRupees(totalLeadSpendPaise),
          estimated_commission_payable: this.core.paiseToRupees(totalCommissionPaise),
          effective_cost_per_admission: this.core.paiseToRupees(costPerAdmissionPaise),
        };
      });

      const totalAllLeads = data.reduce((acc, x) => acc + x.total_leads, 0);
      const totalAllVerified = data.reduce((acc, x) => acc + x.verified_leads, 0);
      const totalAllAdmitted = data.reduce((acc, x) => acc + x.admitted_leads, 0);

      return {
        overview: {
          publisher_count: data.length,
          total_leads: totalAllLeads,
          verified_leads: totalAllVerified,
          verified_leads_pct: this.core.calcPct(totalAllVerified, totalAllLeads),
          admitted_leads: totalAllAdmitted,
          overall_conversion_pct: this.core.calcPct(totalAllAdmitted, totalAllLeads),
        },
        data,
        total: data.length,
      };
    });
  }

  async getPublisher(idRaw: string) {
    const id = Number(idRaw);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException(
        { title: 'Publisher Not Found', code: 'PUBLISHER_NOT_FOUND', message: 'Publisher not found' },
        HttpStatus.NOT_FOUND
      );
    }
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`SELECT * FROM crm_publisher WHERE id = $1`, [id]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Publisher Not Found', code: 'PUBLISHER_NOT_FOUND', message: 'Publisher not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return { ...res.rows[0], id: String(res.rows[0].id) };
    });
  }

  async createPublisher(dto: CreateCrmPublisherDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const tracking =
        dto.tracking_code?.trim() ||
        `PUB-${this.tenantDb.institutionId}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const cpl = dto.cost_per_lead != null && dto.cost_per_lead !== '' ? this.core.paiseToRupees(this.core.toPaise(dto.cost_per_lead)) : null;

      const ins = await query(
        `INSERT INTO crm_publisher (name, kind, tracking_code, cost_per_lead, commission_pct, is_active)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [
          dto.name.trim(),
          dto.kind || 'publisher',
          tracking,
          cpl,
          dto.commission_pct != null && dto.commission_pct !== '' ? Number(dto.commission_pct) : null,
          dto.is_active !== false,
        ]
      );
      return { ...ins.rows[0], id: String(ins.rows[0].id) };
    });
  }

  async updatePublisher(idRaw: string, dto: UpdateCrmPublisherDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(`SELECT * FROM crm_publisher WHERE id = $1`, [Number(idRaw)]);
      if (curRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Publisher Not Found', code: 'PUBLISHER_NOT_FOUND', message: 'Publisher not found' },
          HttpStatus.NOT_FOUND
        );
      }
      const cur = curRes.rows[0];
      const nextCpl =
        dto.cost_per_lead !== undefined
          ? dto.cost_per_lead !== null && dto.cost_per_lead !== ''
            ? this.core.paiseToRupees(this.core.toPaise(dto.cost_per_lead))
            : null
          : cur.cost_per_lead;

      const upd = await query(
        `UPDATE crm_publisher
         SET name = COALESCE($1, name),
             kind = COALESCE($2, kind),
             tracking_code = COALESCE($3, tracking_code),
             cost_per_lead = $4,
             commission_pct = $5,
             is_active = COALESCE($6, is_active)
         WHERE id = $7
         RETURNING *`,
        [
          dto.name?.trim() || null,
          dto.kind || null,
          dto.tracking_code?.trim() || null,
          nextCpl,
          dto.commission_pct !== undefined
            ? dto.commission_pct !== null && dto.commission_pct !== ''
              ? Number(dto.commission_pct)
              : null
            : cur.commission_pct,
          dto.is_active !== undefined ? dto.is_active : null,
          Number(idRaw),
        ]
      );
      return { ...upd.rows[0], id: String(upd.rows[0].id) };
    });
  }

  async deletePublisher(idRaw: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const id = Number(idRaw);
      await query(`UPDATE admission_enquiry SET publisher_id = NULL WHERE publisher_id = $1`, [id]);
      await query(`UPDATE crm_raw_lead SET publisher_id = NULL WHERE publisher_id = $1`, [id]);
      const del = await query(`DELETE FROM crm_publisher WHERE id = $1 RETURNING id`, [id]);
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Publisher Not Found', code: 'PUBLISHER_NOT_FOUND', message: 'Publisher not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: String(id) };
    });
  }

  async exportPublishers(filters: Record<string, any>, user?: any) {
    const listing = await this.listPublishers(filters);
    const lines = [
      'id,name,kind,tracking_code,total_leads,verified_leads,verified_leads_pct,admitted_leads,conversion_pct,cost_per_lead,commission_pct,estimated_cpl_spend,estimated_commission_payable',
    ];
    for (const p of listing.data) {
      lines.push(
        [
          p.id,
          p.name,
          p.kind,
          p.tracking_code || '',
          p.total_leads,
          p.verified_leads,
          p.verified_leads_pct,
          p.admitted_leads,
          p.conversion_pct,
          p.cost_per_lead || '0.00',
          p.commission_pct || '0.00',
          p.estimated_cpl_spend,
          p.estimated_commission_payable,
        ]
          .map((v) => this.core.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    const { jobId } = await this.tenantDb.execute(async ({ query }) =>
      this.core.recordExportJobInTx(query, 'crm_publishers_export', 'csv', filters, Buffer.from(csv, 'utf8'), user?.userId)
    );
    return { export_job_id: jobId, rowCount: listing.data.length, csv };
  }

  // =========================================================================
  // 3. COMMUNICATION HUB (message, message_template, integration_account)
  // =========================================================================

  async getCommunicationHub(filters: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const channelFilter = filters.channel && filters.channel !== 'all' ? String(filters.channel) : null;
      const accountsRes = await query(
        `SELECT id, kind, provider, public_config, secret_ref, is_active, (institution_id IS NULL) AS is_platform_default
         FROM integration_account
         WHERE kind IN ('email', 'sms', 'whatsapp')
         ORDER BY (institution_id IS NULL) ASC, kind ASC, id ASC`
      );
      const templatesRes = await query(
        `SELECT mt.*, ss.sender_id AS sender_header, ss.dlt_entity_id
         FROM message_template mt
         LEFT JOIN sms_sender_id ss ON ss.id = mt.sender_id
         WHERE ($1::text IS NULL OR mt.channel = $1)
         ORDER BY mt.id DESC`,
        [channelFilter]
      );
      const messagesRes = await query(
        `SELECT m.*, mt.name AS template_name
         FROM message m
         LEFT JOIN message_template mt ON mt.id = m.template_id
         WHERE ($1::text IS NULL OR m.channel = $1)
         ORDER BY m.id DESC LIMIT 100`,
        [channelFilter]
      );
      const statsRes = await query(
        `SELECT channel,
                COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE status IN ('sent', 'delivered'))::int AS sent,
                COUNT(*) FILTER (WHERE status = 'delivered')::int AS delivered,
                COUNT(*) FILTER (WHERE status = 'failed')::int AS failed
         FROM message
         GROUP BY channel`
      );

      return {
        integrations: accountsRes.rows.map((a: any) => ({ ...a, id: String(a.id) })),
        templates: templatesRes.rows.map((t: any) => ({ ...t, id: String(t.id) })),
        messages: messagesRes.rows.map((m: any) => ({
          ...m,
          id: String(m.id),
          sent_at_ist: this.core.formatIstDateTime(m.sent_at),
          delivered_at_ist: this.core.formatIstDateTime(m.delivered_at),
        })),
        channelStats: statsRes.rows,
      };
    });
  }

  async dispatchCommunication(dto: DispatchCrmCommunicationDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const scope = await this.core.resolveVisibilityScopeInTx(query, user);
      const channel = dto.channel;

      let templateRow: any = null;
      if (dto.template_id) {
        const tRes = await query(`SELECT * FROM message_template WHERE id = $1`, [Number(dto.template_id)]);
        if (tRes.rows.length === 0) {
          throw new HttpException(
            { title: 'Template Not Found', code: 'MESSAGE_TEMPLATE_NOT_FOUND', message: 'Message template not found' },
            HttpStatus.NOT_FOUND
          );
        }
        templateRow = tRes.rows[0];
      }

      if (channel === 'sms') {
        if (!templateRow || !templateRow.is_approved || !templateRow.dlt_template_id) {
          throw new HttpException(
            {
              title: 'DLT Template Required',
              code: 'DLT_TEMPLATE_REQUIRED',
              message: 'Indian SMS requires an approved template with a valid dlt_template_id.',
            },
            HttpStatus.UNPROCESSABLE_ENTITY
          );
        }
        const effectiveSenderId = dto.sender_id
          ? Number(dto.sender_id)
          : templateRow.sender_id
          ? Number(templateRow.sender_id)
          : null;
        if (effectiveSenderId) {
          const sRes = await query(`SELECT status FROM sms_sender_id WHERE id = $1`, [effectiveSenderId]);
          if (!sRes.rows[0] || sRes.rows[0].status !== 'approved') {
            throw new HttpException(
              {
                title: 'DLT Sender Not Approved',
                code: 'DLT_SENDER_NOT_APPROVED',
                message: 'Selected SMS Sender ID must be approved.',
              },
              HttpStatus.UNPROCESSABLE_ENTITY
            );
          }
        }
      }

      // Resolve integration_account
      const accRes = await query(
        `SELECT id, provider FROM integration_account
         WHERE kind = $1 AND is_active = true
         ORDER BY (institution_id IS NULL) ASC, id ASC LIMIT 1`,
        [channel]
      );
      const accountId = accRes.rows[0]?.id ? Number(accRes.rows[0].id) : null;
      const providerName =
        channel === 'email' ? 'resend' : channel === 'sms' ? 'twilio' : accRes.rows[0]?.provider || 'whatsapp_business';

      // Resolve recipient leads within user's visibility scope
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
      const explicitIds = (dto.enquiry_ids || []).map(Number).filter((n) => n > 0);
      if (explicitIds.length > 0) {
        clauses.push(`ae.id = ANY(${add(explicitIds)}::bigint[])`);
      } else {
        if (dto.target_stage && dto.target_stage !== 'all') {
          clauses.push(`ae.stage = ${add(dto.target_stage)}`);
        }
        if (dto.target_program_id && dto.target_program_id !== 'all') {
          clauses.push(`ae.program_id = ${add(Number(dto.target_program_id))}`);
        }
      }

      const leadsRes = await query(
        `SELECT ae.id, ae.applicant_name, ae.email, ae.phone, ae.stage, pr.name AS program_name
         FROM admission_enquiry ae
         LEFT JOIN program pr ON pr.id = ae.program_id
         WHERE ${clauses.join(' AND ')}
         LIMIT 200`,
        params
      );

      const baseBody = templateRow?.body || dto.body?.trim() || '';
      if (!baseBody) {
        throw new HttpException(
          { title: 'Message Body Required', code: 'MESSAGE_BODY_REQUIRED', message: 'Provide template_id or body' },
          HttpStatus.BAD_REQUEST
        );
      }

      const sentMessages: any[] = [];
      for (const lead of leadsRes.rows) {
        const addr = channel === 'email' ? lead.email : lead.phone;
        if (!addr) continue;

        let rendered = baseBody
          .replace(/\{\{\s*applicant_name\s*\}\}/g, lead.applicant_name || 'Applicant')
          .replace(/\{\{\s*student_name\s*\}\}/g, lead.applicant_name || 'Applicant')
          .replace(/\{\{\s*program_name\s*\}\}/g, lead.program_name || 'Programme')
          .replace(/\{\{\s*stage\s*\}\}/g, lead.stage || 'lead');

        if (channel === 'email' && dto.subject?.trim()) {
          rendered = `Subject: ${dto.subject.trim()}\n\n${rendered}`;
        }

        const msgIns = await query(
          `INSERT INTO message (
             template_id, channel, to_address, body, status, provider_ref,
             credits_used, sent_at, account_id, provider_message_id
           )
           VALUES ($1, $2, $3, $4, 'sent', $5, 1, now(), $6, $7)
           RETURNING *`,
          [
            templateRow ? Number(templateRow.id) : null,
            channel,
            addr,
            rendered,
            providerName,
            accountId,
            `crm_${channel}_${crypto.randomBytes(8).toString('hex')}`,
          ]
        );

        await query(
          `INSERT INTO crm_activity (enquiry_id, kind, by_user_id, outcome, body)
           VALUES ($1, $2, $3, 'sent', $4)`,
          [lead.id, channel, user?.userId ? Number(user.userId) : null, rendered.slice(0, 500)]
        );

        sentMessages.push({ ...msgIns.rows[0], id: String(msgIns.rows[0].id), enquiry_id: String(lead.id) });
      }

      return {
        channel,
        provider: providerName,
        sent_count: sentMessages.length,
        messages: sentMessages,
      };
    });
  }

  // =========================================================================
  // 4. AD CAMPAIGNS (crm_campaign)
  // =========================================================================

  async listCampaigns(filters: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const search = filters.search?.trim() ? `%${filters.search.trim()}%` : null;
      const channel = filters.channel && filters.channel !== 'all' ? String(filters.channel) : null;
      const ayId = filters.academic_year_id && filters.academic_year_id !== 'all' ? Number(filters.academic_year_id) : null;

      const res = await query(
        `SELECT cc.*, ay.label AS academic_year_label,
                COUNT(ae.id)::int AS leads_count,
                COUNT(ae.id) FILTER (WHERE ae.is_verified = true)::int AS verified_count,
                COUNT(ae.id) FILTER (WHERE ae.stage IN ('applied', 'offered', 'admitted'))::int AS applications_count,
                COUNT(ae.id) FILTER (WHERE ae.stage = 'admitted' OR ae.status = 'registered')::int AS admitted_count
         FROM crm_campaign cc
         LEFT JOIN academic_year ay ON ay.id = cc.academic_year_id
         LEFT JOIN admission_enquiry ae ON ae.campaign_id = cc.id
         WHERE ($1::text IS NULL OR cc.name ILIKE $1 OR COALESCE(cc.publisher_name, '') ILIKE $1)
           AND ($2::text IS NULL OR cc.channel = $2)
           AND ($3::bigint IS NULL OR cc.academic_year_id = $3)
         GROUP BY cc.id, ay.label
         ORDER BY cc.id DESC`,
        [search, channel, ayId]
      );

      return {
        data: res.rows.map((r: any) => {
          const budgetPaise = this.core.toPaise(r.budget);
          const leadsCount = Number(r.leads_count || 0);
          const cplPaise = leadsCount > 0 ? budgetPaise / BigInt(leadsCount) : 0n;
          return {
            ...r,
            id: String(r.id),
            academic_year_id: r.academic_year_id ? String(r.academic_year_id) : null,
            budget: r.budget != null ? this.core.paiseToRupees(budgetPaise) : null,
            effective_cpl: this.core.paiseToRupees(cplPaise),
            conversion_pct: this.core.calcPct(Number(r.admitted_count || 0), leadsCount),
            starts_on_ist: this.core.formatIstDate(r.starts_on),
            ends_on_ist: this.core.formatIstDate(r.ends_on),
          };
        }),
        total: res.rows.length,
      };
    });
  }

  async getCampaign(idRaw: string) {
    const id = Number(idRaw);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException(
        { title: 'Campaign Not Found', code: 'CAMPAIGN_NOT_FOUND', message: 'Ad campaign not found' },
        HttpStatus.NOT_FOUND
      );
    }
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`SELECT * FROM crm_campaign WHERE id = $1`, [id]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Campaign Not Found', code: 'CAMPAIGN_NOT_FOUND', message: 'Ad campaign not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return { ...res.rows[0], id: String(res.rows[0].id) };
    });
  }

  async createCampaign(dto: CreateCrmCampaignDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const budget = dto.budget != null && dto.budget !== '' ? this.core.paiseToRupees(this.core.toPaise(dto.budget)) : null;
      const ins = await query(
        `INSERT INTO crm_campaign (academic_year_id, name, channel, publisher_name, budget, starts_on, ends_on)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [
          dto.academic_year_id ? Number(dto.academic_year_id) : null,
          dto.name.trim(),
          dto.channel,
          dto.publisher_name?.trim() || null,
          budget,
          dto.starts_on || null,
          dto.ends_on || null,
        ]
      );
      return { ...ins.rows[0], id: String(ins.rows[0].id) };
    });
  }

  async updateCampaign(idRaw: string, dto: UpdateCrmCampaignDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(`SELECT * FROM crm_campaign WHERE id = $1`, [Number(idRaw)]);
      if (curRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Campaign Not Found', code: 'CAMPAIGN_NOT_FOUND', message: 'Ad campaign not found' },
          HttpStatus.NOT_FOUND
        );
      }
      const cur = curRes.rows[0];
      const nextBudget =
        dto.budget !== undefined
          ? dto.budget !== null && dto.budget !== ''
            ? this.core.paiseToRupees(this.core.toPaise(dto.budget))
            : null
          : cur.budget;

      const upd = await query(
        `UPDATE crm_campaign
         SET name = COALESCE($1, name),
             channel = COALESCE($2, channel),
             academic_year_id = $3,
             publisher_name = $4,
             budget = $5,
             starts_on = $6,
             ends_on = $7
         WHERE id = $8
         RETURNING *`,
        [
          dto.name?.trim() || null,
          dto.channel || null,
          dto.academic_year_id !== undefined
            ? dto.academic_year_id
              ? Number(dto.academic_year_id)
              : null
            : cur.academic_year_id,
          dto.publisher_name !== undefined ? dto.publisher_name : cur.publisher_name,
          nextBudget,
          dto.starts_on !== undefined ? dto.starts_on : cur.starts_on,
          dto.ends_on !== undefined ? dto.ends_on : cur.ends_on,
          Number(idRaw),
        ]
      );
      return { ...upd.rows[0], id: String(upd.rows[0].id) };
    });
  }

  async deleteCampaign(idRaw: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const id = Number(idRaw);
      await query(`UPDATE admission_enquiry SET campaign_id = NULL WHERE campaign_id = $1`, [id]);
      const del = await query(`DELETE FROM crm_campaign WHERE id = $1 RETURNING id`, [id]);
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Campaign Not Found', code: 'CAMPAIGN_NOT_FOUND', message: 'Ad campaign not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: String(id) };
    });
  }

  async exportCampaigns(filters: Record<string, any>, user?: any) {
    const listing = await this.listCampaigns(filters);
    const lines = ['id,name,channel,academic_year_label,publisher_name,budget,leads_count,admitted_count,effective_cpl,conversion_pct'];
    for (const c of listing.data) {
      lines.push(
        [
          c.id,
          c.name,
          c.channel,
          c.academic_year_label || '',
          c.publisher_name || '',
          c.budget || '0.00',
          c.leads_count,
          c.admitted_count,
          c.effective_cpl,
          c.conversion_pct,
        ]
          .map((v) => this.core.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    const { jobId } = await this.tenantDb.execute(async ({ query }) =>
      this.core.recordExportJobInTx(query, 'crm_campaigns_export', 'csv', filters, Buffer.from(csv, 'utf8'), user?.userId)
    );
    return { export_job_id: jobId, rowCount: listing.data.length, csv };
  }

  // =========================================================================
  // 5. IVR DASHBOARD & MOBILE APP IVR CALLING (crm_call)
  // =========================================================================

  async getIvrDashboard(filters: Record<string, any> = {}, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const scope = await this.core.resolveVisibilityScopeInTx(query, user);
      const clauses: string[] = ['1=1'];
      const params: any[] = [];
      const add = (v: any) => {
        params.push(v);
        return `$${params.length}`;
      };

      if (scope.userIds !== null) {
        if (scope.userIds.length === 0) clauses.push('1=0');
        else clauses.push(`cc.counsellor_user_id = ANY(${add(scope.userIds)}::bigint[])`);
      }
      if (filters.direction && filters.direction !== 'all') {
        clauses.push(`cc.direction = ${add(String(filters.direction))}`);
      }
      if (filters.status && filters.status !== 'all') {
        clauses.push(`cc.status = ${add(String(filters.status))}`);
      }
      if (filters.search && String(filters.search).trim()) {
        const p = add(`%${String(filters.search).trim()}%`);
        clauses.push(`(COALESCE(ae.applicant_name, '') ILIKE ${p} OR COALESCE(ae.phone, '') ILIKE ${p} OR COALESCE(cc.provider_call_id, '') ILIKE ${p})`);
      }

      const whereSql = clauses.join(' AND ');

      const kpiRes = await query(
        `SELECT
           COUNT(*)::int AS total_calls,
           COUNT(*) FILTER (WHERE cc.direction = 'inbound')::int AS inbound_calls,
           COUNT(*) FILTER (WHERE cc.direction = 'outbound')::int AS outbound_calls,
           COUNT(*) FILTER (WHERE cc.status = 'answered')::int AS answered_calls,
           COUNT(*) FILTER (WHERE cc.status = 'missed')::int AS missed_calls,
           COUNT(*) FILTER (WHERE cc.status = 'busy')::int AS busy_calls,
           COUNT(*) FILTER (WHERE cc.status = 'failed')::int AS failed_calls,
           COALESCE(SUM(cc.duration_sec), 0)::int AS total_duration_sec,
           COALESCE(ROUND(AVG(cc.duration_sec) FILTER (WHERE cc.status = 'answered'), 0), 0)::int AS avg_duration_sec
         FROM crm_call cc
         LEFT JOIN admission_enquiry ae ON ae.id = cc.enquiry_id
         WHERE ${whereSql}`,
        params
      );
      const byCounsellorRes = await query(
        `SELECT u.id AS user_id,
                TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) AS counsellor_name,
                COUNT(cc.id)::int AS total_calls,
                COUNT(cc.id) FILTER (WHERE cc.status = 'answered')::int AS answered_calls,
                COUNT(cc.id) FILTER (WHERE cc.status = 'missed')::int AS missed_calls,
                COALESCE(SUM(cc.duration_sec), 0)::int AS talk_time_sec
         FROM crm_call cc
         LEFT JOIN app_user u ON u.id = cc.counsellor_user_id
         LEFT JOIN person p ON p.id = u.person_id
         LEFT JOIN admission_enquiry ae ON ae.id = cc.enquiry_id
         WHERE ${whereSql}
         GROUP BY u.id, p.first_name, p.last_name
         ORDER BY total_calls DESC`,
        params
      );
      const callsRes = await query(
        `SELECT cc.*, ae.applicant_name, ae.phone,
                TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) AS counsellor_name
         FROM crm_call cc
         LEFT JOIN admission_enquiry ae ON ae.id = cc.enquiry_id
         LEFT JOIN app_user u ON u.id = cc.counsellor_user_id
         LEFT JOIN person p ON p.id = u.person_id
         WHERE ${whereSql}
         ORDER BY cc.started_at DESC, cc.id DESC
         LIMIT 150`,
        params
      );

      return {
        kpis: kpiRes.rows[0],
        counsellorMetrics: byCounsellorRes.rows.map((r: any) => ({
          ...r,
          user_id: r.user_id ? String(r.user_id) : null,
        })),
        data: callsRes.rows.map((c: any) => ({
          ...c,
          id: String(c.id),
          enquiry_id: c.enquiry_id ? String(c.enquiry_id) : null,
          counsellor_user_id: c.counsellor_user_id ? String(c.counsellor_user_id) : null,
          started_at_ist: this.core.formatIstDateTime(c.started_at),
        })),
        total: callsRes.rows.length,
      };
    });
  }

  async createCall(dto: CreateCrmCallDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      if (dto.enquiry_id) {
        await this.core.assertCanAccessEnquiryInTx(query, user, dto.enquiry_id);
      }
      const counsellorUid = dto.counsellor_user_id
        ? Number(dto.counsellor_user_id)
        : user?.userId
        ? Number(user.userId)
        : null;

      const ins = await query(
        `INSERT INTO crm_call (
           enquiry_id, counsellor_user_id, direction, provider_call_id,
           status, duration_sec, recording_url, started_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, COALESCE($8::timestamptz, now()))
         RETURNING *`,
        [
          dto.enquiry_id ? Number(dto.enquiry_id) : null,
          counsellorUid,
          dto.direction,
          dto.provider_call_id || `CA${crypto.randomBytes(12).toString('hex')}`,
          dto.status,
          dto.duration_sec ?? 0,
          dto.recording_url || null,
          dto.started_at || null,
        ]
      );

      if (dto.enquiry_id) {
        await query(
          `INSERT INTO crm_activity (enquiry_id, kind, by_user_id, duration_s, outcome, body)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            Number(dto.enquiry_id),
            dto.direction === 'inbound' ? 'call_in' : 'call_out',
            counsellorUid,
            dto.duration_sec ?? 0,
            dto.status,
            dto.note?.trim() || `IVR ${dto.direction} call (${dto.status})`,
          ]
        );
      }

      return {
        ...ins.rows[0],
        id: String(ins.rows[0].id),
        started_at_ist: this.core.formatIstDateTime(ins.rows[0].started_at),
      };
    });
  }

  async initiateMobileIvrCall(dto: InitiateIvrCallDto, user?: any) {
    const status = dto.simulated_outcome || 'answered';
    const dur = dto.duration_sec ?? (status === 'answered' ? 185 : 0);
    const callSid = `CA_MOB_${crypto.randomBytes(8).toString('hex')}`;
    const recUrl =
      status === 'answered' ? `https://ivr-recordings.campus-erp.internal/calls/${callSid}.mp3` : undefined;

    return this.createCall(
      {
        enquiry_id: dto.enquiry_id,
        direction: 'outbound',
        status,
        provider_call_id: callSid,
        duration_sec: dur,
        recording_url: recUrl,
        note: dto.note || `Mobile App IVR click-to-call (${dto.dialer_source || 'mobile_app'})`,
      },
      user
    );
  }

  async updateCall(idRaw: string, dto: UpdateCrmCallDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const upd = await query(
        `UPDATE crm_call
         SET status = COALESCE($1, status),
             duration_sec = COALESCE($2, duration_sec),
             recording_url = COALESCE($3, recording_url)
         WHERE id = $4
         RETURNING *`,
        [dto.status || null, dto.duration_sec ?? null, dto.recording_url || null, Number(idRaw)]
      );
      if (upd.rows.length === 0) {
        throw new HttpException(
          { title: 'Call Not Found', code: 'CALL_NOT_FOUND', message: 'Call log not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return { ...upd.rows[0], id: String(upd.rows[0].id) };
    });
  }

  async deleteCall(idRaw: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(`DELETE FROM crm_call WHERE id = $1 RETURNING id`, [Number(idRaw)]);
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Call Not Found', code: 'CALL_NOT_FOUND', message: 'Call log not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: String(idRaw) };
    });
  }

  async exportCalls(filters: Record<string, any>, user?: any) {
    const dash = await this.getIvrDashboard(filters, user);
    const lines = ['id,applicant_name,phone,counsellor_name,direction,status,duration_sec,provider_call_id,started_at_ist'];
    for (const c of dash.data) {
      lines.push(
        [
          c.id,
          c.applicant_name || '',
          c.phone || '',
          c.counsellor_name || '',
          c.direction,
          c.status,
          c.duration_sec ?? 0,
          c.provider_call_id || '',
          c.started_at_ist || '',
        ]
          .map((v) => this.core.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    const { jobId } = await this.tenantDb.execute(async ({ query }) =>
      this.core.recordExportJobInTx(query, 'crm_calls_export', 'csv', filters, Buffer.from(csv, 'utf8'), user?.userId)
    );
    return { export_job_id: jobId, rowCount: dash.data.length, csv };
  }

  // =========================================================================
  // 6. WORKFLOW AUTOMATION (crm_workflow)
  // =========================================================================

  async listWorkflows(search?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const s = search?.trim() ? `%${search.trim()}%` : null;
      const res = await query(
        `SELECT * FROM crm_workflow
         WHERE ($1::text IS NULL OR name ILIKE $1 OR trigger ILIKE $1)
         ORDER BY id DESC`,
        [s]
      );
      return {
        data: res.rows.map((w: any) => ({ ...w, id: String(w.id) })),
        total: res.rows.length,
      };
    });
  }

  async getWorkflow(idRaw: string) {
    const id = Number(idRaw);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException(
        { title: 'Workflow Not Found', code: 'WORKFLOW_NOT_FOUND', message: 'Workflow not found' },
        HttpStatus.NOT_FOUND
      );
    }
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`SELECT * FROM crm_workflow WHERE id = $1`, [id]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Workflow Not Found', code: 'WORKFLOW_NOT_FOUND', message: 'Workflow not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return { ...res.rows[0], id: String(res.rows[0].id) };
    });
  }

  async createWorkflow(dto: CreateCrmWorkflowDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const ins = await query(
        `INSERT INTO crm_workflow (name, trigger, conditions, actions, is_active)
         VALUES ($1, $2, $3::jsonb, $4::jsonb, $5)
         RETURNING *`,
        [
          dto.name.trim(),
          dto.trigger,
          JSON.stringify(dto.conditions || {}),
          JSON.stringify(dto.actions || []),
          dto.is_active !== false,
        ]
      );
      return { ...ins.rows[0], id: String(ins.rows[0].id) };
    });
  }

  async updateWorkflow(idRaw: string, dto: UpdateCrmWorkflowDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(`SELECT * FROM crm_workflow WHERE id = $1`, [Number(idRaw)]);
      if (curRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Workflow Not Found', code: 'WORKFLOW_NOT_FOUND', message: 'Workflow not found' },
          HttpStatus.NOT_FOUND
        );
      }
      const cur = curRes.rows[0];
      const upd = await query(
        `UPDATE crm_workflow
         SET name = COALESCE($1, name),
             trigger = COALESCE($2, trigger),
             conditions = $3::jsonb,
             actions = $4::jsonb,
             is_active = COALESCE($5, is_active)
         WHERE id = $6
         RETURNING *`,
        [
          dto.name?.trim() || null,
          dto.trigger || null,
          JSON.stringify(dto.conditions !== undefined ? dto.conditions : cur.conditions),
          JSON.stringify(dto.actions !== undefined ? dto.actions : cur.actions),
          dto.is_active !== undefined ? dto.is_active : null,
          Number(idRaw),
        ]
      );
      return { ...upd.rows[0], id: String(upd.rows[0].id) };
    });
  }

  async deleteWorkflow(idRaw: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(`DELETE FROM crm_workflow WHERE id = $1 RETURNING id`, [Number(idRaw)]);
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Workflow Not Found', code: 'WORKFLOW_NOT_FOUND', message: 'Workflow not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: String(idRaw) };
    });
  }

  async executeWorkflow(idRaw: string, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const wfRes = await query(`SELECT * FROM crm_workflow WHERE id = $1`, [Number(idRaw)]);
      if (wfRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Workflow Not Found', code: 'WORKFLOW_NOT_FOUND', message: 'Workflow not found' },
          HttpStatus.NOT_FOUND
        );
      }
      const wf = wfRes.rows[0];
      const leadsRes = await query(`SELECT id FROM admission_enquiry ORDER BY id DESC LIMIT 25`);
      for (const l of leadsRes.rows) {
        await this.core.triggerWorkflowsForEnquiryInTx(
          query,
          wf.trigger,
          Number(l.id),
          user?.userId ? Number(user.userId) : null
        );
      }
      return { executed: true, workflow_id: String(wf.id), evaluated_leads: leadsRes.rows.length };
    });
  }

  // =========================================================================
  // 7. QUERY MANAGER (crm_query)
  // =========================================================================

  async listQueries(filters: Record<string, any> = {}, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const scope = await this.core.resolveVisibilityScopeInTx(query, user);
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
      if (filters.status && filters.status !== 'all') {
        clauses.push(`cq.status = ${add(String(filters.status))}`);
      }
      if (filters.enquiry_id) {
        clauses.push(`cq.enquiry_id = ${add(Number(filters.enquiry_id))}`);
      }
      if (filters.search && String(filters.search).trim()) {
        const p = add(`%${String(filters.search).trim()}%`);
        clauses.push(`(cq.question ILIKE ${p} OR COALESCE(cq.answer, '') ILIKE ${p} OR ae.applicant_name ILIKE ${p})`);
      }

      const res = await query(
        `SELECT cq.*, ae.applicant_name, ae.email, ae.phone,
                TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) AS answered_by_name
         FROM crm_query cq
         JOIN admission_enquiry ae ON ae.id = cq.enquiry_id
         LEFT JOIN app_user u ON u.id = cq.answered_by
         LEFT JOIN person p ON p.id = u.person_id
         WHERE ${clauses.join(' AND ')}
         ORDER BY (cq.status = 'open') DESC, cq.id DESC
         LIMIT 200`,
        params
      );

      return {
        data: res.rows.map((r: any) => ({
          ...r,
          id: String(r.id),
          enquiry_id: String(r.enquiry_id),
          answered_by: r.answered_by ? String(r.answered_by) : null,
        })),
        total: res.rows.length,
      };
    });
  }

  async createQuery(dto: CreateCrmQueryDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      await this.core.assertCanAccessEnquiryInTx(query, user, dto.enquiry_id);
      const ins = await query(
        `INSERT INTO crm_query (enquiry_id, question, status)
         VALUES ($1, $2, 'open')
         RETURNING *`,
        [Number(dto.enquiry_id), dto.question.trim()]
      );
      return { ...ins.rows[0], id: String(ins.rows[0].id), enquiry_id: String(ins.rows[0].enquiry_id) };
    });
  }

  async answerQuery(idRaw: string, dto: AnswerCrmQueryDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const qRes = await query(`SELECT * FROM crm_query WHERE id = $1`, [Number(idRaw)]);
      if (qRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Query Not Found', code: 'CRM_QUERY_NOT_FOUND', message: 'Applicant query not found' },
          HttpStatus.NOT_FOUND
        );
      }
      await this.core.assertCanAccessEnquiryInTx(query, user, qRes.rows[0].enquiry_id);
      const upd = await query(
        `UPDATE crm_query
         SET answer = $1,
             answered_by = $2,
             status = $3
         WHERE id = $4
         RETURNING *`,
        [
          dto.answer.trim(),
          user?.userId ? Number(user.userId) : null,
          dto.status || 'answered',
          Number(idRaw),
        ]
      );
      return { ...upd.rows[0], id: String(upd.rows[0].id) };
    });
  }

  async updateQuery(idRaw: string, dto: UpdateCrmQueryDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const qRes = await query(`SELECT * FROM crm_query WHERE id = $1`, [Number(idRaw)]);
      if (qRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Query Not Found', code: 'CRM_QUERY_NOT_FOUND', message: 'Applicant query not found' },
          HttpStatus.NOT_FOUND
        );
      }
      await this.core.assertCanAccessEnquiryInTx(query, user, qRes.rows[0].enquiry_id);
      const upd = await query(
        `UPDATE crm_query
         SET question = COALESCE($1, question),
             answer = COALESCE($2, answer),
             status = COALESCE($3, status)
         WHERE id = $4
         RETURNING *`,
        [dto.question?.trim() || null, dto.answer?.trim() || null, dto.status || null, Number(idRaw)]
      );
      return { ...upd.rows[0], id: String(upd.rows[0].id) };
    });
  }

  async deleteQuery(idRaw: string, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const qRes = await query(`SELECT * FROM crm_query WHERE id = $1`, [Number(idRaw)]);
      if (qRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Query Not Found', code: 'CRM_QUERY_NOT_FOUND', message: 'Applicant query not found' },
          HttpStatus.NOT_FOUND
        );
      }
      await this.core.assertCanAccessEnquiryInTx(query, user, qRes.rows[0].enquiry_id);
      await query(`DELETE FROM crm_query WHERE id = $1`, [Number(idRaw)]);
      return { deleted: true, id: String(idRaw) };
    });
  }

  async exportQueries(filters: Record<string, any>, user?: any) {
    const listing = await this.listQueries(filters, user);
    const lines = ['id,enquiry_id,applicant_name,question,answer,status,answered_by_name'];
    for (const q of listing.data) {
      lines.push(
        [q.id, q.enquiry_id, q.applicant_name, q.question, q.answer || '', q.status, q.answered_by_name || '']
          .map((v) => this.core.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    const { jobId } = await this.tenantDb.execute(async ({ query }) =>
      this.core.recordExportJobInTx(query, 'crm_queries_export', 'csv', filters, Buffer.from(csv, 'utf8'), user?.userId)
    );
    return { export_job_id: jobId, rowCount: listing.data.length, csv };
  }
}
