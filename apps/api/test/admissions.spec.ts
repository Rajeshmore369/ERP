import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { NestFactory } from '@nestjs/core';
import { INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import { withPlatformTransaction, withTenantTransaction, closePools } from '@campus-erp/db';
import { AppModule } from '../src/app.module.js';
import { renderDocumentTemplateToPdf } from '../../worker/dist/index.js';

const JWT_SECRET = process.env.JWT_SECRET || 'campus_erp_super_secret_jwt_key_2026_dev';
const BASE = '/api/v1/admissions';
const HOST_A = 'admissions-a.test';
const HOST_B = 'admissions-b.test';

async function cleanupAdmissionsColleges(query: any) {
  const insts = await query("SELECT id FROM institution WHERE code IN ('test_adm_a', 'test_adm_b')");
  const ids = insts.rows.map((r: any) => r.id);
  if (ids.length === 0) return;
  const del = (sql: string) => query(sql, [ids]);

  await del('DELETE FROM audit_log WHERE institution_id = ANY($1)');
  await del('DELETE FROM webhook_event WHERE institution_id = ANY($1)');
  await del('DELETE FROM workflow_action WHERE institution_id = ANY($1)');
  await del('DELETE FROM workflow_instance WHERE institution_id = ANY($1)');
  await del('DELETE FROM workflow_definition WHERE institution_id = ANY($1)');
  await del('DELETE FROM admission_offer WHERE institution_id = ANY($1)');
  await del('DELETE FROM merit_list_entry WHERE institution_id = ANY($1)');
  await del('DELETE FROM merit_list WHERE institution_id = ANY($1)');
  await del('DELETE FROM admission_enquiry WHERE institution_id = ANY($1)');
  await del('DELETE FROM person_document WHERE institution_id = ANY($1)');
  await del('DELETE FROM form_assignment WHERE institution_id = ANY($1)');
  await del('DELETE FROM form_response WHERE institution_id = ANY($1)');
  await del('DELETE FROM form_status_def WHERE institution_id = ANY($1)');
  await del('DELETE FROM form_definition WHERE institution_id = ANY($1)');
  await del('DELETE FROM form_category WHERE institution_id = ANY($1)');
  await del('DELETE FROM gateway_order WHERE institution_id = ANY($1)');
  await del('DELETE FROM otp_challenge WHERE institution_id = ANY($1)');
  await del('DELETE FROM profile_change_request WHERE institution_id = ANY($1)');
  await del('DELETE FROM profile_template WHERE institution_id = ANY($1)');
  await del('DELETE FROM student_subgroup_member WHERE institution_id = ANY($1)');
  await del('DELETE FROM student_subgroup WHERE institution_id = ANY($1)');
  await del('DELETE FROM student_status_history WHERE institution_id = ANY($1)');
  await del('DELETE FROM student_wallet_entry WHERE institution_id = ANY($1)');
  await del('DELETE FROM fee_invoice WHERE institution_id = ANY($1)');
  await del('DELETE FROM alumnus WHERE institution_id = ANY($1)');
  await del('DELETE FROM student_enrollment WHERE institution_id = ANY($1)');
  await del('DELETE FROM guardian WHERE institution_id = ANY($1)');
  await del('DELETE FROM access_lock WHERE institution_id = ANY($1)');
  await del('DELETE FROM student WHERE institution_id = ANY($1)');
  await del('DELETE FROM intake_capacity WHERE institution_id = ANY($1)');
  await del('DELETE FROM section WHERE institution_id = ANY($1)');
  await del('DELETE FROM batch WHERE institution_id = ANY($1)');
  await del('DELETE FROM term WHERE institution_id = ANY($1)');
  await del('DELETE FROM program WHERE institution_id = ANY($1)');
  await del('DELETE FROM department WHERE institution_id = ANY($1)');
  await del('DELETE FROM academic_year WHERE institution_id = ANY($1)');
  await del('DELETE FROM api_allowed_origin WHERE institution_id = ANY($1)');
  await del('DELETE FROM api_secret_key WHERE institution_id = ANY($1)');
  await del('DELETE FROM custom_field_def WHERE institution_id = ANY($1)');
  await del('DELETE FROM message WHERE institution_id = ANY($1)');
  await del('DELETE FROM message_template WHERE institution_id = ANY($1)');
  await del('DELETE FROM number_series WHERE institution_id = ANY($1)');
  await del('DELETE FROM lookup_value WHERE institution_id = ANY($1)');
  await del('DELETE FROM import_job WHERE institution_id = ANY($1)');
  await del('DELETE FROM export_job WHERE institution_id = ANY($1)');
  await del('DELETE FROM document_template WHERE institution_id = ANY($1)');
  await del('DELETE FROM stored_file WHERE institution_id = ANY($1)');
  await del('DELETE FROM integration_account WHERE institution_id = ANY($1)');
  await del('DELETE FROM module_setting WHERE institution_id = ANY($1)');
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

describe('Prompt 12: Admissions (admissions) Module Suite', () => {
  let app: INestApplication;

  let collegeAId: string;
  let collegeBId: string;

  let ayAId: string;
  let deptAId: string;
  let prog1AId: string;
  let prog2AId: string;
  let progUnmappedAId: string;
  let batchAId: string;
  let sectionAId: string;

  let adminAToken: string;
  let officerNoOverrideToken: string;
  let officerWithOverrideToken: string;
  let viewerOnlyToken: string;
  let studentPortalToken: string;
  let restrictedToken: string;
  let adminBToken: string;

  let studentPortalPersonAId: string;
  let studentPortalStudentAId: string;

  const createdA: Record<string, string> = {};

  const asA = (req: request.Test, token = adminAToken) =>
    req.set('Host', HOST_A).set('Authorization', `Bearer ${token}`);
  const asB = (req: request.Test, token = adminBToken) =>
    req.set('Host', HOST_B).set('Authorization', `Bearer ${token}`);

  beforeAll(async () => {
    const pwHash = await bcrypt.hash('Password@123', 10);
    let adminAUserId = '';
    let officerUserId = '';
    let overrideUserId = '';
    let viewerUserId = '';
    let studentUserId = '';
    let restrictedUserId = '';
    let adminBUserId = '';

    await withPlatformTransaction(async ({ query }) => {
      await cleanupAdmissionsColleges(query);

      await query(
        `INSERT INTO lookup_list (code, module_code, name, hierarchical) VALUES
           ('blood_group', 'admissions', 'Blood groups', false),
           ('nationality', 'admissions', 'Nationalities', false)
         ON CONFLICT (code) DO NOTHING`
      );
      await query(
        `INSERT INTO module_catalog (code, name, suite, requires, institution_types, is_core)
         VALUES ('admissions', 'Admissions', 'administration', '{}', NULL, false)
         ON CONFLICT (code) DO NOTHING`
      );

      // ----------------- COLLEGE A (starts with admissions OFF by default!) -----------------
      const aRes = await query(
        `INSERT INTO institution (code, name, type, affiliation, status)
         VALUES ('test_adm_a', 'Admissions Test Autonomous College A', 'autonomous_college', 'State Univ', 'active')
         RETURNING id`
      );
      collegeAId = aRes.rows[0].id.toString();
      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeAId,
        HOST_A,
      ]);
      await query(
        `INSERT INTO institution_profile (institution_id, short_name, institute_code)
         VALUES ($1, 'ADMA', 'AISHE-ADM-A')`,
        [collegeAId]
      );

      const ayRes = await query(
        `INSERT INTO academic_year (institution_id, label, starts_on, ends_on, is_current)
         VALUES ($1, '2026-27', '2026-06-01', '2027-05-31', true) RETURNING id`,
        [collegeAId]
      );
      ayAId = ayRes.rows[0].id.toString();

      const termRes = await query(
        `INSERT INTO term (institution_id, academic_year_id, name, seq, starts_on, ends_on)
         VALUES ($1, $2, 'Semester 1', 1, '2026-06-01', '2026-11-30') RETURNING id`,
        [collegeAId, ayAId]
      );

      const deptRes = await query(
        `INSERT INTO department (institution_id, code, name, kind)
         VALUES ($1, 'CSE', 'Computer Science & Engineering', 'academic') RETURNING id`,
        [collegeAId]
      );
      deptAId = deptRes.rows[0].id.toString();

      const p1 = await query(
        `INSERT INTO program (institution_id, department_id, code, name, level, duration_terms, sanctioned_intake, is_active)
         VALUES ($1, $2, 'BTECH-CSE', 'B.Tech Computer Science', 'ug', 8, 60, true) RETURNING id`,
        [collegeAId, deptAId]
      );
      prog1AId = p1.rows[0].id.toString();

      const p2 = await query(
        `INSERT INTO program (institution_id, department_id, code, name, level, duration_terms, sanctioned_intake, is_active)
         VALUES ($1, $2, 'MTECH-CSE', 'M.Tech Computer Science', 'pg', 4, 30, true) RETURNING id`,
        [collegeAId, deptAId]
      );
      prog2AId = p2.rows[0].id.toString();

      const p3 = await query(
        `INSERT INTO program (institution_id, department_id, code, name, level, duration_terms, sanctioned_intake, is_active)
         VALUES ($1, $2, 'DIPLOMA-IT', 'Diploma in IT', 'diploma', 6, 40, true) RETURNING id`,
        [collegeAId, deptAId]
      );
      progUnmappedAId = p3.rows[0].id.toString();

      const bRes = await query(
        `INSERT INTO batch (institution_id, program_id, start_year, end_year, is_active)
         VALUES ($1, $2, 2026, 2030, true) RETURNING id`,
        [collegeAId, prog1AId]
      );
      batchAId = bRes.rows[0].id.toString();

      const secRes = await query(
        `INSERT INTO section (institution_id, batch_id, term_id, name, is_active)
         VALUES ($1, $2, $3, 'Division A', true) RETURNING id`,
        [collegeAId, batchAId, termRes.rows[0].id]
      );
      sectionAId = secRes.rows[0].id.toString();

      // Integration accounts for Razorpay, Twilio, Resend
      await query(
        `INSERT INTO integration_account (institution_id, kind, provider, public_config, secret_ref, is_active)
         VALUES
           ($1, 'payment', 'razorpay', '{"key_id":"rzp_test_adm_a"}'::jsonb, 'vault://adm-a/rzp', true),
           ($1, 'sms', 'twilio', '{"dlt_region":"IN"}'::jsonb, 'vault://adm-a/twilio', true),
           ($1, 'email', 'resend', '{"from_domain":"adm-a.test"}'::jsonb, 'vault://adm-a/resend', true)`,
        [collegeAId]
      );

      // Users in College A
      const mkUser = async (first: string, last: string, email: string) => {
        const p = await query(
          `INSERT INTO person (institution_id, first_name, last_name, email, phone)
           VALUES ($1, $2, $3, $4, '+919800001111') RETURNING id`,
          [collegeAId, first, last, email]
        );
        const u = await query(
          `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
           VALUES ($1, $2, $3, $4, 'active') RETURNING id`,
          [collegeAId, p.rows[0].id, email, pwHash]
        );
        return { personId: p.rows[0].id.toString(), userId: u.rows[0].id.toString() };
      };

      adminAUserId = (await mkUser('Admin', 'CollegeA', 'admin@adm-a.test')).userId;
      officerUserId = (await mkUser('Desk', 'Officer', 'officer@adm-a.test')).userId;
      overrideUserId = (await mkUser('Dean', 'Admissions', 'dean@adm-a.test')).userId;
      viewerUserId = (await mkUser('Read', 'Auditor', 'viewer@adm-a.test')).userId;
      restrictedUserId = (await mkUser('No', 'Access', 'noaccess@adm-a.test')).userId;

      const stuUser = await mkUser('Portal', 'Student', 'student1@adm-a.test');
      studentUserId = stuUser.userId;
      studentPortalPersonAId = stuUser.personId;
      const stuRow = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, status)
         VALUES ($1, $2, 'ADM-SEED-0001', 'active') RETURNING id`,
        [collegeAId, studentPortalPersonAId]
      );
      studentPortalStudentAId = stuRow.rows[0].id.toString();

      // ----------------- COLLEGE B (admissions ON for isolation checks) -----------------
      const bInst = await query(
        `INSERT INTO institution (code, name, type, affiliation, status)
         VALUES ('test_adm_b', 'Admissions Test Affiliated College B', 'affiliated_college', 'Central Univ', 'active')
         RETURNING id`
      );
      collegeBId = bInst.rows[0].id.toString();
      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeBId,
        HOST_B,
      ]);
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled) VALUES ($1, 'admissions', true)`,
        [collegeBId]
      );
      const pAdminB = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Admin', 'CollegeB', 'admin@adm-b.test') RETURNING id`,
        [collegeBId]
      );
      const uAdminB = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin@adm-b.test', $3, 'active') RETURNING id`,
        [collegeBId, pAdminB.rows[0].id, pwHash]
      );
      adminBUserId = uAdminB.rows[0].id.toString();
    });

    adminAToken = jwt.sign(
      { userId: adminAUserId, institutionId: collegeAId, roles: ['College admin'], permissions: ['*'] },
      JWT_SECRET
    );
    officerNoOverrideToken = jwt.sign(
      {
        userId: officerUserId,
        institutionId: collegeAId,
        roles: ['Admissions Officer'],
        permissions: [
          'admissions.student.view',
          'admissions.student.create',
          'admissions.student.update',
          'admissions.student.export',
          'admissions.student.import',
          'admissions.form_response.view',
          'admissions.form_response.create',
          'admissions.form_response.update',
          'admissions.intake_capacity.view',
        ],
      },
      JWT_SECRET
    );
    officerWithOverrideToken = jwt.sign(
      {
        userId: overrideUserId,
        institutionId: collegeAId,
        roles: ['Dean Admissions'],
        permissions: [
          'admissions.student.view',
          'admissions.student.create',
          'admissions.intake_capacity.view',
          'admissions.intake_capacity.override',
        ],
      },
      JWT_SECRET
    );
    viewerOnlyToken = jwt.sign(
      {
        userId: viewerUserId,
        institutionId: collegeAId,
        roles: ['Admissions Auditor'],
        permissions: ['admissions.student.view', 'admissions.intake_capacity.view'],
      },
      JWT_SECRET
    );
    studentPortalToken = jwt.sign(
      {
        userId: studentUserId,
        institutionId: collegeAId,
        roles: ['Student'],
        permissions: [
          'admissions.profile_template.view',
          'admissions.profile_change_request.view',
          'admissions.profile_change_request.create',
        ],
      },
      JWT_SECRET
    );
    restrictedToken = jwt.sign(
      { userId: restrictedUserId, institutionId: collegeAId, roles: ['Library Staff'], permissions: ['library.view'] },
      JWT_SECRET
    );
    adminBToken = jwt.sign(
      { userId: adminBUserId, institutionId: collegeBId, roles: ['College admin'], permissions: ['*'] },
      JWT_SECRET
    );

    app = await NestFactory.create(AppModule, { logger: false });
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    await app.init();
  });

  afterAll(async () => {
    if (app) await app.close();
    await withPlatformTransaction(async ({ query }) => {
      await cleanupAdmissionsColleges(query);
    });
    await closePools();
  });

  // =========================================================================
  // 1. MODULE SWITCH OFF BY DEFAULT & NAVIGATION VISIBILITY
  // =========================================================================

  it('1. Hides admissions from navigation when off and returns 403 MODULE_DISABLED on all endpoints until switched on', async () => {
    const navOff = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    expect(navOff.status).toBe(200);
    const codesOff = navOff.body.suites.flatMap((s: any) => s.modules.map((m: any) => m.code));
    expect(codesOff).not.toContain('admissions');

    const dashOff = await asA(request(app.getHttpServer()).get(`${BASE}/dashboard`));
    expect(dashOff.status).toBe(403);
    expect(dashOff.body.code).toBe('MODULE_DISABLED');

    const pubOff = await request(app.getHttpServer())
      .get(`${BASE}/public/forms/any-slug`)
      .set('Host', HOST_A);
    expect(pubOff.status).toBe(403);
    expect(pubOff.body.code).toBe('MODULE_DISABLED');

    // Switch ON admissions for College A
    await withPlatformTransaction(async ({ query }) => {
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'admissions', true)
         ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
        [collegeAId]
      );
    });

    const navOn = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    const codesOn = navOn.body.suites.flatMap((s: any) => s.modules.map((m: any) => m.code));
    expect(codesOn).toContain('admissions');
  });

  // =========================================================================
  // 2. ROLE PERMISSION ENFORCEMENT
  // =========================================================================

  it('2. Enforces granular role permissions across admin, officer, viewer, student, and restricted roles', async () => {
    // Restricted user has no admissions.* permissions -> 403 MODULE_ACCESS_DENIED
    const deniedMod = await asA(request(app.getHttpServer()).get(`${BASE}/dashboard`), restrictedToken);
    expect(deniedMod.status).toBe(403);
    expect(deniedMod.body.code).toBe('MODULE_ACCESS_DENIED');

    // Viewer can read dashboard & students, but cannot register a student or configure settings
    const viewerRead = await asA(request(app.getHttpServer()).get(`${BASE}/students`), viewerOnlyToken);
    expect(viewerRead.status).toBe(200);

    const viewerWrite = await asA(request(app.getHttpServer()).post(`${BASE}/students`), viewerOnlyToken).send({
      first_name: 'Blocked',
    });
    expect(viewerWrite.status).toBe(403);
    expect(viewerWrite.body.code).toBe('PERMISSION_DENIED');

    // Officer cannot configure settings or generate API keys
    const officerSettings = await asA(request(app.getHttpServer()).put(`${BASE}/settings`), officerNoOverrideToken).send({
      resequence_roll_numbers_on_cancel: true,
    });
    expect(officerSettings.status).toBe(403);
    expect(officerSettings.body.code).toBe('PERMISSION_DENIED');

    // Student role can load Student Web profile, but cannot view admin Registered Students directory
    const stuSelf = await asA(request(app.getHttpServer()).get(`${BASE}/student-web/profile`), studentPortalToken);
    expect(stuSelf.status).toBe(200);
    expect(stuSelf.body.student.admission_no).toBe('ADM-SEED-0001');

    const stuAdminList = await asA(request(app.getHttpServer()).get(`${BASE}/students`), studentPortalToken);
    expect(stuAdminList.status).toBe(403);
  });

  // =========================================================================
  // 3. BUSINESS RULE 1 & SETTINGS: NUMBER SERIES SERVING MULTIPLE PROGRAMMES
  // =========================================================================

  it('3. Business Rule 1: Allocates Admission No and GRN from number_series where a single series serves multiple programmes', async () => {
    // Create master list items in Settings (Admission Type, Caste Category + Sub-Category, Blood Group)
    const admTypeRes = await asA(request(app.getHttpServer()).post(`${BASE}/settings/lookups`)).send({
      list_code: 'admission_type',
      code: 'cap_merit',
      label: 'CAP Merit Quota',
    });
    expect(admTypeRes.status).toBe(201);
    createdA.admTypeId = String(admTypeRes.body.id);

    const obcRes = await asA(request(app.getHttpServer()).post(`${BASE}/settings/lookups`)).send({
      list_code: 'caste_category',
      code: 'obc',
      label: 'OBC',
    });
    expect(obcRes.status).toBe(201);
    createdA.obcCatId = String(obcRes.body.id);

    const subCatRes = await asA(request(app.getHttpServer()).post(`${BASE}/settings/lookups`)).send({
      list_code: 'caste_category',
      code: 'obc_ncl',
      label: 'OBC Non-Creamy Layer',
      parent_id: createdA.obcCatId,
    });
    expect(subCatRes.status).toBe(201);

    // Create ONE admission series & ONE GRN series serving BOTH prog1AId (BTECH-CSE) and prog2AId (MTECH-CSE)
    const admSer = await asA(request(app.getHttpServer()).post(`${BASE}/settings/series`)).send({
      purpose: 'admission',
      name: 'Unified UG+PG Admission Series',
      prefix: 'ADM26-',
      next_number: 101,
      pad_to: 4,
      program_ids: [prog1AId, prog2AId],
    });
    expect(admSer.status).toBe(201);
    createdA.admSeriesId = String(admSer.body.id);

    const grnSer = await asA(request(app.getHttpServer()).post(`${BASE}/settings/series`)).send({
      purpose: 'grn',
      name: 'Unified GRN Series',
      prefix: 'GRN26-',
      next_number: 501,
      pad_to: 4,
      program_ids: [prog1AId, prog2AId],
    });
    expect(grnSer.status).toBe(201);
    createdA.grnSeriesId = String(grnSer.body.id);

    // Student 1 in BTECH-CSE (prog1AId) -> ADM26-0101, GRN26-0501
    const s1 = await asA(request(app.getHttpServer()).post(`${BASE}/students`)).send({
      first_name: 'Kiran',
      last_name: "D'Souza-Nair",
      regional_name: 'किरण नायर',
      blood_group: 'A-',
      nationality: 'Indian',
      program_id: prog1AId,
      academic_year_id: ayAId,
      section_id: sectionAId,
      guardian: { first_name: 'Suresh', relation: 'Father', annual_income: '580000.50' },
    });
    expect(s1.status).toBe(201);
    expect(s1.body.student.admission_no).toBe('ADM26-0101');
    expect(s1.body.student.grn_no).toBe('GRN26-0501');
    createdA.student1Id = s1.body.id;
    createdA.guardian1Id = s1.body.guardian.id;

    // Student 2 in MTECH-CSE (prog2AId) -> uses SAME series -> ADM26-0102, GRN26-0502!
    const s2 = await asA(request(app.getHttpServer()).post(`${BASE}/students`)).send({
      first_name: 'Sneha',
      last_name: 'Kulkarni',
      blood_group: 'A+',
      program_id: prog2AId,
      academic_year_id: ayAId,
    });
    expect(s2.status).toBe(201);
    expect(s2.body.student.admission_no).toBe('ADM26-0102');
    expect(s2.body.student.grn_no).toBe('GRN26-0502');
    createdA.student2Id = s2.body.id;

    // Explicitly passing admSeriesId for unmapped progUnmappedAId rejects with 400 SERIES_PROGRAM_MISMATCH
    const mismatch = await asA(request(app.getHttpServer()).post(`${BASE}/students`)).send({
      first_name: 'Mismatch',
      program_id: progUnmappedAId,
      academic_year_id: ayAId,
      admission_series_id: createdA.admSeriesId,
    });
    expect(mismatch.status).toBe(400);
    expect(mismatch.body.code).toBe('SERIES_PROGRAM_MISMATCH');
  });

  // =========================================================================
  // 4. BUSINESS RULE 2: YEAR-WISE INTAKE BLOCKS PAST SEAT COUNT UNLESS allow_override & OVERRIDE PERMISSION
  // =========================================================================

  it('4. Business Rule 2: Blocks admissions past year-wise intake seat count unless allow_override is true AND user has override permission', async () => {
    // prog2AId currently has 1 admitted student (Sneha). Set intake limit to 1 with allow_override = false!
    const intakeRes = await asA(request(app.getHttpServer()).post(`${BASE}/intake`)).send({
      academic_year_id: ayAId,
      program_id: prog2AId,
      seats: 1,
      allow_override: false,
    });
    expect(intakeRes.status).toBe(201);
    createdA.intakeId = String(intakeRes.body.id);

    // Even College Admin is blocked when allow_override = false
    const blockedStrict = await asA(request(app.getHttpServer()).post(`${BASE}/students`)).send({
      first_name: 'BlockedByCap',
      program_id: prog2AId,
      academic_year_id: ayAId,
    });
    expect(blockedStrict.status).toBe(409);
    expect(blockedStrict.body.code).toBe('INTAKE_LIMIT_EXCEEDED');

    // Enable allow_override = true on intake_capacity
    const updIntake = await asA(request(app.getHttpServer()).put(`${BASE}/intake/${createdA.intakeId}`)).send({
      allow_override: true,
    });
    expect(updIntake.status).toBe(200);
    expect(updIntake.body.allow_override).toBe(true);

    // Officer WITHOUT admissions.intake_capacity.override permission is STILL blocked with 403 INTAKE_OVERRIDE_FORBIDDEN!
    const blockedPerm = await asA(
      request(app.getHttpServer()).post(`${BASE}/students`),
      officerNoOverrideToken
    ).send({
      first_name: 'NoOverridePerm',
      program_id: prog2AId,
      academic_year_id: ayAId,
    });
    expect(blockedPerm.status).toBe(403);
    expect(blockedPerm.body.code).toBe('INTAKE_OVERRIDE_FORBIDDEN');

    // Dean WITH admissions.intake_capacity.override permission succeeds!
    const allowedOverride = await asA(
      request(app.getHttpServer()).post(`${BASE}/students`),
      officerWithOverrideToken
    ).send({
      first_name: 'Overridden',
      last_name: 'Scholar',
      program_id: prog2AId,
      academic_year_id: ayAId,
    });
    expect(allowedOverride.status).toBe(201);
    expect(allowedOverride.body.intake_overridden).toBe(true);
  });

  // =========================================================================
  // 5. BUSINESS RULES 3 & 4: PUBLIC FORM, MOBILE + AADHAAR OTP, RAZORPAY, REGISTER AS STUDENT & INDEPENDENT INACTIVATION
  // =========================================================================

  it('5. Business Rules 3 & 4: Enforces Mobile OTP & Aadhaar OTP on public form, verifies Razorpay fee, and registers response as person + student + guardian', async () => {
    const catRes = await asA(request(app.getHttpServer()).post(`${BASE}/form-categories`)).send({
      name: 'UG Online Admission 2026',
      audience: 'public',
    });
    expect(catRes.status).toBe(201);
    createdA.formCategoryId = String(catRes.body.id);

    const formRes = await asA(request(app.getHttpServer()).post(`${BASE}/forms`)).send({
      purpose: 'admission_enquiry',
      title: 'B.Tech Admission Form (Template-3)',
      category_id: createdA.formCategoryId,
      template_code: 'template_3',
      require_otp: true,
      require_aadhaar_otp: true,
      public_slug: 'adm-a-btech-2026',
      fee_amount: '750.00',
      program_ids: [prog1AId],
      academic_year_id: ayAId,
      confirmation_message: 'Registration Completed Successfully',
    });
    expect(formRes.status).toBe(201);
    createdA.formId = formRes.body.id;

    // Multiple fields inactive at same time
    const bulkToggle = await asA(
      request(app.getHttpServer()).post(`${BASE}/forms/${createdA.formId}/fields/bulk-toggle`)
    ).send({
      field_keys: ['abc_id', 'caste_certificate_ref'],
      is_active: false,
    });
    expect(bulkToggle.status).toBe(201);
    expect(bulkToggle.body.updated_fields).toBe(2);

    // 1) Submitting public form without Mobile OTP fails -> 400 MOBILE_OTP_REQUIRED
    const failNoMobileOtp = await request(app.getHttpServer())
      .post(`${BASE}/public/forms/adm-a-btech-2026/submit`)
      .set('Host', HOST_A)
      .send({ answers: { applicant_name: 'vikram rao', phone: '+919845098765', email: 'vikram@adm-a.test' } });
    expect(failNoMobileOtp.status).toBe(400);
    expect(failNoMobileOtp.body.code).toBe('MOBILE_OTP_REQUIRED');

    // 2) Send & verify Mobile OTP (test wrong code first -> 400 INVALID_OTP_CODE)
    const sendMob = await request(app.getHttpServer())
      .post(`${BASE}/public/forms/adm-a-btech-2026/otp/send`)
      .set('Host', HOST_A)
      .send({ purpose: 'enquiry_form', target: '+919845098765' });
    expect(sendMob.status).toBe(201);
    createdA.otpChallengeId = sendMob.body.challenge_id;

    const badOtp = await request(app.getHttpServer())
      .post(`${BASE}/public/forms/adm-a-btech-2026/otp/verify`)
      .set('Host', HOST_A)
      .send({ challenge_id: sendMob.body.challenge_id, code: '000000' });
    expect(badOtp.status).toBe(400);
    expect(badOtp.body.code).toBe('INVALID_OTP_CODE');

    const okMob = await request(app.getHttpServer())
      .post(`${BASE}/public/forms/adm-a-btech-2026/otp/verify`)
      .set('Host', HOST_A)
      .send({ challenge_id: sendMob.body.challenge_id, code: sendMob.body.dev_otp_code });
    expect(okMob.status).toBe(201);
    expect(okMob.body.verified).toBe(true);

    // 3) Submitting without Aadhaar OTP fails -> 400 AADHAAR_OTP_REQUIRED
    const failNoAadhaar = await request(app.getHttpServer())
      .post(`${BASE}/public/forms/adm-a-btech-2026/submit`)
      .set('Host', HOST_A)
      .send({
        answers: { applicant_name: 'vikram rao', phone: '+919845098765' },
        mobile_otp_challenge_id: sendMob.body.challenge_id,
      });
    expect(failNoAadhaar.status).toBe(400);
    expect(failNoAadhaar.body.code).toBe('AADHAAR_OTP_REQUIRED');

    // 4) Send & verify Aadhaar KYC OTP
    const sendAadhaar = await request(app.getHttpServer())
      .post(`${BASE}/public/forms/adm-a-btech-2026/otp/send`)
      .set('Host', HOST_A)
      .send({ purpose: 'aadhaar_kyc', target: 'XXXX-XXXX-8899' });
    expect(sendAadhaar.status).toBe(201);

    const okAadhaar = await request(app.getHttpServer())
      .post(`${BASE}/public/forms/adm-a-btech-2026/otp/verify`)
      .set('Host', HOST_A)
      .send({ challenge_id: sendAadhaar.body.challenge_id, code: sendAadhaar.body.dev_otp_code });
    expect(okAadhaar.status).toBe(201);

    // 5) Create & verify Razorpay order + HMAC signature
    const rzpOrd = await request(app.getHttpServer())
      .post(`${BASE}/public/forms/adm-a-btech-2026/razorpay/order`)
      .set('Host', HOST_A);
    expect(rzpOrd.status).toBe(201);
    expect(rzpOrd.body.amount_inr).toBe('750.00');

    const secret = process.env.RAZORPAY_KEY_SECRET || 'rzp_test_mock_secret';
    const paymentId = 'pay_adm_test_001';
    const sig = crypto
      .createHmac('sha256', secret)
      .update(`${rzpOrd.body.provider_order_id}|${paymentId}`)
      .digest('hex');

    const rzpVerify = await request(app.getHttpServer())
      .post(`${BASE}/public/forms/adm-a-btech-2026/razorpay/verify`)
      .set('Host', HOST_A)
      .send({
        provider_order_id: rzpOrd.body.provider_order_id,
        provider_payment_id: paymentId,
        signature: sig,
      });
    expect(rzpVerify.status).toBe(201);
    expect(rzpVerify.body.status).toBe('paid');

    // 6) Submit public form -> succeeds with Auto-Capitalization & "Registration Completed Successfully"
    const submitOk = await request(app.getHttpServer())
      .post(`${BASE}/public/forms/adm-a-btech-2026/submit`)
      .set('Host', HOST_A)
      .send({
        answers: {
          applicant_name: 'vikram rao',
          gender: 'male',
          email: 'vikram.rao@adm-a.test',
          phone: '+919845098765',
          district: 'Mysuru',
          city: 'Mysuru',
          state: 'Karnataka',
          qualifying_pct: 91.75,
          guardian_name: 'narayan rao',
          guardian_relation: 'Father',
          guardian_phone: '+919845098766',
          annual_income: '710000.00',
        },
        mobile_otp_challenge_id: sendMob.body.challenge_id,
        aadhaar_otp_challenge_id: sendAadhaar.body.challenge_id,
        gateway_order_id: rzpOrd.body.gateway_order_id,
      });
    expect(submitOk.status).toBe(201);
    expect(submitOk.body.confirmation_message).toBe('Registration Completed Successfully');
    createdA.responseId = submitOk.body.id;
    createdA.enquiryId = submitOk.body.enquiry_id;

    // Add to Merit List
    const mlRes = await asA(request(app.getHttpServer()).post(`${BASE}/merit-lists`)).send({
      program_id: prog1AId,
      academic_year_id: ayAId,
      round: 1,
      category: 'Open Merit',
      status: 'published',
    });
    expect(mlRes.status).toBe(201);
    createdA.meritListId = mlRes.body.id;

    const mleRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/merit-lists/${createdA.meritListId}/entries`)
    ).send({
      form_response_id: createdA.responseId,
      score: 91.75,
      decision: 'offered',
    });
    expect(mleRes.status).toBe(201);

    // 7) Business Rule 4: Register response as student -> creates person + student + guardian and links form_response.student_id
    const regRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/responses/${createdA.responseId}/register-student`)
    ).send({
      admission_type_id: createdA.admTypeId,
      section_id: sectionAId,
    });
    expect(regRes.status).toBe(201);
    expect(regRes.body.student_id).toBeTruthy();
    expect(regRes.body.person_id).toBeTruthy();
    expect(regRes.body.guardian_id).toBeTruthy();
    expect(regRes.body.admission_no).toBe('ADM26-0104');
    createdA.registeredFromRespStudentId = regRes.body.student_id;

    // Verify form_response.student_id is linked AND independent inactivation leaves student active!
    const inactResp = await asA(
      request(app.getHttpServer()).put(`${BASE}/responses/${createdA.responseId}`)
    ).send({ is_active: false });
    expect(inactResp.status).toBe(200);
    expect(inactResp.body.is_active).toBe(false);

    const checkStu = await asA(
      request(app.getHttpServer()).get(`${BASE}/students/${createdA.registeredFromRespStudentId}`)
    );
    expect(checkStu.status).toBe(200);
    expect(checkStu.body.status).toBe('active');
    expect(checkStu.body.guardians.length).toBe(1);
  });

  // =========================================================================
  // 6. BUSINESS RULE 5: CANCELLING ADMISSION & CONDITIONAL ROLL NUMBER RESEQUENCING
  // =========================================================================

  it('6. Business Rule 5: Cancelling admission records student_status_history and re-sequences roll numbers ONLY when setting asks for it', async () => {
    // Register a 3rd student in sectionAId so sectionAId has 3 active students:
    // student1 (serial 1, R-001), registeredFromRespStudent (serial 2, R-002), student3 (serial 3, R-003)
    const s3 = await asA(request(app.getHttpServer()).post(`${BASE}/students`)).send({
      first_name: 'Devika',
      last_name: 'Menon',
      program_id: prog1AId,
      academic_year_id: ayAId,
      section_id: sectionAId,
    });
    expect(s3.status).toBe(201);
    expect(s3.body.student.serial_no).toBe(3);
    expect(s3.body.student.roll_no).toBe('R-003');
    createdA.student3Id = s3.body.id;

    // Case A: resequence_roll_numbers_on_cancel = false (default)
    await asA(request(app.getHttpServer()).put(`${BASE}/settings`)).send({
      resequence_roll_numbers_on_cancel: false,
    });

    const cancel1 = await asA(
      request(app.getHttpServer()).post(`${BASE}/students/${createdA.student1Id}/cancel-admission`)
    ).send({ reason: 'Joined another course' });
    expect(cancel1.status).toBe(201);
    expect(cancel1.body.resequence_applied).toBe(false);

    // Verify student_status_history recorded AND student3's roll_no/serial_no stayed R-003 / 3!
    const hist1 = await asA(
      request(app.getHttpServer()).get(`${BASE}/students/${createdA.student1Id}`)
    );
    expect(hist1.body.status).toBe('dropped');
    expect(hist1.body.status_history.some((h: any) => h.change_kind === 'admission_cancelled')).toBe(true);

    const s3BeforeReseq = await asA(
      request(app.getHttpServer()).get(`${BASE}/students/${createdA.student3Id}`)
    );
    expect(s3BeforeReseq.body.serial_no).toBe(3);
    expect(s3BeforeReseq.body.roll_no).toBe('R-003');

    // Case B: Switch resequence_roll_numbers_on_cancel = true!
    await asA(request(app.getHttpServer()).put(`${BASE}/settings`)).send({
      resequence_roll_numbers_on_cancel: true,
    });

    // Cancel registeredFromRespStudent (serial 2) -> remaining active student in sectionAId is student3, who must re-sequence to serial 1 / R-001!
    const cancel2 = await asA(
      request(app.getHttpServer()).post(
        `${BASE}/students/${createdA.registeredFromRespStudentId}/cancel-admission`
      )
    ).send({ reason: 'Transferred out with roll resequence on' });
    expect(cancel2.status).toBe(201);
    expect(cancel2.body.resequence_applied).toBe(true);
    expect(cancel2.body.resequenced_students).toBeGreaterThanOrEqual(1);

    const s3AfterReseq = await asA(
      request(app.getHttpServer()).get(`${BASE}/students/${createdA.student3Id}`)
    );
    expect(s3AfterReseq.body.serial_no).toBe(1);
    expect(s3AfterReseq.body.roll_no).toBe('R-001');
  });

  // =========================================================================
  // 7. GROUPS FEE RESTRICTION, IMPORTS/EXPORTS, PROFILE FLOW, DOCUMENTS, REPORTS, PDF WORKER & INTEGRATION API
  // =========================================================================

  it('7. Verifies fee-assigned group removal block, status edit lock, CSV import/export, profile approval flow, documents, reports, PDF worker & external API', async () => {
    // 1) Assign a fee_invoice to student3 -> removing from group must fail with 409 STUDENT_HAS_ASSIGNED_FEE_STRUCTURE
    await withTenantTransaction(collegeAId, async ({ query }) => {
      await query(
        `INSERT INTO fee_invoice (invoice_no, student_id, academic_year_id, total, balance, status)
         VALUES ('INV-ADM-TEST-1', $1, $2, 50000.00, 50000.00, 'open')`,
        [Number(createdA.student3Id), Number(ayAId)]
      );
      await query(
        `INSERT INTO student_wallet_entry (student_id, amount, source, remarks)
         VALUES ($1, 3250.75, 'excess_payment', 'Excess scholarship refund due')`,
        [Number(createdA.student3Id)]
      );
    });

    const blockedRemove = await asA(request(app.getHttpServer()).post(`${BASE}/groups/remove-students`)).send({
      student_ids: [createdA.student3Id],
      section_id: sectionAId,
    });
    expect(blockedRemove.status).toBe(409);
    expect(blockedRemove.body.code).toBe('STUDENT_HAS_ASSIGNED_FEE_STRUCTURE');

    // Subgroup creation & member assignment
    const sgRes = await asA(request(app.getHttpServer()).post(`${BASE}/subgroups`)).send({
      section_id: sectionAId,
      name: 'Lab Batch L1',
      kind: 'practical',
    });
    expect(sgRes.status).toBe(201);
    createdA.subgroupId = String(sgRes.body.id);

    const sgmRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/subgroups/${createdA.subgroupId}/members`)
    ).send({ student_ids: [createdA.student3Id] });
    expect(sgmRes.status).toBe(201);

    // 2) Student Applications: Status-based edit control (allows_edit = false blocks answer edits)
    const appForm = await asA(request(app.getHttpServer()).post(`${BASE}/forms`)).send({
      purpose: 'generic',
      audience: 'students',
      title: 'Hostel & Scholarship Verification Application',
    });
    expect(appForm.status).toBe(201);

    const lockedStatus = await asA(request(app.getHttpServer()).post(`${BASE}/form-statuses`)).send({
      form_id: appForm.body.id,
      name: 'Final Verified Lock',
      allows_edit: false,
      is_final: true,
    });
    expect(lockedStatus.status).toBe(201);
    createdA.formStatusDefId = String(lockedStatus.body.id);

    const asgnRes = await asA(request(app.getHttpServer()).post(`${BASE}/form-assignments`)).send({
      form_id: appForm.body.id,
      section_id: sectionAId,
      due_on: '2027-01-15',
    });
    expect(asgnRes.status).toBe(201);
    createdA.formAssignmentId = String(asgnRes.body.assignments[0].id);

    const appResp = await asA(request(app.getHttpServer()).post(`${BASE}/responses`)).send({
      form_id: appForm.body.id,
      student_id: createdA.student3Id,
      answers: { scholarship_scheme: 'merit scholarship' },
    });
    expect(appResp.status).toBe(201);

    await asA(request(app.getHttpServer()).put(`${BASE}/responses/${appResp.body.id}`)).send({
      status_id: createdA.formStatusDefId,
    });

    const editLocked = await asA(request(app.getHttpServer()).put(`${BASE}/responses/${appResp.body.id}`)).send({
      answers: { scholarship_scheme: 'tampered' },
    });
    expect(editLocked.status).toBe(409);
    expect(editLocked.body.code).toBe('RESPONSE_EDIT_LOCKED_BY_STATUS');

    // 3) Bulk Import Template, Validation Errors & Round-Trip + Filtered Export
    const tmplCsv = await asA(request(app.getHttpServer()).get(`${BASE}/students/import/template`));
    expect(tmplCsv.status).toBe(200);
    expect(tmplCsv.text).toContain('first_name,last_name,regional_name');

    const longAddr = 'A'.repeat(405);
    const impRes = await asA(request(app.getHttpServer()).post(`${BASE}/students/import`)).send({
      program_id: prog1AId,
      academic_year_id: ayAId,
      csvContent: [
        'first_name,last_name,regional_name,gender,blood_group,nationality,address_line,city,state,guardian_first_name,guardian_relation,guardian_annual_income',
        'Riya,"O\'Connor-Iyer",रिया अय्यर,female,A-,Indian,"221B Residency Road, Indiranagar",Bengaluru,Karnataka,karthik,Father,820000.00',
        'MissingCity,Test,,male,O+,Indian,"12 Main Rd",,Karnataka,,,',
        `TooLongAddr,Test,,male,B+,Indian,"${longAddr}",Pune,Maharashtra,,,`,
      ].join('\n'),
    });
    expect(impRes.status).toBe(201);
    expect(impRes.body.total_rows).toBe(3);
    expect(impRes.body.ok_rows).toBe(1);
    expect(impRes.body.error_rows).toBe(2);

    const errFile = await asA(
      request(app.getHttpServer()).get(`${BASE}/imports/${impRes.body.job_id}/errors`)
    );
    expect(errFile.status).toBe(200);
    expect(errFile.text).toContain('Prerequisite City and State details are required');
    expect(errFile.text).toContain('Address exceeds 400 characters');

    const expFiltered = await asA(
      request(app.getHttpServer()).get(`${BASE}/students/export?search=O'Connor-Iyer`)
    );
    expect(expFiltered.status).toBe(200);
    expect(expFiltered.body.total).toBe(1);
    expect(expFiltered.body.csv).toContain("O'Connor-Iyer");

    // 4) Profile Template + Student Web Profile Change Request + Admin Workflow Approval
    const ptRes = await asA(request(app.getHttpServer()).post(`${BASE}/profile-templates`)).send({
      name: 'UG Student Holistic Profile',
      applies_to: 'student',
      fields: { sections: [{ id: 's1', title: 'Identity', fields: [{ key: 'regional_name', label: 'Regional Name', field_type: 'text' }] }] },
    });
    expect(ptRes.status).toBe(201);
    createdA.profileTemplateId = ptRes.body.id;

    const stuReq = await asA(
      request(app.getHttpServer()).post(`${BASE}/student-web/profile/requests`),
      studentPortalToken
    ).send({
      changes: { regional_name: 'पोर्टल विद्यार्थी', district: 'Belagavi' },
    });
    expect(stuReq.status).toBe(201);
    createdA.profileRequestId = stuReq.body.id;

    const approveReq = await asA(
      request(app.getHttpServer()).post(`${BASE}/profile-requests/${createdA.profileRequestId}/review`)
    ).send({ decision: 'approved', remark: 'Verified regional spelling' });
    expect(approveReq.status).toBe(201);
    expect(approveReq.body.status).toBe('approved');

    // 5) Student Documents upload, verification & download
    const docRes = await asA(request(app.getHttpServer()).post(`${BASE}/documents`)).send({
      person_id: studentPortalPersonAId,
      title: '12th Original Marksheet',
      file_name: 'marksheet12.pdf',
    });
    expect(docRes.status).toBe(201);
    createdA.documentId = docRes.body.id;

    const verDoc = await asA(
      request(app.getHttpServer()).post(`${BASE}/documents/${createdA.documentId}/verify`)
    ).send({ status: 'verified', remarks: 'Verified with board portal' });
    expect(verDoc.status).toBe(201);
    expect(verDoc.body.status).toBe('verified');

    const dlDoc = await asA(
      request(app.getHttpServer()).get(`${BASE}/documents/${createdA.documentId}/download`)
    );
    expect(dlDoc.status).toBe(200);

    // 6) Reports & Mandatory Remarks Lock/Unlock + Editable Document Template PDF Worker
    const excessRep = await asA(request(app.getHttpServer()).get(`${BASE}/reports/excess_refund`));
    expect(excessRep.status).toBe(200);
    expect(excessRep.body.rows.some((r: any) => r.total_excess_amount_inr === '3250.75')).toBe(true);

    const lockNoRemarks = await asA(
      request(app.getHttpServer()).post(`${BASE}/students/${studentPortalStudentAId}/lock-access`)
    ).send({ locked: true, remarks: '   ' });
    expect(lockNoRemarks.status).toBe(400);
    expect(lockNoRemarks.body.code).toBe('REMARKS_REQUIRED');

    const lockOk = await asA(
      request(app.getHttpServer()).post(`${BASE}/students/${studentPortalStudentAId}/lock-access`)
    ).send({ locked: true, remarks: 'Original Transfer Certificate pending submission' });
    expect(lockOk.status).toBe(201);
    expect(lockOk.body.is_login_locked).toBe(true);

    // Editable document_template -> Admission Letter PDF + Worker renderDocumentTemplateToPdf
    const letterTmpl = await asA(request(app.getHttpServer()).post(`${BASE}/settings/document-templates`)).send({
      kind: 'admission_letter',
      name: 'Custom Autonomous Offer Letter v2',
      body_html: '<div><h1>OFFER OF ADMISSION — {{applicant_name}}</h1><p>Programme: {{program_name}}</p></div>',
      is_default: true,
    });
    expect(letterTmpl.status).toBe(201);

    const letterPdf = await asA(
      request(app.getHttpServer()).post(`${BASE}/responses/${createdA.responseId}/admission-letter`)
    );
    expect(letterPdf.status).toBe(201);
    expect(letterPdf.body.renderedHtml).toContain('OFFER OF ADMISSION');
    expect(Buffer.from(letterPdf.body.pdfBase64, 'base64').toString('utf8')).toContain('%PDF-1.4');

    const workerOut = await renderDocumentTemplateToPdf({
      institutionId: collegeAId,
      exportJobId: letterPdf.body.exportJobId,
      templateId: letterPdf.body.templateId,
      renderedHtml: letterPdf.body.renderedHtml,
    });
    expect(workerOut.status).toBe('done');

    // 7) Integration API: api_secret_key & api_allowed_origin enforcement
    const keyRes = await asA(request(app.getHttpServer()).post(`${BASE}/integration/api-keys`)).send({
      name: 'Admissions Microsite Key',
      scopes: ['admission.write'],
    });
    expect(keyRes.status).toBe(201);
    expect(keyRes.body.raw_secret_key_once).toMatch(/^cerp_adm_/);
    createdA.apiKeyId = keyRes.body.id;
    const rawApiKey = keyRes.body.raw_secret_key_once;

    const orgRes = await asA(request(app.getHttpServer()).post(`${BASE}/integration/allowed-origins`)).send({
      kind: 'domain',
      value: 'apply.admissions-a.test',
    });
    expect(orgRes.status).toBe(201);
    createdA.allowedOriginId = orgRes.body.id;

    // Unlisted origin blocked with 403 ORIGIN_NOT_ALLOWED
    const badOriginLead = await request(app.getHttpServer())
      .post(`${BASE}/external/leads`)
      .set('Host', HOST_A)
      .set('x-api-key', rawApiKey)
      .set('Origin', 'https://evil.example.com')
      .send({ applicant_name: 'Blocked Lead', phone: '+919900011223' });
    expect(badOriginLead.status).toBe(403);
    expect(badOriginLead.body.code).toBe('ORIGIN_NOT_ALLOWED');

    // Whitelisted origin succeeds!
    const okLead = await request(app.getHttpServer())
      .post(`${BASE}/external/leads`)
      .set('Host', HOST_A)
      .set('x-api-key', rawApiKey)
      .set('Origin', 'https://apply.admissions-a.test')
      .send({ applicant_name: 'Aditi Sharma', phone: '+919900011224', program_code: 'BTECH-CSE' });
    expect(okLead.status).toBe(201);
    expect(okLead.body.enquiry_id).toBeTruthy();
  });

  // =========================================================================
  // 8. TWO-COLLEGE RLS ISOLATION ACROSS ALL MODULE-OWNED TABLES & ENDPOINTS + AUDIT LOG
  // =========================================================================

  it('8. Enforces strict two-college RLS isolation across every admissions table and endpoint, and records audit_log', async () => {
    // 1) API-level isolation: College B sees 0 rows and gets 404 on every College A ID
    const bDash = await asB(request(app.getHttpServer()).get(`${BASE}/dashboard`));
    expect(bDash.status).toBe(200);
    expect(bDash.body.kpis.total_students).toBe(0);
    expect(bDash.body.kpis.enquiry_responses).toBe(0);
    expect(bDash.body.kpis.merit_lists).toBe(0);

    expect((await asB(request(app.getHttpServer()).get(`${BASE}/students/${createdA.student3Id}`))).status).toBe(404);
    expect((await asB(request(app.getHttpServer()).get(`${BASE}/guardians/${createdA.guardian1Id}`))).status).toBe(404);
    expect((await asB(request(app.getHttpServer()).get(`${BASE}/intake/${createdA.intakeId}`))).status).toBe(404);
    expect((await asB(request(app.getHttpServer()).get(`${BASE}/subgroups/${createdA.subgroupId}`))).status).toBe(404);
    expect((await asB(request(app.getHttpServer()).get(`${BASE}/forms/${createdA.formId}`))).status).toBe(404);
    expect((await asB(request(app.getHttpServer()).get(`${BASE}/responses/${createdA.responseId}`))).status).toBe(404);
    expect((await asB(request(app.getHttpServer()).get(`${BASE}/merit-lists/${createdA.meritListId}`))).status).toBe(404);
    expect((await asB(request(app.getHttpServer()).get(`${BASE}/profile-templates/${createdA.profileTemplateId}`))).status).toBe(404);
    expect((await asB(request(app.getHttpServer()).get(`${BASE}/profile-requests/${createdA.profileRequestId}`))).status).toBe(404);
    expect((await asB(request(app.getHttpServer()).get(`${BASE}/documents/${createdA.documentId}`))).status).toBe(404);

    // 2) Direct SQL RLS check under app_tenant for College B across ALL 15 module-owned tables
    const moduleOwnedTables = [
      'guardian',
      'form_category',
      'form_status_def',
      'merit_list',
      'merit_list_entry',
      'intake_capacity',
      'student_subgroup',
      'student_subgroup_member',
      'student_status_history',
      'otp_challenge',
      'profile_template',
      'profile_change_request',
      'form_assignment',
      'api_secret_key',
      'api_allowed_origin',
    ];
    await withTenantTransaction(collegeBId, async ({ query }) => {
      for (const tbl of moduleOwnedTables) {
        const res = await query(`SELECT COUNT(*)::int AS cnt FROM ${tbl}`);
        expect(res.rows[0].cnt).toBe(0);
      }
    });

    // And confirm College A DOES have rows in every single one of those 15 module-owned tables!
    await withTenantTransaction(collegeAId, async ({ query }) => {
      for (const tbl of moduleOwnedTables) {
        const res = await query(`SELECT COUNT(*)::int AS cnt FROM ${tbl}`);
        expect(res.rows[0].cnt).toBeGreaterThan(0);
      }
    });

    // 3) Cross-tenant JWT rejected with 403 CROSS_TENANT_ACCESS
    const crossJwt = await request(app.getHttpServer())
      .get(`${BASE}/dashboard`)
      .set('Host', HOST_B)
      .set('Authorization', `Bearer ${adminAToken}`);
    expect(crossJwt.status).toBe(403);
    expect(crossJwt.body.code).toBe('CROSS_TENANT_ACCESS');

    // 4) Audit log recorded mutations in College A
    await withPlatformTransaction(async ({ query }) => {
      const auditRes = await query(`SELECT COUNT(*)::int AS c FROM audit_log WHERE institution_id = $1`, [
        collegeAId,
      ]);
      expect(auditRes.rows[0].c).toBeGreaterThan(15);
    });
  });
});
