import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { NestFactory } from '@nestjs/core';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import { withPlatformTransaction, withTenantTransaction, closePools } from '@campus-erp/db';
import { AppModule } from '../src/app.module.js';
import { LMS_REPORT_CODES } from '../src/lms/dto/lms.dto.js';
import { renderDocumentTemplateToPdf } from '../../worker/dist/index.js';

const JWT_SECRET = process.env.JWT_SECRET || 'campus_erp_super_secret_jwt_key_2026_dev';
const BASE = '/api/v1/lms';
const HOST_A = 'lms-a.test';
const HOST_B = 'lms-b.test';
const HOST_C = 'lms-c.test';

async function cleanupLmsTestColleges(query: any) {
  const insts = await query("SELECT id FROM institution WHERE code IN ('test_lms_a', 'test_lms_b', 'test_lms_c')");
  const ids = insts.rows.map((r: any) => r.id);
  if (ids.length === 0) return;
  const del = (sql: string) => query(sql, [ids]);

  await query(
    'DELETE FROM lms_collaboration_request WHERE sender_institution_id = ANY($1) OR receiver_institution_id = ANY($1)',
    [ids]
  );
  await del('DELETE FROM audit_log WHERE institution_id = ANY($1)');
  await del('DELETE FROM notification WHERE institution_id = ANY($1)');
  await del('DELETE FROM workflow_action WHERE institution_id = ANY($1)');
  await del('DELETE FROM workflow_instance WHERE institution_id = ANY($1)');
  await del('DELETE FROM workflow_definition WHERE institution_id = ANY($1)');
  await del('DELETE FROM lms_progress WHERE institution_id = ANY($1)');
  await del('DELETE FROM lms_content_review WHERE institution_id = ANY($1)');
  await del('DELETE FROM lms_unit_syllabus_link WHERE institution_id = ANY($1)');
  await del('DELETE FROM lms_content WHERE institution_id = ANY($1)');
  await del('DELETE FROM lms_module WHERE institution_id = ANY($1)');
  await del('DELETE FROM lms_collaborator WHERE institution_id = ANY($1)');
  await del('DELETE FROM lms_discussion WHERE institution_id = ANY($1)');
  await del('DELETE FROM lms_rating WHERE institution_id = ANY($1)');
  await del('DELETE FROM lms_course_assignment WHERE institution_id = ANY($1)');
  await del('DELETE FROM lms_enrollment WHERE institution_id = ANY($1)');
  await del('DELETE FROM external_learner WHERE institution_id = ANY($1)');
  await del('DELETE FROM badge_award WHERE institution_id = ANY($1)');
  await del('DELETE FROM lms_course WHERE institution_id = ANY($1)');
  await del('DELETE FROM approver_assignment WHERE institution_id = ANY($1)');
  await del('DELETE FROM question_score WHERE institution_id = ANY($1)');
  await del('DELETE FROM exam_attempt WHERE institution_id = ANY($1)');
  await del('DELETE FROM paper_question WHERE institution_id = ANY($1)');
  await del('DELETE FROM paper_set WHERE institution_id = ANY($1)');
  await del('DELETE FROM exam_paper WHERE institution_id = ANY($1)');
  await del('DELETE FROM exam WHERE institution_id = ANY($1)');
  await del('DELETE FROM question WHERE institution_id = ANY($1)');
  await del('DELETE FROM syllabus_unit WHERE institution_id = ANY($1)');
  await del('DELETE FROM student_enrollment WHERE institution_id = ANY($1)');
  await del('DELETE FROM course_offering WHERE institution_id = ANY($1)');
  await del('DELETE FROM course WHERE institution_id = ANY($1)');
  await del('DELETE FROM section WHERE institution_id = ANY($1)');
  await del('DELETE FROM batch WHERE institution_id = ANY($1)');
  await del('DELETE FROM term WHERE institution_id = ANY($1)');
  await del('DELETE FROM number_series WHERE institution_id = ANY($1)');
  await del('DELETE FROM import_job WHERE institution_id = ANY($1)');
  await del('DELETE FROM export_job WHERE institution_id = ANY($1)');
  await del('DELETE FROM document_template WHERE institution_id = ANY($1)');
  await del('DELETE FROM stored_file WHERE institution_id = ANY($1)');
  await del('DELETE FROM student WHERE institution_id = ANY($1)');
  await del('DELETE FROM employee WHERE institution_id = ANY($1)');
  await del('DELETE FROM program WHERE institution_id = ANY($1)');
  await del('DELETE FROM department WHERE institution_id = ANY($1)');
  await del('DELETE FROM academic_year WHERE institution_id = ANY($1)');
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

describe('Prompt 29: Learning management (lms) Module Suite', () => {
  let app: INestApplication;

  let collegeAId: string;
  let collegeBId: string;
  let collegeCId: string;

  let offeringAId: string;
  let sylUnit1AId: string;
  let sylUnit2AId: string;
  let ownerEmpAId: string;
  let collabEmpAId: string;
  let collabPersonAId: string;
  let student1AId: string;
  let student1PersonAId: string;
  let student1EmailA: string;
  let prevBatchStudentAId: string;
  let currentSectionAId: string;
  let approverUserAId: string;

  let adminAToken: string;
  let authorAToken: string;
  let restrictedAToken: string;
  let staffLearnerAToken: string;
  let adminBToken: string;
  let adminCToken: string;

  const idsA: Record<string, string> = {};

  const asA = (req: request.Test, token = adminAToken) =>
    req.set('Host', HOST_A).set('Authorization', `Bearer ${token}`);
  const asB = (req: request.Test, token = adminBToken) =>
    req.set('Host', HOST_B).set('Authorization', `Bearer ${token}`);
  const asC = (req: request.Test, token = adminCToken) =>
    req.set('Host', HOST_C).set('Authorization', `Bearer ${token}`);

  beforeAll(async () => {
    const pwHash = await bcrypt.hash('Password@123', 10);

    await withPlatformTransaction(async ({ query }) => {
      await cleanupLmsTestColleges(query);

      // ----------------- COLLEGE A (Autonomous, starts with lms OFF) -----------------
      const instA = await query(
        `INSERT INTO institution (code, name, type, status)
         VALUES ('test_lms_a', 'LMS Autonomous College A', 'autonomous_college', 'active')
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
         VALUES ($1, $2, 'Semester 5', 5, '2026-07-01', '2026-11-30') RETURNING id`,
        [collegeAId, ayA.rows[0].id]
      );
      const tPrevA = await query(
        `INSERT INTO term (institution_id, academic_year_id, name, seq, starts_on, ends_on)
         VALUES ($1, $2, 'Semester 3 (Previous)', 3, '2025-07-01', '2025-11-30') RETURNING id`,
        [collegeAId, ayA.rows[0].id]
      );
      const dA = await query(
        `INSERT INTO department (institution_id, code, name)
         VALUES ($1, 'CSE', 'Computer Science & Engineering') RETURNING id`,
        [collegeAId]
      );
      const pA = await query(
        `INSERT INTO program (institution_id, department_id, code, name, level, duration_terms, sanctioned_intake, is_active)
         VALUES ($1, $2, 'BTECH-CSE', 'B.Tech Computer Science', 'ug', 8, 120, true) RETURNING id`,
        [collegeAId, dA.rows[0].id]
      );
      const bA = await query(
        `INSERT INTO batch (institution_id, program_id, start_year, end_year)
         VALUES ($1, $2, 2024, 2028) RETURNING id`,
        [collegeAId, pA.rows[0].id]
      );
      const secA = await query(
        `INSERT INTO section (institution_id, batch_id, term_id, name)
         VALUES ($1, $2, $3, 'Section A') RETURNING id`,
        [collegeAId, bA.rows[0].id, tA.rows[0].id]
      );
      currentSectionAId = String(secA.rows[0].id);
      const secPrevA = await query(
        `INSERT INTO section (institution_id, batch_id, term_id, name)
         VALUES ($1, $2, $3, 'Previous Section') RETURNING id`,
        [collegeAId, bA.rows[0].id, tPrevA.rows[0].id]
      );

      const cA = await query(
        `INSERT INTO course (institution_id, department_id, code, title, course_type, course_kind, credits)
         VALUES ($1, $2, 'CSE-502', 'Distributed Systems & Cloud Computing', 'theory', 'theory', 4.0) RETURNING id`,
        [collegeAId, dA.rows[0].id]
      );
      const su1 = await query(
        `INSERT INTO syllabus_unit (institution_id, course_id, seq, title, planned_hours)
         VALUES ($1, $2, 1, 'Distributed Consensus & Raft', 10) RETURNING id`,
        [collegeAId, cA.rows[0].id]
      );
      const su2 = await query(
        `INSERT INTO syllabus_unit (institution_id, course_id, seq, title, planned_hours)
         VALUES ($1, $2, 2, 'Container Orchestration & Service Mesh', 12) RETURNING id`,
        [collegeAId, cA.rows[0].id]
      );
      sylUnit1AId = String(su1.rows[0].id);
      sylUnit2AId = String(su2.rows[0].id);

      const offA = await query(
        `INSERT INTO course_offering (institution_id, course_id, term_id, section_id, status)
         VALUES ($1, $2, $3, $4, 'running') RETURNING id`,
        [collegeAId, cA.rows[0].id, tA.rows[0].id, secA.rows[0].id]
      );
      offeringAId = String(offA.rows[0].id);

      // Persons & Users in College A
      const pAdmin = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Vikram', 'Dean', 'dean@lms-a.test') RETURNING id`,
        [collegeAId]
      );
      const pAuthor = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Meera', 'Nair', 'meera@lms-a.test') RETURNING id`,
        [collegeAId]
      );
      const pCollab = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Arjun', 'Kulkarni', 'arjun@lms-a.test') RETURNING id`,
        [collegeAId]
      );
      collabPersonAId = String(pCollab.rows[0].id);
      student1EmailA = 'riya.student@lms-a.test';
      const pStu1 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Riya', 'Sharma', $2) RETURNING id`,
        [collegeAId, student1EmailA]
      );
      student1PersonAId = String(pStu1.rows[0].id);
      const pStuPrev = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Karan', 'OldBatch', 'karan.old@lms-a.test') RETURNING id`,
        [collegeAId]
      );
      const pRest = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Suresh', 'Transport', 'transport@lms-a.test') RETURNING id`,
        [collegeAId]
      );

      await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type)
         VALUES ($1, $2, 'DEAN-01', $3, 'Dean Academics', 'teaching')`,
        [collegeAId, pAdmin.rows[0].id, dA.rows[0].id]
      );
      const empAuthor = await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type)
         VALUES ($1, $2, 'FAC-LMS-01', $3, 'Associate Professor', 'teaching') RETURNING id`,
        [collegeAId, pAuthor.rows[0].id, dA.rows[0].id]
      );
      ownerEmpAId = String(empAuthor.rows[0].id);

      const empCollab = await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type)
         VALUES ($1, $2, 'FAC-LMS-02', $3, 'Assistant Professor', 'teaching') RETURNING id`,
        [collegeAId, pCollab.rows[0].id, dA.rows[0].id]
      );
      collabEmpAId = String(empCollab.rows[0].id);

      const stu1 = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, roll_no, status)
         VALUES ($1, $2, 'ADM-LMS-01', 'CSE-01', 'active') RETURNING id`,
        [collegeAId, pStu1.rows[0].id]
      );
      student1AId = String(stu1.rows[0].id);
      await query(
        `INSERT INTO student_enrollment (institution_id, student_id, section_id, roll_no, status)
         VALUES ($1, $2, $3, 'CSE-01', 'active')`,
        [collegeAId, stu1.rows[0].id, secA.rows[0].id]
      );

      const stuPrev = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, roll_no, status)
         VALUES ($1, $2, 'ADM-LMS-OLD', 'CSE-OLD', 'active') RETURNING id`,
        [collegeAId, pStuPrev.rows[0].id]
      );
      prevBatchStudentAId = String(stuPrev.rows[0].id);
      await query(
        `INSERT INTO student_enrollment (institution_id, student_id, section_id, roll_no, status)
         VALUES ($1, $2, $3, 'CSE-OLD', 'active')`,
        [collegeAId, stuPrev.rows[0].id, secPrevA.rows[0].id]
      );

      const uAdminA = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin@lms-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pAdmin.rows[0].id, pwHash]
      );
      approverUserAId = String(uAdminA.rows[0].id);

      const uAuthorA = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'author@lms-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pAuthor.rows[0].id, pwHash]
      );
      const uStaffA = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'staff@lms-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pCollab.rows[0].id, pwHash]
      );
      const uRestA = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'restricted@lms-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pRest.rows[0].id, pwHash]
      );

      adminAToken = jwt.sign(
        {
          sub: String(uAdminA.rows[0].id),
          userId: String(uAdminA.rows[0].id),
          institutionId: collegeAId,
          roles: ['College admin'],
          permissions: ['*'],
        },
        JWT_SECRET
      );

      authorAToken = jwt.sign(
        {
          sub: String(uAuthorA.rows[0].id),
          userId: String(uAuthorA.rows[0].id),
          institutionId: collegeAId,
          roles: ['Faculty Author'],
          permissions: [
            'lms.lms_course.view',
            'lms.lms_course.create',
            'lms.lms_course.update',
            'lms.lms_module.view',
            'lms.lms_module.create',
            'lms.lms_module.update',
            'lms.lms_content.view',
            'lms.lms_content.create',
            'lms.lms_content.update',
          ],
        },
        JWT_SECRET
      );

      staffLearnerAToken = jwt.sign(
        {
          sub: String(uStaffA.rows[0].id),
          userId: String(uStaffA.rows[0].id),
          institutionId: collegeAId,
          roles: ['Staff Learner'],
          permissions: [
            'lms.lms_course.view',
            'lms.lms_enrollment.create',
            'lms.lms_progress.create',
            'lms.lms_progress.view',
          ],
        },
        JWT_SECRET
      );

      restrictedAToken = jwt.sign(
        {
          sub: String(uRestA.rows[0].id),
          userId: String(uRestA.rows[0].id),
          institutionId: collegeAId,
          roles: ['Transport Clerk'],
          permissions: ['transport.vehicle.view'],
        },
        JWT_SECRET
      );

      // ----------------- COLLEGE B (Affiliated, lms ON) -----------------
      const instB = await query(
        `INSERT INTO institution (code, name, type, status)
         VALUES ('test_lms_b', 'LMS Affiliated College B', 'affiliated_college', 'active')
         RETURNING id`
      );
      collegeBId = String(instB.rows[0].id);
      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeBId,
        HOST_B,
      ]);
      await query(`INSERT INTO tenant_module (institution_id, module_code, enabled) VALUES ($1, 'lms', true)`, [
        collegeBId,
      ]);
      const dB = await query(
        `INSERT INTO department (institution_id, code, name) VALUES ($1, 'IT', 'Information Technology') RETURNING id`,
        [collegeBId]
      );
      const pAdminB = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Neha', 'PrincipalB', 'admin@lms-b.test') RETURNING id`,
        [collegeBId]
      );
      await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type)
         VALUES ($1, $2, 'PRIN-B-01', $3, 'Principal', 'teaching')`,
        [collegeBId, pAdminB.rows[0].id, dB.rows[0].id]
      );
      const uAdminB = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin@lms-b.test', $3, 'active') RETURNING id`,
        [collegeBId, pAdminB.rows[0].id, pwHash]
      );
      adminBToken = jwt.sign(
        {
          sub: String(uAdminB.rows[0].id),
          userId: String(uAdminB.rows[0].id),
          institutionId: collegeBId,
          roles: ['College admin'],
          permissions: ['*'],
        },
        JWT_SECRET
      );

      // ----------------- COLLEGE C (3rd College to verify collaboration request privacy) -----------------
      const instC = await query(
        `INSERT INTO institution (code, name, type, status)
         VALUES ('test_lms_c', 'LMS University C', 'university', 'active')
         RETURNING id`
      );
      collegeCId = String(instC.rows[0].id);
      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeCId,
        HOST_C,
      ]);
      await query(`INSERT INTO tenant_module (institution_id, module_code, enabled) VALUES ($1, 'lms', true)`, [
        collegeCId,
      ]);
      const pAdminC = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Raghav', 'RegistrarC', 'admin@lms-c.test') RETURNING id`,
        [collegeCId]
      );
      const uAdminC = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin@lms-c.test', $3, 'active') RETURNING id`,
        [collegeCId, pAdminC.rows[0].id, pwHash]
      );
      adminCToken = jwt.sign(
        {
          sub: String(uAdminC.rows[0].id),
          userId: String(uAdminC.rows[0].id),
          institutionId: collegeCId,
          roles: ['College admin'],
          permissions: ['*'],
        },
        JWT_SECRET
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
    await withPlatformTransaction(async ({ query }) => {
      await cleanupLmsTestColleges(query);
    });
    await closePools();
  });

  // =========================================================================
  // 1. MODULE SWITCHED OFF BY DEFAULT & ROLE PERMISSIONS
  // =========================================================================

  it('hides lms in navigation and returns 403 MODULE_DISABLED on all endpoints when lms is off', async () => {
    const navRes = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    expect(navRes.status).toBe(200);
    const navCodes = (navRes.body.suites || []).flatMap((s: any) => s.modules.map((m: any) => m.code));
    expect(navCodes).not.toContain('lms');

    for (const path of [`${BASE}/dashboard`, `${BASE}/courses`, `${BASE}/self-service/courses`]) {
      const res = await asA(request(app.getHttpServer()).get(path));
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('MODULE_DISABLED');
    }

    // Switch lms ON for College A
    await withPlatformTransaction(async ({ query }) => {
      await query(`INSERT INTO tenant_module (institution_id, module_code, enabled) VALUES ($1, 'lms', true)`, [
        collegeAId,
      ]);
    });

    const navAfter = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    expect(navAfter.status).toBe(200);
    const codesAfter = (navAfter.body.suites || []).flatMap((s: any) => s.modules.map((m: any) => m.code));
    expect(codesAfter).toContain('lms');
  });

  it('enforces granular role permissions (allowed roles succeed, unpermitted roles get 403)', async () => {
    // Restricted user with no lms permissions gets 403
    const denied = await asA(request(app.getHttpServer()).get(`${BASE}/courses`), restrictedAToken);
    expect(denied.status).toBe(403);

    // Author user can view courses, but cannot configure LMS approvers (requires lms.settings.configure)
    const authorRead = await asA(request(app.getHttpServer()).get(`${BASE}/courses`), authorAToken);
    expect(authorRead.status).toBe(200);

    const authorDeniedSettings = await asA(
      request(app.getHttpServer()).post(`${BASE}/approvers`).send({ approver_user_id: approverUserAId }),
      authorAToken
    );
    expect(authorDeniedSettings.status).toBe(403);
    expect(authorDeniedSettings.body.code).toBe('PERMISSION_DENIED');
  });

  // =========================================================================
  // 2. BUSINESS RULE 1, COURSE CREATION, MULTI-SYLLABUS LINK, 5 CONTENT TYPES,
  //    FILE UPLOAD LIMITS & SEQUENCE MANAGEMENT
  // =========================================================================

  it('Business Rule 1 (Part A — No Approvers): content goes live immediately when college has no LMS approvers', async () => {
    const createCourseRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/courses`)
        .send({
          title: 'Distributed Cloud Systems (Public QR & Certificate)',
          description: 'End-to-end cloud & distributed systems LMS course',
          offering_id: offeringAId,
          owner_id: ownerEmpAId,
          visibility: 'global',
          self_enrol: true,
          is_published: true,
          syllabus_unit_ids: [sylUnit1AId, sylUnit2AId],
          config: {
            is_addon_certificate_program: true,
            is_platform_product_training: true,
            max_attempts: 3,
          },
        })
    );
    expect(createCourseRes.status).toBe(201);
    expect(createCourseRes.body.linked_syllabus_units.length).toBe(2);
    expect(createCourseRes.body.modules.length).toBe(2);
    idsA.courseId = createCourseRes.body.id;
    idsA.mod1Id = createCourseRes.body.modules[0].id;
    idsA.mod2Id = createCourseRes.body.modules[1].id;

    // Add Audio content when college has NO approvers -> immediately approved & live
    const audioRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/contents`)
        .send({
          module_id: idsA.mod1Id,
          kind: 'audio',
          title: 'Podcast 01: Raft Consensus Audio Lecture',
          file_name: 'raft_lecture.mp3',
          size_bytes: 5 * 1024 * 1024,
        }),
      authorAToken
    );
    expect(audioRes.status).toBe(201);
    expect(audioRes.body.approval_status).toBe('approved');
    expect(audioRes.body.is_live_for_learners).toBe(true);
    idsA.audioContentId = audioRes.body.id;

    // Reject unsupported file format & oversized upload limits
    const badFormat = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/contents`)
        .send({
          module_id: idsA.mod1Id,
          kind: 'audio',
          title: 'Invalid Executable',
          file_name: 'malware.exe',
          size_bytes: 1024,
        })
    );
    expect(badFormat.status).toBe(400);
    expect(badFormat.body.code).toBe('UNSUPPORTED_FILE_FORMAT');

    const tooLarge = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/contents`)
        .send({
          module_id: idsA.mod1Id,
          kind: 'audio',
          title: 'Oversized Audio',
          file_name: 'huge.mp3',
          size_bytes: 60 * 1024 * 1024,
        })
    );
    expect(tooLarge.status).toBe(400);
    expect(tooLarge.body.code).toBe('FILE_SIZE_LIMIT_EXCEEDED');
  });

  it('Business Rule 1 (Part B — With Approvers): content goes live strictly after approval when college has LMS approvers', async () => {
    // Assign an LMS Approver
    const appRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/approvers`)
        .send({
          approver_user_id: approverUserAId,
          level: 1,
          subject_type: 'lms_content',
        })
    );
    expect(appRes.status).toBe(201);
    idsA.approverId = appRes.body.id;

    // Attempting to create content directly as 'approved' is blocked with 409 LMS_APPROVAL_REQUIRED
    const bypassAttempt = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/contents`)
        .send({
          module_id: idsA.mod1Id,
          kind: 'video',
          title: 'Bypass Approval Attempt',
          file_name: 'lecture.mp4',
          approval_status: 'approved',
        })
    );
    expect(bypassAttempt.status).toBe(409);
    expect(bypassAttempt.body.code).toBe('LMS_APPROVAL_REQUIRED');

    // Defense-in-depth PostgreSQL trigger also blocks direct SQL insert with approval_status = 'approved'
    await expect(
      withTenantTransaction(collegeAId, async ({ query }) => {
        await query(
          `INSERT INTO lms_content (module_id, seq, kind, title, approval_status)
           VALUES ($1, 99, 'link', 'Direct SQL Bypass Attempt', 'approved')`,
          [Number(idsA.mod1Id)]
        );
      })
    ).rejects.toThrow(/LMS_APPROVAL_REQUIRED/);

    // Add Video, File, URL, and Test content -> all start as 'draft' (not live!)
    const videoRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/contents`)
        .send({
          module_id: idsA.mod1Id,
          kind: 'video',
          title: 'Video 02: Control Plane Walkthrough',
          file_name: 'control_plane.mp4',
          size_bytes: 20 * 1024 * 1024,
        }),
      authorAToken
    );
    expect(videoRes.status).toBe(201);
    expect(videoRes.body.approval_status).toBe('draft');
    expect(videoRes.body.is_live_for_learners).toBe(false);
    idsA.videoContentId = videoRes.body.id;

    const fileRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/contents`)
        .send({
          module_id: idsA.mod1Id,
          kind: 'file',
          title: 'Notes PDF: Consensus Proof & Mobile Reader Notes',
          file_name: 'consensus_notes.pdf',
          size_bytes: 2 * 1024 * 1024,
        }),
      authorAToken
    );
    expect(fileRes.status).toBe(201);
    expect(fileRes.body.approval_status).toBe('draft');
    idsA.fileContentId = fileRes.body.id;

    const urlRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/contents`)
        .send({
          module_id: idsA.mod2Id,
          kind: 'url',
          title: 'External URL: CNCF Architecture Guide',
          url: 'https://landscape.cncf.io',
        }),
      authorAToken
    );
    expect(urlRes.status).toBe(201);
    idsA.urlContentId = urlRes.body.id;

    const testRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/contents`)
        .send({
          module_id: idsA.mod2Id,
          kind: 'test',
          title: 'Unit 2 Mastery Assessment Test',
          test_config: {
            duration_min: 15,
            questions: [
              {
                body: 'Which protocol guarantees reliable ordered byte-stream delivery?',
                qtype: 'mcq_single',
                options: [
                  { key: 'A', text: 'UDP' },
                  { key: 'B', text: 'TCP' },
                  { key: 'C', text: 'ICMP' },
                  { key: 'D', text: 'ARP' },
                ],
                answer_key: 'B',
                marks: 5,
                bloom_level: 2,
              },
            ],
          },
        }),
      authorAToken
    );
    expect(testRes.status).toBe(201);
    expect(testRes.body.approval_status).toBe('draft');
    idsA.testContentId = testRes.body.id;

    // Preview hides unapproved content items from learners!
    const prevBefore = await asA(request(app.getHttpServer()).get(`${BASE}/courses/${idsA.courseId}/preview`));
    expect(prevBefore.status).toBe(200);
    expect(prevBefore.body.hidden_unapproved_contents_count).toBe(4);

    // Author cannot approve content (403 PERMISSION_DENIED)
    const authorApproveDenied = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/contents/${idsA.videoContentId}/review`)
        .send({ decision: 'approved' }),
      authorAToken
    );
    expect(authorApproveDenied.status).toBe(403);

    // Author marks in progress -> sends for approval -> Approver requests change -> Approver approves
    const inProg = await asA(
      request(app.getHttpServer()).post(`${BASE}/contents/${idsA.videoContentId}/mark-in-progress`),
      authorAToken
    );
    expect(inProg.status).toBe(201);
    expect(inProg.body.approval_status).toBe('in_progress');

    const sent = await asA(
      request(app.getHttpServer()).post(`${BASE}/contents/${idsA.videoContentId}/send-for-approval`),
      authorAToken
    );
    expect(sent.status).toBe(201);
    expect(sent.body.approval_status).toBe('pending');

    const changeReq = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/contents/${idsA.videoContentId}/review`)
        .send({ decision: 'change_requested', remarks: 'Add captions timestamp' })
    );
    expect(changeReq.status).toBe(201);
    expect(changeReq.body.approval_status).toBe('change_requested');

    // Approve all 4 items so the entire course is live
    for (const cid of [idsA.videoContentId, idsA.fileContentId, idsA.urlContentId, idsA.testContentId]) {
      await asA(request(app.getHttpServer()).post(`${BASE}/contents/${cid}/send-for-approval`), authorAToken);
      const ap = await asA(
        request(app.getHttpServer())
          .post(`${BASE}/contents/${cid}/review`)
          .send({ decision: 'approved', remarks: 'Approved for live learners' })
      );
      expect(ap.status).toBe(201);
      expect(ap.body.approval_status).toBe('approved');
      expect(ap.body.is_live_for_learners).toBe(true);
    }

    const prevAfter = await asA(request(app.getHttpServer()).get(`${BASE}/courses/${idsA.courseId}/preview`));
    expect(prevAfter.status).toBe(200);
    expect(prevAfter.body.hidden_unapproved_contents_count).toBe(0);

    // Reorder units & contents (Learning Material Sequence Management Enhancement)
    const reorderMods = await asA(
      request(app.getHttpServer())
        .put(`${BASE}/courses/${idsA.courseId}/modules/reorder`)
        .send({ ordered_ids: [idsA.mod2Id, idsA.mod1Id] })
    );
    expect(reorderMods.status).toBe(200);
    expect(reorderMods.body.modules[0].id).toBe(idsA.mod2Id);

    // Reorder back to original order
    await asA(
      request(app.getHttpServer())
        .put(`${BASE}/courses/${idsA.courseId}/modules/reorder`)
        .send({ ordered_ids: [idsA.mod1Id, idsA.mod2Id] })
    );

    const reorderCnts = await asA(
      request(app.getHttpServer())
        .put(`${BASE}/modules/${idsA.mod1Id}/contents/reorder`)
        .send({ ordered_ids: [idsA.fileContentId, idsA.videoContentId, idsA.audioContentId] })
    );
    expect(reorderCnts.status).toBe(200);
    expect(reorderCnts.body.contents[0].id).toBe(idsA.fileContentId);
  });

  // =========================================================================
  // 3. BULK QUESTION EXCEL/CSV IMPORT, QUESTION DELETION, LEARNERS, 3 ATTEMPTS,
  //    EMPLOYEE LEARNINGS, CERTIFICATES, PDF WORKER & STAFF MY LEARNING
  // =========================================================================

  it('supports LMS Test bulk question Excel/CSV import (template, validation errors, error CSV, question deletion)', async () => {
    const tmplRes = await asA(request(app.getHttpServer()).get(`${BASE}/contents/questions/import/template`));
    expect(tmplRes.status).toBe(200);
    expect(tmplRes.text).toContain('question_body,qtype');

    const mixedCsv = [
      'question_body,qtype,option_a,option_b,option_c,option_d,correct_answer,marks,bloom_level,explanation',
      '"Raft uses randomized election timeouts.",true_false,"True","False","","","True",5,2,"Prevents split votes"',
      '"Which port is HTTPS default?",mcq_single,"80","443","22","25","B",5,1,"TLS over 443"',
      '"",mcq_single,"A","B","","","A",2,2,"Invalid empty body row"',
      '"Invalid marks row",true_false,"True","False","","","True",-3,2,"Negative marks"',
    ].join('\n');

    const impRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/contents/${idsA.testContentId}/questions/import`)
        .send({ csv: mixedCsv })
    );
    expect(impRes.status).toBe(201);
    expect(impRes.body.imported_count).toBe(2);
    expect(impRes.body.error_count).toBe(2);

    const errCsvRes = await asA(
      request(app.getHttpServer()).get(`${BASE}/import-jobs/${impRes.body.import_job_id}/errors`)
    );
    expect(errCsvRes.status).toBe(200);
    expect(errCsvRes.text).toContain('Question body is required');

    // Verify 3 questions now exist on the test, delete the last one -> 2 questions totaling 10 marks
    const detail = await asA(request(app.getHttpServer()).get(`${BASE}/contents/${idsA.testContentId}`));
    expect(detail.status).toBe(200);
    expect(detail.body.test_paper.questions.length).toBe(3);

    const qToDelete = detail.body.test_paper.questions[2].id;
    const delQ = await asA(
      request(app.getHttpServer()).delete(`${BASE}/contents/${idsA.testContentId}/questions/${qToDelete}`)
    );
    expect(delQ.status).toBe(200);

    const afterDel = await asA(request(app.getHttpServer()).get(`${BASE}/contents/${idsA.testContentId}`));
    expect(afterDel.body.test_paper.questions.length).toBe(2);
    idsA.q1Id = afterDel.body.test_paper.questions[0].id;
    idsA.q2Id = afterDel.body.test_paper.questions[1].id;
  });

  it('manages learners (assign, CSV import/export, deactivate & restore inactive student, previous batch workaround, global learner) and 3-attempt test marks sync', async () => {
    // Download enrollment import template & run CSV import with 1 valid + 1 invalid row
    const enrTmpl = await asA(request(app.getHttpServer()).get(`${BASE}/enrollments/import/template`));
    expect(enrTmpl.status).toBe(200);
    expect(enrTmpl.text).toContain('lms_course_id,learner_email');

    const enrImp = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/enrollments/import`)
        .send({
          csv: `lms_course_id,learner_email\n${idsA.courseId},${student1EmailA}\n${idsA.courseId},missing@lms-a.test`,
        })
    );
    expect(enrImp.status).toBe(201);
    expect(enrImp.body.imported_count).toBe(1);
    expect(enrImp.body.error_count).toBe(1);

    // Assign previous-batch student too, then test Previous Student Unassignment Workaround
    await asA(
      request(app.getHttpServer())
        .post(`${BASE}/courses/${idsA.courseId}/learners/assign`)
        .send({ student_ids: [prevBatchStudentAId] })
    );

    const workaroundRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/courses/${idsA.courseId}/learners/unassign-previous-batch`)
        .send({ keep_section_id: currentSectionAId })
    );
    expect(workaroundRes.status).toBe(201);
    expect(workaroundRes.body.unassigned_previous_students_count).toBe(1);

    // Enroll global external learner
    const globalRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/courses/${idsA.courseId}/learners/global-enroll`)
        .send({ name: 'Global Learner Priya', email: 'priya.global@external.in' })
    );
    expect(globalRes.status).toBe(201);

    // Find Riya's enrollment
    const listEnr = await asA(
      request(app.getHttpServer()).get(`${BASE}/enrollments?lms_course_id=${idsA.courseId}&learner_type=student`)
    );
    expect(listEnr.status).toBe(200);
    expect(listEnr.body.data.length).toBe(1);
    idsA.studentEnrollmentId = listEnr.body.data[0].id;

    // Student takes First Attempt (1 right = 5/10), Second Attempt (1 right = 5/10), Third Attempt (2 right = 10/10)
    const att1 = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/progress`)
        .send({
          enrollment_id: idsA.studentEnrollmentId,
          content_id: idsA.testContentId,
          responses: { [idsA.q1Id]: 'B', [idsA.q2Id]: 'False' },
        })
    );
    expect(att1.status).toBe(201);
    expect(att1.body.attempt_no).toBe(1);
    expect(att1.body.score).toBe('5.00');

    const att2 = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/progress`)
        .send({
          enrollment_id: idsA.studentEnrollmentId,
          content_id: idsA.testContentId,
          responses: { [idsA.q1Id]: 'A', [idsA.q2Id]: 'True' },
        })
    );
    expect(att2.status).toBe(201);
    expect(att2.body.attempt_no).toBe(2);
    expect(att2.body.score).toBe('5.00');

    const att3 = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/progress`)
        .send({
          enrollment_id: idsA.studentEnrollmentId,
          content_id: idsA.testContentId,
          responses: { [idsA.q1Id]: 'B', [idsA.q2Id]: 'True' },
        })
    );
    expect(att3.status).toBe(201);
    expect(att3.body.attempt_no).toBe(3);
    expect(att3.body.score).toBe('10.00');

    // 4th attempt is blocked by max_attempts = 3
    const att4 = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/progress`)
        .send({
          enrollment_id: idsA.studentEnrollmentId,
          content_id: idsA.testContentId,
          responses: { [idsA.q1Id]: 'B', [idsA.q2Id]: 'True' },
        })
    );
    expect(att4.status).toBe(409);
    expect(att4.body.code).toBe('MAX_ATTEMPTS_REACHED');

    // Verify exam_attempt.total_marks synchronized for student ("Students Unable to Appear for Assessment and Marks Not Displaying")
    await withTenantTransaction(collegeAId, async ({ query }) => {
      const ea = await query(`SELECT total_marks::text, status FROM exam_attempt WHERE student_id = $1`, [
        Number(student1AId),
      ]);
      expect(ea.rows.length).toBe(1);
      expect(ea.rows[0].status).toBe('graded');
      expect(ea.rows[0].total_marks).toBe('10.00');
    });

    // View Learner's Assessment (First, Second, Third Attempt breakdown)
    const breakdown = await asA(
      request(app.getHttpServer()).get(`${BASE}/enrollments/${idsA.studentEnrollmentId}/assessments`)
    );
    expect(breakdown.status).toBe(200);
    expect(breakdown.body.assessments[0].first_attempt.score).toBe('5.00');
    expect(breakdown.body.assessments[0].second_attempt.score).toBe('5.00');
    expect(breakdown.body.assessments[0].third_attempt.score).toBe('10.00');

    // Deactivate & Restore Self-Enrolled Institute Learner preserving progress & attempts
    const deact = await asA(
      request(app.getHttpServer()).post(`${BASE}/enrollments/${idsA.studentEnrollmentId}/deactivate`)
    );
    expect(deact.status).toBe(201);

    const restore = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/courses/${idsA.courseId}/learners/restore`)
        .send({ person_id: student1PersonAId })
    );
    expect(restore.status).toBe(201);
    idsA.studentEnrollmentId = restore.body.enrollment.id;

    // Export filtered enrollments CSV
    const expEnr = await asA(
      request(app.getHttpServer()).get(`${BASE}/enrollments/export?lms_course_id=${idsA.courseId}&learner_type=student`)
    );
    expect(expEnr.status).toBe(200);
    expect(expEnr.body.csv).toContain('Riya Sharma');
    expect(expEnr.body.csv).not.toContain('Global Learner Priya');
  });

  it("supports Employee's Learnings, Staff My Learning self-service, Certificates & Worker PDF rendering, Discussions, Ratings, QR, and all 16 Reports", async () => {
    // Assign Employee Course via CSV import + template download
    const empTmpl = await asA(request(app.getHttpServer()).get(`${BASE}/employee-learnings/import/template`));
    expect(empTmpl.status).toBe(200);

    const empImp = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/employee-learnings/import`)
        .send({
          csv: `lms_course_id,employee_code,instructor_code,due_on\n${idsA.courseId},FAC-LMS-02,FAC-LMS-01,2027-02-15`,
        })
    );
    expect(empImp.status).toBe(201);
    expect(empImp.body.imported_count).toBe(1);

    const elList = await asA(
      request(app.getHttpServer()).get(`${BASE}/employee-learnings?training_type=platform_training`)
    );
    expect(elList.status).toBe(200);
    expect(elList.body.data.length).toBe(1);
    idsA.assignmentId = elList.body.data[0].id;

    // Send reminder
    const remRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/employee-learnings/${idsA.assignmentId}/remind`)
    );
    expect(remRes.status).toBe(201);
    expect(remRes.body.reminded).toBe(true);

    // Add Collaborator, Discussion, Rating, Badge
    const colRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/collaborators`)
        .send({ lms_course_id: idsA.courseId, employee_id: collabEmpAId })
    );
    expect(colRes.status).toBe(201);

    const discRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/discussions`)
        .send({ lms_course_id: idsA.courseId, body: 'Can we use Raft for metadata coordination?' })
    );
    expect(discRes.status).toBe(201);
    idsA.discussionId = discRes.body.id;

    const rateRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/ratings`)
        .send({ lms_course_id: idsA.courseId, rating: 5, comment: 'Excellent course structure' })
    );
    expect(rateRes.status).toBe(201);
    idsA.ratingId = rateRes.body.id;

    // Public Course QR Code
    const qrRes = await asA(request(app.getHttpServer()).get(`${BASE}/courses/${idsA.courseId}/qr`));
    expect(qrRes.status).toBe(200);
    expect(qrRes.body.qr_svg).toContain('<svg');

    // Staff Self-Service: My Learning (Filter -> Enroll -> Complete all 5 items -> Download Certificate PDF)
    const ssCatalog = await asA(
      request(app.getHttpServer()).get(`${BASE}/self-service/courses?category=platform_training`),
      staffLearnerAToken
    );
    expect(ssCatalog.status).toBe(200);
    expect(ssCatalog.body.courses.length).toBeGreaterThanOrEqual(1);

    const ssEnroll = await asA(
      request(app.getHttpServer()).post(`${BASE}/self-service/enroll`).send({ lms_course_id: idsA.courseId }),
      staffLearnerAToken
    );
    expect(ssEnroll.status).toBe(201);
    idsA.staffEnrollmentId = ssEnroll.body.id;

    // Before 100% completion, certificate download returns 409 COURSE_NOT_COMPLETED
    const earlyCert = await asA(
      request(app.getHttpServer()).post(`${BASE}/self-service/enrollments/${idsA.staffEnrollmentId}/certificate`),
      staffLearnerAToken
    );
    expect(earlyCert.status).toBe(409);
    expect(earlyCert.body.code).toBe('COURSE_NOT_COMPLETED');

    // Complete all 5 live contents as staff learner
    for (const cid of [idsA.audioContentId, idsA.videoContentId, idsA.fileContentId, idsA.urlContentId]) {
      const pr = await asA(
        request(app.getHttpServer())
          .post(`${BASE}/self-service/progress`)
          .send({ enrollment_id: idsA.staffEnrollmentId, content_id: cid, completed: true }),
        staffLearnerAToken
      );
      expect(pr.status).toBe(201);
    }
    const testPr = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/self-service/progress`)
        .send({
          enrollment_id: idsA.staffEnrollmentId,
          content_id: idsA.testContentId,
          responses: { [idsA.q1Id]: 'B', [idsA.q2Id]: 'True' },
        }),
      staffLearnerAToken
    );
    expect(testPr.status).toBe(201);
    expect(testPr.body.enrollment.progress_pct).toBe('100.00');

    // Custom Certificate Design in document_template (Add, Edit, Toggle Active/Inactive)
    const addCert = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/certificates`)
        .send({
          name: 'Gold Honours LMS Certificate Design',
          orientation: 'landscape',
          body_html: '<div>Honours Certificate for {{learner_name}} in {{course_title}} ({{certificate_no}})</div>',
          is_default: true,
        })
    );
    expect(addCert.status).toBe(201);
    idsA.certTemplateId = addCert.body.id;

    // Toggle inactive then active again
    const tog1 = await asA(request(app.getHttpServer()).post(`${BASE}/certificates/${idsA.certTemplateId}/toggle-status`));
    expect(tog1.status).toBe(201);
    expect(tog1.body.is_active).toBe(false);
    const tog2 = await asA(request(app.getHttpServer()).post(`${BASE}/certificates/${idsA.certTemplateId}/toggle-status`));
    expect(tog2.body.is_active).toBe(true);

    // Download Staff Completion Certificate PDF & verify Worker PDF renderer
    const certPdfRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/self-service/enrollments/${idsA.staffEnrollmentId}/certificate`),
      staffLearnerAToken
    );
    expect(certPdfRes.status).toBe(201);
    expect(certPdfRes.body.certificate_no).toMatch(/^LMSC-/);
    expect(Buffer.from(certPdfRes.body.pdf_base64, 'base64').toString('utf8')).toContain('%PDF-1.4');

    const workerRendered = await renderDocumentTemplateToPdf({
      institutionId: collegeAId,
      exportJobId: certPdfRes.body.export_job_id,
      templateId: certPdfRes.body.template_id,
      orientation: 'landscape',
      renderedHtml: certPdfRes.body.rendered_html,
    });
    expect(workerRendered.status).toBe('done');
    expect(Buffer.from(workerRendered.pdfBase64, 'base64').toString('utf8')).toContain('%PDF-1.4');

    // Print Course File Summary PDF (verifying page numbering limitation notice)
    const summaryPdf = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/print`)
        .send({ kind: 'course_summary', lms_course_id: idsA.courseId })
    );
    expect(summaryPdf.status).toBe(201);
    expect(summaryPdf.body.page_numbering_notice).toContain('page numbering');

    // Run & export all 16 LMS analytical reports
    for (const repCode of LMS_REPORT_CODES) {
      const rep = await asA(
        request(app.getHttpServer()).get(`${BASE}/reports/${repCode}?lms_course_id=${idsA.courseId}`)
      );
      expect(rep.status).toBe(200);
      expect(rep.body.report_code).toBe(repCode);
    }
    const repExp = await asA(
      request(app.getHttpServer()).get(`${BASE}/reports/learners_by_course_id/export?lms_course_id=${idsA.courseId}`)
    );
    expect(repExp.status).toBe(200);
    expect(repExp.body.csv).toContain('Arjun Kulkarni');
  });

  // =========================================================================
  // 4. BUSINESS RULE 2 & COMPLETE TWO-COLLEGE (+ 3RD COLLEGE) RLS ISOLATION
  // =========================================================================

  it('Business Rule 2 & RLS Isolation: collaboration requests are the ONLY rows visible across two colleges, and invisible to a third college', async () => {
    // College A sends a collaboration request to College B
    const sendCollab = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/collaboration-requests`)
        .send({
          lms_course_id: idsA.courseId,
          receiver_institution_id: collegeBId,
        })
    );
    expect(sendCollab.status).toBe(201);
    expect(sendCollab.body.status).toBe('pending');
    idsA.collabReqId = sendCollab.body.id;

    // 1. College B sees the collaboration request as receiver and approves it
    const bCollabList = await asB(
      request(app.getHttpServer()).get(`${BASE}/collaboration-requests?direction=receiver&status=pending`)
    );
    expect(bCollabList.status).toBe(200);
    expect(bCollabList.body.data.length).toBe(1);
    expect(bCollabList.body.data[0].id).toBe(idsA.collabReqId);

    const bApprove = await asB(
      request(app.getHttpServer())
        .post(`${BASE}/collaboration-requests/${idsA.collabReqId}/decide`)
        .send({ decision: 'approved' })
    );
    expect(bApprove.status).toBe(201);
    expect(bApprove.body.status).toBe('approved');

    // 2. College C (neither sender nor receiver) sees ZERO collaboration requests and gets 404 on decide!
    const cCollabList = await asC(request(app.getHttpServer()).get(`${BASE}/collaboration-requests`));
    expect(cCollabList.status).toBe(200);
    expect(cCollabList.body.data.length).toBe(0);

    const cDecide = await asC(
      request(app.getHttpServer())
        .post(`${BASE}/collaboration-requests/${idsA.collabReqId}/decide`)
        .send({ decision: 'declined' })
    );
    expect(cDecide.status).toBe(404);

    // 3. Across EVERY OTHER endpoint of LMS, College B sees ZERO rows of College A and gets 404 on College A's IDs
    const listEndpoints = [
      `${BASE}/courses`,
      `${BASE}/modules`,
      `${BASE}/contents`,
      `${BASE}/content-reviews`,
      `${BASE}/approvers`,
      `${BASE}/enrollments`,
      `${BASE}/progress`,
      `${BASE}/collaborators`,
      `${BASE}/discussions`,
      `${BASE}/ratings`,
      `${BASE}/badges`,
      `${BASE}/syllabus-links`,
      `${BASE}/employee-learnings`,
    ];
    for (const ep of listEndpoints) {
      const resB = await asB(request(app.getHttpServer()).get(ep));
      expect(resB.status).toBe(200);
      expect(resB.body.data.length).toBe(0);
    }

    for (const detailEp of [
      `${BASE}/courses/${idsA.courseId}`,
      `${BASE}/modules/${idsA.mod1Id}`,
      `${BASE}/contents/${idsA.testContentId}`,
    ]) {
      const res404 = await asB(request(app.getHttpServer()).get(detailEp));
      expect(res404.status).toBe(404);
    }

    // 4. Direct PostgreSQL RLS verification inside withTenantTransaction(collegeBId):
    //    All 12 tenant-owned LMS tables return 0 rows of College A, while lms_collaboration_request returns 1!
    await withTenantTransaction(collegeBId, async ({ query }) => {
      const isolatedTables = [
        'lms_course',
        'lms_module',
        'lms_content',
        'lms_enrollment',
        'lms_progress',
        'lms_collaborator',
        'lms_discussion',
        'lms_content_review',
        'lms_rating',
        'badge_award',
        'lms_unit_syllabus_link',
        'lms_course_assignment',
      ];
      for (const tbl of isolatedTables) {
        const r = await query(`SELECT COUNT(*)::int AS cnt FROM ${tbl}`);
        expect(r.rows[0].cnt).toBe(0);
      }

      const sharedCollab = await query(`SELECT COUNT(*)::int AS cnt FROM lms_collaboration_request`);
      expect(sharedCollab.rows[0].cnt).toBe(1);
    });

    // 5. Verify audit_log captured LMS mutations in College A
    await withTenantTransaction(collegeAId, async ({ query }) => {
      const auditRes = await query(
        `SELECT COUNT(*)::int AS cnt FROM audit_log WHERE entity LIKE 'lms.%'`
      );
      expect(auditRes.rows[0].cnt).toBeGreaterThan(5);
    });
  });
});
