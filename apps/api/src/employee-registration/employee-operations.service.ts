import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { TenantDbService } from '../database/tenant-db.service.js';
import { EmployeeCoreService } from './employee-core.service.js';
import {
  CreateLifecycleTaskDto,
  UpdateLifecycleTaskDto,
  CreateDocumentRequestDto,
  UploadDocumentRequestFileDto,
  UploadPersonDocumentDto,
  CreateIncidentReportDto,
  UpdateIncidentReportDto,
  CreateDisciplinaryCaseDto,
  UpdateDisciplinaryCaseDto,
  CreateHealthCheckupDto,
  UpdateHealthCheckupDto,
  CreateHrPolicyDto,
  UpdateHrPolicyDto,
  WorkflowDecisionDto,
  CreateRecruitmentRequestDto,
  UpdateRecruitmentRequestDto,
  CreateBudgetRequestDto,
  UpdateBudgetRequestDto,
  UpdateEmployeePrintTemplateDto,
  RenderEmployeePdfDto,
  ImportCsvRowsDto,
} from './dto/employee-registration.dto.js';

@Injectable()
export class EmployeeOperationsService {
  constructor(
    private tenantDb: TenantDbService,
    private coreService: EmployeeCoreService
  ) {}

  // =========================================================================
  // HELPER: SHARED WORKFLOW ENGINE (workflow_definition, workflow_instance, workflow_action)
  // =========================================================================

  private async ensureWorkflowInstanceInTx(
    query: (text: string, params?: any[]) => Promise<any>,
    entity: string,
    entityId: number,
    existingInstanceId?: number | null
  ): Promise<number> {
    if (existingInstanceId) {
      return Number(existingInstanceId);
    }

    let defId: number;
    const defRes = await query(
      `SELECT id FROM workflow_definition WHERE entity = $1 ORDER BY id ASC LIMIT 1`,
      [entity]
    );
    if (defRes.rows.length > 0) {
      defId = Number(defRes.rows[0].id);
    } else {
      const createdDef = await query(
        `INSERT INTO workflow_definition (entity, name, steps)
         VALUES ($1, $2, $3::jsonb)
         RETURNING id`,
        [
          entity,
          `${entity.replace(/_/g, ' ').toUpperCase()} Approval Workflow`,
          JSON.stringify([{ seq: 1, role_code: 'college_admin' }]),
        ]
      );
      defId = Number(createdDef.rows[0].id);
    }

    const instRes = await query(
      `INSERT INTO workflow_instance (definition_id, entity_id, current_step, status)
       VALUES ($1, $2, 1, 'pending')
       RETURNING id`,
      [defId, entityId]
    );
    return Number(instRes.rows[0].id);
  }

  private async recordWorkflowDecisionInTx(
    query: (text: string, params?: any[]) => Promise<any>,
    instanceId: number,
    actorUserId: number,
    decision: 'approved' | 'rejected',
    remark?: string
  ) {
    await query(
      `INSERT INTO workflow_action (instance_id, step, actor_id, decision, remark)
       VALUES ($1, 1, $2, $3, $4)`,
      [instanceId, actorUserId, decision, remark || null]
    );
    await query(`UPDATE workflow_instance SET status = $1 WHERE id = $2`, [decision, instanceId]);
  }

