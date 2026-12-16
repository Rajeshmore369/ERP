import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { NestFactory } from '@nestjs/core';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import { withPlatformTransaction, closePools } from '@campus-erp/db';
import { AppModule } from '../src/app.module.js';

const JWT_SECRET = process.env.JWT_SECRET || 'campus_erp_super_secret_jwt_key_2026_dev';
const BASE = '/api/v1/employee-registration';
const HOST_A = 'empreg-a.test';
const HOST_B = 'empreg-b.test';

async function cleanupEmployeeRegistrationColleges(query: any) {
  const insts = await query("SELECT id FROM institution WHERE code IN ('test_empreg_a', 'test_empreg_b')");
  const ids = insts.rows.map((r: any) => r.id);
  if (ids.length === 0) return;
  const del = (sql: string) => query(sql, [ids]);
  await del('DELETE FROM audit_log WHERE institution_id = ANY($1)');
  await del('DELETE FROM login_activity WHERE institution_id = ANY($1)');
  await del('DELETE FROM policy_acknowledgement WHERE institution_id = ANY($1)');
  await del('DELETE FROM hr_policy WHERE institution_id = ANY($1)');
  await del('DELETE FROM employee_lifecycle_task WHERE institution_id = ANY($1)');
  await del('DELETE FROM lifecycle_checklist WHERE institution_id = ANY($1)');
  await del('DELETE FROM employee_document_request WHERE institution_id = ANY($1)');
  await del('DELETE FROM person_document WHERE institution_id = ANY($1)');
  await del('DELETE FROM incident_report WHERE institution_id = ANY($1)');
  await del('DELETE FROM disciplinary_case WHERE institution_id = ANY($1)');
  await del('DELETE FROM health_checkup WHERE institution_id = ANY($1)');
  await del('DELETE FROM recruitment_request WHERE institution_id = ANY($1)');
  await del('DELETE FROM budget_request WHERE institution_id = ANY($1)');
  await del(
    'DELETE FROM workflow_action WHERE instance_id IN (SELECT id FROM workflow_instance WHERE institution_id = ANY($1))'
  );
  await del('DELETE FROM workflow_instance WHERE institution_id = ANY($1)');
  await del('DELETE FROM workflow_definition WHERE institution_id = ANY($1)');
  await del('DELETE FROM employee_institution_link WHERE institution_id = ANY($1)');
  await del('DELETE FROM message WHERE institution_id = ANY($1)');
  await del('DELETE FROM otp_challenge WHERE institution_id = ANY($1)');
  await del('DELETE FROM module_setting WHERE institution_id = ANY($1)');
  await del('DELETE FROM import_job WHERE institution_id = ANY($1)');
  await del('DELETE FROM export_job WHERE institution_id = ANY($1)');
  await del('DELETE FROM document_template WHERE institution_id = ANY($1)');
  await del('DELETE FROM number_series WHERE institution_id = ANY($1)');
  await del('DELETE FROM custom_field_def WHERE institution_id = ANY($1)');
  await del('DELETE FROM access_lock WHERE institution_id = ANY($1)');
  await del('DELETE FROM user_module_access WHERE institution_id = ANY($1)');
  await del('UPDATE employee SET reports_to_employee_id = NULL WHERE institution_id = ANY($1)');
  await del('UPDATE department SET head_employee_id = NULL WHERE institution_id = ANY($1)');
  await del('DELETE FROM employee WHERE institution_id = ANY($1)');
  await del('DELETE FROM lookup_value WHERE institution_id = ANY($1)');
  await del('DELETE FROM department WHERE institution_id = ANY($1)');
  await del('DELETE FROM academic_year WHERE institution_id = ANY($1)');
  await del('DELETE FROM institution_profile WHERE institution_id = ANY($1)');
  await del('DELETE FROM role_permission WHERE institution_id = ANY($1)');
  await del('DELETE FROM user_role WHERE user_id IN (SELECT id FROM app_user WHERE institution_id = ANY($1))');
  await del('DELETE FROM role WHERE institution_id = ANY($1)');
  await del('UPDATE person SET photo_file_id = NULL WHERE institution_id = ANY($1)');
  await del('DELETE FROM user_preference WHERE institution_id = ANY($1)');
  await del('DELETE FROM stored_file WHERE institution_id = ANY($1)');
  await del('DELETE FROM app_user WHERE institution_id = ANY($1)');
  await del('DELETE FROM person WHERE institution_id = ANY($1)');
  await del('DELETE FROM tenant_module WHERE institution_id = ANY($1)');
  await del('DELETE FROM tenant_domain WHERE institution_id = ANY($1)');
  await del('DELETE FROM institution WHERE id = ANY($1)');
}

