import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { NestFactory } from '@nestjs/core';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import { withPlatformTransaction, withTenantTransaction, closePools } from '@campus-erp/db';
import { AppModule } from '../src/app.module.js';
import { AssignmentsService } from '../src/assignments/assignments.service.js';
import { AssignmentsGradingService } from '../src/assignments/assignments-grading.service.js';
import { renderDocumentTemplateToPdf } from '../../worker/dist/index.js';

const JWT_SECRET = process.env.JWT_SECRET || 'campus_erp_super_secret_jwt_key_2026_dev';
const BASE = '/api/v1/assignments';
const HOST_A = 'asgn-a.test';
const HOST_B = 'asgn-b.test';

async function cleanupAssignmentsColleges(query: any) {
  const insts = await query("SELECT id FROM institution WHERE code IN ('test_asgn_a', 'test_asgn_b')");
  const ids = insts.rows.map((r: any) => r.id);
  if (ids.length === 0) return;
  const del = (sql: string) => query(sql, [ids]);

  // Ensure grading_closed is false before deleting test submissions/assignments so the lock trigger allows cleanup
  await del('UPDATE assignment SET grading_closed = false WHERE institution_id = ANY($1)');
  await del('DELETE FROM audit_log WHERE institution_id = ANY($1)');
  await del('DELETE FROM login_activity WHERE institution_id = ANY($1)');
  await del('DELETE FROM notification WHERE institution_id = ANY($1)');
  await del('DELETE FROM user_screen_preference WHERE institution_id = ANY($1)');
  await del('DELETE FROM module_setting WHERE institution_id = ANY($1)');
  await del('DELETE FROM assignment_submission WHERE institution_id = ANY($1)');
  await del('DELETE FROM assignment_question WHERE institution_id = ANY($1)');
  await del('UPDATE assignment SET parent_id = NULL WHERE institution_id = ANY($1)');
  await del('DELETE FROM assignment WHERE institution_id = ANY($1)');
  await del('DELETE FROM learner_level_rule WHERE institution_id = ANY($1)');
  await del('DELETE FROM question WHERE institution_id = ANY($1)');
  await del('DELETE FROM performance_indicator WHERE institution_id = ANY($1)');
  await del('DELETE FROM program_outcome WHERE institution_id = ANY($1)');
  await del('DELETE FROM course_outcome WHERE institution_id = ANY($1)');
  await del('DELETE FROM syllabus_unit WHERE institution_id = ANY($1)');
  await del('DELETE FROM student_enrollment WHERE institution_id = ANY($1)');
  await del('DELETE FROM course_registration WHERE institution_id = ANY($1)');
  await del('DELETE FROM offering_faculty WHERE institution_id = ANY($1)');
  await del('DELETE FROM course_offering WHERE institution_id = ANY($1)');
  await del('DELETE FROM course WHERE institution_id = ANY($1)');
  await del('DELETE FROM section WHERE institution_id = ANY($1)');
  await del('DELETE FROM batch WHERE institution_id = ANY($1)');
  await del('DELETE FROM term WHERE institution_id = ANY($1)');
  await del('DELETE FROM lookup_value WHERE institution_id = ANY($1)');
  await del('DELETE FROM import_job WHERE institution_id = ANY($1)');
  await del('DELETE FROM export_job WHERE institution_id = ANY($1)');
  await del('DELETE FROM document_template WHERE institution_id = ANY($1)');
  await del('DELETE FROM stored_file WHERE institution_id = ANY($1)');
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

describe('Prompt 25: Assignments and internal tests (assignments) Module Suite', () => {
  let app: INestApplication;
  let coreUnit: AssignmentsService;
  let gradingUnit: AssignmentsGradingService;

  let collegeAId: string;
  let collegeBId: string;

  let deptAId: string;
  let termAId: string;
  let sectionAId: string;
  let courseAId: string;
  let offeringAId: string;
  let student1AId: string;
  let student2AId: string;

  let adminAToken: string;
  let facultyAToken: string;
  let student1AToken: string;
  let student2AToken: string;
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
    let stu1AUserId = '';
    let stu1APersonId = '';
    let stu2AUserId = '';
    let stu2APersonId = '';
    let restAUserId = '';
    let restAPersonId = '';
    let adminBUserId = '';
    let adminBPersonId = '';

    let facPerms: string[] = [];
    let stuPerms: string[] = [];

    await withPlatformTransaction(async ({ query }) => {
      await cleanupAssignmentsColleges(query);

      // ----------------- COLLEGE A (starts with assignments OFF by default) -----------------
      const instA = await query(
        `INSERT INTO institution (code, name, type, status)
         VALUES ('test_asgn_a', 'Assignments Autonomous College A', 'autonomous_college', 'active')
         RETURNING id`
      );
      collegeAId = String(instA.rows[0].id);

      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeAId,
        HOST_A,
      ]);

      // Enable required dependency course_management; leave assignments OFF initially
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'course_management', true)`,
        [collegeAId]
      );

      const ayA = await query(
        `INSERT INTO academic_year (institution_id, label, starts_on, ends_on, is_current)
         VALUES ($1, '2026-27', '2026-06-01', '2027-05-31', true) RETURNING id`,
        [collegeAId]
      );
      const tA = await query(
        `INSERT INTO term (institution_id, academic_year_id, name, seq, starts_on, ends_on)
         VALUES ($1, $2, 'Semester 3', 3, '2026-07-01', '2026-12-31') RETURNING id`,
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
      const bA = await query(
        `INSERT INTO batch (institution_id, program_id, start_year, end_year)
         VALUES ($1, $2, 2025, 2029) RETURNING id`,
        [collegeAId, pA.rows[0].id]
      );
      const secA = await query(
        `INSERT INTO section (institution_id, batch_id, term_id, name)
         VALUES ($1, $2, $3, 'Division A') RETURNING id`,
        [collegeAId, bA.rows[0].id, termAId]
      );
      sectionAId = String(secA.rows[0].id);

      const cA = await query(
        `INSERT INTO course (institution_id, department_id, code, title, course_type, course_kind, credits)
         VALUES ($1, $2, 'CSE-301', 'Design & Analysis of Algorithms', 'theory', 'theory', 4.0) RETURNING id`,
        [collegeAId, deptAId]
      );
      courseAId = String(cA.rows[0].id);

      const offA = await query(
        `INSERT INTO course_offering (institution_id, course_id, term_id, section_id, status)
         VALUES ($1, $2, $3, $4, 'running') RETURNING id`,
        [collegeAId, courseAId, termAId, sectionAId]
      );
      offeringAId = String(offA.rows[0].id);

      // Persons, Employee, Students & Users in College A
      const pAdmin = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Rajesh', 'DeanA', 'admin@asgn-a.test') RETURNING id`,
        [collegeAId]
      );
      adminAPersonId = String(pAdmin.rows[0].id);

      const pFac = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Meera', 'ProfessorA', 'faculty@asgn-a.test') RETURNING id`,
        [collegeAId]
      );
      facAPersonId = String(pFac.rows[0].id);

      const pStu1 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Aarav', 'Sharma', 'aarav@asgn-a.test') RETURNING id`,
        [collegeAId]
      );
      stu1APersonId = String(pStu1.rows[0].id);

      const pStu2 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Diya', 'Nair', 'diya@asgn-a.test') RETURNING id`,
        [collegeAId]
      );
      stu2APersonId = String(pStu2.rows[0].id);

      const pRest = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Kiran', 'Clerk', 'clerk@asgn-a.test') RETURNING id`,
        [collegeAId]
      );
      restAPersonId = String(pRest.rows[0].id);

      await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type)
         VALUES ($1, $2, 'FAC-ASG-01', $3, 'Associate Professor', 'teaching')`,
        [collegeAId, facAPersonId, deptAId]
      );

      const st1 = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, roll_no, erp_id, prn, status)
         VALUES ($1, $2, 'ADM-ASG-001', 'CSE-01', 'ERP-ASG-101', 'PRN2026ASG0001', 'active') RETURNING id`,
        [collegeAId, stu1APersonId]
      );
      student1AId = String(st1.rows[0].id);

      const st2 = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, roll_no, erp_id, prn, status)
         VALUES ($1, $2, 'ADM-ASG-002', 'CSE-02', 'ERP-ASG-102', 'PRN2026ASG0002', 'active') RETURNING id`,
        [collegeAId, stu2APersonId]
      );
      student2AId = String(st2.rows[0].id);

      await query(
        `INSERT INTO student_enrollment (institution_id, student_id, section_id, roll_no, status)
         VALUES ($1, $2, $3, 'CSE-01', 'active'), ($1, $4, $3, 'CSE-02', 'active')`,
        [collegeAId, student1AId, sectionAId, student2AId]
      );

      const uAdmin = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin@asgn-a.test', $3, 'active') RETURNING id`,
        [collegeAId, adminAPersonId, pwHash]
      );
      adminAUserId = String(uAdmin.rows[0].id);

      const uFac = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'faculty@asgn-a.test', $3, 'active') RETURNING id`,
        [collegeAId, facAPersonId, pwHash]
      );
      facAUserId = String(uFac.rows[0].id);

      const uStu1 = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'aarav@asgn-a.test', $3, 'active') RETURNING id`,
        [collegeAId, stu1APersonId, pwHash]
      );
      stu1AUserId = String(uStu1.rows[0].id);

      const uStu2 = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'diya@asgn-a.test', $3, 'active') RETURNING id`,
        [collegeAId, stu2APersonId, pwHash]
      );
      stu2AUserId = String(uStu2.rows[0].id);

      const uRest = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'clerk@asgn-a.test', $3, 'active') RETURNING id`,
        [collegeAId, restAPersonId, pwHash]
      );
      restAUserId = String(uRest.rows[0].id);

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
        `INSERT INTO role (institution_id, code, name) VALUES ($1, 'office_clerk', 'Office Clerk') RETURNING id`,
        [collegeAId]
      );

      await query(
        `INSERT INTO user_role (institution_id, user_id, role_id)
         VALUES ($1, $2, $3), ($1, $4, $5), ($1, $6, $7), ($1, $8, $7), ($1, $9, $10)`,
        [
          collegeAId,
          adminAUserId,
          rAdmin.rows[0].id,
          facAUserId,
          rFac.rows[0].id,
          stu1AUserId,
          rStu.rows[0].id,
          stu2AUserId,
          restAUserId,
          rRest.rows[0].id,
        ]
      );

      const facPermRes = await query(
        `SELECT id, code FROM permission
         WHERE code LIKE 'assignments.%' AND code <> 'assignments.settings.configure'`
      );
      facPerms = facPermRes.rows.map((r: any) => r.code);
      for (const p of facPermRes.rows) {
        await query(`INSERT INTO role_permission (institution_id, role_id, permission_id) VALUES ($1, $2, $3)`, [
          collegeAId,
          rFac.rows[0].id,
          p.id,
        ]);
      }

      const stuPermRes = await query(
        `SELECT id, code FROM permission
         WHERE code LIKE 'assignments.%.view' OR code = 'assignments.assignment_submission.create'`
      );
      stuPerms = stuPermRes.rows.map((r: any) => r.code);
      for (const p of stuPermRes.rows) {
        await query(`INSERT INTO role_permission (institution_id, role_id, permission_id) VALUES ($1, $2, $3)`, [
          collegeAId,
          rStu.rows[0].id,
          p.id,
        ]);
      }

      // ----------------- COLLEGE B (Affiliated College with assignments ON + confidential data) -----------------
      const instB = await query(
        `INSERT INTO institution (code, name, type, status)
         VALUES ('test_asgn_b', 'Assignments Affiliated College B', 'affiliated_college', 'active')
         RETURNING id`
      );
      collegeBId = String(instB.rows[0].id);

      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeBId,
        HOST_B,
      ]);

      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'course_management', true), ($1, 'assignments', true)`,
        [collegeBId]
      );

      const ayB = await query(
        `INSERT INTO academic_year (institution_id, label, starts_on, ends_on, is_current)
         VALUES ($1, '2026-27', '2026-06-01', '2027-05-31', true) RETURNING id`,
        [collegeBId]
      );
      const tB = await query(
        `INSERT INTO term (institution_id, academic_year_id, name, seq, starts_on, ends_on)
         VALUES ($1, $2, 'Semester 1', 1, '2026-07-01', '2026-12-31') RETURNING id`,
        [collegeBId, ayB.rows[0].id]
      );
      const dB = await query(
        `INSERT INTO department (institution_id, code, name)
         VALUES ($1, 'IT', 'Information Technology') RETURNING id`,
        [collegeBId]
      );
      const pB = await query(
        `INSERT INTO program (institution_id, department_id, code, name, level, duration_terms, sanctioned_intake, is_active)
         VALUES ($1, $2, 'BSC-IT', 'B.Sc IT', 'ug', 6, 60, true) RETURNING id`,
        [collegeBId, dB.rows[0].id]
      );
      const bB = await query(
        `INSERT INTO batch (institution_id, program_id, start_year, end_year)
         VALUES ($1, $2, 2026, 2029) RETURNING id`,
        [collegeBId, pB.rows[0].id]
      );
      const secB = await query(
        `INSERT INTO section (institution_id, batch_id, term_id, name)
         VALUES ($1, $2, $3, 'IT-A') RETURNING id`,
        [collegeBId, bB.rows[0].id, tB.rows[0].id]
      );
      const cB = await query(
        `INSERT INTO course (institution_id, department_id, code, title, course_type, course_kind, credits)
         VALUES ($1, $2, 'IT-204', 'Database Systems', 'theory', 'theory', 4.0) RETURNING id`,
        [collegeBId, dB.rows[0].id]
      );
      const offB = await query(
        `INSERT INTO course_offering (institution_id, course_id, term_id, section_id, status)
         VALUES ($1, $2, $3, $4, 'running') RETURNING id`,
        [collegeBId, cB.rows[0].id, tB.rows[0].id, secB.rows[0].id]
      );
      createdB.offeringId = String(offB.rows[0].id);

      const pAdminB = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Suresh', 'PrincipalB', 'admin@asgn-b.test') RETURNING id`,
        [collegeBId]
      );
      adminBPersonId = String(pAdminB.rows[0].id);

      const pStuB = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Pooja', 'StudentB', 'pooja@asgn-b.test') RETURNING id`,
        [collegeBId]
      );
      const stB = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, roll_no, erp_id, prn, status)
         VALUES ($1, $2, 'ADM-B-01', 'IT-01', 'ERP-B-01', 'PRN2026B01', 'active') RETURNING id`,
        [collegeBId, pStuB.rows[0].id]
      );
      createdB.studentId = String(stB.rows[0].id);

      const uAdminB = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin@asgn-b.test', $3, 'active') RETURNING id`,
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
        roles: ['Faculty'],
        permissions: facPerms,
      },
      JWT_SECRET,
      { expiresIn: '2h' }
    );

    student1AToken = jwt.sign(
      {
        userId: stu1AUserId,
        personId: stu1APersonId,
        institutionId: collegeAId,
        roles: ['Student'],
        permissions: stuPerms,
      },
      JWT_SECRET,
      { expiresIn: '2h' }
    );

    student2AToken = jwt.sign(
      {
        userId: stu2AUserId,
        personId: stu2APersonId,
        institutionId: collegeAId,
        roles: ['Student'],
        permissions: stuPerms,
      },
      JWT_SECRET,
      { expiresIn: '2h' }
    );

    restrictedAToken = jwt.sign(
      {
        userId: restAUserId,
        personId: restAPersonId,
        institutionId: collegeAId,
        roles: ['Office Clerk'],
        permissions: ['notice_board.notice.view'],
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
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: false,
      })
    );
    await app.init();

    coreUnit = new AssignmentsService(null as any);
    gradingUnit = new AssignmentsGradingService(null as any, coreUnit);

    // Seed confidential records in College B across all 4 tables for Two-College RLS Isolation testing
    const bAsgn = await asB(
      request(app.getHttpServer()).post(`${BASE}/assignments`).send({
        offering_id: createdB.offeringId,
        assignment_type: 'B',
        title: 'College B Confidential B-Tree Indexing Internal Test',
        max_marks: '15.00',
        status: 'assigned',
      })
    );
    expect(bAsgn.status).toBe(201);
    createdB.assignmentId = bAsgn.body.id;

    const bQ = await asB(
      request(app.getHttpServer()).post(`${BASE}/questions`).send({
        assignment_id: createdB.assignmentId,
        qtype: 'descriptive',
        body: 'College B confidential ARIES recovery protocol question',
        marks: '15.00',
      })
    );
    expect(bQ.status).toBe(201);
    createdB.questionId = bQ.body.question_id;

    const bSub = await asB(
      request(app.getHttpServer()).post(`${BASE}/submissions`).send({
        assignment_id: createdB.assignmentId,
        student_id: createdB.studentId,
        status: 'submitted',
        answers: { note: 'College B confidential answer' },
      })
    );
    expect(bSub.status).toBe(201);
    createdB.submissionId = bSub.body.id;

    const bRule = await asB(
      request(app.getHttpServer()).post(`${BASE}/learner-level-rules`).send({
        offering_id: createdB.offeringId,
        remedial_assignment: true,
        levels: [
          { name: 'slow', label: 'Slow Learner', min_pct: 0, max_pct: 40, grade: 'D', needs_remedial: true },
          { name: 'advanced', label: 'Advanced Learner', min_pct: 40.01, max_pct: 100, grade: 'A', needs_remedial: false },
        ],
      })
    );
    expect(bRule.status).toBe(201);
    createdB.ruleId = bRule.body.id;
  }, 60000);

  afterAll(async () => {
    await new Promise((r) => setTimeout(r, 250));
    if (app) await app.close();
    await withPlatformTransaction(async ({ query }) => {
      await cleanupAssignmentsColleges(query);
    });
    await closePools();
  });

  // =========================================================================
  // 1. MODULE SWITCH OFF BY DEFAULT, NAVIGATION & 403 MODULE_DISABLED
  // =========================================================================

  it('1. hides navigation and returns 403 MODULE_DISABLED when assignments is off, and enables cleanly', async () => {
    const navOff = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    expect(navOff.status).toBe(200);
    const codesOff = navOff.body.suites.flatMap((s: any) => s.modules.map((m: any) => m.code));
    expect(codesOff).not.toContain('assignments');

    const endpointsToCheck = [
      '/overview',
      '/course-file',
      '/reports',
      '/assignments',
      '/questions',
      '/submissions',
      '/learner-level-rules',
      '/settings',
      '/student/portal',
    ];
    for (const ep of endpointsToCheck) {
      const res = await asA(request(app.getHttpServer()).get(`${BASE}${ep}`));
      expect(res.status, `Expected 403 MODULE_DISABLED on ${ep}`).toBe(403);
      expect(res.body.code).toBe('MODULE_DISABLED');
    }

    // Switch assignments module ON for College A
    await withPlatformTransaction(async ({ query }) => {
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'assignments', true)
         ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
        [collegeAId]
      );
    });

    const navOn = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    expect(navOn.status).toBe(200);
    const allModules = navOn.body.suites.flatMap((s: any) => s.modules);
    const asgnEntry = allModules.find((m: any) => m.code === 'assignments');
    expect(asgnEntry).toBeDefined();
    expect(asgnEntry.path).toBe('/assignments');
  });

  // =========================================================================
  // 2. ROLE PERMISSIONS MATRIX (Admin, Faculty, Student, Unprivileged Clerk)
  // =========================================================================

  it('2. enforces granular permissions across Admin, Faculty, Student, and Restricted Clerk roles', async () => {
    // Restricted Clerk has zero assignments.* permissions -> 403 MODULE_ACCESS_DENIED
    const clerkRes = await asA(request(app.getHttpServer()).get(`${BASE}/overview`), restrictedAToken);
    expect(clerkRes.status).toBe(403);
    expect(clerkRes.body.code).toBe('MODULE_ACCESS_DENIED');

    // Student can view overview & student portal, but cannot create assignments, rules, or configure settings
    const stuView = await asA(request(app.getHttpServer()).get(`${BASE}/student/portal`), student1AToken);
    expect(stuView.status).toBe(200);

    const stuCreateForbidden = await asA(
      request(app.getHttpServer()).post(`${BASE}/assignments`).send({
        offering_id: offeringAId,
        assignment_type: 'A',
        title: 'Unauthorized Student Assignment',
      }),
      student1AToken
    );
    expect(stuCreateForbidden.status).toBe(403);
    expect(stuCreateForbidden.body.code).toBe('PERMISSION_DENIED');

    // Faculty cannot modify module settings (requires assignments.settings.configure)
    const facSettingsForbidden = await asA(
      request(app.getHttpServer()).put(`${BASE}/settings`).send({ default_max_marks: '25.00' }),
      facultyAToken
    );
    expect(facSettingsForbidden.status).toBe(403);
    expect(facSettingsForbidden.body.code).toBe('PERMISSION_DENIED');

    // Admin can update module settings
    const admSettingsOk = await asA(
      request(app.getHttpServer()).put(`${BASE}/settings`).send({
        default_max_marks: '20.00',
        show_remarks_on_mobile_app: true,
      })
    );
    expect(admSettingsOk.status).toBe(200);
    expect(admSettingsOk.body.general_settings.default_max_marks).toBe('20.00');
  });

  // =========================================================================
  // 3. MULTI-LEVEL LEARNER RULES, TYPE A/B/C, SETS, STUDENT SEARCH & TYPE-C PREV/NEXT GRADING
  // =========================================================================

  it('3. supports 5-level learner rules, Type A/B/C assignments, sub-assignment sets, student search, and Type-C Save & Prev/Next grading', async () => {
    // Unit-level decimal & multi-level performance classification checks
    expect(coreUnit.computePercentage2('18.50', '20.00')).toBe('92.50');
    expect(coreUnit.classifyMultiLevelPerformance('92.50').label).toBe('Exemplary / Honours Learner');
    expect(coreUnit.classifyMultiLevelPerformance('35.00').needs_remedial).toBe(true);
    expect(gradingUnit.scoreObjectiveResponse('mcq_multi', { correct: ['A', 'C'] }, ['C', 'A'], '2.50')).toBe('2.50');

    // Configure Enhanced 5-Level Learner Status Configuration
    const ruleRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/learner-level-rules`).send({
        offering_id: offeringAId,
        remedial_assignment: true,
        levels: [
          { name: 'slow', label: 'Slow Learner', min_pct: 0, max_pct: 39.99, grade: 'D', needs_remedial: true },
          { name: 'developing', label: 'Developing Learner', min_pct: 40, max_pct: 59.99, grade: 'C', needs_remedial: false },
          { name: 'proficient', label: 'Proficient Learner', min_pct: 60, max_pct: 74.99, grade: 'B', needs_remedial: false },
          { name: 'advanced', label: 'Advanced Learner', min_pct: 75, max_pct: 89.99, grade: 'A', needs_remedial: false },
          { name: 'exemplary', label: 'Exemplary / Honours Learner', min_pct: 90, max_pct: 100, grade: 'O', needs_remedial: false },
        ],
      }),
      facultyAToken
    );
    expect(ruleRes.status).toBe(201);
    expect(ruleRes.body.levels).toHaveLength(5);
    createdA.ruleId = ruleRes.body.id;

    // Create Type A Assignment + Upload Reference File + Create Sub-Assignment Set + Copy
    const upFile = await asA(
      request(app.getHttpServer()).post(`${BASE}/upload-file`).send({
        file_name: 'daa_greedy_proof_brief.pdf',
        mime_type: 'application/pdf',
        size_bytes: 61200,
      }),
      facultyAToken
    );
    expect(upFile.status).toBe(201);

    const typeARes = await asA(
      request(app.getHttpServer()).post(`${BASE}/assignments`).send({
        offering_id: offeringAId,
        assignment_type: 'A',
        title: 'Type A Assignment — Greedy & Matroid Proof Report',
        instructions: 'Upload signed PDF derivation.',
        file_id: upFile.body.id,
        max_marks: '20.00',
        status: 'draft',
      }),
      facultyAToken
    );
    expect(typeARes.status).toBe(201);
    expect(typeARes.body.file_name).toBe('daa_greedy_proof_brief.pdf');
    createdA.typeAId = typeARes.body.id;

    const subSetRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/assignments/${createdA.typeAId}/sub-assignments`)
        .send({
          title: 'Set B Sub-Assignment — Huffman Coding Remedial Variant',
          max_marks: '10.00',
          is_remedial: true,
        }),
      facultyAToken
    );
    expect(subSetRes.status).toBe(201);
    expect(subSetRes.body.parent_id).toBe(createdA.typeAId);
    createdA.subAssignmentId = subSetRes.body.id;

    const copyRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/assignments/${createdA.typeAId}/copy`)
        .send({ title: 'Copied Type A Assignment Set' }),
      facultyAToken
    );
    expect(copyRes.status).toBe(201);
    expect(copyRes.body.sub_assignments).toHaveLength(1);

    // Delete the copy to verify Delete Assignment works cleanly
    const delCopy = await asA(
      request(app.getHttpServer()).delete(`${BASE}/assignments/${copyRes.body.id}`),
      facultyAToken
    );
    expect(delCopy.status).toBe(200);
    expect(delCopy.body.deleted).toBe(true);

    // Create Type B Descriptive Assignment + Add Questions
    const typeBRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/assignments`).send({
        offering_id: offeringAId,
        assignment_type: 'B',
        title: 'Type B Internal Test — Dynamic Programming Derivations',
        max_marks: '10.00',
        status: 'assigned',
      }),
      facultyAToken
    );
    expect(typeBRes.status).toBe(201);
    createdA.typeBId = typeBRes.body.id;

    const bQRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/questions`).send({
        assignment_id: createdA.typeBId,
        qtype: 'descriptive',
        body: 'Derive the optimal substructure recurrence for Matrix Chain Multiplication.',
        marks: '10.00',
        bloom_level: 4,
      }),
      facultyAToken
    );
    expect(bQRes.status).toBe(201);

    // Create Type C Objective Internal Test + Add 4 Objective Questions
    const typeCRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/assignments`).send({
        offering_id: offeringAId,
        assignment_type: 'C',
        title: 'Type C Objective Internal Quiz — Graph & NP-Completeness',
        max_marks: '10.00',
        status: 'draft',
      }),
      facultyAToken
    );
    expect(typeCRes.status).toBe(201);
    createdA.typeCId = typeCRes.body.id;

    const q1 = await asA(
      request(app.getHttpServer()).post(`${BASE}/questions`).send({
        assignment_id: createdA.typeCId,
        qtype: 'mcq_single',
        body: 'Time complexity of Kruskal MST with sorting edges is:',
        options: [
          { key: 'A', text: 'O(E log E)' },
          { key: 'B', text: 'O(V^3)' },
        ],
        answer_key: { correct: 'A' },
        marks: '3.00',
      }),
      facultyAToken
    );
    const q2 = await asA(
      request(app.getHttpServer()).post(`${BASE}/questions`).send({
        assignment_id: createdA.typeCId,
        qtype: 'true_false',
        body: '3-SAT reduces in polynomial time to Clique.',
        answer_key: { correct: true },
        marks: '2.00',
      }),
      facultyAToken
    );
    const q3 = await asA(
      request(app.getHttpServer()).post(`${BASE}/questions`).send({
        assignment_id: createdA.typeCId,
        qtype: 'one_word',
        body: 'Name the single-source shortest path algorithm that handles negative edge weights.',
        answer_key: { text: 'Bellman-Ford' },
        marks: '3.00',
      }),
      facultyAToken
    );
    const q4 = await asA(
      request(app.getHttpServer()).post(`${BASE}/questions`).send({
        assignment_id: createdA.typeCId,
        qtype: 'numeric',
        body: 'Number of edges in a spanning tree of 12 vertices:',
        answer_key: { numeric: 11, tolerance: 0 },
        marks: '2.00',
      }),
      facultyAToken
    );
    expect(q1.status).toBe(201);
    expect(q2.status).toBe(201);
    expect(q3.status).toBe(201);
    expect(q4.status).toBe(201);
    createdA.typeCQ1Id = q1.body.question_id;

    // Student Search in Assign to Students + Assign & Unassign
    const searchEligible = await asA(
      request(app.getHttpServer()).get(
        `${BASE}/assignments/${createdA.typeCId}/eligible-students?search=ERP-ASG-101`
      ),
      facultyAToken
    );
    expect(searchEligible.status).toBe(200);
    expect(searchEligible.body.data).toHaveLength(1);
    expect(searchEligible.body.data[0].student_id).toBe(student1AId);

    const assignC = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/assignments/${createdA.typeCId}/assign-students`)
        .send({ student_ids: [student1AId, student2AId] }),
      facultyAToken
    );
    expect(assignC.status).toBe(201);
    expect(assignC.body.assigned_count).toBe(2);

    // Test Unassign & Re-assign on Student 2
    const unassign2 = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/assignments/${createdA.typeCId}/unassign-students`)
        .send({ student_ids: [student2AId] }),
      facultyAToken
    );
    expect(unassign2.status).toBe(201);
    expect(unassign2.body.unassigned_count).toBe(1);

    await asA(
      request(app.getHttpServer())
        .post(`${BASE}/assignments/${createdA.typeCId}/assign-students`)
        .send({ student_ids: [student2AId] }),
      facultyAToken
    );

    // Student 1 inspects Type C details -> answer_key MUST NOT leak prior to grading
    const stu1DetailBefore = await asA(
      request(app.getHttpServer()).get(`${BASE}/student/assignments/${createdA.typeCId}`),
      student1AToken
    );
    expect(stu1DetailBefore.status).toBe(200);
    expect(stu1DetailBefore.body.questions[0].answer_key).toBeUndefined();

    // Student 1 submits all correct Type C objective answers (10.00 / 10.00)
    const subC1 = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/student/assignments/${createdA.typeCId}/submit`)
        .send({
          answers: {
            [q1.body.question_id]: 'A',
            [q2.body.question_id]: 'true',
            [q3.body.question_id]: 'Bellman-Ford',
            [q4.body.question_id]: 11,
          },
        }),
      student1AToken
    );
    expect(subC1.status).toBe(201);

    // Student 2 submits partial Type C objective answers (6.00 / 10.00 -> 60% Proficient Learner)
    const subC2 = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/student/assignments/${createdA.typeCId}/submit`)
        .send({
          answers: {
            [q1.body.question_id]: 'A',
            [q2.body.question_id]: 'false',
            [q3.body.question_id]: 'Bellman-Ford',
            [q4.body.question_id]: 99,
          },
        }),
      student2AToken
    );
    expect(subC2.status).toBe(201);

    // Status-based Student Filtering in Assignment Management
    const submittedOnly = await asA(
      request(app.getHttpServer()).get(
        `${BASE}/submissions?assignment_id=${createdA.typeCId}&status=submitted`
      ),
      facultyAToken
    );
    expect(submittedOnly.status).toBe(200);
    expect(submittedOnly.body.total).toBe(2);

    // Save & Next Navigation for Type-C Assignment Grading
    const gradeC1Next = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/submissions/${subC1.body.id}/grade`)
        .send({
          auto_score_type_c: true,
          feedback: 'Perfect objective mastery across graph & NP items.',
          navigate: 'next',
        }),
      facultyAToken
    );
    expect(gradeC1Next.status).toBe(201);
    expect(gradeC1Next.body.marks).toBe('10.00');
    expect(gradeC1Next.body.grade).toBe('O');
    expect(gradeC1Next.body.learner_level).toBe('Exemplary / Honours Learner');
    expect(gradeC1Next.body.navigate_to_submission_id).toBe(subC2.body.id);

    // Save & Previous Navigation from Student 2 back to Student 1
    const gradeC2Prev = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/submissions/${subC2.body.id}/grade`)
        .send({
          auto_score_type_c: true,
          feedback: 'Good work on Kruskal & Bellman-Ford; review 3-SAT reduction.',
          navigate: 'previous',
        }),
      facultyAToken
    );
    expect(gradeC2Prev.status).toBe(201);
    expect(gradeC2Prev.body.marks).toBe('6.00');
    expect(gradeC2Prev.body.grade).toBe('B');
    expect(gradeC2Prev.body.learner_level).toBe('Proficient Learner');
    expect(gradeC2Prev.body.navigate_to_submission_id).toBe(subC1.body.id);

    // Course File Admin View & Mobile App Remarks Visibility check
    const cfView = await asA(request(app.getHttpServer()).get(`${BASE}/course-file`));
    expect(cfView.status).toBe(200);
    expect(cfView.body.submitted_evidence.length).toBeGreaterThanOrEqual(2);

    const stuPortal = await asA(request(app.getHttpServer()).get(`${BASE}/student/portal`), student1AToken);
    expect(stuPortal.status).toBe(200);
    expect(stuPortal.body.overview.with_remarks_count).toBeGreaterThanOrEqual(1);
    const cItem = stuPortal.body.type_c_assignments.find((x: any) => x.assignment_id === createdA.typeCId);
    expect(cItem.remarks_text).toContain('Perfect objective mastery');
  });

  // =========================================================================
  // 4. BUSINESS RULE 2: A CHANGE REQUEST REOPENS ONE SUBMISSION FOR THE STUDENT
  // =========================================================================

  it('4. enforces Business Rule 2: a change request reopens ONLY that one submission for the student', async () => {
    // Assign Type A to both Student 1 and Student 2
    await asA(
      request(app.getHttpServer())
        .post(`${BASE}/assignments/${createdA.typeAId}/assign-students`)
        .send({ student_ids: [student1AId, student2AId] }),
      facultyAToken
    );

    // Both students submit Type A solution files
    const stu1Sub = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/student/assignments/${createdA.typeAId}/submit`)
        .send({ uploaded_file_name: 'aarav_greedy_v1.pdf' }),
      student1AToken
    );
    expect(stu1Sub.status).toBe(201);
    expect(stu1Sub.body.status).toBe('submitted');
    createdA.typeASub1Id = stu1Sub.body.id;

    const stu2Sub = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/student/assignments/${createdA.typeAId}/submit`)
        .send({ uploaded_file_name: 'diya_greedy_v1.pdf' }),
      student2AToken
    );
    expect(stu2Sub.status).toBe(201);
    expect(stu2Sub.body.status).toBe('submitted');
    createdA.typeASub2Id = stu2Sub.body.id;

    // Both submissions are now locked against re-submitting
    const lockedRetry1 = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/student/assignments/${createdA.typeAId}/submit`)
        .send({ uploaded_file_name: 'aarav_unauthorized_retry.pdf' }),
      student1AToken
    );
    expect(lockedRetry1.status).toBe(409);
    expect(lockedRetry1.body.code).toBe('SUBMISSION_ALREADY_SUBMITTED');

    // Faculty triggers Request Change ONLY on Student 1's submission
    const reqChange = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/submissions/${createdA.typeASub1Id}/request-change`)
        .send({
          feedback: 'Please add matroid exchange property lemma on page 3 and re-upload.',
        }),
      facultyAToken
    );
    expect(reqChange.status).toBe(201);
    expect(reqChange.body.status).toBe('change_requested');
    expect(reqChange.body.feedback).toContain('matroid exchange property');

    // Verify Student 2 remains locked ('submitted') and CANNOT resubmit!
    const stu2Check = await asA(
      request(app.getHttpServer()).get(`${BASE}/student/assignments/${createdA.typeAId}`),
      student2AToken
    );
    expect(stu2Check.body.submission.status).toBe('submitted');
    expect(stu2Check.body.can_submit).toBe(false);

    const stu2BlockedResubmit = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/student/assignments/${createdA.typeAId}/submit`)
        .send({ uploaded_file_name: 'diya_should_stay_locked.pdf' }),
      student2AToken
    );
    expect(stu2BlockedResubmit.status).toBe(409);
    expect(stu2BlockedResubmit.body.code).toBe('SUBMISSION_ALREADY_SUBMITTED');

    // Verify Student 1 IS reopened ('change_requested', can_submit === true) and CAN resubmit!
    const stu1Check = await asA(
      request(app.getHttpServer()).get(`${BASE}/student/assignments/${createdA.typeAId}`),
      student1AToken
    );
    expect(stu1Check.body.submission.status).toBe('change_requested');
    expect(stu1Check.body.can_submit).toBe(true);

    const stu1Resubmit = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/student/assignments/${createdA.typeAId}/submit`)
        .send({ uploaded_file_name: 'aarav_greedy_revised_v2.pdf' }),
      student1AToken
    );
    expect(stu1Resubmit.status).toBe(201);
    expect(stu1Resubmit.body.status).toBe('submitted');
  });

  // =========================================================================
  // 5. BUSINESS RULE 1: CLOSING GRADING LOCKS MARKS (API + PG TRIGGER)
  // =========================================================================

  it('5. enforces Business Rule 1: closing grading locks marks at both API and PostgreSQL trigger layers', async () => {
    // Grade Student 1's revised Type A submission before closing grading (16.50 / 20.00 = 82.5% -> Advanced Learner)
    const gradedBeforeClose = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/submissions/${createdA.typeASub1Id}/grade`)
        .send({ marks: '16.50', feedback: 'Matroid lemma verified.' }),
      facultyAToken
    );
    expect(gradedBeforeClose.status).toBe(201);
    expect(gradedBeforeClose.body.marks).toBe('16.50');
    expect(gradedBeforeClose.body.learner_level).toBe('Advanced Learner');

    // Close grading on Type A assignment
    const closedRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/assignments/${createdA.typeAId}/close-grading`),
      facultyAToken
    );
    expect(closedRes.status).toBe(201);
    expect(closedRes.body.grading_closed).toBe(true);
    expect(closedRes.body.status).toBe('closed');

    // 5a. Grading / modifying marks MUST fail with 409 GRADING_CLOSED_MARKS_LOCKED
    const blockedGrade = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/submissions/${createdA.typeASub1Id}/grade`)
        .send({ marks: '19.00' }),
      facultyAToken
    );
    expect(blockedGrade.status).toBe(409);
    expect(blockedGrade.body.code).toBe('GRADING_CLOSED_MARKS_LOCKED');

    const blockedPut = await asA(
      request(app.getHttpServer())
        .put(`${BASE}/submissions/${createdA.typeASub1Id}`)
        .send({
          assignment_id: createdA.typeAId,
          student_id: student1AId,
          marks: '10.00',
        }),
      facultyAToken
    );
    expect(blockedPut.status).toBe(409);
    expect(blockedPut.body.code).toBe('GRADING_CLOSED_MARKS_LOCKED');

    // 5b. Request Change & Student Submit also blocked once grading is closed
    const blockedReqChange = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/submissions/${createdA.typeASub2Id}/request-change`)
        .send({ feedback: 'Too late' }),
      facultyAToken
    );
    expect(blockedReqChange.status).toBe(409);
    expect(blockedReqChange.body.code).toBe('GRADING_CLOSED_MARKS_LOCKED');

    // 5c. PostgreSQL trigger defense-in-depth check: direct SQL UPDATE on marks raises GRADING_CLOSED_MARKS_LOCKED
    await expect(
      withTenantTransaction(collegeAId, async ({ query }) => {
        await query(`UPDATE assignment_submission SET marks = 5.00 WHERE id = $1`, [
          Number(createdA.typeASub1Id),
        ]);
      })
    ).rejects.toThrow(/GRADING_CLOSED_MARKS_LOCKED/);

    // Verify marks remained strictly '16.50'
    const verifyUnchanged = await asA(
      request(app.getHttpServer()).get(`${BASE}/submissions/${createdA.typeASub1Id}`)
    );
    expect(verifyUnchanged.body.marks).toBe('16.50');

    // 5d. Admin with assignments.settings.configure can reopen grading when authorized
    const reopened = await asA(
      request(app.getHttpServer()).post(`${BASE}/assignments/${createdA.typeAId}/reopen-grading`)
    );
    expect(reopened.status).toBe(201);
    expect(reopened.body.grading_closed).toBe(false);
  });

  // =========================================================================
  // 6. IMPORTS, EXPORTS, EDITABLE DOCUMENT_TEMPLATE WORKER PDF & AUDIT_LOG
  // =========================================================================

  it('6. supports CSV templates, error files, round-trip imports, filtered exports, worker PDF prints, and audit_log', async () => {
    // 6a. Assignments CSV template + mixed valid/invalid import + error file + filtered export
    const asgnTmpl = await asA(request(app.getHttpServer()).get(`${BASE}/assignments/import/template`));
    expect(asgnTmpl.status).toBe(200);
    expect(asgnTmpl.text).toContain('offering_id,assignment_type,title');

    const asgnCsv = [
      'offering_id,assignment_type,title,instructions,max_marks,due_at,is_remedial,status',
      `${offeringAId},B,"Imported Type B Graph Colouring Test","Prove chromatic bounds.",12.00,2026-12-30T18:00:00Z,false,draft`,
      `${offeringAId},INVALID_TYPE,"Broken Row","",10.00,,false,draft`,
    ].join('\n');

    const asgnImp = await asA(
      request(app.getHttpServer()).post(`${BASE}/assignments/import`).send({ csv: asgnCsv })
    );
    expect(asgnImp.status).toBe(201);
    expect(asgnImp.body.ok_rows).toBe(1);
    expect(asgnImp.body.error_rows).toBe(1);

    const asgnErrCsv = await asA(
      request(app.getHttpServer()).get(`${BASE}/import-jobs/${asgnImp.body.import_job_id}/errors`)
    );
    expect(asgnErrCsv.status).toBe(200);
    expect(asgnErrCsv.text).toContain('INVALID_TYPE');

    const asgnExp = await asA(
      request(app.getHttpServer()).get(`${BASE}/assignments/export?assignment_type=B&search=Graph%20Colouring`)
    );
    expect(asgnExp.status).toBe(200);
    expect(asgnExp.body.total).toBe(1);
    expect(asgnExp.body.csv).toContain('Imported Type B Graph Colouring Test');

    // 6b. Questions CSV template + import + export
    const qTmpl = await asA(request(app.getHttpServer()).get(`${BASE}/questions/import/template`));
    expect(qTmpl.status).toBe(200);
    expect(qTmpl.text).toContain('assignment_id,qtype,body');

    const qCsv = [
      'assignment_id,qtype,body,option_a,option_b,option_c,option_d,correct_answer,marks,bloom_level',
      `${createdA.typeBId},descriptive,"State Brook's Theorem on graph colouring.",,,,,Rubric,5.00,3`,
      `99999999,descriptive,"Invalid assignment row",,,,,Rubric,5.00,3`,
    ].join('\n');
    const qImp = await asA(request(app.getHttpServer()).post(`${BASE}/questions/import`).send({ csv: qCsv }));
    expect(qImp.status).toBe(201);
    expect(qImp.body.ok_rows).toBe(1);
    expect(qImp.body.error_rows).toBe(1);

    const qExp = await asA(
      request(app.getHttpServer()).get(`${BASE}/questions/export?assignment_id=${createdA.typeBId}`)
    );
    expect(qExp.status).toBe(200);
    expect(qExp.body.csv).toContain("Brook's Theorem");

    // 6c. Submissions Grades CSV template + import + export + learner-level-rules export
    const sTmpl = await asA(request(app.getHttpServer()).get(`${BASE}/submissions/import/template`));
    expect(sTmpl.status).toBe(200);
    expect(sTmpl.text).toContain('assignment_id,erp_id,marks,feedback');

    const sCsv = [
      'assignment_id,erp_id,marks,feedback',
      `${createdA.typeAId},ERP-ASG-102,15.00,"Imported Type A grade for Diya"`,
      `${createdA.typeAId},NON-EXISTENT-ERP,15.00,"Should fail"`,
    ].join('\n');
    const sImp = await asA(request(app.getHttpServer()).post(`${BASE}/submissions/import`).send({ csv: sCsv }));
    expect(sImp.status).toBe(201);
    expect(sImp.body.ok_rows).toBe(1);
    expect(sImp.body.error_rows).toBe(1);

    const sExp = await asA(
      request(app.getHttpServer()).get(`${BASE}/submissions/export?assignment_id=${createdA.typeAId}&status=graded`)
    );
    expect(sExp.status).toBe(200);
    expect(sExp.body.csv).toContain('ERP-ASG-102');

    const rExp = await asA(request(app.getHttpServer()).get(`${BASE}/learner-level-rules/export`));
    expect(rExp.status).toBe(200);
    expect(rExp.body.csv).toContain('assignments');

    // 6d. Editable document_template & Worker PDF Rendering across Type A, Type B, Type C, and Course File
    const tmplRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/templates`).send({
        name: 'Custom Assignments & Course File Dossier Template',
        orientation: 'portrait',
        header_html: '<header><h1>{{institute_name}} [ASSIGNMENTS DOSSIER] — {{report_title}}</h1></header>',
        body_html: '<main>{{summary_html}}{{content_html}}</main>',
        footer_html: '<footer>Printed {{printed_timestamp}}</footer>',
        is_default: true,
      })
    );
    expect(tmplRes.status).toBe(201);

    const printTypeC = await asA(
      request(app.getHttpServer()).post(`${BASE}/print`).send({
        print_type: 'type_c',
        assignment_id: createdA.typeCId,
        template_id: tmplRes.body.id,
        include_answer_key: true,
      })
    );
    expect(printTypeC.status).toBe(201);
    expect(printTypeC.body.rendered_html).toContain('[ASSIGNMENTS DOSSIER]');
    expect(printTypeC.body.rendered_html).toContain('Bellman-Ford');

    const printCourseFile = await asA(
      request(app.getHttpServer()).post(`${BASE}/print`).send({
        print_type: 'course_file_register',
        template_id: tmplRes.body.id,
      })
    );
    expect(printCourseFile.status).toBe(201);
    expect(printCourseFile.body.rendered_html).toContain('ERP-ASG-101');

    const workerPdf = await renderDocumentTemplateToPdf({
      institutionId: collegeAId,
      exportJobId: printCourseFile.body.export_job_id,
      templateId: printCourseFile.body.template_id,
      reportCode: 'print_assignments_course_file_register',
      orientation: 'portrait',
      renderedHtml: printCourseFile.body.rendered_html,
    });
    expect(workerPdf.status).toBe('done');
    expect(Buffer.from(workerPdf.pdfBase64, 'base64').toString('utf8')).toContain('%PDF-1.4');

    // 6e. Verify audit_log recorded mutating writes
    await withTenantTransaction(collegeAId, async ({ query }) => {
      const aud = await query(`SELECT COUNT(*)::int AS cnt FROM audit_log WHERE entity LIKE 'assignments%'`);
      expect(aud.rows[0].cnt).toBeGreaterThan(0);
    });
  });

  // =========================================================================
  // 7. TWO-COLLEGE ROW-LEVEL SECURITY (RLS) ISOLATION ACROSS ALL 4 TABLES
  // =========================================================================

  it('7. strictly isolates every assignments table and endpoint between College A and College B', async () => {
    const aList = await asA(request(app.getHttpServer()).get(`${BASE}/assignments`));
    expect(aList.body.data.some((r: any) => r.id === createdB.assignmentId)).toBe(false);

    const qList = await asA(request(app.getHttpServer()).get(`${BASE}/questions`));
    expect(qList.body.data.some((r: any) => r.assignment_id === createdB.assignmentId)).toBe(false);

    const sList = await asA(request(app.getHttpServer()).get(`${BASE}/submissions`));
    expect(sList.body.data.some((r: any) => r.id === createdB.submissionId)).toBe(false);

    const rList = await asA(request(app.getHttpServer()).get(`${BASE}/learner-level-rules`));
    expect(rList.body.data.some((r: any) => r.id === createdB.ruleId)).toBe(false);

    // Cross-tenant GET / DELETE targeting College B IDs from College A -> 404
    expect((await asA(request(app.getHttpServer()).get(`${BASE}/assignments/${createdB.assignmentId}`))).status).toBe(
      404
    );
    expect(
      (await asA(request(app.getHttpServer()).delete(`${BASE}/assignments/${createdB.assignmentId}`))).status
    ).toBe(404);
    expect(
      (
        await asA(
          request(app.getHttpServer()).get(
            `${BASE}/questions/${createdB.assignmentId}/${createdB.questionId}`
          )
        )
      ).status
    ).toBe(404);
    expect((await asA(request(app.getHttpServer()).get(`${BASE}/submissions/${createdB.submissionId}`))).status).toBe(
      404
    );
    expect(
      (await asA(request(app.getHttpServer()).get(`${BASE}/learner-level-rules/${createdB.ruleId}`))).status
    ).toBe(404);

    // College B still sees its own records intact
    const bOwn = await asB(request(app.getHttpServer()).get(`${BASE}/assignments/${createdB.assignmentId}`));
    expect(bOwn.status).toBe(200);
    expect(bOwn.body.title).toContain('College B Confidential');

    // Direct PostgreSQL app_tenant RLS check across all 4 tables listed in Prompt 25
    const rlsTables = ['assignment', 'assignment_question', 'assignment_submission', 'learner_level_rule'];
    await withTenantTransaction(collegeAId, async ({ query }) => {
      for (const tbl of rlsTables) {
        const leak = await query(`SELECT COUNT(*)::int AS cnt FROM ${tbl} WHERE institution_id = $1`, [collegeBId]);
        expect(leak.rows[0].cnt, `RLS leak detected on table ${tbl}`).toBe(0);
      }
    });
  });
});
