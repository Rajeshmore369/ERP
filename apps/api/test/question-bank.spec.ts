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
const BASE = '/api/v1/question-bank';
const HOST_A = 'qb-a.test';
const HOST_B = 'qb-b.test';

async function cleanupQuestionBankColleges(query: any) {
  const insts = await query("SELECT id FROM institution WHERE code IN ('test_qb_a', 'test_qb_b')");
  const ids = insts.rows.map((r: any) => r.id);
  if (ids.length === 0) return;
  const del = (sql: string) => query(sql, [ids]);

  await del('DELETE FROM audit_log WHERE institution_id = ANY($1)');
  await del('DELETE FROM login_activity WHERE institution_id = ANY($1)');
  await del('DELETE FROM notification WHERE institution_id = ANY($1)');
  await del('DELETE FROM otp_challenge WHERE institution_id = ANY($1)');
  await del('DELETE FROM user_screen_preference WHERE institution_id = ANY($1)');
  await del('DELETE FROM module_setting WHERE institution_id = ANY($1)');
  await del('DELETE FROM question_score WHERE institution_id = ANY($1)');
  await del('DELETE FROM exam_attempt WHERE institution_id = ANY($1)');
  await del('DELETE FROM question_paper_review WHERE institution_id = ANY($1)');
  await del('DELETE FROM paper_question WHERE institution_id = ANY($1)');
  await del('DELETE FROM paper_set WHERE institution_id = ANY($1)');
  await del('DELETE FROM exam_paper WHERE institution_id = ANY($1)');
  await del('DELETE FROM exam WHERE institution_id = ANY($1)');
  await del('DELETE FROM assignment_question WHERE institution_id = ANY($1)');
  await del('DELETE FROM assignment WHERE institution_id = ANY($1)');
  await del('DELETE FROM question WHERE institution_id = ANY($1)');
  await del('DELETE FROM performance_indicator WHERE institution_id = ANY($1)');
  await del('DELETE FROM competency WHERE institution_id = ANY($1)');
  await del('DELETE FROM program_outcome WHERE institution_id = ANY($1)');
  await del('DELETE FROM course_outcome WHERE institution_id = ANY($1)');
  await del('DELETE FROM syllabus_topic WHERE institution_id = ANY($1)');
  await del('DELETE FROM syllabus_unit WHERE institution_id = ANY($1)');
  await del('DELETE FROM offering_faculty WHERE institution_id = ANY($1)');
  await del('DELETE FROM course_offering WHERE institution_id = ANY($1)');
  await del('DELETE FROM curriculum_course WHERE institution_id = ANY($1)');
  await del('DELETE FROM course WHERE institution_id = ANY($1)');
  await del('DELETE FROM section WHERE institution_id = ANY($1)');
  await del('DELETE FROM batch WHERE institution_id = ANY($1)');
  await del('DELETE FROM term WHERE institution_id = ANY($1)');
  await del('DELETE FROM import_job WHERE institution_id = ANY($1)');
  await del('DELETE FROM export_job WHERE institution_id = ANY($1)');
  await del('DELETE FROM document_template WHERE institution_id = ANY($1)');
  await del('DELETE FROM stored_file WHERE institution_id = ANY($1)');
  await del('DELETE FROM employee WHERE institution_id = ANY($1)');
  await del('DELETE FROM program WHERE institution_id = ANY($1)');
  await del('DELETE FROM department WHERE institution_id = ANY($1)');
  await del('DELETE FROM academic_year WHERE institution_id = ANY($1)');
  await del('DELETE FROM institution_profile WHERE institution_id = ANY($1)');
  await del('DELETE FROM user_module_access WHERE institution_id = ANY($1)');
  await del('DELETE FROM role_permission WHERE institution_id = ANY($1)');
  await del('DELETE FROM user_role WHERE institution_id = ANY($1)');
  await del('DELETE FROM role WHERE institution_id = ANY($1)');
  await del('DELETE FROM app_user WHERE institution_id = ANY($1)');
  await del('DELETE FROM person WHERE institution_id = ANY($1)');
  await del('DELETE FROM tenant_module WHERE institution_id = ANY($1)');
  await del('DELETE FROM tenant_domain WHERE institution_id = ANY($1)');
  await del('DELETE FROM institution WHERE id = ANY($1)');
}

