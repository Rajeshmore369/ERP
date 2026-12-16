import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import crypto from 'crypto';
import { TenantDbService } from '../database/tenant-db.service.js';
import { AdmissionCrmCoreService } from './admission-crm-core.service.js';
import {
  CreateCrmApplicationDto,
  UpdateCrmApplicationDto,
  CreateAdmissionOfferDto,
  UpdateAdmissionOfferDto,
  DecideAdmissionOfferDto,
  CreateCrmEvaluationRoundDto,
  UpdateCrmEvaluationRoundDto,
  UpsertCrmEvaluationScoreDto,
  ConvertLeadToStudentDto,
  VerifyCrmChallanDto,
  CreateCrmReportDefinitionDto,
  UpdateCrmReportDefinitionDto,
  RunCrmReportDto,
  CreateCrmTeamDto,
  UpdateCrmTeamDto,
  AddCrmTeamMemberDto,
  CreateCrmAssignmentRuleDto,
  UpdateCrmAssignmentRuleDto,
  UpsertCrmLookupValueDto,
  CreateCrmWebsiteWidgetDto,
  UpdateCrmWebsiteWidgetDto,
  SubmitCrmWidgetLeadDto,
  UpdateCrmModuleSettingsDto,
  UpsertCrmRbacGrantDto,
  UpdateCrmWhatsAppSettingsDto,
  UpsertCrmWhatsAppTemplateDto,
  UpdateCrmPrintTemplateDto,
  PrintCrmDocumentDto,
} from './dto/admission-crm.dto.js';

