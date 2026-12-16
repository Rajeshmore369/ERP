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
const BASE = '/api/v1/mentoring';
const HOST_A = 'mentoring-a.test';
const HOST_B = 'mentoring-b.test';

async function cleanupMentoringTestColleges(query: any) {
  const insts = await query(
    "SELECT id FROM institution WHERE code IN ('test_ment_a', 'test_ment_b')"
  );
  const ids = insts.rows.map((r: any) => r.id);
  if (ids.length === 0) return;
  const del = (sql: string) => query(sql, [ids]);

  await del('DELETE FROM audit_log WHERE institution_id = ANY($1)');
  await del('DELETE FROM notification WHERE institution_id = ANY($1)');
  await del('DELETE FROM message WHERE institution_id = ANY($1)');
  await del('DELETE FROM workflow_action WHERE institution_id = ANY($1)');
  await del('DELETE FROM mentee_transfer WHERE institution_id = ANY($1)');
  await del('DELETE FROM workflow_instance WHERE institution_id = ANY($1)');
  await del('DELETE FROM workflow_definition WHERE institution_id = ANY($1)');
  await del('DELETE FROM mentoring_response WHERE institution_id = ANY($1)');
  await del('DELETE FROM mentoring_participant WHERE institution_id = ANY($1)');
  await del('DELETE FROM mentoring_meeting WHERE institution_id = ANY($1)');
  await del('DELETE FROM mentor_assignment WHERE institution_id = ANY($1)');
  await del('DELETE FROM mentoring_question WHERE institution_id = ANY($1)');
  await del('DELETE FROM mentoring_guideline WHERE institution_id = ANY($1)');

  // Cross-module 360 test fixtures cleanup
  await del('DELETE FROM feedback_response WHERE institution_id = ANY($1)');
  await del('DELETE FROM feedback_survey WHERE institution_id = ANY($1)');
  await del('DELETE FROM feedback_type WHERE institution_id = ANY($1)');
  await del('DELETE FROM event_participant WHERE institution_id = ANY($1)');
  await del('DELETE FROM event WHERE institution_id = ANY($1)');
  await del('DELETE FROM library_fine WHERE institution_id = ANY($1)');
  await del('DELETE FROM library_loan WHERE institution_id = ANY($1)');
  await del('DELETE FROM library_member WHERE institution_id = ANY($1)');
  await del('DELETE FROM library_copy WHERE institution_id = ANY($1)');
  await del('DELETE FROM library_title WHERE institution_id = ANY($1)');
  await del('DELETE FROM lms_enrollment WHERE institution_id = ANY($1)');
  await del('DELETE FROM lms_course WHERE institution_id = ANY($1)');
  await del('DELETE FROM fee_invoice WHERE institution_id = ANY($1)');
  await del('DELETE FROM fee_head WHERE institution_id = ANY($1)');
  await del('DELETE FROM assignment_submission WHERE institution_id = ANY($1)');
  await del('DELETE FROM assignment WHERE institution_id = ANY($1)');
  await del('DELETE FROM term_result WHERE institution_id = ANY($1)');
  await del('DELETE FROM exam_attempt WHERE institution_id = ANY($1)');
  await del('DELETE FROM exam_paper WHERE institution_id = ANY($1)');
  await del('DELETE FROM exam WHERE institution_id = ANY($1)');
  await del('DELETE FROM attendance_record WHERE institution_id = ANY($1)');
  await del('DELETE FROM class_session WHERE institution_id = ANY($1)');
  await del('DELETE FROM student_enrollment WHERE institution_id = ANY($1)');
  await del('DELETE FROM course_offering WHERE institution_id = ANY($1)');
  await del('DELETE FROM course WHERE institution_id = ANY($1)');
  await del('DELETE FROM section WHERE institution_id = ANY($1)');
  await del('DELETE FROM batch WHERE institution_id = ANY($1)');
  await del('DELETE FROM term WHERE institution_id = ANY($1)');
  await del('DELETE FROM academic_year WHERE institution_id = ANY($1)');

  await del('DELETE FROM module_setting WHERE institution_id = ANY($1)');
  await del('DELETE FROM import_job WHERE institution_id = ANY($1)');
  await del('DELETE FROM export_job WHERE institution_id = ANY($1)');
  await del('DELETE FROM document_template WHERE institution_id = ANY($1)');
  await del('DELETE FROM stored_file WHERE institution_id = ANY($1)');
  await del('DELETE FROM student WHERE institution_id = ANY($1)');
  await del('DELETE FROM employee WHERE institution_id = ANY($1)');
  await del('DELETE FROM program WHERE institution_id = ANY($1)');
  await del('DELETE FROM department WHERE institution_id = ANY($1)');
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

describe('Prompt 32: Mentoring (mentoring) Module Suite', () => {
  let app: INestApplication;

  let collegeAId: string;
  let collegeBId: string;
  let termAId: string;
  let sectionAId: string;
  let offeringAId: string;
  let mentor1AId: string;
  let mentor2AId: string;
  let student1AId: string;
  let student2AId: string;
  let student1PersonAId: string;

  let adminAToken: string;
  let facultyMentorAToken: string;
  let student1AToken: string;
  let viewerAToken: string;
  let restrictedAToken: string;
  let adminBToken: string;

  const state: Record<string, any> = {};

  const asA = (req: request.Test, token = adminAToken) =>
    req.set('Host', HOST_A).set('Authorization', `Bearer ${token}`);
  const asB = (req: request.Test, token = adminBToken) =>
    req.set('Host', HOST_B).set('Authorization', `Bearer ${token}`);

  beforeAll(async () => {
    const pwHash = await bcrypt.hash('Password@123', 10);

    await withPlatformTransaction(async ({ query }) => {
      await cleanupMentoringTestColleges(query);

      // ----------------- COLLEGE A (Autonomous, starts with mentoring OFF) -----------------
      const instA = await query(
        `INSERT INTO institution (code, name, type, status)
         VALUES ('test_ment_a', 'Mentoring Autonomous College A', 'autonomous_college', 'active')
         RETURNING id`
      );
      collegeAId = String(instA.rows[0].id);
      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeAId,
        HOST_A,
      ]);

      const ayA = await query(
        `INSERT INTO academic_year (institution_id, label, starts_on, ends_on, is_current)
         VALUES ($1, '2026-27', '2026-06-01', '2027-05-31', true) RETURNING id`,
        [collegeAId]
      );
      const tA = await query(
        `INSERT INTO term (institution_id, academic_year_id, name, seq, starts_on, ends_on)
         VALUES ($1, $2, 'Semester 4', 4, '2026-07-01', '2026-12-31') RETURNING id`,
        [collegeAId, ayA.rows[0].id]
      );
      termAId = String(tA.rows[0].id);

      const dA = await query(
        `INSERT INTO department (institution_id, code, name)
         VALUES ($1, 'CSE', 'Computer Science & Engineering') RETURNING id`,
        [collegeAId]
      );
      const progA = await query(
        `INSERT INTO program (institution_id, department_id, code, name, level, duration_terms, sanctioned_intake, is_active)
         VALUES ($1, $2, 'BTECH-CSE', 'B.Tech Computer Science', 'ug', 8, 120, true) RETURNING id`,
        [collegeAId, dA.rows[0].id]
      );
      const batchA = await query(
        `INSERT INTO batch (institution_id, program_id, start_year, end_year)
         VALUES ($1, $2, 2024, 2028) RETURNING id`,
        [collegeAId, progA.rows[0].id]
      );
      const secA = await query(
        `INSERT INTO section (institution_id, batch_id, term_id, name)
         VALUES ($1, $2, $3, 'Section A') RETURNING id`,
        [collegeAId, batchA.rows[0].id, tA.rows[0].id]
      );
      sectionAId = String(secA.rows[0].id);

      const cA = await query(
        `INSERT INTO course (institution_id, department_id, code, title, course_type, course_kind, credits)
         VALUES ($1, $2, 'CSE-302', 'Operating Systems', 'theory', 'theory', 4.0) RETURNING id`,
        [collegeAId, dA.rows[0].id]
      );
      const offA = await query(
        `INSERT INTO course_offering (institution_id, course_id, term_id, section_id, status)
         VALUES ($1, $2, $3, $4, 'running') RETURNING id`,
        [collegeAId, cA.rows[0].id, tA.rows[0].id, secA.rows[0].id]
      );
      offeringAId = String(offA.rows[0].id);

      // Users & Persons in College A
      const pAdmin = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Rajesh', 'Dean', 'admin@ment-a.test') RETURNING id`,
        [collegeAId]
      );
      const uAdmin = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin@ment-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pAdmin.rows[0].id, pwHash]
      );

      const pMent1 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Ananya', 'Rao', 'ananya.mentor@ment-a.test') RETURNING id`,
        [collegeAId]
      );
      const uMent1 = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'ananya.mentor@ment-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pMent1.rows[0].id, pwHash]
      );
      const eMent1 = await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type)
         VALUES ($1, $2, 'FAC-MA-01', $3, 'Associate Professor', 'teaching') RETURNING id`,
        [collegeAId, pMent1.rows[0].id, dA.rows[0].id]
      );
      mentor1AId = String(eMent1.rows[0].id);

      const pMent2 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Karthik', 'Iyer', 'karthik.mentor@ment-a.test') RETURNING id`,
        [collegeAId]
      );
      const eMent2 = await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type)
         VALUES ($1, $2, 'FAC-MA-02', $3, 'Assistant Professor', 'teaching') RETURNING id`,
        [collegeAId, pMent2.rows[0].id, dA.rows[0].id]
      );
      mentor2AId = String(eMent2.rows[0].id);

      // Deliberately assign serial_no = 25 to student 1 and serial_no = 7 to student 2
      // to prove "Mentees Display Order Based on Admission Serial Number"
      const pStu1 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Sneha', 'Kulkarni', 'sneha.stu@ment-a.test') RETURNING id`,
        [collegeAId]
      );
      student1PersonAId = String(pStu1.rows[0].id);
      const uStu1 = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'sneha.stu@ment-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pStu1.rows[0].id, pwHash]
      );
      const s1 = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, roll_no, serial_no, status)
         VALUES ($1, $2, 'ADM-MA-025', 'CSE-25', 25, 'active') RETURNING id`,
        [collegeAId, pStu1.rows[0].id]
      );
      student1AId = String(s1.rows[0].id);

      const pStu2 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Dev', 'Patel', 'dev.stu@ment-a.test') RETURNING id`,
        [collegeAId]
      );
      const s2 = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, roll_no, serial_no, status)
         VALUES ($1, $2, 'ADM-MA-007', 'CSE-07', 7, 'active') RETURNING id`,
        [collegeAId, pStu2.rows[0].id]
      );
      student2AId = String(s2.rows[0].id);

      await query(
        `INSERT INTO student_enrollment (institution_id, student_id, section_id, status)
         VALUES ($1, $2, $4, 'active'), ($1, $3, $4, 'active')`,
        [collegeAId, student1AId, student2AId, sectionAId]
      );

      const pViewer = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Observer', 'Staff', 'viewer@ment-a.test') RETURNING id`,
        [collegeAId]
      );
      const uViewer = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'viewer@ment-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pViewer.rows[0].id, pwHash]
      );

      const pRestricted = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'NoAccess', 'Clerk', 'noaccess@ment-a.test') RETURNING id`,
        [collegeAId]
      );
      const uRestricted = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'noaccess@ment-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pRestricted.rows[0].id, pwHash]
      );

      // ----------------- COLLEGE B (Affiliated, mentoring ON) -----------------
      const instB = await query(
        `INSERT INTO institution (code, name, type, status)
         VALUES ('test_ment_b', 'Mentoring Affiliated College B', 'affiliated_college', 'active')
         RETURNING id`
      );
      collegeBId = String(instB.rows[0].id);
      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeBId,
        HOST_B,
      ]);
      await query(`INSERT INTO tenant_module (institution_id, module_code, enabled) VALUES ($1, 'mentoring', true)`, [
        collegeBId,
      ]);

      const pAdminB = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Principal', 'CollegeB', 'admin@ment-b.test') RETURNING id`,
        [collegeBId]
      );
      const uAdminB = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin@ment-b.test', $3, 'active') RETURNING id`,
        [collegeBId, pAdminB.rows[0].id, pwHash]
      );

      // Sign JWT tokens per role
      adminAToken = jwt.sign(
        {
          sub: String(uAdmin.rows[0].id),
          userId: String(uAdmin.rows[0].id),
          institutionId: collegeAId,
          roles: ['College admin'],
          permissions: ['*'],
        },
        JWT_SECRET,
        { expiresIn: '2h' }
      );

      facultyMentorAToken = jwt.sign(
        {
          sub: String(uMent1.rows[0].id),
          userId: String(uMent1.rows[0].id),
          institutionId: collegeAId,
          roles: ['Faculty Mentor'],
          permissions: [
            'mentoring.mentor_assignment.view',
            'mentoring.mentor_assignment.update',
            'mentoring.mentoring_meeting.view',
            'mentoring.mentoring_meeting.create',
            'mentoring.mentoring_meeting.update',
            'mentoring.mentoring_participant.view',
            'mentoring.mentoring_participant.create',
            'mentoring.mentoring_participant.update',
            'mentoring.mentoring_participant.delete',
            'mentoring.mentoring_question.view',
            'mentoring.mentoring_response.view',
            'mentoring.mentoring_response.create',
            'mentoring.mentoring_response.update',
            'mentoring.mentoring_guideline.view',
            'mentoring.mentee_transfer.view',
            'mentoring.mentee_transfer.create',
          ],
        },
        JWT_SECRET,
        { expiresIn: '2h' }
      );

      student1AToken = jwt.sign(
        {
          sub: String(uStu1.rows[0].id),
          userId: String(uStu1.rows[0].id),
          institutionId: collegeAId,
          roles: ['Student'],
          permissions: [
            'mentoring.mentoring_meeting.view',
            'mentoring.mentoring_response.create',
            'mentoring.mentee_transfer.create',
          ],
        },
        JWT_SECRET,
        { expiresIn: '2h' }
      );

      viewerAToken = jwt.sign(
        {
          sub: String(uViewer.rows[0].id),
          userId: String(uViewer.rows[0].id),
          institutionId: collegeAId,
          roles: ['Auditor'],
          permissions: [
            'mentoring.mentor_assignment.view',
            'mentoring.mentoring_meeting.view',
            'mentoring.mentoring_participant.view',
            'mentoring.mentoring_question.view',
            'mentoring.mentoring_response.view',
            'mentoring.mentoring_guideline.view',
            'mentoring.mentee_transfer.view',
          ],
        },
        JWT_SECRET,
        { expiresIn: '2h' }
      );

      restrictedAToken = jwt.sign(
        {
          sub: String(uRestricted.rows[0].id),
          userId: String(uRestricted.rows[0].id),
          institutionId: collegeAId,
          roles: ['FrontDesk'],
          permissions: ['notice_board.notice.view'],
        },
        JWT_SECRET,
        { expiresIn: '2h' }
      );

      adminBToken = jwt.sign(
        {
          sub: String(uAdminB.rows[0].id),
          userId: String(uAdminB.rows[0].id),
          institutionId: collegeBId,
          roles: ['College admin'],
          permissions: ['*'],
        },
        JWT_SECRET,
        { expiresIn: '2h' }
      );
    });

    app = await NestFactory.create(AppModule, { logger: false });
    app.setGlobalPrefix('api/v1');
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
      })
    );
    await app.init();
  }, 60000);

  afterAll(async () => {
    if (app) await app.close();
    try {
      await withPlatformTransaction(async ({ query }) => {
        await cleanupMentoringTestColleges(query);
      });
    } catch {
      // ignore cleanup errors
    }
    await closePools();
  });

  // =========================================================================
  // 1. MODULE SWITCH & NAVIGATION VISIBILITY
  // =========================================================================

  it('1. Module off by default: navigation hides mentoring and all mentoring endpoints return 403 MODULE_DISABLED', async () => {
    const navRes = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    expect(navRes.status).toBe(200);
    const allCodes = (navRes.body.suites || []).flatMap((s: any) => s.modules.map((m: any) => m.code));
    expect(allCodes).not.toContain('mentoring');

    for (const ep of ['/overview', '/meetings', '/questions', '/assignments', '/guidelines', '/transfers']) {
      const res = await asA(request(app.getHttpServer()).get(`${BASE}${ep}`));
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('MODULE_DISABLED');
    }
  });

  it('2. Switching mentoring ON makes it appear in navigation and unlocks endpoints', async () => {
    await withPlatformTransaction(async ({ query }) => {
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'mentoring', true)
         ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
        [collegeAId]
      );
    });

    const navRes = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    expect(navRes.status).toBe(200);
    const allCodes = (navRes.body.suites || []).flatMap((s: any) => s.modules.map((m: any) => m.code));
    expect(allCodes).toContain('mentoring');

    const ovRes = await asA(request(app.getHttpServer()).get(`${BASE}/overview`));
    expect(ovRes.status).toBe(200);
    expect(ovRes.body.kpis).toBeDefined();
  });

  // =========================================================================
  // 2. ROLE-BASED PERMISSION ENFORCEMENT
  // =========================================================================

  it('3. Permission enforcement per role: restricted gets 403 MODULE_ACCESS_DENIED, viewer/student/mentor get 403 PERMISSION_DENIED on unauthorized actions', async () => {
    // Restricted user without mentoring access
    const r1 = await asA(request(app.getHttpServer()).get(`${BASE}/overview`), restrictedAToken);
    expect(r1.status).toBe(403);
    expect(r1.body.code).toBe('MODULE_ACCESS_DENIED');

    // Viewer can read but cannot create or export
    const vRead = await asA(request(app.getHttpServer()).get(`${BASE}/questions`), viewerAToken);
    expect(vRead.status).toBe(200);

    const vCreate = await asA(
      request(app.getHttpServer()).post(`${BASE}/questions`).send({ body: 'Blocked question' }),
      viewerAToken
    );
    expect(vCreate.status).toBe(403);
    expect(vCreate.body.code).toBe('PERMISSION_DENIED');

    const vExport = await asA(request(app.getHttpServer()).get(`${BASE}/assignments/export`), viewerAToken);
    expect(vExport.status).toBe(403);
    expect(vExport.body.code).toBe('PERMISSION_DENIED');

    // Faculty Mentor cannot reconfigure settings or approve transfers without .configure / .approve
    const fmSettings = await asA(
      request(app.getHttpServer()).put(`${BASE}/settings`).send({ show_mentor_signature: false }),
      facultyMentorAToken
    );
    expect(fmSettings.status).toBe(403);
    expect(fmSettings.body.code).toBe('PERMISSION_DENIED');

    // Student cannot create meetings or assign mentees
    const stuMeeting = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/meetings`)
        .send({ agenda: 'Unauthorized', held_at: '2026-12-16T10:00:00Z' }),
      student1AToken
    );
    expect(stuMeeting.status).toBe(403);
    expect(stuMeeting.body.code).toBe('PERMISSION_DENIED');
  });

  // =========================================================================
  // 3. MENTOR ASSIGNMENTS, SERIAL ORDER, QUESTIONS, MEETINGS, RULES, GUIDELINES
  // =========================================================================

  it('4. Assigns mentees and orders mentees by Admission Serial Number (#7 before #25)', async () => {
    const bulkRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/assignments/bulk`)
        .send({
          mentor_id: mentor1AId,
          student_ids: [student1AId, student2AId],
          from_date: '2026-07-01',
        })
    );
    expect(bulkRes.status).toBe(201);
    expect(bulkRes.body.assigned_count).toBe(2);

    const listRes = await asA(
      request(app.getHttpServer()).get(`${BASE}/assignments?status=active&mentor_id=${mentor1AId}`)
    );
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.length).toBe(2);
    // student2 has serial_no 7, student1 has serial_no 25
    expect(Number(listRes.body.data[0].serial_no)).toBe(7);
    expect(Number(listRes.body.data[1].serial_no)).toBe(25);
    state.assignment1Id = listRes.body.data[1].id;
    state.assignment2Id = listRes.body.data[0].id;
  });

  it('5. Creates questions (text, choice, rating), rules, guidelines with attachments, and meetings', async () => {
    const fileRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/files`)
        .send({ file_name: 'mentoring_handbook_a.pdf', mime_type: 'application/pdf', size_bytes: 4096 }),
      facultyMentorAToken
    );
    expect(fileRes.status).toBe(201);
    state.fileId = fileRes.body.id;

    const ruleRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/rules`)
        .send({ kind: 'rule', title: 'Minimum Two Mentoring Sessions', body: 'Mandatory per semester.' })
    );
    expect(ruleRes.status).toBe(201);
    state.ruleId = ruleRes.body.id;

    const guideRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/guidelines`)
        .send({
          kind: 'guideline',
          title: '360 Mentee Counselling Guide',
          body: 'Review attendance, results, library, LMS, events, feedback, and fees.',
          file_id: state.fileId,
        })
    );
    expect(guideRes.status).toBe(201);
    expect(guideRes.body.file_name).toBe('mentoring_handbook_a.pdf');
    state.guidelineId = guideRes.body.id;

    const q1 = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/questions`)
        .send({ body: 'Which subjects need extra laboratory practice?', kind: 'text', is_active: true })
    );
    expect(q1.status).toBe(201);
    state.question1Id = q1.body.id;

    const q2 = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/questions`)
        .send({
          body: 'How ready are you for mid-sem exams?',
          kind: 'choice',
          options: ['Ready', 'Need Help'],
          is_active: true,
        })
    );
    expect(q2.status).toBe(201);
    state.question2Id = q2.body.id;

    // Faculty mentor schedules meeting with link, attachment, and participants
    const mtgRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/meetings`)
        .send({
          mentor_id: mentor1AId,
          agenda: 'Semester 4 Academic Progress & Study Review',
          held_at: '2026-12-15T10:30:00Z',
          term_id: termAId,
          meeting_link: 'https://meet.campus-erp.edu.in/cse-mentoring',
          remarks: 'Reviewed operating systems lab milestones.',
          file_ids: [state.fileId],
          student_ids: [student1AId, student2AId],
          question_ids: [state.question1Id],
        }),
      facultyMentorAToken
    );
    expect(mtgRes.status).toBe(201);
    expect(mtgRes.body.participants.length).toBe(2);
    expect(mtgRes.body.questions.length).toBe(1);
    state.meetingId = mtgRes.body.id;

    // Faculty Mobile App enhancement: Add and Remove Meeting Questions
    const addQRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/meetings/${state.meetingId}/questions`)
        .send({ question_id: state.question2Id }),
      facultyMentorAToken
    );
    expect(addQRes.status).toBe(201);
    expect(addQRes.body.questions.length).toBe(2);

    const remQRes = await asA(
      request(app.getHttpServer()).delete(
        `${BASE}/meetings/${state.meetingId}/questions/${state.question2Id}`
      ),
      facultyMentorAToken
    );
    expect(remQRes.status).toBe(200);
    expect(remQRes.body.questions.length).toBe(1);

    // Re-add question 2 for student response flow
    await asA(
      request(app.getHttpServer())
        .post(`${BASE}/meetings/${state.meetingId}/questions`)
        .send({ question_id: state.question2Id }),
      facultyMentorAToken
    );
  });

  it('6. Questionnaire response integrity: Student solves questions without overwriting mentor multi-line reply and vice versa', async () => {
    // Mentor records attendance & multi-line mentor reply for selected mentees
    const multilineReply =
      'Step 1: Attend Friday OS kernel lab.\nStep 2: Complete assignment sheet 3.\nStep 3: Review test cases.';
    const mentorUpd = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/meetings/${state.meetingId}/responses/bulk`)
        .send({
          student_ids: [student1AId],
          attended: true,
          items: [{ question_id: state.question1Id, mentor_reply: multilineReply }],
        }),
      facultyMentorAToken
    );
    expect(mentorUpd.status).toBe(201);

    // Student views portal and solves questions
    const portalBefore = await asA(
      request(app.getHttpServer()).get(`${BASE}/student/portal`),
      student1AToken
    );
    expect(portalBefore.status).toBe(200);
    expect(portalBefore.body.meetings.length).toBe(1);
    expect(portalBefore.body.meetings[0].meeting_link).toBe(
      'https://meet.campus-erp.edu.in/cse-mentoring'
    );

    const solveRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/student/meetings/${state.meetingId}/solve`)
        .send({
          mentee_feedback: 'Thank you for the clear 3-step plan!',
          answers: [
            { question_id: state.question1Id, response: 'Virtual memory paging & mutex locks.' },
            { question_id: state.question2Id, response: 'Ready' },
          ],
        }),
      student1AToken
    );
    expect(solveRes.status).toBe(201);

    // Verify both student response AND mentor multi-line reply are intact!
    const q1Resp = solveRes.body.responses.find(
      (r: any) =>
        String(r.student_id) === student1AId && String(r.question_id) === String(state.question1Id)
    );
    expect(q1Resp.response).toBe('Virtual memory paging & mutex locks.');
    expect(q1Resp.mentor_reply).toBe(multilineReply);
  });

  // =========================================================================
  // 4. WORKFLOW TRANSFERS, PERSONALIZED EMAILS WITH ATTACHMENTS & REPORTS/PDF
  // =========================================================================

  it('7. Student requests mentor transfer -> Admin approves via workflow -> moves old mentor to Previous Mentors / Inactive', async () => {
    const reqTr = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/student/transfer-requests`)
        .send({ to_mentor_id: mentor2AId, reason: 'Systems research capstone alignment' }),
      student1AToken
    );
    expect(reqTr.status).toBe(201);
    expect(reqTr.body.status).toBe('requested');
    expect(reqTr.body.workflow_instance_id).toBeTruthy();
    state.transferId = reqTr.body.id;

    // Faculty mentor lacks .approve
    const forbiddenApprove = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/transfers/${state.transferId}/decide`)
        .send({ decision: 'approved' }),
      facultyMentorAToken
    );
    expect(forbiddenApprove.status).toBe(403);

    // Admin approves transfer
    const approveRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/transfers/${state.transferId}/decide`)
        .send({ decision: 'approved', remark: 'Approved by Dean Academics' })
    );
    expect(approveRes.status).toBe(201);
    expect(approveRes.body.status).toBe('approved');
    expect(approveRes.body.workflow_status).toBe('approved');

    // Mentor 1 now has student1 in Inactive Mentees, Mentor 2 has student1 in Active Mentees
    const m1MyMentees = await asA(
      request(app.getHttpServer()).get(`${BASE}/my-mentees?mentor_id=${mentor1AId}`),
      facultyMentorAToken
    );
    expect(m1MyMentees.status).toBe(200);
    expect(m1MyMentees.body.inactive_mentees.some((m: any) => String(m.student_id) === student1AId)).toBe(
      true
    );
  });

  it('8. Sends Personalized Email Communication with Dynamic Parameters and File Attachment in My Mentees', async () => {
    const emailRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/my-mentees/email`)
        .send({
          student_ids: [student2AId],
          subject: 'Guidance for {{student_name}} ({{admission_no}})',
          body_template: 'Hello {{student_name}} [Serial #{{serial_no}}], your mentor {{mentor_name}} shared notes.',
          file_ids: [state.fileId],
        }),
      facultyMentorAToken
    );
    expect(emailRes.status).toBe(201);
    expect(emailRes.body.sent_count).toBe(1);
    expect(emailRes.body.messages[0].subject).toContain('Dev Patel (ADM-MA-007)');
    expect(emailRes.body.messages[0].body).toContain('Serial #7');
    expect(emailRes.body.messages[0].attachments.length).toBe(1);
  });

  // =========================================================================
  // 5. BUSINESS RULE: 360-DEGREE MENTEE VIEW RESPECTS EVERY MODULE SWITCH
  // =========================================================================

  it('9. Business Rule: 360-degree mentee view respects each peer module switch (OFF -> MODULE_DISABLED, ON -> live read API data)', async () => {
    // Ensure all 8 peer modules start OFF for College A
    const peerModules = [
      'academic_planning',
      'result_analysis',
      'assignments',
      'library',
      'lms',
      'events',
      'online_feedback',
      'fees',
    ];
    await withPlatformTransaction(async ({ query }) => {
      for (const code of peerModules) {
        await query(
          `INSERT INTO tenant_module (institution_id, module_code, enabled)
           VALUES ($1, $2, false)
           ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = false`,
          [collegeAId, code]
        );
      }
    });

    const offRes = await asA(
      request(app.getHttpServer()).get(`${BASE}/mentees/${student1AId}/360`),
      facultyMentorAToken
    );
    expect(offRes.status).toBe(200);
    expect(offRes.body.mentoring.previous_mentors.length).toBeGreaterThanOrEqual(1);

    for (const key of ['attendance', 'results', 'assignments', 'library', 'lms', 'events', 'feedback', 'fees']) {
      expect(offRes.body[key].enabled).toBe(false);
      expect(offRes.body[key].code).toBe('MODULE_DISABLED');
      expect(offRes.body[key].data).toBeNull();
    }

    // Seed cross-module student records in College A and switch all 8 peer modules ON
    await withPlatformTransaction(async ({ query }) => {
      const cs = await query(
        `INSERT INTO class_session (institution_id, offering_id, employee_id, held_on, status)
         VALUES ($1, $2, $3, '2026-12-10', 'completed') RETURNING id`,
        [collegeAId, offeringAId, mentor1AId]
      );
      await query(
        `INSERT INTO attendance_record (institution_id, session_id, student_id, status)
         VALUES ($1, $2, $3, 'P')`,
        [collegeAId, cs.rows[0].id, student1AId]
      );

      await query(
        `INSERT INTO term_result (institution_id, student_id, term_id, sgpa, cgpa, credits_earned)
         VALUES ($1, $2, $3, 8.75, 8.60, 22.0)`,
        [collegeAId, student1AId, termAId]
      );

      const asgn = await query(
        `INSERT INTO assignment (institution_id, offering_id, title, max_marks, status, assignment_type)
         VALUES ($1, $2, 'OS Kernel Threads Lab', 20, 'assigned', 'A') RETURNING id`,
        [collegeAId, offeringAId]
      );
      await query(
        `INSERT INTO assignment_submission (institution_id, assignment_id, student_id, status, marks)
         VALUES ($1, $2, $3, 'graded', 18.5)`,
        [collegeAId, asgn.rows[0].id, student1AId]
      );

      const lt = await query(
        `INSERT INTO library_title (institution_id, title, authors, medium)
         VALUES ($1, 'Operating System Concepts', 'Silberschatz', 'book') RETURNING id`,
        [collegeAId]
      );
      const lc = await query(
        `INSERT INTO library_copy (institution_id, title_id, accession_no, status)
         VALUES ($1, $2, 'ACC-MENT-A-01', 'issued') RETURNING id`,
        [collegeAId, lt.rows[0].id]
      );
      const lm = await query(
        `INSERT INTO library_member (institution_id, person_id, card_no, member_type)
         VALUES ($1, $2, 'LIB-MENT-A-01', 'student') RETURNING id`,
        [collegeAId, student1PersonAId]
      );
      await query(
        `INSERT INTO library_loan (institution_id, copy_id, member_id, due_on)
         VALUES ($1, $2, $3, '2026-12-28')`,
        [collegeAId, lc.rows[0].id, lm.rows[0].id]
      );

      const lmsC = await query(
        `INSERT INTO lms_course (institution_id, offering_id, title, owner_id, is_published)
         VALUES ($1, $2, 'Linux Systems Programming LMS', $3, true) RETURNING id`,
        [collegeAId, offeringAId, mentor1AId]
      );
      await query(
        `INSERT INTO lms_enrollment (institution_id, lms_course_id, person_id, progress_pct, points)
         VALUES ($1, $2, $3, 75.00, 30)`,
        [collegeAId, lmsC.rows[0].id, student1PersonAId]
      );

      const ev = await query(
        `INSERT INTO event (institution_id, title, category, starts_at, ends_at, status)
         VALUES ($1, 'Systems Hackathon 2026', 'workshop', '2026-12-01T09:00:00Z', '2026-12-01T17:00:00Z', 'completed') RETURNING id`,
        [collegeAId]
      );
      await query(
        `INSERT INTO event_participant (institution_id, event_id, person_id, role, confirmed, attended)
         VALUES ($1, $2, $3, 'attendee', true, true)`,
        [collegeAId, ev.rows[0].id, student1PersonAId]
      );

      const fbt = await query(
        `INSERT INTO feedback_type (institution_id, name, stakeholder)
         VALUES ($1, 'Course Exit Survey', 'student') RETURNING id`,
        [collegeAId]
      );
      const fbs = await query(
        `INSERT INTO feedback_survey (institution_id, type_id, title, offering_id, is_anonymous)
         VALUES ($1, $2, 'CSE-302 Exit Feedback', $3, false) RETURNING id`,
        [collegeAId, fbt.rows[0].id, offeringAId]
      );
      await query(
        `INSERT INTO feedback_response (institution_id, survey_id, respondent_person_id, answers)
         VALUES ($1, $2, $3, '{"q1":5}'::jsonb)`,
        [collegeAId, fbs.rows[0].id, student1PersonAId]
      );

      const ayRow = await query(`SELECT id FROM academic_year WHERE institution_id = $1 LIMIT 1`, [
        collegeAId,
      ]);
      await query(
        `INSERT INTO fee_invoice (institution_id, invoice_no, student_id, academic_year_id, total, balance, status)
         VALUES ($1, 'INV-MENT-A-001', $2, $3, 45000.00, 12000.00, 'partially_paid')`,
        [collegeAId, student1AId, ayRow.rows[0].id]
      );

      for (const code of peerModules) {
        await query(
          `UPDATE tenant_module SET enabled = true WHERE institution_id = $1 AND module_code = $2`,
          [collegeAId, code]
        );
      }
    });

    const onRes = await asA(
      request(app.getHttpServer()).get(`${BASE}/mentees/${student1AId}/360`),
      facultyMentorAToken
    );
    expect(onRes.status).toBe(200);
    expect(onRes.body.attendance.enabled).toBe(true);
    expect(onRes.body.results.enabled).toBe(true);
    expect(onRes.body.results.data.term_results.length).toBe(1);
    expect(onRes.body.assignments.enabled).toBe(true);
    expect(onRes.body.assignments.data.assignments.length).toBe(1);
    expect(onRes.body.library.enabled).toBe(true);
    expect(onRes.body.library.data.summary.active_loans).toBe(1);
    expect(onRes.body.lms.enabled).toBe(true);
    expect(onRes.body.lms.data.summary.enrolled_courses).toBe(1);
    expect(onRes.body.events.enabled).toBe(true);
    expect(onRes.body.events.data.summary.attended_events).toBe(1);
    expect(onRes.body.feedback.enabled).toBe(true);
    expect(onRes.body.feedback.data.summary.submitted_surveys_count).toBe(1);
    expect(onRes.body.fees.enabled).toBe(true);

    // Selective switch off: turn library & fees OFF while others stay ON
    await withPlatformTransaction(async ({ query }) => {
      await query(
        `UPDATE tenant_module SET enabled = false WHERE institution_id = $1 AND module_code IN ('library', 'fees')`,
        [collegeAId]
      );
    });
    const partialRes = await asA(
      request(app.getHttpServer()).get(`${BASE}/mentees/${student1AId}/360`),
      facultyMentorAToken
    );
    expect(partialRes.body.library.enabled).toBe(false);
    expect(partialRes.body.library.code).toBe('MODULE_DISABLED');
    expect(partialRes.body.fees.enabled).toBe(false);
    expect(partialRes.body.fees.code).toBe('MODULE_DISABLED');
    expect(partialRes.body.lms.enabled).toBe(true);
    expect(partialRes.body.events.enabled).toBe(true);
  });

  // =========================================================================
  // 6. CSV IMPORT (TEMPLATE + VALIDATION ERRORS + ROUND TRIP) & EXPORT
  // =========================================================================

  it('10. CSV imports provide downloadable templates, record row-level validation error CSVs, and complete round trips; exports match filters', async () => {
    const qTmpl = await asA(request(app.getHttpServer()).get(`${BASE}/questions/import/template`));
    expect(qTmpl.status).toBe(200);
    expect(qTmpl.text).toContain('body,kind,options,is_active');

    // Import with 1 valid row and 1 invalid kind row
    const badAndGoodCsv = [
      'body,kind,options,is_active',
      '"Imported Career Goal Prompt",text,,true',
      '"Broken Kind Question",invalid_kind,,true',
    ].join('\n');

    const impRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/questions/import`).send({ csv: badAndGoodCsv })
    );
    expect(impRes.status).toBe(201);
    expect(impRes.body.total_rows).toBe(2);
    expect(impRes.body.ok_rows).toBe(1);
    expect(impRes.body.error_rows).toBe(1);

    const errCsvRes = await asA(
      request(app.getHttpServer()).get(`${BASE}/import-jobs/${impRes.body.job_id}/errors`)
    );
    expect(errCsvRes.status).toBe(200);
    expect(errCsvRes.text).toContain('INVALID_KIND');

    // Filtered export matches search filter
    const expRes = await asA(
      request(app.getHttpServer()).get(`${BASE}/questions/export?search=Imported%20Career`)
    );
    expect(expRes.status).toBe(200);
    expect(expRes.text).toContain('Imported Career Goal Prompt');
    expect(expRes.text).not.toContain('Which subjects need extra laboratory practice');
  });

  // =========================================================================
  // 7. REPORTS, CUSTOM HEADER/FOOTER SETTINGS, MULTI-LINE PRINT & WORKER PDF
  // =========================================================================

  it('11. Runs all 4 Mentoring Reports and renders editable document_template with multi-line mentor reply & signature to PDF in worker', async () => {
    for (const rc of [
      'meetings_report',
      'mentor_count_report',
      'mentees_detail_report',
      'class_mapping_report',
    ]) {
      const repRes = await asA(request(app.getHttpServer()).get(`${BASE}/reports/${rc}`));
      expect(repRes.status).toBe(200);
      expect(repRes.body.report_code).toBe(rc);
      expect(Array.isArray(repRes.body.rows)).toBe(true);
    }

    // Configure Custom Header, Footer, and Mentor Signature Provision
    const cfgRes = await asA(
      request(app.getHttpServer())
        .put(`${BASE}/settings`)
        .send({
          custom_header_html: '<header><h2>CUSTOM MENTORING HEADER — {{institute_name}}</h2></header>',
          custom_footer_html: '<footer>CUSTOM MENTORING FOOTER — {{printed_date}}</footer>',
          show_mentor_signature: true,
          mentor_signature_label: 'Verified Mentor Signature',
        })
    );
    expect(cfgRes.status).toBe(200);

    // Print Mentee Meeting Print
    const printRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/print`)
        .send({ kind: 'meeting_print', meeting_id: state.meetingId })
    );
    expect(printRes.status).toBe(201);
    expect(printRes.body.rendered_html).toContain('CUSTOM MENTORING HEADER');
    expect(printRes.body.rendered_html).toContain('CUSTOM MENTORING FOOTER');
    expect(printRes.body.rendered_html).toContain('Verified Mentor Signature');
    expect(printRes.body.rendered_html).toContain('Step 1: Attend Friday OS kernel lab.');
    expect(printRes.body.rendered_html).toContain('Step 2: Complete assignment sheet 3.');

    // Execute worker PDF rendering
    const workerOut = await renderDocumentTemplateToPdf(printRes.body.worker_payload);
    expect(workerOut.status).toBe('done');
    expect(workerOut.byteLength).toBeGreaterThan(100);
    const pdfStr = Buffer.from(workerOut.pdfBase64, 'base64').toString('utf8');
    expect(pdfStr.startsWith('%PDF-1.4')).toBe(true);
    expect(pdfStr).toContain('Verified Mentor Signature');
  });

  // =========================================================================
  // 8. TWO-COLLEGE RLS & ENDPOINT ISOLATION + AUDIT LOG VERIFICATION
  // =========================================================================

  it('12. Two-college isolation across all 7 module-owned tables (RLS + HTTP API) and audit_log verification', async () => {
    // 1. PostgreSQL RLS check: College B cannot see, update, or delete any of College A's 7 mentoring tables
    await withTenantTransaction(collegeBId, async ({ query }) => {
      for (const tbl of [
        'mentor_assignment',
        'mentoring_meeting',
        'mentoring_participant',
        'mentoring_question',
        'mentoring_response',
        'mentoring_guideline',
        'mentee_transfer',
      ]) {
        const sel = await query(`SELECT COUNT(*)::int AS cnt FROM ${tbl}`);
        expect(sel.rows[0].cnt).toBe(0);
      }

      const updMeeting = await query(
        `UPDATE mentoring_meeting SET agenda = 'Tampered by B' WHERE id = $1`,
        [Number(state.meetingId)]
      );
      expect(updMeeting.rowCount).toBe(0);

      const delQuestion = await query(`DELETE FROM mentoring_question WHERE id = $1`, [
        Number(state.question1Id),
      ]);
      expect(delQuestion.rowCount).toBe(0);
    });

    // 2. HTTP API Isolation: College B admin gets 0 records in lists and 404 on College A IDs
    const bMeetings = await asB(request(app.getHttpServer()).get(`${BASE}/meetings`));
    expect(bMeetings.status).toBe(200);
    expect(bMeetings.body.total).toBe(0);

    const bGetMeetingA = await asB(
      request(app.getHttpServer()).get(`${BASE}/meetings/${state.meetingId}`)
    );
    expect(bGetMeetingA.status).toBe(404);

    const bGetGuidelineA = await asB(
      request(app.getHttpServer()).get(`${BASE}/guidelines/${state.guidelineId}`)
    );
    expect(bGetGuidelineA.status).toBe(404);

    const bGetTransferA = await asB(
      request(app.getHttpServer()).get(`${BASE}/transfers/${state.transferId}`)
    );
    expect(bGetTransferA.status).toBe(404);

    const bGet360A = await asB(
      request(app.getHttpServer()).get(`${BASE}/mentees/${student1AId}/360`)
    );
    expect(bGet360A.status).toBe(404);

    // 3. Audit log verification in College A
    await withTenantTransaction(collegeAId, async ({ query }) => {
      const auditRes = await query(
        `SELECT DISTINCT entity FROM audit_log`
      );
      const entities = auditRes.rows.map((r: any) => r.entity);
      expect(entities).toEqual(
        expect.arrayContaining([
          'mentor_assignment',
          'mentoring_meeting',
          'mentoring_question',
          'mentoring_response',
          'mentoring_guideline',
          'mentee_transfer',
          'message',
          'export_job',
        ])
      );
    });
  });
});
