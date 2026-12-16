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
const BASE = '/api/v1/syllabus';
const HOST_A = 'syllabus-a.test';
const HOST_B = 'syllabus-b.test';

async function cleanupSyllabusColleges(query: any) {
  const insts = await query("SELECT id FROM institution WHERE code IN ('test_syl_a', 'test_syl_b')");
  const ids = insts.rows.map((r: any) => r.id);
  if (ids.length === 0) return;
  const del = (sql: string) => query(sql, [ids]);

  await del('DELETE FROM audit_log WHERE institution_id = ANY($1)');
  await del('DELETE FROM module_setting WHERE institution_id = ANY($1)');
  await del('DELETE FROM learning_outcome WHERE institution_id = ANY($1)');
  await del('DELETE FROM course_outcome WHERE institution_id = ANY($1)');
  await del('DELETE FROM syllabus_edit_access WHERE institution_id = ANY($1)');
  await del('DELETE FROM syllabus_topic WHERE institution_id = ANY($1)');
  await del('DELETE FROM syllabus_unit WHERE institution_id = ANY($1)');
  await del('DELETE FROM course_registration WHERE institution_id = ANY($1)');
  await del('DELETE FROM offering_faculty WHERE institution_id = ANY($1)');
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

describe('Prompt 19: Syllabus (syllabus) Module Suite', () => {
  let app: INestApplication;

  let collegeAId: string;
  let collegeBId: string;

  let deptAId: string;
  let courseAId: string;
  let offeringAId: string;
  let fac1AId: string;
  let fac2AId: string;
  let stuAId: string;

  let courseBId: string;
  let offeringBId: string;
  let facBId: string;

  let adminAToken: string;
  let facultyAToken: string;
  let studentAToken: string;
  let restrictedAToken: string;
  let adminBToken: string;

  const createdA: Record<string, any> = {};
  const createdB: Record<string, any> = {};

  const asA = (req: request.Test, token = adminAToken) =>
    req.set('Host', HOST_A).set('Authorization', `Bearer ${token}`);
  const asB = (req: request.Test, token = adminBToken) =>
    req.set('Host', HOST_B).set('Authorization', `Bearer ${token}`);

  beforeAll(async () => {
    const pwHash = await bcrypt.hash('Password@123', 10);
    let adminAUserId = '';
    let facultyAUserId = '';
    let studentAUserId = '';
    let restrictedAUserId = '';
    let adminBUserId = '';

    await withPlatformTransaction(async ({ query }) => {
      await cleanupSyllabusColleges(query);

      // ----------------- COLLEGE A (starts with syllabus OFF by default) -----------------
      const instA = await query(
        `INSERT INTO institution (code, name, type, status)
         VALUES ('test_syl_a', 'Syllabus Test Autonomous College A', 'autonomous_college', 'active')
         RETURNING id`
      );
      collegeAId = String(instA.rows[0].id);

      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeAId,
        HOST_A,
      ]);
      // Enable course_management (required dependency) while leaving syllabus OFF initially
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled) VALUES ($1, 'course_management', true)`,
        [collegeAId]
      );

      await query(
        `INSERT INTO institution_profile (institution_id, short_name, institute_code, email)
         VALUES ($1, 'STACA', 'AISHE-C-82001', 'info@syllabus-a.test')`,
        [collegeAId]
      );

      const ayA = await query(
        `INSERT INTO academic_year (institution_id, label, starts_on, ends_on, is_current)
         VALUES ($1, '2026-27', '2026-06-01', '2027-05-31', true) RETURNING id`,
        [collegeAId]
      );
      const tA = await query(
        `INSERT INTO term (institution_id, academic_year_id, name, seq, starts_on, ends_on)
         VALUES ($1, $2, 'Semester 1', 1, '2026-06-01', '2026-11-30') RETURNING id`,
        [collegeAId, ayA.rows[0].id]
      );
      const dA = await query(
        `INSERT INTO department (institution_id, code, name, kind, is_active)
         VALUES ($1, 'CSE', 'Computer Science & Engineering', 'academic', true) RETURNING id`,
        [collegeAId]
      );
      deptAId = String(dA.rows[0].id);

      const pA = await query(
        `INSERT INTO program (institution_id, department_id, code, name, level, duration_terms, sanctioned_intake, is_active)
         VALUES ($1, $2, 'BTECH-CSE', 'B.Tech Computer Science', 'ug', 8, 120, true) RETURNING id`,
        [collegeAId, deptAId]
      );
      const bA = await query(
        `INSERT INTO batch (institution_id, program_id, start_year, end_year, is_active)
         VALUES ($1, $2, 2026, 2030, true) RETURNING id`,
        [collegeAId, pA.rows[0].id]
      );
      const sA = await query(
        `INSERT INTO section (institution_id, batch_id, term_id, name, is_active)
         VALUES ($1, $2, $3, 'Division A', true) RETURNING id`,
        [collegeAId, bA.rows[0].id, tA.rows[0].id]
      );

      const cA = await query(
        `INSERT INTO course (institution_id, department_id, code, title, course_type, credits, course_kind, is_active)
         VALUES ($1, $2, 'CSE-101', 'Data Structures & Algorithms', 'theory', 4.0, 'theory', true)
         RETURNING id`,
        [collegeAId, deptAId]
      );
      courseAId = String(cA.rows[0].id);

      const offA = await query(
        `INSERT INTO course_offering (institution_id, course_id, term_id, section_id, status)
         VALUES ($1, $2, $3, $4, 'running') RETURNING id`,
        [collegeAId, courseAId, tA.rows[0].id, sA.rows[0].id]
      );
      offeringAId = String(offA.rows[0].id);

      // Admin A
      const pAdminA = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Rajesh', 'Kulkarni', 'admin@syllabus-a.test') RETURNING id`,
        [collegeAId]
      );
      const uAdminA = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin@syllabus-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pAdminA.rows[0].id, pwHash]
      );
      adminAUserId = String(uAdminA.rows[0].id);

      const e1 = await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type, joined_on)
         VALUES ($1, $2, 'FAC-SYL-01', $3, 'Professor', 'teaching', '2019-06-01') RETURNING id`,
        [collegeAId, pAdminA.rows[0].id, deptAId]
      );
      fac1AId = String(e1.rows[0].id);

      // Teaching Faculty (Non-Admin!)
      const pFac = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Anjali', 'Menon', 'faculty@syllabus-a.test') RETURNING id`,
        [collegeAId]
      );
      const uFac = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'faculty@syllabus-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pFac.rows[0].id, pwHash]
      );
      facultyAUserId = String(uFac.rows[0].id);

      const e2 = await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type, joined_on)
         VALUES ($1, $2, 'FAC-SYL-02', $3, 'Assistant Professor', 'teaching', '2022-06-01') RETURNING id`,
        [collegeAId, pFac.rows[0].id, deptAId]
      );
      fac2AId = String(e2.rows[0].id);

      await query(
        `INSERT INTO offering_faculty (institution_id, offering_id, employee_id, role, from_date)
         VALUES ($1, $2, $3, 'primary', '2026-06-01')`,
        [collegeAId, offeringAId, fac2AId]
      );

      // Student A (enrolled in offeringAId)
      const pStu = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Karthik', 'Student', 'student@syllabus-a.test') RETURNING id`,
        [collegeAId]
      );
      const uStu = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'student@syllabus-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pStu.rows[0].id, pwHash]
      );
      studentAUserId = String(uStu.rows[0].id);
      const stA = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, roll_no, status)
         VALUES ($1, $2, 'ADM-SYL-01', 'CSE-01', 'active') RETURNING id`,
        [collegeAId, pStu.rows[0].id]
      );
      stuAId = String(stA.rows[0].id);
      await query(
        `INSERT INTO course_registration (institution_id, student_id, offering_id, attempt_type)
         VALUES ($1, $2, $3, 'regular')`,
        [collegeAId, stuAId, offeringAId]
      );

      // Restricted Staff
      const pRest = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Mohan', 'Storekeeper', 'restricted@syllabus-a.test') RETURNING id`,
        [collegeAId]
      );
      const uRest = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'restricted@syllabus-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pRest.rows[0].id, pwHash]
      );
      restrictedAUserId = String(uRest.rows[0].id);

      // Roles for College A
      const rAdmin = await query(
        `INSERT INTO role (institution_id, code, name) VALUES ($1, 'college_admin', 'College admin') RETURNING id`,
        [collegeAId]
      );
      await query(
        `INSERT INTO user_role (institution_id, user_id, role_id, scope_type) VALUES ($1, $2, $3, 'institution')`,
        [collegeAId, adminAUserId, rAdmin.rows[0].id]
      );
      await query(
        `INSERT INTO role_permission (institution_id, role_id, permission_id)
         SELECT $1, $2, id FROM permission WHERE code LIKE 'syllabus.%'`,
        [collegeAId, rAdmin.rows[0].id]
      );

      const rFac = await query(
        `INSERT INTO role (institution_id, code, name) VALUES ($1, 'faculty', 'Faculty') RETURNING id`,
        [collegeAId]
      );
      await query(
        `INSERT INTO user_role (institution_id, user_id, role_id, scope_type) VALUES ($1, $2, $3, 'institution')`,
        [collegeAId, facultyAUserId, rFac.rows[0].id]
      );

      const rStu = await query(
        `INSERT INTO role (institution_id, code, name) VALUES ($1, 'student', 'Student') RETURNING id`,
        [collegeAId]
      );
      await query(
        `INSERT INTO user_role (institution_id, user_id, role_id, scope_type) VALUES ($1, $2, $3, 'self')`,
        [collegeAId, studentAUserId, rStu.rows[0].id]
      );

      const rRest = await query(
        `INSERT INTO role (institution_id, code, name) VALUES ($1, 'no_syl_role', 'No Syllabus Role') RETURNING id`,
        [collegeAId]
      );
      await query(
        `INSERT INTO user_role (institution_id, user_id, role_id, scope_type) VALUES ($1, $2, $3, 'institution')`,
        [collegeAId, restrictedAUserId, rRest.rows[0].id]
      );

      // ----------------- COLLEGE B (Affiliated college with syllabus ON) -----------------
      const instB = await query(
        `INSERT INTO institution (code, name, type, status)
         VALUES ('test_syl_b', 'Syllabus Test Affiliated College B', 'affiliated_college', 'active')
         RETURNING id`
      );
      collegeBId = String(instB.rows[0].id);

      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeBId,
        HOST_B,
      ]);
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'course_management', true), ($1, 'syllabus', true)`,
        [collegeBId]
      );

      const ayB = await query(
        `INSERT INTO academic_year (institution_id, label, starts_on, ends_on, is_current)
         VALUES ($1, '2026-27', '2026-06-01', '2027-05-31', true) RETURNING id`,
        [collegeBId]
      );
      const tB = await query(
        `INSERT INTO term (institution_id, academic_year_id, name, seq, starts_on, ends_on)
         VALUES ($1, $2, 'Semester 1', 1, '2026-06-01', '2026-11-30') RETURNING id`,
        [collegeBId, ayB.rows[0].id]
      );
      const dB = await query(
        `INSERT INTO department (institution_id, code, name, kind, is_active)
         VALUES ($1, 'IT', 'Information Technology', 'academic', true) RETURNING id`,
        [collegeBId]
      );
      const cB = await query(
        `INSERT INTO course (institution_id, department_id, code, title, course_type, credits, course_kind, is_active)
         VALUES ($1, $2, 'IT-101', 'College B Database Foundations', 'theory', 3.0, 'theory', true) RETURNING id`,
        [collegeBId, dB.rows[0].id]
      );
      courseBId = String(cB.rows[0].id);

      const offB = await query(
        `INSERT INTO course_offering (institution_id, course_id, term_id, status)
         VALUES ($1, $2, $3, 'running') RETURNING id`,
        [collegeBId, courseBId, tB.rows[0].id]
      );
      offeringBId = String(offB.rows[0].id);

      const pAdminB = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Sunita', 'AdminB', 'admin@syllabus-b.test') RETURNING id`,
        [collegeBId]
      );
      const uAdminB = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin@syllabus-b.test', $3, 'active') RETURNING id`,
        [collegeBId, pAdminB.rows[0].id, pwHash]
      );
      adminBUserId = String(uAdminB.rows[0].id);

      const eB = await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type, joined_on)
         VALUES ($1, $2, 'FAC-B-01', $3, 'Professor', 'teaching', '2020-06-01') RETURNING id`,
        [collegeBId, pAdminB.rows[0].id, dB.rows[0].id]
      );
      facBId = String(eB.rows[0].id);

      const rAdminB = await query(
        `INSERT INTO role (institution_id, code, name) VALUES ($1, 'college_admin', 'College admin') RETURNING id`,
        [collegeBId]
      );
      await query(
        `INSERT INTO user_role (institution_id, user_id, role_id, scope_type) VALUES ($1, $2, $3, 'institution')`,
        [collegeBId, adminBUserId, rAdminB.rows[0].id]
      );
      await query(
        `INSERT INTO role_permission (institution_id, role_id, permission_id)
         SELECT $1, $2, id FROM permission WHERE code LIKE 'syllabus.%'`,
        [collegeBId, rAdminB.rows[0].id]
      );
    });

    const allSylPerms = await withPlatformTransaction(async ({ query }) => {
      const r = await query(`SELECT code FROM permission WHERE code LIKE 'syllabus.%'`);
      return r.rows.map((x: any) => x.code as string);
    });

    const facultyPerms = allSylPerms.filter(
      (c) =>
        c !== 'syllabus.settings.configure' &&
        !c.startsWith('syllabus.syllabus_edit_access.create') &&
        !c.startsWith('syllabus.syllabus_edit_access.update') &&
        !c.startsWith('syllabus.syllabus_edit_access.delete')
    );
    const studentPerms = allSylPerms.filter((c) => c.endsWith('.view'));

    const sign = (userId: string, institutionId: string, roles: string[], permissions: string[]) =>
      jwt.sign({ userId, sub: userId, institutionId, roles, permissions }, JWT_SECRET, { expiresIn: '2h' });

    adminAToken = sign(adminAUserId, collegeAId, ['College admin'], allSylPerms);
    facultyAToken = sign(facultyAUserId, collegeAId, ['Faculty'], facultyPerms);
    studentAToken = sign(studentAUserId, collegeAId, ['Student'], studentPerms);
    restrictedAToken = sign(restrictedAUserId, collegeAId, ['No Syllabus Role'], ['workspace.notice.view']);
    adminBToken = sign(adminBUserId, collegeBId, ['College admin'], allSylPerms);

    app = await NestFactory.create(AppModule, { logger: false });
    app.setGlobalPrefix('api/v1');
    app.use(cookieParser());
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  });

  afterAll(async () => {
    if (app) await app.close();
    await withPlatformTransaction(async ({ query }) => {
      await cleanupSyllabusColleges(query);
    });
    await closePools();
  });

  // =========================================================================
  // 1. MODULE SWITCH & NAVIGATION HIDING
  // =========================================================================

  it('hides syllabus from navigation and returns 403 MODULE_DISABLED on every endpoint when switched off, and enables cleanly when switched on', async () => {
    const ovOff = await asA(request(app.getHttpServer()).get(`${BASE}/overview`));
    expect(ovOff.status).toBe(403);
    expect(ovOff.body.code).toBe('MODULE_DISABLED');

    const stuOff = await asA(request(app.getHttpServer()).get(`${BASE}/student/courses`), studentAToken);
    expect(stuOff.status).toBe(403);
    expect(stuOff.body.code).toBe('MODULE_DISABLED');

    const navOff = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    expect(navOff.status).toBe(200);
    const codesOff = (navOff.body.suites || []).flatMap((s: any) => s.modules.map((m: any) => m.code));
    expect(codesOff).not.toContain('syllabus');

    // Switch syllabus ON for College A
    await withPlatformTransaction(async ({ query }) => {
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'syllabus', true)
         ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
        [collegeAId]
      );
    });

    const navOn = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    expect(navOn.status).toBe(200);
    const sylNav = (navOn.body.suites || [])
      .flatMap((s: any) => s.modules)
      .find((m: any) => m.code === 'syllabus');
    expect(sylNav).toBeDefined();
    expect(sylNav.name).toBe('Syllabus');
    expect(sylNav.path).toBe('/syllabus');

    const ovOn = await asA(request(app.getHttpServer()).get(`${BASE}/overview`));
    expect(ovOn.status).toBe(200);
    expect(ovOn.body.kpis).toBeDefined();
  });

  // =========================================================================
  // 2. ROLE-BASED PERMISSIONS MATRIX
  // =========================================================================

  it('enforces role-based permissions across College Admin, Faculty, Student, and Restricted roles', async () => {
    // Restricted user -> 403
    const restOv = await asA(request(app.getHttpServer()).get(`${BASE}/overview`), restrictedAToken);
    expect(restOv.status).toBe(403);

    // Student -> 200 on GET student/courses, 403 PERMISSION_DENIED on POST /units, reorder COs, and export
    const stuCourses = await asA(request(app.getHttpServer()).get(`${BASE}/student/courses`), studentAToken);
    expect(stuCourses.status).toBe(200);

    const stuAddUnit = await asA(
      request(app.getHttpServer()).post(`${BASE}/units`).send({ course_id: courseAId, seq: 1, title: 'Forbidden' }),
      studentAToken
    );
    expect(stuAddUnit.status).toBe(403);
    expect(stuAddUnit.body.code).toBe('PERMISSION_DENIED');

    const stuExport = await asA(request(app.getHttpServer()).get(`${BASE}/units/export`), studentAToken);
    expect(stuExport.status).toBe(403);

    // Faculty -> 403 on toggling syllabus_edit_access, updating student visibility settings, and templates
    const facToggle = await asA(
      request(app.getHttpServer()).post(`${BASE}/edit-access/${offeringAId}/toggle`).send({ is_open: false }),
      facultyAToken
    );
    expect(facToggle.status).toBe(403);
    expect(facToggle.body.code).toBe('PERMISSION_DENIED');

    const facVis = await asA(
      request(app.getHttpServer())
        .put(`${BASE}/settings/outcome-visibility`)
        .send({ show_co_to_students: false, show_lo_to_students: true }),
      facultyAToken
    );
    expect(facVis.status).toBe(403);

    // College Admin creates custom syllabus type
    const stRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/custom-syllabus-types`)
        .send({ code: 'THEORY_UNIT', label: 'Theory Lecture Unit', sort_order: 1 })
    );
    expect(stRes.status).toBe(201);
    createdA.syllabusTypeId = stRes.body.id;
  });

  // =========================================================================
  // 3. UNITS, ADD TOPIC, SUBTOPIC ADDITION, ASSIGN INSTRUCTOR & BUSINESS RULE 1 (SYLLABUS EDIT ACCESS LOCK)
  // =========================================================================

  it('supports Add Topic, Subtopic Addition, Assign Instructor to topic, and enforces Business Rule 1 (when syllabus_edit_access is closed only admins can change units and topics)', async () => {
    // 1. While syllabus_edit_access is OPEN (default), Faculty CAN create Unit, Topic, Subtopic, and Assign Instructor
    const unit1 = await asA(
      request(app.getHttpServer()).post(`${BASE}/units`).send({
        course_id: courseAId,
        seq: 1,
        title: 'Unit 1: Linear Structures & Complexity',
        planned_hours: 12.5,
        syllabus_type_id: createdA.syllabusTypeId,
      }),
      facultyAToken
    );
    expect(unit1.status).toBe(201);
    expect(unit1.body.planned_hours).toBe('12.5');
    createdA.unit1Id = unit1.body.id;

    const topic1 = await asA(
      request(app.getHttpServer()).post(`${BASE}/topics`).send({
        unit_id: createdA.unit1Id,
        seq: 1,
        title: 'Asymptotic Bounds & Recurrences',
        planned_hours: 4.0,
      }),
      facultyAToken
    );
    expect(topic1.status).toBe(201);
    createdA.topic1Id = topic1.body.id;

    // Subtopic Addition under topic1
    const subtopic1 = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/topics/${createdA.topic1Id}/subtopics`)
        .send({
          seq: 1,
          title: 'Master Theorem Derivations',
          planned_hours: 2.0,
        }),
      facultyAToken
    );
    expect(subtopic1.status).toBe(201);
    expect(subtopic1.body.parent_topic_id).toBe(createdA.topic1Id);
    expect(subtopic1.body.unit_id).toBe(createdA.unit1Id);
    createdA.subtopic1Id = subtopic1.body.id;

    // Assign Instructor to topic
    const assignInst = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/topics/${createdA.topic1Id}/assign-instructor`)
        .send({ instructor_employee_id: fac2AId }),
      facultyAToken
    );
    expect(assignInst.status).toBe(201);
    expect(assignInst.body.instructor_employee_id).toBe(fac2AId);

    // 2. Admin CLOSES syllabus_edit_access for offeringAId
    const closeAccess = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/edit-access/${offeringAId}/toggle`)
        .send({ is_open: false })
    );
    expect(closeAccess.status).toBe(201);
    expect(closeAccess.body.is_open).toBe(false);

    // 3. BUSINESS RULE 1: Faculty is BLOCKED (403 SYLLABUS_EDIT_ACCESS_CLOSED) from changing units, topics, subtopics, instructors, or importing!
    const facUnitBlocked = await asA(
      request(app.getHttpServer()).post(`${BASE}/units`).send({
        course_id: courseAId,
        seq: 2,
        title: 'Faculty Blocked Unit',
      }),
      facultyAToken
    );
    expect(facUnitBlocked.status).toBe(403);
    expect(facUnitBlocked.body.code).toBe('SYLLABUS_EDIT_ACCESS_CLOSED');

    const facUnitUpdBlocked = await asA(
      request(app.getHttpServer()).put(`${BASE}/units/${createdA.unit1Id}`).send({ title: 'Tampered Unit' }),
      facultyAToken
    );
    expect(facUnitUpdBlocked.status).toBe(403);
    expect(facUnitUpdBlocked.body.code).toBe('SYLLABUS_EDIT_ACCESS_CLOSED');

    const facTopicBlocked = await asA(
      request(app.getHttpServer()).post(`${BASE}/topics`).send({
        unit_id: createdA.unit1Id,
        title: 'Faculty Blocked Topic',
      }),
      facultyAToken
    );
    expect(facTopicBlocked.status).toBe(403);
    expect(facTopicBlocked.body.code).toBe('SYLLABUS_EDIT_ACCESS_CLOSED');

    const facSubtopicBlocked = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/topics/${createdA.topic1Id}/subtopics`)
        .send({ title: 'Faculty Blocked Subtopic' }),
      facultyAToken
    );
    expect(facSubtopicBlocked.status).toBe(403);
    expect(facSubtopicBlocked.body.code).toBe('SYLLABUS_EDIT_ACCESS_CLOSED');

    const facAssignBlocked = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/topics/${createdA.topic1Id}/assign-instructor`)
        .send({ instructor_employee_id: fac1AId }),
      facultyAToken
    );
    expect(facAssignBlocked.status).toBe(403);
    expect(facAssignBlocked.body.code).toBe('SYLLABUS_EDIT_ACCESS_CLOSED');

    const facDelBlocked = await asA(
      request(app.getHttpServer()).delete(`${BASE}/topics/${createdA.subtopic1Id}`),
      facultyAToken
    );
    expect(facDelBlocked.status).toBe(403);
    expect(facDelBlocked.body.code).toBe('SYLLABUS_EDIT_ACCESS_CLOSED');

    const facImportBlocked = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/import`)
        .send({
          csv: [
            'course_code,unit_seq,unit_title,unit_planned_hours,syllabus_type_code,topic_seq,topic_title,subtopic_seq,subtopic_title,planned_hours,instructor_employee_code',
            'CSE-101,2,Unit 2 Blocked,10.0,,1,Blocked Topic,,,2.0,FAC-SYL-02',
          ].join('\n'),
        }),
      facultyAToken
    );
    expect(facImportBlocked.status).toBe(403);
    expect(facImportBlocked.body.code).toBe('SYLLABUS_EDIT_ACCESS_CLOSED');

    // 4. BUSINESS RULE 1: College Admin CAN still change units and topics while syllabus_edit_access is CLOSED!
    const adminUnitWhileClosed = await asA(
      request(app.getHttpServer()).post(`${BASE}/units`).send({
        course_id: courseAId,
        seq: 2,
        title: 'Unit 2: Trees & Graphs (Added by Admin While Closed)',
        planned_hours: 14.0,
      })
    );
    expect(adminUnitWhileClosed.status).toBe(201);
    createdA.unit2Id = adminUnitWhileClosed.body.id;

    const adminTopicWhileClosed = await asA(
      request(app.getHttpServer()).post(`${BASE}/topics`).send({
        unit_id: createdA.unit2Id,
        seq: 1,
        title: 'AVL and Red-Black Search Trees',
        instructor_employee_id: fac1AId,
        planned_hours: 6.0,
      })
    );
    expect(adminTopicWhileClosed.status).toBe(201);
    createdA.topic2Id = adminTopicWhileClosed.body.id;

    // 5. Re-open syllabus_edit_access -> Faculty can add subtopic again!
    const reopen = await asA(
      request(app.getHttpServer()).post(`${BASE}/edit-access/${offeringAId}/toggle`).send({ is_open: true })
    );
    expect(reopen.status).toBe(201);
    expect(reopen.body.is_open).toBe(true);

    const facAfterReopen = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/topics/${createdA.topic2Id}/subtopics`)
        .send({ seq: 1, title: 'AVL Single and Double Rotations', planned_hours: 3.0 }),
      facultyAToken
    );
    expect(facAfterReopen.status).toBe(201);
  });

  // =========================================================================
  // 4. VIEW CO & LO, CO ORDERING (FACULTY ACCESS), AND STUDENT WEB APP CO & LO VISIBILITY
  // =========================================================================

  it('supports View CO & LO, Academic Planning CO Ordering (Faculty Access), and server-enforced Student Web App CO & LO Outcome Visibility', async () => {
    // 1. Faculty creates 3 Course Outcomes (CO1, CO2, CO3) & 2 Learning Outcomes (LO1.1, LO2.1)
    const co1 = await asA(
      request(app.getHttpServer()).post(`${BASE}/course-outcomes`).send({
        course_id: courseAId,
        code: 'CO1',
        statement: 'Analyze time and space complexity of linear algorithms.',
        bloom_level: 4,
        target_pct: 65,
      }),
      facultyAToken
    );
    expect(co1.status).toBe(201);
    createdA.co1Id = co1.body.id;

    const co2 = await asA(
      request(app.getHttpServer()).post(`${BASE}/course-outcomes`).send({
        course_id: courseAId,
        code: 'CO2',
        statement: 'Implement balanced search trees and priority queues.',
        bloom_level: 6,
        target_pct: 60,
      }),
      facultyAToken
    );
    expect(co2.status).toBe(201);
    createdA.co2Id = co2.body.id;

    const co3 = await asA(
      request(app.getHttpServer()).post(`${BASE}/course-outcomes`).send({
        course_id: courseAId,
        code: 'CO3',
        statement: 'Apply shortest-path graph algorithms to network routing.',
        bloom_level: 3,
        target_pct: 70,
      }),
      facultyAToken
    );
    expect(co3.status).toBe(201);
    createdA.co3Id = co3.body.id;

    const lo1 = await asA(
      request(app.getHttpServer()).post(`${BASE}/learning-outcomes`).send({
        course_id: courseAId,
        unit_id: createdA.unit1Id,
        co_id: createdA.co1Id,
        code: 'LO1.1',
        statement: 'Solve divide-and-conquer recurrences using Master Theorem.',
        bloom_level: 'Analyze (L4)',
        seq: 1,
      }),
      facultyAToken
    );
    expect(lo1.status).toBe(201);
    createdA.lo1Id = lo1.body.id;

    // 2. Academic Planning – CO Ordering Feature (Faculty Access): reorder [CO3, CO1, CO2]
    const reordered = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/course-outcomes/reorder`)
        .send({
          course_id: courseAId,
          ordered_co_ids: [createdA.co3Id, createdA.co1Id, createdA.co2Id],
        }),
      facultyAToken
    );
    expect(reordered.status).toBe(201);
    expect(reordered.body.course_outcomes.map((c: any) => c.code)).toEqual(['CO3', 'CO1', 'CO2']);
    expect(reordered.body.course_outcomes.map((c: any) => c.seq)).toEqual([1, 2, 3]);

    // 3. Student Web App – CO & LO Outcome Visibility (both visible by default)
    const stuViewBothOn = await asA(
      request(app.getHttpServer()).get(`${BASE}/student/courses/${courseAId}`),
      studentAToken
    );
    expect(stuViewBothOn.status).toBe(200);
    expect(stuViewBothOn.body.co_visible).toBe(true);
    expect(stuViewBothOn.body.lo_visible).toBe(true);
    expect(stuViewBothOn.body.course_outcomes.map((c: any) => c.code)).toEqual(['CO3', 'CO1', 'CO2']);
    expect(stuViewBothOn.body.learning_outcomes.length).toBe(1);
    expect(stuViewBothOn.body.units.length).toBe(2);

    // 4. Admin hides COs while keeping LOs visible on Student Web App
    const hideCo = await asA(
      request(app.getHttpServer())
        .put(`${BASE}/settings/outcome-visibility`)
        .send({ show_co_to_students: false, show_lo_to_students: true })
    );
    expect(hideCo.status).toBe(200);

    const stuViewCoHidden = await asA(
      request(app.getHttpServer()).get(`${BASE}/student/courses/${courseAId}`),
      studentAToken
    );
    expect(stuViewCoHidden.status).toBe(200);
    expect(stuViewCoHidden.body.co_visible).toBe(false);
    expect(stuViewCoHidden.body.course_outcomes).toEqual([]);
    expect(stuViewCoHidden.body.lo_visible).toBe(true);
    expect(stuViewCoHidden.body.learning_outcomes.length).toBe(1);

    // 5. Admin hides both COs and LOs -> Student sees syllabus units & topics, 0 COs and 0 LOs
    await asA(
      request(app.getHttpServer())
        .put(`${BASE}/settings/outcome-visibility`)
        .send({ show_co_to_students: false, show_lo_to_students: false })
    );
    const stuViewBothHidden = await asA(
      request(app.getHttpServer()).get(`${BASE}/student/courses/${courseAId}`),
      studentAToken
    );
    expect(stuViewBothHidden.body.co_visible).toBe(false);
    expect(stuViewBothHidden.body.lo_visible).toBe(false);
    expect(stuViewBothHidden.body.course_outcomes).toEqual([]);
    expect(stuViewBothHidden.body.learning_outcomes).toEqual([]);
    expect(stuViewBothHidden.body.units.length).toBe(2);

    // Restore visibility On
    await asA(
      request(app.getHttpServer())
        .put(`${BASE}/settings/outcome-visibility`)
        .send({ show_co_to_students: true, show_lo_to_students: true })
    );
  });

  // =========================================================================
  // 5. IMPORT SYLLABUS (TEMPLATE, VALIDATION ERRORS, ROUND TRIP), FILTERED EXPORTS & WORKER PDF
  // =========================================================================

  it('supports Syllabus CSV template download, validation error CSV, round-trip import, filtered exports, and editable document_template PDF in worker', async () => {
    // 1. Download template
    const tmpl = await asA(request(app.getHttpServer()).get(`${BASE}/import/template`), facultyAToken);
    expect(tmpl.status).toBe(200);
    expect(tmpl.text).toContain(
      'course_code,unit_seq,unit_title,unit_planned_hours,syllabus_type_code,topic_seq,topic_title,subtopic_seq,subtopic_title,planned_hours,instructor_employee_code'
    );

    // 2. Import with validation errors -> returns error_csv and downloadable error file
    const badImp = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/import`)
        .send({
          csv: [
            'course_code,unit_seq,unit_title,unit_planned_hours,syllabus_type_code,topic_seq,topic_title,subtopic_seq,subtopic_title,planned_hours,instructor_employee_code',
            'NO-SUCH-COURSE,1,Unit X,10.0,,1,Topic X,,,2.0,',
            'CSE-101,3,Unit 3,10.55,,1,Bad Hours,,,2.0,',
            'CSE-101,3,Unit 3,10.0,,1,Unknown Instructor,,,2.0,NO-SUCH-EMP',
          ].join('\n'),
        }),
      facultyAToken
    );
    expect(badImp.status).toBe(201);
    expect(badImp.body.error_rows).toBe(3);
    expect(badImp.body.ok_rows).toBe(0);
    expect(badImp.body.error_csv).toContain('NO-SUCH-COURSE');

    const errFile = await asA(
      request(app.getHttpServer()).get(`${BASE}/import-jobs/${badImp.body.import_job_id}/errors`),
      facultyAToken
    );
    expect(errFile.status).toBe(200);
    expect(errFile.text).toContain('NO-SUCH-EMP');

    // 3. Valid round-trip import of Unit 3 + Topic + Subtopic + Instructor
    const goodImp = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/import`)
        .send({
          csv: [
            'course_code,unit_seq,unit_title,unit_planned_hours,syllabus_type_code,topic_seq,topic_title,subtopic_seq,subtopic_title,planned_hours,instructor_employee_code',
            'CSE-101,3,Unit 3: Dynamic Programming & Greedy Design,10.0,THEORY_UNIT,1,Knapsack & Bellman Optimality,1,0-1 vs Fractional Knapsack Proofs,2.5,FAC-SYL-02',
            'CSE-101,3,Unit 3: Dynamic Programming & Greedy Design,10.0,THEORY_UNIT,2,Huffman Coding & Matroids,,,3.0,FAC-SYL-01',
          ].join('\n'),
        }),
      facultyAToken
    );
    expect(goodImp.status).toBe(201);
    expect(goodImp.body.ok_rows).toBe(2);
    expect(goodImp.body.error_rows).toBe(0);

    // 4. Filtered CSV export (subtopics only)
    const subExport = await asA(
      request(app.getHttpServer()).get(`${BASE}/topics/export?course_id=${courseAId}&kind=subtopic`),
      facultyAToken
    );
    expect(subExport.status).toBe(200);
    expect(subExport.body.csv).toContain('0-1 vs Fractional Knapsack Proofs');
    expect(subExport.body.csv).toContain('Master Theorem Derivations');
    expect(subExport.body.csv).not.toContain('Huffman Coding & Matroids');

    // 5. Editable document_template & Worker PDF Rendering
    const savedTmpl = await asA(
      request(app.getHttpServer()).post(`${BASE}/templates`).send({
        name: 'College A Custom Course Syllabus Print Dossier',
        orientation: 'portrait',
        body_html:
          '<div><h1>{{course_code}} — {{course_title}}</h1>{{outcomes_html}}{{units_topics_html}}</div>',
        is_default: true,
      })
    );
    expect(savedTmpl.status).toBe(201);

    const printed = await asA(
      request(app.getHttpServer()).post(`${BASE}/print`).send({
        course_id: courseAId,
        template_id: savedTmpl.body.id,
      })
    );
    expect(printed.status).toBe(201);
    expect(printed.body.rendered_html).toContain('CSE-101');
    expect(printed.body.rendered_html).toContain('Knapsack & Bellman Optimality');

    const workerPdf = await renderDocumentTemplateToPdf({
      institutionId: collegeAId,
      exportJobId: printed.body.export_job_id,
      templateId: printed.body.template_id,
      orientation: printed.body.orientation,
      renderedHtml: printed.body.rendered_html,
    });
    expect(workerPdf.status).toBe('done');
    expect(Buffer.from(workerPdf.pdfBase64, 'base64').toString('utf8').startsWith('%PDF-1.4')).toBe(true);
  });

  // =========================================================================
  // 6. TWO-COLLEGE RLS ISOLATION ACROSS ALL 5 TABLES & ENDPOINTS + AUDIT LOG
  // =========================================================================

  it('proves strict two-college RLS isolation across syllabus_unit, syllabus_topic, syllabus_edit_access, learning_outcome, and course_outcome and every endpoint, and records audit_log', async () => {
    // Seed College B across all 5 module-owned tables
    const uB = await asB(
      request(app.getHttpServer()).post(`${BASE}/units`).send({
        course_id: courseBId,
        seq: 1,
        title: 'College B Unit 1: Relational Models',
        planned_hours: 10.0,
      })
    );
    expect(uB.status).toBe(201);
    createdB.unitId = uB.body.id;

    const tB = await asB(
      request(app.getHttpServer()).post(`${BASE}/topics`).send({
        unit_id: createdB.unitId,
        seq: 1,
        title: 'College B Normalization Topic',
        instructor_employee_id: facBId,
      })
    );
    expect(tB.status).toBe(201);

    const seaB = await asB(
      request(app.getHttpServer()).post(`${BASE}/edit-access/${offeringBId}/toggle`).send({ is_open: true })
    );
    expect(seaB.status).toBe(201);

    const coB = await asB(
      request(app.getHttpServer()).post(`${BASE}/course-outcomes`).send({
        course_id: courseBId,
        code: 'CO1',
        statement: 'College B CO1 Statement',
        bloom_level: 3,
      })
    );
    expect(coB.status).toBe(201);

    const loB = await asB(
      request(app.getHttpServer()).post(`${BASE}/learning-outcomes`).send({
        course_id: courseBId,
        unit_id: createdB.unitId,
        co_id: coB.body.id,
        code: 'LO1.1',
        statement: 'College B LO1.1 Statement',
      })
    );
    expect(loB.status).toBe(201);

    // 1. Database-level RLS isolation across all 5 module-owned tables
    const moduleTables = [
      'syllabus_unit',
      'syllabus_topic',
      'syllabus_edit_access',
      'learning_outcome',
      'course_outcome',
    ];

    for (const tbl of moduleTables) {
      const rowsA = await withTenantTransaction(collegeAId, async ({ query }) => {
        const r = await query(`SELECT institution_id::text AS inst_id FROM ${tbl}`);
        return r.rows;
      });
      expect(rowsA.length).toBeGreaterThan(0);
      expect(rowsA.every((r: any) => r.inst_id === collegeAId)).toBe(true);

      const rowsB = await withTenantTransaction(collegeBId, async ({ query }) => {
        const r = await query(`SELECT institution_id::text AS inst_id FROM ${tbl}`);
        return r.rows;
      });
      expect(rowsB.length).toBeGreaterThan(0);
      expect(rowsB.every((r: any) => r.inst_id === collegeBId)).toBe(true);
    }

    // 2. Endpoint-level isolation: College B cannot read, mutate, toggle, reorder, or delete College A's resources
    expect((await asB(request(app.getHttpServer()).get(`${BASE}/courses/${courseAId}/tree`))).status).toBe(404);
    expect((await asB(request(app.getHttpServer()).get(`${BASE}/student/courses/${courseAId}`))).status).toBe(404);
    expect((await asB(request(app.getHttpServer()).get(`${BASE}/units/${createdA.unit1Id}`))).status).toBe(404);
    expect(
      (await asB(request(app.getHttpServer()).put(`${BASE}/units/${createdA.unit1Id}`).send({ title: 'Tampered' })))
        .status
    ).toBe(404);
    expect((await asB(request(app.getHttpServer()).delete(`${BASE}/units/${createdA.unit1Id}`))).status).toBe(404);
    expect((await asB(request(app.getHttpServer()).get(`${BASE}/topics/${createdA.topic1Id}`))).status).toBe(404);
    expect(
      (
        await asB(
          request(app.getHttpServer())
            .post(`${BASE}/topics/${createdA.topic1Id}/assign-instructor`)
            .send({ instructor_employee_id: facBId })
        )
      ).status
    ).toBe(404);
    expect((await asB(request(app.getHttpServer()).get(`${BASE}/edit-access/${offeringAId}`))).status).toBe(404);
    expect(
      (await asB(request(app.getHttpServer()).post(`${BASE}/edit-access/${offeringAId}/toggle`))).status
    ).toBe(404);
    expect((await asB(request(app.getHttpServer()).get(`${BASE}/course-outcomes/${createdA.co1Id}`))).status).toBe(404);
    expect(
      (
        await asB(
          request(app.getHttpServer())
            .post(`${BASE}/course-outcomes/reorder`)
            .send({ course_id: courseAId, ordered_co_ids: [createdA.co1Id] })
        )
      ).status
    ).toBe(404);
    expect((await asB(request(app.getHttpServer()).get(`${BASE}/learning-outcomes/${createdA.lo1Id}`))).status).toBe(404);

    // 3. Verify audit_log captured College A syllabus writes
    const auditCount = await withPlatformTransaction(async ({ query }) => {
      const r = await query(
        `SELECT COUNT(*)::int AS cnt FROM audit_log WHERE institution_id = $1 AND entity LIKE 'syllabus%'`,
        [collegeAId]
      );
      return r.rows[0].cnt;
    });
    expect(auditCount).toBeGreaterThan(15);
  });
});