const FACULTY_PERMS = [
  'employee_registration.employee_document_request.view',
  'employee_registration.employee_document_request.create',
  'employee_registration.hr_policy.view',
  'employee_registration.policy_acknowledgement.view',
  'employee_registration.policy_acknowledgement.create',
  'employee_registration.budget_request.view',
  'employee_registration.budget_request.create',
  'employee_registration.recruitment_request.view',
  'employee_registration.recruitment_request.create',
];

describe('Prompt 07: Employee Registration Module Suite', () => {
  let app: INestApplication;
  let collegeAId: string;
  let collegeBId: string;
  let deptAId: string;
  let facAEmployeeId: string;
  let facAPersonId: string;

  let adminAToken: string;
  let facAToken: string;
  let restrictedAToken: string;
  let adminBToken: string;

  // Record IDs created in College A for two-college isolation checks
  const createdA: Record<string, string> = {};

  const asA = (req: request.Test, token = adminAToken) =>
    req.set('Host', HOST_A).set('Authorization', `Bearer ${token}`);
  const asB = (req: request.Test) => req.set('Host', HOST_B).set('Authorization', `Bearer ${adminBToken}`);

  beforeAll(async () => {
    const pwHash = await bcrypt.hash('Password@123', 10);
    let adminAUserId = '';
    let facAUserId = '';
    let restrictedAUserId = '';
    let adminBUserId = '';

    await withPlatformTransaction(async ({ query }) => {
      await cleanupEmployeeRegistrationColleges(query);

      const aRes = await query(
        `INSERT INTO institution (code, name, type, affiliation, status)
         VALUES ('test_empreg_a', 'Employee Records Test College A', 'autonomous_college', 'State Univ', 'active')
         RETURNING id`
      );
      collegeAId = aRes.rows[0].id.toString();
      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeAId,
        HOST_A,
      ]);
      await query(
        `INSERT INTO institution_profile (institution_id, short_name, institute_code) VALUES ($1, 'ERTA', 'AISHE-ER-A')`,
        [collegeAId]
      );
      await query(
        `INSERT INTO academic_year (institution_id, label, starts_on, ends_on, is_current)
         VALUES ($1, '2026-27', '2026-06-01', '2027-05-31', true)`,
        [collegeAId]
      );
      const dRes = await query(
        `INSERT INTO department (institution_id, code, name, kind) VALUES ($1, 'CSE', 'Computer Science', 'academic') RETURNING id`,
        [collegeAId]
      );
      deptAId = dRes.rows[0].id.toString();
      await query(
        `INSERT INTO number_series (institution_id, purpose, name, prefix, suffix, next_number, pad_to, is_active)
         VALUES ($1, 'employee_code', 'Test Employee Series', 'EMPT-', '', 500, 4, true)`,
        [collegeAId]
      );

      const pAdmin = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email) VALUES ($1, 'Admin', 'ER-A', 'admin@empreg-a.test') RETURNING id`,
        [collegeAId]
      );
      const uAdmin = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin@empreg-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pAdmin.rows[0].id, pwHash]
      );
      adminAUserId = uAdmin.rows[0].id.toString();

      const pFac = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email, address)
         VALUES ($1, 'Lakshmi', 'Iyer', 'faculty@empreg-a.test', '{"district":"Mysuru","taluka":"Mysuru","city":"Saraswathipuram"}'::jsonb)
         RETURNING id`,
        [collegeAId]
      );
      facAPersonId = pFac.rows[0].id.toString();
      const eFac = await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type, joined_on)
         VALUES ($1, $2, 'EMP-ERA-001', $3, 'Associate Professor', 'teaching', '2020-07-01') RETURNING id`,
        [collegeAId, facAPersonId, deptAId]
      );
      facAEmployeeId = eFac.rows[0].id.toString();
      const uFac = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'faculty@empreg-a.test', $3, 'active') RETURNING id`,
        [collegeAId, facAPersonId, pwHash]
      );
      facAUserId = uFac.rows[0].id.toString();

      const pRest = await query(
        `INSERT INTO person (institution_id, first_name, email) VALUES ($1, 'Auditor', 'auditor@empreg-a.test') RETURNING id`,
        [collegeAId]
      );
      const uRest = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'auditor@empreg-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pRest.rows[0].id, pwHash]
      );
      restrictedAUserId = uRest.rows[0].id.toString();

      const bRes = await query(
        `INSERT INTO institution (code, name, type, affiliation, status)
         VALUES ('test_empreg_b', 'Employee Records Test College B', 'affiliated_college', 'Central Univ', 'active')
         RETURNING id`
      );
      collegeBId = bRes.rows[0].id.toString();
      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeBId,
        HOST_B,
      ]);
      await query(
        `INSERT INTO academic_year (institution_id, label, starts_on, ends_on, is_current)
         VALUES ($1, '2026-27', '2026-06-01', '2027-05-31', true)`,
        [collegeBId]
      );
      const pAdminB = await query(
        `INSERT INTO person (institution_id, first_name, email) VALUES ($1, 'Admin', 'admin@empreg-b.test') RETURNING id`,
        [collegeBId]
      );
      const uAdminB = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin@empreg-b.test', $3, 'active') RETURNING id`,
        [collegeBId, pAdminB.rows[0].id, pwHash]
      );
      adminBUserId = uAdminB.rows[0].id.toString();
    });

    const nowMs = Date.now();
    const sign = (claims: Record<string, any>) =>
      jwt.sign({ ...claims, issuedAtMs: nowMs }, JWT_SECRET, { expiresIn: '2h' });

    adminAToken = sign({
      userId: adminAUserId,
      institutionId: collegeAId,
      roles: ['College admin'],
      permissions: ['*'],
    });
    facAToken = sign({
      userId: facAUserId,
      personId: facAPersonId,
      institutionId: collegeAId,
      roles: ['Faculty Member'],
      permissions: FACULTY_PERMS,
    });
    restrictedAToken = sign({
      userId: restrictedAUserId,
      institutionId: collegeAId,
      roles: ['Auditor'],
      permissions: ['institute_settings.institution_profile.view'],
    });
    adminBToken = sign({
      userId: adminBUserId,
      institutionId: collegeBId,
      roles: ['College admin'],
      permissions: ['*'],
    });

    app = await NestFactory.create(AppModule, { logger: false });
    app.setGlobalPrefix('api/v1');
    app.use(cookieParser());
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: false }));
    await app.init();
  });

  afterAll(async () => {
    if (app) await app.close();
    await withPlatformTransaction(async ({ query }) => {
      await cleanupEmployeeRegistrationColleges(query);
    });
    await closePools();
  });

  // ===========================================================================
  // Business Rule 1: Employee code from number_series (employee_code) unless typed
  // ===========================================================================
  describe('Business Rule 1: employee code', () => {
    it('generates employee_code from number_series with row lock when omitted', async () => {
      const res = await asA(request(app.getHttpServer()).post(`${BASE}/employees`)).send({
        first_name: 'Ravi',
        last_name: 'Shankar',
        email: 'ravi.shankar@empreg-a.test',
        staff_type: 'teaching',
        designation: 'Assistant Professor',
        department_id: deptAId,
        address: { district: 'Bengaluru Urban', taluka: 'Bengaluru North', city: 'Bengaluru' },
        custom_fields: { specialization: 'Compiler Design' },
      });
      expect(res.status).toBe(201);
      expect(res.body.employee_code).toBe('EMPT-0500');
      createdA.employee = String(res.body.id);

      const res2 = await asA(request(app.getHttpServer()).post(`${BASE}/employees`)).send({
        first_name: 'Anita',
        email: 'anita@empreg-a.test',
        staff_type: 'teaching',
        designation: 'Assistant Professor',
        department_id: deptAId,
      });
      expect(res2.status).toBe(201);
      expect(res2.body.employee_code).toBe('EMPT-0501');
    });

    it('uses a typed employee_code and rejects duplicates with EMPLOYEE_CODE_EXISTS', async () => {
      const typed = await asA(request(app.getHttpServer()).post(`${BASE}/employees`)).send({
        first_name: 'Typed',
        email: 'typed.code@empreg-a.test',
        employee_code: 'MANUAL-77',
        staff_type: 'teaching',
        designation: 'Professor',
        department_id: deptAId,
      });
      expect(typed.status).toBe(201);
      expect(typed.body.employee_code).toBe('MANUAL-77');

      const dup = await asA(request(app.getHttpServer()).post(`${BASE}/employees`)).send({
        first_name: 'Dup',
        email: 'dup.code@empreg-a.test',
        employee_code: 'MANUAL-77',
        staff_type: 'teaching',
        designation: 'Professor',
      });
      expect(dup.status).toBe(409);
      expect(dup.body.code).toBe('EMPLOYEE_CODE_EXISTS');
    });
  });

  // ===========================================================================
  // Business Rule 2: Staff type is teaching, non-teaching, technical or supporting
  // ===========================================================================
  describe('Business Rule 2: staff types', () => {
    it('accepts all four staff types; branch is optional for non-academic staff', async () => {
      for (const st of ['non_teaching', 'technical', 'supporting']) {
        const res = await asA(request(app.getHttpServer()).post(`${BASE}/employees`)).send({
          first_name: `Staff ${st}`,
          email: `${st}@empreg-a.test`,
          staff_type: st,
          designation: 'Office staff',
        });
        expect(res.status).toBe(201);
        expect(res.body.staff_type).toBe(st);
        expect(res.body.department_id).toBeNull();
      }
      const filtered = await asA(request(app.getHttpServer()).get(`${BASE}/employees?staff_type=technical`));
      expect(filtered.status).toBe(200);
      expect(filtered.body.data.every((e: any) => e.staff_type === 'technical')).toBe(true);
      expect(filtered.body.total).toBe(1);
    });

    it('rejects an unknown staff type with 400', async () => {
      const res = await asA(request(app.getHttpServer()).post(`${BASE}/employees`)).send({
        first_name: 'Bad',
        email: 'bad.type@empreg-a.test',
        staff_type: 'contractual',
        designation: 'Clerk',
      });
      expect(res.status).toBe(400);
    });
  });

  // ===========================================================================
  // Business Rule 3: Import / export via import_job / export_job with error file
  // ===========================================================================
  describe('Business Rule 3: import and export jobs', () => {
    it('downloads the CSV import template', async () => {
      const res = await asA(request(app.getHttpServer()).get(`${BASE}/employees/import/template`));
      expect(res.status).toBe(200);
      expect(res.text.split('\n')[0]).toContain('first_name,last_name,email');
    });

    it('imports valid rows, records errors in import_job and serves a downloadable error CSV', async () => {
      const csv = [
        'employee_code,first_name,last_name,email,staff_type,designation,department_code,district,taluka,city',
        ',Kavya,Rao,kavya.rao@empreg-a.test,teaching,Assistant Professor,CSE,Udupi,Kundapura,Kundapura',
        ',Bad,Row,bad.row@empreg-a.test,contractual,Clerk,,,,',
        ',NoDept,Row,nodept@empreg-a.test,teaching,Lecturer,XYZ,,,',
      ].join('\n');
      const res = await asA(request(app.getHttpServer()).post(`${BASE}/employees/import`)).send({ csvContent: csv });
      expect(res.status).toBe(201);
      expect(res.body.totalRows).toBe(3);
      expect(res.body.okRows).toBe(1);
      expect(res.body.errorRows).toBe(2);

      const errCsv = await asA(request(app.getHttpServer()).get(`${BASE}/imports/${res.body.jobId}/errors`));
      expect(errCsv.status).toBe(200);
      expect(errCsv.text).toContain('row,field,value,error_message');
      expect(errCsv.text).toContain('staff_type');
      expect(errCsv.text).toContain('XYZ');

      const roundTrip = await asA(request(app.getHttpServer()).get(`${BASE}/employees?search=kavya.rao`));
      expect(roundTrip.body.total).toBe(1);
      expect(roundTrip.body.data[0].address.district).toBe('Udupi');
    });

    it('export matches on-screen filters (staff_type + custom field) and writes export_job', async () => {
      const list = await asA(
        request(app.getHttpServer()).get(
          `${BASE}/employees?staff_type=teaching&custom_field_key=specialization&custom_field_value=Compiler`
        )
      );
      const exp = await asA(
        request(app.getHttpServer()).get(
          `${BASE}/employees/export?staff_type=teaching&custom_field_key=specialization&custom_field_value=Compiler`
        )
      );
      expect(exp.status).toBe(200);
      expect(exp.body.rowCount).toBe(list.body.total);
      expect(exp.body.rowCount).toBe(1);
      expect(exp.body.csv).toContain('EMPT-0500');

      const jobs = await withPlatformTransaction(async ({ query }) =>
        query(`SELECT format, status FROM export_job WHERE id = $1`, [exp.body.jobId])
      );
      expect(jobs.rows[0].format).toBe('csv');
      expect(jobs.rows[0].status).toBe('done');
    });
  });

  // ===========================================================================
  // Business Rule 4: Login email sends a one-time set-password link via Resend
  // ===========================================================================
  describe('Business Rule 4: one-time set-password link', () => {
    it('emails a link (never a password) and the link works exactly once', async () => {
      const res = await asA(
        request(app.getHttpServer()).post(`${BASE}/employees/${createdA.employee}/send-login-email`)
      );
      expect(res.status).toBe(201);
      expect(res.body.provider).toBe('resend');
      expect(res.body.setPasswordUrl).toMatch(/\/set-password\?token=[a-f0-9]{64}$/);

      const msg = await withPlatformTransaction(async ({ query }) =>
        query(`SELECT channel, body FROM message WHERE id = $1`, [res.body.messageId])
      );
      expect(msg.rows[0].channel).toBe('email');
      expect(msg.rows[0].body).toContain('/set-password?token=');
      expect(msg.rows[0].body.toLowerCase()).not.toMatch(/password\s*[:=]/);

      const token = new URL(res.body.setPasswordUrl).searchParams.get('token');
      const otp = await withPlatformTransaction(async ({ query }) =>
        query(`SELECT purpose, code_hash FROM otp_challenge WHERE institution_id = $1 ORDER BY id DESC LIMIT 1`, [
          collegeAId,
        ])
      );
      expect(otp.rows[0].purpose).toBe('set_password');
      expect(otp.rows[0].code_hash).not.toBe(token);

      const first = await request(app.getHttpServer())
        .post(`${BASE}/set-password`)
        .set('Host', HOST_A)
        .send({ token, newPassword: 'Campus@2026Strong' });
      expect(first.status).toBe(201);
      expect(first.body.status).toBe('active');

      const second = await request(app.getHttpServer())
        .post(`${BASE}/set-password`)
        .set('Host', HOST_A)
        .send({ token, newPassword: 'Campus@2026Again' });
      expect(second.status).toBe(400);
      expect(second.body.code).toBe('INVALID_OR_EXPIRED_SET_PASSWORD_LINK');
    });

    it('bulk lock and unlock access record access_lock rows', async () => {
      const lock = await asA(request(app.getHttpServer()).post(`${BASE}/employees/activity/bulk-lock`)).send({
        employee_ids: [createdA.employee],
        reason: 'Audit hold',
      });
      expect(lock.status).toBe(201);
      expect(lock.body.lockedCount).toBe(1);
      const locked = await asA(request(app.getHttpServer()).get(`${BASE}/employees?status=locked`));
      expect(locked.body.data.map((e: any) => String(e.id))).toContain(createdA.employee);

      const unlock = await asA(request(app.getHttpServer()).post(`${BASE}/employees/activity/bulk-unlock`)).send({
        employee_ids: [createdA.employee],
      });
      expect(unlock.body.unlockedCount).toBe(1);
    });
  });

  // ===========================================================================
  // Module-owned resources: create in College A (feeds isolation tests)
  // ===========================================================================
  describe('Module-owned resources and workflows', () => {
    it('creates institution link, checklist and lifecycle tasks', async () => {
      const link = await asA(request(app.getHttpServer()).post(`${BASE}/institution-links`)).send({
        employee_id: createdA.employee,
        linked_institution_id: collegeBId,
        kind: 'link',
        is_default_branch: true,
      });
      expect(link.status).toBe(201);
      createdA.link = String(link.body.id);

      const cl = await asA(request(app.getHttpServer()).post(`${BASE}/lifecycle-checklists`)).send({
        kind: 'onboarding',
        name: 'Faculty On-Boarding',
        role_code: 'faculty',
        sections: [{ title: 'Documents', steps: [{ key: 'verify_docs', label: 'Verify degrees' }] }],
        header_html: '<h3>On-Boarding</h3>',
        footer_html: '<small>HR</small>',
      });
      expect(cl.status).toBe(201);
      expect(cl.body.items.section_count).toBe(1);
      createdA.checklist = String(cl.body.id);

      const sections = await asA(
        request(app.getHttpServer()).put(`${BASE}/lifecycle-checklists/${createdA.checklist}`)
      ).send({ section_count: 3 });
      expect(sections.body.items.sections).toHaveLength(3);

      const tasks = await asA(request(app.getHttpServer()).post(`${BASE}/lifecycle-tasks`)).send({
        employee_id: createdA.employee,
        checklist_id: createdA.checklist,
      });
      expect(tasks.status).toBe(201);
      expect(tasks.body.assignedCount).toBe(1);
      createdA.task = String(tasks.body.tasks[0].id);

      const inactive = await asA(
        request(app.getHttpServer()).put(`${BASE}/lifecycle-checklists/${createdA.checklist}`)
      ).send({ is_active: false });
      expect(inactive.body.items.is_active).toBe(false);
    });

    it('runs Form 16 request, upload and download', async () => {
      const reqRes = await asA(
        request(app.getHttpServer()).post(`${BASE}/self-service/document-requests`),
        facAToken
      ).send({ doc_type: 'form16', financial_year: '2025-26' });
      expect(reqRes.status).toBe(201);
      expect(String(reqRes.body.employee_id)).toBe(facAEmployeeId);
      createdA.docRequest = String(reqRes.body.id);

      const early = await asA(
        request(app.getHttpServer()).get(`${BASE}/document-requests/${createdA.docRequest}/download`),
        facAToken
      );
      expect(early.status).toBe(400);
      expect(early.body.code).toBe('DOCUMENT_FILE_NOT_UPLOADED');

      const up = await asA(
        request(app.getHttpServer()).post(`${BASE}/document-requests/${createdA.docRequest}/upload`)
      ).send({ file_name: 'Form16_2025_26.pdf', mime_type: 'application/pdf', size_bytes: 120000 });
      expect(up.status).toBe(201);
      expect(up.body.status).toBe('uploaded');

      const dl = await asA(
        request(app.getHttpServer()).get(`${BASE}/document-requests/${createdA.docRequest}/download`),
        facAToken
      );
      expect(dl.status).toBe(200);
      expect(dl.body.fileName).toBe('Form16_2025_26.pdf');

      const ess = await asA(request(app.getHttpServer()).get(`${BASE}/self-service/overview`), facAToken);
      expect(ess.status).toBe(200);
      expect(ess.body.documentRequests.length).toBeGreaterThanOrEqual(1);
    });

    it('handles incidents, escalation to disciplinary case and health checkups', async () => {
      const inc = await asA(request(app.getHttpServer()).post(`${BASE}/incident-reports`)).send({
        against_employee_id: facAEmployeeId,
        occurred_on: '2026-07-10',
        category: 'code_of_conduct',
        description: 'Missed invigilation duty without notice.',
      });
      expect(inc.status).toBe(201);
      createdA.incident = String(inc.body.id);

      const esc = await asA(request(app.getHttpServer()).post(`${BASE}/incident-reports/${createdA.incident}/escalate`)).send({
        summary: 'Formal enquiry',
      });
      expect(esc.status).toBe(201);
      createdA.case = String(esc.body.id);
      const incAfter = await asA(request(app.getHttpServer()).get(`${BASE}/incident-reports/${createdA.incident}`));
      expect(incAfter.body.status).toBe('action_taken');
      expect(String(incAfter.body.disciplinary_case_id)).toBe(createdA.case);

      const hc = await asA(request(app.getHttpServer()).post(`${BASE}/health-checkups`)).send({
        person_id: facAPersonId,
        checked_on: '2026-07-01',
        kind: 'annual_medical',
        fitness: 'fit',
        next_due_on: '2027-07-01',
      });
      expect(hc.status).toBe(201);
      createdA.health = String(hc.body.id);
    });

    it('approves an HR policy through the workflow engine and records acknowledgement', async () => {
      const pol = await asA(request(app.getHttpServer()).post(`${BASE}/hr-policies`)).send({
        title: 'Research Consultancy Policy',
        effective_from: '2026-08-01',
      });
      expect(pol.status).toBe(201);
      expect(pol.body.status).toBe('pending_approval');
      createdA.policy = String(pol.body.id);

      const earlyAck = await asA(
        request(app.getHttpServer()).post(`${BASE}/hr-policies/${createdA.policy}/acknowledge`),
        facAToken
      ).send({});
      expect(earlyAck.status).toBe(400);

      const facApprove = await asA(
        request(app.getHttpServer()).post(`${BASE}/hr-policies/${createdA.policy}/review`),
        facAToken
      ).send({ decision: 'approved' });
      expect(facApprove.status).toBe(403);

      const approve = await asA(request(app.getHttpServer()).post(`${BASE}/hr-policies/${createdA.policy}/review`)).send({
        decision: 'approved',
        remark: 'Approved by principal',
      });
      expect(approve.status).toBe(201);
      expect(approve.body.status).toBe('approved');

      const actions = await withPlatformTransaction(async ({ query }) =>
        query(`SELECT decision FROM workflow_action WHERE instance_id = $1`, [approve.body.workflow_instance_id])
      );
      expect(actions.rows[0].decision).toBe('approved');

      const ack = await asA(
        request(app.getHttpServer()).post(`${BASE}/hr-policies/${createdA.policy}/acknowledge`),
        facAToken
      ).send({});
      expect(ack.status).toBe(201);
      expect(String(ack.body.employee_id)).toBe(facAEmployeeId);
    });

    it('handles recruitment requests and staff requisitions with approval', async () => {
      const rr = await asA(request(app.getHttpServer()).post(`${BASE}/recruitment-requests`), facAToken).send({
        kind: 'staff_requisition',
        department_id: deptAId,
        positions: 1,
        qualification: 'Diploma in Electronics',
      });
      expect(rr.status).toBe(201);
      expect(rr.body.workflow_instance_id).toBeTruthy();
      createdA.recruitment = String(rr.body.id);

      const rev = await asA(
        request(app.getHttpServer()).post(`${BASE}/recruitment-requests/${createdA.recruitment}/review`)
      ).send({ decision: 'rejected', remark: 'Budget freeze' });
      expect(rev.body.status).toBe('rejected');
    });

    it('keeps budget amounts as exact NUMERIC(14,2) strings through partial approval', async () => {
      const br = await asA(request(app.getHttpServer()).post(`${BASE}/self-service/budget-requests`), facAToken).send({
        title: 'Robotics lab kits',
        head: 'equipment',
        amount_requested: '450000.10',
      });
      expect(br.status).toBe(201);
      expect(br.body.amount_requested).toBe('450000.10');
      expect(String(br.body.department_id)).toBe(deptAId);
      createdA.budget = String(br.body.id);

      const bad = await asA(request(app.getHttpServer()).post(`${BASE}/budget-requests`)).send({
        title: 'Bad',
        head: 'event',
        amount_requested: '12.345',
      });
      expect(bad.status).toBe(400);
      expect(bad.body.code).toBe('INVALID_DECIMAL_AMOUNT');

      const rev = await asA(request(app.getHttpServer()).post(`${BASE}/budget-requests/${createdA.budget}/review`)).send({
        decision: 'partially_approved',
        amount_approved: '350000.05',
      });
      expect(rev.status).toBe(201);
      expect(rev.body.status).toBe('partially_approved');
      expect(rev.body.amount_approved).toBe('350000.05');

      const mine = await asA(request(app.getHttpServer()).get(`${BASE}/self-service/budget-requests`), facAToken);
      expect(mine.body.data.map((b: any) => String(b.id))).toContain(createdA.budget);
      expect(mine.body.data[0].balance_available).toBe('350000.05');
    });

    it('builds organogram, settings, location report filters and renders a PDF job from the editable template', async () => {
      await asA(request(app.getHttpServer()).put(`${BASE}/employees/${createdA.employee}`)).send({
        reports_to_employee_id: facAEmployeeId,
      });
      const org = await asA(request(app.getHttpServer()).get(`${BASE}/organogram`));
      expect(org.status).toBe(200);
      const root = org.body.roots.find((n: any) => String(n.id) === facAEmployeeId);
      expect(root.children.map((c: any) => String(c.id))).toContain(createdA.employee);

      const role = await asA(request(app.getHttpServer()).post(`${BASE}/settings/lookups`)).send({
        list_code: 'employee_role',
        label: 'Dean Academics',
      });
      expect(role.status).toBe(201);
      const kp = await asA(request(app.getHttpServer()).post(`${BASE}/settings/employee-roles/${role.body.id}/key-person`)).send({
        is_key_person_role: true,
      });
      expect(kp.body.meta.is_key_person_role).toBe(true);

      const loc = await asA(request(app.getHttpServer()).get(`${BASE}/reports/location?district=Mysuru`));
      expect(loc.status).toBe(200);
      expect(loc.body.total).toBe(1);
      expect(loc.body.rows[0].taluka).toBe('Mysuru');
      const byCity = await asA(request(app.getHttpServer()).get(`${BASE}/reports/location?city=Bengaluru`));
      expect(byCity.body.rows.every((r: any) => r.city === 'Bengaluru')).toBe(true);

      const tmpl = await asA(request(app.getHttpServer()).put(`${BASE}/templates/print`)).send({
        header_html: '<header>{{institute_name}} — Custom HR header</header>',
      });
      expect(tmpl.status).toBe(200);
      const pdf = await asA(request(app.getHttpServer()).post(`${BASE}/templates/render-pdf`)).send({
        report_code: 'activity_logs',
      });
      expect(pdf.status).toBe(201);
      expect(pdf.body.format).toBe('pdf');
      expect(pdf.body.renderedHtml).toContain('Custom HR header');
      const job = await withPlatformTransaction(async ({ query }) =>
        query(`SELECT format, status FROM export_job WHERE id = $1`, [pdf.body.jobId])
      );
      expect(job.rows[0].format).toBe('pdf');
      expect(job.rows[0].status).toBe('queued');
    });

    it('writes audit_log rows for mutating requests and lists them in Activity Logs', async () => {
      const logs = await withPlatformTransaction(async ({ query }) =>
        query(`SELECT COUNT(*)::int AS c FROM audit_log WHERE institution_id = $1 AND entity LIKE 'employee-registration%'`, [
          collegeAId,
        ])
      );
      expect(logs.rows[0].c).toBeGreaterThan(5);
      const res = await asA(request(app.getHttpServer()).get(`${BASE}/activity-logs?action=POST`));
      expect(res.status).toBe(200);
      expect(res.body.data.every((l: any) => l.action === 'POST')).toBe(true);
    });
  });

  // ===========================================================================
  // Two-college isolation across every module-owned table
  // ===========================================================================
  describe('Two-college RLS isolation', () => {
    const lists: Array<[string, string, string]> = [
      ['employee', 'employees', 'employee'],
      ['employee_institution_link', 'institution-links', 'link'],
      ['lifecycle_checklist', 'lifecycle-checklists', 'checklist'],
      ['employee_lifecycle_task', 'lifecycle-tasks', 'task'],
      ['employee_document_request', 'document-requests', 'docRequest'],
      ['incident_report', 'incident-reports', 'incident'],
      ['disciplinary_case', 'disciplinary-cases', 'case'],
      ['health_checkup', 'health-checkups', 'health'],
      ['hr_policy', 'hr-policies', 'policy'],
      ['recruitment_request', 'recruitment-requests', 'recruitment'],
      ['budget_request', 'budget-requests', 'budget'],
    ];

    for (const [table, path, key] of lists) {
      it(`College B cannot list or read College A ${table}`, async () => {
        const list = await asB(request(app.getHttpServer()).get(`${BASE}/${path}`));
        expect(list.status).toBe(200);
        const ids = (list.body.data || []).map((r: any) => String(r.id));
        expect(ids).not.toContain(createdA[key]);

        const one = await asB(request(app.getHttpServer()).get(`${BASE}/${path}/${createdA[key]}`));
        expect(one.status).toBe(404);
      });
    }

    it('College B cannot see College A policy acknowledgements, update or delete A records', async () => {
      const acks = await asB(request(app.getHttpServer()).get(`${BASE}/policy-acknowledgements`));
      expect(acks.body.total).toBe(0);

      const upd = await asB(request(app.getHttpServer()).put(`${BASE}/budget-requests/${createdA.budget}`)).send({
        title: 'Hijack',
      });
      expect(upd.status).toBe(404);
      const delRes = await asB(request(app.getHttpServer()).delete(`${BASE}/health-checkups/${createdA.health}`));
      expect(delRes.status).toBe(404);

      const dash = await asB(request(app.getHttpServer()).get(`${BASE}/dashboard`));
      expect(dash.body.metrics.total_employees).toBe(0);
    });

    it('rejects a College A token on the College B host', async () => {
      const res = await request(app.getHttpServer())
        .get(`${BASE}/employees`)
        .set('Host', HOST_B)
        .set('Authorization', `Bearer ${adminAToken}`);
      expect(res.status).toBe(403);
    });
  });

  // ===========================================================================
  // Permissions per role
  // ===========================================================================
  describe('Role permissions', () => {
    it('College admin can manage employees and settings', async () => {
      const res = await asA(request(app.getHttpServer()).get(`${BASE}/settings`));
      expect(res.status).toBe(200);
      expect(res.body.departments.length).toBeGreaterThanOrEqual(1);
    });

    it('Faculty member can use self-service but not the admin directory', async () => {
      const ess = await asA(request(app.getHttpServer()).get(`${BASE}/self-service/overview`), facAToken);
      expect(ess.status).toBe(200);
      const dir = await asA(request(app.getHttpServer()).get(`${BASE}/employees`), facAToken);
      expect(dir.status).toBe(403);
      const create = await asA(request(app.getHttpServer()).post(`${BASE}/employees`), facAToken).send({
        first_name: 'X',
        email: 'x@empreg-a.test',
        staff_type: 'teaching',
        designation: 'Y',
      });
      expect(create.status).toBe(403);
      const budgetApprove = await asA(
        request(app.getHttpServer()).post(`${BASE}/budget-requests/${createdA.budget}/review`),
        facAToken
      ).send({ decision: 'approved' });
      expect(budgetApprove.status).toBe(403);
    });

    it('Restricted user gets 403 on every module screen', async () => {
      for (const p of ['dashboard', 'employees', 'self-service/overview', 'budget-requests', 'activity-logs']) {
        const res = await asA(request(app.getHttpServer()).get(`${BASE}/${p}`), restrictedAToken);
        expect(res.status).toBe(403);
      }
    });
  });
});