@Injectable()
export class AdmissionCrmOperationsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly core: AdmissionCrmCoreService
  ) {}

  // =========================================================================
  // 1. APPLICATIONS & POST APPLICATION OFFERS (form_response, admission_offer)
  // =========================================================================

  async listApplications(filters: Record<string, any> = {}, user?: any) {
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
        clauses.push(`fr.status = ${add(String(filters.status))}`);
      }
      if (filters.search && String(filters.search).trim()) {
        const p = add(`%${String(filters.search).trim()}%`);
        clauses.push(`(fr.answers::text ILIKE ${p} OR COALESCE(ae.applicant_name, '') ILIKE ${p} OR fd.title ILIKE ${p})`);
      }

      const res = await query(
        `SELECT fr.*,
                fd.title AS form_title, fd.purpose AS form_purpose,
                ae.id AS enquiry_id, ae.applicant_name, ae.email, ae.phone, ae.stage AS enquiry_stage,
                ae.program_id, pr.code AS program_code, pr.name AS program_name,
                ao.id AS offer_id, ao.status AS offer_status, ao.valid_until AS offer_valid_until
         FROM form_response fr
         JOIN form_definition fd ON fd.id = fr.form_id
         LEFT JOIN admission_enquiry ae ON ae.form_response_id = fr.id
         LEFT JOIN program pr ON pr.id = ae.program_id
         LEFT JOIN LATERAL (
           SELECT id, status, valid_until FROM admission_offer
           WHERE enquiry_id = ae.id ORDER BY id DESC LIMIT 1
         ) ao ON true
         WHERE (fd.purpose = 'admission_enquiry' OR ae.id IS NOT NULL)
           AND ${clauses.join(' AND ')}
         ORDER BY fr.id DESC
         LIMIT 200`,
        params
      );

      return {
        data: res.rows.map((r: any) => ({
          ...r,
          id: String(r.id),
          form_id: String(r.form_id),
          enquiry_id: r.enquiry_id ? String(r.enquiry_id) : null,
          program_id: r.program_id ? String(r.program_id) : null,
          offer_id: r.offer_id ? String(r.offer_id) : null,
          applicant_name: r.applicant_name || r.answers?.applicant_name || r.answers?.full_name || 'Applicant',
          selected_program_ids: Array.isArray(r.answers?.program_ids)
            ? r.answers.program_ids.map(String)
            : r.program_id
            ? [String(r.program_id)]
            : [],
          submitted_at_ist: this.core.formatIstDateTime(r.submitted_at),
        })),
        total: res.rows.length,
      };
    });
  }

  async createApplication(dto: CreateCrmApplicationDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const settings = await this.core.getCrmModuleSettingsInTx(query);
      const programIdsRaw = Array.isArray(dto.program_ids)
        ? dto.program_ids.map(Number).filter((n) => n > 0)
        : dto.program_id
        ? [Number(dto.program_id)]
        : [];

      if (programIdsRaw.length > 1 && settings.allow_multiple_programs_in_application === false) {
        throw new HttpException(
          {
            title: 'Multi-Program Application Disabled',
            code: 'MULTI_PROGRAM_APPLICATION_DISABLED',
            message: 'Selecting multiple programmes in a single application form is currently disabled in CRM Settings.',
          },
          HttpStatus.UNPROCESSABLE_ENTITY
        );
      }

      const maxProgs = Number(settings.max_programs_per_application || 3);
      if (programIdsRaw.length > maxProgs) {
        throw new HttpException(
          {
            title: 'Too Many Programmes Selected',
            code: 'MAX_PROGRAMS_EXCEEDED',
            message: `An applicant can select at most ${maxProgs} programmes in one application form.`,
          },
          HttpStatus.UNPROCESSABLE_ENTITY
        );
      }

      let formId = dto.form_id ? Number(dto.form_id) : null;
      if (!formId) {
        const exForm = await query(
          `SELECT id FROM form_definition WHERE purpose = 'admission_enquiry' ORDER BY id ASC LIMIT 1`
        );
        if (exForm.rows.length > 0) {
          formId = Number(exForm.rows[0].id);
        } else {
          const insForm = await query(
            `INSERT INTO form_definition (purpose, category, title, audience, schema, status)
             VALUES ('admission_enquiry', 'CRM Application', 'CRM Multi-Programme Admission Application Form', 'public', '{"fields":[]}'::jsonb, 'open')
             RETURNING id`
          );
          formId = Number(insForm.rows[0].id);
        }
      }

      const primaryProgramId = programIdsRaw[0] || (dto.program_id ? Number(dto.program_id) : null);
      const mergedAnswers = {
        ...(dto.answers || {}),
        applicant_name: dto.applicant_name.trim(),
        email: dto.email || dto.answers?.email || null,
        phone: dto.phone || dto.answers?.phone || null,
        program_ids: programIdsRaw.map(String),
        primary_program_id: primaryProgramId ? String(primaryProgramId) : null,
      };

      const frIns = await query(
        `INSERT INTO form_response (form_id, answers, status, is_active)
         VALUES ($1, $2::jsonb, 'submitted', true)
         RETURNING *`,
        [formId, JSON.stringify(mergedAnswers)]
      );
      const formResponseId = Number(frIns.rows[0].id);

      let enquiryId: string;
      if (dto.enquiry_id) {
        await query(
          `UPDATE admission_enquiry
           SET form_response_id = $1,
               program_id = COALESCE($2, program_id),
               stage = CASE WHEN stage IN ('lead', 'qualified') THEN 'applied' ELSE stage END
           WHERE id = $3`,
          [formResponseId, primaryProgramId, Number(dto.enquiry_id)]
        );
        enquiryId = String(dto.enquiry_id);
      } else {
        const createdLead = await this.core.createLeadInTx(
          query,
          {
            applicant_name: dto.applicant_name,
            email: dto.email,
            phone: dto.phone,
            program_id: primaryProgramId || undefined,
            form_response_id: formResponseId,
            source: 'application_form',
            stage: 'applied',
          },
          user
        );
        enquiryId = createdLead.id;
      }

      await this.core.triggerWorkflowsForEnquiryInTx(
        query,
        'form_submitted',
        Number(enquiryId),
        user?.userId ? Number(user.userId) : null
      );

      return {
        ...frIns.rows[0],
        id: String(formResponseId),
        form_id: String(formId),
        enquiry_id: enquiryId,
        selected_program_ids: programIdsRaw.map(String),
      };
    });
  }

  async updateApplication(idRaw: string, dto: UpdateCrmApplicationDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(`SELECT * FROM form_response WHERE id = $1`, [Number(idRaw)]);
      if (curRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Application Not Found', code: 'APPLICATION_NOT_FOUND', message: 'Application not found' },
          HttpStatus.NOT_FOUND
        );
      }
      const cur = curRes.rows[0];
      const settings = await this.core.getCrmModuleSettingsInTx(query);
      let nextAnswers = { ...(cur.answers || {}), ...(dto.answers || {}) };

      if (dto.program_ids !== undefined) {
        if (dto.program_ids.length > 1 && settings.allow_multiple_programs_in_application === false) {
          throw new HttpException(
            {
              title: 'Multi-Program Application Disabled',
              code: 'MULTI_PROGRAM_APPLICATION_DISABLED',
              message: 'Multiple programmes per application are disabled in CRM Settings.',
            },
            HttpStatus.UNPROCESSABLE_ENTITY
          );
        }
        nextAnswers.program_ids = dto.program_ids.map(String);
      }

      const upd = await query(
        `UPDATE form_response
         SET status = COALESCE($1, status),
             answers = $2::jsonb
         WHERE id = $3
         RETURNING *`,
        [dto.status || null, JSON.stringify(nextAnswers), Number(idRaw)]
      );
      return {
        ...upd.rows[0],
        id: String(upd.rows[0].id),
        selected_program_ids: Array.isArray(nextAnswers.program_ids) ? nextAnswers.program_ids : [],
      };
    });
  }

  async exportApplications(filters: Record<string, any>, user?: any) {
    const listing = await this.listApplications(filters, user);
    const lines = ['id,applicant_name,form_title,program_code,selected_program_ids,status,evaluated_score,offer_status,submitted_at_ist'];
    for (const a of listing.data) {
      lines.push(
        [
          a.id,
          a.applicant_name,
          a.form_title,
          a.program_code || '',
          (a.selected_program_ids || []).join('|'),
          a.status,
          a.evaluated_score ?? '',
          a.offer_status || '',
          a.submitted_at_ist || '',
        ]
          .map((v) => this.core.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    const { jobId } = await this.tenantDb.execute(async ({ query }) =>
      this.core.recordExportJobInTx(query, 'crm_applications_export', 'csv', filters, Buffer.from(csv, 'utf8'), user?.userId)
    );
    return { export_job_id: jobId, rowCount: listing.data.length, csv };
  }

  // Admission Offers (admission_offer) — Post Application
  async listOffers(filters: Record<string, any> = {}, user?: any) {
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
        clauses.push(`ao.status = ${add(String(filters.status))}`);
      }
      if (filters.program_id && filters.program_id !== 'all') {
        clauses.push(`ao.program_id = ${add(Number(filters.program_id))}`);
      }
      if (filters.search && String(filters.search).trim()) {
        const p = add(`%${String(filters.search).trim()}%`);
        clauses.push(`(ae.applicant_name ILIKE ${p} OR COALESCE(ae.email::text, '') ILIKE ${p} OR pr.name ILIKE ${p})`);
      }

      const res = await query(
        `SELECT ao.*,
                ae.applicant_name, ae.email, ae.phone, ae.stage AS enquiry_stage,
                ae.form_response_id,
                pr.code AS program_code, pr.name AS program_name,
                fr.evaluated_score,
                wi.id AS workflow_instance_id, wi.status AS workflow_status
         FROM admission_offer ao
         JOIN admission_enquiry ae ON ae.id = ao.enquiry_id
         JOIN program pr ON pr.id = ao.program_id
         LEFT JOIN form_response fr ON fr.id = ae.form_response_id
         LEFT JOIN LATERAL (
           SELECT wi2.id, wi2.status
           FROM workflow_instance wi2
           JOIN workflow_definition wd2 ON wd2.id = wi2.definition_id
           WHERE wd2.entity = 'admission_offer' AND wi2.entity_id = ao.id
           ORDER BY wi2.id DESC LIMIT 1
         ) wi ON true
         WHERE ${clauses.join(' AND ')}
         ORDER BY ao.id DESC
         LIMIT 200`,
        params
      );

      return {
        data: res.rows.map((r: any) => ({
          ...r,
          id: String(r.id),
          enquiry_id: String(r.enquiry_id),
          program_id: String(r.program_id),
          letter_file_id: r.letter_file_id ? String(r.letter_file_id) : null,
          workflow_instance_id: r.workflow_instance_id ? String(r.workflow_instance_id) : null,
          valid_until_ist: this.core.formatIstDate(r.valid_until),
          issued_at_ist: this.core.formatIstDateTime(r.issued_at),
          identity_verified_at_ist: this.core.formatIstDateTime(r.identity_verified_at),
        })),
        total: res.rows.length,
      };
    });
  }

  async getOffer(idRaw: string) {
    const id = Number(idRaw);
    if (!Number.isFinite(id) || id <= 0) {
      throw new HttpException(
        { title: 'Offer Not Found', code: 'OFFER_NOT_FOUND', message: 'Admission offer not found' },
        HttpStatus.NOT_FOUND
      );
    }
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT ao.*, ae.applicant_name, ae.email, ae.phone, pr.code AS program_code, pr.name AS program_name
         FROM admission_offer ao
         JOIN admission_enquiry ae ON ae.id = ao.enquiry_id
         JOIN program pr ON pr.id = ao.program_id
         WHERE ao.id = $1`,
        [id]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Offer Not Found', code: 'OFFER_NOT_FOUND', message: 'Admission offer not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return { ...res.rows[0], id: String(res.rows[0].id) };
    });
  }

  async createOffer(dto: CreateAdmissionOfferDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      await this.core.assertCanAccessEnquiryInTx(query, user, dto.enquiry_id);
      const ins = await query(
        `INSERT INTO admission_offer (enquiry_id, program_id, identity_verified_at, valid_until, status)
         VALUES ($1, $2, $3, COALESCE($4::date, CURRENT_DATE + interval '21 days'), 'issued')
         RETURNING *`,
        [
          Number(dto.enquiry_id),
          Number(dto.program_id),
          dto.identity_verified ? new Date().toISOString() : null,
          dto.valid_until || null,
        ]
      );
      const offer = ins.rows[0];

      await query(
        `UPDATE admission_enquiry
         SET stage = 'offered',
             status = CASE WHEN status IN ('new', 'contacted', 'interested') THEN 'approved' ELSE status END,
             program_id = COALESCE(program_id, $1)
         WHERE id = $2`,
        [Number(dto.program_id), Number(dto.enquiry_id)]
      );
      await this.core.autoEnrollDripSequencesForStageInTx(query, Number(dto.enquiry_id), 'offered');

      let workflowInstanceId: string | null = null;
      if (dto.require_workflow_approval) {
        let wdRes = await query(
          `SELECT id FROM workflow_definition WHERE entity = 'admission_offer' ORDER BY id ASC LIMIT 1`
        );
        if (wdRes.rows.length === 0) {
          wdRes = await query(
            `INSERT INTO workflow_definition (entity, name, steps)
             VALUES ('admission_offer', 'Admission Offer Approval Workflow', '[{"seq":1,"role_code":"admission_dean"}]'::jsonb)
             RETURNING id`
          );
        }
        const wiRes = await query(
          `INSERT INTO workflow_instance (definition_id, entity_id, current_step, status)
           VALUES ($1, $2, 1, 'pending')
           RETURNING id`,
          [wdRes.rows[0].id, offer.id]
        );
        workflowInstanceId = String(wiRes.rows[0].id);
      }

      return {
        ...offer,
        id: String(offer.id),
        enquiry_id: String(offer.enquiry_id),
        program_id: String(offer.program_id),
        workflow_instance_id: workflowInstanceId,
        valid_until_ist: this.core.formatIstDate(offer.valid_until),
        issued_at_ist: this.core.formatIstDateTime(offer.issued_at),
      };
    });
  }

  async updateOffer(idRaw: string, dto: UpdateAdmissionOfferDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(`SELECT * FROM admission_offer WHERE id = $1`, [Number(idRaw)]);
      if (curRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Offer Not Found', code: 'OFFER_NOT_FOUND', message: 'Admission offer not found' },
          HttpStatus.NOT_FOUND
        );
      }
      const cur = curRes.rows[0];
      const upd = await query(
        `UPDATE admission_offer
         SET program_id = COALESCE($1, program_id),
             valid_until = $2,
             status = COALESCE($3, status)
         WHERE id = $4
         RETURNING *`,
        [
          dto.program_id ? Number(dto.program_id) : null,
          dto.valid_until !== undefined ? dto.valid_until : cur.valid_until,
          dto.status || null,
          Number(idRaw),
        ]
      );
      return { ...upd.rows[0], id: String(upd.rows[0].id) };
    });
  }

  async verifyOfferIdentity(idRaw: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const upd = await query(
        `UPDATE admission_offer SET identity_verified_at = now() WHERE id = $1 RETURNING *`,
        [Number(idRaw)]
      );
      if (upd.rows.length === 0) {
        throw new HttpException(
          { title: 'Offer Not Found', code: 'OFFER_NOT_FOUND', message: 'Admission offer not found' },
          HttpStatus.NOT_FOUND
        );
      }
      await query(`UPDATE admission_enquiry SET is_verified = true WHERE id = $1`, [upd.rows[0].enquiry_id]);
      return {
        ...upd.rows[0],
        id: String(upd.rows[0].id),
        identity_verified_at_ist: this.core.formatIstDateTime(upd.rows[0].identity_verified_at),
      };
    });
  }

  async decideOffer(idRaw: string, dto: DecideAdmissionOfferDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(`SELECT * FROM admission_offer WHERE id = $1`, [Number(idRaw)]);
      if (curRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Offer Not Found', code: 'OFFER_NOT_FOUND', message: 'Admission offer not found' },
          HttpStatus.NOT_FOUND
        );
      }
      const cur = curRes.rows[0];
      const mappedOfferStatus =
        dto.decision === 'accepted' || dto.decision === 'approved'
          ? dto.decision === 'accepted'
            ? 'accepted'
            : cur.status
          : dto.decision === 'rejected' || dto.decision === 'withdrawn'
          ? 'withdrawn'
          : 'expired';

      const upd = await query(
        `UPDATE admission_offer SET status = $1 WHERE id = $2 RETURNING *`,
        [mappedOfferStatus, Number(idRaw)]
      );

      if (mappedOfferStatus === 'accepted') {
        await query(`UPDATE admission_enquiry SET stage = 'admitted', status = 'approved' WHERE id = $1`, [
          cur.enquiry_id,
        ]);
      } else if (mappedOfferStatus === 'withdrawn') {
        await query(`UPDATE admission_enquiry SET stage = 'dropped' WHERE id = $1`, [cur.enquiry_id]);
      }

      // Update shared workflow engine if an instance exists
      const wiRes = await query(
        `SELECT wi.id FROM workflow_instance wi
         JOIN workflow_definition wd ON wd.id = wi.definition_id
         WHERE wd.entity = 'admission_offer' AND wi.entity_id = $1
         ORDER BY wi.id DESC LIMIT 1`,
        [Number(idRaw)]
      );
      if (wiRes.rows.length > 0 && user?.userId) {
        const wfDecision = ['rejected', 'withdrawn'].includes(dto.decision) ? 'rejected' : 'approved';
        await query(`UPDATE workflow_instance SET status = $1 WHERE id = $2`, [wfDecision, wiRes.rows[0].id]);
        await query(
          `INSERT INTO workflow_action (instance_id, step, actor_id, decision, remark)
           VALUES ($1, 1, $2, $3, $4)`,
          [wiRes.rows[0].id, Number(user.userId), wfDecision, dto.remark || null]
        );
      }

      return { ...upd.rows[0], id: String(upd.rows[0].id) };
    });
  }

  async deleteOffer(idRaw: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(`DELETE FROM admission_offer WHERE id = $1 RETURNING id`, [Number(idRaw)]);
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Offer Not Found', code: 'OFFER_NOT_FOUND', message: 'Admission offer not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: String(idRaw) };
    });
  }

  async exportOffers(filters: Record<string, any>, user?: any) {
    const listing = await this.listOffers(filters, user);
    const lines = ['id,enquiry_id,applicant_name,program_code,status,valid_until_ist,issued_at_ist,identity_verified_at_ist'];
    for (const o of listing.data) {
      lines.push(
        [
          o.id,
          o.enquiry_id,
          o.applicant_name,
          o.program_code,
          o.status,
          o.valid_until_ist || '',
          o.issued_at_ist || '',
          o.identity_verified_at_ist || '',
        ]
          .map((v) => this.core.escapeCsv(v))
          .join(',')
      );
    }
    const csv = lines.join('\n');
    const { jobId } = await this.tenantDb.execute(async ({ query }) =>
      this.core.recordExportJobInTx(query, 'crm_offers_export', 'csv', filters, Buffer.from(csv, 'utf8'), user?.userId)
    );
    return { export_job_id: jobId, rowCount: listing.data.length, csv };
  }

  // =========================================================================
  // 2. MULTI-ROUND EVALUATION (crm_evaluation_round, crm_evaluation_score)
  // =========================================================================

  async listEvaluationOverview(programId?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const pid = programId && programId !== 'all' ? Number(programId) : null;
      const roundsRes = await query(
        `SELECT r.*, pr.code AS program_code, pr.name AS program_name,
                (SELECT COUNT(*)::int FROM crm_evaluation_score s WHERE s.round_id = r.id) AS scored_count
         FROM crm_evaluation_round r
         LEFT JOIN program pr ON pr.id = r.program_id
         WHERE ($1::bigint IS NULL OR r.program_id = $1)
         ORDER BY COALESCE(r.program_id, 0) ASC, r.seq ASC, r.id ASC`,
        [pid]
      );
      const scoresRes = await query(
        `SELECT s.*, r.name AS round_name, r.seq AS round_seq, r.max_score, r.weightage,
                fr.evaluated_score AS aggregate_evaluated_score,
                fr.answers,
                ae.id AS enquiry_id, ae.applicant_name,
                TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) AS evaluator_name
         FROM crm_evaluation_score s
         JOIN crm_evaluation_round r ON r.id = s.round_id
         JOIN form_response fr ON fr.id = s.form_response_id
         LEFT JOIN admission_enquiry ae ON ae.form_response_id = fr.id
         LEFT JOIN app_user u ON u.id = s.evaluator_user_id
         LEFT JOIN person p ON p.id = u.person_id
         WHERE ($1::bigint IS NULL OR r.program_id = $1)
         ORDER BY s.form_response_id DESC, r.seq ASC`,
        [pid]
      );

      return {
        rounds: roundsRes.rows.map((r: any) => ({
          ...r,
          id: String(r.id),
          program_id: r.program_id ? String(r.program_id) : null,
        })),
        scores: scoresRes.rows.map((s: any) => ({
          ...s,
          round_id: String(s.round_id),
          form_response_id: String(s.form_response_id),
          enquiry_id: s.enquiry_id ? String(s.enquiry_id) : null,
          applicant_name: s.applicant_name || s.answers?.applicant_name || `Application #${s.form_response_id}`,
        })),
      };
    });
  }

  async createEvaluationRound(dto: CreateCrmEvaluationRoundDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const ins = await query(
        `INSERT INTO crm_evaluation_round (program_id, seq, name, max_score, weightage)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [
          dto.program_id ? Number(dto.program_id) : null,
          Number(dto.seq),
          dto.name.trim(),
          dto.max_score ?? 100,
          dto.weightage ?? 100,
        ]
      );
      return { ...ins.rows[0], id: String(ins.rows[0].id) };
    });
  }

  async updateEvaluationRound(idRaw: string, dto: UpdateCrmEvaluationRoundDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(`SELECT * FROM crm_evaluation_round WHERE id = $1`, [Number(idRaw)]);
      if (curRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Evaluation Round Not Found', code: 'EVALUATION_ROUND_NOT_FOUND', message: 'Evaluation round not found' },
          HttpStatus.NOT_FOUND
        );
      }
      const cur = curRes.rows[0];
      const upd = await query(
        `UPDATE crm_evaluation_round
         SET program_id = $1,
             seq = COALESCE($2, seq),
             name = COALESCE($3, name),
             max_score = COALESCE($4, max_score),
             weightage = COALESCE($5, weightage)
         WHERE id = $6
         RETURNING *`,
        [
          dto.program_id !== undefined ? (dto.program_id ? Number(dto.program_id) : null) : cur.program_id,
          dto.seq ?? null,
          dto.name?.trim() || null,
          dto.max_score ?? null,
          dto.weightage ?? null,
          Number(idRaw),
        ]
      );
      return { ...upd.rows[0], id: String(upd.rows[0].id) };
    });
  }

  async deleteEvaluationRound(idRaw: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(`DELETE FROM crm_evaluation_round WHERE id = $1 RETURNING id`, [Number(idRaw)]);
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Evaluation Round Not Found', code: 'EVALUATION_ROUND_NOT_FOUND', message: 'Evaluation round not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: String(idRaw) };
    });
  }

  async upsertEvaluationScore(dto: UpsertCrmEvaluationScoreDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const roundId = Number(dto.round_id);
      const frId = Number(dto.form_response_id);

      const roundRes = await query(`SELECT * FROM crm_evaluation_round WHERE id = $1`, [roundId]);
      if (roundRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Evaluation Round Not Found', code: 'EVALUATION_ROUND_NOT_FOUND', message: 'Round not found' },
          HttpStatus.NOT_FOUND
        );
      }
      const maxScore = Number(roundRes.rows[0].max_score || 100);
      if (dto.score != null && Number(dto.score) > maxScore) {
        throw new HttpException(
          {
            title: 'Score Exceeds Maximum',
            code: 'SCORE_EXCEEDS_MAX',
            message: `Score (${dto.score}) cannot exceed round max_score (${maxScore}).`,
          },
          HttpStatus.UNPROCESSABLE_ENTITY
        );
      }

      const ins = await query(
        `INSERT INTO crm_evaluation_score (round_id, form_response_id, score, result, remarks, evaluator_user_id)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (round_id, form_response_id)
         DO UPDATE SET score = EXCLUDED.score,
                       result = EXCLUDED.result,
                       remarks = EXCLUDED.remarks,
                       evaluator_user_id = EXCLUDED.evaluator_user_id
         RETURNING *`,
        [
          roundId,
          frId,
          dto.score ?? 0,
          dto.result || 'pending',
          dto.remarks?.trim() || null,
          user?.userId ? Number(user.userId) : null,
        ]
      );

      // Recompute weighted aggregate evaluated_score across all rounds for this form_response
      const aggRes = await query(
        `SELECT COALESCE(
                  ROUND(
                    SUM(
                      CASE WHEN COALESCE(r.max_score, 100) > 0
                           THEN (COALESCE(s.score, 0) / COALESCE(r.max_score, 100)) * COALESCE(r.weightage, 100)
                           ELSE 0
                      END
                    ),
                    2
                  ),
                  0
                ) AS weighted_total
         FROM crm_evaluation_score s
         JOIN crm_evaluation_round r ON r.id = s.round_id
         WHERE s.form_response_id = $1`,
        [frId]
      );
      const weightedTotal = Number(aggRes.rows[0]?.weighted_total || 0);

      await query(`UPDATE form_response SET evaluated_score = $1 WHERE id = $2`, [weightedTotal, frId]);
      await query(`UPDATE admission_enquiry SET score = $1 WHERE form_response_id = $2`, [
        Math.round(weightedTotal),
        frId,
      ]);

      return {
        ...ins.rows[0],
        round_id: String(ins.rows[0].round_id),
        form_response_id: String(ins.rows[0].form_response_id),
        aggregate_evaluated_score: weightedTotal,
      };
    });
  }

  // =========================================================================
  // 3. STUDENT CRM (admission_enquiry + student)
  // =========================================================================

  async listStudentCrm(filters: Record<string, any> = {}, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const scope = await this.core.resolveVisibilityScopeInTx(query, user);
      const clauses: string[] = [
        `(ae.student_id IS NOT NULL OR ae.stage IN ('offered', 'admitted') OR ae.status IN ('approved', 'registered'))`,
      ];
      const params: any[] = [];
      const add = (v: any) => {
        params.push(v);
        return `$${params.length}`;
      };

      if (scope.employeeIds !== null) {
        if (scope.employeeIds.length === 0) clauses.push('1=0');
        else clauses.push(`ae.assigned_to = ANY(${add(scope.employeeIds)}::bigint[])`);
      }
      if (filters.search && String(filters.search).trim()) {
        const p = add(`%${String(filters.search).trim()}%`);
        clauses.push(`(ae.applicant_name ILIKE ${p} OR COALESCE(s.admission_no, '') ILIKE ${p} OR COALESCE(ae.email::text, '') ILIKE ${p})`);
      }

      const res = await query(
        `SELECT ae.id AS enquiry_id, ae.applicant_name, ae.email, ae.phone, ae.source,
                ae.stage, ae.status AS enquiry_status, ae.score, ae.student_id,
                pr.code AS program_code, pr.name AS program_name,
                s.admission_no, s.enrollment_no, s.category AS student_category,
                s.status AS student_status, s.admitted_on,
                TRIM(COALESCE(cp.first_name, '') || ' ' || COALESCE(cp.last_name, '')) AS counsellor_name
         FROM admission_enquiry ae
         LEFT JOIN student s ON s.id = ae.student_id
         LEFT JOIN program pr ON pr.id = ae.program_id
         LEFT JOIN employee ce ON ce.id = ae.assigned_to
         LEFT JOIN person cp ON cp.id = ce.person_id
         WHERE ${clauses.join(' AND ')}
         ORDER BY (ae.student_id IS NOT NULL) DESC, ae.id DESC
         LIMIT 200`,
        params
      );

      return {
        data: res.rows.map((r: any) => ({
          ...r,
          enquiry_id: String(r.enquiry_id),
          student_id: r.student_id ? String(r.student_id) : null,
          admitted_on_ist: this.core.formatIstDate(r.admitted_on),
        })),
        total: res.rows.length,
      };
    });
  }

  async convertLeadToStudent(enquiryIdRaw: string, dto: ConvertLeadToStudentDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const enq = await this.core.assertCanAccessEnquiryInTx(query, user, enquiryIdRaw);
      if (enq.student_id) {
        return {
          enquiry_id: String(enq.id),
          student_id: String(enq.student_id),
          already_converted: true,
        };
      }

      let studentId: number;
      let admissionNo = dto.admission_no?.trim() || '';

      if (dto.student_id) {
        studentId = Number(dto.student_id);
      } else {
        // Generate admission_no via number_series FOR UPDATE lock if configured
        if (!admissionNo) {
          const nsRes = await query(
            `SELECT id, prefix, suffix, next_number, pad_to
             FROM number_series
             WHERE purpose = 'admission' AND is_active = true
             ORDER BY id ASC LIMIT 1
             FOR UPDATE`
          );
          if (nsRes.rows.length > 0) {
            const ns = nsRes.rows[0];
            const numStr = String(ns.next_number).padStart(Number(ns.pad_to || 4), '0');
            admissionNo = `${ns.prefix || ''}${numStr}${ns.suffix || ''}`;
            await query(`UPDATE number_series SET next_number = next_number + 1 WHERE id = $1`, [ns.id]);
          } else {
            admissionNo = `ADM-CRM-${enq.id}-${Date.now().toString().slice(-4)}`;
          }
        }

        const parts = String(enq.applicant_name || 'Student').trim().split(/\s+/);
        const firstName = parts[0] || 'Student';
        const lastName = parts.slice(1).join(' ') || null;

        const pIns = await query(
          `INSERT INTO person (first_name, last_name, email, phone)
           VALUES ($1, $2, $3, $4)
           RETURNING id`,
          [firstName, lastName, enq.email || null, enq.phone || null]
        );

        const sIns = await query(
          `INSERT INTO student (person_id, admission_no, category, status, admitted_on)
           VALUES ($1, $2, $3, 'active', CURRENT_DATE)
           RETURNING id, admission_no`,
          [pIns.rows[0].id, admissionNo, dto.category || 'general']
        );
        studentId = Number(sIns.rows[0].id);
        admissionNo = sIns.rows[0].admission_no;
      }

      await query(
        `UPDATE admission_enquiry
         SET student_id = $1, status = 'registered', stage = 'admitted'
         WHERE id = $2`,
        [studentId, enq.id]
      );

      if (enq.form_response_id) {
        await query(`UPDATE form_response SET student_id = $1 WHERE id = $2`, [studentId, enq.form_response_id]);
      }

      return {
        enquiry_id: String(enq.id),
        student_id: String(studentId),
        admission_no: admissionNo,
        stage: 'admitted',
        status: 'registered',
      };
    });
  }

  // =========================================================================
  // 4. FEES MANAGER (payment, gateway_order, fee_invoice) + CHALLAN VERIFY
  // =========================================================================

  async getFeesManagerAnalytics(filters: Record<string, any> = {}) {
    return this.tenantDb.execute(async ({ query }) => {
      const ayId = filters.academic_year_id && filters.academic_year_id !== 'all' ? Number(filters.academic_year_id) : null;

      const invSummary = await query(
        `SELECT
           COUNT(*)::int AS invoice_count,
           COUNT(*) FILTER (WHERE is_challan = true)::int AS challan_count,
           COUNT(*) FILTER (WHERE is_challan = true AND status = 'open')::int AS pending_challans,
           COALESCE(SUM(total), 0)::numeric(14,2)::text AS total_invoiced,
           COALESCE(SUM(balance), 0)::numeric(14,2)::text AS total_balance
         FROM fee_invoice
         WHERE status <> 'cancelled'
           AND ($1::bigint IS NULL OR academic_year_id = $1)`,
        [ayId]
      );
      const paySummary = await query(
        `SELECT
           COUNT(*)::int AS payment_count,
           COALESCE(SUM(amount) FILTER (WHERE amount > 0), 0)::numeric(14,2)::text AS gross_collected,
           COALESCE(SUM(ABS(amount)) FILTER (WHERE amount < 0), 0)::numeric(14,2)::text AS total_refunded
         FROM payment`
      );
      const gwSummary = await query(
        `SELECT
           COUNT(*)::int AS total_orders,
           COUNT(*) FILTER (WHERE status = 'paid')::int AS paid_orders,
           COUNT(*) FILTER (WHERE status = 'failed')::int AS failed_orders,
           COUNT(*) FILTER (WHERE signature_verified = true)::int AS signature_verified_orders,
           COALESCE(SUM(amount) FILTER (WHERE status = 'paid'), 0)::numeric(14,2)::text AS online_gateway_collected
         FROM gateway_order`
      );
      const modeBreakdown = await query(
        `SELECT mode,
                COUNT(*)::int AS count,
                COALESCE(SUM(amount), 0)::numeric(14,2)::text AS total_amount
         FROM payment
         GROUP BY mode
         ORDER BY SUM(amount) DESC`
      );
      const invoicesRes = await query(
        `SELECT fi.*, s.admission_no,
                TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS student_name
         FROM fee_invoice fi
         JOIN student s ON s.id = fi.student_id
         JOIN person p ON p.id = s.person_id
         WHERE ($1::bigint IS NULL OR fi.academic_year_id = $1)
         ORDER BY fi.id DESC LIMIT 60`,
        [ayId]
      );
      const paymentsRes = await query(
        `SELECT py.*,
                TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) AS payer_name
         FROM payment py
         LEFT JOIN person p ON p.id = py.payer_person_id
         ORDER BY py.paid_at DESC, py.id DESC LIMIT 60`
      );
      const gwOrdersRes = await query(`SELECT * FROM gateway_order ORDER BY id DESC LIMIT 60`);

      const inv = invSummary.rows[0];
      const pay = paySummary.rows[0];
      const gw = gwSummary.rows[0];

      const totalInvoicedPaise = this.core.toPaise(inv.total_invoiced);
      const totalBalancePaise = this.core.toPaise(inv.total_balance);
      const netInvoicedCollectedPaise =
        totalInvoicedPaise > totalBalancePaise ? totalInvoicedPaise - totalBalancePaise : 0n;

      return {
        kpis: {
          invoice_count: inv.invoice_count,
          challan_count: inv.challan_count,
          pending_challans: inv.pending_challans,
          total_invoiced: this.core.paiseToRupees(totalInvoicedPaise),
          total_balance: this.core.paiseToRupees(totalBalancePaise),
          invoiced_collected: this.core.paiseToRupees(netInvoicedCollectedPaise),
          payment_count: pay.payment_count,
          gross_collected: this.core.paiseToRupees(this.core.toPaise(pay.gross_collected)),
          total_refunded: this.core.paiseToRupees(this.core.toPaise(pay.total_refunded)),
          total_gateway_orders: gw.total_orders,
          paid_gateway_orders: gw.paid_orders,
          failed_gateway_orders: gw.failed_orders,
          signature_verified_orders: gw.signature_verified_orders,
          online_gateway_collected: this.core.paiseToRupees(this.core.toPaise(gw.online_gateway_collected)),
        },
        modeBreakdown: modeBreakdown.rows.map((m: any) => ({
          mode: m.mode,
          count: m.count,
          total_amount: this.core.paiseToRupees(this.core.toPaise(m.total_amount)),
        })),
        invoices: invoicesRes.rows.map((r: any) => ({
          ...r,
          id: String(r.id),
          student_id: String(r.student_id),
          total: this.core.paiseToRupees(this.core.toPaise(r.total)),
          balance: this.core.paiseToRupees(this.core.toPaise(r.balance)),
          issued_on_ist: this.core.formatIstDate(r.issued_on),
          due_on_ist: this.core.formatIstDate(r.due_on),
        })),
        payments: paymentsRes.rows.map((r: any) => ({
          ...r,
          id: String(r.id),
          amount: this.core.paiseToRupees(this.core.toPaise(r.amount)),
          paid_at_ist: this.core.formatIstDateTime(r.paid_at),
        })),
        gatewayOrders: gwOrdersRes.rows.map((r: any) => ({
          ...r,
          id: String(r.id),
          amount: this.core.paiseToRupees(this.core.toPaise(r.amount)),
          created_at_ist: this.core.formatIstDateTime(r.created_at),
        })),
      };
    });
  }

  async verifyChallan(invoiceIdRaw: string, dto: VerifyCrmChallanDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const invRes = await query(
        `SELECT fi.*, s.person_id
         FROM fee_invoice fi
         JOIN student s ON s.id = fi.student_id
         WHERE fi.id = $1
         FOR UPDATE`,
        [Number(invoiceIdRaw)]
      );
      if (invRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Challan Not Found', code: 'CHALLAN_NOT_FOUND', message: 'Challan / fee invoice not found' },
          HttpStatus.NOT_FOUND
        );
      }
      const inv = invRes.rows[0];
      const curBalancePaise = this.core.toPaise(inv.balance);
      if (curBalancePaise <= 0n || inv.status === 'paid') {
        throw new HttpException(
          { title: 'Challan Already Paid', code: 'CHALLAN_ALREADY_PAID', message: 'This challan is already paid.' },
          HttpStatus.UNPROCESSABLE_ENTITY
        );
      }

      const payPaise = dto.amount != null ? this.core.toPaise(dto.amount) : curBalancePaise;
      if (payPaise <= 0n || payPaise > curBalancePaise) {
        throw new HttpException(
          { title: 'Invalid Challan Amount', code: 'INVALID_CHALLAN_AMOUNT', message: 'Invalid verification amount' },
          HttpStatus.UNPROCESSABLE_ENTITY
        );
      }

      // Generate receipt_no via number_series row lock
      let receiptNo = '';
      let seriesId: number | null = null;
      const nsRes = await query(
        `SELECT id, prefix, suffix, next_number, pad_to
         FROM number_series
         WHERE purpose IN ('fee_receipt', 'challan') AND is_active = true
         ORDER BY id ASC LIMIT 1
         FOR UPDATE`
      );
      if (nsRes.rows.length > 0) {
        const ns = nsRes.rows[0];
        seriesId = Number(ns.id);
        const numStr = String(ns.next_number).padStart(Number(ns.pad_to || 4), '0');
        receiptNo = `${ns.prefix || 'RCP-'}${numStr}${ns.suffix || ''}`;
        await query(`UPDATE number_series SET next_number = next_number + 1 WHERE id = $1`, [ns.id]);
      } else {
        receiptNo = `RCP-CRM-${inv.id}-${Date.now().toString().slice(-5)}`;
      }

      const amountStr = this.core.paiseToRupees(payPaise);
      const nextBalancePaise = curBalancePaise - payPaise;
      const nextStatus = nextBalancePaise === 0n ? 'paid' : 'partially_paid';

      const payIns = await query(
        `INSERT INTO payment (
           receipt_no, payer_person_id, amount, mode, collected_by, receipt_series_id, instrument_no
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [
          receiptNo,
          inv.person_id,
          amountStr,
          dto.mode || 'bank_transfer',
          user?.userId ? Number(user.userId) : null,
          seriesId,
          dto.instrument_no?.trim() || null,
        ]
      );

      await query(
        `INSERT INTO payment_allocation (payment_id, invoice_id, amount)
         VALUES ($1, $2, $3)`,
        [payIns.rows[0].id, inv.id, amountStr]
      );

      const updInv = await query(
        `UPDATE fee_invoice
         SET balance = $1, status = $2
         WHERE id = $3
         RETURNING *`,
        [this.core.paiseToRupees(nextBalancePaise), nextStatus, inv.id]
      );

      return {
        verified: true,
        invoice: {
          ...updInv.rows[0],
          id: String(updInv.rows[0].id),
          balance: this.core.paiseToRupees(nextBalancePaise),
        },
        payment: {
          ...payIns.rows[0],
          id: String(payIns.rows[0].id),
          amount: amountStr,
        },
      };
    });
  }

  // =========================================================================
  // 5. REPORT BUILDER (report_definition, report_run)
  // =========================================================================

  async listReportBuilder() {
    return this.tenantDb.execute(async ({ query }) => {
      const defsRes = await query(
        `SELECT rd.*, (rd.institution_id IS NULL) AS is_platform_shared
         FROM report_definition rd
         WHERE rd.module_code = 'admission_crm'
         ORDER BY rd.id DESC`
      );
      const runsRes = await query(
        `SELECT rr.*, rd.name AS report_name, rd.code AS report_code, ay.label AS academic_year_label
         FROM report_run rr
         JOIN report_definition rd ON rd.id = rr.report_definition_id
         LEFT JOIN academic_year ay ON ay.id = rr.academic_year_id
         WHERE rd.module_code = 'admission_crm'
         ORDER BY rr.id DESC LIMIT 50`
      );

      return {
        definitions: defsRes.rows.map((d: any) => ({ ...d, id: String(d.id) })),
        runs: runsRes.rows.map((r: any) => ({
          ...r,
          id: String(r.id),
          report_definition_id: String(r.report_definition_id),
          generated_at_ist: this.core.formatIstDateTime(r.generated_at),
        })),
      };
    });
  }

  async createReportDefinition(dto: CreateCrmReportDefinitionDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const ins = await query(
        `INSERT INTO report_definition (module_code, code, name, framework, definition, is_template, created_by)
         VALUES ('admission_crm', $1, $2, $3, $4::jsonb, false, $5)
         RETURNING *`,
        [
          dto.code.trim(),
          dto.name.trim(),
          dto.framework || 'custom',
          JSON.stringify(dto.definition || {}),
          user?.userId ? Number(user.userId) : null,
        ]
      );
      return { ...ins.rows[0], id: String(ins.rows[0].id) };
    });
  }

  async updateReportDefinition(idRaw: string, dto: UpdateCrmReportDefinitionDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const upd = await query(
        `UPDATE report_definition
         SET name = COALESCE($1, name),
             definition = COALESCE($2::jsonb, definition)
         WHERE id = $3 AND module_code = 'admission_crm'
         RETURNING *`,
        [dto.name?.trim() || null, dto.definition ? JSON.stringify(dto.definition) : null, Number(idRaw)]
      );
      if (upd.rows.length === 0) {
        throw new HttpException(
          { title: 'Report Definition Not Found', code: 'REPORT_DEF_NOT_FOUND', message: 'Report definition not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return { ...upd.rows[0], id: String(upd.rows[0].id) };
    });
  }

  async deleteReportDefinition(idRaw: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const id = Number(idRaw);
      await query(`DELETE FROM report_run WHERE report_definition_id = $1`, [id]);
      const del = await query(
        `DELETE FROM report_definition WHERE id = $1 AND module_code = 'admission_crm' RETURNING id`,
        [id]
      );
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Report Definition Not Found', code: 'REPORT_DEF_NOT_FOUND', message: 'Report definition not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: String(id) };
    });
  }

  async runReportDefinition(idRaw: string, dto: RunCrmReportDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const defRes = await query(
        `SELECT * FROM report_definition WHERE id = $1 AND module_code = 'admission_crm'`,
        [Number(idRaw)]
      );
      if (defRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Report Definition Not Found', code: 'REPORT_DEF_NOT_FOUND', message: 'Report definition not found' },
          HttpStatus.NOT_FOUND
        );
      }
      const def = defRes.rows[0];
      const dataSource = def.definition?.data_source || 'leads';

      let rows: any[] = [];
      let columns: string[] = [];

      if (dataSource === 'publishers') {
        const pRes = await query(
          `SELECT pub.name, pub.kind, pub.tracking_code,
                  COUNT(ae.id)::int AS total_leads,
                  COUNT(ae.id) FILTER (WHERE ae.is_verified = true)::int AS verified_leads,
                  COUNT(ae.id) FILTER (WHERE ae.stage = 'admitted')::int AS admitted_leads
           FROM crm_publisher pub
           LEFT JOIN admission_enquiry ae ON ae.publisher_id = pub.id
           GROUP BY pub.id ORDER BY total_leads DESC`
        );
        columns = ['name', 'kind', 'tracking_code', 'total_leads', 'verified_leads', 'admitted_leads'];
        rows = pRes.rows;
      } else if (dataSource === 'calls') {
        const cRes = await query(
          `SELECT cc.direction, cc.status, cc.duration_sec, ae.applicant_name, cc.started_at
           FROM crm_call cc LEFT JOIN admission_enquiry ae ON ae.id = cc.enquiry_id
           ORDER BY cc.started_at DESC LIMIT 100`
        );
        columns = ['applicant_name', 'direction', 'status', 'duration_sec', 'started_at'];
        rows = cRes.rows;
      } else {
        const lRes = await query(
          `SELECT ae.applicant_name, ae.phone, ae.email, ae.source, ae.stage, ae.status, ae.score,
                  pr.code AS program_code
           FROM admission_enquiry ae
           LEFT JOIN program pr ON pr.id = ae.program_id
           WHERE ($1::bigint IS NULL OR ae.academic_year_id = $1)
           ORDER BY ae.id DESC LIMIT 200`,
          [dto.academic_year_id ? Number(dto.academic_year_id) : null]
        );
        columns = Array.isArray(def.definition?.columns) && def.definition.columns.length > 0
          ? def.definition.columns
          : ['applicant_name', 'phone', 'email', 'source', 'program_code', 'stage', 'status', 'score'];
        rows = lRes.rows;
      }

      const payloadData = {
        report_name: def.name,
        data_source: dataSource,
        columns,
        row_count: rows.length,
        rows,
      };

      const runIns = await query(
        `INSERT INTO report_run (
           report_definition_id, academic_year_id, parameters, status, data, generated_by, generated_at
         )
         VALUES ($1, $2, $3::jsonb, 'generated', $4::jsonb, $5, now())
         RETURNING *`,
        [
          def.id,
          dto.academic_year_id ? Number(dto.academic_year_id) : null,
          JSON.stringify(dto.parameters || {}),
          JSON.stringify(payloadData),
          user?.userId ? Number(user.userId) : null,
        ]
      );

      return {
        ...runIns.rows[0],
        id: String(runIns.rows[0].id),
        report_definition_id: String(def.id),
        generated_at_ist: this.core.formatIstDateTime(runIns.rows[0].generated_at),
      };
    });
  }

  // =========================================================================
  // 6. TEAM LEAD DASHBOARD & COUNSELLING TEAMS (crm_team, crm_team_member, crm_activity)
  // =========================================================================

  async getTeamLeadDashboard(teamIdFilter?: string, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const scope = await this.core.resolveVisibilityScopeInTx(query, user);
      const explicitTeamId = teamIdFilter && teamIdFilter !== 'all' ? Number(teamIdFilter) : null;

      let teamWhere = '1=1';
      const tParams: any[] = [];
      if (scope.roleTier === 'team_lead' && scope.teamIds.length > 0) {
        tParams.push(scope.teamIds);
        teamWhere = `t.id = ANY($${tParams.length}::bigint[])`;
      } else if (scope.roleTier === 'counsellor' && user?.userId) {
        tParams.push(Number(user.userId));
        teamWhere = `EXISTS (SELECT 1 FROM crm_team_member tm2 WHERE tm2.team_id = t.id AND tm2.user_id = $${tParams.length})`;
      }
      if (explicitTeamId) {
        tParams.push(explicitTeamId);
        teamWhere += ` AND t.id = $${tParams.length}`;
      }

      const teamsRes = await query(
        `SELECT t.*,
                TRIM(COALESCE(lp.first_name, '') || ' ' || COALESCE(lp.last_name, '')) AS lead_name
         FROM crm_team t
         LEFT JOIN app_user lu ON lu.id = t.lead_user_id
         LEFT JOIN person lp ON lp.id = lu.person_id
         WHERE ${teamWhere}
         ORDER BY t.id ASC`,
        tParams
      );

      const membersRes = await query(
        `SELECT tm.team_id, tm.user_id, t.name AS team_name,
                TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) AS counsellor_name,
                u.username, e.id AS employee_id
         FROM crm_team_member tm
         JOIN crm_team t ON t.id = tm.team_id
         JOIN app_user u ON u.id = tm.user_id
         JOIN person p ON p.id = u.person_id
         LEFT JOIN employee e ON e.person_id = u.person_id
         ORDER BY tm.team_id ASC, p.first_name ASC`
      );

      // Counsellor-wise lead & activity monitoring
      const counsellorFilterClause =
        scope.userIds !== null
          ? scope.userIds.length > 0
            ? `AND u.id = ANY(ARRAY[${scope.userIds.join(',')}]::bigint[])`
            : 'AND 1=0'
          : '';

      const monitorRes = await query(
        `SELECT u.id AS user_id,
                e.id AS employee_id,
                TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) AS counsellor_name,
                COUNT(DISTINCT ae.id)::int AS assigned_leads,
                COUNT(DISTINCT ae.id) FILTER (WHERE ae.stage = 'qualified')::int AS qualified_leads,
                COUNT(DISTINCT ae.id) FILTER (WHERE ae.stage = 'applied')::int AS applied_leads,
                COUNT(DISTINCT ae.id) FILTER (WHERE ae.stage = 'offered')::int AS offered_leads,
                COUNT(DISTINCT ae.id) FILTER (WHERE ae.stage = 'admitted' OR ae.status = 'registered')::int AS admitted_leads,
                (SELECT COUNT(*)::int FROM crm_activity ca WHERE ca.by_user_id = u.id) AS total_activities,
                (SELECT COUNT(*)::int FROM crm_activity ca WHERE ca.by_user_id = u.id AND ca.kind IN ('call_in', 'call_out')) AS call_activities,
                (SELECT COUNT(*)::int FROM crm_activity ca WHERE ca.by_user_id = u.id AND ca.kind = 'whatsapp') AS whatsapp_activities,
                (SELECT COUNT(*)::int FROM crm_activity ca WHERE ca.by_user_id = u.id AND ca.kind IN ('email', 'sms')) AS message_activities,
                (SELECT COUNT(*)::int FROM enquiry_followup ef WHERE ef.by_user = u.id AND ef.next_on < CURRENT_DATE) AS overdue_followups,
                (SELECT COALESCE(SUM(cc.duration_sec), 0)::int FROM crm_call cc WHERE cc.counsellor_user_id = u.id) AS call_duration_sec
         FROM app_user u
         JOIN person p ON p.id = u.person_id
         LEFT JOIN employee e ON e.person_id = u.person_id
         LEFT JOIN admission_enquiry ae ON ae.assigned_to = e.id
         WHERE (
           u.id IN (SELECT user_id FROM crm_team_member)
           OR u.id IN (SELECT lead_user_id FROM crm_team WHERE lead_user_id IS NOT NULL)
           OR EXISTS (SELECT 1 FROM admission_enquiry ae2 WHERE ae2.assigned_to = e.id)
         )
         ${counsellorFilterClause}
         GROUP BY u.id, e.id, p.first_name, p.last_name
         ORDER BY assigned_leads DESC, total_activities DESC`
      );

      const membersByTeam = new Map<string, any[]>();
      for (const m of membersRes.rows) {
        const tid = String(m.team_id);
        if (!membersByTeam.has(tid)) membersByTeam.set(tid, []);
        membersByTeam.get(tid)!.push({
          ...m,
          team_id: tid,
          user_id: String(m.user_id),
          employee_id: m.employee_id ? String(m.employee_id) : null,
        });
      }

      return {
        roleTier: scope.roleTier,
        teams: teamsRes.rows.map((t: any) => ({
          ...t,
          id: String(t.id),
          lead_user_id: t.lead_user_id ? String(t.lead_user_id) : null,
          members: membersByTeam.get(String(t.id)) || [],
        })),
        counsellorMonitoring: monitorRes.rows.map((m: any) => ({
          ...m,
          user_id: String(m.user_id),
          employee_id: m.employee_id ? String(m.employee_id) : null,
          conversion_pct: this.core.calcPct(Number(m.admitted_leads || 0), Number(m.assigned_leads || 0)),
        })),
      };
    });
  }

  async createTeam(dto: CreateCrmTeamDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const ins = await query(
        `INSERT INTO crm_team (name, lead_user_id)
         VALUES ($1, $2)
         RETURNING *`,
        [dto.name.trim(), dto.lead_user_id ? Number(dto.lead_user_id) : null]
      );
      const teamId = Number(ins.rows[0].id);

      if (dto.lead_user_id) {
        await this.core.resolveOrEnsureEmployeeIdForUserInTx(query, dto.lead_user_id);
      }

      if (Array.isArray(dto.member_user_ids)) {
        for (const uidRaw of dto.member_user_ids) {
          const uid = Number(uidRaw);
          if (Number.isFinite(uid) && uid > 0) {
            await this.core.resolveOrEnsureEmployeeIdForUserInTx(query, uid);
            await query(
              `INSERT INTO crm_team_member (team_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
              [teamId, uid]
            );
          }
        }
      }

      return { ...ins.rows[0], id: String(teamId) };
    });
  }

  async updateTeam(idRaw: string, dto: UpdateCrmTeamDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(`SELECT * FROM crm_team WHERE id = $1`, [Number(idRaw)]);
      if (curRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Team Not Found', code: 'CRM_TEAM_NOT_FOUND', message: 'CRM team not found' },
          HttpStatus.NOT_FOUND
        );
      }
      const upd = await query(
        `UPDATE crm_team
         SET name = COALESCE($1, name),
             lead_user_id = $2
         WHERE id = $3
         RETURNING *`,
        [
          dto.name?.trim() || null,
          dto.lead_user_id !== undefined ? (dto.lead_user_id ? Number(dto.lead_user_id) : null) : curRes.rows[0].lead_user_id,
          Number(idRaw),
        ]
      );
      return { ...upd.rows[0], id: String(upd.rows[0].id) };
    });
  }

  async deleteTeam(idRaw: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(`DELETE FROM crm_team WHERE id = $1 RETURNING id`, [Number(idRaw)]);
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Team Not Found', code: 'CRM_TEAM_NOT_FOUND', message: 'CRM team not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: String(idRaw) };
    });
  }

  async addTeamMember(dto: AddCrmTeamMemberDto) {
    return this.tenantDb.execute(async ({ query }) => {
      await this.core.resolveOrEnsureEmployeeIdForUserInTx(query, dto.user_id);
      const ins = await query(
        `INSERT INTO crm_team_member (team_id, user_id)
         VALUES ($1, $2)
         ON CONFLICT (team_id, user_id) DO UPDATE SET user_id = EXCLUDED.user_id
         RETURNING *`,
        [Number(dto.team_id), Number(dto.user_id)]
      );
      return {
        team_id: String(ins.rows[0].team_id),
        user_id: String(ins.rows[0].user_id),
      };
    });
  }

  async removeTeamMember(teamIdRaw: string, userIdRaw: string) {
    return this.tenantDb.execute(async ({ query }) => {
      await query(`DELETE FROM crm_team_member WHERE team_id = $1 AND user_id = $2`, [
        Number(teamIdRaw),
        Number(userIdRaw),
      ]);
      return { deleted: true, team_id: String(teamIdRaw), user_id: String(userIdRaw) };
    });
  }

  // =========================================================================
  // 7. SETTINGS, ASSIGNMENT RULES, WEB WIDGETS, RBAC & WHATSAPP INTEGRATION
  // =========================================================================

  async listAssignmentRules() {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT * FROM crm_assignment_rule ORDER BY is_default ASC, priority ASC, id ASC`
      );
      return {
        data: res.rows.map((r: any) => ({
          ...r,
          id: String(r.id),
          lead_source_ids: (r.lead_source_ids || []).map(String),
          program_ids: (r.program_ids || []).map(String),
          counsellor_user_ids: (r.counsellor_user_ids || []).map(String),
        })),
        total: res.rows.length,
      };
    });
  }

  async createAssignmentRule(dto: CreateCrmAssignmentRuleDto) {
    const counsellorIds = (dto.counsellor_user_ids || []).map(Number).filter((n) => n > 0);
    if (counsellorIds.length === 0) {
      throw new HttpException(
        {
          title: 'Counsellors Required',
          code: 'COUNSELLORS_REQUIRED',
          message: 'Select at least one counsellor for the assignment rule.',
        },
        HttpStatus.BAD_REQUEST
      );
    }

    return this.tenantDb.execute(async ({ query }) => {
      for (const cuid of counsellorIds) {
        await this.core.resolveOrEnsureEmployeeIdForUserInTx(query, cuid);
      }

      if (dto.is_default) {
        await query(`UPDATE crm_assignment_rule SET is_default = false WHERE is_default = true`);
      }

      const leadSourceIds = (dto.lead_source_ids || []).map(Number).filter((n) => n > 0);
      const programIds = (dto.program_ids || []).map(Number).filter((n) => n > 0);

      const ins = await query(
        `INSERT INTO crm_assignment_rule (
           name, lead_source_ids, program_ids, counsellor_user_ids, strategy, is_default, priority, is_active
         )
         VALUES ($1, $2::bigint[], $3::bigint[], $4::bigint[], $5, $6, $7, $8)
         RETURNING *`,
        [
          dto.name.trim(),
          leadSourceIds,
          programIds,
          counsellorIds,
          dto.strategy || 'round_robin',
          Boolean(dto.is_default),
          dto.priority ?? 100,
          dto.is_active !== false,
        ]
      );
      const r = ins.rows[0];
      return {
        ...r,
        id: String(r.id),
        lead_source_ids: (r.lead_source_ids || []).map(String),
        program_ids: (r.program_ids || []).map(String),
        counsellor_user_ids: (r.counsellor_user_ids || []).map(String),
      };
    });
  }

  async updateAssignmentRule(idRaw: string, dto: UpdateCrmAssignmentRuleDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(`SELECT * FROM crm_assignment_rule WHERE id = $1`, [Number(idRaw)]);
      if (curRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Assignment Rule Not Found', code: 'ASSIGNMENT_RULE_NOT_FOUND', message: 'Rule not found' },
          HttpStatus.NOT_FOUND
        );
      }
      const cur = curRes.rows[0];

      if (dto.is_default === true) {
        await query(`UPDATE crm_assignment_rule SET is_default = false WHERE id <> $1`, [Number(idRaw)]);
      }

      const nextCounsellors =
        dto.counsellor_user_ids !== undefined
          ? dto.counsellor_user_ids.map(Number).filter((n) => n > 0)
          : cur.counsellor_user_ids;
      for (const cuid of nextCounsellors || []) {
        await this.core.resolveOrEnsureEmployeeIdForUserInTx(query, cuid);
      }

      const upd = await query(
        `UPDATE crm_assignment_rule
         SET name = COALESCE($1, name),
             lead_source_ids = $2::bigint[],
             program_ids = $3::bigint[],
             counsellor_user_ids = $4::bigint[],
             strategy = COALESCE($5, strategy),
             is_default = COALESCE($6, is_default),
             priority = COALESCE($7, priority),
             is_active = COALESCE($8, is_active)
         WHERE id = $9
         RETURNING *`,
        [
          dto.name?.trim() || null,
          dto.lead_source_ids !== undefined
            ? dto.lead_source_ids.map(Number).filter((n) => n > 0)
            : cur.lead_source_ids || [],
          dto.program_ids !== undefined ? dto.program_ids.map(Number).filter((n) => n > 0) : cur.program_ids || [],
          nextCounsellors,
          dto.strategy || null,
          dto.is_default !== undefined ? dto.is_default : null,
          dto.priority ?? null,
          dto.is_active !== undefined ? dto.is_active : null,
          Number(idRaw),
        ]
      );
      const r = upd.rows[0];
      return {
        ...r,
        id: String(r.id),
        lead_source_ids: (r.lead_source_ids || []).map(String),
        program_ids: (r.program_ids || []).map(String),
        counsellor_user_ids: (r.counsellor_user_ids || []).map(String),
      };
    });
  }

  async deleteAssignmentRule(idRaw: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(`DELETE FROM crm_assignment_rule WHERE id = $1 RETURNING id`, [Number(idRaw)]);
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Assignment Rule Not Found', code: 'ASSIGNMENT_RULE_NOT_FOUND', message: 'Rule not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: String(idRaw) };
    });
  }

  async getSettingsOverview(host = 'demo-auto.localhost') {
    return this.tenantDb.execute(async ({ query }) => {
      const settings = await this.core.getCrmModuleSettingsInTx(query);
      const rulesRes = await query(`SELECT * FROM crm_assignment_rule ORDER BY is_default ASC, priority ASC, id ASC`);
      const lookupsRes = await query(
        `SELECT * FROM lookup_value
         WHERE list_code IN ('lead_source', 'crm_funnel_stage')
         ORDER BY list_code ASC, sort_order ASC, id ASC`
      );
      const widgetsRes = await query(
        `SELECT * FROM website_widget
         WHERE kind IN ('crm_web_widget', 'enquiry_form')
         ORDER BY id DESC`
      );
      const grantsRes = await query(
        `SELECT ag.*, u.username,
                TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) AS user_name,
                r.name AS role_name
         FROM access_grant ag
         LEFT JOIN app_user u ON u.id = ag.user_id
         LEFT JOIN person p ON p.id = u.person_id
         LEFT JOIN role r ON r.id = ag.role_id
         WHERE ag.module_code = 'admission_crm'
         ORDER BY ag.id DESC`
      );
      const rolesRes = await query(`SELECT id, code, name FROM role ORDER BY name ASC`);

      return {
        settings,
        assignmentRules: rulesRes.rows.map((r: any) => ({
          ...r,
          id: String(r.id),
          lead_source_ids: (r.lead_source_ids || []).map(String),
          program_ids: (r.program_ids || []).map(String),
          counsellor_user_ids: (r.counsellor_user_ids || []).map(String),
        })),
        leadSources: lookupsRes.rows
          .filter((l: any) => l.list_code === 'lead_source')
          .map((l: any) => ({ ...l, id: String(l.id) })),
        funnelStages: lookupsRes.rows
          .filter((l: any) => l.list_code === 'crm_funnel_stage')
          .map((l: any) => ({ ...l, id: String(l.id) })),
        widgets: widgetsRes.rows.map((w: any) => ({
          ...w,
          id: String(w.id),
          public_url: `http://${host}/public/crm-widget/${w.public_token}`,
          embed_snippet: `<iframe src="http://${host}/public/crm-widget/${w.public_token}" width="100%" height="520" frameborder="0" title="${w.title}"></iframe>`,
        })),
        rbacGrants: grantsRes.rows.map((g: any) => ({ ...g, id: String(g.id) })),
        roles: rolesRes.rows.map((r: any) => ({ ...r, id: String(r.id) })),
        webhooks: {
          meta_lead_ads_url: `/api/v1/admission-crm/webhooks/meta-lead-ads`,
        },
      };
    });
  }

  async updateModuleSettings(dto: UpdateCrmModuleSettingsDto, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const cur = await this.core.getCrmModuleSettingsInTx(query);
      const merged = {
        default_country_code: dto.default_country_code?.trim() || cur.default_country_code,
        allow_multiple_programs_in_application:
          dto.allow_multiple_programs_in_application !== undefined
            ? dto.allow_multiple_programs_in_application
            : cur.allow_multiple_programs_in_application,
        max_programs_per_application: dto.max_programs_per_application ?? cur.max_programs_per_application,
        duplicate_owner_in_app_alert:
          dto.duplicate_owner_in_app_alert !== undefined
            ? dto.duplicate_owner_in_app_alert
            : cur.duplicate_owner_in_app_alert,
        meta_verify_token: dto.meta_verify_token?.trim() || cur.meta_verify_token,
        meta_app_secret_ref: dto.meta_app_secret_ref?.trim() || cur.meta_app_secret_ref,
        facebook_auto_convert_to_lead:
          dto.facebook_auto_convert_to_lead !== undefined
            ? dto.facebook_auto_convert_to_lead
            : cur.facebook_auto_convert_to_lead,
        ivr_enabled: dto.ivr_enabled !== undefined ? dto.ivr_enabled : cur.ivr_enabled,
        ivr_helpline_number: dto.ivr_helpline_number?.trim() || cur.ivr_helpline_number,
      };

      await query(
        `INSERT INTO module_setting (module_code, key, value, updated_by, updated_at)
         VALUES ('admission_crm', 'crm_settings', $1::jsonb, $2, now())
         ON CONFLICT (institution_id, module_code, key)
         DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
        [JSON.stringify(merged), user?.userId ? Number(user.userId) : null]
      );

      return merged;
    });
  }

  async upsertCrmLookupValue(dto: UpsertCrmLookupValueDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const code =
        dto.code?.trim() ||
        dto.label
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_');

      const existing = await query(
        `SELECT id FROM lookup_value WHERE list_code = $1 AND LOWER(label) = LOWER($2) AND parent_id IS NULL LIMIT 1`,
        [dto.list_code, dto.label.trim()]
      );
      if (existing.rows.length > 0) {
        const upd = await query(
          `UPDATE lookup_value
           SET code = $1, sort_order = COALESCE($2, sort_order), is_active = COALESCE($3, is_active), meta = COALESCE($4::jsonb, meta)
           WHERE id = $5 RETURNING *`,
          [
            code,
            dto.sort_order ?? null,
            dto.is_active !== undefined ? dto.is_active : null,
            dto.meta ? JSON.stringify(dto.meta) : null,
            existing.rows[0].id,
          ]
        );
        return { ...upd.rows[0], id: String(upd.rows[0].id) };
      }

      const ins = await query(
        `INSERT INTO lookup_value (list_code, code, label, sort_order, is_active, meta)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb)
         RETURNING *`,
        [
          dto.list_code,
          code,
          dto.label.trim(),
          dto.sort_order ?? 10,
          dto.is_active !== false,
          JSON.stringify(dto.meta || {}),
        ]
      );
      return { ...ins.rows[0], id: String(ins.rows[0].id) };
    });
  }

  async deleteCrmLookupValue(idRaw: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const id = Number(idRaw);
      await query(`UPDATE admission_enquiry SET lead_source_id = NULL WHERE lead_source_id = $1`, [id]);
      const del = await query(
        `DELETE FROM lookup_value WHERE id = $1 AND list_code IN ('lead_source', 'crm_funnel_stage') RETURNING id`,
        [id]
      );
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Lookup Not Found', code: 'LOOKUP_NOT_FOUND', message: 'Lookup value not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: String(id) };
    });
  }

  // Website Widgets (website_widget)
  async createWebsiteWidget(dto: CreateCrmWebsiteWidgetDto, host = 'demo-auto.localhost') {
    return this.tenantDb.execute(async ({ query }) => {
      const token = `crmw_${this.tenantDb.institutionId}_${crypto.randomBytes(6).toString('hex')}`;
      const ins = await query(
        `INSERT INTO website_widget (kind, title, public_token, config, is_active)
         VALUES ($1, $2, $3, $4::jsonb, $5)
         RETURNING *`,
        [
          dto.kind || 'crm_web_widget',
          dto.title.trim(),
          token,
          JSON.stringify({
            theme_color: '#1E3A5F',
            button_label: 'Request Admission Counselling',
            show_program_dropdown: true,
            ...(dto.config || {}),
          }),
          dto.is_active !== false,
        ]
      );
      const w = ins.rows[0];
      return {
        ...w,
        id: String(w.id),
        public_url: `http://${host}/public/crm-widget/${w.public_token}`,
        embed_snippet: `<iframe src="http://${host}/public/crm-widget/${w.public_token}" width="100%" height="520" frameborder="0" title="${w.title}"></iframe>`,
      };
    });
  }

  async updateWebsiteWidget(idRaw: string, dto: UpdateCrmWebsiteWidgetDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(`SELECT * FROM website_widget WHERE id = $1`, [Number(idRaw)]);
      if (curRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Widget Not Found', code: 'WIDGET_NOT_FOUND', message: 'Website widget not found' },
          HttpStatus.NOT_FOUND
        );
      }
      const cur = curRes.rows[0];
      const upd = await query(
        `UPDATE website_widget
         SET title = COALESCE($1, title),
             config = $2::jsonb,
             is_active = COALESCE($3, is_active)
         WHERE id = $4
         RETURNING *`,
        [
          dto.title?.trim() || null,
          JSON.stringify(dto.config !== undefined ? dto.config : cur.config),
          dto.is_active !== undefined ? dto.is_active : null,
          Number(idRaw),
        ]
      );
      return { ...upd.rows[0], id: String(upd.rows[0].id) };
    });
  }

  async deleteWebsiteWidget(idRaw: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(`DELETE FROM website_widget WHERE id = $1 RETURNING id`, [Number(idRaw)]);
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Widget Not Found', code: 'WIDGET_NOT_FOUND', message: 'Website widget not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: String(idRaw) };
    });
  }

  async getPublicWidgetByToken(token: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const wRes = await query(
        `SELECT id, kind, title, public_token, config, is_active
         FROM website_widget
         WHERE public_token = $1 AND kind IN ('crm_web_widget', 'enquiry_form')`,
        [token.trim()]
      );
      if (wRes.rows.length === 0 || !wRes.rows[0].is_active) {
        throw new HttpException(
          { title: 'Widget Not Found', code: 'WIDGET_NOT_FOUND', message: 'Active web widget not found' },
          HttpStatus.NOT_FOUND
        );
      }
      const instRes = await query(`SELECT name, code FROM institution LIMIT 1`);
      const progsRes = await query(`SELECT id, code, name, level FROM program WHERE is_active = true ORDER BY name ASC`);
      return {
        widget: { ...wRes.rows[0], id: String(wRes.rows[0].id) },
        institution: instRes.rows[0] || { name: 'Campus ERP College' },
        programs: progsRes.rows.map((p: any) => ({ ...p, id: String(p.id) })),
      };
    });
  }

  async submitPublicWidgetLead(token: string, dto: SubmitCrmWidgetLeadDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const wRes = await query(
        `SELECT * FROM website_widget WHERE public_token = $1 AND is_active = true`,
        [token.trim()]
      );
      if (wRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Widget Not Found', code: 'WIDGET_NOT_FOUND', message: 'Active web widget not found' },
          HttpStatus.NOT_FOUND
        );
      }
      const widget = wRes.rows[0];

      const lead = await this.core.createLeadInTx(query, {
        applicant_name: dto.applicant_name,
        phone: dto.phone,
        country_code: dto.country_code,
        email: dto.email,
        program_id: dto.program_id,
        lead_source_id: widget.config?.default_lead_source_id || undefined,
        source: 'web_widget',
      });

      await query(
        `INSERT INTO crm_raw_lead (source, payload, phone, email, converted_enquiry_id, duplicate_of_enquiry_id, status)
         VALUES ('web_widget', $1::jsonb, $2, $3, $4, $5, 'converted')`,
        [
          JSON.stringify({ ...dto, widget_id: widget.id, widget_title: widget.title }),
          lead.phone,
          lead.email,
          Number(lead.id),
          lead.duplicate_of_id ? Number(lead.duplicate_of_id) : null,
        ]
      );

      await query(
        `INSERT INTO audit_log (user_id, entity, entity_id, action, diff)
         VALUES (NULL, 'admission_crm.web_widget', $1, 'POST', $2::jsonb)`,
        [Number(lead.id), JSON.stringify({ widget_token: token, applicant_name: dto.applicant_name })]
      );

      return {
        submitted: true,
        enquiry_id: lead.id,
        confirmation_message:
          widget.config?.confirmation_message ||
          'Thank you! Our admission counsellor will reach out to you shortly.',
      };
    });
  }

  // RBAC Grants (access_grant)
  async upsertRbacGrant(dto: UpsertCrmRbacGrantDto, user?: any) {
    if (!dto.user_id && !dto.role_id) {
      throw new HttpException(
        { title: 'Principal Required', code: 'PRINCIPAL_REQUIRED', message: 'Provide user_id or role_id' },
        HttpStatus.BAD_REQUEST
      );
    }
    return this.tenantDb.execute(async ({ query }) => {
      const ins = await query(
        `INSERT INTO access_grant (
           module_code, screen, user_id, role_id, scope, can_view, can_add, can_edit, can_delete, granted_by
         )
         VALUES ('admission_crm', $1, $2, $3, $4::jsonb, $5, $6, $7, $8, $9)
         RETURNING *`,
        [
          dto.screen.trim(),
          dto.user_id ? Number(dto.user_id) : null,
          dto.role_id ? Number(dto.role_id) : null,
          JSON.stringify({ role_level: dto.role_level || 'counsellor' }),
          dto.can_view !== false,
          dto.can_add !== false,
          dto.can_edit !== false,
          Boolean(dto.can_delete),
          user?.userId ? Number(user.userId) : null,
        ]
      );
      return { ...ins.rows[0], id: String(ins.rows[0].id) };
    });
  }

  async deleteRbacGrant(idRaw: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const del = await query(
        `DELETE FROM access_grant WHERE id = $1 AND module_code = 'admission_crm' RETURNING id`,
        [Number(idRaw)]
      );
      if (del.rows.length === 0) {
        throw new HttpException(
          { title: 'Grant Not Found', code: 'GRANT_NOT_FOUND', message: 'RBAC grant not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id: String(idRaw) };
    });
  }

  // WhatsApp Integration & Analytics (message, message_template, integration_account, module_setting)
  async getWhatsAppIntegration() {
    return this.tenantDb.execute(async ({ query }) => {
      const accRes = await query(
        `SELECT id, kind, provider, public_config, secret_ref, is_active, (institution_id IS NULL) AS is_platform_default
         FROM integration_account
         WHERE kind = 'whatsapp'
         ORDER BY (institution_id IS NULL) ASC, id ASC`
      );
      const setRes = await query(
        `SELECT value, updated_at FROM module_setting
         WHERE module_code = 'admission_crm' AND key = 'whatsapp_settings'
         LIMIT 1`
      );
      const tmplRes = await query(`SELECT * FROM message_template WHERE channel = 'whatsapp' ORDER BY id DESC`);
      const statsRes = await query(
        `SELECT
           COUNT(*)::int AS total_whatsapp_messages,
           COUNT(*) FILTER (WHERE status = 'sent')::int AS sent_count,
           COUNT(*) FILTER (WHERE status = 'delivered')::int AS delivered_count,
           COUNT(*) FILTER (WHERE status = 'queued')::int AS queued_count,
           COUNT(*) FILTER (WHERE status = 'failed')::int AS failed_count,
           COALESCE(SUM(credits_used), 0)::int AS credits_used,
           (SELECT COUNT(*)::int FROM crm_activity WHERE kind = 'whatsapp') AS crm_whatsapp_activities
         FROM message
         WHERE channel = 'whatsapp'`
      );
      const tmplPerfRes = await query(
        `SELECT mt.id, mt.name, mt.is_approved,
                COUNT(m.id)::int AS sent_total,
                COUNT(m.id) FILTER (WHERE m.status = 'delivered')::int AS delivered_total
         FROM message_template mt
         LEFT JOIN message m ON m.template_id = mt.id AND m.channel = 'whatsapp'
         WHERE mt.channel = 'whatsapp'
         GROUP BY mt.id
         ORDER BY sent_total DESC, mt.id DESC`
      );
      const recentRes = await query(
        `SELECT m.*, mt.name AS template_name
         FROM message m
         LEFT JOIN message_template mt ON mt.id = m.template_id
         WHERE m.channel = 'whatsapp'
         ORDER BY m.id DESC LIMIT 30`
      );

      const st = statsRes.rows[0] || {};
      const totalWa = Number(st.total_whatsapp_messages || 0);
      const deliveredWa = Number(st.delivered_count || 0);
      const sentOrDel = Number(st.sent_count || 0) + deliveredWa;

      const defaults = {
        auto_welcome_on_new_lead: true,
        send_offer_letter_alert: true,
        followup_reminder_whatsapp: true,
        welcome_template_id: tmplRes.rows[0]?.id ? String(tmplRes.rows[0].id) : null,
        business_display_number: '+91 80 4090 5500',
      };

      return {
        accounts: accRes.rows.map((a: any) => ({ ...a, id: String(a.id) })),
        settings: {
          ...defaults,
          ...(setRes.rows[0]?.value || {}),
          updated_at_ist: this.core.formatIstDateTime(setRes.rows[0]?.updated_at),
        },
        analytics: {
          total_messages: totalWa,
          sent_count: sentOrDel,
          delivered_count: deliveredWa,
          queued_count: Number(st.queued_count || 0),
          failed_count: Number(st.failed_count || 0),
          delivery_rate_pct: this.core.calcPct(deliveredWa || sentOrDel, totalWa),
          credits_used: Number(st.credits_used || 0),
          crm_whatsapp_activities: Number(st.crm_whatsapp_activities || 0),
        },
        templates: tmplRes.rows.map((t: any) => ({ ...t, id: String(t.id) })),
        templatePerformance: tmplPerfRes.rows.map((tp: any) => ({
          ...tp,
          id: String(tp.id),
          delivery_pct: this.core.calcPct(Number(tp.delivered_total || 0), Number(tp.sent_total || 0)),
        })),
        recentMessages: recentRes.rows.map((m: any) => ({
          ...m,
          id: String(m.id),
          sent_at_ist: this.core.formatIstDateTime(m.sent_at),
          delivered_at_ist: this.core.formatIstDateTime(m.delivered_at),
        })),
      };
    });
  }

  async updateWhatsAppSettings(dto: UpdateCrmWhatsAppSettingsDto, user?: any) {
    const cur = await this.getWhatsAppIntegration();
    const merged = {
      auto_welcome_on_new_lead:
        dto.auto_welcome_on_new_lead !== undefined ? dto.auto_welcome_on_new_lead : cur.settings.auto_welcome_on_new_lead,
      send_offer_letter_alert:
        dto.send_offer_letter_alert !== undefined ? dto.send_offer_letter_alert : cur.settings.send_offer_letter_alert,
      followup_reminder_whatsapp:
        dto.followup_reminder_whatsapp !== undefined
          ? dto.followup_reminder_whatsapp
          : cur.settings.followup_reminder_whatsapp,
      welcome_template_id:
        dto.welcome_template_id !== undefined
          ? dto.welcome_template_id
            ? String(dto.welcome_template_id)
            : null
          : cur.settings.welcome_template_id,
      business_display_number: dto.business_display_number?.trim() || cur.settings.business_display_number,
    };

    await this.tenantDb.execute(async ({ query }) => {
      await query(
        `INSERT INTO module_setting (module_code, key, value, updated_by, updated_at)
         VALUES ('admission_crm', 'whatsapp_settings', $1::jsonb, $2, now())
         ON CONFLICT (institution_id, module_code, key)
         DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
        [JSON.stringify(merged), user?.userId ? Number(user.userId) : null]
      );
    });
    return this.getWhatsAppIntegration();
  }

  async upsertWhatsAppTemplate(dto: UpsertCrmWhatsAppTemplateDto) {
    return this.tenantDb.execute(async ({ query }) => {
      if (dto.id) {
        const upd = await query(
          `UPDATE message_template
           SET name = $1, body = $2, is_approved = COALESCE($3, is_approved)
           WHERE id = $4 AND channel = 'whatsapp'
           RETURNING *`,
          [dto.name.trim(), dto.body.trim(), dto.is_approved ?? true, Number(dto.id)]
        );
        if (upd.rows.length === 0) {
          throw new HttpException(
            { title: 'WhatsApp Template Not Found', code: 'TEMPLATE_NOT_FOUND', message: 'Template not found' },
            HttpStatus.NOT_FOUND
          );
        }
        return { ...upd.rows[0], id: String(upd.rows[0].id) };
      }

      const ins = await query(
        `INSERT INTO message_template (channel, name, body, is_approved)
         VALUES ('whatsapp', $1, $2, $3)
         RETURNING *`,
        [dto.name.trim(), dto.body.trim(), dto.is_approved !== false]
      );
      return { ...ins.rows[0], id: String(ins.rows[0].id) };
    });
  }

  // =========================================================================
  // 8. EDITABLE PRINT TEMPLATES & WORKER PDF RENDERING (document_template)
  // =========================================================================

  private async ensurePrintTemplatesInTx(query: (sql: string, params?: any[]) => Promise<any>) {
    const existing = await query(
      `SELECT * FROM document_template WHERE module_code = 'admission_crm' ORDER BY id ASC`
    );
    const hasOffer = existing.rows.some((r: any) => r.kind === 'admission_letter');
    const hasRegister = existing.rows.some((r: any) => r.kind === 'other');

    if (!hasOffer) {
      await query(
        `INSERT INTO document_template (
           module_code, kind, name, page_size, orientation, body_html, layout, is_default, parameters
         )
         VALUES (
           'admission_crm', 'admission_letter', 'Official Provisional Admission Offer Letter',
           'A4', 'portrait',
           '<div class="crm-offer-letter"><h2>Provisional Admission Offer Letter</h2><p>Date: {{generated_at}}</p><p>Dear <strong>{{applicant_name}}</strong>,</p><p>We are pleased to offer you provisional admission to <strong>{{program_name}}</strong> for the current academic session. Please complete verification and fee formalities on or before <strong>{{valid_until}}</strong>.</p>{{content_html}}</div>',
           jsonb_build_object(
             'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}}</h2><p>{{institute_code}} | Office of Admissions & Counselling</p></header>',
             'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;text-align:center;font-size:10px;">Generated by Campus ERP Admission CRM</footer>'
           ),
           true,
           ARRAY['institute_name', 'institute_code', 'applicant_name', 'program_name', 'valid_until', 'generated_at', 'content_html']
         )`
      );
    }

    if (!hasRegister) {
      await query(
        `INSERT INTO document_template (
           module_code, kind, name, page_size, orientation, body_html, layout, is_default, parameters
         )
         VALUES (
           'admission_crm', 'other', 'Admission CRM Leads, Consultancy & Analytics Register',
           'A4', 'landscape',
           '<div class="crm-register"><h2>{{report_title}}</h2><p>Generated on {{generated_at}}</p>{{content_html}}</div>',
           jsonb_build_object(
             'header_html', '<header style="border-bottom:2px solid #23362F;padding-bottom:8px;"><h2>{{institute_name}}</h2><p>{{institute_code}} | Admission CRM Register</p></header>',
             'footer_html', '<footer style="border-top:1px solid #D5DBD7;padding-top:6px;text-align:center;font-size:10px;">Campus ERP Admission CRM</footer>'
           ),
           true,
           ARRAY['institute_name', 'institute_code', 'report_title', 'generated_at', 'content_html']
         )`
      );
    }
  }

  async listPrintTemplates() {
    return this.tenantDb.execute(async ({ query }) => {
      await this.ensurePrintTemplatesInTx(query);
      const res = await query(
        `SELECT id, module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active
         FROM document_template
         WHERE module_code = 'admission_crm'
         ORDER BY id ASC`
      );
      return {
        data: res.rows.map((r: any) => ({ ...r, id: String(r.id) })),
      };
    });
  }

  async updatePrintTemplate(idRaw: string, dto: UpdateCrmPrintTemplateDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(
        `SELECT * FROM document_template WHERE id = $1 AND module_code = 'admission_crm'`,
        [Number(idRaw)]
      );
      if (curRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Print Template Not Found', code: 'TEMPLATE_NOT_FOUND', message: 'Print template not found' },
          HttpStatus.NOT_FOUND
        );
      }
      const cur = curRes.rows[0];
      const nextLayout = {
        ...(cur.layout || {}),
        header_html: dto.header_html !== undefined ? dto.header_html : cur.layout?.header_html || '',
        footer_html: dto.footer_html !== undefined ? dto.footer_html : cur.layout?.footer_html || '',
      };

      const upd = await query(
        `UPDATE document_template
         SET name = COALESCE($1, name),
             orientation = COALESCE($2, orientation),
             body_html = COALESCE($3, body_html),
             layout = $4::jsonb
         WHERE id = $5 AND module_code = 'admission_crm'
         RETURNING *`,
        [
          dto.name?.trim() || null,
          dto.orientation || null,
          dto.body_html || null,
          JSON.stringify(nextLayout),
          Number(idRaw),
        ]
      );
      return { ...upd.rows[0], id: String(upd.rows[0].id) };
    });
  }

  async renderPdfPrintJob(dto: PrintCrmDocumentDto, user?: any) {
    const reportCode = dto.report_code || 'leads_register';
    return this.tenantDb.execute(async ({ query }) => {
      await this.ensurePrintTemplatesInTx(query);
      const targetKind = reportCode === 'offer_letter' ? 'admission_letter' : 'other';

      const tmplRes = dto.template_id
        ? await query(`SELECT * FROM document_template WHERE id = $1 AND module_code = 'admission_crm'`, [
            Number(dto.template_id),
          ])
        : await query(
            `SELECT * FROM document_template
             WHERE module_code = 'admission_crm' AND kind = $1
             ORDER BY is_default DESC, id ASC LIMIT 1`,
            [targetKind]
          );

      if (tmplRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Print Template Not Found', code: 'TEMPLATE_NOT_FOUND', message: 'Print template not found' },
          HttpStatus.NOT_FOUND
        );
      }
      const template = tmplRes.rows[0];

      const instRes = await query(
        `SELECT i.name, i.code, ip.institute_code
         FROM institution i
         LEFT JOIN institution_profile ip ON ip.institution_id = i.id
         LIMIT 1`
      );
      const inst = instRes.rows[0] || { name: 'Campus ERP Institution', code: 'INST' };
      const generatedAt = this.core.formatIstDate(new Date()) || '';

      let applicantName = '';
      let programName = '';
      let validUntil = '';
      let reportTitle = 'Admission CRM Register';
      let contentHtml = '';

      if (reportCode === 'offer_letter' && dto.offer_id) {
        const offRes = await query(
          `SELECT ao.*, ae.applicant_name, ae.email, ae.phone, pr.name AS program_name, pr.code AS program_code
           FROM admission_offer ao
           JOIN admission_enquiry ae ON ae.id = ao.enquiry_id
           JOIN program pr ON pr.id = ao.program_id
           WHERE ao.id = $1`,
          [Number(dto.offer_id)]
        );
        if (offRes.rows.length === 0) {
          throw new HttpException(
            { title: 'Offer Not Found', code: 'OFFER_NOT_FOUND', message: 'Admission offer not found' },
            HttpStatus.NOT_FOUND
          );
        }
        const off = offRes.rows[0];
        applicantName = off.applicant_name;
        programName = `${off.program_name} (${off.program_code})`;
        validUntil = this.core.formatIstDate(off.valid_until) || 'As notified';
        reportTitle = `Admission Offer Letter #${off.id}`;
        contentHtml = `<p>Offer Reference: <strong>OFFER-${off.id}</strong> | Status: <strong>${off.status}</strong></p>`;
      } else if (reportCode === 'consultancy_statement') {
        reportTitle = 'Consultancy & Publisher Commission Statement';
        const pubRes = await query(
          `SELECT pub.name, pub.kind, pub.cost_per_lead, pub.commission_pct,
                  COUNT(ae.id)::int AS leads,
                  COUNT(ae.id) FILTER (WHERE ae.stage = 'admitted')::int AS admitted
           FROM crm_publisher pub
           LEFT JOIN admission_enquiry ae ON ae.publisher_id = pub.id
           GROUP BY pub.id ORDER BY pub.name ASC`
        );
        contentHtml = `<table border="1" cellspacing="0" cellpadding="6" width="100%">
          <thead><tr><th>Partner</th><th>Kind</th><th>Leads</th><th>Admitted</th><th>CPL (INR)</th><th>Commission %</th></tr></thead>
          <tbody>${pubRes.rows
            .map(
              (p: any) =>
                `<tr><td>${p.name}</td><td>${p.kind}</td><td>${p.leads}</td><td>${p.admitted}</td><td>${p.cost_per_lead || '0.00'}</td><td>${p.commission_pct || '0.00'}%</td></tr>`
            )
            .join('')}</tbody>
        </table>`;
      } else {
        reportTitle = 'Admission CRM Counselling & Leads Register';
        const leadsRes = await query(
          `SELECT ae.applicant_name, ae.phone, ae.email, ae.source, ae.stage, ae.status, pr.code AS program_code
           FROM admission_enquiry ae
           LEFT JOIN program pr ON pr.id = ae.program_id
           ORDER BY ae.id DESC LIMIT 100`
        );
        contentHtml = `<table border="1" cellspacing="0" cellpadding="6" width="100%">
          <thead><tr><th>Applicant</th><th>Phone</th><th>Email</th><th>Programme</th><th>Source</th><th>Stage</th><th>Status</th></tr></thead>
          <tbody>${leadsRes.rows
            .map(
              (l: any) =>
                `<tr><td>${l.applicant_name}</td><td>${l.phone || ''}</td><td>${l.email || ''}</td><td>${l.program_code || ''}</td><td>${l.source || ''}</td><td>${l.stage}</td><td>${l.status}</td></tr>`
            )
            .join('')}</tbody>
        </table>`;
      }

      const replaceVars = (html: string) =>
        (html || '')
          .replace(/\{\{institute_name\}\}/g, inst.name || '')
          .replace(/\{\{institute_code\}\}/g, inst.institute_code || inst.code || '')
          .replace(/\{\{applicant_name\}\}/g, applicantName)
          .replace(/\{\{program_name\}\}/g, programName)
          .replace(/\{\{valid_until\}\}/g, validUntil)
          .replace(/\{\{report_title\}\}/g, reportTitle)
          .replace(/\{\{generated_at\}\}/g, generatedAt)
          .replace(/\{\{content_html\}\}/g, contentHtml);

      const renderedHtml = [
        replaceVars(template.layout?.header_html || ''),
        replaceVars(template.body_html || '<div><h2>{{report_title}}</h2>{{content_html}}</div>'),
        replaceVars(template.layout?.footer_html || ''),
      ].join('\n');

      const pdfBuffer = this.core.buildValidPdfBuffer(renderedHtml, template.orientation || 'portrait');
      const { jobId, fileId } = await this.core.recordExportJobInTx(
        query,
        `admission_crm_${reportCode}`,
        'pdf',
        { ...(dto.filters || {}), templateId: template.id, offerId: dto.offer_id || null },
        pdfBuffer,
        user?.userId
      );

      if (reportCode === 'offer_letter' && dto.offer_id) {
        await query(`UPDATE admission_offer SET letter_file_id = $1 WHERE id = $2`, [
          Number(fileId),
          Number(dto.offer_id),
        ]);
      }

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
    });
  }
}
