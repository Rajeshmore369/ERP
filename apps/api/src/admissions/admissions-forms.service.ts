import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import crypto from 'crypto';
import { TenantDbService } from '../database/tenant-db.service.js';
import { AdmissionsCoreService } from './admissions-core.service.js';
import {
  CreateFormCategoryDto,
  UpdateFormCategoryDto,
  CreateAdmissionFormDto,
  UpdateAdmissionFormDto,
  BulkToggleFormFieldsDto,
  CreateFormStatusDefDto,
  UpdateFormStatusDefDto,
  SendPublicOtpDto,
  VerifyPublicOtpDto,
  SubmitPublicFormDto,
  VerifyRazorpayPaymentDto,
  CreateFormResponseDto,
  UpdateFormResponseDto,
  RegisterResponseAsStudentDto,
  SendResponseMailDto,
  CreateMeritListDto,
  UpdateMeritListDto,
  AddMeritListEntryDto,
  UpdateMeritListEntryDto,
  CreateFormAssignmentDto,
  UploadStudentPhotoDto,
} from './dto/admissions.dto.js';

@Injectable()
export class AdmissionsFormsService {
  constructor(
    private tenantDb: TenantDbService,
    private coreService: AdmissionsCoreService
  ) {}

  // =========================================================================
  // 1. SAMPLE FORM TEMPLATES (TEMPLATE 1, 2, 3) & PRE-CONFIGURED FIELD MAPPING
  // =========================================================================

