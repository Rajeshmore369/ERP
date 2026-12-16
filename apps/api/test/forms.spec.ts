import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { NestFactory } from '@nestjs/core';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import { withPlatformTransaction, withTenantTransaction, closePools } from '@campus-erp/db';
import { AppModule } from '../src/app.module.js';
import { renderDocumentTemplateToPdf } from '../../worker/dist/index.js';

const JWT_SECRET = process.env.JWT_SECRET || 'campus_erp_super_secret_jwt_key_2026_dev';
const BASE = '/api/v1/forms';
const HOST_A = 'forms-a.test';
const HOST_B = 'forms-b.test';

async function cleanupFormsColleges(query: any) {
  const insts = await query("SELECT id FROM institution WHERE code IN ('test_forms_a', 'test_forms_b')");
  const ids = insts.rows.map((r: any) => r.id);
  if (ids.length === 0) return;
  const del = (sql: string) => query(sql, [ids]);

  await del('DELETE FROM audit_log WHERE institution_id = ANY($1)');
  await del('DELETE FROM workflow_action WHERE institution_id = ANY($1)');
  await del('DELETE FROM workflow_instance WHERE institution_id = ANY($1)');
  await del('DELETE FROM workflow_definition WHERE institution_id = ANY($1)');
  await del('DELETE FROM form_assignment WHERE institution_id = ANY($1)');
  await del('DELETE FROM form_response WHERE institution_id = ANY($1)');
  await del('DELETE FROM form_status_def WHERE institution_id = ANY($1)');
  await del('DELETE FROM form_definition WHERE institution_id = ANY($1)');
  await del('DELETE FROM form_category WHERE institution_id = ANY($1)');
  await del('DELETE FROM otp_challenge WHERE institution_id = ANY($1)');
  await del('DELETE FROM student_enrollment WHERE institution_id = ANY($1)');
  await del('DELETE FROM student WHERE institution_id = ANY($1)');
  await del('DELETE FROM section WHERE institution_id = ANY($1)');
  await del('DELETE FROM batch WHERE institution_id = ANY($1)');
  await del('DELETE FROM term WHERE institution_id = ANY($1)');
  await del('DELETE FROM program WHERE institution_id = ANY($1)');
  await del('DELETE FROM department WHERE institution_id = ANY($1)');
  await del('DELETE FROM academic_year WHERE institution_id = ANY($1)');
  await del('DELETE FROM import_job WHERE institution_id = ANY($1)');
  await del('DELETE FROM export_job WHERE institution_id = ANY($1)');
  await del('DELETE FROM document_template WHERE institution_id = ANY($1)');
  await del('DELETE FROM stored_file WHERE institution_id = ANY($1)');
  await del('DELETE FROM user_module_access WHERE institution_id = ANY($1)');
  await del('DELETE FROM institution_profile WHERE institution_id = ANY($1)');
  await del('DELETE FROM role_permission WHERE institution_id = ANY($1)');
  await del('DELETE FROM user_role WHERE user_id IN (SELECT id FROM app_user WHERE institution_id = ANY($1))');
  await del('DELETE FROM role WHERE institution_id = ANY($1)');
  await del('DELETE FROM app_user WHERE institution_id = ANY($1)');
  await del('DELETE FROM person WHERE institution_id = ANY($1)');
  await del('DELETE FROM tenant_module WHERE institution_id = ANY($1)');
  await del('DELETE FROM tenant_domain WHERE institution_id = ANY($1)');
  await del('DELETE FROM institution WHERE id = ANY($1)');
}