  private validateDecimalAmount(raw: string, fieldName: string): string {
    const trimmed = String(raw ?? '').trim();
    if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
      throw new HttpException(
        {
          title: 'Invalid Amount',
          code: 'INVALID_DECIMAL_AMOUNT',
          message: `${fieldName} must be an exact positive INR decimal string with up to 2 decimal places (e.g. "250000.00")`,
        },
        HttpStatus.BAD_REQUEST
      );
    }
    return trimmed;
  }

  private async resolveSignedInEmployeeInTx(
    query: (text: string, params?: any[]) => Promise<any>,
    userId?: string
  ) {
    if (!userId) {
      throw new HttpException(
        { title: 'Unauthorized', code: 'UNAUTHORIZED', message: 'Signed-in user context is required' },
        HttpStatus.UNAUTHORIZED
      );
    }
    const res = await query(
      `SELECT e.id AS employee_id, e.person_id, e.employee_code, e.department_id, e.designation, e.staff_type,
              e.employment_type, e.joined_on, e.pf_number, e.alt_otp_email, e.custom_fields,
              p.first_name || ' ' || COALESCE(p.last_name, '') AS full_name,
              p.email, p.phone, p.address,
              COALESCE(d.name, 'General / Non-Academic') AS department_name
       FROM app_user u
       JOIN person p ON p.id = u.person_id
       LEFT JOIN employee e ON e.person_id = p.id
       LEFT JOIN department d ON d.id = e.department_id
       WHERE u.id = $1`,
      [Number(userId)]
    );
    if (res.rows.length === 0 || !res.rows[0].employee_id) {
      throw new HttpException(
        {
          title: 'Employee Profile Not Linked',
          code: 'EMPLOYEE_PROFILE_NOT_FOUND',
          message: 'No employee record is linked to this signed-in account',
        },
        HttpStatus.NOT_FOUND
      );
    }
    return res.rows[0];
  }

  // =========================================================================
  // 1. EMPLOYEE LIFECYCLE TASKS (employee_lifecycle_task)
  // =========================================================================

  async listLifecycleTasks(params: { employee_id?: string; checklist_id?: string; kind?: string; status?: string }) {
    return this.tenantDb.execute(async ({ query }) => {
      const empParam = params.employee_id ? Number(params.employee_id) : null;
      const clParam = params.checklist_id ? Number(params.checklist_id) : null;
      const kindParam = params.kind && params.kind !== 'all' ? params.kind : null;
      const statusParam = params.status && params.status !== 'all' ? params.status : null;

      const res = await query(
        `SELECT elt.id, elt.institution_id, elt.employee_id, elt.checklist_id, elt.item_key,
                elt.owner_user_id, elt.done_at,
                lc.kind AS checklist_kind, lc.name AS checklist_name, lc.items AS checklist_items,
                e.employee_code,
                p.first_name || ' ' || COALESCE(p.last_name, '') AS employee_name
         FROM employee_lifecycle_task elt
         JOIN lifecycle_checklist lc ON lc.id = elt.checklist_id
         JOIN employee e ON e.id = elt.employee_id
         JOIN person p ON p.id = e.person_id
         WHERE ($1::bigint IS NULL OR elt.employee_id = $1)
           AND ($2::bigint IS NULL OR elt.checklist_id = $2)
           AND ($3::text IS NULL OR lc.kind = $3)
           AND (
             $4::text IS NULL
             OR ($4 = 'done' AND elt.done_at IS NOT NULL)
             OR ($4 = 'pending' AND elt.done_at IS NULL)
           )
         ORDER BY elt.id DESC`,
        [empParam, clParam, kindParam, statusParam]
      );

      return {
        data: res.rows.map((r: any) => ({
          ...r,
          is_done: Boolean(r.done_at),
          done_at_ist: this.coreService.formatIstDate(r.done_at),
        })),
        total: res.rows.length,
      };
    });
  }

  async getLifecycleTask(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT elt.*, lc.kind AS checklist_kind, lc.name AS checklist_name,
                e.employee_code, p.first_name || ' ' || COALESCE(p.last_name, '') AS employee_name
         FROM employee_lifecycle_task elt
         JOIN lifecycle_checklist lc ON lc.id = elt.checklist_id
         JOIN employee e ON e.id = elt.employee_id
         JOIN person p ON p.id = e.person_id
         WHERE elt.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Task Not Found', code: 'LIFECYCLE_TASK_NOT_FOUND', message: `Lifecycle task '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async createOrAssignLifecycleTasks(dto: CreateLifecycleTaskDto, actorUserId?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const clRes = await query(`SELECT id, items FROM lifecycle_checklist WHERE id = $1`, [Number(dto.checklist_id)]);
      if (clRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Checklist Not Found', code: 'CHECKLIST_NOT_FOUND', message: 'Lifecycle checklist not found' },
          HttpStatus.NOT_FOUND
        );
      }

      const itemsJson = clRes.rows[0].items;
      if (!Array.isArray(itemsJson) && itemsJson?.is_active === false) {
        throw new HttpException(
          {
            title: 'Inactive Template',
            code: 'CHECKLIST_INACTIVE',
            message: 'Cannot assign an inactive onboarding/offboarding template',
          },
          HttpStatus.BAD_REQUEST
        );
      }

      const keysToAssign: string[] = [];
      if (dto.item_key && dto.item_key.trim()) {
        keysToAssign.push(dto.item_key.trim());
      } else if (Array.isArray(itemsJson)) {
        for (const step of itemsJson) {
          if (step?.key) keysToAssign.push(String(step.key));
        }
      } else if (Array.isArray(itemsJson?.sections)) {
        for (const sec of itemsJson.sections) {
          for (const step of sec?.steps || []) {
            if (step?.key) keysToAssign.push(String(step.key));
          }
        }
      }
      if (keysToAssign.length === 0) {
        keysToAssign.push('general_verification');
      }

      const ownerId = dto.owner_user_id
        ? Number(dto.owner_user_id)
        : actorUserId
        ? Number(actorUserId)
        : null;

      const created: any[] = [];
      for (const k of keysToAssign) {
        const r = await query(
          `INSERT INTO employee_lifecycle_task (employee_id, checklist_id, item_key, owner_user_id, done_at)
           VALUES ($1, $2, $3, $4, CASE WHEN $5::boolean THEN now() ELSE NULL END)
           ON CONFLICT (employee_id, checklist_id, item_key) DO UPDATE SET
             owner_user_id = COALESCE(EXCLUDED.owner_user_id, employee_lifecycle_task.owner_user_id),
             done_at = COALESCE(EXCLUDED.done_at, employee_lifecycle_task.done_at)
           RETURNING *`,
          [Number(dto.employee_id), Number(dto.checklist_id), k, ownerId, Boolean(dto.done)]
        );
        created.push(r.rows[0]);
      }

      return { assignedCount: created.length, tasks: created };
    });
  }

  async updateLifecycleTask(id: string, dto: UpdateLifecycleTaskDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE employee_lifecycle_task
         SET owner_user_id = CASE WHEN $1::boolean THEN $2::bigint ELSE owner_user_id END,
             done_at = CASE
               WHEN $3::boolean AND $4::boolean THEN COALESCE(done_at, now())
               WHEN $3::boolean AND NOT $4::boolean THEN NULL
               ELSE done_at
             END
         WHERE id = $5
         RETURNING *`,
        [
          dto.owner_user_id !== undefined,
          dto.owner_user_id ? Number(dto.owner_user_id) : null,
          dto.done !== undefined,
          Boolean(dto.done),
          Number(id),
        ]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Task Not Found', code: 'LIFECYCLE_TASK_NOT_FOUND', message: `Lifecycle task '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async deleteLifecycleTask(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`DELETE FROM employee_lifecycle_task WHERE id = $1 RETURNING id`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Task Not Found', code: 'LIFECYCLE_TASK_NOT_FOUND', message: `Lifecycle task '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id };
    });
  }

  async exportLifecycleTasks(filters: Record<string, any>, actorUserId?: string) {
    const res = await this.listLifecycleTasks(filters);
    const lines = ['employee_code,employee_name,checklist_kind,checklist_name,item_key,status,done_at_ist'];
    for (const r of res.data) {
      lines.push(
        [
          this.coreService.escapeCsv(r.employee_code),
          this.coreService.escapeCsv(r.employee_name),
          this.coreService.escapeCsv(r.checklist_kind),
          this.coreService.escapeCsv(r.checklist_name),
          this.coreService.escapeCsv(r.item_key),
          this.coreService.escapeCsv(r.is_done ? 'done' : 'pending'),
          this.coreService.escapeCsv(r.done_at_ist || ''),
        ].join(',')
      );
    }
    const csv = lines.join('\n');
    const jobId = await this.coreService.recordExportJob('employee_lifecycle_tasks', 'csv', filters, csv, actorUserId);
    return { jobId, rowCount: res.data.length, csv };
  }

  // =========================================================================
  // 2. FORM 16 (TDS) & DOCUMENT REQUESTS (employee_document_request & person_document)
  // =========================================================================

  async listDocumentRequests(params: { employee_id?: string; doc_type?: string; status?: string; financial_year?: string }) {
    return this.tenantDb.execute(async ({ query }) => {
      const empParam = params.employee_id ? Number(params.employee_id) : null;
      const typeParam = params.doc_type && params.doc_type !== 'all' ? params.doc_type : null;
      const statusParam = params.status && params.status !== 'all' ? params.status : null;
      const fyParam = params.financial_year && params.financial_year !== 'all' ? params.financial_year : null;

      const res = await query(
        `SELECT edr.id, edr.institution_id, edr.employee_id, edr.doc_type, edr.financial_year,
                edr.status, edr.file_id, edr.created_at,
                e.employee_code, e.designation,
                p.first_name || ' ' || COALESCE(p.last_name, '') AS employee_name,
                p.email AS employee_email,
                sf.file_name, sf.mime_type, sf.size_bytes, sf.storage_key
         FROM employee_document_request edr
         JOIN employee e ON e.id = edr.employee_id
         JOIN person p ON p.id = e.person_id
         LEFT JOIN stored_file sf ON sf.id = edr.file_id
         WHERE ($1::bigint IS NULL OR edr.employee_id = $1)
           AND ($2::text IS NULL OR edr.doc_type = $2)
           AND ($3::text IS NULL OR edr.status = $3)
           AND ($4::text IS NULL OR edr.financial_year = $4)
         ORDER BY edr.id DESC`,
        [empParam, typeParam, statusParam, fyParam]
      );

      return {
        data: res.rows.map((r: any) => ({
          ...r,
          created_at_ist: this.coreService.formatIstDate(r.created_at),
        })),
        total: res.rows.length,
      };
    });
  }

  async getDocumentRequest(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT edr.*, e.employee_code, p.first_name || ' ' || COALESCE(p.last_name, '') AS employee_name,
                sf.file_name, sf.mime_type, sf.size_bytes, sf.storage_key
         FROM employee_document_request edr
         JOIN employee e ON e.id = edr.employee_id
         JOIN person p ON p.id = e.person_id
         LEFT JOIN stored_file sf ON sf.id = edr.file_id
         WHERE edr.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Request Not Found', code: 'DOCUMENT_REQUEST_NOT_FOUND', message: `Document request '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async createDocumentRequest(dto: CreateDocumentRequestDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      let employeeId = dto.employee_id ? Number(dto.employee_id) : null;
      if (!employeeId) {
        const selfEmp = await this.resolveSignedInEmployeeInTx(query, user?.userId);
        employeeId = Number(selfEmp.employee_id);
      }

      const res = await query(
        `INSERT INTO employee_document_request (employee_id, doc_type, financial_year, status)
         VALUES ($1, $2, $3, 'requested')
         RETURNING *`,
        [employeeId, dto.doc_type.trim().toLowerCase(), dto.financial_year?.trim() || '2025-26']
      );
      return res.rows[0];
    });
  }

  async uploadDocumentRequestFile(id: string, dto: UploadDocumentRequestFileDto, actorUserId?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const cur = await query(`SELECT id, employee_id, doc_type, financial_year FROM employee_document_request WHERE id = $1`, [
        Number(id),
      ]);
      if (cur.rows.length === 0) {
        throw new HttpException(
          { title: 'Request Not Found', code: 'DOCUMENT_REQUEST_NOT_FOUND', message: `Document request '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }

      if (dto.status === 'rejected') {
        const rej = await query(
          `UPDATE employee_document_request SET status = 'rejected' WHERE id = $1 RETURNING *`,
          [Number(id)]
        );
        return rej.rows[0];
      }

      const fileRes = await query(
        `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, file_name, mime_type, size_bytes, storage_key`,
        [
          `employee_documents/${cur.rows[0].doc_type}/${Date.now()}_${dto.file_name}`,
          dto.file_name.trim(),
          dto.mime_type || 'application/pdf',
          dto.size_bytes ?? 142000,
          actorUserId ? Number(actorUserId) : null,
        ]
      );

      const updated = await query(
        `UPDATE employee_document_request
         SET file_id = $1,
             status = 'uploaded'
         WHERE id = $2
         RETURNING *`,
        [fileRes.rows[0].id, Number(id)]
      );

      return {
        ...updated.rows[0],
        file: fileRes.rows[0],
      };
    });
  }

  async downloadDocumentRequestFile(id: string, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT edr.id, edr.employee_id, edr.doc_type, edr.financial_year, edr.status, edr.file_id,
                e.person_id, e.employee_code,
                sf.file_name, sf.mime_type, sf.size_bytes, sf.storage_key
         FROM employee_document_request edr
         JOIN employee e ON e.id = edr.employee_id
         LEFT JOIN stored_file sf ON sf.id = edr.file_id
         WHERE edr.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Request Not Found', code: 'DOCUMENT_REQUEST_NOT_FOUND', message: `Document request '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }

      const row = res.rows[0];
      const isAdmin =
        Boolean(user?.isPlatformOperator) ||
        Boolean(user?.roles?.includes('College admin') || user?.roles?.includes('superadmin'));
      if (!isAdmin && String(row.person_id) !== String(user?.personId)) {
        throw new HttpException(
          {
            title: 'Access Denied',
            code: 'FORBIDDEN_DOCUMENT_DOWNLOAD',
            message: 'You can only download your own Form 16 or employee documents',
          },
          HttpStatus.FORBIDDEN
        );
      }

      if (!row.file_id || row.status !== 'uploaded') {
        throw new HttpException(
          {
            title: 'File Not Ready',
            code: 'DOCUMENT_FILE_NOT_UPLOADED',
            message: 'The requested Form 16 / document has not been uploaded by Payroll/HR yet',
          },
          HttpStatus.BAD_REQUEST
        );
      }

      return {
        requestId: String(row.id),
        docType: row.doc_type,
        financialYear: row.financial_year,
        fileId: String(row.file_id),
        fileName: row.file_name,
        mimeType: row.mime_type,
        sizeBytes: Number(row.size_bytes || 0),
        downloadTokenUrl: `/api/v1/employee-registration/document-requests/${row.id}/download?ready=1`,
      };
    });
  }

  async deleteDocumentRequest(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`DELETE FROM employee_document_request WHERE id = $1 RETURNING id`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Request Not Found', code: 'DOCUMENT_REQUEST_NOT_FOUND', message: `Document request '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id };
    });
  }

  async exportDocumentRequests(filters: Record<string, any>, actorUserId?: string) {
    const res = await this.listDocumentRequests(filters);
    const lines = ['id,employee_code,employee_name,doc_type,financial_year,status,file_name,created_at_ist'];
    for (const r of res.data) {
      lines.push(
        [
          this.coreService.escapeCsv(r.id),
          this.coreService.escapeCsv(r.employee_code),
          this.coreService.escapeCsv(r.employee_name),
          this.coreService.escapeCsv(r.doc_type),
          this.coreService.escapeCsv(r.financial_year || ''),
          this.coreService.escapeCsv(r.status),
          this.coreService.escapeCsv(r.file_name || ''),
          this.coreService.escapeCsv(r.created_at_ist || ''),
        ].join(',')
      );
    }
    const csv = lines.join('\n');
    const jobId = await this.coreService.recordExportJob('employee_document_requests', 'csv', filters, csv, actorUserId);
    return { jobId, rowCount: res.data.length, csv };
  }

  // Employee Self-Service Portal (Admin & User View: employee, person_document, employee_document_request)
  async getSelfServiceOverview(user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const emp = await this.resolveSignedInEmployeeInTx(query, user?.userId);

      const docReqs = await query(
        `SELECT edr.id, edr.doc_type, edr.financial_year, edr.status, edr.file_id, edr.created_at,
                sf.file_name, sf.mime_type, sf.size_bytes
         FROM employee_document_request edr
         LEFT JOIN stored_file sf ON sf.id = edr.file_id
         WHERE edr.employee_id = $1
         ORDER BY edr.id DESC`,
        [emp.employee_id]
      );

      const personDocs = await query(
        `SELECT pd.id, pd.title, pd.status, pd.remarks, pd.verified_at, pd.created_at,
                sf.file_name, sf.mime_type, sf.size_bytes
         FROM person_document pd
         JOIN stored_file sf ON sf.id = pd.file_id
         WHERE pd.person_id = $1
         ORDER BY pd.id DESC`,
        [emp.person_id]
      );

      const policies = await query(
        `SELECT hp.id, hp.title, hp.version, hp.effective_from, hp.status,
                pa.acknowledged_at
         FROM hr_policy hp
         LEFT JOIN policy_acknowledgement pa ON pa.policy_id = hp.id AND pa.employee_id = $1
         WHERE hp.status = 'approved'
         ORDER BY hp.effective_from DESC, hp.id DESC`,
        [emp.employee_id]
      );

      const lifecycleTasks = await query(
        `SELECT elt.id, elt.item_key, elt.done_at, lc.kind, lc.name AS checklist_name
         FROM employee_lifecycle_task elt
         JOIN lifecycle_checklist lc ON lc.id = elt.checklist_id
         WHERE elt.employee_id = $1
         ORDER BY elt.id ASC`,
        [emp.employee_id]
      );

      return {
        employee: {
          ...emp,
          joined_on_ist: this.coreService.formatIstDate(emp.joined_on),
        },
        documentRequests: docReqs.rows.map((r: any) => ({
          ...r,
          created_at_ist: this.coreService.formatIstDate(r.created_at),
        })),
        uploadedDocuments: personDocs.rows.map((r: any) => ({
          ...r,
          created_at_ist: this.coreService.formatIstDate(r.created_at),
        })),
        policies: policies.rows.map((r: any) => ({
          ...r,
          is_acknowledged: Boolean(r.acknowledged_at),
          effective_from_ist: this.coreService.formatIstDate(r.effective_from),
          acknowledged_at_ist: this.coreService.formatIstDate(r.acknowledged_at),
        })),
        lifecycleTasks: lifecycleTasks.rows.map((r: any) => ({
          ...r,
          is_done: Boolean(r.done_at),
          done_at_ist: this.coreService.formatIstDate(r.done_at),
        })),
      };
    });
  }

  async uploadSelfServicePersonDocument(dto: UploadPersonDocumentDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const emp = await this.resolveSignedInEmployeeInTx(query, user?.userId);
      const fileRes = await query(
        `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, file_name, mime_type, size_bytes`,
        [
          `person_documents/${emp.person_id}/${Date.now()}_${dto.file_name}`,
          dto.file_name.trim(),
          dto.mime_type || 'application/pdf',
          dto.size_bytes ?? 96000,
          user?.userId ? Number(user.userId) : null,
        ]
      );

      const docRes = await query(
        `INSERT INTO person_document (person_id, document_type_id, title, file_id, status, remarks)
         VALUES ($1, $2, $3, $4, 'uploaded', $5)
         RETURNING *`,
        [
          emp.person_id,
          dto.document_type_id ? Number(dto.document_type_id) : null,
          dto.title.trim(),
          fileRes.rows[0].id,
          dto.remarks?.trim() || null,
        ]
      );

      return { ...docRes.rows[0], file: fileRes.rows[0] };
    });
  }

  // =========================================================================
  // 3. COMPLAINTS & ACTIONS (incident_report & disciplinary_case)
  // =========================================================================

  async listIncidentReports(params: { status?: string; category?: string; against_employee_id?: string }) {
    return this.tenantDb.execute(async ({ query }) => {
      const statusParam = params.status && params.status !== 'all' ? params.status : null;
      const catParam = params.category && params.category !== 'all' ? params.category : null;
      const empParam = params.against_employee_id ? Number(params.against_employee_id) : null;

      const res = await query(
        `SELECT ir.id, ir.institution_id, ir.reported_by, ir.against_employee_id, ir.occurred_on,
                ir.category, ir.description, ir.status, ir.action_taken, ir.disciplinary_case_id,
                ir.file_ids, ir.created_at,
                e.employee_code, e.designation,
                p.first_name || ' ' || COALESCE(p.last_name, '') AS employee_name
         FROM incident_report ir
         LEFT JOIN employee e ON e.id = ir.against_employee_id
         LEFT JOIN person p ON p.id = e.person_id
         WHERE ($1::text IS NULL OR ir.status = $1)
           AND ($2::text IS NULL OR ir.category = $2)
           AND ($3::bigint IS NULL OR ir.against_employee_id = $3)
         ORDER BY ir.id DESC`,
        [statusParam, catParam, empParam]
      );

      return {
        data: res.rows.map((r: any) => ({
          ...r,
          occurred_on_ist: this.coreService.formatIstDate(r.occurred_on),
        })),
        total: res.rows.length,
      };
    });
  }

  async getIncidentReport(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT ir.*, e.employee_code, p.first_name || ' ' || COALESCE(p.last_name, '') AS employee_name
         FROM incident_report ir
         LEFT JOIN employee e ON e.id = ir.against_employee_id
         LEFT JOIN person p ON p.id = e.person_id
         WHERE ir.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Incident Not Found', code: 'INCIDENT_NOT_FOUND', message: `Incident report '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async createIncidentReport(dto: CreateIncidentReportDto, actorUserId?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `INSERT INTO incident_report (reported_by, against_employee_id, occurred_on, category, description, status, action_taken)
         VALUES ($1, $2, $3::date, $4, $5, COALESCE($6, 'open'), $7)
         RETURNING *`,
        [
          actorUserId ? Number(actorUserId) : null,
          Number(dto.against_employee_id),
          dto.occurred_on,
          dto.category.trim(),
          dto.description.trim(),
          dto.status || 'open',
          dto.action_taken?.trim() || null,
        ]
      );
      return res.rows[0];
    });
  }

  async updateIncidentReport(id: string, dto: UpdateIncidentReportDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE incident_report
         SET category = COALESCE($1, category),
             description = COALESCE($2, description),
             status = COALESCE($3, status),
             action_taken = CASE WHEN $4::boolean THEN $5 ELSE action_taken END
         WHERE id = $6
         RETURNING *`,
        [
          dto.category?.trim() || null,
          dto.description?.trim() || null,
          dto.status || null,
          dto.action_taken !== undefined,
          dto.action_taken?.trim() || null,
          Number(id),
        ]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Incident Not Found', code: 'INCIDENT_NOT_FOUND', message: `Incident report '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async escalateIncidentToDisciplinaryCase(id: string, summary: string | undefined, actorUserId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const incRes = await query(
        `SELECT ir.*, e.person_id
         FROM incident_report ir
         JOIN employee e ON e.id = ir.against_employee_id
         WHERE ir.id = $1`,
        [Number(id)]
      );
      if (incRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Incident Not Found', code: 'INCIDENT_NOT_FOUND', message: `Incident report '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      const inc = incRes.rows[0];
      const caseRes = await query(
        `INSERT INTO disciplinary_case (subject_person_id, opened_by, summary, status)
         VALUES ($1, $2, $3, 'open')
         RETURNING *`,
        [inc.person_id, Number(actorUserId), summary?.trim() || inc.description]
      );

      await query(
        `UPDATE incident_report
         SET disciplinary_case_id = $1,
             status = 'action_taken',
             action_taken = COALESCE(action_taken, 'Escalated to formal disciplinary case')
         WHERE id = $2`,
        [caseRes.rows[0].id, Number(id)]
      );

      return caseRes.rows[0];
    });
  }

  async deleteIncidentReport(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`DELETE FROM incident_report WHERE id = $1 RETURNING id`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Incident Not Found', code: 'INCIDENT_NOT_FOUND', message: `Incident report '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id };
    });
  }

  async exportIncidentReports(filters: Record<string, any>, actorUserId?: string) {
    const res = await this.listIncidentReports(filters);
    const lines = ['id,employee_code,employee_name,occurred_on_ist,category,status,action_taken,description'];
    for (const r of res.data) {
      lines.push(
        [
          this.coreService.escapeCsv(r.id),
          this.coreService.escapeCsv(r.employee_code || ''),
          this.coreService.escapeCsv(r.employee_name || ''),
          this.coreService.escapeCsv(r.occurred_on_ist || ''),
          this.coreService.escapeCsv(r.category),
          this.coreService.escapeCsv(r.status),
          this.coreService.escapeCsv(r.action_taken || ''),
          this.coreService.escapeCsv(r.description),
        ].join(',')
      );
    }
    const csv = lines.join('\n');
    const jobId = await this.coreService.recordExportJob('incident_reports', 'csv', filters, csv, actorUserId);
    return { jobId, rowCount: res.data.length, csv };
  }

  // Disciplinary Cases
  async listDisciplinaryCases(params: { status?: string }) {
    return this.tenantDb.execute(async ({ query }) => {
      const statusParam = params.status && params.status !== 'all' ? params.status : null;
      const res = await query(
        `SELECT dc.id, dc.institution_id, dc.subject_person_id, dc.opened_by, dc.summary,
                dc.committee_id, dc.outcome, dc.status, dc.opened_at,
                p.first_name || ' ' || COALESCE(p.last_name, '') AS subject_name,
                e.employee_code, e.designation
         FROM disciplinary_case dc
         JOIN person p ON p.id = dc.subject_person_id
         LEFT JOIN employee e ON e.person_id = p.id
         WHERE ($1::text IS NULL OR dc.status = $1)
         ORDER BY dc.id DESC`,
        [statusParam]
      );
      return {
        data: res.rows.map((r: any) => ({
          ...r,
          opened_at_ist: this.coreService.formatIstDate(r.opened_at),
        })),
        total: res.rows.length,
      };
    });
  }

  async getDisciplinaryCase(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT dc.*, p.first_name || ' ' || COALESCE(p.last_name, '') AS subject_name, e.employee_code
         FROM disciplinary_case dc
         JOIN person p ON p.id = dc.subject_person_id
         LEFT JOIN employee e ON e.person_id = p.id
         WHERE dc.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Case Not Found', code: 'DISCIPLINARY_CASE_NOT_FOUND', message: `Disciplinary case '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async createDisciplinaryCase(dto: CreateDisciplinaryCaseDto, actorUserId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `INSERT INTO disciplinary_case (subject_person_id, opened_by, summary, committee_id, outcome, status)
         VALUES ($1, $2, $3, $4, $5, COALESCE($6, 'open'))
         RETURNING *`,
        [
          Number(dto.subject_person_id),
          Number(actorUserId),
          dto.summary.trim(),
          dto.committee_id ? Number(dto.committee_id) : null,
          dto.outcome?.trim() || null,
          dto.status || 'open',
        ]
      );
      return res.rows[0];
    });
  }

  async updateDisciplinaryCase(id: string, dto: UpdateDisciplinaryCaseDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE disciplinary_case
         SET summary = COALESCE($1, summary),
             outcome = CASE WHEN $2::boolean THEN $3 ELSE outcome END,
             status = COALESCE($4, status)
         WHERE id = $5
         RETURNING *`,
        [
          dto.summary?.trim() || null,
          dto.outcome !== undefined,
          dto.outcome?.trim() || null,
          dto.status || null,
          Number(id),
        ]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Case Not Found', code: 'DISCIPLINARY_CASE_NOT_FOUND', message: `Disciplinary case '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async deleteDisciplinaryCase(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`DELETE FROM disciplinary_case WHERE id = $1 RETURNING id`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Case Not Found', code: 'DISCIPLINARY_CASE_NOT_FOUND', message: `Disciplinary case '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id };
    });
  }

  async exportDisciplinaryCases(filters: Record<string, any>, actorUserId?: string) {
    const res = await this.listDisciplinaryCases(filters);
    const lines = ['id,employee_code,subject_name,status,opened_at_ist,summary,outcome'];
    for (const r of res.data) {
      lines.push(
        [
          this.coreService.escapeCsv(r.id),
          this.coreService.escapeCsv(r.employee_code || ''),
          this.coreService.escapeCsv(r.subject_name),
          this.coreService.escapeCsv(r.status),
          this.coreService.escapeCsv(r.opened_at_ist || ''),
          this.coreService.escapeCsv(r.summary),
          this.coreService.escapeCsv(r.outcome || ''),
        ].join(',')
      );
    }
    const csv = lines.join('\n');
    const jobId = await this.coreService.recordExportJob('disciplinary_cases', 'csv', filters, csv, actorUserId);
    return { jobId, rowCount: res.data.length, csv };
  }

  // =========================================================================
  // 4. HEALTH CHECKUP RECORDS (health_checkup)
  // =========================================================================

  async listHealthCheckups(params: { fitness?: string; person_id?: string }) {
    return this.tenantDb.execute(async ({ query }) => {
      const fitParam = params.fitness && params.fitness !== 'all' ? params.fitness : null;
      const personParam = params.person_id ? Number(params.person_id) : null;

      const res = await query(
        `SELECT hc.id, hc.institution_id, hc.person_id, hc.checked_on, hc.kind,
                hc.findings, hc.fitness, hc.next_due_on, hc.file_id,
                p.first_name || ' ' || COALESCE(p.last_name, '') AS person_name,
                e.id AS employee_id, e.employee_code, e.designation
         FROM health_checkup hc
         JOIN person p ON p.id = hc.person_id
         LEFT JOIN employee e ON e.person_id = p.id
         WHERE ($1::text IS NULL OR hc.fitness = $1)
           AND ($2::bigint IS NULL OR hc.person_id = $2)
         ORDER BY hc.checked_on DESC, hc.id DESC`,
        [fitParam, personParam]
      );

      return {
        data: res.rows.map((r: any) => ({
          ...r,
          checked_on_ist: this.coreService.formatIstDate(r.checked_on),
          next_due_on_ist: this.coreService.formatIstDate(r.next_due_on),
        })),
        total: res.rows.length,
      };
    });
  }

  async getHealthCheckup(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT hc.*, p.first_name || ' ' || COALESCE(p.last_name, '') AS person_name, e.employee_code
         FROM health_checkup hc
         JOIN person p ON p.id = hc.person_id
         LEFT JOIN employee e ON e.person_id = p.id
         WHERE hc.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Record Not Found', code: 'HEALTH_CHECKUP_NOT_FOUND', message: `Health checkup '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async createHealthCheckup(dto: CreateHealthCheckupDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `INSERT INTO health_checkup (person_id, checked_on, kind, findings, fitness, next_due_on)
         VALUES ($1, $2::date, $3, $4, COALESCE($5, 'fit'), $6::date)
         RETURNING *`,
        [
          Number(dto.person_id),
          dto.checked_on,
          dto.kind.trim(),
          dto.findings?.trim() || null,
          dto.fitness || 'fit',
          dto.next_due_on || null,
        ]
      );
      return res.rows[0];
    });
  }

  async updateHealthCheckup(id: string, dto: UpdateHealthCheckupDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE health_checkup
         SET checked_on = COALESCE($1::date, checked_on),
             kind = COALESCE($2, kind),
             findings = CASE WHEN $3::boolean THEN $4 ELSE findings END,
             fitness = COALESCE($5, fitness),
             next_due_on = CASE WHEN $6::boolean THEN $7::date ELSE next_due_on END
         WHERE id = $8
         RETURNING *`,
        [
          dto.checked_on || null,
          dto.kind?.trim() || null,
          dto.findings !== undefined,
          dto.findings?.trim() || null,
          dto.fitness || null,
          dto.next_due_on !== undefined,
          dto.next_due_on || null,
          Number(id),
        ]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Record Not Found', code: 'HEALTH_CHECKUP_NOT_FOUND', message: `Health checkup '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async deleteHealthCheckup(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`DELETE FROM health_checkup WHERE id = $1 RETURNING id`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Record Not Found', code: 'HEALTH_CHECKUP_NOT_FOUND', message: `Health checkup '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id };
    });
  }

  async exportHealthCheckups(filters: Record<string, any>, actorUserId?: string) {
    const res = await this.listHealthCheckups(filters);
    const lines = ['id,employee_code,person_name,checked_on_ist,kind,fitness,next_due_on_ist,findings'];
    for (const r of res.data) {
      lines.push(
        [
          this.coreService.escapeCsv(r.id),
          this.coreService.escapeCsv(r.employee_code || ''),
          this.coreService.escapeCsv(r.person_name),
          this.coreService.escapeCsv(r.checked_on_ist || ''),
          this.coreService.escapeCsv(r.kind),
          this.coreService.escapeCsv(r.fitness || ''),
          this.coreService.escapeCsv(r.next_due_on_ist || ''),
          this.coreService.escapeCsv(r.findings || ''),
        ].join(',')
      );
    }
    const csv = lines.join('\n');
    const jobId = await this.coreService.recordExportJob('health_checkups', 'csv', filters, csv, actorUserId);
    return { jobId, rowCount: res.data.length, csv };
  }

  // =========================================================================
  // 5. HR POLICY MANAGEMENT, POLICY APPROVAL & ACKNOWLEDGEMENT
  // =========================================================================

  async listHrPolicies(params: { status?: string; search?: string }, user?: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const statusParam = params.status && params.status !== 'all' ? params.status : null;
      const searchParam = params.search?.trim() ? `%${params.search.trim()}%` : null;

      let myEmployeeId: number | null = null;
      if (user?.userId) {
        const empRes = await query(
          `SELECT e.id FROM app_user u JOIN employee e ON e.person_id = u.person_id WHERE u.id = $1`,
          [Number(user.userId)]
        );
        myEmployeeId = empRes.rows[0]?.id ? Number(empRes.rows[0].id) : null;
      }

      const res = await query(
        `SELECT hp.id, hp.institution_id, hp.title, hp.version, hp.file_id,
                hp.effective_from, hp.status, hp.approved_by, hp.approved_at,
                (SELECT COUNT(*)::int FROM policy_acknowledgement pa WHERE pa.policy_id = hp.id) AS acknowledgement_count,
                (SELECT COUNT(*)::int FROM employee e WHERE e.left_on IS NULL) AS total_active_employees,
                CASE WHEN $3::bigint IS NOT NULL THEN EXISTS (
                  SELECT 1 FROM policy_acknowledgement pa WHERE pa.policy_id = hp.id AND pa.employee_id = $3
                ) ELSE false END AS acknowledged_by_me
         FROM hr_policy hp
         WHERE ($1::text IS NULL OR hp.status = $1)
           AND ($2::text IS NULL OR hp.title ILIKE $2)
         ORDER BY hp.id DESC`,
        [statusParam, searchParam, myEmployeeId]
      );

      return {
        data: res.rows.map((r: any) => ({
          ...r,
          effective_from_ist: this.coreService.formatIstDate(r.effective_from),
          approved_at_ist: this.coreService.formatIstDate(r.approved_at),
        })),
        total: res.rows.length,
      };
    });
  }

  async getHrPolicy(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT hp.*,
                (SELECT COUNT(*)::int FROM policy_acknowledgement pa WHERE pa.policy_id = hp.id) AS acknowledgement_count
         FROM hr_policy hp
         WHERE hp.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Policy Not Found', code: 'HR_POLICY_NOT_FOUND', message: `HR Policy '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async createHrPolicy(dto: CreateHrPolicyDto, actorUserId?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      let fileId: number | null = null;
      if (dto.file_name) {
        const fRes = await query(
          `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
           VALUES ($1, $2, 'application/pdf', 112000, $3)
           RETURNING id`,
          [`hr_policies/${Date.now()}_${dto.file_name}`, dto.file_name.trim(), actorUserId ? Number(actorUserId) : null]
        );
        fileId = fRes.rows[0].id;
      }

      const status = dto.status || 'pending_approval';
      const res = await query(
        `INSERT INTO hr_policy (title, version, file_id, effective_from, status)
         VALUES ($1, COALESCE($2, 1), $3, $4::date, $5)
         RETURNING *`,
        [dto.title.trim(), dto.version ?? 1, fileId, dto.effective_from, status]
      );

      if (status === 'pending_approval') {
        await this.ensureWorkflowInstanceInTx(query, 'hr_policy', Number(res.rows[0].id));
      }

      return res.rows[0];
    });
  }

  async updateHrPolicy(id: string, dto: UpdateHrPolicyDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE hr_policy
         SET title = COALESCE($1, title),
             version = COALESCE($2, version),
             effective_from = COALESCE($3::date, effective_from),
             status = COALESCE($4, status)
         WHERE id = $5
         RETURNING *`,
        [dto.title?.trim() || null, dto.version ?? null, dto.effective_from || null, dto.status || null, Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Policy Not Found', code: 'HR_POLICY_NOT_FOUND', message: `HR Policy '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async reviewHrPolicy(id: string, dto: WorkflowDecisionDto, actorUserId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const cur = await query(`SELECT id, status FROM hr_policy WHERE id = $1`, [Number(id)]);
      if (cur.rows.length === 0) {
        throw new HttpException(
          { title: 'Policy Not Found', code: 'HR_POLICY_NOT_FOUND', message: `HR Policy '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }

      const wfDecision = dto.decision === 'rejected' ? 'rejected' : 'approved';
      const instId = await this.ensureWorkflowInstanceInTx(query, 'hr_policy', Number(id));
      await this.recordWorkflowDecisionInTx(query, instId, Number(actorUserId), wfDecision, dto.remark);

      const res = await query(
        `UPDATE hr_policy
         SET status = $1,
             approved_by = CASE WHEN $1 = 'approved' THEN $2::bigint ELSE NULL END,
             approved_at = CASE WHEN $1 = 'approved' THEN now() ELSE NULL END
         WHERE id = $3
         RETURNING *`,
        [wfDecision, Number(actorUserId), Number(id)]
      );

      return { ...res.rows[0], workflow_instance_id: instId };
    });
  }

  async deleteHrPolicy(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`DELETE FROM hr_policy WHERE id = $1 RETURNING id`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Policy Not Found', code: 'HR_POLICY_NOT_FOUND', message: `HR Policy '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id };
    });
  }

  async exportHrPolicies(filters: Record<string, any>, actorUserId?: string) {
    const res = await this.listHrPolicies(filters);
    const lines = ['id,title,version,effective_from_ist,status,acknowledgement_count'];
    for (const r of res.data) {
      lines.push(
        [
          this.coreService.escapeCsv(r.id),
          this.coreService.escapeCsv(r.title),
          this.coreService.escapeCsv(r.version),
          this.coreService.escapeCsv(r.effective_from_ist || ''),
          this.coreService.escapeCsv(r.status),
          this.coreService.escapeCsv(r.acknowledgement_count),
        ].join(',')
      );
    }
    const csv = lines.join('\n');
    const jobId = await this.coreService.recordExportJob('hr_policies', 'csv', filters, csv, actorUserId);
    return { jobId, rowCount: res.data.length, csv };
  }

  // Policy Acknowledgements (policy_acknowledgement)
  async listPolicyAcknowledgements(params: { policy_id?: string; employee_id?: string }) {
    return this.tenantDb.execute(async ({ query }) => {
      const polParam = params.policy_id ? Number(params.policy_id) : null;
      const empParam = params.employee_id ? Number(params.employee_id) : null;

      const res = await query(
        `SELECT pa.policy_id, pa.employee_id, pa.acknowledged_at, pa.institution_id,
                hp.title AS policy_title, hp.version AS policy_version,
                e.employee_code, p.first_name || ' ' || COALESCE(p.last_name, '') AS employee_name
         FROM policy_acknowledgement pa
         JOIN hr_policy hp ON hp.id = pa.policy_id
         JOIN employee e ON e.id = pa.employee_id
         JOIN person p ON p.id = e.person_id
         WHERE ($1::bigint IS NULL OR pa.policy_id = $1)
           AND ($2::bigint IS NULL OR pa.employee_id = $2)
         ORDER BY pa.acknowledged_at DESC`,
        [polParam, empParam]
      );
      return {
        data: res.rows.map((r: any) => ({
          ...r,
          acknowledged_at_ist: this.coreService.formatIstDate(r.acknowledged_at),
        })),
        total: res.rows.length,
      };
    });
  }

  async acknowledgePolicy(policyId: string, employeeIdOverride: string | undefined, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const polRes = await query(`SELECT id, status FROM hr_policy WHERE id = $1`, [Number(policyId)]);
      if (polRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Policy Not Found', code: 'HR_POLICY_NOT_FOUND', message: `HR Policy '${policyId}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      if (polRes.rows[0].status !== 'approved') {
        throw new HttpException(
          {
            title: 'Policy Not Approved',
            code: 'HR_POLICY_NOT_APPROVED',
            message: 'Only approved HR policies can be acknowledged',
          },
          HttpStatus.BAD_REQUEST
        );
      }

      let empId: number;
      if (employeeIdOverride) {
        empId = Number(employeeIdOverride);
      } else {
        const selfEmp = await this.resolveSignedInEmployeeInTx(query, user?.userId);
        empId = Number(selfEmp.employee_id);
      }

      const res = await query(
        `INSERT INTO policy_acknowledgement (policy_id, employee_id)
         VALUES ($1, $2)
         ON CONFLICT (policy_id, employee_id) DO UPDATE SET acknowledged_at = now()
         RETURNING *`,
        [Number(policyId), empId]
      );
      return res.rows[0];
    });
  }

  async exportPolicyAcknowledgements(filters: Record<string, any>, actorUserId?: string) {
    const res = await this.listPolicyAcknowledgements(filters);
    const lines = ['policy_id,policy_title,policy_version,employee_code,employee_name,acknowledged_at_ist'];
    for (const r of res.data) {
      lines.push(
        [
          this.coreService.escapeCsv(r.policy_id),
          this.coreService.escapeCsv(r.policy_title),
          this.coreService.escapeCsv(r.policy_version),
          this.coreService.escapeCsv(r.employee_code),
          this.coreService.escapeCsv(r.employee_name),
          this.coreService.escapeCsv(r.acknowledged_at_ist || ''),
        ].join(',')
      );
    }
    const csv = lines.join('\n');
    const jobId = await this.coreService.recordExportJob('policy_acknowledgements', 'csv', filters, csv, actorUserId);
    return { jobId, rowCount: res.data.length, csv };
  }

  // =========================================================================
  // 6. RECRUITMENT REQUESTS & STAFF REQUISITIONS (recruitment_request)
  // =========================================================================

  async listRecruitmentRequests(params: { kind?: string; status?: string; department_id?: string }) {
    return this.tenantDb.execute(async ({ query }) => {
      const kindParam = params.kind && params.kind !== 'all' ? params.kind : null;
      const statusParam = params.status && params.status !== 'all' ? params.status : null;
      const deptParam = params.department_id && params.department_id !== 'all' ? Number(params.department_id) : null;

      const res = await query(
        `SELECT rr.id, rr.institution_id, rr.kind, rr.department_id, rr.designation_id,
                rr.positions, rr.qualification, rr.justification, rr.needed_by, rr.status,
                rr.workflow_instance_id, rr.requested_by, rr.created_at,
                COALESCE(d.name, 'General / Non-Academic') AS department_name,
                lv.label AS designation_label,
                COALESCE(p.first_name || ' ' || COALESCE(p.last_name, ''), u.username, '') AS requested_by_name
         FROM recruitment_request rr
         LEFT JOIN department d ON d.id = rr.department_id
         LEFT JOIN lookup_value lv ON lv.id = rr.designation_id
         LEFT JOIN app_user u ON u.id = rr.requested_by
         LEFT JOIN person p ON p.id = u.person_id
         WHERE ($1::text IS NULL OR rr.kind = $1)
           AND ($2::text IS NULL OR rr.status = $2)
           AND ($3::bigint IS NULL OR rr.department_id = $3)
         ORDER BY rr.id DESC`,
        [kindParam, statusParam, deptParam]
      );

      return {
        data: res.rows.map((r: any) => ({
          ...r,
          needed_by_ist: this.coreService.formatIstDate(r.needed_by),
          created_at_ist: this.coreService.formatIstDate(r.created_at),
        })),
        total: res.rows.length,
      };
    });
  }

  async getRecruitmentRequest(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT rr.*, COALESCE(d.name, 'General / Non-Academic') AS department_name, lv.label AS designation_label
         FROM recruitment_request rr
         LEFT JOIN department d ON d.id = rr.department_id
         LEFT JOIN lookup_value lv ON lv.id = rr.designation_id
         WHERE rr.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Not Found', code: 'RECRUITMENT_REQUEST_NOT_FOUND', message: `Recruitment request '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async createRecruitmentRequest(dto: CreateRecruitmentRequestDto, actorUserId?: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const status = dto.status || 'submitted';
      const res = await query(
        `INSERT INTO recruitment_request (
           kind, department_id, designation_id, positions, qualification, justification, needed_by, status, requested_by
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7::date, $8, $9)
         RETURNING *`,
        [
          dto.kind || 'recruitment',
          dto.department_id ? Number(dto.department_id) : null,
          dto.designation_id ? Number(dto.designation_id) : null,
          dto.positions,
          dto.qualification?.trim() || null,
          dto.justification?.trim() || null,
          dto.needed_by || null,
          status,
          actorUserId ? Number(actorUserId) : null,
        ]
      );

      if (status === 'submitted') {
        const wfId = await this.ensureWorkflowInstanceInTx(query, 'recruitment_request', Number(res.rows[0].id));
        await query(`UPDATE recruitment_request SET workflow_instance_id = $1 WHERE id = $2`, [
          wfId,
          res.rows[0].id,
        ]);
        res.rows[0].workflow_instance_id = wfId;
      }

      return res.rows[0];
    });
  }

  async updateRecruitmentRequest(id: string, dto: UpdateRecruitmentRequestDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE recruitment_request
         SET kind = COALESCE($1, kind),
             department_id = CASE WHEN $2::boolean THEN $3::bigint ELSE department_id END,
             designation_id = CASE WHEN $4::boolean THEN $5::bigint ELSE designation_id END,
             positions = COALESCE($6, positions),
             qualification = CASE WHEN $7::boolean THEN $8 ELSE qualification END,
             justification = CASE WHEN $9::boolean THEN $10 ELSE justification END,
             needed_by = CASE WHEN $11::boolean THEN $12::date ELSE needed_by END,
             status = COALESCE($13, status)
         WHERE id = $14
         RETURNING *`,
        [
          dto.kind || null,
          dto.department_id !== undefined,
          dto.department_id ? Number(dto.department_id) : null,
          dto.designation_id !== undefined,
          dto.designation_id ? Number(dto.designation_id) : null,
          dto.positions ?? null,
          dto.qualification !== undefined,
          dto.qualification?.trim() || null,
          dto.justification !== undefined,
          dto.justification?.trim() || null,
          dto.needed_by !== undefined,
          dto.needed_by || null,
          dto.status || null,
          Number(id),
        ]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Not Found', code: 'RECRUITMENT_REQUEST_NOT_FOUND', message: `Recruitment request '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async reviewRecruitmentRequest(id: string, dto: WorkflowDecisionDto, actorUserId: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const cur = await query(`SELECT id, workflow_instance_id FROM recruitment_request WHERE id = $1`, [Number(id)]);
      if (cur.rows.length === 0) {
        throw new HttpException(
          { title: 'Not Found', code: 'RECRUITMENT_REQUEST_NOT_FOUND', message: `Recruitment request '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }

      const wfDecision = dto.decision === 'rejected' ? 'rejected' : 'approved';
      const instId = await this.ensureWorkflowInstanceInTx(
        query,
        'recruitment_request',
        Number(id),
        cur.rows[0].workflow_instance_id
      );
      await this.recordWorkflowDecisionInTx(query, instId, Number(actorUserId), wfDecision, dto.remark);

      const res = await query(
        `UPDATE recruitment_request
         SET status = $1,
             workflow_instance_id = $2
         WHERE id = $3
         RETURNING *`,
        [wfDecision, instId, Number(id)]
      );
      return res.rows[0];
    });
  }

  async deleteRecruitmentRequest(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`DELETE FROM recruitment_request WHERE id = $1 RETURNING id`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Not Found', code: 'RECRUITMENT_REQUEST_NOT_FOUND', message: `Recruitment request '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id };
    });
  }

  async exportRecruitmentRequests(filters: Record<string, any>, actorUserId?: string) {
    const res = await this.listRecruitmentRequests(filters);
    const lines = ['id,kind,department_name,designation_label,positions,needed_by_ist,status,qualification,justification'];
    for (const r of res.data) {
      lines.push(
        [
          this.coreService.escapeCsv(r.id),
          this.coreService.escapeCsv(r.kind),
          this.coreService.escapeCsv(r.department_name),
          this.coreService.escapeCsv(r.designation_label || ''),
          this.coreService.escapeCsv(r.positions),
          this.coreService.escapeCsv(r.needed_by_ist || ''),
          this.coreService.escapeCsv(r.status),
          this.coreService.escapeCsv(r.qualification || ''),
          this.coreService.escapeCsv(r.justification || ''),
        ].join(',')
      );
    }
    const csv = lines.join('\n');
    const jobId = await this.coreService.recordExportJob('recruitment_requests', 'csv', filters, csv, actorUserId);
    return { jobId, rowCount: res.data.length, csv };
  }

  // =========================================================================
  // 7. BUDGET REQUESTS (budget_request — Admin + Staff Self-Service User View)
  // Money handled strictly as PostgreSQL NUMERIC(14,2)::text decimal strings!
  // =========================================================================

  async listBudgetRequests(params: {
    status?: string;
    head?: string;
    department_id?: string;
    academic_year_id?: string;
    requested_by?: string;
  }) {
    return this.tenantDb.execute(async ({ query }) => {
      const statusParam = params.status && params.status !== 'all' ? params.status : null;
      const headParam = params.head && params.head !== 'all' ? params.head : null;
      const deptParam = params.department_id && params.department_id !== 'all' ? Number(params.department_id) : null;
      const ayParam = params.academic_year_id && params.academic_year_id !== 'all' ? Number(params.academic_year_id) : null;
      const reqByParam = params.requested_by ? Number(params.requested_by) : null;

      const res = await query(
        `SELECT br.id, br.institution_id, br.academic_year_id, br.department_id, br.title, br.head,
                br.amount_requested::numeric(14,2)::text AS amount_requested,
                br.amount_approved::numeric(14,2)::text AS amount_approved,
                br.amount_utilised::numeric(14,2)::text AS amount_utilised,
                (COALESCE(br.amount_approved, 0::numeric(14,2)) - br.amount_utilised)::numeric(14,2)::text AS balance_available,
                br.purpose, br.status, br.workflow_instance_id, br.requested_by, br.created_at,
                ay.label AS academic_year_code,
                COALESCE(d.name, 'General / Central') AS department_name,
                COALESCE(p.first_name || ' ' || COALESCE(p.last_name, ''), u.username, '') AS requested_by_name
         FROM budget_request br
         JOIN academic_year ay ON ay.id = br.academic_year_id
         LEFT JOIN department d ON d.id = br.department_id
         LEFT JOIN app_user u ON u.id = br.requested_by
         LEFT JOIN person p ON p.id = u.person_id
         WHERE ($1::text IS NULL OR br.status = $1)
           AND ($2::text IS NULL OR br.head = $2)
           AND ($3::bigint IS NULL OR br.department_id = $3)
           AND ($4::bigint IS NULL OR br.academic_year_id = $4)
           AND ($5::bigint IS NULL OR br.requested_by = $5)
         ORDER BY br.id DESC`,
        [statusParam, headParam, deptParam, ayParam, reqByParam]
      );

      const totalsRes = await query(
        `SELECT
           COALESCE(SUM(br.amount_requested), 0)::numeric(14,2)::text AS total_requested,
           COALESCE(SUM(COALESCE(br.amount_approved, 0)), 0)::numeric(14,2)::text AS total_approved,
           COALESCE(SUM(br.amount_utilised), 0)::numeric(14,2)::text AS total_utilised
         FROM budget_request br
         WHERE ($1::text IS NULL OR br.status = $1)
           AND ($2::text IS NULL OR br.head = $2)
           AND ($3::bigint IS NULL OR br.department_id = $3)
           AND ($4::bigint IS NULL OR br.academic_year_id = $4)
           AND ($5::bigint IS NULL OR br.requested_by = $5)`,
        [statusParam, headParam, deptParam, ayParam, reqByParam]
      );

      return {
        totals: totalsRes.rows[0],
        data: res.rows.map((r: any) => ({
          ...r,
          created_at_ist: this.coreService.formatIstDate(r.created_at),
        })),
        total: res.rows.length,
      };
    });
  }

  async getBudgetRequest(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT br.id, br.institution_id, br.academic_year_id, br.department_id, br.title, br.head,
                br.amount_requested::numeric(14,2)::text AS amount_requested,
                br.amount_approved::numeric(14,2)::text AS amount_approved,
                br.amount_utilised::numeric(14,2)::text AS amount_utilised,
                br.purpose, br.status, br.workflow_instance_id, br.requested_by, br.created_at,
                ay.label AS academic_year_code,
                COALESCE(d.name, 'General / Central') AS department_name
         FROM budget_request br
         JOIN academic_year ay ON ay.id = br.academic_year_id
         LEFT JOIN department d ON d.id = br.department_id
         WHERE br.id = $1`,
        [Number(id)]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Budget Request Not Found', code: 'BUDGET_REQUEST_NOT_FOUND', message: `Budget request '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return res.rows[0];
    });
  }

  async createBudgetRequest(dto: CreateBudgetRequestDto, actorUserId?: string) {
    const amountReq = this.validateDecimalAmount(dto.amount_requested, 'amount_requested');

    const createdId = await this.tenantDb.execute(async ({ query }) => {
      let ayId = dto.academic_year_id ? Number(dto.academic_year_id) : null;
      if (!ayId) {
        const ayRes = await query(`SELECT id FROM academic_year ORDER BY is_current DESC, id DESC LIMIT 1`);
        if (ayRes.rows.length === 0) {
          throw new HttpException(
            { title: 'Missing Academic Year', code: 'ACADEMIC_YEAR_REQUIRED', message: 'No academic year configured' },
            HttpStatus.BAD_REQUEST
          );
        }
        ayId = Number(ayRes.rows[0].id);
      }

      let deptId = dto.department_id ? Number(dto.department_id) : null;
      if (!deptId && actorUserId) {
        const empDept = await query(
          `SELECT e.department_id FROM app_user u JOIN employee e ON e.person_id = u.person_id WHERE u.id = $1`,
          [Number(actorUserId)]
        );
        deptId = empDept.rows[0]?.department_id ? Number(empDept.rows[0].department_id) : null;
      }

      const status = dto.status || 'submitted';
      const res = await query(
        `INSERT INTO budget_request (
           academic_year_id, department_id, title, head, amount_requested, purpose, status, requested_by
         )
         VALUES ($1, $2, $3, $4, $5::numeric(14,2), $6, $7, $8)
         RETURNING id`,
        [
          ayId,
          deptId,
          dto.title.trim(),
          dto.head.trim(),
          amountReq,
          dto.purpose?.trim() || null,
          status,
          actorUserId ? Number(actorUserId) : null,
        ]
      );

      const newId = Number(res.rows[0].id);
      if (status === 'submitted') {
        const wfId = await this.ensureWorkflowInstanceInTx(query, 'budget_request', newId);
        await query(`UPDATE budget_request SET workflow_instance_id = $1 WHERE id = $2`, [wfId, newId]);
      }

      return String(newId);
    });

    return this.getBudgetRequest(createdId);
  }

  async updateBudgetRequest(id: string, dto: UpdateBudgetRequestDto) {
    const amountReq =
      dto.amount_requested !== undefined ? this.validateDecimalAmount(dto.amount_requested, 'amount_requested') : null;
    const amountUtil =
      dto.amount_utilised !== undefined ? this.validateDecimalAmount(dto.amount_utilised, 'amount_utilised') : null;

    await this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `UPDATE budget_request
         SET department_id = CASE WHEN $1::boolean THEN $2::bigint ELSE department_id END,
             title = COALESCE($3, title),
             head = COALESCE($4, head),
             amount_requested = COALESCE($5::numeric(14,2), amount_requested),
             amount_utilised = COALESCE($6::numeric(14,2), amount_utilised),
             purpose = CASE WHEN $7::boolean THEN $8 ELSE purpose END,
             status = COALESCE($9, status)
         WHERE id = $10
         RETURNING id`,
        [
          dto.department_id !== undefined,
          dto.department_id ? Number(dto.department_id) : null,
          dto.title?.trim() || null,
          dto.head?.trim() || null,
          amountReq,
          amountUtil,
          dto.purpose !== undefined,
          dto.purpose?.trim() || null,
          dto.status || null,
          Number(id),
        ]
      );
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Budget Request Not Found', code: 'BUDGET_REQUEST_NOT_FOUND', message: `Budget request '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
    });

    return this.getBudgetRequest(id);
  }

  async reviewBudgetRequest(id: string, dto: WorkflowDecisionDto, actorUserId: string) {
    const approvedStr =
      dto.amount_approved !== undefined ? this.validateDecimalAmount(dto.amount_approved, 'amount_approved') : null;

    await this.tenantDb.execute(async ({ query }) => {
      const cur = await query(
        `SELECT id, amount_requested::numeric(14,2)::text AS amount_requested, workflow_instance_id
         FROM budget_request
         WHERE id = $1`,
        [Number(id)]
      );
      if (cur.rows.length === 0) {
        throw new HttpException(
          { title: 'Budget Request Not Found', code: 'BUDGET_REQUEST_NOT_FOUND', message: `Budget request '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }

      const wfDecision = dto.decision === 'rejected' ? 'rejected' : 'approved';
      const instId = await this.ensureWorkflowInstanceInTx(
        query,
        'budget_request',
        Number(id),
        cur.rows[0].workflow_instance_id
      );
      await this.recordWorkflowDecisionInTx(query, instId, Number(actorUserId), wfDecision, dto.remark);

      const finalApprovedAmount =
        dto.decision === 'rejected'
          ? '0.00'
          : approvedStr !== null
          ? approvedStr
          : cur.rows[0].amount_requested;

      await query(
        `UPDATE budget_request
         SET status = $1,
             amount_approved = CASE WHEN $1 = 'rejected' THEN NULL ELSE $2::numeric(14,2) END,
             workflow_instance_id = $3
         WHERE id = $4`,
        [dto.decision, finalApprovedAmount, instId, Number(id)]
      );
    });

    return this.getBudgetRequest(id);
  }

  async deleteBudgetRequest(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`DELETE FROM budget_request WHERE id = $1 RETURNING id`, [Number(id)]);
      if (res.rows.length === 0) {
        throw new HttpException(
          { title: 'Budget Request Not Found', code: 'BUDGET_REQUEST_NOT_FOUND', message: `Budget request '${id}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      return { deleted: true, id };
    });
  }

  async exportBudgetRequests(filters: Record<string, any>, actorUserId?: string) {
    const res = await this.listBudgetRequests(filters);
    const lines = [
      'id,academic_year_code,department_name,title,head,amount_requested_inr,amount_approved_inr,amount_utilised_inr,status,requested_by_name,created_at_ist',
    ];
    for (const r of res.data) {
      lines.push(
        [
          this.coreService.escapeCsv(r.id),
          this.coreService.escapeCsv(r.academic_year_code),
          this.coreService.escapeCsv(r.department_name),
          this.coreService.escapeCsv(r.title),
          this.coreService.escapeCsv(r.head),
          this.coreService.escapeCsv(r.amount_requested),
          this.coreService.escapeCsv(r.amount_approved || ''),
          this.coreService.escapeCsv(r.amount_utilised),
          this.coreService.escapeCsv(r.status),
          this.coreService.escapeCsv(r.requested_by_name),
          this.coreService.escapeCsv(r.created_at_ist || ''),
        ].join(',')
      );
    }
    const csv = lines.join('\n');
    const jobId = await this.coreService.recordExportJob('budget_requests', 'csv', filters, csv, actorUserId);
    return { jobId, rowCount: res.data.length, csv };
  }

  async importBudgetRequests(dto: ImportCsvRowsDto, actorUserId?: string) {
    const rawRows: Array<Record<string, any>> =
      dto.rows && dto.rows.length > 0
        ? dto.rows
        : dto.csvContent
        ? this.coreService.parseCsvToObjects(dto.csvContent)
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
      try {
        if (!r.title || !String(r.title).trim()) {
          errors.push({ row: rowNum, field: 'title', value: '', message: 'title is required' });
          continue;
        }
        if (!r.head || !String(r.head).trim()) {
          errors.push({ row: rowNum, field: 'head', value: '', message: 'head is required' });
          continue;
        }
        await this.createBudgetRequest(
          {
            title: String(r.title).trim(),
            head: String(r.head).trim(),
            amount_requested: String(r.amount_requested || ''),
            purpose: r.purpose ? String(r.purpose).trim() : undefined,
          },
          actorUserId
        );
        okRows++;
      } catch (err: any) {
        errors.push({
          row: rowNum,
          field: 'amount_requested',
          value: String(r.amount_requested || ''),
          message: err?.response?.message || err?.message || 'Row validation failed',
        });
      }
    }

    const jobId = await this.tenantDb.execute(async ({ query }) => {
      const jobRes = await query(
        `INSERT INTO import_job (
           module_code, entity, mode, status, total_rows, ok_rows, error_rows, errors, created_by, finished_at
         )
         VALUES ('employee_registration', 'budget_request', 'insert', 'done', $1, $2, $3, $4::jsonb, $5, now())
         RETURNING id`,
        [rawRows.length, okRows, errors.length, JSON.stringify(errors), actorUserId ? Number(actorUserId) : null]
      );
      return String(jobRes.rows[0].id);
    });

    return {
      jobId,
      totalRows: rawRows.length,
      okRows,
      errorRows: errors.length,
      errors,
      errorDownloadPath: `/api/v1/employee-registration/imports/${jobId}/errors`,
    };
  }

  // =========================================================================
  // 8. EDITABLE PRINT DOCUMENT TEMPLATE & WORKER PDF RENDERING (document_template + export_job)
  // =========================================================================

  async getPrintTemplate() {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT id, module_code, kind, name, page_size, orientation, body_html, layout, is_default, parameters
         FROM document_template
         WHERE module_code = 'employee_registration'
         ORDER BY is_default DESC, id ASC
         LIMIT 1`
      );

      if (res.rows.length > 0) {
        return res.rows[0];
      }

      const created = await query(
        `INSERT INTO document_template (
           module_code, kind, name, page_size, orientation, body_html, layout, is_default, parameters
         )
         VALUES (
           'employee_registration', 'other', 'Employee Activity Logs & Directory Report',
           'A4', 'landscape',
           '<div class="emp-report"><h2>{{report_title}}</h2><p>Generated on {{generated_at}}</p>{{table_html}}</div>',
           jsonb_build_object(
             'header_html', '<header><h2>{{institute_name}}</h2><p>{{institute_code}} | Establishment & HR</p></header>',
             'footer_html', '<footer><small>Generated by Campus ERP</small></footer>'
           ),
           true,
           ARRAY['institute_name', 'institute_code', 'report_title', 'generated_at', 'table_html']
         )
         RETURNING *`
      );
      return created.rows[0];
    });
  }

  async updatePrintTemplate(dto: UpdateEmployeePrintTemplateDto) {
    const cur = await this.getPrintTemplate();
    return this.tenantDb.execute(async ({ query }) => {
      const curLayout = cur.layout || {};
      const nextLayout = {
        ...curLayout,
        header_html: dto.header_html !== undefined ? dto.header_html : curLayout.header_html || '',
        footer_html: dto.footer_html !== undefined ? dto.footer_html : curLayout.footer_html || '',
      };

      const res = await query(
        `UPDATE document_template
         SET name = COALESCE($1, name),
             page_size = COALESCE($2, page_size),
             orientation = COALESCE($3, orientation),
             body_html = COALESCE($4, body_html),
             layout = $5::jsonb
         WHERE id = $6
         RETURNING *`,
        [
          dto.name?.trim() || null,
          dto.page_size || null,
          dto.orientation || null,
          dto.body_html || null,
          JSON.stringify(nextLayout),
          cur.id,
        ]
      );
      return res.rows[0];
    });
  }

  async renderPdfPrintJob(dto: RenderEmployeePdfDto, actorUserId?: string) {
    const template = await this.getPrintTemplate();
    const reportCode = dto.report_code || 'activity_logs';

    const instInfo = await this.tenantDb.execute(async ({ query }) => {
      const r = await query(
        `SELECT i.name, i.code, ip.institute_code
         FROM institution i
         LEFT JOIN institution_profile ip ON ip.institution_id = i.id
         LIMIT 1`
      );
      return r.rows[0] || { name: 'Campus ERP Institution', code: 'INST' };
    });

    let reportTitle = 'Employee Activity Logs List';
    let tableRowsHtml = '';

    if (reportCode === 'registered_employees' || reportCode === 'location_report') {
      reportTitle =
        reportCode === 'location_report' ? 'Registered Employee Location Report' : 'Registered Employee Report';
      const emps = await this.coreService.listEmployees({ ...(dto.filters || {}), page: 1, limit: 200 });
      tableRowsHtml = `<table border="1" cellspacing="0" cellpadding="6" width="100%"><thead><tr><th>Code</th><th>Name</th><th>Staff Type</th><th>Designation</th><th>Department</th><th>District / City</th></tr></thead><tbody>${emps.data
        .map(
          (e: any) =>
            `<tr><td>${e.employee_code}</td><td>${e.full_name}</td><td>${e.staff_type}</td><td>${e.designation}</td><td>${e.department_name || 'General'}</td><td>${e.address?.district || '-'} / ${e.address?.city || '-'}</td></tr>`
        )
        .join('')}</tbody></table>`;
    } else {
      const logs = await this.coreService.listActivityLogs({ ...(dto.filters || {}), page: 1, limit: 200 });
      tableRowsHtml = `<table border="1" cellspacing="0" cellpadding="6" width="100%"><thead><tr><th>Date (IST)</th><th>Actor</th><th>Category</th><th>Action</th><th>Entity</th></tr></thead><tbody>${logs.data
        .map(
          (l: any) =>
            `<tr><td>${l.at_ist || ''}</td><td>${l.actor_name}</td><td>${l.actor_category}</td><td>${l.action}</td><td>${l.entity}</td></tr>`
        )
        .join('')}</tbody></table>`;
    }

    const generatedAt = this.coreService.formatIstDate(new Date()) || '';
    const replaceVars = (html: string) =>
      (html || '')
        .replace(/\{\{institute_name\}\}/g, instInfo.name || '')
        .replace(/\{\{institute_code\}\}/g, instInfo.institute_code || instInfo.code || '')
        .replace(/\{\{report_title\}\}/g, reportTitle)
        .replace(/\{\{generated_at\}\}/g, generatedAt)
        .replace(/\{\{table_html\}\}/g, tableRowsHtml);

    const renderedHtml = [
      replaceVars(template.layout?.header_html || ''),
      replaceVars(template.body_html || ''),
      replaceVars(template.layout?.footer_html || ''),
    ].join('\n');

    const jobId = await this.coreService.recordExportJob(
      reportCode,
      'pdf',
      { ...(dto.filters || {}), templateId: template.id },
      renderedHtml,
      actorUserId
    );

    return {
      jobId,
      status: 'queued',
      format: 'pdf',
      templateId: String(template.id),
      reportCode,
      renderedHtml,
    };
  }
}
