import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { NestFactory } from '@nestjs/core';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import { withPlatformTransaction, withTenantTransaction, closePools } from '@campus-erp/db';
import { AppModule } from '../src/app.module.js';
import { OnlineExamService } from '../src/online-exam/online-exam.service.js';
import { OnlineExamDeliveryService } from '../src/online-exam/online-exam-delivery.service.js';
import { renderDocumentTemplateToPdf } from '../../worker/dist/index.js';

const JWT_SECRET = process.env.JWT_SECRET || 'campus_erp_super_secret_jwt_key_2026_dev';
const BASE = '/api/v1/online-exam';
const HOST_A = 'oe-a.test';
const HOST_B = 'oe-b.test';

async function cleanupOnlineExamColleges(query: any) {
  const insts = await query("SELECT id FROM institution WHERE code IN ('test_oe_a', 'test_oe_b')");
  const ids = insts.rows.map((r: any) => r.id);
  if (ids.length === 0) return;
  const del = (sql: string) => query(sql, [ids]);

  await del('DELETE FROM audit_log WHERE institution_id = ANY($1)');
  await del('DELETE FROM login_activity WHERE institution_id = ANY($1)');
  await del('DELETE FROM notification WHERE institution_id = ANY($1)');
  await del('DELETE FROM user_screen_preference WHERE institution_id = ANY($1)');
  await del('DELETE FROM module_setting WHERE institution_id = ANY($1)');
  await del('DELETE FROM proctor_event WHERE institution_id = ANY($1)');
  await del('DELETE FROM question_score WHERE institution_id = ANY($1)');
  await del('DELETE FROM exam_attempt WHERE institution_id = ANY($1)');
  await del('DELETE FROM exam_assignment WHERE institution_id = ANY($1)');
  await del('DELETE FROM learner_level_rule WHERE institution_id = ANY($1)');
  await del('DELETE FROM paper_question WHERE institution_id = ANY($1)');
  await del('DELETE FROM paper_set WHERE institution_id = ANY($1)');
  await del('DELETE FROM exam_paper WHERE institution_id = ANY($1)');
  await del('DELETE FROM exam WHERE institution_id = ANY($1)');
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

describe('Prompt 24: Online exams (online_exam) Module Suite', () => {
  let app: INestApplication;
  let deliveryService: OnlineExamDeliveryService;

  let collegeAId: string;
  let collegeBId: string;

  let deptAId: string;
  let termAId: string;
  let sectionAId: string;
  let courseAId: string;
  let unitAId: string;
  let coAId: string;
  let piAId: string;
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
      await cleanupOnlineExamColleges(query);

      // ----------------- COLLEGE A (starts with online_exam OFF by default) -----------------
      const instA = await query(
        `INSERT INTO institution (code, name, type, status)
         VALUES ('test_oe_a', 'Online Exam Autonomous College A', 'autonomous_college', 'active')
         RETURNING id`
      );
      collegeAId = String(instA.rows[0].id);

      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeAId,
        HOST_A,
      ]);

      // Enable required dependencies course_management and question_bank; leave online_exam OFF initially
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'course_management', true), ($1, 'question_bank', true)`,
        [collegeAId]
      );

      const ayA = await query(
        `INSERT INTO academic_year (institution_id, label, starts_on, ends_on, is_current)
         VALUES ($1, '2026-27', '2026-06-01', '2027-05-31', true) RETURNING id`,
        [collegeAId]
      );
      const tA = await query(
        `INSERT INTO term (institution_id, academic_year_id, name, seq, starts_on, ends_on)
         VALUES ($1, $2, 'Semester 1', 1, '2026-07-01', '2026-12-31') RETURNING id`,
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
         VALUES ($1, $2, 2026, 2030) RETURNING id`,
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
         VALUES ($1, $2, 'CSE-201', 'Data Structures & Algorithms', 'theory', 'theory', 4.0) RETURNING id`,
        [collegeAId, deptAId]
      );
      courseAId = String(cA.rows[0].id);

      const uA = await query(
        `INSERT INTO syllabus_unit (institution_id, course_id, seq, title, planned_hours)
         VALUES ($1, $2, 1, 'Unit 1: Trees & Graphs', 12.0) RETURNING id`,
        [collegeAId, courseAId]
      );
      unitAId = String(uA.rows[0].id);

      const coA = await query(
        `INSERT INTO course_outcome (institution_id, course_id, code, statement, bloom_level, target_pct, seq)
         VALUES ($1, $2, 'CO1', 'Analyze balanced tree and shortest-path algorithms.', 4, 60.00, 1) RETURNING id`,
        [collegeAId, courseAId]
      );
      coAId = String(coA.rows[0].id);

      const poA = await query(
        `INSERT INTO program_outcome (institution_id, program_id, code, kind, statement, is_active)
         VALUES ($1, $2, 'PO1', 'PO', 'Engineering algorithmic foundations.', true) RETURNING id`,
        [collegeAId, pA.rows[0].id]
      );
      const piA = await query(
        `INSERT INTO performance_indicator (institution_id, po_id, code, statement)
         VALUES ($1, $2, '1.1.1', 'Evaluate asymptotic complexity bounds.') RETURNING id`,
        [collegeAId, poA.rows[0].id]
      );
      piAId = String(piA.rows[0].id);

      const offA = await query(
        `INSERT INTO course_offering (institution_id, course_id, term_id, section_id, status)
         VALUES ($1, $2, $3, $4, 'running') RETURNING id`,
        [collegeAId, courseAId, termAId, sectionAId]
      );
      offeringAId = String(offA.rows[0].id);

      // Persons, Employee, Students & Users in College A
      const pAdmin = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Vikram', 'Controller', 'admin@oe-a.test') RETURNING id`,
        [collegeAId]
      );
      adminAPersonId = String(pAdmin.rows[0].id);

      const pFac = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Kavita', 'Menon', 'faculty@oe-a.test') RETURNING id`,
        [collegeAId]
      );
      facAPersonId = String(pFac.rows[0].id);

      const pStu1 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Ananya', 'Kulkarni', 'ananya@oe-a.test') RETURNING id`,
        [collegeAId]
      );
      stu1APersonId = String(pStu1.rows[0].id);

      const pStu2 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Rohan', 'Deshmukh', 'rohan@oe-a.test') RETURNING id`,
        [collegeAId]
      );
      stu2APersonId = String(pStu2.rows[0].id);

      const pRest = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Neha', 'Clerk', 'clerk@oe-a.test') RETURNING id`,
        [collegeAId]
      );
      restAPersonId = String(pRest.rows[0].id);

      await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type)
         VALUES ($1, $2, 'FAC-OE-01', $3, 'Professor', 'teaching')`,
        [collegeAId, facAPersonId, deptAId]
      );

      const st1 = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, roll_no, erp_id, prn, status)
         VALUES ($1, $2, 'ADM-OE-001', 'CSE-01', 'ERP-OE-101', 'PRN2026OE0001', 'active') RETURNING id`,
        [collegeAId, stu1APersonId]
      );
      student1AId = String(st1.rows[0].id);

      const st2 = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, roll_no, erp_id, prn, status)
         VALUES ($1, $2, 'ADM-OE-002', 'CSE-02', 'ERP-OE-102', 'PRN2026OE0002', 'active') RETURNING id`,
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
         VALUES ($1, $2, 'admin@oe-a.test', $3, 'active') RETURNING id`,
        [collegeAId, adminAPersonId, pwHash]
      );
      adminAUserId = String(uAdmin.rows[0].id);

      const uFac = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'faculty@oe-a.test', $3, 'active') RETURNING id`,
        [collegeAId, facAPersonId, pwHash]
      );
      facAUserId = String(uFac.rows[0].id);

      const uStu1 = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'ananya@oe-a.test', $3, 'active') RETURNING id`,
        [collegeAId, stu1APersonId, pwHash]
      );
      stu1AUserId = String(uStu1.rows[0].id);

      const uStu2 = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'rohan@oe-a.test', $3, 'active') RETURNING id`,
        [collegeAId, stu2APersonId, pwHash]
      );
      stu2AUserId = String(uStu2.rows[0].id);

      const uRest = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'clerk@oe-a.test', $3, 'active') RETURNING id`,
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
         WHERE code LIKE 'online_exam.%' AND code <> 'online_exam.settings.configure'`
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
         WHERE code LIKE 'online_exam.%.view'
            OR code IN (
              'online_exam.exam_attempt.create',
              'online_exam.exam_attempt.update',
              'online_exam.question_score.create',
              'online_exam.proctor_event.create'
            )`
      );
      stuPerms = stuPermRes.rows.map((r: any) => r.code);
      for (const p of stuPermRes.rows) {
        await query(`INSERT INTO role_permission (institution_id, role_id, permission_id) VALUES ($1, $2, $3)`, [
          collegeAId,
          rStu.rows[0].id,
          p.id,
        ]);
      }

      // ----------------- COLLEGE B (Affiliated College with online_exam ON + own data) -----------------
      const instB = await query(
        `INSERT INTO institution (code, name, type, status)
         VALUES ('test_oe_b', 'Online Exam Affiliated College B', 'affiliated_college', 'active')
         RETURNING id`
      );
      collegeBId = String(instB.rows[0].id);

      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeBId,
        HOST_B,
      ]);

      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'course_management', true), ($1, 'question_bank', true), ($1, 'online_exam', true)`,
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
         VALUES ($1, $2, 'IT-101', 'Operating Systems', 'theory', 'theory', 4.0) RETURNING id`,
        [collegeBId, dB.rows[0].id]
      );
      const offB = await query(
        `INSERT INTO course_offering (institution_id, course_id, term_id, section_id, status)
         VALUES ($1, $2, $3, $4, 'running') RETURNING id`,
        [collegeBId, cB.rows[0].id, tB.rows[0].id, secB.rows[0].id]
      );
      createdB.offeringId = String(offB.rows[0].id);
      createdB.courseId = String(cB.rows[0].id);
      createdB.sectionId = String(secB.rows[0].id);

      const pAdminB = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Suresh', 'PrincipalB', 'admin@oe-b.test') RETURNING id`,
        [collegeBId]
      );
      adminBPersonId = String(pAdminB.rows[0].id);

      const pStuB = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Priya', 'StudentB', 'priya@oe-b.test') RETURNING id`,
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
         VALUES ($1, $2, 'admin@oe-b.test', $3, 'active') RETURNING id`,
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
    deliveryService = new OnlineExamDeliveryService(null as any, new OnlineExamService(null as any));

    // Seed confidential records in College B across every online_exam table for RLS isolation testing
    const bExam = await asB(
      request(app.getHttpServer()).post(`${BASE}/exams`).send({
        offering_id: createdB.offeringId,
        name: 'College B Confidential Operating Systems Online Exam',
        category: 'quiz',
        mode: 'online',
        status: 'draft',
        max_marks: '10.00',
        pass_marks: '4.00',
      })
    );
    expect(bExam.status).toBe(201);
    createdB.examId = bExam.body.id;
    createdB.paperId = bExam.body.primary_paper.id;
    createdB.setId = bExam.body.paper_sets[0].id;

    const bQ = await asB(
      request(app.getHttpServer()).post(`${BASE}/questions`).send({
        exam_id: createdB.examId,
        set_id: createdB.setId,
        course_id: createdB.courseId,
        qtype: 'one_word',
        body: 'College B confidential kernel scheduling algorithm question',
        answer_key: { text: 'CFS' },
        default_marks: '10.00',
        paper_marks: '10.00',
      })
    );
    expect(bQ.status).toBe(201);
    createdB.questionId = bQ.body.id;

    await asB(
      request(app.getHttpServer()).post(`${BASE}/exams/${createdB.examId}/status`).send({ status: 'published' })
    );

    const bAsgn = await asB(
      request(app.getHttpServer()).post(`${BASE}/exam-assignments`).send({
        exam_id: createdB.examId,
        student_id: createdB.studentId,
      })
    );
    expect(bAsgn.status).toBe(201);
    createdB.assignmentId = bAsgn.body.id;

    const bAtt = await asB(
      request(app.getHttpServer()).post(`${BASE}/exam-attempts`).send({
        paper_id: createdB.paperId,
        set_id: createdB.setId,
        student_id: createdB.studentId,
        status: 'in_progress',
      })
    );
    expect(bAtt.status).toBe(201);
    createdB.attemptId = bAtt.body.id;

    const bScore = await asB(
      request(app.getHttpServer()).post(`${BASE}/question-scores`).send({
        attempt_id: createdB.attemptId,
        question_id: createdB.questionId,
        response: { answer: 'CFS' },
        marks: '10.00',
      })
    );
    expect(bScore.status).toBe(201);

    const bProc = await asB(
      request(app.getHttpServer()).post(`${BASE}/proctor-events`).send({
        attempt_id: createdB.attemptId,
        kind: 'tab_switch',
      })
    );
    expect(bProc.status).toBe(201);
    createdB.proctorEventId = bProc.body.id;

    const bRule = await asB(
      request(app.getHttpServer()).post(`${BASE}/learner-level-rules`).send({
        offering_id: createdB.offeringId,
        remedial_assignment: true,
        levels: [
          { name: 'slow', min_pct: 0, max_pct: 40 },
          { name: 'advanced', min_pct: 75, max_pct: 100 },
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
      await cleanupOnlineExamColleges(query);
    });
    await closePools();
  });

  // =========================================================================
  // 1. MODULE SWITCH OFF BY DEFAULT, NAVIGATION & 403 MODULE_DISABLED
  // =========================================================================

  it('1. hides navigation and returns 403 MODULE_DISABLED on all online_exam endpoints when disabled, and appears when enabled', async () => {
    const navOff = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    expect(navOff.status).toBe(200);
    const codesOff = navOff.body.suites.flatMap((s: any) => s.modules.map((m: any) => m.code));
    expect(codesOff).not.toContain('online_exam');

    for (const path of [
      '/overview',
      '/exams',
      '/exam-papers',
      '/questions',
      '/paper-questions',
      '/exam-assignments',
      '/exam-attempts',
      '/question-scores',
      '/proctor-events',
      '/learner-level-rules',
      '/result-analysis',
      '/student/portal',
      '/faculty/portal',
    ]) {
      const res = await asA(request(app.getHttpServer()).get(`${BASE}${path}`));
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('MODULE_DISABLED');
    }

    // Switch online_exam ON for College A
    await withPlatformTransaction(async ({ query }) => {
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'online_exam', true)
         ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
        [collegeAId]
      );
    });

    const navOn = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    expect(navOn.status).toBe(200);
    const codesOn = navOn.body.suites.flatMap((s: any) => s.modules.map((m: any) => m.code));
    expect(codesOn).toContain('online_exam');
  });

  // =========================================================================
  // 2. ROLE-BASED PERMISSION TESTS (Admin, Faculty, Student, Unprivileged)
  // =========================================================================

  it('2. enforces fine-grained permissions per role across Admin, Faculty, Student, and Unprivileged users', async () => {
    // Unprivileged clerk -> 403 MODULE_ACCESS_DENIED on online_exam endpoints
    const clerkOverview = await asA(request(app.getHttpServer()).get(`${BASE}/overview`), restrictedAToken);
    expect(clerkOverview.status).toBe(403);
    expect(clerkOverview.body.code).toBe('MODULE_ACCESS_DENIED');

    // Student can access student portal, cannot create exams or configure settings
    const stuPortal = await asA(request(app.getHttpServer()).get(`${BASE}/student/portal`), student1AToken);
    expect(stuPortal.status).toBe(200);

    const stuCreateExam = await asA(
      request(app.getHttpServer()).post(`${BASE}/exams`).send({
        offering_id: offeringAId,
        name: 'Unauthorized Student Exam',
      }),
      student1AToken
    );
    expect(stuCreateExam.status).toBe(403);
    expect(stuCreateExam.body.code).toBe('PERMISSION_DENIED');

    // Faculty can view overview and create exams, but CANNOT configure module settings / templates / Bloom master
    const facOverview = await asA(request(app.getHttpServer()).get(`${BASE}/overview`), facultyAToken);
    expect(facOverview.status).toBe(200);

    const facSettings = await asA(
      request(app.getHttpServer()).put(`${BASE}/settings`).send({ default_duration_min: 60 }),
      facultyAToken
    );
    expect(facSettings.status).toBe(403);
    expect(facSettings.body.code).toBe('PERMISSION_DENIED');

    const facBloom = await asA(
      request(app.getHttpServer()).post(`${BASE}/bloom-levels`).send({ code: '1', label: 'L1 Custom' }),
      facultyAToken
    );
    expect(facBloom.status).toBe(403);

    // Admin succeeds on settings & Bloom master
    const adminSettings = await asA(
      request(app.getHttpServer()).put(`${BASE}/settings`).send({ default_duration_min: 40 })
    );
    expect(adminSettings.status).toBe(200);
    expect(adminSettings.body.general_settings.default_duration_min).toBe(40);
  });

  // =========================================================================
  // 3. EXAM CREATION, OBJECTIVE QUESTION TYPES, OBE BULK UPDATES, BLOOM MASTER, COPY & PREVIEW
  // =========================================================================

  it('3. creates online exams, adds Single/Multi/TrueFalse/OneWord/Numeric questions, updates Marks/CO/Bloom/PI/Set/Shuffle, copies & previews', async () => {
    // 3a. Online Exam – Bloom’s Level Master Selection via lookup_value
    const bloomList = await asA(request(app.getHttpServer()).get(`${BASE}/bloom-levels`));
    expect(bloomList.status).toBe(200);
    expect(bloomList.body.data.length).toBe(6);

    const bloomUpd = await asA(
      request(app.getHttpServer()).post(`${BASE}/bloom-levels`).send({
        code: '4',
        label: 'L4: Analyze & Decompose',
        sort_order: 4,
        is_active: true,
      })
    );
    expect(bloomUpd.status).toBe(201);
    expect(bloomUpd.body.label).toBe('L4: Analyze & Decompose');

    // 3b. Create Online Exam
    const createEx = await asA(
      request(app.getHttpServer()).post(`${BASE}/exams`).send({
        offering_id: offeringAId,
        name: 'Unit 1 Online Proctored Quiz — Trees & Graphs',
        category: 'quiz',
        scheme: 'regular',
        mode: 'online',
        status: 'draft',
        duration_min: 30,
        max_marks: '10.00',
        pass_marks: '4.00',
        proctoring: true,
        show_result_to_students: true,
        requires_model_answer: true,
      })
    );
    expect(createEx.status).toBe(201);
    createdA.examId = createEx.body.id;
    createdA.paperId = createEx.body.primary_paper.id;
    createdA.setAId = createEx.body.paper_sets[0].id;

    // 3c. Add all objective question types directly into Set A
    const qSingle = await asA(
      request(app.getHttpServer()).post(`${BASE}/questions`).send({
        exam_id: createdA.examId,
        set_id: createdA.setAId,
        qtype: 'mcq_single',
        body: 'What is the tight bottom-up build-heap time complexity?',
        options: [
          { key: 'A', text: 'O(n)' },
          { key: 'B', text: 'O(n log n)' },
          { key: 'C', text: 'O(log n)' },
          { key: 'D', text: 'O(n^2)' },
        ],
        answer_key: { correct: 'A' },
        shuffle_answers: true,
        paper_marks: '2.00',
        default_marks: '2.00',
      })
    );
    expect(qSingle.status).toBe(201);
    createdA.qSingleId = qSingle.body.id;

    const qMulti = await asA(
      request(app.getHttpServer()).post(`${BASE}/questions`).send({
        exam_id: createdA.examId,
        set_id: createdA.setAId,
        qtype: 'mcq_multi',
        body: 'Which recurrences evaluate to Theta(n log n)?',
        options: [
          { key: 'A', text: 'T(n) = 2T(n/2) + n' },
          { key: 'B', text: 'T(n) = 4T(n/4) + 3n' },
          { key: 'C', text: 'T(n) = 2T(n/2) + n^2' },
          { key: 'D', text: 'T(n) = T(n/2) + 1' },
        ],
        answer_key: { correct: ['A', 'B'] },
        paper_marks: '3.00',
        default_marks: '3.00',
      })
    );
    expect(qMulti.status).toBe(201);
    createdA.qMultiId = qMulti.body.id;

    const qTf = await asA(
      request(app.getHttpServer()).post(`${BASE}/questions`).send({
        exam_id: createdA.examId,
        set_id: createdA.setAId,
        qtype: 'true_false',
        body: 'A Red-Black tree with n internal nodes has height <= 2 log2(n+1).',
        answer_key: { correct: true },
        paper_marks: '1.00',
        default_marks: '1.00',
      })
    );
    expect(qTf.status).toBe(201);
    createdA.qTfId = qTf.body.id;

    const qOw = await asA(
      request(app.getHttpServer()).post(`${BASE}/questions`).send({
        exam_id: createdA.examId,
        set_id: createdA.setAId,
        qtype: 'one_word',
        body: 'Name the single-source shortest-path algorithm that detects negative-weight cycles.',
        answer_key: { text: 'Bellman-Ford', accepted: ['Bellman Ford'] },
        paper_marks: '2.00',
        default_marks: '2.00',
      })
    );
    expect(qOw.status).toBe(201);
    createdA.qOwId = qOw.body.id;

    const qNum = await asA(
      request(app.getHttpServer()).post(`${BASE}/questions`).send({
        exam_id: createdA.examId,
        set_id: createdA.setAId,
        qtype: 'numeric',
        body: 'Number of leaf nodes in a full 3-ary tree with 13 internal nodes?',
        answer_key: { numeric: 27, tolerance: 0 },
        paper_marks: '1.50',
        default_marks: '1.50',
      })
    );
    expect(qNum.status).toBe(201);
    createdA.qNumId = qNum.body.id;

    // 3d. Update Questions Marks, CO, Bloom's Level, PI, and Shuffle Answers
    const bulkUpd = await asA(
      request(app.getHttpServer()).post(`${BASE}/questions/bulk-update`).send({
        question_ids: [createdA.qSingleId, createdA.qMultiId, createdA.qTfId, createdA.qOwId, createdA.qNumId],
        co_id: coAId,
        pi_id: piAId,
        bloom_level: 4,
        shuffle_answers: true,
      })
    );
    expect(bulkUpd.status).toBe(201);
    expect(bulkUpd.body.updated_count).toBe(5);

    const updMarks = await asA(
      request(app.getHttpServer())
        .put(`${BASE}/paper-questions/${createdA.setAId}/${createdA.qNumId}`)
        .send({ marks: '2.00' })
    );
    expect(updMarks.status).toBe(200);
    expect(updMarks.body.marks).toBe('2.00');

    // 3e. Copy Question & Update Delete Question (bulk remove extra copy)
    const copiedQ = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/questions/${createdA.qOwId}/copy`)
        .send({ attach_to_set_id: createdA.setAId, marks: '2.00' })
    );
    expect(copiedQ.status).toBe(201);

    const bulkDel = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/paper-questions/bulk-delete`)
        .send({ set_id: createdA.setAId, question_ids: [copiedQ.body.id] })
    );
    expect(bulkDel.status).toBe(201);
    expect(bulkDel.body.deleted_count).toBe(1);

    // 3f. Preview Question Paper verifies 10.00 allocated marks and custom L4 Bloom label
    const prev = await asA(request(app.getHttpServer()).get(`${BASE}/exams/${createdA.examId}/preview`));
    expect(prev.status).toBe(200);
    expect(prev.body.allocated_marks).toBe('10.00');
    expect(prev.body.question_count).toBe(5);
    expect(prev.body.questions[0].bloom_label).toBe('L4: Analyze & Decompose');

    // 3g. Copy Exam & Delete Copied Exam
    const copiedExam = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/exams/${createdA.examId}/copy`)
        .send({ name: 'Copied Practice Online Quiz' })
    );
    expect(copiedExam.status).toBe(201);
    expect(copiedExam.body.questions.length).toBe(5);

    const delCopy = await asA(request(app.getHttpServer()).delete(`${BASE}/exams/${copiedExam.body.id}`));
    expect(delCopy.status).toBe(200);
    expect(delCopy.body.deleted).toBe(true);

    // 3h. Publish main Online Exam
    const pub = await asA(
      request(app.getHttpServer()).post(`${BASE}/exams/${createdA.examId}/status`).send({ status: 'published' })
    );
    expect(pub.status).toBe(201);
    expect(pub.body.status).toBe('published');
  });

  // =========================================================================
  // 4. BUSINESS RULE 1 & BUSINESS RULE 2 (Unit + API End-to-End Verification)
  // =========================================================================

  it('4. enforces Business Rule 1 (objective answers auto-scored on submit) and Business Rule 2 (proctoring events logged, NEVER auto-fail)', async () => {
    // 4a. Unit tests on OnlineExamDeliveryService.scoreObjectiveQuestion
    expect(deliveryService.scoreObjectiveQuestion('mcq_single', { correct: 'A' }, { answer: 'a' }, '2.00').marks).toBe(
      '2.00'
    );
    expect(deliveryService.scoreObjectiveQuestion('mcq_single', { correct: 'A' }, { answer: 'C' }, '2.00').marks).toBe(
      '0.00'
    );
    expect(
      deliveryService.scoreObjectiveQuestion('mcq_multi', { correct: ['A', 'B'] }, { answer: ['b', 'a'] }, '3.00').marks
    ).toBe('3.00');
    expect(
      deliveryService.scoreObjectiveQuestion('mcq_multi', { correct: ['A', 'B'] }, { answer: ['A'] }, '3.00').marks
    ).toBe('0.00');
    expect(
      deliveryService.scoreObjectiveQuestion('true_false', { correct: true }, { answer: 'true' }, '1.00').marks
    ).toBe('1.00');
    expect(
      deliveryService.scoreObjectiveQuestion(
        'one_word',
        { text: 'Bellman-Ford', accepted: ['Bellman Ford'] },
        { answer: 'bellman ford' },
        '2.00'
      ).marks
    ).toBe('2.00');
    expect(
      deliveryService.scoreObjectiveQuestion('numeric', { numeric: 27, tolerance: 0 }, { answer: '27' }, '2.00').marks
    ).toBe('2.00');

    // 4b. Assign Exam to Division A and verify Enhanced Assign Exam Dashboard with ERP ID & PRN visibility
    const asgn = await asA(
      request(app.getHttpServer()).post(`${BASE}/exam-assignments`).send({
        exam_id: createdA.examId,
        section_id: sectionAId,
        opens_at: new Date(Date.now() - 3600000).toISOString(),
        closes_at: new Date(Date.now() + 7 * 86400000).toISOString(),
      })
    );
    expect(asgn.status).toBe(201);
    createdA.sectionAssignmentId = asgn.body.id;

    const dashBefore = await asA(
      request(app.getHttpServer()).get(`${BASE}/exams/${createdA.examId}/assign-dashboard?search=ERP-OE-101`)
    );
    expect(dashBefore.status).toBe(200);
    expect(dashBefore.body.students.length).toBe(1);
    expect(dashBefore.body.students[0].erp_id).toBe('ERP-OE-101');
    expect(dashBefore.body.students[0].prn).toBe('PRN2026OE0001');

    // 4c. Student 1 (Ananya — Advanced Learner) starts exam; verify answer_key is NOT leaked
    const start1 = await asA(
      request(app.getHttpServer()).post(`${BASE}/student/exams/${createdA.examId}/start`).send({}),
      student1AToken
    );
    expect(start1.status).toBe(201);
    expect(start1.body.status).toBe('in_progress');
    expect(start1.body.questions.length).toBe(5);
    expect(start1.body.questions[0].answer_key).toBeUndefined();
    createdA.attempt1Id = start1.body.attempt_id;

    // 4d. Log multiple Proctoring Events across kinds during solving -> MUST NEVER auto-fail!
    for (const kind of ['tab_switch', 'fullscreen_exit', 'face_missing', 'multiple_faces', 'copy_paste', 'snapshot'] as const) {
      const pEv = await asA(
        request(app.getHttpServer())
          .post(`${BASE}/student/attempts/${createdA.attempt1Id}/proctor-events`)
          .send({
            kind,
            ...(kind === 'snapshot' ? { snapshot_file_name: 'ananya_proctor_snap.jpg' } : {}),
          }),
        student1AToken
      );
      expect(pEv.status).toBe(201);
      expect(pEv.body.auto_failed).toBe(false);
      expect(pEv.body.attempt_status).toBe('in_progress');
    }

    // Save draft answer & submit all 5 correct objective responses -> MUST earn full 10.00 / 10.00 marks despite 6 proctor events!
    const save1 = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/student/attempts/${createdA.attempt1Id}/answer`)
        .send({ question_id: createdA.qSingleId, response: { answer: 'A' } }),
      student1AToken
    );
    expect(save1.status).toBe(201);

    const submit1 = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/student/attempts/${createdA.attempt1Id}/submit`)
        .send({
          answers: [
            { question_id: createdA.qSingleId, response: { answer: 'A' } },
            { question_id: createdA.qMultiId, response: { answer: ['B', 'A'] } },
            { question_id: createdA.qTfId, response: { answer: true } },
            { question_id: createdA.qOwId, response: { answer: 'bellman-ford' } },
            { question_id: createdA.qNumId, response: { answer: 27 } },
          ],
        }),
      student1AToken
    );
    expect(submit1.status).toBe(201);
    expect(submit1.body.auto_scored).toBe(true);
    expect(submit1.body.auto_failed_by_proctoring).toBe(false);
    expect(submit1.body.proctor_events_logged).toBe(6);
    expect(submit1.body.status).toBe('graded');
    expect(submit1.body.total_marks).toBe('10.00');
    expect(submit1.body.percentage).toBe('100.00');
    expect(submit1.body.is_pass).toBe(true);

    // 4e. Student 2 (Rohan — Slow Learner) starts and submits with 3.00 / 10.00 (30.00%)
    const start2 = await asA(
      request(app.getHttpServer()).post(`${BASE}/student/exams/${createdA.examId}/start`).send({}),
      student2AToken
    );
    expect(start2.status).toBe(201);
    createdA.attempt2Id = start2.body.attempt_id;

    const submit2 = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/student/attempts/${createdA.attempt2Id}/submit`)
        .send({
          answers: [
            { question_id: createdA.qSingleId, response: { answer: 'A' } }, // 2.00
            { question_id: createdA.qMultiId, response: { answer: ['C'] } }, // 0.00
            { question_id: createdA.qTfId, response: { answer: true } }, // 1.00
            { question_id: createdA.qOwId, response: { answer: 'Prim' } }, // 0.00
            { question_id: createdA.qNumId, response: { answer: 12 } }, // 0.00
          ],
        }),
      student2AToken
    );
    expect(submit2.status).toBe(201);
    expect(submit2.body.total_marks).toBe('3.00');
    expect(submit2.body.percentage).toBe('30.00');
    expect(submit2.body.is_pass).toBe(false);
  });

  // =========================================================================
  // 5. RESULT ANALYSIS, SLOW/ADVANCED LEARNER RULES, REMEDIAL LEARNING & FACULTY APP
  // =========================================================================

  it('5. computes Student Performance, Question-wise Analysis, Slow/Advanced Learner Analysis, Remedial Assignments, and Faculty App details', async () => {
    // Configure learner_level_rule
    const ruleRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/learner-level-rules`).send({
        offering_id: offeringAId,
        remedial_assignment: true,
        levels: [
          { name: 'slow', label: 'Slow Learner', min_pct: 0, max_pct: 40 },
          { name: 'average', label: 'Average Learner', min_pct: 40.01, max_pct: 74.99 },
          { name: 'advanced', label: 'Advanced Learner', min_pct: 75, max_pct: 100 },
        ],
      })
    );
    expect(ruleRes.status).toBe(201);
    createdA.ruleId = ruleRes.body.id;

    const analysis = await asA(
      request(app.getHttpServer()).get(`${BASE}/result-analysis?exam_id=${createdA.examId}`)
    );
    expect(analysis.status).toBe(200);
    expect(analysis.body.kpis.completed_attempts).toBe(2);
    expect(analysis.body.kpis.advanced_learners_count).toBe(1);
    expect(analysis.body.kpis.slow_learners_count).toBe(1);
    expect(analysis.body.question_wise_analysis.length).toBe(5);
    // Q1 was answered correctly by both students -> 100.00% accuracy
    const q1Stat = analysis.body.question_wise_analysis.find((q: any) => q.question_id === createdA.qSingleId);
    expect(q1Stat.accuracy_pct).toBe('100.00');

    // Assignment-Based Remedial Learning for Slow Learners (Student 2: Rohan)
    const rem = await asA(
      request(app.getHttpServer()).post(`${BASE}/exam-assignments/remedial`).send({
        source_exam_id: createdA.examId,
        remedial_title: 'Remedial Assignment — Unit 1 Trees Recovery',
      })
    );
    expect(rem.status).toBe(201);
    expect(rem.body.assigned_count).toBe(1);
    expect(rem.body.assigned_slow_learner_ids).toContain(student2AId);

    // Student 2 sees the Remedial Assignment in Student Portal (and Semesters/Courses for Student App!)
    const stu2Portal = await asA(request(app.getHttpServer()).get(`${BASE}/student/portal`), student2AToken);
    expect(stu2Portal.status).toBe(200);
    expect(stu2Portal.body.overview.remedial_count).toBeGreaterThanOrEqual(1);
    expect(stu2Portal.body.semesters.length).toBeGreaterThanOrEqual(1);

    // Faculty App Portal & Details Page Dossier
    const facPortal = await asA(request(app.getHttpServer()).get(`${BASE}/faculty/portal`), facultyAToken);
    expect(facPortal.status).toBe(200);
    expect(facPortal.body.exams.length).toBeGreaterThanOrEqual(2);

    const facDetail = await asA(
      request(app.getHttpServer()).get(`${BASE}/faculty/exams/${createdA.examId}`),
      facultyAToken
    );
    expect(facDetail.status).toBe(200);
    expect(facDetail.body.assignment_and_proctoring.student_summary.total_proctor_events).toBe(6);
  });

  // =========================================================================
  // 6. IMPORTS (TEMPLATES + ERRORS + ROUND TRIPS), EXPORTS, WORKER PDF & AUDIT LOG
  // =========================================================================

  it('6. supports CSV templates, validation error CSVs, round-trip imports, filtered exports, editable document_template worker PDF & audit_log', async () => {
    // 6a. Bulk Question CSV Import + Template + Error File + Filtered Export
    const qTmpl = await asA(request(app.getHttpServer()).get(`${BASE}/questions/import/template`));
    expect(qTmpl.status).toBe(200);
    expect(qTmpl.text).toContain('course_code,qtype,body');

    const qCsv = [
      'course_code,qtype,body,option_a,option_b,option_c,option_d,correct_answer,marks,bloom_level,co_code,pi_code,shuffle_answers,explanation',
      'CSE-201,one_word,"Name the tree invented by Adelson-Velsky and Landis.",,,,,AVL,2.00,2,CO1,1.1.1,false,"Height-balanced BST."',
      'UNKNOWN-999,one_word,"Invalid course row",,,,,X,2.00,2,,,,false,""',
    ].join('\n');

    const qImp = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/questions/import`)
        .send({ csv: qCsv, exam_id: createdA.examId, set_id: createdA.setAId })
    );
    expect(qImp.status).toBe(201);
    expect(qImp.body.imported_rows).toBe(1);
    expect(qImp.body.error_count).toBe(1);

    const qErr = await asA(
      request(app.getHttpServer()).get(`${BASE}/import-jobs/${qImp.body.import_job_id}/errors`)
    );
    expect(qErr.status).toBe(200);
    expect(qErr.text).toContain('UNKNOWN-999');

    const qExp = await asA(
      request(app.getHttpServer()).get(`${BASE}/questions/export?qtype=one_word&search=Adelson-Velsky`)
    );
    expect(qExp.status).toBe(200);
    expect(qExp.body.total).toBe(1);
    expect(qExp.body.csv).toContain('Adelson-Velsky');

    // 6b. Exam Assignments CSV Import + Template + Error File + Filtered Export
    const aTmpl = await asA(request(app.getHttpServer()).get(`${BASE}/exam-assignments/import/template`));
    expect(aTmpl.status).toBe(200);
    expect(aTmpl.text).toContain('exam_id,erp_id,prn,section_name');

    const aCsv = [
      'exam_id,erp_id,prn,section_name,opens_at,closes_at',
      `${createdA.examId},ERP-OE-101,PRN2026OE0001,,2026-12-14T00:00:00Z,2026-12-31T23:59:59Z`,
      `${createdA.examId},NON-EXISTENT-ERP,,,2026-12-14T00:00:00Z,2026-12-31T23:59:59Z`,
    ].join('\n');

    const aImp = await asA(request(app.getHttpServer()).post(`${BASE}/exam-assignments/import`).send({ csv: aCsv }));
    expect(aImp.status).toBe(201);
    expect(aImp.body.imported_rows).toBe(1);
    expect(aImp.body.error_count).toBe(1);

    const aErr = await asA(
      request(app.getHttpServer()).get(`${BASE}/import-jobs/${aImp.body.import_job_id}/errors`)
    );
    expect(aErr.status).toBe(200);
    expect(aErr.text).toContain('NON-EXISTENT-ERP');

    const aExp = await asA(
      request(app.getHttpServer()).get(`${BASE}/exam-assignments/export?search=ERP-OE-101`)
    );
    expect(aExp.status).toBe(200);
    expect(aExp.body.csv).toContain('ERP-OE-101');

    // 6c. Editable document_template & Worker PDF Rendering
    const tmplRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/templates`).send({
        name: 'Custom Online Exam COE Result & Question Dossier',
        orientation: 'portrait',
        header_html: '<header><h1>{{institute_name}} [ONLINE EXAM DOSSIER] — {{report_title}}</h1></header>',
        body_html: '<main>{{summary_html}}{{content_html}}</main>',
        footer_html: '<footer>Printed {{printed_timestamp}}</footer>',
        is_default: true,
      })
    );
    expect(tmplRes.status).toBe(201);

    const printPaper = await asA(
      request(app.getHttpServer()).post(`${BASE}/print`).send({
        print_type: 'question_paper',
        exam_id: createdA.examId,
        template_id: tmplRes.body.id,
        include_answer_key: true,
      })
    );
    expect(printPaper.status).toBe(201);
    expect(printPaper.body.rendered_html).toContain('[ONLINE EXAM DOSSIER]');

    const printResults = await asA(
      request(app.getHttpServer()).post(`${BASE}/print`).send({
        print_type: 'result_analysis',
        exam_id: createdA.examId,
        template_id: tmplRes.body.id,
      })
    );
    expect(printResults.status).toBe(201);
    expect(printResults.body.rendered_html).toContain('ERP-OE-101');

    const workerPdf = await renderDocumentTemplateToPdf({
      institutionId: collegeAId,
      exportJobId: printResults.body.export_job_id,
      templateId: printResults.body.template_id,
      reportCode: 'print_online_exam_result_analysis',
      orientation: 'portrait',
      renderedHtml: printResults.body.rendered_html,
    });
    expect(workerPdf.status).toBe('done');
    expect(Buffer.from(workerPdf.pdfBase64, 'base64').toString('utf8')).toContain('%PDF-1.4');

    // 6d. Verify audit_log recorded mutating writes
    await withTenantTransaction(collegeAId, async ({ query }) => {
      const aud = await query(`SELECT COUNT(*)::int AS cnt FROM audit_log WHERE entity LIKE 'online-exam%'`);
      expect(aud.rows[0].cnt).toBeGreaterThan(0);
    });
  });

  // =========================================================================
  // 7. TWO-COLLEGE ROW-LEVEL SECURITY (RLS) ISOLATION ACROSS ALL 9 TABLES
  // =========================================================================

  it('7. strictly isolates every online_exam table and endpoint between College A and College B', async () => {
    // Listing endpoints in College A never leak College B records
    const exA = await asA(request(app.getHttpServer()).get(`${BASE}/exams`));
    expect(exA.body.data.some((r: any) => r.id === createdB.examId)).toBe(false);

    const epA = await asA(request(app.getHttpServer()).get(`${BASE}/exam-papers`));
    expect(epA.body.data.some((r: any) => r.id === createdB.paperId)).toBe(false);

    const qA = await asA(request(app.getHttpServer()).get(`${BASE}/questions`));
    expect(qA.body.data.some((r: any) => r.id === createdB.questionId)).toBe(false);

    const pqA = await asA(request(app.getHttpServer()).get(`${BASE}/paper-questions`));
    expect(pqA.body.data.some((r: any) => r.set_id === createdB.setId)).toBe(false);

    const asgnA = await asA(request(app.getHttpServer()).get(`${BASE}/exam-assignments`));
    expect(asgnA.body.data.some((r: any) => r.id === createdB.assignmentId)).toBe(false);

    const attA = await asA(request(app.getHttpServer()).get(`${BASE}/exam-attempts`));
    expect(attA.body.data.some((r: any) => r.id === createdB.attemptId)).toBe(false);

    const qsA = await asA(request(app.getHttpServer()).get(`${BASE}/question-scores`));
    expect(qsA.body.data.some((r: any) => r.attempt_id === createdB.attemptId)).toBe(false);

    const peA = await asA(request(app.getHttpServer()).get(`${BASE}/proctor-events`));
    expect(peA.body.data.some((r: any) => r.id === createdB.proctorEventId)).toBe(false);

    const ruleA = await asA(request(app.getHttpServer()).get(`${BASE}/learner-level-rules`));
    expect(ruleA.body.data.some((r: any) => r.id === createdB.ruleId)).toBe(false);

    // Cross-tenant GET / PUT / DELETE targeting College B IDs from College A -> 404
    expect((await asA(request(app.getHttpServer()).get(`${BASE}/exams/${createdB.examId}`))).status).toBe(404);
    expect((await asA(request(app.getHttpServer()).get(`${BASE}/exams/${createdB.examId}/details`))).status).toBe(404);
    expect((await asA(request(app.getHttpServer()).delete(`${BASE}/exams/${createdB.examId}`))).status).toBe(404);
    expect((await asA(request(app.getHttpServer()).get(`${BASE}/exam-papers/${createdB.paperId}`))).status).toBe(404);
    expect((await asA(request(app.getHttpServer()).get(`${BASE}/questions/${createdB.questionId}`))).status).toBe(404);
    expect(
      (
        await asA(
          request(app.getHttpServer()).get(`${BASE}/paper-questions/${createdB.setId}/${createdB.questionId}`)
        )
      ).status
    ).toBe(404);
    expect(
      (await asA(request(app.getHttpServer()).get(`${BASE}/exam-assignments/${createdB.assignmentId}`))).status
    ).toBe(404);
    expect((await asA(request(app.getHttpServer()).get(`${BASE}/exam-attempts/${createdB.attemptId}`))).status).toBe(
      404
    );
    expect(
      (
        await asA(
          request(app.getHttpServer()).get(`${BASE}/question-scores/${createdB.attemptId}/${createdB.questionId}`)
        )
      ).status
    ).toBe(404);
    expect((await asA(request(app.getHttpServer()).get(`${BASE}/proctor-events/${createdB.proctorEventId}`))).status).toBe(
      404
    );
    expect((await asA(request(app.getHttpServer()).get(`${BASE}/learner-level-rules/${createdB.ruleId}`))).status).toBe(
      404
    );

    // College B still sees its own records intact
    const bOwnExam = await asB(request(app.getHttpServer()).get(`${BASE}/exams/${createdB.examId}`));
    expect(bOwnExam.status).toBe(200);
    expect(bOwnExam.body.name).toContain('College B Confidential');

    // Direct PostgreSQL app_tenant RLS leak check across all 9 tables listed in Prompt 24
    const rlsTables = [
      'exam',
      'exam_paper',
      'question',
      'exam_assignment',
      'exam_attempt',
      'question_score',
      'proctor_event',
      'learner_level_rule',
      'paper_question',
    ];
    await withTenantTransaction(collegeAId, async ({ query }) => {
      for (const tbl of rlsTables) {
        const leak = await query(`SELECT COUNT(*)::int AS cnt FROM ${tbl} WHERE institution_id = $1`, [collegeBId]);
        expect(leak.rows[0].cnt, `RLS leak detected on table ${tbl}`).toBe(0);
      }
    });
  });
});