describe('Prompt 13: Forms (forms) Module Suite', () => {
  let app: INestApplication;

  let collegeAId: string;
  let collegeBId: string;
  let sectionAId: string;

  let adminAToken: string;
  let coordinatorToken: string;
  let viewerToken: string;
  let student1AssignedToken: string;
  let student2UnassignedToken: string;
  let restrictedToken: string;
  let adminBToken: string;

  let student1PersonAId: string;
  let student1IdA: string;
  let student2IdA: string;

  const createdA: Record<string, string> = {};

  const asA = (req: request.Test, token = adminAToken) =>
    req.set('Host', HOST_A).set('Authorization', `Bearer ${token}`);
  const asB = (req: request.Test, token = adminBToken) =>
    req.set('Host', HOST_B).set('Authorization', `Bearer ${token}`);

  beforeAll(async () => {
    const pwHash = await bcrypt.hash('Password@123', 10);
    let adminAUserId = '';
    let coordinatorUserId = '';
    let viewerUserId = '';
    let student1UserId = '';
    let student2UserId = '';
    let restrictedUserId = '';
    let adminBUserId = '';

    await withPlatformTransaction(async ({ query }) => {
      await cleanupFormsColleges(query);

      await query(
        `INSERT INTO module_catalog (code, name, suite, requires, institution_types, is_core)
         VALUES ('forms', 'Forms', 'administration', '{}', NULL, false)
         ON CONFLICT (code) DO NOTHING`
      );

      // ----------------- COLLEGE A (starts with forms OFF by default) -----------------
      const aRes = await query(
        `INSERT INTO institution (code, name, type, affiliation, status)
         VALUES ('test_forms_a', 'Forms Test Autonomous College A', 'autonomous_college', 'State Univ', 'active')
         RETURNING id`
      );
      collegeAId = aRes.rows[0].id.toString();
      await query(
        `INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`,
        [collegeAId, HOST_A]
      );
      await query(
        `INSERT INTO institution_profile (institution_id, short_name, institute_code)
         VALUES ($1, 'FRMA', 'AISHE-FRM-A')`,
        [collegeAId]
      );

      const ayRes = await query(
        `INSERT INTO academic_year (institution_id, label, starts_on, ends_on, is_current)
         VALUES ($1, '2026-27', '2026-06-01', '2027-05-31', true) RETURNING id`,
        [collegeAId]
      );
      const termRes = await query(
        `INSERT INTO term (institution_id, academic_year_id, name, seq, starts_on, ends_on)
         VALUES ($1, $2, 'Semester 1', 1, '2026-06-01', '2026-11-30') RETURNING id`,
        [collegeAId, ayRes.rows[0].id]
      );
      const deptRes = await query(
        `INSERT INTO department (institution_id, code, name, kind)
         VALUES ($1, 'CSE', 'Computer Science', 'academic') RETURNING id`,
        [collegeAId]
      );
      const progRes = await query(
        `INSERT INTO program (institution_id, department_id, code, name, level, duration_terms, sanctioned_intake, is_active)
         VALUES ($1, $2, 'BTECH-CSE', 'B.Tech Computer Science', 'ug', 8, 60, true) RETURNING id`,
        [collegeAId, deptRes.rows[0].id]
      );
      const batchRes = await query(
        `INSERT INTO batch (institution_id, program_id, start_year, end_year, is_active)
         VALUES ($1, $2, 2026, 2030, true) RETURNING id`,
        [collegeAId, progRes.rows[0].id]
      );
      const secRes = await query(
        `INSERT INTO section (institution_id, batch_id, term_id, name, is_active)
         VALUES ($1, $2, $3, 'Division A', true) RETURNING id`,
        [collegeAId, batchRes.rows[0].id, termRes.rows[0].id]
      );
      sectionAId = secRes.rows[0].id.toString();

      const mkUser = async (first: string, last: string, email: string) => {
        const p = await query(
          `INSERT INTO person (institution_id, first_name, last_name, email, phone)
           VALUES ($1, $2, $3, $4, '+919845011111') RETURNING id`,
          [collegeAId, first, last, email]
        );
        const u = await query(
          `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
           VALUES ($1, $2, $3, $4, 'active') RETURNING id`,
          [collegeAId, p.rows[0].id, email, pwHash]
        );
        return { personId: p.rows[0].id.toString(), userId: u.rows[0].id.toString() };
      };

      adminAUserId = (await mkUser('Admin', 'FormsA', 'admin@forms-a.test')).userId;
      coordinatorUserId = (await mkUser('Coord', 'FormsA', 'coord@forms-a.test')).userId;
      viewerUserId = (await mkUser('Viewer', 'FormsA', 'viewer@forms-a.test')).userId;
      restrictedUserId = (await mkUser('Blocked', 'FormsA', 'blocked@forms-a.test')).userId;

      const stu1 = await mkUser('Ananya', 'LearnerOne', 'learner1@forms-a.test');
      student1UserId = stu1.userId;
      student1PersonAId = stu1.personId;
      const stu1Row = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, status)
         VALUES ($1, $2, 'FRM-STU-0001', 'active') RETURNING id`,
        [collegeAId, student1PersonAId]
      );
      student1IdA = stu1Row.rows[0].id.toString();

      const stu2 = await mkUser('Rohan', 'LearnerTwo', 'learner2@forms-a.test');
      student2UserId = stu2.userId;
      const stu2Row = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, status)
         VALUES ($1, $2, 'FRM-STU-0002', 'active') RETURNING id`,
        [collegeAId, stu2.personId]
      );
      student2IdA = stu2Row.rows[0].id.toString();

      // ----------------- COLLEGE B (forms ON for two-college RLS isolation) -----------------
      const bRes = await query(
        `INSERT INTO institution (code, name, type, affiliation, status)
         VALUES ('test_forms_b', 'Forms Test Affiliated College B', 'affiliated_college', 'Central Univ', 'active')
         RETURNING id`
      );
      collegeBId = bRes.rows[0].id.toString();
      await query(
        `INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`,
        [collegeBId, HOST_B]
      );
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled) VALUES ($1, 'forms', true)`,
        [collegeBId]
      );
      const pAdminB = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Admin', 'FormsB', 'admin@forms-b.test') RETURNING id`,
        [collegeBId]
      );
      const uAdminB = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin@forms-b.test', $3, 'active') RETURNING id`,
        [collegeBId, pAdminB.rows[0].id, pwHash]
      );
      adminBUserId = uAdminB.rows[0].id.toString();
    });

    adminAToken = jwt.sign(
      { userId: adminAUserId, institutionId: collegeAId, roles: ['College admin'], permissions: ['*'] },
      JWT_SECRET
    );
    coordinatorToken = jwt.sign(
      {
        userId: coordinatorUserId,
        institutionId: collegeAId,
        roles: ['Form Coordinator'],
        permissions: [
          'forms.form_category.view',
          'forms.form_category.create',
          'forms.form_category.update',
          'forms.form_definition.view',
          'forms.form_definition.create',
          'forms.form_definition.update',
          'forms.form_assignment.view',
          'forms.form_assignment.create',
          'forms.form_response.view',
        ],
      },
      JWT_SECRET
    );
    viewerToken = jwt.sign(
      {
        userId: viewerUserId,
        institutionId: collegeAId,
        roles: ['Forms Auditor'],
        permissions: ['forms.form_category.view', 'forms.form_definition.view'],
      },
      JWT_SECRET
    );
    student1AssignedToken = jwt.sign(
      {
        userId: student1UserId,
        institutionId: collegeAId,
        roles: ['student'],
        permissions: [
          'forms.form_definition.view',
          'forms.form_assignment.view',
          'forms.form_response.view',
          'forms.form_response.create',
        ],
      },
      JWT_SECRET
    );
    student2UnassignedToken = jwt.sign(
      {
        userId: student2UserId,
        institutionId: collegeAId,
        roles: ['student'],
        permissions: [
          'forms.form_definition.view',
          'forms.form_assignment.view',
          'forms.form_response.view',
          'forms.form_response.create',
        ],
      },
      JWT_SECRET
    );
    restrictedToken = jwt.sign(
      {
        userId: restrictedUserId,
        institutionId: collegeAId,
        roles: ['Blocked Staff'],
        permissions: ['workspace.bookmark.view'],
      },
      JWT_SECRET
    );
    adminBToken = jwt.sign(
      { userId: adminBUserId, institutionId: collegeBId, roles: ['College admin'], permissions: ['*'] },
      JWT_SECRET
    );

    app = await NestFactory.create(AppModule, { logger: false });
    app.setGlobalPrefix('api/v1');
    app.use(cookieParser());
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  });

  afterAll(async () => {
    if (app) await app.close();
    await withPlatformTransaction(async ({ query }) => {
      await cleanupFormsColleges(query);
    });
    await closePools();
  });

  it('1. Module switch: off by default hides navigation and returns 403 MODULE_DISABLED on every endpoint; turning on reveals navigation', async () => {
    const navOff = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    expect(navOff.status).toBe(200);
    const offCodes = navOff.body.suites.flatMap((s: any) => s.modules.map((m: any) => m.code));
    expect(offCodes).not.toContain('forms');

    for (const path of [
      `${BASE}/overview`,
      `${BASE}/categories`,
      `${BASE}/definitions`,
      `${BASE}/assignments`,
      `${BASE}/responses`,
      `${BASE}/learner/my-forms`,
      `${BASE}/public/some-slug`,
    ]) {
      const res = await asA(request(app.getHttpServer()).get(path));
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('MODULE_DISABLED');
    }

    // Switch module ON for College A
    await withPlatformTransaction(async ({ query }) => {
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'forms', true)
         ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
        [collegeAId]
      );
    });

    const navOn = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    expect(navOn.status).toBe(200);
    const onModules = navOn.body.suites.flatMap((s: any) => s.modules);
    expect(onModules.some((m: any) => m.code === 'forms' && m.path === '/forms')).toBe(true);
  });

  it('2. Role & module permission matrix: allowed roles succeed; missing permissions or blocked module access get 403', async () => {
    // Restricted user blocked via user_module_access
    const blockedRes = await asA(request(app.getHttpServer()).get(`${BASE}/categories`), restrictedToken);
    expect(blockedRes.status).toBe(403);
    expect(blockedRes.body.code).toBe('MODULE_ACCESS_DENIED');

    // Coordinator can create a category
    const catRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/categories`)
        .send({ name: 'Public Stakeholders & Events', audience: 'public', is_active: true }),
      coordinatorToken
    );
    expect(catRes.status).toBe(201);
    createdA.publicCatId = catRes.body.id;

    // Learner category by Admin
    const lrnCatRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/categories`)
        .send({ name: 'Learner Course Surveys', audience: 'learner', is_active: true })
    );
    expect(lrnCatRes.status).toBe(201);
    createdA.learnerCatId = lrnCatRes.body.id;

    // Viewer can read categories, but gets 403 on create and export
    const viewerRead = await asA(request(app.getHttpServer()).get(`${BASE}/categories`), viewerToken);
    expect(viewerRead.status).toBe(200);
    expect(viewerRead.body.total).toBeGreaterThanOrEqual(2);

    const viewerCreate = await asA(
      request(app.getHttpServer()).post(`${BASE}/categories`).send({ name: 'Should Fail' }),
      viewerToken
    );
    expect(viewerCreate.status).toBe(403);
    expect(viewerCreate.body.code).toBe('PERMISSION_DENIED');

    const viewerExport = await asA(
      request(app.getHttpServer()).get(`${BASE}/categories/export`),
      viewerToken
    );
    expect(viewerExport.status).toBe(403);

    // Coordinator lacks forms.settings.configure and forms.form_category.delete
    const tmpls = await asA(request(app.getHttpServer()).get(`${BASE}/print-templates`));
    expect(tmpls.status).toBe(200);
    createdA.templateId = String(tmpls.body[0].id);

    const coordEditTmpl = await asA(
      request(app.getHttpServer())
        .put(`${BASE}/print-templates/${createdA.templateId}`)
        .send({ name: 'Unauthorized Template Edit' }),
      coordinatorToken
    );
    expect(coordEditTmpl.status).toBe(403);
    expect(coordEditTmpl.body.code).toBe('PERMISSION_DENIED');

    // Student cannot create categories or form definitions
    const stuCreateCat = await asA(
      request(app.getHttpServer()).post(`${BASE}/categories`).send({ name: 'Student Cat' }),
      student1AssignedToken
    );
    expect(stuCreateCat.status).toBe(403);
  });

  it('3. Business Rule 1: A public form gets a slug and QR code; learner forms need sign-in and reject public access', async () => {
    // 3a. Create Public Form (with OTP enabled to also verify OTP flow)
    const pubFormRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/definitions`)
        .send({
          title: 'Campus Open Day Visitor Feedback',
          audience: 'public',
          category_id: createdA.publicCatId,
          require_otp: true,
          schema: {
            sections: [
              {
                id: 'sec_visitor',
                title: 'Visitor Profile',
                fields: [
                  { key: 'visitor_name', label: 'Visitor Name', field_type: 'text', is_required: true },
                  {
                    key: 'rating',
                    label: 'Campus Rating',
                    field_type: 'select',
                    options: ['5 - Excellent', '4 - Good', '3 - Average'],
                    is_required: true,
                  },
                ],
              },
            ],
          },
        })
    );
    expect(pubFormRes.status).toBe(201);
    expect(pubFormRes.body.public_slug).toMatch(/^campus-open-day-visitor-feedback-/);
    expect(pubFormRes.body.requires_sign_in).toBe(false);
    expect(pubFormRes.body.qr_svg).toContain('<svg');
    createdA.publicFormId = pubFormRes.body.id;
    createdA.publicFormSlug = pubFormRes.body.public_slug;

    // Dedicated QR endpoint returns public_url and SVG QR code
    const qrRes = await asA(
      request(app.getHttpServer()).get(`${BASE}/definitions/${createdA.publicFormId}/qr`)
    );
    expect(qrRes.status).toBe(200);
    expect(qrRes.body.public_slug).toBe(createdA.publicFormSlug);
    expect(qrRes.body.public_url).toContain(`/public/forms/${createdA.publicFormSlug}`);
    expect(qrRes.body.qr_svg).toContain('<svg xmlns="http://www.w3.org/2000/svg"');

    // Unauthenticated visitor loads public form by slug
    const loadPub = await request(app.getHttpServer())
      .get(`${BASE}/public/${createdA.publicFormSlug}`)
      .set('Host', HOST_A);
    expect(loadPub.status).toBe(200);
    expect(loadPub.body.title).toBe('Campus Open Day Visitor Feedback');

    // Submitting OTP-enabled public form without OTP fails with OTP_REQUIRED
    const noOtpSub = await request(app.getHttpServer())
      .post(`${BASE}/public/${createdA.publicFormSlug}/submit`)
      .set('Host', HOST_A)
      .send({ answers: { visitor_name: 'Meera Nair', rating: '5 - Excellent' } });
    expect(noOtpSub.status).toBe(400);
    expect(noOtpSub.body.code).toBe('OTP_REQUIRED');

    // Send & verify OTP then submit without authentication
    const otpSend = await request(app.getHttpServer())
      .post(`${BASE}/public/${createdA.publicFormSlug}/otp/send`)
      .set('Host', HOST_A)
      .send({ target: '+919845099887' });
    expect(otpSend.status).toBe(201);
    expect(otpSend.body.dev_otp_code).toHaveLength(6);

    const otpVerify = await request(app.getHttpServer())
      .post(`${BASE}/public/${createdA.publicFormSlug}/otp/verify`)
      .set('Host', HOST_A)
      .send({ challenge_id: otpSend.body.challenge_id, code: otpSend.body.dev_otp_code });
    expect(otpVerify.status).toBe(201);
    expect(otpVerify.body.verified).toBe(true);

    const pubSubmit = await request(app.getHttpServer())
      .post(`${BASE}/public/${createdA.publicFormSlug}/submit`)
      .set('Host', HOST_A)
      .send({
        otp_challenge_id: otpSend.body.challenge_id,
        answers: { visitor_name: 'Meera Nair', rating: '5 - Excellent' },
      });
    expect(pubSubmit.status).toBe(201);
    createdA.publicResponseId = pubSubmit.body.id;

    // 3b. Create Learner Form (even if public_slug is passed, it is stripped to null and requires sign-in!)
    const lrnFormRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/definitions`)
        .send({
          title: 'Mid-Semester Teaching Effectiveness Survey',
          audience: 'students',
          category_id: createdA.learnerCatId,
          public_slug: 'should-be-ignored-for-learner',
          schema: {
            sections: [
              {
                id: 'sec_eval',
                title: 'Course Evaluation',
                fields: [
                  {
                    key: 'clarity_score',
                    label: 'Concept Clarity (1 to 5)',
                    field_type: 'number',
                    is_required: true,
                    validation: { min: 1, max: 5 },
                  },
                ],
              },
            ],
          },
        })
    );
    expect(lrnFormRes.status).toBe(201);
    expect(lrnFormRes.body.public_slug).toBeNull();
    expect(lrnFormRes.body.qr_svg).toBeNull();
    expect(lrnFormRes.body.requires_sign_in).toBe(true);
    createdA.learnerFormId = lrnFormRes.body.id;

    // Requesting QR code on a learner form fails with LEARNER_FORM_NO_PUBLIC_SLUG
    const lrnQrFail = await asA(
      request(app.getHttpServer()).get(`${BASE}/definitions/${createdA.learnerFormId}/qr`)
    );
    expect(lrnQrFail.status).toBe(400);
    expect(lrnQrFail.body.code).toBe('LEARNER_FORM_NO_PUBLIC_SLUG');

    // Unauthenticated learner access fails with 401
    const unauthList = await request(app.getHttpServer())
      .get(`${BASE}/learner/my-forms`)
      .set('Host', HOST_A);
    expect(unauthList.status).toBe(401);

    const unauthSubmit = await request(app.getHttpServer())
      .post(`${BASE}/learner/${createdA.learnerFormId}/submit`)
      .set('Host', HOST_A)
      .send({ answers: { clarity_score: 5 } });
    expect(unauthSubmit.status).toBe(401);

    // Assign learner form specifically to Student 1
    const assignRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/assignments`)
        .send({
          form_id: createdA.learnerFormId,
          student_id: student1IdA,
          due_on: '2027-01-31',
        })
    );
    expect(assignRes.status).toBe(201);
    createdA.assignmentId = assignRes.body.id;

    // Signed-in unassigned Student 2 is refused with 403 FORM_NOT_ASSIGNED_TO_LEARNER
    const unassignedSub = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/learner/${createdA.learnerFormId}/submit`)
        .send({ answers: { clarity_score: 4 } }),
      student2UnassignedToken
    );
    expect(unassignedSub.status).toBe(403);
    expect(unassignedSub.body.code).toBe('FORM_NOT_ASSIGNED_TO_LEARNER');

    // Signed-in assigned Student 1 sees the form and submits successfully
    const myForms = await asA(
      request(app.getHttpServer()).get(`${BASE}/learner/my-forms`),
      student1AssignedToken
    );
    expect(myForms.status).toBe(200);
    expect(myForms.body.some((f: any) => f.id === createdA.learnerFormId)).toBe(true);

    const lrnSubmit = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/learner/${createdA.learnerFormId}/submit`)
        .send({ answers: { clarity_score: 5 } }),
      student1AssignedToken
    );
    expect(lrnSubmit.status).toBe(201);
    expect(String(lrnSubmit.body.student_id)).toBe(student1IdA);
    expect(String(lrnSubmit.body.respondent_person_id)).toBe(student1PersonAId);
    createdA.learnerResponseId = lrnSubmit.body.id;
  });

  it('4. Business Rule 2: JSON schema enforces sections, field types, validation rules, and conditional visibility', async () => {
    // 4a. Reject invalid schemas (unknown conditional dependency, unsupported field_type, select without options)
    const badDepRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/definitions`)
        .send({
          title: 'Broken Visibility Dependency Form',
          audience: 'public',
          schema: {
            sections: [
              {
                id: 's1',
                title: 'Section 1',
                fields: [
                  {
                    key: 'reason',
                    label: 'Reason',
                    field_type: 'text',
                    conditional_visibility: { depends_on: 'non_existent_field', operator: 'equals', value: 'Yes' },
                  },
                ],
              },
            ],
          },
        })
    );
    expect(badDepRes.status).toBe(400);
    expect(badDepRes.body.code).toBe('INVALID_FORM_SCHEMA');

    const badTypeRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/definitions`)
        .send({
          title: 'Broken Field Type Form',
          audience: 'public',
          schema: {
            sections: [
              {
                id: 's1',
                title: 'Section 1',
                fields: [{ key: 'f1', label: 'F1', field_type: 'unsupported_widget' }],
              },
            ],
          },
        })
    );
    expect(badTypeRes.status).toBe(400);
    expect(badTypeRes.body.code).toBe('INVALID_FORM_SCHEMA');

    // 4b. Create valid multi-section form with conditional section + conditional field + strict validation
    const condFormRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/definitions`)
        .send({
          title: 'Sponsored Research Grant Interest Form',
          audience: 'public',
          public_slug: 'research-grant-interest-2026',
          schema: {
            description: 'Multi-section conditional validation form',
            sections: [
              {
                id: 'sec_core',
                title: 'Applicant Details',
                fields: [
                  {
                    key: 'applicant_email',
                    label: 'Official Email',
                    field_type: 'email',
                    is_required: true,
                  },
                  {
                    key: 'needs_funding',
                    label: 'Request Seed Funding?',
                    field_type: 'select',
                    options: ['Yes', 'No'],
                    is_required: true,
                  },
                  {
                    key: 'project_summary',
                    label: 'Project Summary',
                    field_type: 'textarea',
                    is_required: true,
                    validation: { min_length: 10, max_length: 300 },
                  },
                ],
              },
              {
                id: 'sec_funding',
                title: 'Seed Funding Budget Breakdown',
                conditional_visibility: {
                  depends_on: 'needs_funding',
                  operator: 'equals',
                  value: 'Yes',
                },
                fields: [
                  {
                    key: 'requested_amount_inr',
                    label: 'Requested Amount (INR)',
                    field_type: 'decimal',
                    is_required: true,
                    validation: { min: 1000, max: 500000 },
                  },
                  {
                    key: 'ethics_clearance_code',
                    label: 'Ethics Clearance Code',
                    field_type: 'text',
                    is_required: true,
                    validation: { pattern: '^ETH-[0-9]{4}$' },
                    conditional_visibility: {
                      depends_on: 'requested_amount_inr',
                      operator: 'greater_than',
                      value: 100000,
                    },
                  },
                ],
              },
            ],
          },
        })
    );
    expect(condFormRes.status).toBe(201);
    const condSlug = condFormRes.body.public_slug;

    // Case 1: needs_funding = 'No' hides entire sec_funding -> submission succeeds WITHOUT requested_amount_inr!
    const hiddenSectionOk = await request(app.getHttpServer())
      .post(`${BASE}/public/${condSlug}/submit`)
      .set('Host', HOST_A)
      .send({
        answers: {
          applicant_email: 'prof.rao@college.edu',
          needs_funding: 'No',
          project_summary: 'AI-driven Smart Irrigation Controller',
        },
      });
    expect(hiddenSectionOk.status).toBe(201);
    expect(hiddenSectionOk.body.answers.requested_amount_inr).toBeUndefined();

    // Case 2: needs_funding = 'Yes' reveals sec_funding -> omitting requested_amount_inr FAILS validation!
    const missingCondField = await request(app.getHttpServer())
      .post(`${BASE}/public/${condSlug}/submit`)
      .set('Host', HOST_A)
      .send({
        answers: {
          applicant_email: 'prof.rao@college.edu',
          needs_funding: 'Yes',
          project_summary: 'AI-driven Smart Irrigation Controller',
        },
      });
    expect(missingCondField.status).toBe(400);
    expect(missingCondField.body.code).toBe('FORM_VALIDATION_FAILED');
    expect(missingCondField.body.detail).toContain('Requested Amount (INR)');

    // Case 3: requested_amount_inr = '250000.5' (> 100000) reveals ethics_clearance_code -> omitting or bad pattern FAILS!
    const missingHighValueEthics = await request(app.getHttpServer())
      .post(`${BASE}/public/${condSlug}/submit`)
      .set('Host', HOST_A)
      .send({
        answers: {
          applicant_email: 'prof.rao@college.edu',
          needs_funding: 'Yes',
          project_summary: 'High-budget Quantum Sensing Testbed',
          requested_amount_inr: '250000.5',
          ethics_clearance_code: 'BADCODE',
        },
      });
    expect(missingHighValueEthics.status).toBe(400);
    expect(missingHighValueEthics.body.code).toBe('FORM_VALIDATION_FAILED');
    expect(missingHighValueEthics.body.detail).toContain('Ethics Clearance Code');

    // Case 4: Valid ethics_clearance_code 'ETH-2026' + exact paise decimal normalization ('250000.5' -> '250000.50') SUCCEEDS!
    const validHighValue = await request(app.getHttpServer())
      .post(`${BASE}/public/${condSlug}/submit`)
      .set('Host', HOST_A)
      .send({
        answers: {
          applicant_email: 'prof.rao@college.edu',
          needs_funding: 'Yes',
          project_summary: 'High-budget Quantum Sensing Testbed',
          requested_amount_inr: '250000.5',
          ethics_clearance_code: 'ETH-2026',
        },
      });
    expect(validHighValue.status).toBe(201);
    expect(validHighValue.body.answers.requested_amount_inr).toBe('250000.50');
    expect(validHighValue.body.answers.ethics_clearance_code).toBe('ETH-2026');
  });

  it('5. CSV import templates, error CSV round-trip, filtered exports, workflow approval, and editable document_template PDF in worker', async () => {
    // 5a. Category CSV template + import with 1 valid row and 1 invalid audience row
    const catTmpl = await asA(
      request(app.getHttpServer()).get(`${BASE}/categories/import/template`)
    );
    expect(catTmpl.status).toBe(200);
    expect(catTmpl.text).toContain('name,audience,is_active');

    const catImp = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/categories/import`)
        .send({
          csvContent: [
            'name,audience,is_active',
            'Imported Alumni Feedback,public,true',
            'Invalid Audience Category,martians,true',
          ].join('\n'),
        })
    );
    expect(catImp.status).toBe(201);
    expect(catImp.body.ok_rows).toBe(1);
    expect(catImp.body.error_rows).toBe(1);

    const catErrCsv = await asA(
      request(app.getHttpServer()).get(`${BASE}/imports/${catImp.body.job_id}/errors`)
    );
    expect(catErrCsv.status).toBe(200);
    expect(catErrCsv.text).toContain('martians');

    // Filtered category export (only audience=learner) matches filter
    const catExp = await asA(
      request(app.getHttpServer()).get(`${BASE}/categories/export?audience=learner`)
    );
    expect(catExp.status).toBe(200);
    expect(catExp.body.csv).toContain('Learner Course Surveys');
    expect(catExp.body.csv).not.toContain('Imported Alumni Feedback');

    // 5b. Assignment CSV template + import with 1 valid section row and 1 invalid student row
    const asgnTmpl = await asA(
      request(app.getHttpServer()).get(`${BASE}/assignments/import/template`)
    );
    expect(asgnTmpl.status).toBe(200);
    expect(asgnTmpl.text).toContain('form_id,admission_no,section_name,due_on');

    const asgnImp = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/assignments/import`)
        .send({
          csvContent: [
            'form_id,admission_no,section_name,due_on',
            `${createdA.learnerFormId},,Division A,2027-02-15`,
            `${createdA.learnerFormId},NON-EXISTENT-ADM,,2027-02-15`,
          ].join('\n'),
        })
    );
    expect(asgnImp.status).toBe(201);
    expect(asgnImp.body.ok_rows).toBe(1);
    expect(asgnImp.body.error_rows).toBe(1);

    const asgnExp = await asA(
      request(app.getHttpServer()).get(
        `${BASE}/assignments/export?form_id=${createdA.learnerFormId}`
      )
    );
    expect(asgnExp.status).toBe(200);
    expect(asgnExp.body.csv).toContain('Division A');

    // 5c. Approve learner response via workflow engine
    const revRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/responses/${createdA.learnerResponseId}/review`)
        .send({ status: 'approved', remark: 'Verified learner feedback' })
    );
    expect(revRes.status).toBe(201);
    expect(revRes.body.status).toBe('approved');

    // 5d. Update editable document_template and render PDF + verify worker renderDocumentTemplateToPdf
    const editTmpl = await asA(
      request(app.getHttpServer())
        .put(`${BASE}/print-templates/${createdA.templateId}`)
        .send({
          name: 'Custom College A Forms Header Layout',
          orientation: 'landscape',
          header_html: '<header><h1>{{institute_name}} — Official Forms Record</h1></header>',
        })
    );
    expect(editTmpl.status).toBe(200);
    expect(editTmpl.body.orientation).toBe('landscape');

    const defPdf = await asA(
      request(app.getHttpServer()).post(`${BASE}/definitions/${createdA.publicFormId}/print`)
    );
    expect(defPdf.status).toBe(201);
    expect(defPdf.body.renderedHtml).toContain('Official Forms Record');
    expect(Buffer.from(defPdf.body.pdfBase64, 'base64').toString('utf8')).toContain('%PDF-1.4');

    const workerRendered = await renderDocumentTemplateToPdf({
      institutionId: collegeAId,
      exportJobId: defPdf.body.exportJobId,
      templateId: defPdf.body.templateId,
      orientation: defPdf.body.orientation,
      renderedHtml: defPdf.body.renderedHtml,
    });
    expect(workerRendered.status).toBe('done');
    expect(Buffer.from(workerRendered.pdfBase64, 'base64').toString('utf8')).toContain('842 595');
  });

  it('6. Two-college RLS isolation across all module-owned tables, endpoints, public slugs, and audit_log', async () => {
    // College B sees 0 of College A's categories, definitions, assignments, responses, or public slugs
    const bCats = await asB(request(app.getHttpServer()).get(`${BASE}/categories`));
    expect(bCats.status).toBe(200);
    expect(bCats.body.total).toBe(0);

    const bDefs = await asB(request(app.getHttpServer()).get(`${BASE}/definitions`));
    expect(bDefs.status).toBe(200);
    expect(bDefs.body.total).toBe(0);

    const bAsgns = await asB(request(app.getHttpServer()).get(`${BASE}/assignments`));
    expect(bAsgns.status).toBe(200);
    expect(bAsgns.body.total).toBe(0);

    const bRsps = await asB(request(app.getHttpServer()).get(`${BASE}/responses`));
    expect(bRsps.status).toBe(200);
    expect(bRsps.body.total).toBe(0);

    // Direct ID lookups of College A records from College B return 404
    const bGetCatA = await asB(
      request(app.getHttpServer()).get(`${BASE}/categories/${createdA.publicCatId}`)
    );
    expect(bGetCatA.status).toBe(404);

    const bGetDefA = await asB(
      request(app.getHttpServer()).get(`${BASE}/definitions/${createdA.publicFormId}`)
    );
    expect(bGetDefA.status).toBe(404);

    const bGetAsgnA = await asB(
      request(app.getHttpServer()).get(`${BASE}/assignments/${createdA.assignmentId}`)
    );
    expect(bGetAsgnA.status).toBe(404);

    // Public slug created in College A is invisible on College B's hostname
    const bGetSlugA = await request(app.getHttpServer())
      .get(`${BASE}/public/${createdA.publicFormSlug}`)
      .set('Host', HOST_B);
    expect(bGetSlugA.status).toBe(404);

    // Cross-tenant JWT (College A token against College B Host) returns 403 CROSS_TENANT_ACCESS
    const crossJwt = await request(app.getHttpServer())
      .get(`${BASE}/categories`)
      .set('Host', HOST_B)
      .set('Authorization', `Bearer ${adminAToken}`);
    expect(crossJwt.status).toBe(403);
    expect(crossJwt.body.code).toBe('CROSS_TENANT_ACCESS');

    // Direct SQL RLS verification in College B transaction + audit_log verification in College A
    await withTenantTransaction(collegeBId, async ({ query }) => {
      for (const tbl of ['form_category', 'form_assignment', 'form_definition', 'form_response']) {
        const r = await query(`SELECT COUNT(*) FROM ${tbl}`);
        expect(Number(r.rows[0].count)).toBe(0);
      }
    });

    await withTenantTransaction(collegeAId, async ({ query }) => {
      const auditRes = await query(`SELECT COUNT(*) FROM audit_log`);
      expect(Number(auditRes.rows[0].count)).toBeGreaterThan(5);
    });
  });
});
