import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import crypto from 'crypto';
import { TenantDbService } from '../database/tenant-db.service.js';
import { AdmissionsCoreService } from './admissions-core.service.js';
import {
  CreateProfileTemplateDto,
  UpdateProfileTemplateDto,
  AssignProfileTemplateDto,
  CreateProfileChangeRequestDto,
  ReviewProfileChangeRequestDto,
  CreatePersonDocumentDto,
  VerifyPersonDocumentDto,
  UpsertAdmissionLookupDto,
  UpsertAdmissionSeriesDto,
  UpsertAdmissionDocumentTemplateDto,
  UpsertAdmissionMessageTemplateDto,
  UpdateAdmissionsSettingsDto,
  CreateAdmissionApiKeyDto,
  CreateAdmissionAllowedOriginDto,
  ExternalAdmissionLeadDto,
} from './dto/admissions.dto.js';

@Injectable()
export class AdmissionsOperationsService {
  constructor(
    private tenantDb: TenantDbService,
    private coreService: AdmissionsCoreService
  ) {}

  // =========================================================================
  // 1. PROFILE TEMPLATES, CHANGE REQUESTS & STUDENT WEB PROFILE
  // =========================================================================

  async listProfileTemplates(appliesTo: string = 'student') {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT * FROM profile_template
         WHERE ($1::text IS NULL OR applies_to = $1)
         ORDER BY id DESC`,
        [appliesTo === 'all' ? null : appliesTo]
      );
      return res.rows.map((r: any) => ({
        ...r,
        id: String(r.id),
        assigned_count: Array.isArray(r.fields?.assigned_student_ids) ? r.fields.assigned_student_ids.length : 0,
      }));
    });
  }

  async getProfileTemplate(id: string): Promise<Record<string, any>> {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`SELECT * FROM profile_template WHERE id = $1`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Profile Template Not Found', code: 'PROFILE_TEMPLATE_NOT_FOUND', message: `Template '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return { ...res.rows[0], id: String(res.rows[0].id) };
    });
  }

  async createProfileTemplate(dto: CreateProfileTemplateDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `INSERT INTO profile_template (applies_to, name, fields)
         VALUES ($1, $2, $3::jsonb)
         RETURNING *`,
        [dto.applies_to || 'student', dto.name.trim(), JSON.stringify(dto.fields || { sections: [] })]
      );
      return { ...res.rows[0], id: String(res.rows[0].id) };
    });
  }

  async updateProfileTemplate(id: string, dto: UpdateProfileTemplateDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE profile_template
         SET name = COALESCE($1, name),
             fields = COALESCE($2::jsonb, fields)
         WHERE id = $3
         RETURNING *`,
        [dto.name?.trim() ?? null, dto.fields ? JSON.stringify(dto.fields) : null, Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Profile Template Not Found', code: 'PROFILE_TEMPLATE_NOT_FOUND', message: `Template '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return { ...res.rows[0], id: String(res.rows[0].id) };
    });
  }

  async deleteProfileTemplate(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`DELETE FROM profile_template WHERE id = $1 RETURNING id`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Profile Template Not Found', code: 'PROFILE_TEMPLATE_NOT_FOUND', message: `Template '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id };
    });
  }

  async assignProfileTemplate(templateId: string, dto: AssignProfileTemplateDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const tmpl = await this.getProfileTemplate(templateId);
      let studentIds = (dto.student_ids || []).map((x) => Number(x));
      if (dto.section_id) {
        const secStuds = await query(
          `SELECT student_id FROM student_enrollment WHERE section_id = $1 AND status = 'active'`,
          [Number(dto.section_id)]
        );
        studentIds = [...new Set([...studentIds, ...secStuds.rows.map((r: any) => Number(r.student_id))])];
      }

      for (const sid of studentIds) {
        await query(
          `UPDATE person p
           SET extra = COALESCE(p.extra, '{}'::jsonb) || jsonb_build_object('profile_template_id', $1::text)
           FROM student s
           WHERE s.id = $2 AND p.id = s.person_id`,
          [String(templateId), sid]
        );
      }

      const existingIds: number[] = Array.isArray(tmpl.fields?.assigned_student_ids)
        ? tmpl.fields.assigned_student_ids.map((x: any) => Number(x))
        : [];
      const mergedIds = [...new Set([...existingIds, ...studentIds])];
      const nextFields = { ...(tmpl.fields || {}), assigned_student_ids: mergedIds };

      await query(`UPDATE profile_template SET fields = $1::jsonb WHERE id = $2`, [
        JSON.stringify(nextFields),
        Number(templateId),
      ]);

      return { template_id: templateId, assigned_students: studentIds.length, total_assigned: mergedIds.length };
    });
  }

  async unassignProfileTemplate(templateId: string, dto: AssignProfileTemplateDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const tmpl = await this.getProfileTemplate(templateId);
      const removeIds = new Set((dto.student_ids || []).map((x) => Number(x)));
      for (const sid of removeIds) {
        await query(
          `UPDATE person p
           SET extra = COALESCE(p.extra, '{}'::jsonb) - 'profile_template_id'
           FROM student s
           WHERE s.id = $1 AND p.id = s.person_id AND p.extra->>'profile_template_id' = $2`,
          [sid, String(templateId)]
        );
      }
      const existingIds: number[] = Array.isArray(tmpl.fields?.assigned_student_ids)
        ? tmpl.fields.assigned_student_ids.map((x: any) => Number(x))
        : [];
      const nextIds = removeIds.size > 0 ? existingIds.filter((id) => !removeIds.has(id)) : [];
      const nextFields = { ...(tmpl.fields || {}), assigned_student_ids: nextIds };
      await query(`UPDATE profile_template SET fields = $1::jsonb WHERE id = $2`, [
        JSON.stringify(nextFields),
        Number(templateId),
      ]);
      return { template_id: templateId, remaining_assigned: nextIds.length };
    });
  }

  async exportStudentProfiles(templateId?: string, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT s.admission_no, s.prn, s.abc_id,
                p.first_name, p.last_name, p.email, p.phone,
                p.extra->>'regional_name' AS regional_name,
                p.extra->>'blood_group' AS blood_group,
                p.extra->>'profile_template_id' AS profile_template_id,
                p.address->>'district' AS district,
                s.domicile_state
         FROM student s
         JOIN person p ON p.id = s.person_id
         WHERE ($1::text IS NULL OR p.extra->>'profile_template_id' = $1)
         ORDER BY s.admission_no ASC`,
        [templateId || null]
      );
      const headers = ['admission_no', 'prn', 'abc_id', 'first_name', 'last_name', 'regional_name', 'blood_group', 'email', 'phone', 'district', 'domicile_state', 'profile_template_id'];
      const lines = [headers.join(',')];
      for (const r of res.rows) {
        lines.push(headers.map((h) => this.coreService.escapeCsv((r as any)[h])).join(','));
      }
      const csv = lines.join('\n');
      const exp = await this.coreService.recordExportJobInTx(query, 'student_profiles', 'csv', { template_id: templateId }, Buffer.from(csv, 'utf8'), user?.userId);
      return { export_job_id: exp.jobId, total: res.rows.length, csv };
    });
  }

  // Profile Change Requests & Workflow Approval History (profile_change_request)
  async listProfileChangeRequests(status?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT pcr.*,
                p.first_name || ' ' || COALESCE(p.last_name, '') AS person_name,
                p.email, p.phone,
                s.id AS student_id, s.admission_no,
                rp.first_name || ' ' || COALESCE(rp.last_name, '') AS reviewed_by_name
         FROM profile_change_request pcr
         JOIN person p ON p.id = pcr.person_id
         LEFT JOIN student s ON s.person_id = p.id
         LEFT JOIN app_user ru ON ru.id = pcr.reviewed_by
         LEFT JOIN person rp ON rp.id = ru.person_id
         WHERE ($1::text IS NULL OR pcr.status = $1)
         ORDER BY pcr.created_at DESC, pcr.id DESC`,
        [status && status !== 'all' ? status : null]
      );
      return res.rows.map((r: any) => ({
        ...r,
        id: String(r.id),
        created_at_ist: this.coreService.formatIstDateTime(r.created_at),
      }));
    });
  }

  async getProfileChangeRequest(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT pcr.*, p.first_name || ' ' || COALESCE(p.last_name, '') AS person_name, s.admission_no
         FROM profile_change_request pcr
         JOIN person p ON p.id = pcr.person_id
         LEFT JOIN student s ON s.person_id = p.id
         WHERE pcr.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Change Request Not Found', code: 'PROFILE_CHANGE_NOT_FOUND', message: `Change request '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      const actions = await query(
        `SELECT wa.id, wa.step, wa.decision, wa.remark, wa.acted_at,
                ap.first_name || ' ' || COALESCE(ap.last_name, '') AS actor_name
         FROM workflow_instance wi
         JOIN workflow_definition wd ON wd.id = wi.definition_id
         JOIN workflow_action wa ON wa.instance_id = wi.id
         JOIN app_user u ON u.id = wa.actor_id
         JOIN person ap ON ap.id = u.person_id
         WHERE wd.entity = 'profile_change_request' AND wi.entity_id = $1
         ORDER BY wa.acted_at DESC`,
        [Number(id)]
      );
      return {
        ...res.rows[0],
        id: String(res.rows[0].id),
        approval_history: actions.rows.map((a: any) => ({
          ...a,
          acted_at_ist: this.coreService.formatIstDateTime(a.acted_at),
        })),
      };
    });
  }

  async createProfileChangeRequest(dto: CreateProfileChangeRequestDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      let personId = dto.person_id ? Number(dto.person_id) : null;
      if (!personId && user?.userId) {
        const uRes = await query(`SELECT person_id FROM app_user WHERE id = $1`, [Number(user.userId)]);
        personId = uRes.rows[0]?.person_id ? Number(uRes.rows[0].person_id) : null;
      }
      if (!personId) {
        throw new HttpException(
          { title: 'Person Required', code: 'PERSON_REQUIRED', message: 'Could not resolve target person for profile change request' },
          HttpStatus.BAD_REQUEST
        );
      }

      const ins = await query(
        `INSERT INTO profile_change_request (person_id, changes, status)
         VALUES ($1, $2::jsonb, 'pending')
         RETURNING *`,
        [personId, JSON.stringify(dto.changes || {})]
      );
      const reqRow = ins.rows[0];

      // Start shared workflow_instance
      let wfDef = await query(`SELECT id FROM workflow_definition WHERE entity = 'profile_change_request' LIMIT 1`);
      let wfDefId = wfDef.rows[0]?.id;
      if (!wfDefId) {
        const createdDef = await query(
          `INSERT INTO workflow_definition (entity, name, steps)
           VALUES ('profile_change_request', 'Student Profile Change Approval', '[{"seq":1,"role_code":"college_admin"}]'::jsonb)
           RETURNING id`
        );
        wfDefId = createdDef.rows[0].id;
      }
      await query(
        `INSERT INTO workflow_instance (definition_id, entity_id, current_step, status)
         VALUES ($1, $2, 1, 'pending')`,
        [wfDefId, reqRow.id]
      );

      return { ...reqRow, id: String(reqRow.id) };
    });
  }

  async reviewProfileChangeRequest(id: string, dto: ReviewProfileChangeRequestDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const pcrRes = await query(`SELECT * FROM profile_change_request WHERE id = $1 FOR UPDATE`, [Number(id)]);
      if (pcrRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Change Request Not Found', code: 'PROFILE_CHANGE_NOT_FOUND', message: `Change request '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      const pcr = pcrRes.rows[0];
      const actorId = user?.userId ? Number(user.userId) : null;

      const upd = await query(
        `UPDATE profile_change_request
         SET status = $1, reviewed_by = $2
         WHERE id = $3
         RETURNING *`,
        [dto.decision, actorId, Number(id)]
      );

      // Apply approved changes directly to person + student
      if (dto.decision === 'approved') {
        const ch = pcr.changes || {};
        const pCur = (await query(`SELECT address, extra FROM person WHERE id = $1`, [pcr.person_id])).rows[0] || {};
        const nextAddr = {
          ...(pCur.address || {}),
          ...(ch.address_line !== undefined ? { line1: ch.address_line } : {}),
          ...(ch.district !== undefined ? { district: ch.district } : {}),
          ...(ch.city !== undefined ? { city: ch.city } : {}),
          ...(ch.state !== undefined ? { state: ch.state } : {}),
          ...(ch.pincode !== undefined ? { pincode: ch.pincode } : {}),
        };
        const nextExtra = { ...(pCur.extra || {}) };
        for (const [k, v] of Object.entries(ch)) {
          if (!['first_name', 'last_name', 'phone', 'email', 'abc_id'].includes(k)) {
            nextExtra[k] = v;
          }
        }

        await query(
          `UPDATE person
           SET first_name = COALESCE($1, first_name),
               last_name = COALESCE($2, last_name),
               phone = COALESCE($3, phone),
               email = COALESCE($4, email),
               address = $5::jsonb,
               extra = $6::jsonb,
               updated_at = now()
           WHERE id = $7`,
          [
            ch.first_name || null,
            ch.last_name || null,
            ch.phone || null,
            ch.email || null,
            JSON.stringify(nextAddr),
            JSON.stringify(nextExtra),
            pcr.person_id,
          ]
        );

        if (ch.abc_id) {
          await query(`UPDATE student SET abc_id = $1 WHERE person_id = $2`, [String(ch.abc_id), pcr.person_id]);
        }
      }

      // Record workflow_action
      if (actorId) {
        let wfDef = await query(`SELECT id FROM workflow_definition WHERE entity = 'profile_change_request' LIMIT 1`);
        let wfDefId = wfDef.rows[0]?.id;
        if (!wfDefId) {
          const ins = await query(
            `INSERT INTO workflow_definition (entity, name, steps)
             VALUES ('profile_change_request', 'Student Profile Change Approval', '[{"seq":1,"role_code":"college_admin"}]'::jsonb)
             RETURNING id`
          );
          wfDefId = ins.rows[0].id;
        }
        let wfInst = await query(
          `SELECT id FROM workflow_instance WHERE definition_id = $1 AND entity_id = $2 LIMIT 1`,
          [wfDefId, Number(id)]
        );
        let wfInstId = wfInst.rows[0]?.id;
        if (!wfInstId) {
          const insI = await query(
            `INSERT INTO workflow_instance (definition_id, entity_id, current_step, status)
             VALUES ($1, $2, 1, $3) RETURNING id`,
            [wfDefId, Number(id), dto.decision]
          );
          wfInstId = insI.rows[0].id;
        } else {
          await query(`UPDATE workflow_instance SET status = $1 WHERE id = $2`, [dto.decision, wfInstId]);
        }
        await query(
          `INSERT INTO workflow_action (instance_id, step, actor_id, decision, remark)
           VALUES ($1, 1, $2, $3, $4)`,
          [wfInstId, actorId, dto.decision, dto.remark || `Profile change ${dto.decision}`]
        );
      }

      return { ...upd.rows[0], id: String(upd.rows[0].id) };
    });
  }

  async deleteProfileChangeRequest(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`DELETE FROM profile_change_request WHERE id = $1 RETURNING id`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Not Found', code: 'PROFILE_CHANGE_NOT_FOUND', message: 'Profile change request not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id };
    });
  }

  // Student Web Surface: Profile(Student Web)
  async getMyStudentWebProfile(user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      if (!user?.userId) {
        throw new HttpException(
          { title: 'Unauthorized', code: 'UNAUTHORIZED', message: 'Authentication required' },
          HttpStatus.UNAUTHORIZED
        );
      }
      const uRes = await query(`SELECT person_id FROM app_user WHERE id = $1`, [Number(user.userId)]);
      const callerPersonId = uRes.rows[0]?.person_id;
      if (!callerPersonId) {
        throw new HttpException(
          { title: 'Profile Not Found', code: 'PERSON_NOT_FOUND', message: 'User profile not found' },
          HttpStatus.NOT_FOUND
        );
      }

      // Support Student OR Parent signed into child's account, or fallback to first student for admin preview
      let studRes = await query(
        `SELECT s.*, p.first_name, p.last_name, p.gender, p.date_of_birth, p.email, p.phone, p.address, p.extra
         FROM student s JOIN person p ON p.id = s.person_id
         WHERE s.person_id = $1
         LIMIT 1`,
        [callerPersonId]
      );
      if (studRes.rows.length === 0) {
        studRes = await query(
          `SELECT s.*, p.first_name, p.last_name, p.gender, p.date_of_birth, p.email, p.phone, p.address, p.extra
           FROM guardian g
           JOIN student s ON s.id = g.student_id
           JOIN person p ON p.id = s.person_id
           WHERE g.person_id = $1
           ORDER BY s.id ASC LIMIT 1`,
          [callerPersonId]
        );
      }
      if (studRes.rows.length === 0 && this.coreService.isAdminUser(user)) {
        studRes = await query(
          `SELECT s.*, p.first_name, p.last_name, p.gender, p.date_of_birth, p.email, p.phone, p.address, p.extra
           FROM student s JOIN person p ON p.id = s.person_id
           ORDER BY s.id ASC LIMIT 1`
        );
      }

      const student = studRes.rows[0] || null;
      const targetPersonId = student ? student.person_id : callerPersonId;

      const templateId = student?.extra?.profile_template_id;
      let templateRow: any = null;
      if (templateId) {
        const tr = await query(`SELECT * FROM profile_template WHERE id = $1`, [Number(templateId)]);
        templateRow = tr.rows[0] || null;
      }
      if (!templateRow) {
        const tr = await query(`SELECT * FROM profile_template WHERE applies_to = 'student' ORDER BY id ASC LIMIT 1`);
        templateRow = tr.rows[0] || null;
      }

      const requests = await query(
        `SELECT id, person_id, changes, status, created_at
         FROM profile_change_request
         WHERE person_id = $1
         ORDER BY created_at DESC, id DESC`,
        [targetPersonId]
      );

      const assignedApps = student
        ? await query(
            `SELECT fa.id AS assignment_id, fa.due_on, fd.id AS form_id, fd.title, fd.schema,
                    (SELECT fr.status FROM form_response fr WHERE fr.form_id = fd.id AND fr.student_id = $1 ORDER BY fr.id DESC LIMIT 1) AS submission_status
             FROM form_assignment fa
             JOIN form_definition fd ON fd.id = fa.form_id
             WHERE fd.is_active = true
               AND (
                 fa.student_id = $1
                 OR fa.section_id IN (SELECT section_id FROM student_enrollment WHERE student_id = $1 AND status = 'active')
               )
             ORDER BY fa.id DESC`,
            [student.id]
          )
        : { rows: [] };

      return {
        student: student ? { ...student, id: String(student.id), person_id: String(student.person_id) } : null,
        person_id: String(targetPersonId),
        template: templateRow ? { ...templateRow, id: String(templateRow.id) } : null,
        change_requests: requests.rows.map((r: any) => ({
          ...r,
          id: String(r.id),
          created_at_ist: this.coreService.formatIstDateTime(r.created_at),
        })),
        assigned_applications: assignedApps.rows.map((a: any) => ({
          ...a,
          due_on_ist: this.coreService.formatIstDate(a.due_on),
        })),
      };
    });
  }

  // =========================================================================
  // 2. STUDENT DOCUMENTS (person_document)
  // =========================================================================

  async listPersonDocuments(params: { status?: string; person_id?: string; search?: string }) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT pd.*,
                p.first_name || ' ' || COALESCE(p.last_name, '') AS person_name,
                s.id AS student_id, s.admission_no,
                lv.label AS document_type_label,
                sf.file_name, sf.mime_type, sf.size_bytes,
                vp.first_name || ' ' || COALESCE(vp.last_name, '') AS verified_by_name
         FROM person_document pd
         JOIN person p ON p.id = pd.person_id
         LEFT JOIN student s ON s.person_id = p.id
         LEFT JOIN lookup_value lv ON lv.id = pd.document_type_id
         LEFT JOIN stored_file sf ON sf.id = pd.file_id
         LEFT JOIN app_user vu ON vu.id = pd.verified_by
         LEFT JOIN person vp ON vp.id = vu.person_id
         WHERE ($1::text IS NULL OR pd.status = $1)
           AND ($2::bigint IS NULL OR pd.person_id = $2)
           AND ($3::text IS NULL OR pd.title ILIKE '%' || $3 || '%' OR p.first_name ILIKE '%' || $3 || '%' OR COALESCE(s.admission_no, '') ILIKE '%' || $3 || '%')
         ORDER BY pd.created_at DESC, pd.id DESC`,
        [
          params.status && params.status !== 'all' ? params.status : null,
          params.person_id ? Number(params.person_id) : null,
          params.search || null,
        ]
      );
      return res.rows.map((r: any) => ({
        ...r,
        id: String(r.id),
        created_at_ist: this.coreService.formatIstDateTime(r.created_at),
        verified_at_ist: this.coreService.formatIstDateTime(r.verified_at),
        download_url: `/api/v1/admissions/documents/${r.id}/download`,
      }));
    });
  }

  async getPersonDocument(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT pd.*, sf.file_name, sf.mime_type, sf.storage_key
         FROM person_document pd
         JOIN stored_file sf ON sf.id = pd.file_id
         WHERE pd.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Document Not Found', code: 'DOCUMENT_NOT_FOUND', message: `Document '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async createPersonDocument(dto: CreatePersonDocumentDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const fileName = dto.file_name || `${dto.title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.pdf`;
      const sizeBytes = dto.content_base64 ? Buffer.from(dto.content_base64, 'base64').byteLength : 65536;
      const sf = await query(
        `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id`,
        [
          `admissions/documents/${dto.person_id}_${Date.now()}_${fileName}`,
          fileName,
          dto.mime_type || 'application/pdf',
          sizeBytes,
          user?.userId ? Number(user.userId) : null,
        ]
      );
      const ins = await query(
        `INSERT INTO person_document (
           person_id, document_type_id, title, file_id, form_response_id, status, remarks
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [
          Number(dto.person_id),
          dto.document_type_id ? Number(dto.document_type_id) : null,
          dto.title.trim(),
          sf.rows[0].id,
          dto.form_response_id ? Number(dto.form_response_id) : null,
          dto.status || 'uploaded',
          dto.remarks || null,
        ]
      );
      return { ...ins.rows[0], id: String(ins.rows[0].id) };
    });
  }

  async verifyPersonDocument(id: string, dto: VerifyPersonDocumentDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const actorId = user?.userId ? Number(user.userId) : null;
      const res = await query(
        `UPDATE person_document
         SET status = $1,
             remarks = COALESCE($2, remarks),
             verified_by = CASE WHEN $1 IN ('verified', 'rejected') THEN $3 ELSE verified_by END,
             verified_at = CASE WHEN $1 IN ('verified', 'rejected') THEN now() ELSE verified_at END
         WHERE id = $4
         RETURNING *`,
        [dto.status, dto.remarks ?? null, actorId, Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Document Not Found', code: 'DOCUMENT_NOT_FOUND', message: `Document '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return { ...res.rows[0], id: String(res.rows[0].id) };
    });
  }

  async deletePersonDocument(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`DELETE FROM person_document WHERE id = $1 RETURNING id`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Document Not Found', code: 'DOCUMENT_NOT_FOUND', message: `Document '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id };
    });
  }

  async exportPersonDocuments(status?: string, user?: any) {
    const rows = await this.listPersonDocuments({ status });
    const headers = ['id', 'admission_no', 'person_name', 'title', 'document_type_label', 'status', 'verified_by_name', 'verified_at_ist', 'remarks'];
    const lines = [headers.join(',')];
    for (const r of rows) {
      lines.push(headers.map((h) => this.coreService.escapeCsv((r as any)[h])).join(','));
    }
    const csv = lines.join('\n');
    return this.tenantDb.execute(async ({ query }) => {
      const exp = await this.coreService.recordExportJobInTx(query, 'person_documents', 'csv', { status }, Buffer.from(csv, 'utf8'), user?.userId);
      return { export_job_id: exp.jobId, csv };
    });
  }

  // =========================================================================
  // 3. SETTINGS (lookup_value, number_series, document_template, message_template, module_setting)
  // =========================================================================

  async getSettingsOverview() {
    return this.tenantDb.execute(async ({ query }) => {
      const [settings, lookups, series, docTemplates, msgTemplates] = await Promise.all([
        this.coreService.getAdmissionsSettingsInTx(query),
        query(
          `SELECT lv.*, p.label AS parent_label
           FROM lookup_value lv
           LEFT JOIN lookup_value p ON p.id = lv.parent_id
           WHERE lv.list_code IN (
             'admission_type','admission_batch','admission_status','caste_category',
             'payment_category','religion','student_type','document_type','blood_group','nationality'
           )
           ORDER BY lv.list_code ASC, lv.sort_order ASC, lv.id ASC`
        ),
        query(
          `SELECT ns.*, ay.label AS academic_year_label
           FROM number_series ns
           LEFT JOIN academic_year ay ON ay.id = ns.academic_year_id
           WHERE ns.purpose IN ('admission', 'grn', 'student_erp_id', 'other')
           ORDER BY ns.purpose ASC, ns.id ASC`
        ),
        query(
          `SELECT * FROM document_template
           WHERE module_code = 'admissions'
           ORDER BY kind ASC, id ASC`
        ),
        query(
          `SELECT mt.*, ss.sender_id AS sender_header
           FROM message_template mt
           LEFT JOIN sms_sender_id ss ON ss.id = mt.sender_id
           ORDER BY mt.id DESC`
        ),
      ]);

      return {
        settings,
        lookups: lookups.rows,
        numberSeries: series.rows,
        documentTemplates: docTemplates.rows,
        messageTemplates: msgTemplates.rows,
      };
    });
  }

  async updateAdmissionsSettings(dto: UpdateAdmissionsSettingsDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const current = await this.coreService.getAdmissionsSettingsInTx(query);
      const merged = { ...current, ...dto };
      await query(
        `INSERT INTO module_setting (module_code, key, value, updated_by, updated_at)
         VALUES ('admissions', 'admission_settings', $1::jsonb, $2, now())
         ON CONFLICT (institution_id, module_code, key)
         DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
        [JSON.stringify(merged), user?.userId ? Number(user.userId) : null]
      );
      return merged;
    });
  }

  async createLookup(dto: UpsertAdmissionLookupDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const code = dto.code?.trim() || dto.label.trim().toLowerCase().replace(/[^a-z0-9+_-]+/g, '_');
      const res = await query(
        `INSERT INTO lookup_value (list_code, code, label, parent_id, sort_order, is_active, meta)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
         RETURNING *`,
        [
          dto.list_code,
          code,
          dto.label.trim(),
          dto.parent_id ? Number(dto.parent_id) : null,
          dto.sort_order ?? 0,
          dto.is_active ?? true,
          JSON.stringify(dto.meta || {}),
        ]
      );
      return res.rows[0];
    });
  }

  async updateLookup(id: string, dto: Partial<UpsertAdmissionLookupDto>) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE lookup_value
         SET label = COALESCE($1, label),
             code = COALESCE($2, code),
             parent_id = CASE WHEN $3::boolean THEN $4 ELSE parent_id END,
             sort_order = COALESCE($5, sort_order),
             is_active = COALESCE($6, is_active)
         WHERE id = $7
         RETURNING *`,
        [
          dto.label?.trim() ?? null,
          dto.code?.trim() ?? null,
          dto.parent_id !== undefined,
          dto.parent_id ? Number(dto.parent_id) : null,
          dto.sort_order ?? null,
          dto.is_active ?? null,
          Number(id),
        ]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Lookup Not Found', code: 'LOOKUP_NOT_FOUND', message: 'Master list entry not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async deleteLookup(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      // Remove sub-categories first if hierarchical parent
      await query(`DELETE FROM lookup_value WHERE parent_id = $1`, [Number(id)]);
      try {
        const res = await query(`DELETE FROM lookup_value WHERE id = $1 RETURNING id`, [Number(id)]);
        if (res.rows.length === 0) {
          throw new HttpException(
            { title: 'Lookup Not Found', code: 'LOOKUP_NOT_FOUND', message: 'Master list entry not found' },
            HttpStatus.NOT_FOUND
          );
        }
        return { deleted: true, id };
      } catch {
        const upd = await query(`UPDATE lookup_value SET is_active = false WHERE id = $1 RETURNING *`, [Number(id)]);
        return { deactivated: true, item: upd.rows[0] };
      }
    });
  }

  async createNumberSeries(dto: UpsertAdmissionSeriesDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const progIds = dto.program_ids ? dto.program_ids.map((x) => Number(x)) : null;
      const res = await query(
        `INSERT INTO number_series (purpose, name, prefix, suffix, next_number, pad_to, academic_year_id, program_ids, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::bigint[], $9)
         RETURNING *`,
        [
          dto.purpose,
          dto.name.trim(),
          dto.prefix ?? '',
          dto.suffix ?? '',
          dto.next_number ?? 1,
          dto.pad_to ?? 4,
          dto.academic_year_id ? Number(dto.academic_year_id) : null,
          progIds,
          dto.is_active ?? true,
        ]
      );
      return res.rows[0];
    });
  }

  async updateNumberSeries(id: string, dto: Partial<UpsertAdmissionSeriesDto>) {
    return this.tenantDb.execute(async ({ query }) => {
      const progIds = dto.program_ids !== undefined ? (dto.program_ids ? dto.program_ids.map((x) => Number(x)) : []) : null;
      const res = await query(
        `UPDATE number_series
         SET name = COALESCE($1, name),
             prefix = COALESCE($2, prefix),
             suffix = COALESCE($3, suffix),
             next_number = COALESCE($4, next_number),
             pad_to = COALESCE($5, pad_to),
             program_ids = COALESCE($6::bigint[], program_ids),
             is_active = COALESCE($7, is_active)
         WHERE id = $8
         RETURNING *`,
        [
          dto.name?.trim() ?? null,
          dto.prefix ?? null,
          dto.suffix ?? null,
          dto.next_number ?? null,
          dto.pad_to ?? null,
          progIds,
          dto.is_active ?? null,
          Number(id),
        ]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Series Not Found', code: 'SERIES_NOT_FOUND', message: 'Number series not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async deleteNumberSeries(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      try {
        const res = await query(`DELETE FROM number_series WHERE id = $1 RETURNING id`, [Number(id)]);
        if (res.rows.length === 0) {
          throw new HttpException(
            { title: 'Series Not Found', code: 'SERIES_NOT_FOUND', message: 'Number series not found' },
            HttpStatus.NOT_FOUND
          );
        }
        return { deleted: true, id };
      } catch {
        const upd = await query(`UPDATE number_series SET is_active = false WHERE id = $1 RETURNING *`, [Number(id)]);
        return { deactivated: true, item: upd.rows[0] };
      }
    });
  }

  async createDocumentTemplate(dto: UpsertAdmissionDocumentTemplateDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `INSERT INTO document_template (
           module_code, kind, name, page_size, orientation, layout, body_html, parameters, is_default, is_active, created_by
         )
         VALUES ('admissions', $1, $2, $3, $4, $5::jsonb, $6, $7::text[], $8, $9, $10)
         RETURNING *`,
        [
          dto.kind,
          dto.name.trim(),
          dto.page_size || 'A4',
          dto.orientation || 'portrait',
          JSON.stringify(dto.layout || {}),
          dto.body_html || '<div>{{content_html}}</div>',
          dto.parameters || ['institute_name', 'applicant_name', 'content_html'],
          Boolean(dto.is_default ?? false),
          dto.is_active ?? true,
          user?.userId ? Number(user.userId) : null,
        ]
      );
      return res.rows[0];
    });
  }

  async updateDocumentTemplate(id: string, dto: Partial<UpsertAdmissionDocumentTemplateDto>) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE document_template
         SET name = COALESCE($1, name),
             page_size = COALESCE($2, page_size),
             orientation = COALESCE($3, orientation),
             layout = COALESCE($4::jsonb, layout),
             body_html = COALESCE($5, body_html),
             is_default = COALESCE($6, is_default),
             is_active = COALESCE($7, is_active)
         WHERE id = $8 AND module_code = 'admissions'
         RETURNING *`,
        [
          dto.name?.trim() ?? null,
          dto.page_size ?? null,
          dto.orientation ?? null,
          dto.layout ? JSON.stringify(dto.layout) : null,
          dto.body_html ?? null,
          dto.is_default ?? null,
          dto.is_active ?? null,
          Number(id),
        ]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Template Not Found', code: 'DOCUMENT_TEMPLATE_NOT_FOUND', message: 'Document template not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async createMessageTemplate(dto: UpsertAdmissionMessageTemplateDto) {
    if (dto.name.trim().length > 250) {
      throw new HttpException(
        { title: 'Title Too Long', code: 'TEMPLATE_TITLE_TOO_LONG', message: 'Template title supports up to 250 characters' },
        HttpStatus.BAD_REQUEST
      );
    }
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `INSERT INTO message_template (channel, name, body, dlt_template_id, is_approved, sender_id)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [
          dto.channel,
          dto.name.trim(),
          dto.body,
          dto.dlt_template_id || null,
          dto.is_approved ?? true,
          dto.sender_id ? Number(dto.sender_id) : null,
        ]
      );
      return res.rows[0];
    });
  }

  async updateMessageTemplate(id: string, dto: Partial<UpsertAdmissionMessageTemplateDto>) {
    if (dto.name && dto.name.trim().length > 250) {
      throw new HttpException(
        { title: 'Title Too Long', code: 'TEMPLATE_TITLE_TOO_LONG', message: 'Template title supports up to 250 characters' },
        HttpStatus.BAD_REQUEST
      );
    }
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE message_template
         SET name = COALESCE($1, name),
             body = COALESCE($2, body),
             dlt_template_id = COALESCE($3, dlt_template_id),
             is_approved = COALESCE($4, is_approved)
         WHERE id = $5
         RETURNING *`,
        [dto.name?.trim() ?? null, dto.body ?? null, dto.dlt_template_id ?? null, dto.is_approved ?? null, Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Message Template Not Found', code: 'MESSAGE_TEMPLATE_NOT_FOUND', message: 'Message template not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  // =========================================================================
  // 4. REPORTS CENTER — ALL 20 ADMISSION REPORTS + CSV EXPORT + PDF PRINT
  // =========================================================================

  getReportCatalog() {
    return [
      { code: 'admission_list', title: 'Admission List Report (Configurable Columns & Advanced Filters)' },
      { code: 'category_wise', title: 'Category-wise Admission Report' },
      { code: 'admission_type_wise', title: 'Admission Type-wise Admission Report' },
      { code: 'excess_refund', title: 'Excess Refund Amount Report (Student-wise Total Excess)' },
      { code: 'form_response', title: 'Admission Form Response Report (Active / Inactive Filter)' },
      { code: 'gender_wise', title: 'Enhanced Student Gender Distribution Report (with Religion-wise Count)' },
      { code: 'group_details', title: 'Admission Group Details Report' },
      { code: 'locked_unlocked', title: 'Locked / Unlocked Student Report (with Mandatory Remarks Action)' },
      { code: 'dept_semester_count', title: 'Department Semester-wise Students Count Report' },
      { code: 'avg_enrollment_pct', title: 'Average Enrollment Percentage Report' },
      { code: 'seats_filled_vs_reserved', title: 'Average Percentage of Seats Filled vs Seats Reserved by Category' },
      { code: 'ay_student_count', title: 'Academic Year-wise Student Count Report' },
      { code: 'ay_payment_category_count', title: 'Academic Year-wise Payment Category-wise Student Count Report' },
      { code: 'roll_call_list', title: 'Student Roll Call List Report' },
      { code: 'ay_category_count', title: 'Academic Year-wise Category-wise Student Count Report' },
      { code: 'category_gender_combined', title: 'Category-wise & Gender-wise Combined Admission Report' },
      { code: 'type_category_gender_seats', title: 'Admission Type-wise Category, Gender & Avg % of Seats Filled Report' },
      { code: 'daily_admission', title: 'Daily Admission Report' },
      { code: 'location_wise', title: 'Location-wise Admission Report (State / District / City)' },
      { code: 'credential_email_history', title: 'Credential Email History Report – Admission Module' },
    ];
  }

  async runReport(reportCode: string, filters: Record<string, any>) {
    return this.tenantDb.execute(async ({ query }) => {
      const progId = filters.program_id && filters.program_id !== 'all' ? Number(filters.program_id) : null;
      const secId = filters.section_id && filters.section_id !== 'all' ? Number(filters.section_id) : null;
      const deptId = filters.department_id && filters.department_id !== 'all' ? Number(filters.department_id) : null;
      const payCatId =
        filters.payment_category_id && filters.payment_category_id !== 'all' ? Number(filters.payment_category_id) : null;
      const ayId =
        filters.academic_year_id && filters.academic_year_id !== 'all' ? Number(filters.academic_year_id) : null;

      switch (reportCode) {
        case 'category_wise': {
          const r = await query(
            `SELECT COALESCE(lv.label, s.category, 'General / Open') AS category_name,
                    p.name AS parent_group_name,
                    sec.name AS group_name,
                    COUNT(*) AS student_count
             FROM student s
             LEFT JOIN lookup_value lv ON lv.id = s.caste_category_id
             LEFT JOIN student_enrollment se ON se.student_id = s.id AND se.status = 'active'
             LEFT JOIN section sec ON sec.id = se.section_id
             LEFT JOIN batch b ON b.id = sec.batch_id
             LEFT JOIN program p ON p.id = COALESCE(b.program_id, NULLIF(s.custom_fields->>'program_id', '')::bigint)
             WHERE s.status = 'active'
               AND ($1::bigint IS NULL OR p.id = $1)
               AND ($2::bigint IS NULL OR sec.id = $2)
             GROUP BY 1, 2, 3
             ORDER BY student_count DESC`,
            [progId, secId]
          );
          return { reportCode, columns: ['category_name', 'parent_group_name', 'group_name', 'student_count'], rows: r.rows };
        }

        case 'admission_type_wise': {
          const r = await query(
            `SELECT COALESCE(lv.label, 'Regular / Unspecified') AS admission_type,
                    p.name AS parent_group_name,
                    COUNT(*) AS student_count
             FROM student s
             LEFT JOIN lookup_value lv ON lv.id = s.admission_type_id
             LEFT JOIN student_enrollment se ON se.student_id = s.id AND se.status = 'active'
             LEFT JOIN section sec ON sec.id = se.section_id
             LEFT JOIN batch b ON b.id = sec.batch_id
             LEFT JOIN program p ON p.id = COALESCE(b.program_id, NULLIF(s.custom_fields->>'program_id', '')::bigint)
             WHERE s.status = 'active'
               AND ($1::bigint IS NULL OR p.id = $1)
               AND ($2::bigint IS NULL OR sec.id = $2)
             GROUP BY 1, 2
             ORDER BY student_count DESC`,
            [progId, secId]
          );
          return { reportCode, columns: ['admission_type', 'parent_group_name', 'student_count'], rows: r.rows };
        }

        case 'excess_refund': {
          const r = await query(
            `SELECT s.id AS student_id, s.admission_no,
                    per.first_name || ' ' || COALESCE(per.last_name, '') AS student_name,
                    prog.name AS parent_group_name,
                    COALESCE((SELECT SUM(swe.amount) FROM student_wallet_entry swe WHERE swe.student_id = s.id), 0) AS wallet_excess,
                    COALESCE((SELECT SUM(ob.amount) FROM opening_balance ob WHERE ob.student_id = s.id AND ob.kind = 'excess'), 0) AS opening_excess
             FROM student s
             JOIN person per ON per.id = s.person_id
             LEFT JOIN student_enrollment se ON se.student_id = s.id AND se.status = 'active'
             LEFT JOIN section sec ON sec.id = se.section_id
             LEFT JOIN batch b ON b.id = sec.batch_id
             LEFT JOIN program prog ON prog.id = COALESCE(b.program_id, NULLIF(s.custom_fields->>'program_id', '')::bigint)
             WHERE ($1::bigint IS NULL OR prog.id = $1)
               AND ($2::bigint IS NULL OR sec.id = $2)
             ORDER BY s.admission_no ASC`,
            [progId, secId]
          );
          const rows = r.rows
            .map((x: any) => {
              const totalPaise = this.coreService.toPaise(x.wallet_excess) + this.coreService.toPaise(x.opening_excess);
              return {
                student_id: String(x.student_id),
                admission_no: x.admission_no,
                student_name: x.student_name,
                parent_group_name: x.parent_group_name || 'Unassigned',
                total_excess_amount_inr: this.coreService.paiseToRupees(totalPaise),
              };
            })
            .filter((x: any) => this.coreService.toPaise(x.total_excess_amount_inr) > 0n || filters.include_zero === 'true');
          return {
            reportCode,
            columns: ['admission_no', 'student_name', 'parent_group_name', 'total_excess_amount_inr'],
            rows,
          };
        }

        case 'form_response': {
          const isActiveFilter =
            filters.is_active === 'true' ? true : filters.is_active === 'false' ? false : null;
          const r = await query(
            `SELECT fr.id, fd.title AS form_title,
                    COALESCE(fr.answers->>'applicant_name', 'Applicant #' || fr.id) AS applicant_name,
                    fr.status, fr.evaluated_score, fr.amount_due, fr.is_active,
                    CASE WHEN fr.student_id IS NOT NULL THEN 'Registered' ELSE 'Pending' END AS registration_status,
                    fr.submitted_at
             FROM form_response fr
             JOIN form_definition fd ON fd.id = fr.form_id
             WHERE ($1::boolean IS NULL OR fr.is_active = $1)
             ORDER BY fr.submitted_at DESC`,
            [isActiveFilter]
          );
          return {
            reportCode,
            columns: ['id', 'form_title', 'applicant_name', 'status', 'evaluated_score', 'amount_due', 'registration_status', 'is_active'],
            rows: r.rows,
          };
        }

        case 'gender_wise': {
          const r = await query(
            `SELECT COALESCE(prog.name, 'All Programmes') AS parent_group_name,
                    COALESCE(lv_rel.label, 'Unspecified') AS religion,
                    COUNT(*) FILTER (WHERE LOWER(per.gender) = 'male') AS male_count,
                    COUNT(*) FILTER (WHERE LOWER(per.gender) = 'female') AS female_count,
                    COUNT(*) FILTER (WHERE LOWER(COALESCE(per.gender, '')) NOT IN ('male', 'female')) AS other_count,
                    COUNT(*) AS total_students
             FROM student s
             JOIN person per ON per.id = s.person_id
             LEFT JOIN lookup_value lv_rel ON lv_rel.id = s.religion_id
             LEFT JOIN student_enrollment se ON se.student_id = s.id AND se.status = 'active'
             LEFT JOIN section sec ON sec.id = se.section_id
             LEFT JOIN batch b ON b.id = sec.batch_id
             LEFT JOIN program prog ON prog.id = COALESCE(b.program_id, NULLIF(s.custom_fields->>'program_id', '')::bigint)
             WHERE s.status = 'active'
               AND ($1::bigint IS NULL OR prog.id = $1)
               AND ($2::bigint IS NULL OR sec.id = $2)
             GROUP BY 1, 2
             ORDER BY total_students DESC`,
            [progId, secId]
          );
          return {
            reportCode,
            columns: ['parent_group_name', 'religion', 'male_count', 'female_count', 'other_count', 'total_students'],
            rows: r.rows,
          };
        }

        case 'group_details': {
          const r = await query(
            `SELECT d.name AS department_name, p.code AS program_code, p.name AS parent_group_name,
                    b.start_year || '-' || b.end_year AS batch_years,
                    t.name AS semester_name, sec.name AS group_name, sec.is_active,
                    COUNT(se.student_id) FILTER (WHERE se.status = 'active') AS active_students
             FROM section sec
             JOIN batch b ON b.id = sec.batch_id
             JOIN program p ON p.id = b.program_id
             JOIN department d ON d.id = p.department_id
             JOIN term t ON t.id = sec.term_id
             LEFT JOIN student_enrollment se ON se.section_id = sec.id
             WHERE ($1::bigint IS NULL OR p.id = $1)
               AND ($2::bigint IS NULL OR sec.id = $2)
             GROUP BY d.name, p.code, p.name, b.start_year, b.end_year, t.name, sec.name, sec.is_active
             ORDER BY p.code ASC, sec.name ASC`,
            [progId, secId]
          );
          return {
            reportCode,
            columns: ['department_name', 'program_code', 'parent_group_name', 'batch_years', 'semester_name', 'group_name', 'is_active', 'active_students'],
            rows: r.rows,
          };
        }

        case 'locked_unlocked': {
          const lockFilter =
            filters.is_login_locked === 'true' ? true : filters.is_login_locked === 'false' ? false : null;
          const r = await query(
            `SELECT s.id AS student_id, s.admission_no,
                    per.first_name || ' ' || COALESCE(per.last_name, '') AS student_name,
                    prog.name AS parent_group_name, sec.name AS group_name,
                    s.is_login_locked,
                    (SELECT h.reason FROM student_status_history h
                     WHERE h.student_id = s.id AND h.change_kind IN ('locked', 'unlocked')
                     ORDER BY h.changed_at DESC LIMIT 1) AS latest_remarks
             FROM student s
             JOIN person per ON per.id = s.person_id
             LEFT JOIN student_enrollment se ON se.student_id = s.id AND se.status = 'active'
             LEFT JOIN section sec ON sec.id = se.section_id
             LEFT JOIN batch b ON b.id = sec.batch_id
             LEFT JOIN program prog ON prog.id = COALESCE(b.program_id, NULLIF(s.custom_fields->>'program_id', '')::bigint)
             WHERE ($1::boolean IS NULL OR s.is_login_locked = $1)
               AND ($2::bigint IS NULL OR prog.id = $2)
               AND ($3::bigint IS NULL OR sec.id = $3)
             ORDER BY s.is_login_locked DESC, s.admission_no ASC`,
            [lockFilter, progId, secId]
          );
          return {
            reportCode,
            columns: ['student_id', 'admission_no', 'student_name', 'parent_group_name', 'group_name', 'is_login_locked', 'latest_remarks'],
            rows: r.rows,
          };
        }

        case 'dept_semester_count': {
          const r = await query(
            `SELECT d.name AS department_name, t.name AS semester_name,
                    COUNT(DISTINCT se.student_id) AS student_count
             FROM department d
             JOIN program p ON p.department_id = d.id
             JOIN batch b ON b.program_id = p.id
             JOIN section sec ON sec.batch_id = b.id
             JOIN term t ON t.id = sec.term_id
             LEFT JOIN student_enrollment se ON se.section_id = sec.id AND se.status = 'active'
             WHERE ($1::bigint IS NULL OR d.id = $1)
             GROUP BY d.name, t.name
             ORDER BY d.name ASC, t.name ASC`,
            [deptId]
          );
          return { reportCode, columns: ['department_name', 'semester_name', 'student_count'], rows: r.rows };
        }

        case 'avg_enrollment_pct':
        case 'seats_filled_vs_reserved': {
          const caps = await this.coreService.listIntakeCapacities({
            academic_year_id: ayId ? String(ayId) : undefined,
            program_id: progId ? String(progId) : undefined,
          });
          const rows = caps
            .filter((c: any) => (reportCode === 'seats_filled_vs_reserved' ? c.category_id !== null || caps.length <= 2 : c.category_id === null))
            .map((c: any) => ({
              academic_year: c.academic_year_label,
              program_code: c.program_code,
              parent_group_name: c.program_name,
              category: c.category_label || 'Overall Sanctioned Seats',
              reserved_seats: c.seats,
              admitted_students: c.admitted_count,
              enrollment_pct: `${c.fill_pct}%`,
            }));
          return {
            reportCode,
            columns: ['academic_year', 'program_code', 'parent_group_name', 'category', 'reserved_seats', 'admitted_students', 'enrollment_pct'],
            rows,
          };
        }

        case 'ay_student_count': {
          const r = await query(
            `SELECT COALESCE(ay.label, EXTRACT(YEAR FROM s.admitted_on)::text, 'Current AY') AS academic_year,
                    COUNT(DISTINCT s.id) AS student_count
             FROM student s
             LEFT JOIN student_enrollment se ON se.student_id = s.id
             LEFT JOIN section sec ON sec.id = se.section_id
             LEFT JOIN term t ON t.id = sec.term_id
             LEFT JOIN academic_year ay ON ay.id = COALESCE(t.academic_year_id, NULLIF(s.custom_fields->>'academic_year_id', '')::bigint)
             WHERE s.status = 'active'
             GROUP BY 1 ORDER BY 1 DESC`
          );
          return { reportCode, columns: ['academic_year', 'student_count'], rows: r.rows };
        }

        case 'ay_payment_category_count': {
          const r = await query(
            `SELECT COALESCE(ay.label, '2026-27') AS academic_year,
                    COALESCE(lv.label, 'Regular Fee') AS payment_category,
                    COUNT(DISTINCT s.id) AS student_count
             FROM student s
             LEFT JOIN lookup_value lv ON lv.id = s.payment_category_id
             LEFT JOIN student_enrollment se ON se.student_id = s.id
             LEFT JOIN section sec ON sec.id = se.section_id
             LEFT JOIN term t ON t.id = sec.term_id
             LEFT JOIN academic_year ay ON ay.id = t.academic_year_id
             WHERE s.status = 'active'
             GROUP BY 1, 2 ORDER BY 1 DESC, student_count DESC`
          );
          return { reportCode, columns: ['academic_year', 'payment_category', 'student_count'], rows: r.rows };
        }

        case 'roll_call_list': {
          const r = await query(
            `SELECT s.serial_no, s.roll_no, s.admission_no, s.prn,
                    per.first_name || ' ' || COALESCE(per.last_name, '') AS student_name,
                    prog.name AS parent_group_name, sec.name AS group_name
             FROM student s
             JOIN person per ON per.id = s.person_id
             LEFT JOIN student_enrollment se ON se.student_id = s.id AND se.status = 'active'
             LEFT JOIN section sec ON sec.id = se.section_id
             LEFT JOIN batch b ON b.id = sec.batch_id
             LEFT JOIN program prog ON prog.id = COALESCE(b.program_id, NULLIF(s.custom_fields->>'program_id', '')::bigint)
             WHERE s.status = 'active'
               AND ($1::bigint IS NULL OR prog.id = $1)
               AND ($2::bigint IS NULL OR sec.id = $2)
             ORDER BY s.serial_no ASC NULLS LAST, s.roll_no ASC NULLS LAST, s.admission_no ASC`,
            [progId, secId]
          );
          return {
            reportCode,
            columns: ['serial_no', 'roll_no', 'admission_no', 'prn', 'student_name', 'parent_group_name', 'group_name'],
            rows: r.rows,
          };
        }

        case 'ay_category_count': {
          const r = await query(
            `SELECT COALESCE(ay.label, '2026-27') AS academic_year,
                    COALESCE(lv.label, s.category, 'General') AS category,
                    COUNT(DISTINCT s.id) AS student_count
             FROM student s
             LEFT JOIN lookup_value lv ON lv.id = s.caste_category_id
             LEFT JOIN student_enrollment se ON se.student_id = s.id
             LEFT JOIN section sec ON sec.id = se.section_id
             LEFT JOIN term t ON t.id = sec.term_id
             LEFT JOIN academic_year ay ON ay.id = t.academic_year_id
             WHERE s.status = 'active'
             GROUP BY 1, 2 ORDER BY 1 DESC, student_count DESC`
          );
          return { reportCode, columns: ['academic_year', 'category', 'student_count'], rows: r.rows };
        }

        case 'category_gender_combined':
        case 'type_category_gender_seats': {
          const r = await query(
            `SELECT COALESCE(lv_adm.label, 'CAP / Merit') AS admission_type,
                    COALESCE(prog.name, 'All Programmes') AS parent_group_name,
                    COALESCE(sec.name, 'All Groups') AS group_name,
                    COALESCE(lv_cat.label, s.category, 'General') AS category,
                    COUNT(*) FILTER (WHERE LOWER(per.gender) = 'male') AS male_count,
                    COUNT(*) FILTER (WHERE LOWER(per.gender) = 'female') AS female_count,
                    COUNT(*) AS total_admitted,
                    COALESCE(MAX(prog.sanctioned_intake), 60) AS sanctioned_seats
             FROM student s
             JOIN person per ON per.id = s.person_id
             LEFT JOIN lookup_value lv_adm ON lv_adm.id = s.admission_type_id
             LEFT JOIN lookup_value lv_cat ON lv_cat.id = s.caste_category_id
             LEFT JOIN student_enrollment se ON se.student_id = s.id AND se.status = 'active'
             LEFT JOIN section sec ON sec.id = se.section_id
             LEFT JOIN batch b ON b.id = sec.batch_id
             LEFT JOIN program prog ON prog.id = COALESCE(b.program_id, NULLIF(s.custom_fields->>'program_id', '')::bigint)
             WHERE s.status = 'active'
               AND ($1::bigint IS NULL OR prog.id = $1)
               AND ($2::bigint IS NULL OR sec.id = $2)
             GROUP BY 1, 2, 3, 4
             ORDER BY total_admitted DESC`,
            [progId, secId]
          );
          const rows = r.rows.map((x: any) => ({
            ...x,
            avg_seats_filled_pct:
              Number(x.sanctioned_seats) > 0
                ? `${((Number(x.total_admitted) / Number(x.sanctioned_seats)) * 100).toFixed(1)}%`
                : '0.0%',
          }));
          return {
            reportCode,
            columns: ['admission_type', 'parent_group_name', 'group_name', 'category', 'male_count', 'female_count', 'total_admitted', 'avg_seats_filled_pct'],
            rows,
          };
        }

        case 'daily_admission': {
          const r = await query(
            `SELECT COALESCE(s.admitted_on::text, CURRENT_DATE::text) AS admission_date,
                    COUNT(*) AS admissions_count
             FROM student s
             WHERE s.status = 'active'
             GROUP BY 1 ORDER BY 1 DESC`
          );
          return { reportCode, columns: ['admission_date', 'admissions_count'], rows: r.rows };
        }

        case 'location_wise': {
          const r = await query(
            `SELECT COALESCE(s.domicile_state, per.address->>'state', 'Unspecified') AS state,
                    COALESCE(per.address->>'district', 'Unspecified') AS district,
                    COALESCE(per.address->>'city', 'Unspecified') AS city,
                    COUNT(*) AS student_count
             FROM student s
             JOIN person per ON per.id = s.person_id
             WHERE s.status = 'active'
             GROUP BY 1, 2, 3 ORDER BY student_count DESC`
          );
          return { reportCode, columns: ['state', 'district', 'city', 'student_count'], rows: r.rows };
        }

        case 'credential_email_history': {
          const r = await query(
            `SELECT m.id, m.to_address, m.channel, m.status, m.provider_ref, m.sent_at,
                    per.first_name || ' ' || COALESCE(per.last_name, '') AS recipient_name
             FROM message m
             LEFT JOIN person per ON per.id = m.to_person_id
             WHERE m.channel = 'email'
               AND (m.body ILIKE '%Login%' OR m.body ILIKE '%Credential%' OR m.body ILIKE '%Welcome%')
             ORDER BY m.sent_at DESC NULLS LAST, m.id DESC
             LIMIT 200`
          );
          return {
            reportCode,
            columns: ['id', 'recipient_name', 'to_address', 'status', 'provider_ref', 'sent_at_ist'],
            rows: r.rows.map((x: any) => ({ ...x, sent_at_ist: this.coreService.formatIstDateTime(x.sent_at) })),
          };
        }

        case 'admission_list':
        default: {
          const list = await this.coreService.listStudents({
            ...filters,
            program_id: progId ? String(progId) : undefined,
            section_id: secId ? String(secId) : undefined,
            department_id: deptId ? String(deptId) : undefined,
            payment_category_id: payCatId ? String(payCatId) : undefined,
            academic_year_id: ayId ? String(ayId) : undefined,
            page: 1,
            limit: 500,
          });
          const rows = list.data.map((s: any) => ({
            admission_no: s.admission_no,
            grn_no: s.grn_no,
            prn: s.prn,
            student_name: s.display_name,
            parent_group_name: s.program_name || 'Unassigned',
            group_name: s.section_name || 'Unassigned',
            gender: s.gender,
            category: s.caste_category_label || s.category,
            admission_type: s.admission_type_label || 'Regular',
            payment_category: s.payment_category_label || 'Regular Fee',
            religion: s.religion_label || '',
            admitted_on: s.admitted_on_ist,
            status: s.status,
          }));
          return {
            reportCode: 'admission_list',
            columns: [
              'admission_no',
              'grn_no',
              'prn',
              'student_name',
              'parent_group_name',
              'group_name',
              'gender',
              'category',
              'admission_type',
              'payment_category',
              'religion',
              'admitted_on',
              'status',
            ],
            rows,
          };
        }
      }
    });
  }

  async exportReportCsv(reportCode: string, filters: Record<string, any>, user: any) {
    const rep = await this.runReport(reportCode, filters);
    const cols: string[] = (filters.columns ? String(filters.columns).split(',') : rep.columns).filter(Boolean);
    const lines = [cols.join(',')];
    for (const r of rep.rows) {
      lines.push(cols.map((c) => this.coreService.escapeCsv((r as any)[c])).join(','));
    }
    const csv = lines.join('\n');
    return this.tenantDb.execute(async ({ query }) => {
      const exp = await this.coreService.recordExportJobInTx(query, `report_${reportCode}`, 'csv', filters, Buffer.from(csv, 'utf8'), user?.userId);
      return { export_job_id: exp.jobId, reportCode, total: rep.rows.length, csv };
    });
  }

  async printReportPdf(reportCode: string, filters: Record<string, any>, user: any) {
    const rep = await this.runReport(reportCode, filters);
    const catalogEntry = this.getReportCatalog().find((c) => c.code === reportCode);
    const thHtml = rep.columns.map((c: string) => `<th>${c}</th>`).join('');
    const trHtml = rep.rows
      .slice(0, 100)
      .map(
        (r: any) =>
          `<tr>${rep.columns.map((c: string) => `<td>${String(r[c] ?? '')}</td>`).join('')}</tr>`
      )
      .join('');

    return this.tenantDb.execute(async ({ query }) => {
      return this.coreService.renderTemplateInTx(query, {
        fallbackKind: 'student_report',
        reportCode: `report_pdf_${reportCode}`,
        mergeVars: {
          report_title: catalogEntry?.title || `Admissions Report (${reportCode})`,
          content_html: `<table border="1" cellspacing="0" cellpadding="4"><thead><tr>${thHtml}</tr></thead><tbody>${trHtml}</tbody></table>`,
        },
        actorUserId: user?.userId,
      });
    });
  }

  // =========================================================================
  // 5. INTEGRATION (api_secret_key, api_allowed_origin, MAPPING & DOCS)
  // =========================================================================

  async listApiSecretKeys() {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT id, name, last4, scopes, created_by, created_at, revoked_at,
                (revoked_at IS NULL) AS is_active
         FROM api_secret_key
         ORDER BY created_at DESC, id DESC`
      );
      return res.rows.map((r: any) => ({
        ...r,
        id: String(r.id),
        created_at_ist: this.coreService.formatIstDateTime(r.created_at),
      }));
    });
  }

  async createApiSecretKey(dto: CreateAdmissionApiKeyDto, user: any) {
    const rawKey = `cerp_adm_${crypto.randomBytes(24).toString('hex')}`;
    const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');
    const last4 = rawKey.slice(-4);
    const scopes = dto.scopes && dto.scopes.length > 0 ? dto.scopes : ['admission.write', 'admission.read'];

    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `INSERT INTO api_secret_key (name, key_hash, last4, scopes, created_by)
         VALUES ($1, $2, $3, $4::text[], $5)
         RETURNING id, name, last4, scopes, created_at`,
        [dto.name.trim(), keyHash, last4, scopes, user?.userId ? Number(user.userId) : null]
      );
      return {
        ...res.rows[0],
        id: String(res.rows[0].id),
        raw_secret_key_once: rawKey,
      };
    });
  }

  async revokeApiSecretKey(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE api_secret_key SET revoked_at = now() WHERE id = $1 RETURNING id, name, last4, revoked_at`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'API Key Not Found', code: 'API_KEY_NOT_FOUND', message: 'API secret key not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async deleteApiSecretKey(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`DELETE FROM api_secret_key WHERE id = $1 RETURNING id`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'API Key Not Found', code: 'API_KEY_NOT_FOUND', message: 'API secret key not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id };
    });
  }

  async exportApiSecretKeys(user?: any) {
    const rows = await this.listApiSecretKeys();
    const headers = ['id', 'name', 'last4', 'scopes', 'is_active', 'created_at_ist'];
    const lines = [headers.join(',')];
    for (const r of rows) {
      lines.push(headers.map((h) => this.coreService.escapeCsv((r as any)[h])).join(','));
    }
    const csv = lines.join('\n');
    return this.tenantDb.execute(async ({ query }) => {
      const exp = await this.coreService.recordExportJobInTx(query, 'api_secret_keys', 'csv', {}, Buffer.from(csv, 'utf8'), user?.userId);
      return { export_job_id: exp.jobId, csv };
    });
  }

  async listAllowedOrigins(kind?: 'domain' | 'ip') {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT * FROM api_allowed_origin
         WHERE integration = 'admission_api'
           AND ($1::text IS NULL OR kind = $1)
         ORDER BY kind ASC, value ASC`,
        [kind || null]
      );
      return res.rows.map((r: any) => ({ ...r, id: String(r.id) }));
    });
  }

  async createAllowedOrigin(dto: CreateAdmissionAllowedOriginDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `INSERT INTO api_allowed_origin (integration, kind, value)
         VALUES ($1, $2, $3)
         ON CONFLICT (institution_id, integration, kind, value) DO UPDATE SET value = EXCLUDED.value
         RETURNING *`,
        [dto.integration || 'admission_api', dto.kind, dto.value.trim()]
      );
      return { ...res.rows[0], id: String(res.rows[0].id) };
    });
  }

  async deleteAllowedOrigin(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`DELETE FROM api_allowed_origin WHERE id = $1 RETURNING id`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Allowed Origin Not Found', code: 'ORIGIN_NOT_FOUND', message: 'Allowed origin not found' },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id };
    });
  }

  async getIntegrationMappingCsv() {
    return this.tenantDb.execute(async ({ query }) => {
      const progs = await query(`SELECT code, name, level FROM program WHERE is_active = true ORDER BY code ASC`);
      const lines = ['field_name,required,max_length,type,sample_or_allowed_values'];
      lines.push('applicant_name,true,250,string,"Kavya Nair"');
      lines.push('email,false,254,email,"kavya.nair@example.edu"');
      lines.push('phone,true,15,phone,"+919845012345"');
      lines.push(`program_code,false,50,string,"${progs.rows.map((p: any) => p.code).join(' | ')}"`);
      lines.push('district,false,100,string,"Bengaluru Urban"');
      lines.push('state,false,100,string,"Karnataka"');
      return lines.join('\n');
    });
  }

  getIntegrationDocumentation(host: string) {
    return {
      endpoint: `http://${host}/api/v1/admissions/external/leads`,
      method: 'POST',
      authentication: {
        header: 'x-api-key',
        required_scope: 'admission.write',
        origin_enforcement: 'Checks Origin domain or client IP against api_allowed_origin (integration = admission_api)',
      },
      sample_payload: {
        applicant_name: 'Kavya Nair',
        email: 'kavya.nair@example.edu',
        phone: '+919845012345',
        program_code: 'BTECH-CSE',
        district: 'Bengaluru Urban',
        state: 'Karnataka',
      },
    };
  }

  async submitExternalAdmissionLead(
    apiKeyRaw: string | undefined,
    originHeader: string | undefined,
    clientIp: string | undefined,
    dto: ExternalAdmissionLeadDto
  ) {
    if (!apiKeyRaw) {
      throw new HttpException(
        { title: 'API Key Missing', code: 'API_KEY_REQUIRED', message: 'Provide x-api-key header' },
        HttpStatus.UNAUTHORIZED
      );
    }

    const keyHash = crypto.createHash('sha256').update(apiKeyRaw.trim()).digest('hex');

    return this.tenantDb.execute(async ({ query }) => {
      const keyRes = await query(
        `SELECT id, scopes, revoked_at FROM api_secret_key WHERE key_hash = $1 LIMIT 1`,
        [keyHash]
      );
      if (keyRes.rows.length === 0 || keyRes.rows[0].revoked_at) {
        throw new HttpException(
          { title: 'Invalid or Revoked API Key', code: 'INVALID_API_KEY', message: 'API secret key is invalid or revoked' },
          HttpStatus.UNAUTHORIZED
        );
      }
      const scopes: string[] = keyRes.rows[0].scopes || [];
      if (!scopes.includes('admission.write') && !scopes.includes('*')) {
        throw new HttpException(
          { title: 'Insufficient API Key Scope', code: 'API_SCOPE_DENIED', message: "API key requires 'admission.write' scope" },
          HttpStatus.FORBIDDEN
        );
      }

      // Enforce allowed domains / IP whitelist when configured for this college
      const originsRes = await query(
        `SELECT kind, value FROM api_allowed_origin WHERE integration = 'admission_api'`
      );
      if (originsRes.rows.length > 0) {
        const cleanDomain = (originHeader || '')
          .replace(/^https?:\/\//i, '')
          .split('/')[0]
          .split(':')[0]
          .toLowerCase();
        const cleanIp = (clientIp || '').replace(/^::ffff:/, '').trim();

        const matched = originsRes.rows.some(
          (o: any) =>
            (o.kind === 'domain' && cleanDomain && o.value.toLowerCase() === cleanDomain) ||
            (o.kind === 'ip' && cleanIp && o.value === cleanIp)
        );
        if (!matched) {
          throw new HttpException(
            {
              title: 'Origin Not Allowed',
              code: 'ORIGIN_NOT_ALLOWED',
              message: 'Request domain or IP is not whitelisted in Admission API security settings',
            },
            HttpStatus.FORBIDDEN
          );
        }
      }

      let progId: number | null = null;
      if (dto.program_code) {
        const pr = await query(`SELECT id FROM program WHERE code = $1 LIMIT 1`, [dto.program_code.trim()]);
        progId = pr.rows[0]?.id ? Number(pr.rows[0].id) : null;
      }
      const ayRes = await query(`SELECT id FROM academic_year WHERE is_current = true ORDER BY id DESC LIMIT 1`);
      const ayId = ayRes.rows[0]?.id || null;

      const enqRes = await query(
        `INSERT INTO admission_enquiry (
           program_id, academic_year_id, applicant_name, email, phone, source, status, stage
         )
         VALUES ($1, $2, $3, $4, $5, 'website', 'new', 'lead')
         RETURNING id, applicant_name, status, created_at`,
        [progId, ayId, dto.applicant_name.trim(), dto.email || null, dto.phone || null]
      );

      await this.coreService.writeAuditInTx(
        query,
        'admissions.external_lead',
        enqRes.rows[0].id,
        'EXTERNAL_API_POST',
        { api_key_id: keyRes.rows[0].id, applicant_name: dto.applicant_name },
        null
      );

      return {
        enquiry_id: String(enqRes.rows[0].id),
        status: enqRes.rows[0].status,
        received_at: enqRes.rows[0].created_at,
      };
    });
  }
}
