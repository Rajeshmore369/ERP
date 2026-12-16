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
const BASE = '/api/v1/rubrics';
const HOST_A = 'rubrics-a.test';
const HOST_B = 'rubrics-b.test';

async function cleanupRubricsColleges(query: any) {
  const insts = await query("SELECT id FROM institution WHERE code IN ('test_rub_a', 'test_rub_b')");
  const ids = insts.rows.map((r: any) => r.id);
  if (ids.length === 0) return;
  const del = (sql: string) => query(sql, [ids]);

  await del('DELETE FROM audit_log WHERE institution_id = ANY($1)');
  await del('DELETE FROM user_screen_preference WHERE institution_id = ANY($1)');
  await del('DELETE FROM module_setting WHERE institution_id = ANY($1)');
  await del('DELETE FROM rubric_score WHERE institution_id = ANY($1)');
  await del('DELETE FROM student_work_member WHERE institution_id = ANY($1)');
  await del('DELETE FROM student_work WHERE institution_id = ANY($1)');
  await del('DELETE FROM rubric_criterion WHERE institution_id = ANY($1)');
  await del('DELETE FROM rubric_level WHERE institution_id = ANY($1)');
  await del('DELETE FROM rubric WHERE institution_id = ANY($1)');
  await del('DELETE FROM performance_indicator WHERE institution_id = ANY($1)');
  await del('DELETE FROM competency WHERE institution_id = ANY($1)');
  await del('DELETE FROM program_outcome WHERE institution_id = ANY($1)');
  await del('DELETE FROM student_enrollment WHERE institution_id = ANY($1)');
  await del('DELETE FROM course_offering WHERE institution_id = ANY($1)');
  await del('DELETE FROM course WHERE institution_id = ANY($1)');
  await del('DELETE FROM section WHERE institution_id = ANY($1)');
  await del('DELETE FROM batch WHERE institution_id = ANY($1)');
  await del('DELETE FROM term WHERE institution_id = ANY($1)');
  await del('DELETE FROM import_job WHERE institution_id = ANY($1)');
  await del('DELETE FROM export_job WHERE institution_id = ANY($1)');
  await del('DELETE FROM document_template WHERE institution_id = ANY($1)');
  await del('DELETE FROM stored_file WHERE institution_id = ANY($1)');
  await del('DELETE FROM lookup_value WHERE institution_id = ANY($1)');
  await del('DELETE FROM student WHERE institution_id = ANY($1)');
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

describe('Prompt 27: Rubrics and projects (rubrics) Module Suite', () => {
  let app: INestApplication;

  let collegeAId: string;
  let collegeBId: string;

  let deptAId: string;
  let progAId: string;
  let offeringAId: string;
  let facEmpAId: string;
  let pi1AId: string;
  let pi2AId: string;
  let student1AId: string;
  let student2AId: string;
  let student3UnenrolledAId: string;

  let adminAToken: string;
  let facultyAToken: string;
  let studentAToken: string;
  let restrictedAToken: string;
  let adminBToken: string;

  const createdA: Record<string, string> = {};
  const createdB: Record<string, string> = {};

  const asA = (req: request.Test, token = adminAToken) =>
    req.set('Host', HOST_A).set('Authorization', `Bearer ${token}`);

  beforeAll(async () => {
    const pwHash = await bcrypt.hash('Password@123', 10);
    let adminAUserId = '';
    let facAUserId = '';
    let stuAUserId = '';
    let restrictedAUserId = '';
    let adminBUserId = '';

    await withPlatformTransaction(async ({ query }) => {
      await cleanupRubricsColleges(query);

      // ----------------- COLLEGE A (starts with rubrics OFF by default) -----------------
      const instA = await query(
        `INSERT INTO institution (code, name, type, status)
         VALUES ('test_rub_a', 'Rubrics Autonomous Institute A', 'autonomous_college', 'active')
         RETURNING id`
      );
      collegeAId = String(instA.rows[0].id);

      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeAId,
        HOST_A,
      ]);

      await query(
        `INSERT INTO institution_profile (institution_id, short_name, institute_code, email)
         VALUES ($1, 'RAIA', 'AISHE-C-97001', 'info@rubrics-a.test')`,
        [collegeAId]
      );

      const ayA = await query(
        `INSERT INTO academic_year (institution_id, label, starts_on, ends_on, is_current)
         VALUES ($1, '2026-27', '2026-06-01', '2027-05-31', true) RETURNING id`,
        [collegeAId]
      );
      const tA = await query(
        `INSERT INTO term (institution_id, academic_year_id, name, seq, starts_on, ends_on)
         VALUES ($1, $2, 'Semester 7', 7, '2026-07-01', '2026-11-30') RETURNING id`,
        [collegeAId, ayA.rows[0].id]
      );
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
         VALUES ($1, $2, 2023, 2027) RETURNING id`,
        [collegeAId, progAId]
      );
      const secA = await query(
        `INSERT INTO section (institution_id, batch_id, term_id, name)
         VALUES ($1, $2, $3, 'Division A') RETURNING id`,
        [collegeAId, bA.rows[0].id, tA.rows[0].id]
      );
      const cA = await query(
        `INSERT INTO course (institution_id, department_id, code, title, course_type, course_kind, credits)
         VALUES ($1, $2, 'CSE-701', 'Major Project Phase I & Capstone Engineering', 'practical', 'project', 6.0) RETURNING id`,
        [collegeAId, deptAId]
      );
      const offA = await query(
        `INSERT INTO course_offering (institution_id, course_id, term_id, section_id, status)
         VALUES ($1, $2, $3, $4, 'running') RETURNING id`,
        [collegeAId, cA.rows[0].id, tA.rows[0].id, secA.rows[0].id]
      );
      offeringAId = String(offA.rows[0].id);

      // Seed PO, Competency & Performance Indicators in College A for "Select from Performance Indicator"
      const poA = await query(
        `INSERT INTO program_outcome (institution_id, program_id, code, kind, statement)
         VALUES ($1, $2, 'PO3', 'PO', 'Design/development of solutions for complex engineering problems.') RETURNING id`,
        [collegeAId, progAId]
      );
      const compA = await query(
        `INSERT INTO competency (institution_id, po_id, code, statement)
         VALUES ($1, $2, 'CL3.1', 'Ability to formulate system architecture under societal and safety constraints.') RETURNING id`,
        [collegeAId, poA.rows[0].id]
      );
      const pi1 = await query(
        `INSERT INTO performance_indicator (institution_id, po_id, competency_id, code, statement)
         VALUES ($1, $2, $3, '3.1.1', 'Translate stakeholder requirements into verifiable engineering specifications.') RETURNING id`,
        [collegeAId, poA.rows[0].id, compA.rows[0].id]
      );
      pi1AId = String(pi1.rows[0].id);

      const pi2 = await query(
        `INSERT INTO performance_indicator (institution_id, po_id, competency_id, code, statement)
         VALUES ($1, $2, $3, '3.1.2', 'Evaluate alternative architectural trade-offs with quantitative benchmarks.') RETURNING id`,
        [collegeAId, poA.rows[0].id, compA.rows[0].id]
      );
      pi2AId = String(pi2.rows[0].id);

      // Persons, Employee, Students & Users in College A
      const pAdmin = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Vikram', 'DeanA', 'admin@rubrics-a.test') RETURNING id`,
        [collegeAId]
      );
      const pFac = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Ananya', 'GuideA', 'faculty@rubrics-a.test') RETURNING id`,
        [collegeAId]
      );
      const pStu1 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Rohan', 'Kulkarni', 'rohan@rubrics-a.test') RETURNING id`,
        [collegeAId]
      );
      const pStu2 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Sneha', 'Iyer', 'sneha@rubrics-a.test') RETURNING id`,
        [collegeAId]
      );
      const pStu3 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Kabir', 'Verma', 'kabir@rubrics-a.test') RETURNING id`,
        [collegeAId]
      );
      const pRest = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Suresh', 'Warden', 'warden@rubrics-a.test') RETURNING id`,
        [collegeAId]
      );

      const empFac = await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type)
         VALUES ($1, $2, 'FAC-RUB-01', $3, 'Professor', 'teaching') RETURNING id`,
        [collegeAId, pFac.rows[0].id, deptAId]
      );
      facEmpAId = String(empFac.rows[0].id);

      const st1 = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, roll_no, erp_id, prn, status)
         VALUES ($1, $2, 'ADM-RUB-001', 'CSE-01', 'ERP-RUB-101', 'PRN2026RUB001', 'active') RETURNING id`,
        [collegeAId, pStu1.rows[0].id]
      );
      student1AId = String(st1.rows[0].id);

      const st2 = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, roll_no, erp_id, prn, status)
         VALUES ($1, $2, 'ADM-RUB-002', 'CSE-02', 'ERP-RUB-102', 'PRN2026RUB002', 'active') RETURNING id`,
        [collegeAId, pStu2.rows[0].id]
      );
      student2AId = String(st2.rows[0].id);

      const st3 = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, roll_no, erp_id, prn, status)
         VALUES ($1, $2, 'ADM-RUB-003', 'CSE-03', 'ERP-RUB-103', 'PRN2026RUB003', 'active') RETURNING id`,
        [collegeAId, pStu3.rows[0].id]
      );
      student3UnenrolledAId = String(st3.rows[0].id);

      await query(
        `INSERT INTO student_enrollment (institution_id, student_id, section_id, roll_no, status)
         VALUES ($1, $2, $3, 'CSE-01', 'active'), ($1, $4, $3, 'CSE-02', 'active')`,
        [collegeAId, student1AId, secA.rows[0].id, student2AId]
      );

      const uAdmin = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin_rub_a', $3, 'active') RETURNING id`,
        [collegeAId, pAdmin.rows[0].id, pwHash]
      );
      adminAUserId = String(uAdmin.rows[0].id);

      const uFac = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'fac_rub_a', $3, 'active') RETURNING id`,
        [collegeAId, pFac.rows[0].id, pwHash]
      );
      facAUserId = String(uFac.rows[0].id);

      const uStu = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'stu_rub_a', $3, 'active') RETURNING id`,
        [collegeAId, pStu1.rows[0].id, pwHash]
      );
      stuAUserId = String(uStu.rows[0].id);

      const uRest = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'warden_rub_a', $3, 'active') RETURNING id`,
        [collegeAId, pRest.rows[0].id, pwHash]
      );
      restrictedAUserId = String(uRest.rows[0].id);

      const rAdmin = await query(
        `INSERT INTO role (institution_id, code, name) VALUES ($1, 'college_admin', 'College admin') RETURNING id`,
        [collegeAId]
      );
      const rFac = await query(
        `INSERT INTO role (institution_id, code, name) VALUES ($1, 'faculty', 'Faculty') RETURNING id`,
        [collegeAId]
      );
      const rStu = await query(
        `INSERT INTO role (institution_id, code, name) VALUES ($1, 'student', 'Student') RETURNING id`,
        [collegeAId]
      );
      const rRest = await query(
        `INSERT INTO role (institution_id, code, name) VALUES ($1, 'warden', 'Warden') RETURNING id`,
        [collegeAId]
      );

      await query(
        `INSERT INTO user_role (institution_id, user_id, role_id, scope_type)
         VALUES ($1, $2, $3, 'institution'), ($1, $4, $5, 'institution'), ($1, $6, $7, 'self'), ($1, $8, $9, 'institution')`,
        [
          collegeAId,
          adminAUserId,
          rAdmin.rows[0].id,
          facAUserId,
          rFac.rows[0].id,
          stuAUserId,
          rStu.rows[0].id,
          restrictedAUserId,
          rRest.rows[0].id,
        ]
      );

      await query(
        `INSERT INTO role_permission (institution_id, role_id, permission_id)
         SELECT $1, $2, id FROM permission WHERE code LIKE 'rubrics.%'`,
        [collegeAId, rAdmin.rows[0].id]
      );
      await query(
        `INSERT INTO role_permission (institution_id, role_id, permission_id)
         SELECT $1, $2, id FROM permission WHERE code LIKE 'rubrics.%' AND code <> 'rubrics.settings.configure'`,
        [collegeAId, rFac.rows[0].id]
      );
      await query(
        `INSERT INTO role_permission (institution_id, role_id, permission_id)
         SELECT $1, $2, id FROM permission WHERE code LIKE 'rubrics.%.view'`,
        [collegeAId, rStu.rows[0].id]
      );

      // ----------------- COLLEGE B (populated across all 6 module-owned tables for RLS isolation) -----------------
      const instB = await query(
        `INSERT INTO institution (code, name, type, status)
         VALUES ('test_rub_b', 'Rubrics Affiliated College B', 'affiliated_college', 'active')
         RETURNING id`
      );
      collegeBId = String(instB.rows[0].id);

      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeBId,
        HOST_B,
      ]);
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'rubrics', true)`,
        [collegeBId]
      );

      const dB = await query(
        `INSERT INTO department (institution_id, code, name)
         VALUES ($1, 'IT', 'Information Technology') RETURNING id`,
        [collegeBId]
      );
      const pGuideB = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Neha', 'GuideB', 'guide@rubrics-b.test') RETURNING id`,
        [collegeBId]
      );
      const empB = await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type)
         VALUES ($1, $2, 'FAC-B-01', $3, 'Assistant Professor', 'teaching') RETURNING id`,
        [collegeBId, pGuideB.rows[0].id, dB.rows[0].id]
      );
      const pStuB = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Dev', 'PatelB', 'dev@rubrics-b.test') RETURNING id`,
        [collegeBId]
      );
      const stB = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, roll_no, status)
         VALUES ($1, $2, 'ADM-B-001', 'IT-01', 'active') RETURNING id`,
        [collegeBId, pStuB.rows[0].id]
      );
      createdB.studentId = String(stB.rows[0].id);

      const ptB = await query(
        `INSERT INTO lookup_value (institution_id, list_code, code, label, sort_order, is_active)
         VALUES ($1, 'project_type', 'capstone_b', 'College B Exclusive Capstone', 1, true) RETURNING id`,
        [collegeBId]
      );
      createdB.projectTypeId = String(ptB.rows[0].id);

      const rubB = await query(
        `INSERT INTO rubric (institution_id, code, title, applies_to)
         VALUES ($1, 'RUB-B-SECRET', 'College B Confidential Capstone Evaluation Rubric', 'project') RETURNING id`,
        [collegeBId]
      );
      createdB.rubricId = String(rubB.rows[0].id);

      const lvlB = await query(
        `INSERT INTO rubric_level (institution_id, rubric_id, name, score, seq)
         VALUES ($1, $2, 'Mastery', 5.00, 1) RETURNING id`,
        [collegeBId, rubB.rows[0].id]
      );
      createdB.levelId = String(lvlB.rows[0].id);

      const critB = await query(
        `INSERT INTO rubric_criterion (institution_id, rubric_id, pi_id, title, scale)
         VALUES ($1, $2, NULL, 'College B Secret Design Criterion', '[{"seq":1,"score":5,"label":"Mastery","desc":"Top score"}]'::jsonb) RETURNING id`,
        [collegeBId, rubB.rows[0].id]
      );
      createdB.criterionId = String(critB.rows[0].id);

      const workB = await query(
        `INSERT INTO student_work (institution_id, kind, title, guide_id, project_type_id, rubric_weightage)
         VALUES ($1, 'project', 'College B Confidential Blockchain Voting Project', $2, $3, $4::jsonb) RETURNING id`,
        [
          collegeBId,
          empB.rows[0].id,
          ptB.rows[0].id,
          JSON.stringify({ rubrics: [{ rubric_id: createdB.rubricId, weight_pct: 100 }] }),
        ]
      );
      createdB.workId = String(workB.rows[0].id);

      await query(
        `INSERT INTO student_work_member (institution_id, work_id, student_id)
         VALUES ($1, $2, $3)`,
        [collegeBId, workB.rows[0].id, stB.rows[0].id]
      );

      await query(
        `INSERT INTO rubric_score (institution_id, work_id, student_id, criterion_id, score, assessor_id)
         VALUES ($1, $2, $3, $4, 5, $5)`,
        [collegeBId, workB.rows[0].id, stB.rows[0].id, critB.rows[0].id, empB.rows[0].id]
      );

      const pAdminB = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Meera', 'AdminB', 'admin@rubrics-b.test') RETURNING id`,
        [collegeBId]
      );
      const uAdminB = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin_rub_b', $3, 'active') RETURNING id`,
        [collegeBId, pAdminB.rows[0].id, pwHash]
      );
      adminBUserId = String(uAdminB.rows[0].id);
    });

    const allRubricPerms = await withPlatformTransaction(async ({ query }) => {
      const r = await query(`SELECT code FROM permission WHERE code LIKE 'rubrics.%'`);
      return r.rows.map((x: any) => x.code as string);
    });
    const facPerms = allRubricPerms.filter((c) => c !== 'rubrics.settings.configure');
    const stuPerms = allRubricPerms.filter((c) => c.endsWith('.view'));

    const sign = (userId: string, institutionId: string, roles: string[], permissions: string[]) =>
      jwt.sign({ userId, institutionId, roles, permissions }, JWT_SECRET, { expiresIn: '1h' });

    adminAToken = sign(adminAUserId, collegeAId, ['College admin'], allRubricPerms);
    facultyAToken = sign(facAUserId, collegeAId, ['Faculty'], facPerms);
    studentAToken = sign(stuAUserId, collegeAId, ['Student'], stuPerms);
    restrictedAToken = sign(restrictedAUserId, collegeAId, ['Warden'], ['institute_settings.institution_profile.view']);
    adminBToken = sign(adminBUserId, collegeBId, ['College admin'], allRubricPerms);

    app = await NestFactory.create(AppModule, { logger: false });
    app.setGlobalPrefix('api/v1');
    app.use(cookieParser());
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  }, 60000);

  afterAll(async () => {
    if (app) await app.close();
    await withPlatformTransaction(async ({ query }) => {
      await cleanupRubricsColleges(query);
    });
    await closePools();
  });

  // =========================================================================
  // 1. MODULE SWITCH & NAVIGATION VISIBILITY
  // =========================================================================

  it('hides rubrics from navigation and returns 403 MODULE_DISABLED when module is off', async () => {
    const navOff = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    expect(navOff.status).toBe(200);
    const codesOff = (navOff.body.suites || []).flatMap((s: any) => s.modules.map((m: any) => m.code));
    expect(codesOff).not.toContain('rubrics');

    const endpoints = [
      `${BASE}/overview`,
      `${BASE}/rubrics`,
      `${BASE}/projects`,
      `${BASE}/reports/project-list`,
    ];
    for (const ep of endpoints) {
      const res = await asA(request(app.getHttpServer()).get(ep));
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('MODULE_DISABLED');
    }
  });

  it('exposes rubrics in navigation once switched on for College A', async () => {
    await withPlatformTransaction(async ({ query }) => {
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'rubrics', true)
         ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
        [collegeAId]
      );
    });

    const navOn = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    expect(navOn.status).toBe(200);
    const codesOn = (navOn.body.suites || []).flatMap((s: any) => s.modules.map((m: any) => m.code));
    expect(codesOn).toContain('rubrics');
  });

  // =========================================================================
  // 2. ROLE PERMISSION ENFORCEMENT
  // =========================================================================

  it('enforces permissions across Restricted, Student, Faculty, and Admin roles', async () => {
    // Restricted user lacks module access
    const restRes = await asA(request(app.getHttpServer()).get(`${BASE}/overview`), restrictedAToken);
    expect(restRes.status).toBe(403);
    expect(restRes.body.code).toBe('MODULE_ACCESS_DENIED');

    // Student can view overview & rubrics, but cannot create rubrics or export
    const stuView = await asA(request(app.getHttpServer()).get(`${BASE}/overview`), studentAToken);
    expect(stuView.status).toBe(200);

    const stuCreate = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/rubrics`)
        .send({ code: 'RUB-STU-DENY', title: 'Forbidden Student Rubric', applies_to: 'project' }),
      studentAToken
    );
    expect(stuCreate.status).toBe(403);
    expect(stuCreate.body.code).toBe('PERMISSION_DENIED');

    // Faculty cannot configure module settings or create project type master options
    const facConfig = await asA(
      request(app.getHttpServer())
        .put(`${BASE}/settings`)
        .send({ default_scale_levels: 5 }),
      facultyAToken
    );
    expect(facConfig.status).toBe(403);
    expect(facConfig.body.code).toBe('PERMISSION_DENIED');

    const facAddType = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/project-types`)
        .send({ label: 'Faculty Unauthorized Type' }),
      facultyAToken
    );
    expect(facAddType.status).toBe(403);
    expect(facAddType.body.code).toBe('PERMISSION_DENIED');

    // Admin succeeds on settings configuration
    const admConfig = await asA(
      request(app.getHttpServer())
        .put(`${BASE}/settings`)
        .send({ enforce_weightage_100_pct: true, default_scale_levels: 4, full_content_print_no_truncate: true })
    );
    expect(admConfig.status).toBe(200);
    expect(admConfig.body.max_rubric_title_chars).toBe(500);
  });

  // =========================================================================
  // 3. RUBRICS MANAGEMENT, 500-CHAR TITLE LIMIT, LEVELS, CUSTOM & PI CRITERIA
  // =========================================================================

  it('enforces the 500-character limit for Rubric Title at both API and PostgreSQL layers', async () => {
    const title490 =
      'Comprehensive Capstone Project Engineering Design, Algorithmic Complexity Verification, Hardware-Software Co-Simulation & Continuous Viva Assessment Rubric — ' +
      'X'.repeat(332);
    expect(title490.length).toBe(490);

    const okRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/rubrics`).send({
        code: 'RUB-LONG-490',
        title: title490,
        applies_to: 'project',
      }),
      facultyAToken
    );
    expect(okRes.status).toBe(201);
    expect(okRes.body.title).toBe(title490);
    expect(okRes.body.title_length).toBe(490);
    expect(okRes.body.levels_count).toBe(4);
    createdA.rubric1Id = okRes.body.id;

    // 501 characters must fail with 400 RUBRIC_TITLE_TOO_LONG
    const title501 = 'T'.repeat(501);
    const tooLongRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/rubrics`).send({
        code: 'RUB-TOO-LONG',
        title: title501,
        applies_to: 'project',
      })
    );
    expect(tooLongRes.status).toBe(400);
    expect(tooLongRes.body.code).toBe('RUBRIC_TITLE_TOO_LONG');

    // PostgreSQL trigger defense-in-depth check
    await expect(
      withTenantTransaction(collegeAId, async ({ query }) => {
        await query(
          `INSERT INTO rubric (code, title, applies_to) VALUES ('RUB-SQL-505', $1, 'project')`,
          ['Z'.repeat(505)]
        );
      })
    ).rejects.toThrow(/RUBRIC_TITLE_TOO_LONG/);
  });

  it('supports Edit Rubrics, Add Rubric Level and Category, Add Custom Category, Select from Performance Indicator, and Update Rubrics', async () => {
    // Edit rubric metadata
    const editRes = await asA(
      request(app.getHttpServer())
        .put(`${BASE}/rubrics/${createdA.rubric1Id}`)
        .send({
          code: 'RUB-CAP-A1',
          title:
            'Capstone Project Architecture, Experimental Benchmarking & Continuous Assessment Rubric — ' +
            'FullTitleCheck'.repeat(25),
          applies_to: 'project',
        }),
      facultyAToken
    );
    expect(editRes.status).toBe(200);
    expect(editRes.body.code).toBe('RUB-CAP-A1');

    // Add Rubric Level and Category atomically
    const addBothRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/rubrics/${createdA.rubric1Id}/levels-and-categories`)
        .send({
          level: { name: 'Distinguished', score: 5, seq: 0 },
          category: {
            title: 'Engineering Ethics, Reproducibility & Open-Source Hygiene (Custom Category)',
            scale: [
              {
                seq: 0,
                score: 5,
                label: 'Distinguished',
                desc: 'Publishes reproducible artifact bundle with complete license audit, zero secret leaks, and deterministic benchmark scripts.',
              },
            ],
          },
        }),
      facultyAToken
    );
    expect(addBothRes.status).toBe(201);
    expect(addBothRes.body.levels_count).toBe(5);
    expect(addBothRes.body.custom_criteria_count).toBe(1);

    // Add Custom Category via dedicated endpoint
    const customCatRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/criteria/custom`)
        .send({
          rubric_id: createdA.rubric1Id,
          title: 'Team Collaboration, Sprint Governance & Documentation Quality',
        }),
      facultyAToken
    );
    expect(customCatRes.status).toBe(201);
    expect(customCatRes.body.category_type).toBe('custom');
    expect(customCatRes.body.pi_id).toBeNull();
    createdA.customCritId = customCatRes.body.id;

    // Browse Performance Indicators & Select from Performance Indicator
    const piList = await asA(
      request(app.getHttpServer()).get(`${BASE}/performance-indicators?program_id=${progAId}`),
      facultyAToken
    );
    expect(piList.status).toBe(200);
    expect(piList.body.total).toBe(2);

    const fromPiRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/criteria/from-pi`)
        .send({
          rubric_id: createdA.rubric1Id,
          pi_ids: [pi1AId, pi2AId],
        }),
      facultyAToken
    );
    expect(fromPiRes.status).toBe(201);
    expect(fromPiRes.body.added_count).toBe(2);
    expect(fromPiRes.body.rubric.pi_criteria_count).toBe(2);
    expect(fromPiRes.body.rubric.criteria_count).toBe(4);

    // Atomic Update Rubrics (/full) normalizing to 4 clean levels (4,3,2,1) while keeping all 4 criteria
    const curRub = fromPiRes.body.rubric;
    const fullUpdateRes = await asA(
      request(app.getHttpServer())
        .put(`${BASE}/rubrics/${createdA.rubric1Id}/full`)
        .send({
          levels: [
            { name: 'Exemplary', score: 4, seq: 1 },
            { name: 'Proficient', score: 3, seq: 2 },
            { name: 'Developing', score: 2, seq: 3 },
            { name: 'Beginning', score: 1, seq: 4 },
          ],
          criteria: curRub.criteria.map((c: any) => ({
            id: c.id,
            pi_id: c.pi_id,
            title: c.title,
            scale: [
              {
                seq: 1,
                score: 4,
                label: 'Exemplary',
                desc: `UNTRUNCATED_EXEMPLARY_DESCRIPTOR_${c.id}: Demonstrates exhaustive analytical mastery across all edge cases, benchmarks, and formal verification criteria.`,
              },
              {
                seq: 2,
                score: 3,
                label: 'Proficient',
                desc: `Proficient execution for criterion ${c.id} with solid verification.`,
              },
              {
                seq: 3,
                score: 2,
                label: 'Developing',
                desc: `Developing partial implementation for criterion ${c.id}.`,
              },
              {
                seq: 4,
                score: 1,
                label: 'Beginning',
                desc: `Beginning baseline attempt for criterion ${c.id}.`,
              },
            ],
          })),
        }),
      facultyAToken
    );
    expect(fullUpdateRes.status).toBe(200);
    expect(fullUpdateRes.body.levels_count).toBe(4);
    expect(fullUpdateRes.body.max_level_score).toBe('4.00');
    expect(fullUpdateRes.body.max_total_score).toBe('16.00');
    createdA.rub1CritIds = JSON.stringify(fullUpdateRes.body.criteria.map((c: any) => c.id));

    // Create a second Seminar Rubric (max level score = 5, 2 criteria -> max 10) for multi-rubric weightage tests
    const rub2Res = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/rubrics`)
        .send({
          code: 'RUB-VIVA-A2',
          title: 'Final Viva Voce & Live Demonstration Rubric',
          applies_to: 'seminar',
          levels: [
            { name: 'Outstanding', score: 5, seq: 1 },
            { name: 'Good', score: 3, seq: 2 },
            { name: 'Needs Work', score: 1, seq: 3 },
          ],
          criteria: [
            { title: 'Oral Defence & Technical Depth', pi_id: pi1AId },
            { title: 'Live System Demo & Reliability', pi_id: null },
          ],
        }),
      facultyAToken
    );
    expect(rub2Res.status).toBe(201);
    createdA.rubric2Id = rub2Res.body.id;
    createdA.rub2CritIds = JSON.stringify(rub2Res.body.criteria.map((c: any) => c.id));

    // Create and delete a temporary unused rubric ("Delete Rubric")
    const tempRub = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/rubrics`)
        .send({ code: 'RUB-TEMP-DEL', title: 'Temporary Deletable Rubric', applies_to: 'assignment' })
    );
    expect(tempRub.status).toBe(201);
    const delTemp = await asA(request(app.getHttpServer()).delete(`${BASE}/rubrics/${tempRub.body.id}`));
    expect(delTemp.status).toBe(200);
    expect(delTemp.body.deleted).toBe(true);
  });

  // =========================================================================
  // 4. FULL CONTENT PRINT OUTPUT FIX & WORKER PDF RENDERING
  // =========================================================================

  it('prints Full Content Rubric Output via editable document_template without truncating long titles or descriptors', async () => {
    const tmplRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/templates`).send({
        name: 'Custom College A Full-Content Rubric Print Template',
        kind: 'course_file',
        orientation: 'landscape',
        header_html: '<header><h1>{{institute_name}} — {{report_title}}</h1><p>{{report_meta}}</p></header>',
        body_html: '<main>{{summary_html}}{{content_html}}</main>',
        footer_html: '<footer>Printed {{printed_timestamp}}</footer>',
        is_default: true,
      })
    );
    expect(tmplRes.status).toBe(201);
    createdA.templateId = tmplRes.body.id;

    const printRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/print`).send({
        print_type: 'rubric_full',
        rubric_id: createdA.rubric1Id,
        template_id: createdA.templateId,
      })
    );
    expect(printRes.status).toBe(201);
    expect(printRes.body.template_id).toBe(createdA.templateId);

    const critIds: string[] = JSON.parse(createdA.rub1CritIds);
    // Verify rendered_html contains the complete long title, PI statements, and every untruncated descriptor
    expect(printRes.body.rendered_html).toContain('FullTitleCheck'.repeat(25));
    expect(printRes.body.rendered_html).toContain('Translate stakeholder requirements into verifiable engineering specifications.');
    for (const cid of critIds) {
      expect(printRes.body.rendered_html).toContain(`UNTRUNCATED_EXEMPLARY_DESCRIPTOR_${cid}`);
    }

    // Verify worker renders the HTML into a valid %PDF-1.4 document preserving full content
    const workerPdf = await renderDocumentTemplateToPdf({
      institutionId: collegeAId,
      exportJobId: printRes.body.export_job_id,
      templateId: printRes.body.template_id,
      reportCode: 'print_rubrics_rubric_full',
      orientation: printRes.body.orientation,
      renderedHtml: printRes.body.rendered_html,
    });
    expect(workerPdf.status).toBe('done');
    const pdfText = Buffer.from(workerPdf.pdfBase64, 'base64').toString('utf8');
    expect(pdfText.startsWith('%PDF-1.4')).toBe(true);
    expect(pdfText).toContain(`UNTRUNCATED_EXEMPLARY_DESCRIPTOR_${critIds[critIds.length - 1]}`);
  });

  // =========================================================================
  // 5. NEW PROJECT TYPE OPTIONS, PROJECTS, ATTENDEES, TYPE/WEIGHTAGE & EVALUATION
  // =========================================================================

  it('manages New Project Type Options, Project Details Dashboard, Attendees, Rubrics, Weightages, and Student Evaluations', async () => {
    // List default seeded project types + add custom new project type option
    const defaultTypes = await asA(request(app.getHttpServer()).get(`${BASE}/project-types`));
    expect(defaultTypes.status).toBe(200);
    expect(defaultTypes.body.total).toBeGreaterThanOrEqual(10);

    const newPt = await asA(
      request(app.getHttpServer()).post(`${BASE}/project-types`).send({
        code: 'ai_social_innovation',
        label: 'AI for Social Good & Public Digital Infrastructure Project',
        default_kind: 'project',
        is_active: true,
      })
    );
    expect(newPt.status).toBe(201);
    createdA.projectTypeId = newPt.body.id;

    // Add Project
    const createProj = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/projects`)
        .send({
          kind: 'project',
          title: 'Edge-Native Crop Disease Diagnostic & Advisory Mesh',
          offering_id: offeringAId,
          guide_id: facEmpAId,
          organisation: 'KrishiTech Labs',
          from_date: '2026-07-10',
          to_date: '2026-11-25',
          project_type_id: createdA.projectTypeId,
          student_ids: [student1AId],
        }),
      facultyAToken
    );
    expect(createProj.status).toBe(201);
    expect(createProj.body.from_date_display).toBe('10/07/2026');
    expect(createProj.body.attendees.length).toBe(1);
    createdA.workId = createProj.body.id;

    // Update Basic Details
    const basicUpd = await asA(
      request(app.getHttpServer())
        .put(`${BASE}/projects/${createdA.workId}/basic-details`)
        .send({
          kind: 'project',
          title: 'Edge-Native Multilingual Crop Disease Diagnostic & Advisory Mesh',
          offering_id: offeringAId,
          guide_id: facEmpAId,
          organisation: 'KrishiTech Open Innovation Lab',
          from_date: '2026-07-12',
          to_date: '2026-11-28',
        }),
      facultyAToken
    );
    expect(basicUpd.status).toBe(200);
    expect(basicUpd.body.from_date_display).toBe('12/07/2026');

    // Manage Attendees: search eligible students and add student2AId
    const eligRes = await asA(
      request(app.getHttpServer()).get(`${BASE}/projects/${createdA.workId}/eligible-students?search=ADM-RUB`),
      facultyAToken
    );
    expect(eligRes.status).toBe(200);
    expect(eligRes.body.total).toBeGreaterThanOrEqual(2);

    const addMem = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/projects/${createdA.workId}/members`)
        .send({ student_ids: [student2AId] }),
      facultyAToken
    );
    expect(addMem.status).toBe(201);
    expect(addMem.body.attendees.length).toBe(2);

    // Manage Rubric: attach both rubric1 and rubric2 (auto-distributes 50% / 50%)
    const attachRubs = await asA(
      request(app.getHttpServer())
        .put(`${BASE}/projects/${createdA.workId}/rubrics`)
        .send({
          rubrics: [{ rubric_id: createdA.rubric1Id }, { rubric_id: createdA.rubric2Id }],
          notes: 'Initial balanced split',
        }),
      facultyAToken
    );
    expect(attachRubs.status).toBe(200);
    expect(attachRubs.body.total_weight_pct).toBe('100.00');

    // Edit Type & Weightage: reject invalid sum (60% + 20% = 80%)
    const badWeight = await asA(
      request(app.getHttpServer())
        .put(`${BASE}/projects/${createdA.workId}/type-weightage`)
        .send({
          project_type_id: createdA.projectTypeId,
          rubrics: [
            { rubric_id: createdA.rubric1Id, weight_pct: 60 },
            { rubric_id: createdA.rubric2Id, weight_pct: 20 },
          ],
        }),
      facultyAToken
    );
    expect(badWeight.status).toBe(400);
    expect(badWeight.body.code).toBe('RUBRIC_WEIGHTAGE_MUST_TOTAL_100');

    // Edit Type & Weightage: valid 75% + 25% = 100%
    const goodWeight = await asA(
      request(app.getHttpServer())
        .put(`${BASE}/projects/${createdA.workId}/type-weightage`)
        .send({
          project_type_id: createdA.projectTypeId,
          rubrics: [
            { rubric_id: createdA.rubric1Id, weight_pct: 75 },
            { rubric_id: createdA.rubric2Id, weight_pct: 25 },
          ],
          notes: '75% Capstone Engineering + 25% Viva Defence',
        }),
      facultyAToken
    );
    expect(goodWeight.status).toBe(200);
    expect(goodWeight.body.total_weight_pct).toBe('100.00');

    const rub1Crits: string[] = JSON.parse(createdA.rub1CritIds);
    const rub2Crits: string[] = JSON.parse(createdA.rub2CritIds);

    // Evaluating an unenrolled student must fail with 400 STUDENT_NOT_PROJECT_MEMBER
    const nonMemberEval = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/projects/${createdA.workId}/evaluate`)
        .send({
          student_id: student3UnenrolledAId,
          scores: [{ criterion_id: rub1Crits[0], score: 3 }],
        }),
      facultyAToken
    );
    expect(nonMemberEval.status).toBe(400);
    expect(nonMemberEval.body.code).toBe('STUDENT_NOT_PROJECT_MEMBER');

    // Score exceeding rubric1 max level (4) must fail with 400 RUBRIC_SCORE_EXCEEDS_MAX
    const exceedScoreEval = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/projects/${createdA.workId}/evaluate`)
        .send({
          student_id: student1AId,
          scores: [{ criterion_id: rub1Crits[0], score: 9 }],
        }),
      facultyAToken
    );
    expect(exceedScoreEval.status).toBe(400);
    expect(exceedScoreEval.body.code).toBe('RUBRIC_SCORE_EXCEEDS_MAX');

    // Evaluate Student 1:
    // Rubric 1 (weight 75%): 4 criteria scored [4, 4, 3, 1] = 12 / 16 = 75.00% -> weighted = 56.25
    // Rubric 2 (weight 25%): 2 criteria scored [5, 3] = 8 / 10 = 80.00% -> weighted = 20.00
    // Exact overall weighted score = 56.25 + 20.00 = 76.25%
    const evalStu1 = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/projects/${createdA.workId}/evaluate`)
        .send({
          student_id: student1AId,
          navigate: 'next',
          scores: [
            { criterion_id: rub1Crits[0], score: 4 },
            { criterion_id: rub1Crits[1], score: 4 },
            { criterion_id: rub1Crits[2], score: 3 },
            { criterion_id: rub1Crits[3], score: 1 },
            { criterion_id: rub2Crits[0], score: 5 },
            { criterion_id: rub2Crits[1], score: 3 },
          ],
        }),
      facultyAToken
    );
    expect(evalStu1.status).toBe(201);
    expect(evalStu1.body.evaluated_student.evaluation_status).toBe('evaluated');
    expect(evalStu1.body.evaluated_student.weighted_percentage).toBe('76.25');
    expect(evalStu1.body.navigate_to_student_id).toBe(student2AId);

    // Deleting an evaluated rubric is blocked with 409 RUBRIC_IN_USE
    const blockRubDel = await asA(
      request(app.getHttpServer()).delete(`${BASE}/rubrics/${createdA.rubric1Id}`)
    );
    expect(blockRubDel.status).toBe(409);
    expect(blockRubDel.body.code).toBe('RUBRIC_IN_USE');
  });

  // =========================================================================
  // 6. IMPORTS, EXPORTS & PERFORMANCE IMPORT/EXPORT ENHANCEMENT + REPORTS
  // =========================================================================

  it('supports CSV templates, validation error CSVs, round-trip imports, and filtered exports including Performance Import & Export Enhancement', async () => {
    // 1. Rubrics import template + error validation + valid import
    const rubTmpl = await asA(request(app.getHttpServer()).get(`${BASE}/rubrics/import/template`));
    expect(rubTmpl.status).toBe(200);
    expect(rubTmpl.text).toContain('code,title,applies_to');

    const rubImp = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/rubrics/import`)
        .send({
          csv: [
            'code,title,applies_to,levels,custom_categories',
            'RUB-IMP-OK,"Imported Internship Assessment Rubric",internship,"Excellent:5|Pass:3|Fail:1","Workplace Execution|Final Report"',
            `RUB-IMP-BAD,"${'L'.repeat(505)}",project,"",""`,
          ].join('\n'),
        })
    );
    expect(rubImp.status).toBe(201);
    expect(rubImp.body.ok_rows).toBe(1);
    expect(rubImp.body.error_rows).toBe(1);

    const errCsv = await asA(
      request(app.getHttpServer()).get(`${BASE}/import-jobs/${rubImp.body.import_job_id}/errors`)
    );
    expect(errCsv.status).toBe(200);
    expect(errCsv.text).toContain('500 character limit');

    // 2. Projects import template + round-trip import
    const projTmpl = await asA(request(app.getHttpServer()).get(`${BASE}/projects/import/template`));
    expect(projTmpl.status).toBe(200);
    expect(projTmpl.text).toContain('kind,title,project_type_code');

    const projImp = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/projects/import`)
        .send({
          csv: [
            'kind,title,project_type_code,offering_id,guide_employee_code,organisation,from_date,to_date,rubric_codes_weights',
            `internship,"Imported Cloud FinOps Internship",industrial_internship,${offeringAId},FAC-RUB-01,"CloudWorks India",2026-06-01,2026-08-15,"RUB-IMP-OK:100"`,
          ].join('\n'),
        })
    );
    expect(projImp.status).toBe(201);
    expect(projImp.body.ok_rows).toBe(1);

    // 3. Performance Import & Export Enhancement (pre-filled project template + bulk import for Student 2 + filtered export)
    const perfTmpl = await asA(
      request(app.getHttpServer()).get(`${BASE}/scores/import/template?work_id=${createdA.workId}`),
      facultyAToken
    );
    expect(perfTmpl.status).toBe(200);
    expect(perfTmpl.text).toContain('ADM-RUB-002');

    const rub1Crits: string[] = JSON.parse(createdA.rub1CritIds);
    const rub2Crits: string[] = JSON.parse(createdA.rub2CritIds);

    const perfImp = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/scores/import`)
        .send({
          work_id: createdA.workId,
          csv: [
            'work_id,admission_no,criterion_id,score',
            `${createdA.workId},ADM-RUB-002,${rub1Crits[0]},4`,
            `${createdA.workId},ADM-RUB-002,${rub1Crits[1]},4`,
            `${createdA.workId},ADM-RUB-002,${rub1Crits[2]},4`,
            `${createdA.workId},ADM-RUB-002,${rub1Crits[3]},4`,
            `${createdA.workId},ADM-RUB-002,${rub2Crits[0]},5`,
            `${createdA.workId},ADM-RUB-002,${rub2Crits[1]},5`,
            `${createdA.workId},ADM-RUB-003,${rub1Crits[0]},3`, // unenrolled -> error row
            `${createdA.workId},ADM-RUB-002,${rub1Crits[0]},99`, // exceeds max -> error row
          ].join('\n'),
        }),
      facultyAToken
    );
    expect(perfImp.status).toBe(201);
    expect(perfImp.body.ok_rows).toBe(6);
    expect(perfImp.body.error_rows).toBe(2);

    // Student 2 scored 100% across all criteria -> 100.00%, team average with Student 1 (76.25%) = 88.13%
    const projDash = await asA(request(app.getHttpServer()).get(`${BASE}/projects/${createdA.workId}`));
    expect(projDash.status).toBe(200);
    expect(projDash.body.dashboard_kpis.evaluated_students_count).toBe(2);
    expect(projDash.body.dashboard_kpis.average_weighted_pct).toBe('88.13');

    const perfExport = await asA(
      request(app.getHttpServer()).get(`${BASE}/scores/export?work_id=${createdA.workId}`),
      facultyAToken
    );
    expect(perfExport.status).toBe(200);
    expect(perfExport.body.total).toBe(12);
    expect(perfExport.body.csv).toContain('ADM-RUB-001');
    expect(perfExport.body.csv).toContain('ADM-RUB-002');
    expect(perfExport.body.csv).toContain('76.25');
    expect(perfExport.body.csv).toContain('100.00');

    // 4. Project List Report + CSV Export + Print PDF
    const repRes = await asA(
      request(app.getHttpServer()).get(
        `${BASE}/reports/project-list?kind=project&evaluation_status=evaluated`
      )
    );
    expect(repRes.status).toBe(200);
    expect(repRes.body.summary.total_projects).toBe(1);
    expect(repRes.body.data[0].average_weighted_pct).toBe('88.13');

    const repExp = await asA(
      request(app.getHttpServer()).get(`${BASE}/reports/project-list/export?kind=project`)
    );
    expect(repExp.status).toBe(200);
    expect(repExp.body.total).toBe(1);
    expect(repExp.body.csv).toContain('88.13');

    const printReport = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/print`)
        .send({ print_type: 'project_list_report', filters: { kind: 'project' } })
    );
    expect(printReport.status).toBe(201);
    expect(printReport.body.rendered_html).toContain('Edge-Native Multilingual Crop Disease Diagnostic');

    // Delete temporary imported project ("Delete Project")
    const projsAll = await asA(
      request(app.getHttpServer()).get(`${BASE}/projects?search=FinOps`)
    );
    expect(projsAll.body.total).toBe(1);
    const delProj = await asA(
      request(app.getHttpServer()).delete(`${BASE}/projects/${projsAll.body.data[0].id}`)
    );
    expect(delProj.status).toBe(200);
    expect(delProj.body.deleted).toBe(true);

    // Verify audit_log captured mutations
    await withTenantTransaction(collegeAId, async ({ query }) => {
      const aud = await query(
        `SELECT COUNT(*)::int AS cnt FROM audit_log WHERE entity LIKE 'rubrics.%'`
      );
      expect(aud.rows[0].cnt).toBeGreaterThan(5);
    });
  });

  // =========================================================================
  // 7. TWO-COLLEGE RLS ISOLATION ACROSS ALL 6 TABLES & ALL ENDPOINTS
  // =========================================================================

  it('enforces strict two-college row-level security isolation across all 6 rubrics tables and API endpoints', async () => {
    // 1. Direct SQL RLS check under College A transaction context
    await withTenantTransaction(collegeAId, async ({ query }) => {
      const r1 = await query(`SELECT id FROM rubric WHERE id = $1`, [Number(createdB.rubricId)]);
      expect(r1.rows.length).toBe(0);

      const r2 = await query(`SELECT id FROM rubric_level WHERE id = $1`, [Number(createdB.levelId)]);
      expect(r2.rows.length).toBe(0);

      const r3 = await query(`SELECT id FROM rubric_criterion WHERE id = $1`, [Number(createdB.criterionId)]);
      expect(r3.rows.length).toBe(0);

      const r4 = await query(`SELECT id FROM student_work WHERE id = $1`, [Number(createdB.workId)]);
      expect(r4.rows.length).toBe(0);

      const r5 = await query(`SELECT work_id FROM student_work_member WHERE work_id = $1`, [
        Number(createdB.workId),
      ]);
      expect(r5.rows.length).toBe(0);

      const r6 = await query(`SELECT work_id FROM rubric_score WHERE work_id = $1`, [
        Number(createdB.workId),
      ]);
      expect(r6.rows.length).toBe(0);
    });

    // 2. API endpoint isolation checks: College A cannot list, get, update, or delete College B's records
    const listRubsA = await asA(request(app.getHttpServer()).get(`${BASE}/rubrics`));
    expect(listRubsA.body.data.map((r: any) => r.code)).not.toContain('RUB-B-SECRET');

    const getRubBFromA = await asA(
      request(app.getHttpServer()).get(`${BASE}/rubrics/${createdB.rubricId}`)
    );
    expect(getRubBFromA.status).toBe(404);

    const getLvlBFromA = await asA(
      request(app.getHttpServer()).get(`${BASE}/levels/${createdB.levelId}`)
    );
    expect(getLvlBFromA.status).toBe(404);

    const getCritBFromA = await asA(
      request(app.getHttpServer()).get(`${BASE}/criteria/${createdB.criterionId}`)
    );
    expect(getCritBFromA.status).toBe(404);

    const getProjBFromA = await asA(
      request(app.getHttpServer()).get(`${BASE}/projects/${createdB.workId}`)
    );
    expect(getProjBFromA.status).toBe(404);

    const delProjBFromA = await asA(
      request(app.getHttpServer()).delete(`${BASE}/projects/${createdB.workId}`)
    );
    expect(delProjBFromA.status).toBe(404);

    const getScoreBFromA = await asA(
      request(app.getHttpServer()).get(
        `${BASE}/scores/${createdB.workId}/${createdB.studentId}/${createdB.criterionId}`
      )
    );
    expect(getScoreBFromA.status).toBe(404);

    // Confirm College B's data remains completely intact for College B's own admin
    const getProjBFromB = await request(app.getHttpServer())
      .get(`${BASE}/projects/${createdB.workId}`)
      .set('Host', HOST_B)
      .set('Authorization', `Bearer ${adminBToken}`);
    expect(getProjBFromB.status).toBe(200);
    expect(getProjBFromB.body.title).toBe('College B Confidential Blockchain Voting Project');
  });
});