describe('Prompt 23: Question bank (question_bank) Module Suite', () => {
  let app: INestApplication;

  let collegeAId: string;
  let collegeBId: string;

  let deptAId: string;
  let progAId: string;
  let termAId: string;
  let courseAId: string;
  let unitAId: string;
  let coAId: string;
  let piAId: string;
  let offeringAId: string;
  let facEmpAId: string;

  let adminAToken: string;
  let facultyAToken: string;
  let viewerAToken: string;
  let restrictedAToken: string;
  let adminBToken: string;

  const createdA: Record<string, string> = {};
  const createdB: Record<string, string> = {};

  const asA = (req: request.Test, token = adminAToken) =>
    req.set('Host', HOST_A).set('Authorization', `Bearer ${token}`);

  const asB = (req: request.Test, token = adminBToken) =>
    req.set('Host', HOST_B).set('Authorization', `Bearer ${token}`);

  beforeAll(async () => {
    const pwHash = await bcrypt.hash('Password@123', 10);

    let adminAUserId = '';
    let adminAPersonId = '';
    let facAUserId = '';
    let facAPersonId = '';
    let viewerAUserId = '';
    let viewerAPersonId = '';
    let restrictedAUserId = '';
    let restrictedAPersonId = '';
    let adminBUserId = '';
    let adminBPersonId = '';

    let facPerms: string[] = [];
    let viewerPerms: string[] = [];

    await withPlatformTransaction(async ({ query }) => {
      await cleanupQuestionBankColleges(query);

      // ----------------- COLLEGE A (starts with question_bank OFF by default) -----------------
      const instA = await query(
        `INSERT INTO institution (code, name, type, status)
         VALUES ('test_qb_a', 'Question Bank Autonomous Institute A', 'autonomous_college', 'active')
         RETURNING id`
      );
      collegeAId = String(instA.rows[0].id);

      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeAId,
        HOST_A,
      ]);

      // Enable required dependency course_management; keep question_bank OFF initially
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'course_management', true)`,
        [collegeAId]
      );

      await query(
        `INSERT INTO institution_profile (institution_id, short_name, institute_code, email, phone)
         VALUES ($1, 'QBAIA', 'AISHE-C-95001', 'examcell@qb-a.test', '+91-80-22110011')`,
        [collegeAId]
      );

      const ayA = await query(
        `INSERT INTO academic_year (institution_id, label, starts_on, ends_on, is_current)
         VALUES ($1, '2026-27', '2026-06-01', '2027-05-31', true) RETURNING id`,
        [collegeAId]
      );
      const tA = await query(
        `INSERT INTO term (institution_id, academic_year_id, name, seq, starts_on, ends_on)
         VALUES ($1, $2, 'Semester 1', 1, '2026-07-01', '2026-11-30') RETURNING id`,
        [collegeAId, ayA.rows[0].id]
      );
      termAId = String(tA.rows[0].id);

      const dA = await query(
        `INSERT INTO department (institution_id, code, name)
         VALUES ($1, 'CSE', 'Computer Science & Engineering') RETURNING id`,
        [collegeAId]
      );
      deptAId = String(dA.rows[0].id);

      const pA = await query(
        `INSERT INTO program (institution_id, department_id, code, name, level, duration_terms, sanctioned_intake, is_active)
         VALUES ($1, $2, 'BTECH-CSE', 'B.Tech Computer Science', 'ug', 8, 120, true) RETURNING id`,
        [collegeAId, deptAId]
      );
      progAId = String(pA.rows[0].id);

      const bA = await query(
        `INSERT INTO batch (institution_id, program_id, start_year, end_year)
         VALUES ($1, $2, 2026, 2030) RETURNING id`,
        [collegeAId, progAId]
      );
      const secA = await query(
        `INSERT INTO section (institution_id, batch_id, term_id, name)
         VALUES ($1, $2, $3, 'Division A') RETURNING id`,
        [collegeAId, bA.rows[0].id, termAId]
      );

      const cA = await query(
        `INSERT INTO course (institution_id, department_id, code, title, course_type, course_kind, credits)
         VALUES ($1, $2, 'CSE-201', 'Data Structures & Algorithms', 'theory', 'theory', 4.0) RETURNING id`,
        [collegeAId, deptAId]
      );
      courseAId = String(cA.rows[0].id);

      const uA = await query(
        `INSERT INTO syllabus_unit (institution_id, course_id, seq, title, planned_hours)
         VALUES ($1, $2, 1, 'Unit 1: Heaps, Balanced Trees & Recurrences', 12.0) RETURNING id`,
        [collegeAId, courseAId]
      );
      unitAId = String(uA.rows[0].id);

      const coA = await query(
        `INSERT INTO course_outcome (institution_id, course_id, code, statement, bloom_level, target_pct, seq)
         VALUES ($1, $2, 'CO1', 'Analyze asymptotic bounds of heap and tree structures.', 4, 60.00, 1) RETURNING id`,
        [collegeAId, courseAId]
      );
      coAId = String(coA.rows[0].id);

      const poA = await query(
        `INSERT INTO program_outcome (institution_id, program_id, code, kind, statement, is_active)
         VALUES ($1, $2, 'PO1', 'PO', 'Engineering knowledge and algorithmic problem analysis.', true) RETURNING id`,
        [collegeAId, progAId]
      );
      const piA = await query(
        `INSERT INTO performance_indicator (institution_id, po_id, code, statement)
         VALUES ($1, $2, '1.1.1', 'Derive closed-form complexity bounds.') RETURNING id`,
        [collegeAId, poA.rows[0].id]
      );
      piAId = String(piA.rows[0].id);

      const offA = await query(
        `INSERT INTO course_offering (institution_id, course_id, term_id, section_id, status)
         VALUES ($1, $2, $3, $4, 'running') RETURNING id`,
        [collegeAId, courseAId, termAId, secA.rows[0].id]
      );
      offeringAId = String(offA.rows[0].id);

      // Users & Roles in College A
      const pAdmin = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email, phone)
         VALUES ($1, 'Raghav', 'COE', 'admin@qb-a.test', '9845011111') RETURNING id`,
        [collegeAId]
      );
      adminAPersonId = String(pAdmin.rows[0].id);

      const pFac = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email, phone)
         VALUES ($1, 'Meera', 'Setter', 'setter@qb-a.test', '9845022222') RETURNING id`,
        [collegeAId]
      );
      facAPersonId = String(pFac.rows[0].id);

      const pView = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Sanjay', 'Moderator', 'viewer@qb-a.test') RETURNING id`,
        [collegeAId]
      );
      viewerAPersonId = String(pView.rows[0].id);

      const pRest = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Aarav', 'Learner', 'student@qb-a.test') RETURNING id`,
        [collegeAId]
      );
      restrictedAPersonId = String(pRest.rows[0].id);

      const empFac = await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type)
         VALUES ($1, $2, 'FAC-QB-01', $3, 'Associate Professor', 'teaching') RETURNING id`,
        [collegeAId, facAPersonId, deptAId]
      );
      facEmpAId = String(empFac.rows[0].id);

      const uAdmin = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin@qb-a.test', $3, 'active') RETURNING id`,
        [collegeAId, adminAPersonId, pwHash]
      );
      adminAUserId = String(uAdmin.rows[0].id);

      const uFac = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'setter@qb-a.test', $3, 'active') RETURNING id`,
        [collegeAId, facAPersonId, pwHash]
      );
      facAUserId = String(uFac.rows[0].id);

      const uView = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'viewer@qb-a.test', $3, 'active') RETURNING id`,
        [collegeAId, viewerAPersonId, pwHash]
      );
      viewerAUserId = String(uView.rows[0].id);

      const uRest = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'student@qb-a.test', $3, 'active') RETURNING id`,
        [collegeAId, restrictedAPersonId, pwHash]
      );
      restrictedAUserId = String(uRest.rows[0].id);

      const rAdmin = await query(
        `INSERT INTO role (institution_id, code, name) VALUES ($1, 'college_admin', 'College admin') RETURNING id`,
        [collegeAId]
      );
      const rFac = await query(
        `INSERT INTO role (institution_id, code, name) VALUES ($1, 'paper_setter', 'Paper Setter') RETURNING id`,
        [collegeAId]
      );
      const rView = await query(
        `INSERT INTO role (institution_id, code, name) VALUES ($1, 'qb_viewer', 'QB Viewer') RETURNING id`,
        [collegeAId]
      );
      const rRest = await query(
        `INSERT INTO role (institution_id, code, name) VALUES ($1, 'student', 'Student') RETURNING id`,
        [collegeAId]
      );

      await query(`INSERT INTO user_role (institution_id, user_id, role_id) VALUES ($1, $2, $3)`, [
        collegeAId,
        adminAUserId,
        rAdmin.rows[0].id,
      ]);
      await query(`INSERT INTO user_role (institution_id, user_id, role_id) VALUES ($1, $2, $3)`, [
        collegeAId,
        facAUserId,
        rFac.rows[0].id,
      ]);
      await query(`INSERT INTO user_role (institution_id, user_id, role_id) VALUES ($1, $2, $3)`, [
        collegeAId,
        viewerAUserId,
        rView.rows[0].id,
      ]);
      await query(`INSERT INTO user_role (institution_id, user_id, role_id) VALUES ($1, $2, $3)`, [
        collegeAId,
        restrictedAUserId,
        rRest.rows[0].id,
      ]);

      const facPermRes = await query(
        `SELECT id, code FROM permission
         WHERE code LIKE 'question_bank.%' AND code <> 'question_bank.settings.configure'`
      );
      facPerms = facPermRes.rows.map((r: any) => r.code);
      for (const p of facPermRes.rows) {
        await query(`INSERT INTO role_permission (institution_id, role_id, permission_id) VALUES ($1, $2, $3)`, [
          collegeAId,
          rFac.rows[0].id,
          p.id,
        ]);
      }

      const viewPermRes = await query(
        `SELECT id, code FROM permission WHERE code LIKE 'question_bank.%.view'`
      );
      viewerPerms = viewPermRes.rows.map((r: any) => r.code);
      for (const p of viewPermRes.rows) {
        await query(`INSERT INTO role_permission (institution_id, role_id, permission_id) VALUES ($1, $2, $3)`, [
          collegeAId,
          rView.rows[0].id,
          p.id,
        ]);
      }

      // ----------------- COLLEGE B (Affiliated college with question_bank ON for RLS isolation) -----------------
      const instB = await query(
        `INSERT INTO institution (code, name, type, status)
         VALUES ('test_qb_b', 'Question Bank Affiliated College B', 'affiliated_college', 'active')
         RETURNING id`
      );
      collegeBId = String(instB.rows[0].id);

      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeBId,
        HOST_B,
      ]);
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'course_management', true), ($1, 'question_bank', true)`,
        [collegeBId]
      );

      const ayB = await query(
        `INSERT INTO academic_year (institution_id, label, starts_on, ends_on, is_current)
         VALUES ($1, '2026-27', '2026-06-01', '2027-05-31', true) RETURNING id`,
        [collegeBId]
      );
      const tB = await query(
        `INSERT INTO term (institution_id, academic_year_id, name, seq, starts_on, ends_on)
         VALUES ($1, $2, 'Semester 1', 1, '2026-07-01', '2026-11-30') RETURNING id`,
        [collegeBId, ayB.rows[0].id]
      );
      const dB = await query(
        `INSERT INTO department (institution_id, code, name)
         VALUES ($1, 'IT', 'Information Technology') RETURNING id`,
        [collegeBId]
      );
      const cB = await query(
        `INSERT INTO course (institution_id, department_id, code, title, course_type, course_kind, credits)
         VALUES ($1, $2, 'IT-101', 'Operating Systems', 'theory', 'theory', 4.0) RETURNING id`,
        [collegeBId, dB.rows[0].id]
      );
      createdB.courseId = String(cB.rows[0].id);

      const offB = await query(
        `INSERT INTO course_offering (institution_id, course_id, term_id, status)
         VALUES ($1, $2, $3, 'running') RETURNING id`,
        [collegeBId, createdB.courseId, tB.rows[0].id]
      );
      createdB.offeringId = String(offB.rows[0].id);

      const pAdminB = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Vikram', 'AdminB', 'admin@qb-b.test') RETURNING id`,
        [collegeBId]
      );
      adminBPersonId = String(pAdminB.rows[0].id);

      const uAdminB = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin@qb-b.test', $3, 'active') RETURNING id`,
        [collegeBId, adminBPersonId, pwHash]
      );
      adminBUserId = String(uAdminB.rows[0].id);

      const rAdminB = await query(
        `INSERT INTO role (institution_id, code, name) VALUES ($1, 'college_admin', 'College admin') RETURNING id`,
        [collegeBId]
      );
      await query(`INSERT INTO user_role (institution_id, user_id, role_id) VALUES ($1, $2, $3)`, [
        collegeBId,
        adminBUserId,
        rAdminB.rows[0].id,
      ]);

      // Seed College B entities across question, exam_paper, paper_set, paper_question
      const qB = await query(
        `INSERT INTO question (institution_id, course_id, bloom_level, qtype, body, default_marks, difficulty, is_active)
         VALUES ($1, $2, 3, 'one_word', 'College B confidential kernel scheduling question', 2.00, 2, true)
         RETURNING id`,
        [collegeBId, createdB.courseId]
      );
      createdB.questionId = String(qB.rows[0].id);

      const exB = await query(
        `INSERT INTO exam (institution_id, term_id, offering_id, name, category, scheme, mode, status)
         VALUES ($1, $2, $3, 'College B Internal Exam', 'internal', 'regular', 'offline', 'draft') RETURNING id`,
        [collegeBId, tB.rows[0].id, createdB.offeringId]
      );
      const epB = await query(
        `INSERT INTO exam_paper (institution_id, exam_id, offering_id, duration_min, max_marks)
         VALUES ($1, $2, $3, 60, 20.00) RETURNING id`,
        [collegeBId, exB.rows[0].id, createdB.offeringId]
      );
      createdB.paperId = String(epB.rows[0].id);

      const psB = await query(
        `INSERT INTO paper_set (institution_id, paper_id, label) VALUES ($1, $2, 'A') RETURNING id`,
        [collegeBId, createdB.paperId]
      );
      createdB.setId = String(psB.rows[0].id);

      await query(
        `INSERT INTO paper_question (institution_id, set_id, question_id, seq, marks)
         VALUES ($1, $2, $3, 1, 2.00)`,
        [collegeBId, createdB.setId, createdB.questionId]
      );
    });

    adminAToken = jwt.sign(
      {
        userId: adminAUserId,
        personId: adminAPersonId,
        institutionId: collegeAId,
        roles: ['College admin'],
        permissions: ['*'],
      },
      JWT_SECRET,
      { expiresIn: '2h' }
    );

    facultyAToken = jwt.sign(
      {
        userId: facAUserId,
        personId: facAPersonId,
        institutionId: collegeAId,
        roles: ['Paper Setter'],
        permissions: facPerms,
      },
      JWT_SECRET,
      { expiresIn: '2h' }
    );

    viewerAToken = jwt.sign(
      {
        userId: viewerAUserId,
        personId: viewerAPersonId,
        institutionId: collegeAId,
        roles: ['QB Viewer'],
        permissions: viewerPerms,
      },
      JWT_SECRET,
      { expiresIn: '2h' }
    );

    restrictedAToken = jwt.sign(
      {
        userId: restrictedAUserId,
        personId: restrictedAPersonId,
        institutionId: collegeAId,
        roles: ['Student'],
        permissions: ['course_management.course.view'],
      },
      JWT_SECRET,
      { expiresIn: '2h' }
    );

    adminBToken = jwt.sign(
      {
        userId: adminBUserId,
        personId: adminBPersonId,
        institutionId: collegeBId,
        roles: ['College admin'],
        permissions: ['*'],
      },
      JWT_SECRET,
      { expiresIn: '2h' }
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
      await cleanupQuestionBankColleges(query);
    });
    await closePools();
  });

  // =========================================================================
  // 1. MODULE SWITCHES & NAVIGATION VISIBILITY
  // =========================================================================

  it('1. hides question_bank in navigation and returns 403 MODULE_DISABLED when off, then appears when switched on', async () => {
    const navOff = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    expect(navOff.status).toBe(200);
    const codesOff = (navOff.body.suites || []).flatMap((s: any) => s.modules.map((m: any) => m.code));
    expect(codesOff).not.toContain('question_bank');

    for (const path of [
      `${BASE}/overview`,
      `${BASE}/questions`,
      `${BASE}/paper-sets`,
      `${BASE}/paper-questions`,
      `${BASE}/institute-login-url`,
      `${BASE}/forgot-password`,
    ]) {
      const blocked = await asA(request(app.getHttpServer()).get(path));
      expect(blocked.status).toBe(403);
      expect(blocked.body.code).toBe('MODULE_DISABLED');
    }

    // Switch question_bank ON for College A
    await withPlatformTransaction(async ({ query }) => {
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'question_bank', true)
         ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
        [collegeAId]
      );
    });

    const navOn = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    expect(navOn.status).toBe(200);
    const codesOn = (navOn.body.suites || []).flatMap((s: any) => s.modules.map((m: any) => m.code));
    expect(codesOn).toContain('question_bank');

    const ov = await asA(request(app.getHttpServer()).get(`${BASE}/overview`));
    expect(ov.status).toBe(200);
    expect(ov.body.lookups.courses.length).toBe(1);
  });

  // =========================================================================
  // 2. ROLE-BASED PERMISSION ENFORCEMENT
  // =========================================================================

  it('2. enforces granular permissions per role across Admin, Faculty Paper Setter, QB Viewer, and Student', async () => {
    // Restricted Student role -> 403 on module access / endpoints
    const stuRes = await asA(request(app.getHttpServer()).get(`${BASE}/questions`), restrictedAToken);
    expect(stuRes.status).toBe(403);

    // QB Viewer role -> 200 on view endpoints, 403 PERMISSION_DENIED on create/export/configure
    const viewOk = await asA(request(app.getHttpServer()).get(`${BASE}/questions`), viewerAToken);
    expect(viewOk.status).toBe(200);

    const viewCreateDenied = await asA(
      request(app.getHttpServer()).post(`${BASE}/questions`).send({
        course_id: courseAId,
        qtype: 'one_word',
        body: 'Unauthorized viewer question',
      }),
      viewerAToken
    );
    expect(viewCreateDenied.status).toBe(403);
    expect(viewCreateDenied.body.code).toBe('PERMISSION_DENIED');

    const viewExportDenied = await asA(request(app.getHttpServer()).get(`${BASE}/questions/export`), viewerAToken);
    expect(viewExportDenied.status).toBe(403);
    expect(viewExportDenied.body.code).toBe('PERMISSION_DENIED');

    // Faculty Paper Setter -> succeeds on question creation, gets 403 on settings.configure
    const facSettingsDenied = await asA(
      request(app.getHttpServer()).put(`${BASE}/settings`).send({ default_marks: '5.00' }),
      facultyAToken
    );
    expect(facSettingsDenied.status).toBe(403);
    expect(facSettingsDenied.body.code).toBe('PERMISSION_DENIED');

    // Admin -> succeeds on settings.configure
    const adminSettingsOk = await asA(
      request(app.getHttpServer()).put(`${BASE}/settings`).send({
        default_marks: '2.50',
        require_co_tag: true,
        default_image_width_px: 400,
        default_image_height_px: 240,
      })
    );
    expect(adminSettingsOk.status).toBe(200);
    expect(adminSettingsOk.body.general_settings.default_marks).toBe('2.50');
  });

  // =========================================================================
  // 3. QUESTIONS, EXAM PAPERS, PAPER SETS & PAPER QUESTIONS LIFECYCLE
  // =========================================================================

  it('3. manages OBE-tagged questions (with diagram image_px), paper sets (clone/shuffle), and paper questions blueprint', async () => {
    // Upload diagram image
    const imgRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/questions/upload-image`)
        .send({ file_name: 'heap_sift_down.png', width_px: 420, height_px: 260 }),
      facultyAToken
    );
    expect(imgRes.status).toBe(201);
    expect(imgRes.body.file_id).toBeDefined();

    // Faculty creates Q1 (MCQ with OBE tags + diagram)
    const q1Res = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/questions`)
        .send({
          course_id: courseAId,
          unit_id: unitAId,
          co_id: coAId,
          pi_id: piAId,
          bloom_level: 4,
          qtype: 'mcq_single',
          body: 'What is the tight worst-case time complexity of Floyd bottom-up binary heap construction?',
          options: [
            { key: 'A', text: 'O(n)' },
            { key: 'B', text: 'O(n log n)' },
            { key: 'C', text: 'O(log n)' },
          ],
          answer_key: { correct: 'A' },
          default_marks: '2.50',
          difficulty: 2,
          explanation: 'Summing node heights across tree levels converges to O(n).',
          image_file_id: imgRes.body.file_id,
          image_px: { width: 420, height: 260 },
        }),
      facultyAToken
    );
    expect(q1Res.status).toBe(201);
    expect(q1Res.body.co_code).toBe('CO1');
    expect(q1Res.body.pi_code).toBe('1.1.1');
    expect(q1Res.body.default_marks).toBe('2.50');
    expect(q1Res.body.image_px).toEqual({ width: 420, height: 260 });
    expect(q1Res.body.created_by).toBe(facEmpAId);
    createdA.q1Id = q1Res.body.id;

    // Create Q2 (descriptive) and Q3 (unused question for hard-delete test)
    const q2Res = await asA(
      request(app.getHttpServer()).post(`${BASE}/questions`).send({
        course_id: courseAId,
        unit_id: unitAId,
        co_id: coAId,
        bloom_level: 5,
        qtype: 'descriptive',
        body: 'Prove that any comparison-based sorting algorithm requires Omega(n log n) comparisons in the worst case.',
        answer_key: { rubric: 'Decision tree with n! leaves and height >= log2(n!).' },
        default_marks: '7.50',
        difficulty: 3,
      }),
      facultyAToken
    );
    expect(q2Res.status).toBe(201);
    createdA.q2Id = q2Res.body.id;

    const q3Res = await asA(
      request(app.getHttpServer()).post(`${BASE}/questions`).send({
        course_id: courseAId,
        bloom_level: 1,
        qtype: 'true_false',
        body: 'Temporary scratch question never added to any paper.',
        answer_key: { correct: true },
        default_marks: '1.00',
      })
    );
    expect(q3Res.status).toBe(201);
    createdA.qUnusedId = q3Res.body.id;

    // Search & filter questions
    const filtered = await asA(
      request(app.getHttpServer()).get(`${BASE}/questions?bloom_level=4&co_id=${coAId}&search=Floyd`)
    );
    expect(filtered.status).toBe(200);
    expect(filtered.body.total).toBe(1);
    expect(filtered.body.data[0].id).toBe(createdA.q1Id);

    // Create two Exam Paper containers: Paper 1 (to be published) and Paper 2 (kept as draft)
    const paper1 = await asA(
      request(app.getHttpServer()).post(`${BASE}/exam-papers`).send({
        offering_id: offeringAId,
        exam_name: 'CIA-1 Mid-Semester Test',
        category: 'internal',
        mode: 'offline',
        max_marks: '10.00',
        duration_min: 60,
      })
    );
    expect(paper1.status).toBe(201);
    createdA.paper1Id = paper1.body.id;

    const paper2 = await asA(
      request(app.getHttpServer()).post(`${BASE}/exam-papers`).send({
        offering_id: offeringAId,
        exam_name: 'Draft Practice Quiz',
        category: 'quiz',
        mode: 'online',
        max_marks: '10.00',
      })
    );
    expect(paper2.status).toBe(201);
    createdA.paper2Id = paper2.body.id;

    // Create Set A on Paper 1 and add Q1 (2.50M) + Q2 (7.50M) = 10.00M exact decimal sum
    const setA = await asA(
      request(app.getHttpServer()).post(`${BASE}/paper-sets`).send({
        paper_id: createdA.paper1Id,
        label: 'A',
      })
    );
    expect(setA.status).toBe(201);
    createdA.setAId = setA.body.id;

    // Duplicate label 'A' on same paper -> 409 PAPER_SET_LABEL_EXISTS
    const dupSet = await asA(
      request(app.getHttpServer()).post(`${BASE}/paper-sets`).send({
        paper_id: createdA.paper1Id,
        label: 'a',
      })
    );
    expect(dupSet.status).toBe(409);
    expect(dupSet.body.code).toBe('PAPER_SET_LABEL_EXISTS');

    const pq1 = await asA(
      request(app.getHttpServer()).post(`${BASE}/paper-questions`).send({
        set_id: createdA.setAId,
        question_id: createdA.q1Id,
        seq: 1,
        marks: '2.50',
      })
    );
    expect(pq1.status).toBe(201);

    const pq2 = await asA(
      request(app.getHttpServer()).post(`${BASE}/paper-questions`).send({
        set_id: createdA.setAId,
        question_id: createdA.q2Id,
        seq: 2,
        marks: '7.50',
      })
    );
    expect(pq2.status).toBe(201);

    // Clone & shuffle Set A into Set B
    const setB = await asA(
      request(app.getHttpServer()).post(`${BASE}/paper-sets`).send({
        paper_id: createdA.paper1Id,
        label: 'B',
        source_set_id: createdA.setAId,
        shuffle_from_source: true,
      })
    );
    expect(setB.status).toBe(201);
    expect(setB.body.question_count).toBe(2);
    expect(setB.body.allocated_marks).toBe('10.00');
    expect(setB.body.questions[0].question_id).toBe(createdA.q2Id);
    createdA.setBId = setB.body.id;
  });

  // =========================================================================
  // 4. BUSINESS RULE: QUESTIONS ARE NEVER HARD-DELETED ONCE USED IN A PUBLISHED PAPER
  // =========================================================================

  it('4. enforces Business Rule: questions are never hard-deleted once used in a published paper (API 409 + DB trigger + soft deactivation)', async () => {
    // 4a. Unused question CAN be hard-deleted
    const delUnused = await asA(request(app.getHttpServer()).delete(`${BASE}/questions/${createdA.qUnusedId}`));
    expect(delUnused.status).toBe(200);
    expect(delUnused.body.deleted).toBe(true);

    const getDeleted = await asA(request(app.getHttpServer()).get(`${BASE}/questions/${createdA.qUnusedId}`));
    expect(getDeleted.status).toBe(404);

    // 4b. Question in a DRAFT set: blocked while still mapped, allowed once removed from draft set
    const qDraftOnly = await asA(
      request(app.getHttpServer()).post(`${BASE}/questions`).send({
        course_id: courseAId,
        qtype: 'numeric',
        body: 'Draft-only question to remove and delete',
        default_marks: '3.00',
      })
    );
    const draftSet = await asA(
      request(app.getHttpServer()).post(`${BASE}/paper-sets`).send({
        paper_id: createdA.paper2Id,
        label: 'A',
      })
    );
    createdA.draftSetId = draftSet.body.id;

    await asA(
      request(app.getHttpServer()).post(`${BASE}/paper-questions`).send({
        set_id: createdA.draftSetId,
        question_id: qDraftOnly.body.id,
        seq: 1,
        marks: '3.00',
      })
    );

    const delWhileInDraft = await asA(request(app.getHttpServer()).delete(`${BASE}/questions/${qDraftOnly.body.id}`));
    expect(delWhileInDraft.status).toBe(409);
    expect(delWhileInDraft.body.code).toBe('QUESTION_IN_USE');

    const remFromDraft = await asA(
      request(app.getHttpServer()).delete(`${BASE}/paper-questions/${createdA.draftSetId}/${qDraftOnly.body.id}`)
    );
    expect(remFromDraft.status).toBe(200);

    const delAfterDraftRemoval = await asA(
      request(app.getHttpServer()).delete(`${BASE}/questions/${qDraftOnly.body.id}`)
    );
    expect(delAfterDraftRemoval.status).toBe(200);

    // 4c. Publish Paper 1 (containing Q1 and Q2 in Sets A & B)
    const pubRes = await asA(request(app.getHttpServer()).post(`${BASE}/exam-papers/${createdA.paper1Id}/publish`));
    expect(pubRes.status).toBe(201);
    expect(pubRes.body.exam_status).toBe('published');

    // Attempt hard-deleting Q1 via API -> MUST fail with 409 QUESTION_USED_IN_PUBLISHED_PAPER
    const delPubQ1 = await asA(request(app.getHttpServer()).delete(`${BASE}/questions/${createdA.q1Id}`));
    expect(delPubQ1.status).toBe(409);
    expect(delPubQ1.body.code).toBe('QUESTION_USED_IN_PUBLISHED_PAPER');

    // Attempt removing Q1 from published Set A or deleting published Set A -> MUST fail with 409 PAPER_ALREADY_PUBLISHED
    const remPubPq = await asA(
      request(app.getHttpServer()).delete(`${BASE}/paper-questions/${createdA.setAId}/${createdA.q1Id}`)
    );
    expect(remPubPq.status).toBe(409);
    expect(remPubPq.body.code).toBe('PAPER_ALREADY_PUBLISHED');

    const delPubSet = await asA(request(app.getHttpServer()).delete(`${BASE}/paper-sets/${createdA.setAId}`));
    expect(delPubSet.status).toBe(409);
    expect(delPubSet.body.code).toBe('PAPER_ALREADY_PUBLISHED');

    // Verify PostgreSQL trigger also blocks direct SQL DELETE on question used in published paper
    await expect(
      withTenantTransaction(collegeAId, async ({ query }) => {
        await query(`DELETE FROM question WHERE id = $1`, [Number(createdA.q1Id)]);
      })
    ).rejects.toThrow(/QUESTION_USED_IN_PUBLISHED_PAPER/);

    // Deactivating Q1 succeeds while preserving Q1 in the database and inside published Set A
    const deactQ1 = await asA(request(app.getHttpServer()).post(`${BASE}/questions/${createdA.q1Id}/deactivate`));
    expect(deactQ1.status).toBe(201);
    expect(deactQ1.body.is_active).toBe(false);

    // Inactive Q1 cannot be added to new draft sets, yet remains intact in published Set A
    const addInactiveToDraft = await asA(
      request(app.getHttpServer()).post(`${BASE}/paper-questions`).send({
        set_id: createdA.draftSetId,
        question_id: createdA.q1Id,
      })
    );
    expect(addInactiveToDraft.status).toBe(409);
    expect(addInactiveToDraft.body.code).toBe('QUESTION_INACTIVE');

    const checkPubSet = await asA(request(app.getHttpServer()).get(`${BASE}/paper-sets/${createdA.setAId}`));
    expect(checkPubSet.status).toBe(200);
    expect(checkPubSet.body.question_count).toBe(2);

    // Reactivate Q1
    const reactQ1 = await asA(request(app.getHttpServer()).post(`${BASE}/questions/${createdA.q1Id}/activate`));
    expect(reactQ1.status).toBe(201);
    expect(reactQ1.body.is_active).toBe(true);
  });

  // =========================================================================
  // 5. SUB-MODULES: INSTITUTE LOGIN URL & FORGOT PASSWORD
  // =========================================================================

  it('5. serves Institute Login URL and Forgot Password OTP credential recovery workflows end-to-end', async () => {
    // 5a. Institute Login URL workspace & custom portal settings
    const loginUrlGet = await asA(request(app.getHttpServer()).get(`${BASE}/institute-login-url`));
    expect(loginUrlGet.status).toBe(200);
    expect(loginUrlGet.body.primary_hostname).toBe(HOST_A);
    expect(loginUrlGet.body.urls.institute_login_url).toBe(`http://${HOST_A}/login`);
    expect(loginUrlGet.body.urls.question_bank_portal_url).toBe(`http://${HOST_A}/question-bank`);
    expect(loginUrlGet.body.bank_summary.total_questions).toBeGreaterThanOrEqual(2);
    expect(loginUrlGet.body.bank_summary.published_paper_sets).toBe(2);

    const loginUrlPut = await asA(
      request(app.getHttpServer()).put(`${BASE}/institute-login-url`).send({
        login_banner_title: 'QBAIA Paper Setter Sign-In',
        support_email: 'coe-support@qb-a.test',
      })
    );
    expect(loginUrlPut.status).toBe(200);
    expect(loginUrlPut.body.portal_settings.login_banner_title).toBe('QBAIA Paper Setter Sign-In');

    // 5b. Forgot Password workspace, policy update, wrong OTP check, valid OTP reset, and real login check
    const fpWorkspace = await asA(request(app.getHttpServer()).get(`${BASE}/forgot-password`));
    expect(fpWorkspace.status).toBe(200);
    expect(fpWorkspace.body.paper_setters.length).toBeGreaterThanOrEqual(1);
    expect(fpWorkspace.body.paper_setters[0].questions_authored).toBeGreaterThanOrEqual(2);

    await asA(
      request(app.getHttpServer()).put(`${BASE}/forgot-password/policy`).send({
        otp_expiry_minutes: 20,
        max_attempts: 4,
        revoke_active_sessions_on_reset: true,
      })
    );

    const initOtp = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/forgot-password/initiate`)
        .send({ identifier: 'setter@qb-a.test', channel: 'email' })
    );
    expect(initOtp.status).toBe(201);
    expect(initOtp.body.challenge_id).toBeDefined();
    expect(initOtp.body.dev_otp).toMatch(/^\d{6}$/);

    // Wrong OTP -> 400 INVALID_RESET_OTP
    const badOtp = await asA(
      request(app.getHttpServer()).post(`${BASE}/forgot-password/reset`).send({
        challenge_id: initOtp.body.challenge_id,
        identifier: 'setter@qb-a.test',
        otp: '000000',
        new_password: 'UpdatedSetter@2026',
      })
    );
    expect(badOtp.status).toBe(400);
    expect(badOtp.body.code).toBe('INVALID_RESET_OTP');

    // Valid OTP -> 201 password reset
    const goodReset = await asA(
      request(app.getHttpServer()).post(`${BASE}/forgot-password/reset`).send({
        challenge_id: initOtp.body.challenge_id,
        identifier: 'setter@qb-a.test',
        otp: initOtp.body.dev_otp,
        new_password: 'UpdatedSetter@2026',
      })
    );
    expect(goodReset.status).toBe(201);
    expect(goodReset.body.reset).toBe(true);

    // Replaying same OTP challenge -> 409 OTP_ALREADY_USED
    const replayReset = await asA(
      request(app.getHttpServer()).post(`${BASE}/forgot-password/reset`).send({
        challenge_id: initOtp.body.challenge_id,
        identifier: 'setter@qb-a.test',
        otp: initOtp.body.dev_otp,
        new_password: 'AnotherPassword@2026',
      })
    );
    expect(replayReset.status).toBe(409);
    expect(replayReset.body.code).toBe('OTP_ALREADY_USED');

    // Real login against /api/v1/auth/login with the newly reset password succeeds!
    const realLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('Host', HOST_A)
      .send({ email: 'setter@qb-a.test', password: 'UpdatedSetter@2026' });
    expect(realLogin.status).toBe(200);
    expect(realLogin.body.token).toBeDefined();
    facultyAToken = realLogin.body.token;
  });

  // =========================================================================
  // 6. IMPORTS (TEMPLATES + ERRORS + ROUND TRIPS), EXPORTS, WORKER PDF & AUDIT LOG
  // =========================================================================

  it('6. supports CSV templates, validation error CSVs, round-trip imports, filtered exports, editable document_template worker PDF & audit_log', async () => {
    // 6a. Question CSV template, mixed valid/invalid import, error CSV & filtered export
    const qTmpl = await asA(request(app.getHttpServer()).get(`${BASE}/questions/import/template`));
    expect(qTmpl.status).toBe(200);
    expect(qTmpl.text).toContain('course_code,unit_seq,co_code,pi_code,bloom_level,qtype,body');

    const qCsv = [
      'course_code,unit_seq,co_code,pi_code,bloom_level,qtype,body,options_json,answer_key_json,default_marks,difficulty,explanation,is_active',
      'CSE-201,1,CO1,1.1.1,3,one_word,"Name the balanced search tree invented by Adelson-Velsky and Landis.",,"{""text"":""AVL""}",2.00,1,"AVL trees maintain height balance <= 1.",true',
      'MISSING-COURSE,1,CO1,,2,one_word,"Invalid course row",,,2.00,1,"",true',
    ].join('\n');

    const qImp = await asA(request(app.getHttpServer()).post(`${BASE}/questions/import`).send({ csv: qCsv }));
    expect(qImp.status).toBe(201);
    expect(qImp.body.ok_rows).toBe(1);
    expect(qImp.body.error_rows).toBe(1);

    const qErrCsv = await asA(
      request(app.getHttpServer()).get(`${BASE}/import-jobs/${qImp.body.import_job_id}/errors`)
    );
    expect(qErrCsv.status).toBe(200);
    expect(qErrCsv.text).toContain('COURSE_NOT_FOUND');

    const qExp = await asA(
      request(app.getHttpServer()).get(`${BASE}/questions/export?qtype=one_word&course_id=${courseAId}`)
    );
    expect(qExp.status).toBe(200);
    expect(qExp.body.row_count).toBe(1);
    expect(qExp.body.csv).toContain('Adelson-Velsky');

    // 6b. Paper Sets CSV template, import, errors & export
    const psTmpl = await asA(request(app.getHttpServer()).get(`${BASE}/paper-sets/import/template`));
    expect(psTmpl.status).toBe(200);
    expect(psTmpl.text).toContain('paper_id,label');

    const psCsv = ['paper_id,label', `${createdA.paper2Id},B`, `${createdA.paper1Id},C`].join('\n');
    const psImp = await asA(request(app.getHttpServer()).post(`${BASE}/paper-sets/import`).send({ csv: psCsv }));
    expect(psImp.status).toBe(201);
    expect(psImp.body.ok_rows).toBe(1);
    expect(psImp.body.error_rows).toBe(1);

    const psErr = await asA(
      request(app.getHttpServer()).get(`${BASE}/import-jobs/${psImp.body.import_job_id}/errors`)
    );
    expect(psErr.text).toContain('PAPER_ALREADY_PUBLISHED');

    const psExp = await asA(
      request(app.getHttpServer()).get(`${BASE}/paper-sets/export?exam_status=published`)
    );
    expect(psExp.status).toBe(200);
    expect(psExp.body.row_count).toBe(2);

    // 6c. Paper Questions CSV template, import, errors & export
    const pqTmpl = await asA(request(app.getHttpServer()).get(`${BASE}/paper-questions/import/template`));
    expect(pqTmpl.status).toBe(200);
    expect(pqTmpl.text).toContain('set_id,question_id,seq,marks');

    const pqCsv = [
      'set_id,question_id,seq,marks',
      `${createdA.draftSetId},${createdA.q1Id},1,2.50`,
      `${createdA.setAId},${createdA.q1Id},1,2.50`,
    ].join('\n');
    const pqImp = await asA(request(app.getHttpServer()).post(`${BASE}/paper-questions/import`).send({ csv: pqCsv }));
    expect(pqImp.status).toBe(201);
    expect(pqImp.body.ok_rows).toBe(1);
    expect(pqImp.body.error_rows).toBe(1);

    const pqExp = await asA(
      request(app.getHttpServer()).get(`${BASE}/paper-questions/export?set_id=${createdA.setAId}`)
    );
    expect(pqExp.status).toBe(200);
    expect(pqExp.body.row_count).toBe(2);

    // 6d. Editable document_template & Worker PDF Rendering
    const customTmpl = await asA(
      request(app.getHttpServer()).post(`${BASE}/templates`).send({
        name: 'Custom Autonomous COE Question Paper Layout',
        orientation: 'portrait',
        header_html: '<header><h1>{{institute_name}} [COE QUESTION PAPER] — {{paper_title}}</h1></header>',
        body_html: '<main>{{blueprint_html}}{{questions_html}}</main>',
        footer_html: '<footer>Printed {{printed_timestamp}}</footer>',
        is_default: true,
      })
    );
    expect(customTmpl.status).toBe(201);

    const printRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/print`).send({
        print_type: 'paper_set',
        set_id: createdA.setAId,
        include_answer_key: true,
        include_obe_tags: true,
        template_id: customTmpl.body.id,
      })
    );
    expect(printRes.status).toBe(201);
    expect(printRes.body.rendered_html).toContain('[COE QUESTION PAPER]');
    expect(printRes.body.rendered_html).toContain('420x260px');

    const workerPdf = await renderDocumentTemplateToPdf({
      institutionId: collegeAId,
      exportJobId: printRes.body.export_job_id,
      templateId: printRes.body.template_id,
      reportCode: 'print_question_bank_paper_set',
      orientation: 'portrait',
      renderedHtml: printRes.body.rendered_html,
    });
    expect(workerPdf.status).toBe('done');
    expect(Buffer.from(workerPdf.pdfBase64, 'base64').toString('utf8')).toContain('%PDF-1.4');

    // Verify audit_log wrote mutating actions
    await withTenantTransaction(collegeAId, async ({ query }) => {
      const aud = await query(`SELECT COUNT(*)::int AS cnt FROM audit_log`);
      expect(aud.rows[0].cnt).toBeGreaterThan(0);
    });
  });

  // =========================================================================
  // 7. TWO-COLLEGE ROW-LEVEL SECURITY (RLS) ISOLATION
  // =========================================================================

  it('7. strictly isolates question, paper_set, paper_question, and all endpoints between College A and College B', async () => {
    // College A listing endpoints never include College B records
    const listQa = await asA(request(app.getHttpServer()).get(`${BASE}/questions`));
    expect(listQa.body.data.some((q: any) => q.id === createdB.questionId)).toBe(false);

    const listPsA = await asA(request(app.getHttpServer()).get(`${BASE}/paper-sets`));
    expect(listPsA.body.data.some((s: any) => s.id === createdB.setId)).toBe(false);

    const listPqA = await asA(request(app.getHttpServer()).get(`${BASE}/paper-questions`));
    expect(listPqA.body.data.some((pq: any) => pq.set_id === createdB.setId)).toBe(false);

    // Cross-tenant GET / PUT / DELETE / POST targeting College B IDs from College A -> 404
    expect((await asA(request(app.getHttpServer()).get(`${BASE}/questions/${createdB.questionId}`))).status).toBe(404);
    expect(
      (
        await asA(
          request(app.getHttpServer()).put(`${BASE}/questions/${createdB.questionId}`).send({
            course_id: courseAId,
            qtype: 'one_word',
            body: 'Cross-tenant overwrite attempt',
          })
        )
      ).status
    ).toBe(404);
    expect((await asA(request(app.getHttpServer()).delete(`${BASE}/questions/${createdB.questionId}`))).status).toBe(
      404
    );

    expect((await asA(request(app.getHttpServer()).get(`${BASE}/paper-sets/${createdB.setId}`))).status).toBe(404);
    expect((await asA(request(app.getHttpServer()).delete(`${BASE}/paper-sets/${createdB.setId}`))).status).toBe(404);

    expect(
      (
        await asA(
          request(app.getHttpServer()).get(`${BASE}/paper-questions/${createdB.setId}/${createdB.questionId}`)
        )
      ).status
    ).toBe(404);
    expect(
      (
        await asA(
          request(app.getHttpServer()).delete(`${BASE}/paper-questions/${createdB.setId}/${createdB.questionId}`)
        )
      ).status
    ).toBe(404);

    // Forgot-password initiate for College B user from College A host -> 404 USER_NOT_FOUND
    const crossFp = await asA(
      request(app.getHttpServer()).post(`${BASE}/forgot-password/initiate`).send({ identifier: 'admin@qb-b.test' })
    );
    expect(crossFp.status).toBe(404);

    // College B still sees its own records intact
    const bOwnQ = await asB(request(app.getHttpServer()).get(`${BASE}/questions/${createdB.questionId}`));
    expect(bOwnQ.status).toBe(200);
    expect(bOwnQ.body.body).toContain('College B confidential');

    // Direct PostgreSQL app_tenant RLS leak check across all 3 module-owned tables
    const rlsTables = ['question', 'paper_set', 'paper_question'];
    await withTenantTransaction(collegeAId, async ({ query }) => {
      for (const tbl of rlsTables) {
        const leak = await query(`SELECT COUNT(*)::int AS cnt FROM ${tbl} WHERE institution_id = $1`, [collegeBId]);
        expect(leak.rows[0].cnt, `RLS leak detected on table ${tbl}`).toBe(0);
      }
    });
  });
});