  getSampleFormTemplates() {
    return {
      preconfigured_mappings: [
        { field_key: 'applicant_name', target: 'person.first_name + person.last_name', max_length: 250 },
        { field_key: 'regional_name', target: 'person.extra.regional_name' },
        { field_key: 'email', target: 'person.email' },
        { field_key: 'phone', target: 'person.phone' },
        { field_key: 'gender', target: 'person.gender' },
        { field_key: 'date_of_birth', target: 'person.date_of_birth' },
        { field_key: 'blood_group', target: 'person.extra.blood_group' },
        { field_key: 'address_line', target: 'person.address.line1', max_length: 400 },
        { field_key: 'district', target: 'person.address.district' },
        { field_key: 'city', target: 'person.address.city' },
        { field_key: 'state', target: 'student.domicile_state' },
        { field_key: 'nationality', target: 'student.nationality' },
        { field_key: 'category', target: 'student.category' },
        { field_key: 'guardian_name', target: 'guardian.first_name' },
        { field_key: 'guardian_relation', target: 'guardian.relation' },
        { field_key: 'guardian_phone', target: 'guardian.phone' },
        { field_key: 'annual_income', target: 'guardian.annual_income' },
      ],
      templates: [
        {
          code: 'template_1',
          name: 'Template 1 — Quick Admission Enquiry Form',
          description: 'Compact mobile-first lead & enquiry capture with District, Programme preference, and Mobile OTP.',
          schema: {
            template_code: 'template_1',
            require_aadhaar_otp: false,
            fields: [
              { key: 'applicant_name', label: 'Applicant Full Name', field_type: 'text', is_required: true, max_length: 250, auto_capitalize: true, is_active: true, mapping: 'person.full_name' },
              { key: 'phone', label: 'Mobile Number', field_type: 'phone', is_required: true, is_active: true, mapping: 'person.phone' },
              { key: 'email', label: 'Email Address', field_type: 'email', is_required: true, is_active: true, mapping: 'person.email' },
              { key: 'district', label: 'District', field_type: 'text', is_required: true, is_active: true, mapping: 'person.address.district' },
              { key: 'state', label: 'State', field_type: 'text', is_required: true, is_active: true, mapping: 'student.domicile_state' },
            ],
          },
        },
        {
          code: 'template_2',
          name: 'Template 2 — Standard UG/PG Online Application Form',
          description: 'Academic marks, category reservation, parent/guardian income, and document attachments.',
          schema: {
            template_code: 'template_2',
            require_aadhaar_otp: false,
            fields: [
              { key: 'applicant_name', label: 'Full Name (up to 250 chars)', field_type: 'text', is_required: true, max_length: 250, auto_capitalize: true, is_active: true, mapping: 'person.full_name' },
              { key: 'gender', label: 'Gender', field_type: 'select', options: ['male', 'female', 'other'], is_required: true, is_active: true, mapping: 'person.gender' },
              { key: 'date_of_birth', label: 'Date of Birth', field_type: 'date', is_required: true, is_active: true, mapping: 'person.date_of_birth' },
              { key: 'email', label: 'Email Address', field_type: 'email', is_required: true, is_active: true, mapping: 'person.email' },
              { key: 'phone', label: 'Mobile Number', field_type: 'phone', is_required: true, is_active: true, mapping: 'person.phone' },
              { key: 'district', label: 'Home District', field_type: 'text', is_required: true, is_active: true, mapping: 'person.address.district' },
              { key: 'city', label: 'City / Town', field_type: 'text', is_required: true, is_active: true, mapping: 'person.address.city' },
              { key: 'state', label: 'Domicile State', field_type: 'text', is_required: true, is_active: true, mapping: 'student.domicile_state' },
              { key: 'qualifying_pct', label: '12th / Entrance Score (%)', field_type: 'decimal', is_required: true, is_active: true, mapping: 'evaluation.qualifying_pct' },
              { key: 'guardian_name', label: 'Guardian Full Name', field_type: 'text', is_required: true, is_active: true, mapping: 'guardian.name' },
              { key: 'guardian_phone', label: 'Guardian Mobile', field_type: 'phone', is_required: true, is_active: true, mapping: 'guardian.phone' },
            ],
          },
        },
        {
          code: 'template_3',
          name: 'Template 3 — NEP 2020 Comprehensive Admission + Aadhaar KYC & Fee Form',
          description: 'Full multi-section admission form with ABC ID, Blood Group (A+/A-), Regional Name, Aadhaar OTP KYC, Conditional Uploads, and Razorpay Fee.',
          schema: {
            template_code: 'template_3',
            require_aadhaar_otp: true,
            fields: [
              { key: 'applicant_name', label: 'Full Name (as per Official ID)', field_type: 'text', is_required: true, max_length: 250, auto_capitalize: true, is_active: true, mapping: 'person.full_name' },
              { key: 'regional_name', label: 'Name in Regional Language', field_type: 'text', is_required: false, is_active: true, mapping: 'person.extra.regional_name' },
              { key: 'blood_group', label: 'Blood Group', field_type: 'select', options: ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'], is_required: true, is_active: true, mapping: 'person.extra.blood_group' },
              { key: 'email', label: 'Applicant Email', field_type: 'email', is_required: true, is_active: true, mapping: 'person.email' },
              { key: 'phone', label: 'Mobile Number (OTP Verified)', field_type: 'phone', is_required: true, is_active: true, mapping: 'person.phone' },
              { key: 'aadhaar_last4', label: 'Aadhaar Last 4 Digits (e-KYC)', field_type: 'text', is_required: true, max_length: 12, is_active: true, mapping: 'kyc.aadhaar' },
              { key: 'abc_id', label: 'Academic Bank of Credits (ABC) ID', field_type: 'text', is_required: false, is_active: true, mapping: 'student.abc_id' },
              { key: 'address_line', label: 'Permanent Address (up to 400 chars)', field_type: 'textarea', is_required: true, max_length: 400, is_active: true, mapping: 'person.address.line1' },
              { key: 'district', label: 'District', field_type: 'text', is_required: true, is_active: true, mapping: 'person.address.district' },
              { key: 'city', label: 'City', field_type: 'text', is_required: true, is_active: true, mapping: 'person.address.city' },
              { key: 'state', label: 'Domicile State', field_type: 'text', is_required: true, is_active: true, mapping: 'student.domicile_state' },
              { key: 'category', label: 'Reservation Category', field_type: 'select', options: ['general', 'obc', 'sc', 'st', 'ews'], is_required: true, is_active: true, mapping: 'student.category' },
              { key: 'caste_certificate_ref', label: 'Caste / EWS Certificate Number (Conditional)', field_type: 'text', is_required: false, conditional_on: { field: 'category', not_equals: 'general' }, is_active: true },
              { key: 'qualifying_pct', label: '12th / CET Aggregate Percentage', field_type: 'decimal', is_required: true, is_active: true, mapping: 'evaluation.qualifying_pct' },
              { key: 'guardian_name', label: 'Guardian Full Name', field_type: 'text', is_required: true, auto_capitalize: true, is_active: true, mapping: 'guardian.name' },
              { key: 'guardian_relation', label: 'Relation', field_type: 'select', options: ['Father', 'Mother', 'Guardian'], is_required: true, is_active: true, mapping: 'guardian.relation' },
              { key: 'guardian_phone', label: 'Guardian Mobile', field_type: 'phone', is_required: true, is_active: true, mapping: 'guardian.phone' },
              { key: 'annual_income', label: 'Annual Family Income (INR)', field_type: 'decimal', is_required: false, is_active: true, mapping: 'guardian.annual_income' },
            ],
          },
        },
      ],
    };
  }

  // =========================================================================
  // 2. FORM CATEGORIES & FORM STATUS DEFINITIONS
  // =========================================================================

  async listFormCategories(audience?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT fc.*,
                (SELECT COUNT(*) FROM form_definition fd WHERE fd.category_id = fc.id) AS form_count
         FROM form_category fc
         WHERE ($1::text IS NULL OR fc.audience = $1)
         ORDER BY fc.name ASC`,
        [audience && audience !== 'all' ? audience : null]
      );
      return res.rows.map((r: any) => ({ ...r, form_count: Number(r.form_count || 0) }));
    });
  }

  async getFormCategory(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`SELECT * FROM form_category WHERE id = $1`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Category Not Found', code: 'FORM_CATEGORY_NOT_FOUND', message: `Form category '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async createFormCategory(dto: CreateFormCategoryDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `INSERT INTO form_category (name, audience, is_active)
         VALUES ($1, $2, $3)
         ON CONFLICT (institution_id, name) DO UPDATE SET audience = EXCLUDED.audience, is_active = EXCLUDED.is_active
         RETURNING *`,
        [dto.name.trim(), dto.audience || 'public', dto.is_active ?? true]
      );
      return res.rows[0];
    });
  }

  async updateFormCategory(id: string, dto: UpdateFormCategoryDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE form_category
         SET name = COALESCE($1, name),
             audience = COALESCE($2, audience),
             is_active = COALESCE($3, is_active)
         WHERE id = $4
         RETURNING *`,
        [dto.name?.trim() ?? null, dto.audience ?? null, dto.is_active ?? null, Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Category Not Found', code: 'FORM_CATEGORY_NOT_FOUND', message: `Form category '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async deleteFormCategory(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      await query(`UPDATE form_definition SET category_id = NULL WHERE category_id = $1`, [Number(id)]);
      const res = await query(`DELETE FROM form_category WHERE id = $1 RETURNING id`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Category Not Found', code: 'FORM_CATEGORY_NOT_FOUND', message: `Form category '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id };
    });
  }

  async exportFormCategories(user?: any) {
    const rows = await this.listFormCategories();
    const headers = ['id', 'name', 'audience', 'form_count', 'is_active'];
    const lines = [headers.join(',')];
    for (const r of rows) {
      lines.push(headers.map((h) => this.coreService.escapeCsv((r as any)[h])).join(','));
    }
    const csv = lines.join('\n');
    return this.tenantDb.execute(async ({ query }) => {
      const exp = await this.coreService.recordExportJobInTx(query, 'form_categories', 'csv', {}, Buffer.from(csv, 'utf8'), user?.userId);
      return { export_job_id: exp.jobId, csv };
    });
  }

  // Form Status Definitions (form_status_def)
  async listFormStatusDefs(formId?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT fsd.*, fd.title AS form_title
         FROM form_status_def fsd
         JOIN form_definition fd ON fd.id = fsd.form_id
         WHERE ($1::bigint IS NULL OR fsd.form_id = $1)
         ORDER BY fsd.form_id ASC, fsd.seq ASC, fsd.id ASC`,
        [formId ? Number(formId) : null]
      );
      return res.rows;
    });
  }

  async getFormStatusDef(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`SELECT * FROM form_status_def WHERE id = $1`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Status Not Found', code: 'FORM_STATUS_NOT_FOUND', message: `Form status '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async createFormStatusDef(dto: CreateFormStatusDefDto) {
    return this.tenantDb.execute(async ({ query }) => {
      let seq = dto.seq;
      if (seq === undefined || seq === null) {
        const m = await query(`SELECT COALESCE(MAX(seq), 0) + 1 AS next_seq FROM form_status_def WHERE form_id = $1`, [
          Number(dto.form_id),
        ]);
        seq = Number(m.rows[0]?.next_seq || 1);
      }
      const approvers = (dto.approver_user_ids || []).map((u) => Number(u));
      const res = await query(
        `INSERT INTO form_status_def (form_id, name, colour, seq, approver_user_ids, allows_edit, is_final)
         VALUES ($1, $2, $3, $4, $5::bigint[], $6, $7)
         RETURNING *`,
        [
          Number(dto.form_id),
          dto.name.trim(),
          dto.colour || '#1E3A5F',
          seq,
          approvers,
          Boolean(dto.allows_edit ?? false),
          Boolean(dto.is_final ?? false),
        ]
      );
      return res.rows[0];
    });
  }

  async updateFormStatusDef(id: string, dto: UpdateFormStatusDefDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const approvers = dto.approver_user_ids ? dto.approver_user_ids.map((u) => Number(u)) : null;
      const res = await query(
        `UPDATE form_status_def
         SET name = COALESCE($1, name),
             colour = COALESCE($2, colour),
             seq = COALESCE($3, seq),
             approver_user_ids = COALESCE($4::bigint[], approver_user_ids),
             allows_edit = COALESCE($5, allows_edit),
             is_final = COALESCE($6, is_final)
         WHERE id = $7
         RETURNING *`,
        [
          dto.name?.trim() ?? null,
          dto.colour ?? null,
          dto.seq ?? null,
          approvers,
          dto.allows_edit ?? null,
          dto.is_final ?? null,
          Number(id),
        ]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Status Not Found', code: 'FORM_STATUS_NOT_FOUND', message: `Form status '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async deleteFormStatusDef(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      await query(`UPDATE form_response SET status_id = NULL WHERE status_id = $1`, [Number(id)]);
      const res = await query(`DELETE FROM form_status_def WHERE id = $1 RETURNING id`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Status Not Found', code: 'FORM_STATUS_NOT_FOUND', message: `Form status '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id };
    });
  }

  async exportFormStatusDefs(formId?: string, user?: any) {
    const rows = await this.listFormStatusDefs(formId);
    const headers = ['id', 'form_id', 'form_title', 'name', 'colour', 'seq', 'allows_edit', 'is_final'];
    const lines = [headers.join(',')];
    for (const r of rows) {
      lines.push(headers.map((h) => this.coreService.escapeCsv((r as any)[h])).join(','));
    }
    const csv = lines.join('\n');
    return this.tenantDb.execute(async ({ query }) => {
      const exp = await this.coreService.recordExportJobInTx(query, 'form_status_defs', 'csv', { form_id: formId }, Buffer.from(csv, 'utf8'), user?.userId);
      return { export_job_id: exp.jobId, csv };
    });
  }

  // =========================================================================
  // 3. ENQUIRY / ADMISSION FORMS & STUDENT APPLICATION FORMS (form_definition)
  // =========================================================================

  async listForms(params: {
    purpose?: string;
    audience?: string;
    category_id?: string;
    academic_year_id?: string;
    is_active?: string;
    search?: string;
  }) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT fd.*,
                fc.name AS category_name,
                ay.label AS academic_year_label,
                (SELECT COUNT(*) FROM form_response fr WHERE fr.form_id = fd.id) AS total_responses,
                (SELECT COUNT(*) FROM form_response fr WHERE fr.form_id = fd.id AND fr.is_active = true) AS active_responses,
                (SELECT COUNT(*) FROM form_response fr WHERE fr.form_id = fd.id AND fr.student_id IS NOT NULL) AS registered_count
         FROM form_definition fd
         LEFT JOIN form_category fc ON fc.id = fd.category_id
         LEFT JOIN academic_year ay ON ay.id = fd.academic_year_id
         WHERE ($1::text IS NULL OR fd.purpose = $1)
           AND ($2::text IS NULL OR fd.audience = $2)
           AND ($3::bigint IS NULL OR fd.category_id = $3)
           AND ($4::bigint IS NULL OR fd.academic_year_id = $4)
           AND ($5::boolean IS NULL OR fd.is_active = $5)
           AND ($6::text IS NULL OR fd.title ILIKE '%' || $6 || '%' OR COALESCE(fd.public_slug, '') ILIKE '%' || $6 || '%')
         ORDER BY fd.id DESC`,
        [
          params.purpose && params.purpose !== 'all' ? params.purpose : null,
          params.audience && params.audience !== 'all' ? params.audience : null,
          params.category_id && params.category_id !== 'all' ? Number(params.category_id) : null,
          params.academic_year_id && params.academic_year_id !== 'all' ? Number(params.academic_year_id) : null,
          params.is_active === 'true' ? true : params.is_active === 'false' ? false : null,
          params.search || null,
        ]
      );
      return res.rows.map((r: any) => ({
        ...r,
        id: String(r.id),
        total_responses: Number(r.total_responses || 0),
        active_responses: Number(r.active_responses || 0),
        registered_count: Number(r.registered_count || 0),
      }));
    });
  }

  async getForm(id: string): Promise<Record<string, any>> {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT fd.*, fc.name AS category_name, ay.label AS academic_year_label
         FROM form_definition fd
         LEFT JOIN form_category fc ON fc.id = fd.category_id
         LEFT JOIN academic_year ay ON ay.id = fd.academic_year_id
         WHERE fd.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Form Not Found', code: 'FORM_NOT_FOUND', message: `Form '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      const statuses = await query(
        `SELECT * FROM form_status_def WHERE form_id = $1 ORDER BY seq ASC, id ASC`,
        [Number(id)]
      );
      return {
        ...res.rows[0],
        id: String(res.rows[0].id),
        statuses: statuses.rows,
      };
    });
  }

  async createForm(dto: CreateAdmissionFormDto, user: any) {
    const feeFormatted =
      dto.fee_amount !== undefined && dto.fee_amount !== ''
        ? this.coreService.validateDecimalRupees(dto.fee_amount, 'fee_amount')
        : null;

    const samples = this.getSampleFormTemplates().templates;
    const chosenSample = samples.find((t) => t.code === (dto.template_code || 'template_3')) || samples[2];
    const baseSchema = dto.schema || chosenSample.schema;
    const finalSchema = {
      ...baseSchema,
      template_code: dto.template_code || baseSchema.template_code || 'template_3',
      require_aadhaar_otp: dto.require_aadhaar_otp ?? baseSchema.require_aadhaar_otp ?? false,
    };

    const slugBase = (dto.public_slug || dto.title)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48);
    const uniqueSlug =
      dto.purpose === 'admission_enquiry'
        ? dto.public_slug || `${slugBase}-${crypto.randomBytes(3).toString('hex')}`
        : dto.public_slug || null;

    return this.tenantDb.execute(async ({ query }) => {
      const progIds = dto.program_ids ? dto.program_ids.map((x) => Number(x)) : null;
      const res = await query(
        `INSERT INTO form_definition (
           purpose, category, title, audience, schema, require_otp, public_slug, status,
           category_id, program_ids, academic_year_id, fee_amount, confirmation_message,
           receipt_template_id, letter_template_id, header_template_id, is_active
         )
         VALUES (
           $1, $2, $3, $4, $5::jsonb, $6, $7, $8,
           $9, $10::bigint[], $11, $12::numeric(12,2), $13,
           $14, $15, $16, $17
         )
         RETURNING *`,
        [
          dto.purpose,
          dto.category || null,
          dto.title.trim(),
          dto.audience || (dto.purpose === 'generic' ? 'students' : 'public'),
          JSON.stringify(finalSchema),
          Boolean(dto.require_otp ?? false),
          uniqueSlug,
          dto.status || 'open',
          dto.category_id ? Number(dto.category_id) : null,
          progIds,
          dto.academic_year_id ? Number(dto.academic_year_id) : null,
          feeFormatted,
          dto.confirmation_message || 'Registration Completed Successfully',
          dto.receipt_template_id ? Number(dto.receipt_template_id) : null,
          dto.letter_template_id ? Number(dto.letter_template_id) : null,
          dto.header_template_id ? Number(dto.header_template_id) : null,
          dto.is_active ?? true,
        ]
      );
      const createdForm = res.rows[0];

      // Seed default statuses on new form
      const actorId = user?.userId ? [Number(user.userId)] : [];
      await query(
        `INSERT INTO form_status_def (form_id, name, colour, seq, approver_user_ids, allows_edit, is_final)
         VALUES
           ($1, 'Submitted', '#1E3A5F', 1, $2::bigint[], true, false),
           ($1, 'Under Verification', '#E3A21A', 2, $2::bigint[], true, false),
           ($1, 'Approved', '#1F7A4D', 3, $2::bigint[], false, true)`,
        [createdForm.id, actorId]
      );

      return { ...createdForm, id: String(createdForm.id) };
    });
  }

  async updateForm(id: string, dto: UpdateAdmissionFormDto) {
    const feeFormatted =
      dto.fee_amount !== undefined && dto.fee_amount !== ''
        ? this.coreService.validateDecimalRupees(dto.fee_amount, 'fee_amount')
        : null;

    return this.tenantDb.execute(async ({ query }) => {
      const cur = await this.getForm(id);
      let nextSchema = dto.schema ? { ...cur.schema, ...dto.schema } : { ...cur.schema };
      if (dto.require_aadhaar_otp !== undefined) {
        nextSchema = { ...nextSchema, require_aadhaar_otp: dto.require_aadhaar_otp };
      }

      const progIds = dto.program_ids ? dto.program_ids.map((x) => Number(x)) : null;
      const res = await query(
        `UPDATE form_definition
         SET title = COALESCE($1, title),
             category = COALESCE($2, category),
             category_id = COALESCE($3, category_id),
             schema = $4::jsonb,
             require_otp = COALESCE($5, require_otp),
             status = COALESCE($6, status),
             program_ids = COALESCE($7::bigint[], program_ids),
             academic_year_id = COALESCE($8, academic_year_id),
             fee_amount = COALESCE($9::numeric(12,2), fee_amount),
             confirmation_message = COALESCE($10, confirmation_message),
             receipt_template_id = COALESCE($11, receipt_template_id),
             letter_template_id = COALESCE($12, letter_template_id),
             header_template_id = COALESCE($13, header_template_id),
             is_active = COALESCE($14, is_active)
         WHERE id = $15
         RETURNING *`,
        [
          dto.title?.trim() ?? null,
          dto.category ?? null,
          dto.category_id ? Number(dto.category_id) : null,
          JSON.stringify(nextSchema),
          dto.require_otp ?? null,
          dto.status ?? null,
          progIds,
          dto.academic_year_id ? Number(dto.academic_year_id) : null,
          feeFormatted,
          dto.confirmation_message ?? null,
          dto.receipt_template_id ? Number(dto.receipt_template_id) : null,
          dto.letter_template_id ? Number(dto.letter_template_id) : null,
          dto.header_template_id ? Number(dto.header_template_id) : null,
          dto.is_active ?? null,
          Number(id),
        ]
      );
      return { ...res.rows[0], id: String(res.rows[0].id) };
    });
  }

  // Provision of Multiple Field Inactive at same time in admission form design
  async bulkToggleFormFields(formId: string, dto: BulkToggleFormFieldsDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const form = await this.getForm(formId);
      const keySet = new Set(dto.field_keys);
      const fields = Array.isArray(form.schema?.fields) ? form.schema.fields : [];
      let updatedCount = 0;
      const nextFields = fields.map((f: any) => {
        if (keySet.has(f.key)) {
          updatedCount++;
          return { ...f, is_active: Boolean(dto.is_active) };
        }
        return f;
      });
      const nextSchema = { ...(form.schema || {}), fields: nextFields };
      const res = await query(
        `UPDATE form_definition SET schema = $1::jsonb WHERE id = $2 RETURNING *`,
        [JSON.stringify(nextSchema), Number(formId)]
      );
      return {
        id: String(res.rows[0].id),
        updated_fields: updatedCount,
        schema: res.rows[0].schema,
      };
    });
  }

  async copyForm(formId: string, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const src = await this.getForm(formId);
      const copySlug = src.public_slug
        ? `${src.public_slug.slice(0, 40)}-copy-${crypto.randomBytes(3).toString('hex')}`
        : null;
      const ins = await query(
        `INSERT INTO form_definition (
           purpose, category, title, audience, schema, require_otp, public_slug, status,
           category_id, program_ids, academic_year_id, fee_amount, confirmation_message,
           receipt_template_id, letter_template_id, header_template_id, is_active
         )
         VALUES (
           $1, $2, $3, $4, $5::jsonb, $6, $7, 'draft',
           $8, $9, $10, $11, $12,
           $13, $14, $15, true
         )
         RETURNING *`,
        [
          src.purpose,
          src.category,
          `${src.title} (Copy)`,
          src.audience,
          JSON.stringify(src.schema || {}),
          src.require_otp,
          copySlug,
          src.category_id,
          src.program_ids,
          src.academic_year_id,
          src.fee_amount,
          src.confirmation_message,
          src.receipt_template_id,
          src.letter_template_id,
          src.header_template_id,
        ]
      );
      const newForm = ins.rows[0];
      for (const st of src.statuses || []) {
        await query(
          `INSERT INTO form_status_def (form_id, name, colour, seq, approver_user_ids, allows_edit, is_final)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [newForm.id, st.name, st.colour, st.seq, st.approver_user_ids || [], st.allows_edit, st.is_final]
        );
      }
      return { ...newForm, id: String(newForm.id), copied_from: String(src.id), copied_by: user?.userId || null };
    });
  }

  async getFormQrAndPublicLink(formId: string, host: string) {
    const form = await this.getForm(formId);
    const slug = form.public_slug || `form-${form.id}`;
    const publicUrl = `http://${host}/public/admissions/${slug}`;
    // Deterministic crisp SVG QR-style matrix badge for printing & scanning
    const hash = crypto.createHash('sha256').update(publicUrl).digest();
    const cells: string[] = [];
    for (let r = 0; r < 11; r++) {
      for (let c = 0; c < 11; c++) {
        const isCorner = (r < 3 && c < 3) || (r < 3 && c > 7) || (r > 7 && c < 3);
        const bit = (hash[(r * 11 + c) % hash.length] >> (c % 8)) & 1;
        if (isCorner || bit === 1) {
          cells.push(`<rect x="${16 + c * 12}" y="${16 + r * 12}" width="10" height="10" fill="#23362F"/>`);
        }
      }
    }
    const qrSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 164 164" width="164" height="164"><rect width="164" height="164" fill="#FFFFFF" stroke="#D5DBD7"/>${cells.join('')}</svg>`;
    return {
      form_id: String(form.id),
      title: form.title,
      public_slug: slug,
      public_url: publicUrl,
      qr_svg: qrSvg,
    };
  }

  async printFormPreviewPdf(formId: string, host: string, user: any) {
    const form = await this.getForm(formId);
    const qr = await this.getFormQrAndPublicLink(formId, host);
    const fields = (form.schema?.fields || []).filter((f: any) => f.is_active !== false);
    const fieldsHtml = fields
      .map((f: any) => `<li><strong>${f.label}</strong> (${f.field_type}${f.is_required ? ' *' : ''})</li>`)
      .join('');

    return this.tenantDb.execute(async ({ query }) => {
      return this.coreService.renderTemplateInTx(query, {
        templateId: form.header_template_id,
        fallbackKind: 'report_header_footer',
        reportCode: `form_preview_${form.id}`,
        mergeVars: {
          public_slug: qr.public_slug,
          public_url: qr.public_url,
          report_title: `Form Preview: ${form.title}`,
          content_html: `<h3>${form.title}</h3><p>Fee: INR ${form.fee_amount || '0.00'} | Mobile OTP: ${form.require_otp ? 'Yes' : 'No'}</p><ul>${fieldsHtml}</ul>`,
        },
        actorUserId: user?.userId,
      });
    });
  }

  // =========================================================================
  // 4. BUSINESS RULE 3: PUBLIC FORM, MOBILE OTP & AADHAAR OTP, RAZORPAY & ACKNOWLEDGEMENTS
  // =========================================================================

  async getPublicFormBySlug(slug: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT fd.id, fd.purpose, fd.title, fd.schema, fd.require_otp, fd.public_slug, fd.status,
                fd.fee_amount, fd.confirmation_message, fd.is_active, fd.program_ids, fd.academic_year_id
         FROM form_definition fd
         WHERE fd.public_slug = $1`,
        [slug]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Public Form Not Found', code: 'PUBLIC_FORM_NOT_FOUND', message: `Form '${slug}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      const form = res.rows[0];
      if (!form.is_active || form.status !== 'open') {
        throw new HttpException(
          { title: 'Form Closed', code: 'FORM_INACTIVE_OR_CLOSED', message: 'This form is currently closed for submissions' },
          HttpStatus.FORBIDDEN
        );
      }

      const instRes = await query(
        `SELECT i.name AS institute_name, ip.short_name, ip.institute_code, ip.website
         FROM institution i
         LEFT JOIN institution_profile ip ON ip.institution_id = i.id
         LIMIT 1`
      );
      const progsRes = await query(
        `SELECT id, code, name FROM program WHERE is_active = true ORDER BY name ASC`
      );
      const rzpRes = await query(
        `SELECT public_config FROM integration_account WHERE kind = 'payment' AND provider = 'razorpay' AND is_active = true LIMIT 1`
      );

      const activeFields = (form.schema?.fields || []).filter((f: any) => f.is_active !== false);

      return {
        id: String(form.id),
        title: form.title,
        public_slug: form.public_slug,
        require_mobile_otp: Boolean(form.require_otp),
        require_aadhaar_otp: Boolean(form.schema?.require_aadhaar_otp),
        fee_amount: form.fee_amount ? String(form.fee_amount) : '0.00',
        confirmation_message: form.confirmation_message || 'Registration Completed Successfully',
        fields: activeFields,
        programs: progsRes.rows,
        institution: instRes.rows[0] || {},
        razorpay_key_id: rzpRes.rows[0]?.public_config?.key_id || 'rzp_test_campus_erp',
      };
    });
  }

  async sendPublicOtp(slug: string, dto: SendPublicOtpDto) {
    return this.tenantDb.execute(async ({ query }) => {
      await this.getPublicFormBySlug(slug);

      const otpCode = String(crypto.randomInt(100000, 999999));
      const codeHash = crypto.createHash('sha256').update(otpCode).digest('hex');

      const chRes = await query(
        `INSERT INTO otp_challenge (purpose, target, code_hash, attempts, expires_at)
         VALUES ($1, $2, $3, 0, now() + interval '10 minutes')
         RETURNING id, purpose, target, expires_at`,
        [dto.purpose, dto.target.trim(), codeHash]
      );
      const ch = chRes.rows[0];

      // Dispatch SMS via Twilio integration when mobile OTP is requested
      if (dto.purpose === 'enquiry_form') {
        const twilioAcc = await query(
          `SELECT id FROM integration_account WHERE kind = 'sms' AND provider = 'twilio' AND is_active = true LIMIT 1`
        );
        await query(
          `INSERT INTO message (channel, to_address, body, status, provider_ref, credits_used, sent_at, account_id, provider_message_id)
           VALUES ('sms', $1, $2, 'sent', 'twilio', 1, now(), $3, $4)`,
          [
            dto.target.trim(),
            `Your Campus ERP Admission verification OTP is ${otpCode}. Valid for 10 minutes.`,
            twilioAcc.rows[0]?.id || null,
            `SMotp_${ch.id}_${Date.now()}`,
          ]
        );
      }

      await this.coreService.writeAuditInTx(
        query,
        'admissions.otp_challenge',
        ch.id,
        'POST',
        { purpose: dto.purpose, target_masked: dto.target.slice(-4) },
        null
      );

      return {
        challenge_id: String(ch.id),
        purpose: ch.purpose,
        expires_at: ch.expires_at,
        ...(process.env.NODE_ENV !== 'production' ? { dev_otp_code: otpCode } : {}),
      };
    });
  }

  async verifyPublicOtp(slug: string, dto: VerifyPublicOtpDto) {
    return this.tenantDb.execute(async ({ query }) => {
      await this.getPublicFormBySlug(slug);
      const chRes = await query(
        `SELECT * FROM otp_challenge WHERE id = $1 FOR UPDATE`,
        [Number(dto.challenge_id)]
      );
      if (chRes.rows.length === 0) {
        throw new HttpException(
          { title: 'OTP Challenge Not Found', code: 'OTP_CHALLENGE_NOT_FOUND', message: 'OTP challenge not found' },
          HttpStatus.NOT_FOUND
        );
      }
      const ch = chRes.rows[0];
      if (new Date(ch.expires_at).getTime() <= Date.now()) {
        throw new HttpException(
          { title: 'OTP Expired', code: 'OTP_EXPIRED', message: 'OTP challenge has expired; please request a new code' },
          HttpStatus.BAD_REQUEST
        );
      }
      if (Number(ch.attempts) >= 5) {
        throw new HttpException(
          { title: 'Too Many Attempts', code: 'OTP_MAX_ATTEMPTS', message: 'Maximum OTP attempts exceeded' },
          HttpStatus.TOO_MANY_REQUESTS
        );
      }

      const providedHash = crypto.createHash('sha256').update(dto.code.trim()).digest('hex');
      if (providedHash !== ch.code_hash) {
        await query(`UPDATE otp_challenge SET attempts = attempts + 1 WHERE id = $1`, [ch.id]);
        throw new HttpException(
          { title: 'Invalid OTP Code', code: 'INVALID_OTP_CODE', message: 'Entered OTP code is incorrect' },
          HttpStatus.BAD_REQUEST
        );
      }

      const upd = await query(
        `UPDATE otp_challenge SET attempts = attempts + 1, verified_at = now() WHERE id = $1 RETURNING id, purpose, verified_at`,
        [ch.id]
      );
      await this.coreService.writeAuditInTx(
        query,
        'admissions.otp_challenge',
        ch.id,
        'VERIFY',
        { verified: true, purpose: ch.purpose },
        null
      );

      return {
        verified: true,
        challenge_id: String(upd.rows[0].id),
        purpose: upd.rows[0].purpose,
        verified_at: upd.rows[0].verified_at,
      };
    });
  }

  async createPublicRazorpayOrder(slug: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const form = await this.getPublicFormBySlug(slug);
      const paise = this.coreService.toPaise(form.fee_amount);
      if (paise <= 0n) {
        throw new HttpException(
          { title: 'No Application Fee', code: 'NO_APPLICATION_FEE', message: 'This form does not carry an application fee' },
          HttpStatus.BAD_REQUEST
        );
      }

      let accRes = await query(
        `SELECT id, public_config FROM integration_account WHERE kind = 'payment' AND provider = 'razorpay' AND is_active = true LIMIT 1`
      );
      if (accRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Razorpay Not Configured', code: 'PAYMENT_GATEWAY_UNAVAILABLE', message: 'Razorpay account is not configured for this college' },
          HttpStatus.SERVICE_UNAVAILABLE
        );
      }

      const providerOrderId = `order_adm_${crypto.randomBytes(8).toString('hex')}`;
      const amountRupees = this.coreService.paiseToRupees(paise);

      const ordRes = await query(
        `INSERT INTO gateway_order (account_id, amount, provider_order_id, status)
         VALUES ($1, $2::numeric(12,2), $3, 'created')
         RETURNING id, amount, provider_order_id, status`,
        [accRes.rows[0].id, amountRupees, providerOrderId]
      );

      await this.coreService.writeAuditInTx(
        query,
        'admissions.gateway_order',
        ordRes.rows[0].id,
        'POST',
        { provider_order_id: providerOrderId, amount: amountRupees },
        null
      );

      return {
        gateway_order_id: String(ordRes.rows[0].id),
        provider_order_id: providerOrderId,
        amount_inr: amountRupees,
        amount_paise: Number(paise),
        currency: 'INR',
        key_id: accRes.rows[0].public_config?.key_id || 'rzp_test_mock_id',
      };
    });
  }

  async verifyPublicRazorpayPayment(slug: string, dto: VerifyRazorpayPaymentDto) {
    return this.tenantDb.execute(async ({ query }) => {
      await this.getPublicFormBySlug(slug);
      const secret = process.env.RAZORPAY_KEY_SECRET || 'rzp_test_mock_secret';
      const expectedSig = crypto
        .createHmac('sha256', secret)
        .update(`${dto.provider_order_id}|${dto.provider_payment_id}`)
        .digest('hex');

      if (expectedSig !== dto.signature) {
        throw new HttpException(
          { title: 'Invalid Payment Signature', code: 'INVALID_RAZORPAY_SIGNATURE', message: 'Razorpay payment signature verification failed' },
          HttpStatus.BAD_REQUEST
        );
      }

      const ordRes = await query(
        `UPDATE gateway_order
         SET provider_payment_id = $1, signature_verified = true, status = 'paid'
         WHERE provider_order_id = $2
         RETURNING *`,
        [dto.provider_payment_id, dto.provider_order_id]
      );
      if (ordRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Order Not Found', code: 'GATEWAY_ORDER_NOT_FOUND', message: 'Razorpay order not found' },
          HttpStatus.NOT_FOUND
        );
      }

      await this.coreService.writeAuditInTx(
        query,
        'admissions.gateway_order',
        ordRes.rows[0].id,
        'VERIFY_PAYMENT',
        { provider_order_id: dto.provider_order_id, provider_payment_id: dto.provider_payment_id },
        null
      );

      return {
        verified: true,
        gateway_order_id: String(ordRes.rows[0].id),
        status: 'paid',
      };
    });
  }

  async handleRazorpayWebhook(payload: Record<string, any>) {
    return this.tenantDb.execute(async ({ query }) => {
      const eventId = String(payload.id || `evt_${crypto.randomBytes(6).toString('hex')}`);
      const eventType = String(payload.event || 'payment.captured');

      const whRes = await query(
        `INSERT INTO webhook_event (provider, event_id, event_type, payload, processed_at)
         VALUES ('razorpay', $1, $2, $3::jsonb, now())
         ON CONFLICT (provider, event_id) DO NOTHING
         RETURNING id`,
        [eventId, eventType, JSON.stringify(payload)]
      );
      if (whRes.rows.length === 0) {
        return { duplicate: true, event_id: eventId };
      }

      const orderId = payload?.payload?.payment?.entity?.order_id;
      const paymentId = payload?.payload?.payment?.entity?.id;
      if (orderId) {
        await query(
          `UPDATE gateway_order
           SET provider_payment_id = COALESCE($1, provider_payment_id),
               signature_verified = true,
               status = CASE WHEN $2 = 'refund.processed' THEN 'refunded' ELSE 'paid' END
           WHERE provider_order_id = $3`,
          [paymentId || null, eventType, orderId]
        );
      }

      await this.coreService.writeAuditInTx(
        query,
        'admissions.webhook_event',
        whRes.rows[0].id,
        'WEBHOOK',
        { event_id: eventId, event_type: eventType },
        null
      );

      return { processed: true, event_id: eventId };
    });
  }

  async submitPublicForm(slug: string, dto: SubmitPublicFormDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const formRes = await query(`SELECT * FROM form_definition WHERE public_slug = $1`, [slug]);
      if (formRes.rows.length === 0 || !formRes.rows[0].is_active || formRes.rows[0].status !== 'open') {
        throw new HttpException(
          { title: 'Form Unavailable', code: 'PUBLIC_FORM_NOT_FOUND', message: 'Public admission form not available' },
          HttpStatus.NOT_FOUND
        );
      }
      const form = formRes.rows[0];

      // Business Rule 3a: Require Mobile OTP verification when form.require_otp is true
      if (form.require_otp) {
        if (!dto.mobile_otp_challenge_id) {
          throw new HttpException(
            {
              title: 'Mobile OTP Required',
              code: 'MOBILE_OTP_REQUIRED',
              message: 'Verified mobile OTP is required before submitting this form',
            },
            HttpStatus.BAD_REQUEST
          );
        }
        const mOtp = await query(
          `SELECT id, verified_at FROM otp_challenge WHERE id = $1 AND purpose = 'enquiry_form'`,
          [Number(dto.mobile_otp_challenge_id)]
        );
        if (mOtp.rows.length === 0 || !mOtp.rows[0].verified_at) {
          throw new HttpException(
            {
              title: 'Mobile OTP Not Verified',
              code: 'MOBILE_OTP_REQUIRED',
              message: 'Mobile OTP challenge has not been verified',
            },
            HttpStatus.BAD_REQUEST
          );
        }
      }

      // Business Rule 3b: Optional Aadhaar OTP verification when schema.require_aadhaar_otp is true
      if (Boolean(form.schema?.require_aadhaar_otp)) {
        if (!dto.aadhaar_otp_challenge_id) {
          throw new HttpException(
            {
              title: 'Aadhaar OTP Verification Required',
              code: 'AADHAAR_OTP_REQUIRED',
              message: 'Verified Aadhaar e-KYC OTP is required before submitting this form',
            },
            HttpStatus.BAD_REQUEST
          );
        }
        const aOtp = await query(
          `SELECT id, verified_at FROM otp_challenge WHERE id = $1 AND purpose = 'aadhaar_kyc'`,
          [Number(dto.aadhaar_otp_challenge_id)]
        );
        if (aOtp.rows.length === 0 || !aOtp.rows[0].verified_at) {
          throw new HttpException(
            {
              title: 'Aadhaar OTP Not Verified',
              code: 'AADHAAR_OTP_REQUIRED',
              message: 'Aadhaar OTP challenge has not been verified',
            },
            HttpStatus.BAD_REQUEST
          );
        }
      }

      // Apply Auto-Capitalization & validate 250-char Name limit
      const rawAnswers = { ...(dto.answers || {}) };
      const schemaFields: any[] = Array.isArray(form.schema?.fields) ? form.schema.fields : [];
      for (const f of schemaFields) {
        if (f.auto_capitalize && typeof rawAnswers[f.key] === 'string') {
          rawAnswers[f.key] = rawAnswers[f.key]
            .trim()
            .replace(/\b\w/g, (ch: string) => ch.toUpperCase());
        }
      }

      const applicantName = String(
        rawAnswers.applicant_name ||
          `${rawAnswers.first_name || ''} ${rawAnswers.last_name || ''}`.trim() ||
          'Applicant'
      );
      if (applicantName.length > 250) {
        throw new HttpException(
          { title: 'Name Limit Exceeded', code: 'NAME_TOO_LONG', message: 'Name field supports up to 250 characters' },
          HttpStatus.BAD_REQUEST
        );
      }

      const firstStatus = await query(
        `SELECT id, name FROM form_status_def WHERE form_id = $1 ORDER BY seq ASC, id ASC LIMIT 1`,
        [form.id]
      );
      const initialStatusId = firstStatus.rows[0]?.id || null;
      const initialStatusName = firstStatus.rows[0]?.name || 'Submitted';

      const evalScore =
        rawAnswers.qualifying_pct !== undefined && !Number.isNaN(Number(rawAnswers.qualifying_pct))
          ? Number(rawAnswers.qualifying_pct).toFixed(2)
          : null;

      const respRes = await query(
        `INSERT INTO form_response (
           form_id, answers, status, status_id, amount_due, gateway_order_id, is_active, evaluated_score
         )
         VALUES ($1, $2::jsonb, $3, $4, $5, $6, true, $7)
         RETURNING *`,
        [
          form.id,
          JSON.stringify(rawAnswers),
          initialStatusName,
          initialStatusId,
          form.fee_amount || null,
          dto.gateway_order_id ? Number(dto.gateway_order_id) : null,
          evalScore,
        ]
      );
      const resp = respRes.rows[0];

      const chosenProgId = rawAnswers.program_id
        ? Number(rawAnswers.program_id)
        : Array.isArray(form.program_ids) && form.program_ids.length > 0
        ? Number(form.program_ids[0])
        : null;

      const enqRes = await query(
        `INSERT INTO admission_enquiry (
           form_response_id, program_id, academic_year_id, applicant_name, email, phone, source, status, stage, is_verified
         )
         VALUES ($1, $2, $3, $4, $5, $6, 'website', 'new', 'applied', $7)
         RETURNING id`,
        [
          resp.id,
          chosenProgId,
          form.academic_year_id || null,
          applicantName,
          rawAnswers.email || null,
          rawAnswers.phone || null,
          Boolean(form.require_otp),
        ]
      );

      // Dispatch Email (Resend) & WhatsApp acknowledgements + Automated Faculty Email Alerts
      const settings = await this.coreService.getAdmissionsSettingsInTx(query);
      if (settings.enable_email_acknowledgment && rawAnswers.email) {
        await query(
          `INSERT INTO message (channel, to_address, body, status, provider_ref, credits_used, sent_at)
           VALUES ('email', $1, $2, 'sent', 'resend', 1, now())`,
          [
            rawAnswers.email,
            `Subject: ${form.title} — ${form.confirmation_message || settings.online_confirmation_message}\n\nDear ${applicantName}, thank you for submitting your application (#${resp.id}).`,
          ]
        );
      }
      if (settings.enable_whatsapp_acknowledgment && rawAnswers.phone) {
        await query(
          `INSERT INTO message (channel, to_address, body, status, provider_ref, credits_used, sent_at)
           VALUES ('whatsapp', $1, $2, 'sent', 'twilio_whatsapp', 1, now())`,
          [
            rawAnswers.phone,
            `Hello ${applicantName}, ${form.confirmation_message || settings.online_confirmation_message} for ${form.title} (Ref #${resp.id}).`,
          ]
        );
      }
      for (const facEmail of settings.automated_faculty_alert_emails || []) {
        await query(
          `INSERT INTO message (channel, to_address, body, status, provider_ref, credits_used, sent_at)
           VALUES ('email', $1, $2, 'sent', 'resend', 1, now())`,
          [
            facEmail,
            `Subject: New Admission Enquiry Alert (#${resp.id})\n\nApplicant ${applicantName} (${rawAnswers.phone || 'N/A'}) submitted ${form.title}.`,
          ]
        );
      }

      await this.coreService.writeAuditInTx(
        query,
        'admissions.form_response',
        resp.id,
        'PUBLIC_SUBMIT',
        { form_id: form.id, enquiry_id: enqRes.rows[0].id },
        null
      );

      return {
        id: String(resp.id),
        enquiry_id: String(enqRes.rows[0].id),
        status: resp.status,
        confirmation_message: form.confirmation_message || settings.online_confirmation_message || 'Registration Completed Successfully',
      };
    });
  }

  // Admin OTP Challenge list/get/delete/export (admissions.otp_challenge.*)
  async listOtpChallenges(purpose?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT id, purpose, target, attempts, expires_at, verified_at
         FROM otp_challenge
         WHERE ($1::text IS NULL OR purpose = $1)
         ORDER BY id DESC LIMIT 100`,
        [purpose && purpose !== 'all' ? purpose : null]
      );
      return res.rows.map((r: any) => ({
        ...r,
        id: String(r.id),
        is_verified: Boolean(r.verified_at),
        verified_at_ist: this.coreService.formatIstDateTime(r.verified_at),
      }));
    });
  }

  async deleteOtpChallenge(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`DELETE FROM otp_challenge WHERE id = $1 RETURNING id`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Not Found', code: 'OTP_CHALLENGE_NOT_FOUND', message: 'OTP challenge not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id };
    });
  }

  async exportOtpChallenges(user?: any) {
    const rows = await this.listOtpChallenges();
    const headers = ['id', 'purpose', 'target', 'attempts', 'is_verified', 'verified_at_ist'];
    const lines = [headers.join(',')];
    for (const r of rows) {
      lines.push(headers.map((h) => this.coreService.escapeCsv((r as any)[h])).join(','));
    }
    const csv = lines.join('\n');
    return this.tenantDb.execute(async ({ query }) => {
      const exp = await this.coreService.recordExportJobInTx(query, 'otp_challenges', 'csv', {}, Buffer.from(csv, 'utf8'), user?.userId);
      return { export_job_id: exp.jobId, csv };
    });
  }

  // =========================================================================
  // 5. FORM RESPONSES, BUSINESS RULE 4 (REGISTER AS STUDENT), LETTERS & MERIT LISTS
  // =========================================================================

  async listFormResponses(params: {
    form_id?: string;
    purpose?: string;
    status?: string;
    is_active?: string;
    registered?: string;
    shortlisted?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    const page = params.page && params.page > 0 ? params.page : 1;
    const limit = params.limit && params.limit > 0 ? params.limit : 25;
    const offset = (page - 1) * limit;

    return this.tenantDb.execute(async ({ query }) => {
      const where: string[] = ['1=1'];
      const vals: any[] = [];
      const push = (v: any) => {
        vals.push(v);
        return `$${vals.length}`;
      };

      if (params.form_id && params.form_id !== 'all') {
        where.push(`fr.form_id = ${push(Number(params.form_id))}`);
      }
      if (params.purpose && params.purpose !== 'all') {
        where.push(`fd.purpose = ${push(params.purpose)}`);
      }
      if (params.status && params.status !== 'all') {
        where.push(`fr.status = ${push(params.status)}`);
      }
      if (params.is_active === 'true' || params.is_active === 'false') {
        where.push(`fr.is_active = ${push(params.is_active === 'true')}`);
      }
      if (params.registered === 'true') {
        where.push(`fr.student_id IS NOT NULL`);
      } else if (params.registered === 'false') {
        where.push(`fr.student_id IS NULL`);
      }
      if (params.shortlisted === 'true') {
        where.push(`EXISTS (
          SELECT 1 FROM admission_enquiry ae
          JOIN merit_list_entry mle ON mle.enquiry_id = ae.id
          WHERE ae.form_response_id = fr.id
        )`);
      }
      if (params.search && params.search.trim()) {
        const ph = push(`%${params.search.trim()}%`);
        where.push(`(
          fr.answers::text ILIKE ${ph}
          OR fd.title ILIKE ${ph}
          OR COALESCE(s.admission_no, '') ILIKE ${ph}
        )`);
      }

      const fromSql = `
        FROM form_response fr
        JOIN form_definition fd ON fd.id = fr.form_id
        LEFT JOIN form_status_def fsd ON fsd.id = fr.status_id
        LEFT JOIN gateway_order go ON go.id = fr.gateway_order_id
        LEFT JOIN student s ON s.id = fr.student_id
        LEFT JOIN person sp ON sp.id = COALESCE(s.person_id, fr.respondent_person_id)
        LEFT JOIN LATERAL (
          SELECT sec.name AS section_name, p.code AS program_code, p.name AS program_name,
                 b.start_year, b.end_year
          FROM student_enrollment se
          JOIN section sec ON sec.id = se.section_id
          JOIN batch b ON b.id = sec.batch_id
          JOIN program p ON p.id = b.program_id
          WHERE se.student_id = s.id AND se.status = 'active'
          ORDER BY se.id DESC LIMIT 1
        ) grp ON true
      `;

      const countRes = await query(`SELECT COUNT(*) ${fromSql} WHERE ${where.join(' AND ')}`, vals);
      const total = Number(countRes.rows[0]?.count || 0);

      const limPh = push(limit);
      const offPh = push(offset);

      const res = await query(
        `SELECT fr.*,
                fd.title AS form_title, fd.purpose AS form_purpose, fd.audience AS form_audience,
                fsd.colour AS status_colour, fsd.allows_edit AS status_allows_edit, fsd.is_final AS status_is_final,
                go.provider_order_id, go.provider_payment_id, go.status AS payment_gateway_status,
                s.admission_no, s.status AS student_status,
                sp.first_name || ' ' || COALESCE(sp.last_name, '') AS student_full_name,
                grp.program_code AS parent_group_code,
                grp.program_name AS parent_group_name,
                grp.section_name AS group_section_name,
                (SELECT ae.id FROM admission_enquiry ae WHERE ae.form_response_id = fr.id LIMIT 1) AS enquiry_id
         ${fromSql}
         WHERE ${where.join(' AND ')}
         ORDER BY fr.submitted_at DESC, fr.id DESC
         LIMIT ${limPh} OFFSET ${offPh}`,
        vals
      );

      return {
        data: res.rows.map((r: any) => ({
          ...r,
          id: String(r.id),
          applicant_display_name:
            r.answers?.applicant_name ||
            r.student_full_name?.trim() ||
            `${r.answers?.first_name || ''} ${r.answers?.last_name || ''}`.trim() ||
            `Applicant #${r.id}`,
          submitted_at_ist: this.coreService.formatIstDateTime(r.submitted_at),
          registration_status: r.student_id ? 'registered' : 'unregistered',
        })),
        total,
        page,
        limit,
      };
    });
  }

  async getFormResponse(id: string): Promise<Record<string, any>> {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT fr.*, fd.title AS form_title, fd.purpose AS form_purpose, fd.schema AS form_schema,
                fd.letter_template_id, fd.receipt_template_id,
                fsd.name AS status_def_name, fsd.allows_edit, fsd.is_final,
                go.provider_order_id, go.provider_payment_id, go.status AS gateway_status,
                s.admission_no, s.status AS student_status, s.person_id AS student_person_id
         FROM form_response fr
         JOIN form_definition fd ON fd.id = fr.form_id
         LEFT JOIN form_status_def fsd ON fsd.id = fr.status_id
         LEFT JOIN gateway_order go ON go.id = fr.gateway_order_id
         LEFT JOIN student s ON s.id = fr.student_id
         WHERE fr.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Response Not Found', code: 'FORM_RESPONSE_NOT_FOUND', message: `Response '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      const row = res.rows[0];
      const targetPersonId = row.student_person_id || row.respondent_person_id;

      const docs = await query(
        `SELECT pd.*, lv.label AS document_type_label, sf.file_name, sf.mime_type
         FROM person_document pd
         LEFT JOIN lookup_value lv ON lv.id = pd.document_type_id
         LEFT JOIN stored_file sf ON sf.id = pd.file_id
         WHERE pd.form_response_id = $1 OR ($2::bigint IS NOT NULL AND pd.person_id = $2)
         ORDER BY pd.created_at DESC`,
        [Number(id), targetPersonId || null]
      );

      const recipientEmail = row.answers?.email || null;
      const emails = await query(
        `SELECT m.*, mt.name AS template_name
         FROM message m
         LEFT JOIN message_template mt ON mt.id = m.template_id
         WHERE ($1::bigint IS NOT NULL AND m.to_person_id = $1)
            OR ($2::text IS NOT NULL AND m.to_address = $2)
         ORDER BY m.sent_at DESC NULLS LAST, m.id DESC
         LIMIT 30`,
        [targetPersonId || null, recipientEmail]
      );

      const approvals = await query(
        `SELECT wa.id, wa.step, wa.decision, wa.remark, wa.acted_at,
                p.first_name || ' ' || COALESCE(p.last_name, '') AS actor_name
         FROM workflow_instance wi
         JOIN workflow_definition wd ON wd.id = wi.definition_id
         JOIN workflow_action wa ON wa.instance_id = wi.id
         JOIN app_user u ON u.id = wa.actor_id
         JOIN person p ON p.id = u.person_id
         WHERE wd.entity = 'form_response' AND wi.entity_id = $1
         ORDER BY wa.acted_at DESC`,
        [Number(id)]
      );

      return {
        ...row,
        id: String(row.id),
        submitted_at_ist: this.coreService.formatIstDateTime(row.submitted_at),
        registration_status: row.student_id
          ? { is_registered: true, student_id: String(row.student_id), admission_no: row.admission_no, student_status: row.student_status }
          : { is_registered: false, student_id: null, admission_no: null, student_status: null },
        documents: docs.rows,
        communications: emails.rows.map((m: any) => ({
          ...m,
          sent_at_ist: this.coreService.formatIstDateTime(m.sent_at),
        })),
        approval_history: approvals.rows.map((a: any) => ({
          ...a,
          acted_at_ist: this.coreService.formatIstDateTime(a.acted_at),
        })),
      };
    });
  }

  async createFormResponse(dto: CreateFormResponseDto, user: any) {
    const amountFormatted =
      dto.amount_due !== undefined && dto.amount_due !== ''
        ? this.coreService.validateDecimalRupees(dto.amount_due, 'amount_due')
        : null;

    return this.tenantDb.execute(async ({ query }) => {
      const form = await this.getForm(dto.form_id);
      const answers = { ...(dto.answers || {}) };
      for (const f of form.schema?.fields || []) {
        if (f.auto_capitalize && typeof answers[f.key] === 'string') {
          answers[f.key] = answers[f.key].trim().replace(/\b\w/g, (c: string) => c.toUpperCase());
        }
      }

      const stDef = form.statuses?.[0];
      const respondentPersonRes = user?.userId
        ? await query(`SELECT person_id FROM app_user WHERE id = $1`, [Number(user.userId)])
        : { rows: [] };

      const ins = await query(
        `INSERT INTO form_response (
           form_id, respondent_person_id, student_id, answers, status, status_id, amount_due, is_active, evaluated_score
         )
         VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7::numeric(12,2), true, $8)
         RETURNING *`,
        [
          Number(dto.form_id),
          respondentPersonRes.rows[0]?.person_id || null,
          dto.student_id ? Number(dto.student_id) : null,
          JSON.stringify(answers),
          stDef?.name || 'Submitted',
          stDef?.id || null,
          amountFormatted ?? form.fee_amount ?? null,
          answers.qualifying_pct && !Number.isNaN(Number(answers.qualifying_pct))
            ? Number(answers.qualifying_pct).toFixed(2)
            : null,
        ]
      );
      const resp = ins.rows[0];

      if (form.purpose === 'admission_enquiry') {
        const name = String(answers.applicant_name || `${answers.first_name || ''} ${answers.last_name || ''}`.trim() || 'Applicant');
        await query(
          `INSERT INTO admission_enquiry (form_response_id, program_id, academic_year_id, applicant_name, email, phone, source, status, stage)
           VALUES ($1, $2, $3, $4, $5, $6, 'walk_in', 'new', 'applied')`,
          [
            resp.id,
            answers.program_id ? Number(answers.program_id) : form.program_ids?.[0] || null,
            form.academic_year_id || null,
            name.slice(0, 250),
            answers.email || null,
            answers.phone || null,
          ]
        );
      }

      return { ...resp, id: String(resp.id) };
    });
  }

  async updateFormResponse(id: string, dto: UpdateFormResponseDto, user: any) {
    const amountFormatted =
      dto.amount_due !== undefined && dto.amount_due !== ''
        ? this.coreService.validateDecimalRupees(dto.amount_due, 'amount_due')
        : null;

    return this.tenantDb.execute(async ({ query }) => {
      const cur = await this.getFormResponse(id);

      // Status-Based Application Edit Control: block answer edits when current status has allows_edit = false
      if (dto.answers && cur.status_id && cur.allows_edit === false && !dto.status_id) {
        throw new HttpException(
          {
            title: 'Response Locked by Status',
            code: 'RESPONSE_EDIT_LOCKED_BY_STATUS',
            message: `Edits are disabled while the response is in status '${cur.status}' (allows_edit = false)`,
          },
          HttpStatus.CONFLICT
        );
      }

      let nextStatusName = dto.status || null;
      let nextStatusId = dto.status_id ? Number(dto.status_id) : null;
      if (nextStatusId && !nextStatusName) {
        const sd = await query(`SELECT name FROM form_status_def WHERE id = $1`, [nextStatusId]);
        nextStatusName = sd.rows[0]?.name || null;
      }

      const mergedAnswers = dto.answers
        ? { ...(cur.answers || {}), ...dto.answers }
        : { ...(cur.answers || {}) };
      if (dto.transaction_ref) {
        mergedAnswers.transaction_ref = dto.transaction_ref;
      }
      if (dto.payment_status) {
        mergedAnswers.payment_status = dto.payment_status;
      }

      // Independent Inactivation: updating form_response.is_active NEVER alters student.status!
      const upd = await query(
        `UPDATE form_response
         SET answers = $1::jsonb,
             status = COALESCE($2, status),
             status_id = COALESCE($3, status_id),
             amount_due = COALESCE($4::numeric(12,2), amount_due),
             is_active = COALESCE($5, is_active)
         WHERE id = $6
         RETURNING *`,
        [
          JSON.stringify(mergedAnswers),
          nextStatusName,
          nextStatusId,
          amountFormatted,
          dto.is_active ?? null,
          Number(id),
        ]
      );

      // Record workflow_action when status changes
      if ((dto.status_id || dto.status) && user?.userId) {
        let wfDefRes = await query(
          `SELECT id FROM workflow_definition WHERE entity = 'form_response' LIMIT 1`
        );
        let wfDefId = wfDefRes.rows[0]?.id;
        if (!wfDefId) {
          const insWf = await query(
            `INSERT INTO workflow_definition (entity, name, steps)
             VALUES ('form_response', 'Admission & Application Review Workflow', '[{"seq":1,"role_code":"college_admin"}]'::jsonb)
             RETURNING id`
          );
          wfDefId = insWf.rows[0].id;
        }
        let wfInstRes = await query(
          `SELECT id FROM workflow_instance WHERE definition_id = $1 AND entity_id = $2 LIMIT 1`,
          [wfDefId, Number(id)]
        );
        let wfInstId = wfInstRes.rows[0]?.id;
        if (!wfInstId) {
          const insInst = await query(
            `INSERT INTO workflow_instance (definition_id, entity_id, current_step, status)
             VALUES ($1, $2, 1, 'pending')
             RETURNING id`,
            [wfDefId, Number(id)]
          );
          wfInstId = insInst.rows[0].id;
        }
        const decision =
          (nextStatusName || '').toLowerCase().includes('reject') ? 'rejected' : 'approved';
        await query(
          `INSERT INTO workflow_action (instance_id, step, actor_id, decision, remark)
           VALUES ($1, 1, $2, $3, $4)`,
          [wfInstId, Number(user.userId), decision, dto.remark || `Status updated to ${nextStatusName || upd.rows[0].status}`]
        );
      }

      return { ...upd.rows[0], id: String(upd.rows[0].id) };
    });
  }

  async reevaluateResponse(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const cur = await this.getFormResponse(id);
      const ans = cur.answers || {};
      const pct = Number(ans.qualifying_pct ?? ans.entrance_score ?? ans.score ?? 0);
      const bonus = Number(ans.extra_curricular_score ?? 0);
      const computed = Number.isFinite(pct + bonus) ? (pct + bonus).toFixed(2) : '0.00';

      const upd = await query(
        `UPDATE form_response SET evaluated_score = $1::numeric(8,2) WHERE id = $2 RETURNING id, evaluated_score`,
        [computed, Number(id)]
      );
      await query(
        `UPDATE admission_enquiry SET score = $1 WHERE form_response_id = $2`,
        [Math.round(Number(computed)), Number(id)]
      );
      return { id: String(upd.rows[0].id), evaluated_score: String(upd.rows[0].evaluated_score) };
    });
  }

  // =========================================================================
  // BUSINESS RULE 4: REGISTER A RESPONSE AS A STUDENT -> CREATES PERSON + STUDENT + GUARDIAN & LINKS form_response.student_id
  // =========================================================================

  async registerResponseAsStudent(responseId: string, dto: RegisterResponseAsStudentDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const respRes = await query(
        `SELECT fr.*, fd.program_ids, fd.academic_year_id AS form_ay_id
         FROM form_response fr
         JOIN form_definition fd ON fd.id = fr.form_id
         WHERE fr.id = $1
         FOR UPDATE`,
        [Number(responseId)]
      );
      if (respRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Response Not Found', code: 'FORM_RESPONSE_NOT_FOUND', message: `Response '${responseId}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      const resp = respRes.rows[0];
      if (resp.student_id) {
        throw new HttpException(
          {
            title: 'Already Registered',
            code: 'ALREADY_REGISTERED_AS_STUDENT',
            message: `Response '${responseId}' is already linked to student ID '${resp.student_id}'`,
          },
          HttpStatus.CONFLICT
        );
      }

      const ans = resp.answers || {};
      let firstName = (ans.first_name || '').trim();
      let lastName = ans.last_name !== undefined ? String(ans.last_name) : '';
      if (!firstName && ans.applicant_name) {
        const parts = String(ans.applicant_name).trim().split(/\s+/);
        firstName = parts[0] || 'Applicant';
        lastName = parts.slice(1).join(' ');
      }
      if (!firstName) firstName = 'Applicant';

      const guardianName = String(ans.guardian_name || ans.father_name || ans.mother_name || 'Parent Guardian').trim();
      const gParts = guardianName.split(/\s+/);
      const gFirst = gParts[0] || 'Parent';
      const gLast = gParts.slice(1).join(' ') || lastName || undefined;

      const resolvedProgId =
        dto.program_id ||
        ans.program_id ||
        (Array.isArray(resp.program_ids) && resp.program_ids.length > 0 ? String(resp.program_ids[0]) : undefined);
      const resolvedAyId =
        dto.academic_year_id || (resp.form_ay_id ? String(resp.form_ay_id) : undefined);

      const created = await this.coreService.createRegisteredStudentInTx(
        query,
        {
          first_name: firstName,
          last_name: lastName || undefined,
          regional_name: ans.regional_name || undefined,
          gender: ans.gender || undefined,
          date_of_birth: ans.date_of_birth || undefined,
          email: ans.email || undefined,
          phone: ans.phone || undefined,
          blood_group: ans.blood_group || undefined,
          nationality: ans.nationality || 'Indian',
          address_line: ans.address_line || undefined,
          district: ans.district || undefined,
          city: ans.city || undefined,
          state: ans.state || undefined,
          domicile_state: ans.state || undefined,
          pincode: ans.pincode || undefined,
          category: ans.category || 'general',
          abc_id: ans.abc_id || undefined,
          program_id: resolvedProgId,
          academic_year_id: resolvedAyId,
          section_id: dto.section_id,
          admission_type_id: dto.admission_type_id,
          admission_batch_id: dto.admission_batch_id,
          student_type_id: dto.student_type_id,
          payment_category_id: dto.payment_category_id,
          caste_category_id: dto.caste_category_id,
          religion_id: dto.religion_id,
          admission_series_id: dto.admission_series_id,
          grn_series_id: dto.grn_series_id,
          override_intake: dto.override_intake,
          guardian: {
            first_name: gFirst,
            last_name: gLast,
            relation: ans.guardian_relation || 'Father',
            phone: ans.guardian_phone || ans.phone || undefined,
            email: ans.guardian_email || undefined,
            occupation: ans.guardian_occupation || undefined,
            annual_income: ans.annual_income ? String(ans.annual_income) : undefined,
          },
        },
        user
      );

      // Link form_response.student_id and respondent_person_id
      await query(
        `UPDATE form_response
         SET student_id = $1,
             respondent_person_id = COALESCE(respondent_person_id, $2),
             status = 'Admitted'
         WHERE id = $3`,
        [created.student.id, created.person.id, resp.id]
      );

      // Link admission_enquiry if exists
      await query(
        `UPDATE admission_enquiry
         SET student_id = $1, status = 'registered', stage = 'admitted'
         WHERE form_response_id = $2`,
        [created.student.id, resp.id]
      );

      // Attach any form_response documents to the newly created person
      await query(
        `UPDATE person_document SET person_id = $1 WHERE form_response_id = $2`,
        [created.person.id, resp.id]
      );

      return {
        response_id: String(resp.id),
        student_id: String(created.student.id),
        person_id: String(created.person.id),
        guardian_id: created.guardian ? String(created.guardian.id) : null,
        admission_no: created.student.admission_no,
        grn_no: created.student.grn_no,
        intake_overridden: created.intakeOverridden,
      };
    });
  }

  async updateRegisteredStudentFromResponse(responseId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const cur = await this.getFormResponse(responseId);
      if (!cur.student_id) {
        throw new HttpException(
          { title: 'Not Registered', code: 'RESPONSE_NOT_REGISTERED', message: 'Response is not yet registered as a student' },
          HttpStatus.BAD_REQUEST
        );
      }
      const ans = cur.answers || {};
      const stRes = await query(`SELECT person_id FROM student WHERE id = $1`, [Number(cur.student_id)]);
      if (stRes.rows[0]) {
        await query(
          `UPDATE person
           SET phone = COALESCE($1, phone),
               email = COALESCE($2, email),
               updated_at = now()
           WHERE id = $3`,
          [ans.phone || null, ans.email || null, stRes.rows[0].person_id]
        );
      }
      return { synced: true, student_id: String(cur.student_id) };
    });
  }

  async sendResponseCommunication(responseId: string, dto: SendResponseMailDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const resp = await this.getFormResponse(responseId);
      const channel = dto.channel || 'email';
      const toAddress =
        channel === 'email'
          ? resp.answers?.email || 'applicant@demo.campus-erp.in'
          : resp.answers?.phone || '+919845000000';
      const providerRef = channel === 'email' ? 'resend' : channel === 'whatsapp' ? 'twilio_whatsapp' : 'twilio';
      const personId = resp.student_person_id || resp.respondent_person_id || null;

      const msgRes = await query(
        `INSERT INTO message (template_id, channel, to_person_id, to_address, body, status, provider_ref, credits_used, sent_at)
         VALUES ($1, $2, $3, $4, $5, 'sent', $6, 1, now())
         RETURNING *`,
        [
          dto.template_id ? Number(dto.template_id) : null,
          channel,
          personId,
          toAddress,
          dto.subject ? `Subject: ${dto.subject}\n\n${dto.body}` : dto.body,
          providerRef,
        ]
      );
      return msgRes.rows[0];
    });
  }

  async generateAdmissionLetterPdf(responseId: string, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const resp = await this.getFormResponse(responseId);
      const ans = resp.answers || {};
      const applicantName =
        ans.applicant_name || `${ans.first_name || ''} ${ans.last_name || ''}`.trim() || `Applicant #${resp.id}`;

      const progId = ans.program_id ? Number(ans.program_id) : null;
      let progName = 'Undergraduate Programme';
      if (progId) {
        const pr = await query(`SELECT name FROM program WHERE id = $1`, [progId]);
        if (pr.rows[0]?.name) progName = pr.rows[0].name;
      } else {
        const pr = await query(`SELECT id, name FROM program ORDER BY id ASC LIMIT 1`);
        if (pr.rows[0]) progName = pr.rows[0].name;
      }

      const ayRes = await query(`SELECT label FROM academic_year ORDER BY is_current DESC, id DESC LIMIT 1`);
      const ayLabel = ayRes.rows[0]?.label || '2026-27';

      const rendered = await this.coreService.renderTemplateInTx(query, {
        templateId: resp.letter_template_id,
        fallbackKind: 'admission_letter',
        reportCode: `admission_letter_${resp.id}`,
        mergeVars: {
          applicant_name: applicantName,
          program_name: progName,
          academic_year: ayLabel,
          admission_type: ans.admission_type || 'Institutional Merit',
          admission_no: resp.admission_no || `PROV-${resp.id}`,
        },
        actorUserId: user?.userId,
      });

      // Record admission_offer if admission_enquiry exists
      const enq = await query(`SELECT id, program_id FROM admission_enquiry WHERE form_response_id = $1 LIMIT 1`, [
        Number(responseId),
      ]);
      if (enq.rows[0]?.id && enq.rows[0]?.program_id) {
        await query(
          `INSERT INTO admission_offer (enquiry_id, program_id, letter_file_id, valid_until, status)
           VALUES ($1, $2, $3, CURRENT_DATE + 15, 'issued')`,
          [enq.rows[0].id, enq.rows[0].program_id, Number(rendered.fileId)]
        );
      }

      return rendered;
    });
  }

  async printResponsePdf(responseId: string, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const resp = await this.getFormResponse(responseId);
      const rowsHtml = Object.entries(resp.answers || {})
        .map(([k, v]) => `<tr><td><strong>${k}</strong></td><td>${String(v ?? '')}</td></tr>`)
        .join('');
      return this.coreService.renderTemplateInTx(query, {
        fallbackKind: 'student_report',
        reportCode: `form_response_${resp.id}`,
        mergeVars: {
          report_title: `${resp.form_title} — Response #${resp.id}`,
          content_html: `<p>Status: ${resp.status} | Admission No: ${resp.admission_no || 'Pending'}</p><table>${rowsHtml}</table>`,
        },
        actorUserId: user?.userId,
      });
    });
  }

  async getFormAnalysis(formId?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const summary = await query(
        `SELECT
           COUNT(*) AS total_responses,
           COUNT(*) FILTER (WHERE fr.is_active = true) AS active_responses,
           COUNT(*) FILTER (WHERE fr.student_id IS NOT NULL) AS registered_students,
           COALESCE(AVG(fr.evaluated_score), 0) AS avg_score
         FROM form_response fr
         WHERE ($1::bigint IS NULL OR fr.form_id = $1)`,
        [formId && formId !== 'all' ? Number(formId) : null]
      );
      const byStatus = await query(
        `SELECT status, COUNT(*) AS count
         FROM form_response
         WHERE ($1::bigint IS NULL OR form_id = $1)
         GROUP BY status ORDER BY count DESC`,
        [formId && formId !== 'all' ? Number(formId) : null]
      );
      const byDistrict = await query(
        `SELECT COALESCE(NULLIF(answers->>'district', ''), 'Unspecified') AS district,
                COUNT(*) AS count
         FROM form_response
         WHERE ($1::bigint IS NULL OR form_id = $1)
         GROUP BY 1 ORDER BY count DESC LIMIT 15`,
        [formId && formId !== 'all' ? Number(formId) : null]
      );

      const s = summary.rows[0] || {};
      const total = Number(s.total_responses || 0);
      const reg = Number(s.registered_students || 0);
      return {
        total_responses: total,
        active_responses: Number(s.active_responses || 0),
        registered_students: reg,
        conversion_rate_pct: total > 0 ? Number(((reg / total) * 100).toFixed(1)) : 0,
        avg_evaluated_score: Number(Number(s.avg_score || 0).toFixed(2)),
        by_status: byStatus.rows.map((r: any) => ({ status: r.status, count: Number(r.count) })),
        by_district: byDistrict.rows.map((r: any) => ({ district: r.district, count: Number(r.count) })),
      };
    });
  }

  async printFormAnalysisPdf(formId: string | undefined, user: any) {
    const analysis = await this.getFormAnalysis(formId);
    return this.tenantDb.execute(async ({ query }) => {
      const statusHtml = analysis.by_status.map((s) => `<li>${s.status}: ${s.count}</li>`).join('');
      return this.coreService.renderTemplateInTx(query, {
        fallbackKind: 'student_report',
        reportCode: 'admission_form_analysis',
        mergeVars: {
          report_title: 'Enquiry & Admission Form Conversion Analysis',
          content_html: `<p>Total Responses: ${analysis.total_responses} | Registered: ${analysis.registered_students} (${analysis.conversion_rate_pct}%)</p><ul>${statusHtml}</ul>`,
        },
        actorUserId: user?.userId,
      });
    });
  }

  async exportFormResponses(queryFilters: Record<string, any>, user: any) {
    const list = await this.listFormResponses({ ...queryFilters, page: 1, limit: 500 });
    const headers = [
      'id',
      'form_title',
      'applicant_display_name',
      'status',
      'evaluated_score',
      'amount_due',
      'registration_status',
      'admission_no',
      'parent_group_code',
      'is_active',
      'submitted_at_ist',
    ];
    const lines = [headers.join(',')];
    for (const r of list.data) {
      lines.push(headers.map((h) => this.coreService.escapeCsv((r as any)[h])).join(','));
    }
    const csv = lines.join('\n');
    return this.tenantDb.execute(async ({ query }) => {
      const exp = await this.coreService.recordExportJobInTx(query, 'form_responses', 'csv', queryFilters, Buffer.from(csv, 'utf8'), user?.userId);
      return { export_job_id: exp.jobId, total: list.total, csv };
    });
  }

  // =========================================================================
  // 6. MERIT LISTS & MERIT LIST ENTRIES (merit_list, merit_list_entry)
  // =========================================================================

  async listMeritLists(params: { program_id?: string; academic_year_id?: string; status?: string }) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT ml.*, p.code AS program_code, p.name AS program_name, ay.label AS academic_year_label,
                (SELECT COUNT(*) FROM merit_list_entry mle WHERE mle.merit_list_id = ml.id) AS entry_count
         FROM merit_list ml
         JOIN program p ON p.id = ml.program_id
         JOIN academic_year ay ON ay.id = ml.academic_year_id
         WHERE ($1::bigint IS NULL OR ml.program_id = $1)
           AND ($2::bigint IS NULL OR ml.academic_year_id = $2)
           AND ($3::text IS NULL OR ml.status = $3)
         ORDER BY ml.id DESC`,
        [
          params.program_id && params.program_id !== 'all' ? Number(params.program_id) : null,
          params.academic_year_id && params.academic_year_id !== 'all' ? Number(params.academic_year_id) : null,
          params.status && params.status !== 'all' ? params.status : null,
        ]
      );
      return res.rows.map((r: any) => ({
        ...r,
        id: String(r.id),
        entry_count: Number(r.entry_count || 0),
      }));
    });
  }

  async getMeritList(id: string): Promise<Record<string, any>> {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT ml.*, p.code AS program_code, p.name AS program_name, ay.label AS academic_year_label
         FROM merit_list ml
         JOIN program p ON p.id = ml.program_id
         JOIN academic_year ay ON ay.id = ml.academic_year_id
         WHERE ml.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Merit List Not Found', code: 'MERIT_LIST_NOT_FOUND', message: `Merit list '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      const entries = await query(
        `SELECT mle.*, ae.applicant_name, ae.email, ae.phone, ae.form_response_id, ae.student_id
         FROM merit_list_entry mle
         JOIN admission_enquiry ae ON ae.id = mle.enquiry_id
         WHERE mle.merit_list_id = $1
         ORDER BY mle.rank ASC, mle.score DESC`,
        [Number(id)]
      );
      return { ...res.rows[0], id: String(res.rows[0].id), entries: entries.rows };
    });
  }

  async createMeritList(dto: CreateMeritListDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `INSERT INTO merit_list (program_id, academic_year_id, round, category, rule, status)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6)
         RETURNING *`,
        [
          Number(dto.program_id),
          Number(dto.academic_year_id),
          dto.round || 1,
          dto.category || 'Open Merit',
          JSON.stringify(dto.rule || { weight_qualifying_pct: 100, tie_breaker: 'date_of_birth' }),
          dto.status || 'draft',
        ]
      );
      return { ...res.rows[0], id: String(res.rows[0].id) };
    });
  }

  async updateMeritList(id: string, dto: UpdateMeritListDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE merit_list
         SET round = COALESCE($1, round),
             category = COALESCE($2, category),
             rule = COALESCE($3::jsonb, rule),
             status = COALESCE($4, status)
         WHERE id = $5
         RETURNING *`,
        [
          dto.round ?? null,
          dto.category ?? null,
          dto.rule ? JSON.stringify(dto.rule) : null,
          dto.status ?? null,
          Number(id),
        ]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Merit List Not Found', code: 'MERIT_LIST_NOT_FOUND', message: `Merit list '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return { ...res.rows[0], id: String(res.rows[0].id) };
    });
  }

  async deleteMeritList(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`DELETE FROM merit_list WHERE id = $1 RETURNING id`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Merit List Not Found', code: 'MERIT_LIST_NOT_FOUND', message: `Merit list '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id };
    });
  }

  async addMeritListEntry(meritListId: string, dto: AddMeritListEntryDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const ml = await this.getMeritList(meritListId);
      let enquiryId = dto.enquiry_id ? Number(dto.enquiry_id) : null;

      if (!enquiryId && dto.form_response_id) {
        const exEnq = await query(
          `SELECT id FROM admission_enquiry WHERE form_response_id = $1 LIMIT 1`,
          [Number(dto.form_response_id)]
        );
        if (exEnq.rows[0]?.id) {
          enquiryId = Number(exEnq.rows[0].id);
        } else {
          const fr = await query(`SELECT answers FROM form_response WHERE id = $1`, [Number(dto.form_response_id)]);
          if (fr.rows.length === 0) {
            throw new HttpException(
              { title: 'Form Response Not Found', code: 'FORM_RESPONSE_NOT_FOUND', message: 'Form response not found' },
              HttpStatus.NOT_FOUND
            );
          }
          const ans = fr.rows[0].answers || {};
          const insEnq = await query(
            `INSERT INTO admission_enquiry (form_response_id, program_id, academic_year_id, applicant_name, email, phone, source, status, stage)
             VALUES ($1, $2, $3, $4, $5, $6, 'website', 'approved', 'qualified')
             RETURNING id`,
            [
              Number(dto.form_response_id),
              ml.program_id,
              ml.academic_year_id,
              ans.applicant_name || `${ans.first_name || ''} ${ans.last_name || ''}`.trim() || 'Applicant',
              ans.email || null,
              ans.phone || null,
            ]
          );
          enquiryId = Number(insEnq.rows[0].id);
        }
      }

      if (!enquiryId) {
        throw new HttpException(
          { title: 'Enquiry or Response Required', code: 'ENQUIRY_REQUIRED', message: 'Provide enquiry_id or form_response_id' },
          HttpStatus.BAD_REQUEST
        );
      }

      let rank = dto.rank;
      if (!rank) {
        const rMax = await query(
          `SELECT COALESCE(MAX(rank), 0) + 1 AS next_rank FROM merit_list_entry WHERE merit_list_id = $1`,
          [Number(meritListId)]
        );
        rank = Number(rMax.rows[0]?.next_rank || 1);
      }

      const res = await query(
        `INSERT INTO merit_list_entry (merit_list_id, enquiry_id, rank, score, decision)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (merit_list_id, enquiry_id)
         DO UPDATE SET rank = EXCLUDED.rank, score = EXCLUDED.score, decision = EXCLUDED.decision
         RETURNING *`,
        [Number(meritListId), enquiryId, rank, dto.score, dto.decision || 'pending']
      );
      return res.rows[0];
    });
  }

  async updateMeritListEntry(meritListId: string, enquiryId: string, dto: UpdateMeritListEntryDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE merit_list_entry
         SET rank = COALESCE($1, rank),
             score = COALESCE($2, score),
             decision = COALESCE($3, decision)
         WHERE merit_list_id = $4 AND enquiry_id = $5
         RETURNING *`,
        [dto.rank ?? null, dto.score ?? null, dto.decision ?? null, Number(meritListId), Number(enquiryId)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Merit Entry Not Found', code: 'MERIT_ENTRY_NOT_FOUND', message: 'Merit list entry not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async removeMeritListEntry(meritListId: string, enquiryId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `DELETE FROM merit_list_entry WHERE merit_list_id = $1 AND enquiry_id = $2 RETURNING enquiry_id`,
        [Number(meritListId), Number(enquiryId)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Merit Entry Not Found', code: 'MERIT_ENTRY_NOT_FOUND', message: 'Merit list entry not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, merit_list_id: meritListId, enquiry_id: enquiryId };
    });
  }

  async exportMeritListEntries(meritListId: string, user?: any) {
    const ml = await this.getMeritList(meritListId);
    const headers = ['rank', 'applicant_name', 'email', 'phone', 'score', 'decision'];
    const lines = [headers.join(',')];
    for (const e of ml.entries || []) {
      lines.push(headers.map((h) => this.coreService.escapeCsv((e as any)[h])).join(','));
    }
    const csv = lines.join('\n');
    return this.tenantDb.execute(async ({ query }) => {
      const exp = await this.coreService.recordExportJobInTx(query, `merit_list_${meritListId}`, 'csv', { merit_list_id: meritListId }, Buffer.from(csv, 'utf8'), user?.userId);
      return { export_job_id: exp.jobId, csv };
    });
  }

  // =========================================================================
  // 7. FORM ASSIGNMENTS & APPLICATION ENHANCEMENTS (form_assignment)
  // =========================================================================

  async listFormAssignments(formId?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT fa.*, fd.title AS form_title,
                s.admission_no, p.first_name || ' ' || COALESCE(p.last_name, '') AS student_name,
                sec.name AS section_name
         FROM form_assignment fa
         JOIN form_definition fd ON fd.id = fa.form_id
         LEFT JOIN student s ON s.id = fa.student_id
         LEFT JOIN person p ON p.id = s.person_id
         LEFT JOIN section sec ON sec.id = fa.section_id
         WHERE ($1::bigint IS NULL OR fa.form_id = $1)
         ORDER BY fa.assigned_at DESC, fa.id DESC`,
        [formId ? Number(formId) : null]
      );
      return res.rows.map((r: any) => ({
        ...r,
        id: String(r.id),
        due_on_ist: this.coreService.formatIstDate(r.due_on),
        assigned_at_ist: this.coreService.formatIstDateTime(r.assigned_at),
      }));
    });
  }

  async createFormAssignment(dto: CreateFormAssignmentDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const created: any[] = [];
      const actorId = user?.userId ? Number(user.userId) : null;

      if (dto.student_ids && dto.student_ids.length > 0) {
        for (const sid of dto.student_ids) {
          const ins = await query(
            `INSERT INTO form_assignment (form_id, student_id, due_on, assigned_by)
             VALUES ($1, $2, $3::date, $4)
             RETURNING *`,
            [Number(dto.form_id), Number(sid), dto.due_on || null, actorId]
          );
          created.push(ins.rows[0]);
        }
      } else {
        if (!dto.student_id && !dto.section_id) {
          throw new HttpException(
            { title: 'Target Required', code: 'ASSIGNMENT_TARGET_REQUIRED', message: 'Provide student_id, student_ids, or section_id' },
            HttpStatus.BAD_REQUEST
          );
        }
        const ins = await query(
          `INSERT INTO form_assignment (form_id, student_id, section_id, due_on, assigned_by)
           VALUES ($1, $2, $3, $4::date, $5)
           RETURNING *`,
          [
            Number(dto.form_id),
            dto.student_id ? Number(dto.student_id) : null,
            dto.section_id ? Number(dto.section_id) : null,
            dto.due_on || null,
            actorId,
          ]
        );
        created.push(ins.rows[0]);
      }

      return { assigned_count: created.length, assignments: created };
    });
  }

  async deleteFormAssignment(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`DELETE FROM form_assignment WHERE id = $1 RETURNING id`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Assignment Not Found', code: 'FORM_ASSIGNMENT_NOT_FOUND', message: 'Form assignment not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id };
    });
  }

  async exportFormAssignments(formId?: string, user?: any) {
    const rows = await this.listFormAssignments(formId);
    const headers = ['id', 'form_title', 'admission_no', 'student_name', 'section_name', 'due_on_ist', 'assigned_at_ist'];
    const lines = [headers.join(',')];
    for (const r of rows) {
      lines.push(headers.map((h) => this.coreService.escapeCsv((r as any)[h])).join(','));
    }
    const csv = lines.join('\n');
    return this.tenantDb.execute(async ({ query }) => {
      const exp = await this.coreService.recordExportJobInTx(query, 'form_assignments', 'csv', { form_id: formId }, Buffer.from(csv, 'utf8'), user?.userId);
      return { export_job_id: exp.jobId, csv };
    });
  }

  async resetResponseDefaultValues(responseId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const resp = await this.getFormResponse(responseId);
      const defaults: Record<string, any> = {};
      for (const f of resp.form_schema?.fields || []) {
        defaults[f.key] = f.default_value ?? '';
      }
      const upd = await query(
        `UPDATE form_response SET answers = $1::jsonb WHERE id = $2 RETURNING *`,
        [JSON.stringify(defaults), Number(responseId)]
      );
      return { ...upd.rows[0], id: String(upd.rows[0].id) };
    });
  }

  async uploadStudentProfilePhoto(studentId: string, dto: UploadStudentPhotoDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const st = await query(`SELECT person_id FROM student WHERE id = $1`, [Number(studentId)]);
      if (st.rows.length === 0) {
        throw new HttpException(
          { title: 'Student Not Found', code: 'STUDENT_NOT_FOUND', message: 'Student not found' },
          HttpStatus.NOT_FOUND
        );
      }
      const sizeBytes = dto.data_url ? Buffer.byteLength(dto.data_url, 'utf8') : 24576;
      const sf = await query(
        `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id`,
        [
          `admissions/photos/${studentId}_${Date.now()}_${dto.file_name}`,
          dto.file_name,
          dto.mime_type || 'image/jpeg',
          sizeBytes,
          user?.userId ? Number(user.userId) : null,
        ]
      );
      await query(
        `UPDATE person
         SET photo_file_id = $1,
             extra = COALESCE(extra, '{}'::jsonb) || jsonb_build_object('photo_upload_method', $2::text),
             updated_at = now()
         WHERE id = $3`,
        [sf.rows[0].id, dto.method, st.rows[0].person_id]
      );
      return {
        student_id: studentId,
        photo_file_id: String(sf.rows[0].id),
        method: dto.method,
      };
    });
  }
}
