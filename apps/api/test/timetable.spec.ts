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
const BASE = '/api/v1/timetable';
const HOST_A = 'timetable-a.test';
const HOST_B = 'timetable-b.test';

async function cleanupTimetableColleges(query: any) {
  const insts = await query("SELECT id FROM institution WHERE code IN ('test_tt_a', 'test_tt_b')");
  const ids = insts.rows.map((r: any) => r.id);
  if (ids.length === 0) return;
  const del = (sql: string) => query(sql, [ids]);

  await del('DELETE FROM audit_log WHERE institution_id = ANY($1)');
  await del('DELETE FROM module_setting WHERE institution_id = ANY($1)');
  await del(
    `DELETE FROM workflow_action WHERE instance_id IN (
       SELECT id FROM workflow_instance WHERE institution_id = ANY($1)
     )`
  );
  await del('DELETE FROM workflow_instance WHERE institution_id = ANY($1)');
  await del('DELETE FROM workflow_definition WHERE institution_id = ANY($1)');
  await del('DELETE FROM approver_assignment WHERE institution_id = ANY($1)');
  await del('DELETE FROM attendance_record WHERE institution_id = ANY($1)');
  await del('DELETE FROM session_transfer_request WHERE institution_id = ANY($1)');
  await del('DELETE FROM session_request WHERE institution_id = ANY($1)');
  await del('DELETE FROM session_material WHERE institution_id = ANY($1)');
  await del('DELETE FROM session_topic WHERE institution_id = ANY($1)');
  await del('DELETE FROM class_session WHERE institution_id = ANY($1)');
  await del('DELETE FROM timetable_slot WHERE institution_id = ANY($1)');
  await del('DELETE FROM academic_rule WHERE institution_id = ANY($1)');
  await del('DELETE FROM academic_calendar_event WHERE institution_id = ANY($1)');
  await del('DELETE FROM syllabus_topic WHERE institution_id = ANY($1)');
  await del('DELETE FROM syllabus_unit WHERE institution_id = ANY($1)');
  await del('DELETE FROM offering_batch_member WHERE institution_id = ANY($1)');
  await del('DELETE FROM offering_batch WHERE institution_id = ANY($1)');
  await del('DELETE FROM course_registration WHERE institution_id = ANY($1)');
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

describe('Prompt 20: Timetable and sessions (timetable) Module Suite', () => {
  let app: INestApplication;

  let collegeAId: string;
  let collegeBId: string;

  let deptAId: string;
  let progAId: string;
  let termAId: string;
  let courseA1Id: string;
  let courseA2Id: string;
  let offeringA1Id: string;
  let offeringA2Id: string;
  let topicA1Id: string;
  let topicA2Id: string;
  let fac1AId: string; // Assigned to offeringA1
  let fac2AId: string; // Assigned to offeringA2 (unassigned to offeringA1 initially)
  let adminEmpAId: string;
  let stuAId: string;

  let offeringBId: string;
  let facBId: string;
  let topicBId: string;

  let adminAToken: string;
  let faculty1AToken: string;
  let faculty2AToken: string;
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
    let fac1AUserId = '';
    let fac2AUserId = '';
    let stuAUserId = '';
    let restrictedAUserId = '';
    let adminBUserId = '';

    await withPlatformTransaction(async ({ query }) => {
      await cleanupTimetableColleges(query);

      // ----------------- COLLEGE A (starts with timetable OFF by default) -----------------
      const instA = await query(
        `INSERT INTO institution (code, name, type, status)
         VALUES ('test_tt_a', 'Timetable Test Autonomous College A', 'autonomous_college', 'active')
         RETURNING id`
      );
      collegeAId = String(instA.rows[0].id);

      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeAId,
        HOST_A,
      ]);
      // Enable course_management & syllabus (dependencies), leaving timetable OFF initially
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'course_management', true), ($1, 'syllabus', true)`,
        [collegeAId]
      );

      await query(
        `INSERT INTO institution_profile (institution_id, short_name, institute_code, email)
         VALUES ($1, 'TTACA', 'AISHE-C-83001', 'info@timetable-a.test')`,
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

      // Holiday on Monday 2026-07-06 so term slot generator proves holiday skipping
      await query(
        `INSERT INTO academic_calendar_event (institution_id, academic_year_id, title, kind, starts_on, ends_on, is_active)
         VALUES ($1, $2, 'Founders Day Holiday', 'holiday', '2026-07-06', '2026-07-06', true)`,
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
      progAId = String(pA.rows[0].id);

      const bA = await query(
        `INSERT INTO batch (institution_id, program_id, start_year, end_year, is_active)
         VALUES ($1, $2, 2026, 2030, true) RETURNING id`,
        [collegeAId, progAId]
      );
      const sA = await query(
        `INSERT INTO section (institution_id, batch_id, term_id, name, is_active)
         VALUES ($1, $2, $3, 'Division A', true) RETURNING id`,
        [collegeAId, bA.rows[0].id, termAId]
      );

      const cA1 = await query(
        `INSERT INTO course (institution_id, department_id, code, title, course_type, credits, course_kind, is_active)
         VALUES ($1, $2, 'CSE-101', 'Data Structures & Algorithms', 'theory', 4.0, 'theory', true) RETURNING id`,
        [collegeAId, deptAId]
      );
      courseA1Id = String(cA1.rows[0].id);

      const cA2 = await query(
        `INSERT INTO course (institution_id, department_id, code, title, course_type, credits, course_kind, is_active)
         VALUES ($1, $2, 'CSE-102', 'Operating Systems', 'theory', 4.0, 'theory', true) RETURNING id`,
        [collegeAId, deptAId]
      );
      courseA2Id = String(cA2.rows[0].id);

      const offA1 = await query(
        `INSERT INTO course_offering (institution_id, course_id, term_id, section_id, status)
         VALUES ($1, $2, $3, $4, 'running') RETURNING id`,
        [collegeAId, courseA1Id, termAId, sA.rows[0].id]
      );
      offeringA1Id = String(offA1.rows[0].id);

      const offA2 = await query(
        `INSERT INTO course_offering (institution_id, course_id, term_id, section_id, status)
         VALUES ($1, $2, $3, $4, 'running') RETURNING id`,
        [collegeAId, courseA2Id, termAId, sA.rows[0].id]
      );
      offeringA2Id = String(offA2.rows[0].id);

      // Syllabus unit & topics for CSE-101
      const suA = await query(
        `INSERT INTO syllabus_unit (institution_id, course_id, seq, title, planned_hours)
         VALUES ($1, $2, 1, 'Unit 1: Asymptotic Complexity & Trees', 12.0) RETURNING id`,
        [collegeAId, courseA1Id]
      );
      const tpA1 = await query(
        `INSERT INTO syllabus_topic (institution_id, unit_id, seq, title, planned_hours, is_covered)
         VALUES ($1, $2, 1, 'Master Theorem & Recurrences', 4.0, false) RETURNING id`,
        [collegeAId, suA.rows[0].id]
      );
      topicA1Id = String(tpA1.rows[0].id);
      const tpA2 = await query(
        `INSERT INTO syllabus_topic (institution_id, unit_id, seq, title, planned_hours, is_covered)
         VALUES ($1, $2, 2, 'AVL & Red-Black Tree Rotations', 4.0, false) RETURNING id`,
        [collegeAId, suA.rows[0].id]
      );
      topicA2Id = String(tpA2.rows[0].id);

      // Admin A
      const pAdminA = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Vikram', 'Deshmukh', 'admin@timetable-a.test') RETURNING id`,
        [collegeAId]
      );
      const uAdminA = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin@timetable-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pAdminA.rows[0].id, pwHash]
      );
      adminAUserId = String(uAdminA.rows[0].id);
      const eAdmin = await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type, joined_on)
         VALUES ($1, $2, 'FAC-ADM-01', $3, 'Dean Academics', 'teaching', '2018-06-01') RETURNING id`,
        [collegeAId, pAdminA.rows[0].id, deptAId]
      );
      adminEmpAId = String(eAdmin.rows[0].id);

      // Faculty 1 (Non-admin, primary on offeringA1)
      const pFac1 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Ananya', 'Iyer', 'fac1@timetable-a.test') RETURNING id`,
        [collegeAId]
      );
      const uFac1 = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'fac1@timetable-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pFac1.rows[0].id, pwHash]
      );
      fac1AUserId = String(uFac1.rows[0].id);
      const eFac1 = await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type, joined_on)
         VALUES ($1, $2, 'FAC-TT-01', $3, 'Associate Professor', 'teaching', '2020-06-01') RETURNING id`,
        [collegeAId, pFac1.rows[0].id, deptAId]
      );
      fac1AId = String(eFac1.rows[0].id);
      await query(
        `INSERT INTO offering_faculty (institution_id, offering_id, employee_id, role, from_date)
         VALUES ($1, $2, $3, 'primary', '2026-07-01')`,
        [collegeAId, offeringA1Id, fac1AId]
      );

      // Faculty 2 (Non-admin, primary on offeringA2)
      const pFac2 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Rohan', 'Patil', 'fac2@timetable-a.test') RETURNING id`,
        [collegeAId]
      );
      const uFac2 = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'fac2@timetable-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pFac2.rows[0].id, pwHash]
      );
      fac2AUserId = String(uFac2.rows[0].id);
      const eFac2 = await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type, joined_on)
         VALUES ($1, $2, 'FAC-TT-02', $3, 'Assistant Professor', 'teaching', '2021-06-01') RETURNING id`,
        [collegeAId, pFac2.rows[0].id, deptAId]
      );
      fac2AId = String(eFac2.rows[0].id);
      await query(
        `INSERT INTO offering_faculty (institution_id, offering_id, employee_id, role, from_date)
         VALUES ($1, $2, $3, 'primary', '2026-07-01')`,
        [collegeAId, offeringA2Id, fac2AId]
      );

      // Student A
      const pStu = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Sneha', 'Learner', 'student@timetable-a.test') RETURNING id`,
        [collegeAId]
      );
      const uStu = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'student@timetable-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pStu.rows[0].id, pwHash]
      );
      stuAUserId = String(uStu.rows[0].id);
      const stA = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, roll_no, status)
         VALUES ($1, $2, 'ADM-TT-01', 'CSE-01', 'active') RETURNING id`,
        [collegeAId, pStu.rows[0].id]
      );
      stuAId = String(stA.rows[0].id);
      await query(
        `INSERT INTO course_registration (institution_id, student_id, offering_id, attempt_type)
         VALUES ($1, $2, $3, 'regular')`,
        [collegeAId, stuAId, offeringA1Id]
      );

      // Restricted User
      const pRest = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Suresh', 'Clerk', 'restricted@timetable-a.test') RETURNING id`,
        [collegeAId]
      );
      const uRest = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'restricted@timetable-a.test', $3, 'active') RETURNING id`,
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
         SELECT $1, $2, id FROM permission WHERE code LIKE 'timetable.%'`,
        [collegeAId, rAdmin.rows[0].id]
      );

      const rFac = await query(
        `INSERT INTO role (institution_id, code, name) VALUES ($1, 'faculty', 'Faculty') RETURNING id`,
        [collegeAId]
      );
      await query(
        `INSERT INTO user_role (institution_id, user_id, role_id, scope_type)
         VALUES ($1, $2, $4, 'institution'), ($1, $3, $4, 'institution')`,
        [collegeAId, fac1AUserId, fac2AUserId, rFac.rows[0].id]
      );

      const rStu = await query(
        `INSERT INTO role (institution_id, code, name) VALUES ($1, 'student', 'Student') RETURNING id`,
        [collegeAId]
      );
      await query(
        `INSERT INTO user_role (institution_id, user_id, role_id, scope_type) VALUES ($1, $2, $3, 'self')`,
        [collegeAId, stuAUserId, rStu.rows[0].id]
      );

      const rRest = await query(
        `INSERT INTO role (institution_id, code, name) VALUES ($1, 'no_tt_role', 'No Timetable Role') RETURNING id`,
        [collegeAId]
      );
      await query(
        `INSERT INTO user_role (institution_id, user_id, role_id, scope_type) VALUES ($1, $2, $3, 'institution')`,
        [collegeAId, restrictedAUserId, rRest.rows[0].id]
      );

      // ----------------- COLLEGE B (Affiliated college with timetable ON) -----------------
      const instB = await query(
        `INSERT INTO institution (code, name, type, status)
         VALUES ('test_tt_b', 'Timetable Test Affiliated College B', 'affiliated_college', 'active')
         RETURNING id`
      );
      collegeBId = String(instB.rows[0].id);

      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeBId,
        HOST_B,
      ]);
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'course_management', true), ($1, 'syllabus', true), ($1, 'timetable', true)`,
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
        `INSERT INTO department (institution_id, code, name, kind, is_active)
         VALUES ($1, 'IT', 'Information Technology', 'academic', true) RETURNING id`,
        [collegeBId]
      );
      const cB = await query(
        `INSERT INTO course (institution_id, department_id, code, title, course_type, credits, course_kind, is_active)
         VALUES ($1, $2, 'IT-101', 'College B Networks', 'theory', 3.0, 'theory', true) RETURNING id`,
        [collegeBId, dB.rows[0].id]
      );
      const suB = await query(
        `INSERT INTO syllabus_unit (institution_id, course_id, seq, title, planned_hours)
         VALUES ($1, $2, 1, 'Unit 1: TCP/IP Layers', 10.0) RETURNING id`,
        [collegeBId, cB.rows[0].id]
      );
      const tpB = await query(
        `INSERT INTO syllabus_topic (institution_id, unit_id, seq, title, planned_hours, is_covered)
         VALUES ($1, $2, 1, 'Congestion Control', 3.0, false) RETURNING id`,
        [collegeBId, suB.rows[0].id]
      );
      topicBId = String(tpB.rows[0].id);

      const offB = await query(
        `INSERT INTO course_offering (institution_id, course_id, term_id, status)
         VALUES ($1, $2, $3, 'running') RETURNING id`,
        [collegeBId, cB.rows[0].id, tB.rows[0].id]
      );
      offeringBId = String(offB.rows[0].id);

      const pAdminB = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Meenakshi', 'AdminB', 'admin@timetable-b.test') RETURNING id`,
        [collegeBId]
      );
      const uAdminB = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin@timetable-b.test', $3, 'active') RETURNING id`,
        [collegeBId, pAdminB.rows[0].id, pwHash]
      );
      adminBUserId = String(uAdminB.rows[0].id);
      const eB = await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type, joined_on)
         VALUES ($1, $2, 'FAC-B-01', $3, 'Professor', 'teaching', '2019-06-01') RETURNING id`,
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
         SELECT $1, $2, id FROM permission WHERE code LIKE 'timetable.%'`,
        [collegeBId, rAdminB.rows[0].id]
      );
    });

    const allTtPerms = await withPlatformTransaction(async ({ query }) => {
      const r = await query(`SELECT code FROM permission WHERE code LIKE 'timetable.%'`);
      return r.rows.map((x: any) => x.code as string);
    });

    const facultyPerms = allTtPerms.filter(
      (c) =>
        c !== 'timetable.settings.configure' &&
        !c.endsWith('.approve') &&
        !c.startsWith('timetable.academic_rule.create') &&
        !c.startsWith('timetable.academic_rule.update') &&
        !c.startsWith('timetable.academic_rule.delete')
    );
    const studentPerms = allTtPerms.filter((c) => c.endsWith('.view'));

    adminAToken = jwt.sign(
      {
        userId: adminAUserId,
        institutionId: collegeAId,
        roles: ['College admin'],
        permissions: allTtPerms,
      },
      JWT_SECRET
    );
    faculty1AToken = jwt.sign(
      {
        userId: fac1AUserId,
        institutionId: collegeAId,
        roles: ['Faculty'],
        permissions: facultyPerms,
      },
      JWT_SECRET
    );
    faculty2AToken = jwt.sign(
      {
        userId: fac2AUserId,
        institutionId: collegeAId,
        roles: ['Faculty'],
        permissions: facultyPerms,
      },
      JWT_SECRET
    );
    studentAToken = jwt.sign(
      {
        userId: stuAUserId,
        institutionId: collegeAId,
        roles: ['Student'],
        permissions: studentPerms,
      },
      JWT_SECRET
    );
    restrictedAToken = jwt.sign(
      {
        userId: restrictedAUserId,
        institutionId: collegeAId,
        roles: ['No Timetable Role'],
        permissions: ['institute_settings.institution_profile.view'],
      },
      JWT_SECRET
    );
    adminBToken = jwt.sign(
      {
        userId: adminBUserId,
        institutionId: collegeBId,
        roles: ['College admin'],
        permissions: allTtPerms,
      },
      JWT_SECRET
    );

    app = await NestFactory.create(AppModule, { logger: false });
    app.setGlobalPrefix('api/v1');
    app.use(cookieParser());
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  }, 60000);

  afterAll(async () => {
    if (app) await app.close();
    await withPlatformTransaction(async ({ query }) => {
      await cleanupTimetableColleges(query);
    });
    await closePools();
  }, 30000);

  // =========================================================================
  // 1. MODULE SWITCH OFF BY DEFAULT & ROLE PERMISSIONS
  // =========================================================================

  it('1. Module off by default: hides timetable from navigation and returns 403 MODULE_DISABLED on endpoints', async () => {
    const navOff = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    expect(navOff.status).toBe(200);
    const flatOff = navOff.body.suites.flatMap((s: any) => s.modules.map((m: any) => m.code));
    expect(flatOff).not.toContain('timetable');

    const blocked = await asA(request(app.getHttpServer()).get(`${BASE}/overview`));
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe('MODULE_DISABLED');

    // Switch module ON for College A
    await withPlatformTransaction(async ({ query }) => {
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'timetable', true)
         ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
        [collegeAId]
      );
    });

    const navOn = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    expect(navOn.status).toBe(200);
    const flatOn = navOn.body.suites.flatMap((s: any) => s.modules.map((m: any) => m.code));
    expect(flatOn).toContain('timetable');
  });

  it('2. Role permissions: allowed roles succeed while unauthorized roles receive 403', async () => {
    const adminOk = await asA(request(app.getHttpServer()).get(`${BASE}/overview`), adminAToken);
    expect(adminOk.status).toBe(200);

    const facOk = await asA(request(app.getHttpServer()).get(`${BASE}/overview`), faculty1AToken);
    expect(facOk.status).toBe(200);

    const restDenied = await asA(request(app.getHttpServer()).get(`${BASE}/overview`), restrictedAToken);
    expect(restDenied.status).toBe(403);

    // Faculty cannot configure session rules or approve session requests
    const facConfigureDenied = await asA(
      request(app.getHttpServer()).put(`${BASE}/rules/bulk`).send({ rules: [] }),
      faculty1AToken
    );
    expect(facConfigureDenied.status).toBe(403);
    expect(facConfigureDenied.body.code).toBe('PERMISSION_DENIED');
  });

  // =========================================================================
  // 2. BUSINESS RULE 1: WEEKLY TIMETABLE SLOTS GENERATE TERM CLASS_SESSIONS
  // =========================================================================

  it('3. Business Rule 1: Weekly timetable_slot rows generate class_session rows for the term (skipping holidays & deduplicating)', async () => {
    // Monday (weekday = 1) 09:00-10:00 in LH-101 for offeringA1
    const slot1 = await asA(
      request(app.getHttpServer()).post(`${BASE}/slots`).send({
        offering_id: offeringA1Id,
        weekday: 1,
        starts_at: '09:00',
        ends_at: '10:00',
        room: 'LH-101',
        employee_id: fac1AId,
      })
    );
    expect(slot1.status).toBe(201);
    createdA.slotId = slot1.body.id;

    // Generate sessions for July 2026 (Mondays in July 2026: Jul 6 [Holiday!], Jul 13, Jul 20, Jul 27 => 3 generated, 1 holiday skipped)
    const gen1 = await asA(
      request(app.getHttpServer()).post(`${BASE}/slots/generate-sessions`).send({
        offering_id: offeringA1Id,
        from_date: '2026-07-01',
        to_date: '2026-07-31',
        teaching_method: 'Interactive Lecture & Chalk-and-Talk',
      })
    );
    expect(gen1.status).toBe(201);
    expect(gen1.body.generated_count).toBe(3);
    expect(gen1.body.skipped_holiday_count).toBe(1);
    createdA.adminGeneratedSessionId = gen1.body.created_session_ids[0];

    // Idempotency check: re-running same window skips existing rows
    const gen2 = await asA(
      request(app.getHttpServer()).post(`${BASE}/slots/generate-sessions`).send({
        offering_id: offeringA1Id,
        from_date: '2026-07-01',
        to_date: '2026-07-31',
      })
    );
    expect(gen2.status).toBe(201);
    expect(gen2.body.generated_count).toBe(0);
    expect(gen2.body.skipped_existing_count).toBe(3);
  });

  // =========================================================================
  // 3. MANAGE SESSIONS: CALENDAR (MONTH/WEEK/DAY), TUTORIAL/REVISION, V3 TOPICS & MATERIALS, DIAGNOSTICS & CSV IMPORT
  // =========================================================================

  it('4. Semester Session Calendar View (Month / Week / Day), Subject-wise Tutorial/Revision, Course-wise Sessions & V3 Topic + Study Material Attachment', async () => {
    // Add Subject-wise Tutorial & Revision
    const tutRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/sessions`).send({
        offering_id: offeringA1Id,
        employee_id: fac1AId,
        session_type: 'tutorial',
        kind: 'tutorial',
        held_on: '2026-07-15',
        starts_at: '14:00',
        ends_at: '15:00',
        room: 'TR-102',
        teaching_method: 'Problem-Based & Case Study Learning',
      })
    );
    expect(tutRes.status).toBe(201);
    expect(tutRes.body.session_type).toBe('tutorial');

    const revRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/sessions`).send({
        offering_id: offeringA1Id,
        employee_id: fac1AId,
        session_type: 'revision',
        kind: 'revision',
        held_on: '2026-07-16',
        starts_at: '15:00',
        ends_at: '16:00',
        room: 'LH-101',
      })
    );
    expect(revRes.status).toBe(201);
    expect(revRes.body.session_type).toBe('revision');

    // Calendar views: month, week, day
    for (const viewMode of ['month', 'week', 'day']) {
      const cal = await asA(
        request(app.getHttpServer()).get(`${BASE}/calendar?view=${viewMode}&anchor_date=2026-07-13`)
      );
      expect(cal.status).toBe(200);
      expect(cal.body.view).toBe(viewMode);
      expect(Array.isArray(cal.body.days)).toBe(true);
      expect(cal.body.total_sessions).toBeGreaterThanOrEqual(1);
    }

    // Faculty Topic Selection for Admin-Created Sessions – V3
    const availTopics = await asA(
      request(app.getHttpServer()).get(`${BASE}/sessions/${createdA.adminGeneratedSessionId}/available-topics`),
      faculty1AToken
    );
    expect(availTopics.status).toBe(200);
    expect(availTopics.body.units[0].topics.length).toBe(2);

    const setTopics = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/sessions/${createdA.adminGeneratedSessionId}/topics`)
        .send({ topic_ids: [topicA1Id], mark_covered: true }),
      faculty1AToken
    );
    expect(setTopics.status).toBe(201);
    expect(setTopics.body.topics.map((t: any) => t.topic_id)).toContain(topicA1Id);

    // Study Material Attachment in Assigned Courses – V3
    const matRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/sessions/${createdA.adminGeneratedSessionId}/materials`)
        .send({
          title: 'Lecture 01 — Master Theorem Worked Examples (PDF)',
          file_name: 'master_theorem_examples.pdf',
          url: 'https://timetable-a.test/files/master_theorem.pdf',
        }),
      faculty1AToken
    );
    expect(matRes.status).toBe(201);
    expect(matRes.body.file_id).toBeTruthy();
    createdA.materialId = matRes.body.id;

    // Unassigned faculty (faculty2AToken) attempting to attach material to offeringA1 session -> 403 COURSE_NOT_ASSIGNED_TO_FACULTY
    const unassignedMat = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/sessions/${createdA.adminGeneratedSessionId}/materials`)
        .send({
          title: 'Unauthorized upload',
          url: 'https://timetable-a.test/unauth.pdf',
        }),
      faculty2AToken
    );
    expect(unassignedMat.status).toBe(403);
    expect(unassignedMat.body.code).toBe('COURSE_NOT_ASSIGNED_TO_FACULTY');

    // View Course-wise Sessions summary
    const courseSum = await asA(request(app.getHttpServer()).get(`${BASE}/courses/sessions-summary`));
    expect(courseSum.status).toBe(200);
    const cse101Row = courseSum.body.data.find((r: any) => r.offering_id === offeringA1Id);
    expect(cse101Row).toBeTruthy();
    expect(cse101Row.lecture_count).toBeGreaterThanOrEqual(3);
    expect(cse101Row.tutorial_count).toBe(1);
    expect(cse101Row.revision_count).toBe(1);
    expect(cse101Row.materials_count).toBe(1);

    // Recent V3 Update Diagnostic Check & Confirmation
    const diagGet = await asA(request(app.getHttpServer()).get(`${BASE}/diagnostics/update-check`));
    expect(diagGet.status).toBe(200);
    expect(diagGet.body.all_checks_healthy).toBe(true);

    const diagConfirm = await asA(
      request(app.getHttpServer()).post(`${BASE}/diagnostics/confirm-update`).send({
        confirmed_resolved: true,
        notes: 'Confirmed technical issue resolved in V3 update verification.',
      })
    );
    expect(diagConfirm.status).toBe(201);
    expect(diagConfirm.body.confirmed_resolved).toBe(true);
  });

  it('5. Session Import Feature (Alternative to Predefined Period Timings): template download, validation errors CSV, round-trip & filtered export', async () => {
    const tmplRes = await asA(request(app.getHttpServer()).get(`${BASE}/sessions/import/template`));
    expect(tmplRes.status).toBe(200);
    expect(tmplRes.text).toContain('course_code,section_name,term_name,employee_code,held_on,starts_at,ends_at');

    // Import 2 valid custom-timing sessions (09:15-10:45 and 13:20-14:50) + 1 invalid row (bad course_code)
    const csvPayload = [
      'course_code,section_name,term_name,employee_code,held_on,starts_at,ends_at,session_type,kind,room,teaching_method,topic_title,remarks',
      'CSE-101,Division A,Semester 1,FAC-TT-01,2026-08-04,09:15,10:45,lecture,lecture,LH-301,Flipped Classroom,Master Theorem,Custom 90m block',
      'CSE-101,Division A,Semester 1,FAC-TT-01,2026-08-05,13:20,14:50,tutorial,tutorial,TR-105,Case Study,,Custom afternoon block',
      'UNKNOWN-999,Division A,Semester 1,FAC-TT-01,2026-08-06,10:00,11:00,lecture,lecture,LH-301,,,Invalid course test',
    ].join('\n');

    const impRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/sessions/import`).send({ csv: csvPayload, mode: 'insert' })
    );
    expect(impRes.status).toBe(201);
    expect(impRes.body.total_rows).toBe(3);
    expect(impRes.body.ok_rows).toBe(2);
    expect(impRes.body.error_rows).toBe(1);

    const errCsvRes = await asA(
      request(app.getHttpServer()).get(`${BASE}/import-jobs/${impRes.body.import_job_id}/errors`)
    );
    expect(errCsvRes.status).toBe(200);
    expect(errCsvRes.text).toContain('UNKNOWN-999');
    expect(errCsvRes.text).toContain('OFFERING_NOT_FOUND');

    // Filtered export matches tutorial filter
    const expTut = await asA(
      request(app.getHttpServer()).get(`${BASE}/sessions/export?session_type=tutorial`)
    );
    expect(expTut.status).toBe(200);
    expect(expTut.body.total).toBe(2);
    expect(expTut.body.csv).toContain('13:20');
  });

  // =========================================================================
  // 4. BUSINESS RULES 2 & 3: ALL SESSION RULES & OVERLAP REJECTION
  // =========================================================================

  it('6. Business Rule 3: Overlapping sessions for same faculty OR same room are rejected when restrict_overlap is on', async () => {
    // Enable restrict_overlap
    const ruleOn = await asA(
      request(app.getHttpServer()).post(`${BASE}/rules`).send({
        rule_code: 'restrict_overlap',
        is_enabled: true,
      })
    );
    expect(ruleOn.status).toBe(201);
    createdA.ruleId = ruleOn.body.id;

    // Base session: 2026-09-02 10:00-11:00, fac1AId, Room LH-501
    const baseSess = await asA(
      request(app.getHttpServer()).post(`${BASE}/sessions`).send({
        offering_id: offeringA1Id,
        employee_id: fac1AId,
        session_type: 'lecture',
        held_on: '2026-09-02',
        starts_at: '10:00',
        ends_at: '11:00',
        room: 'LH-501',
      })
    );
    expect(baseSess.status).toBe(201);
    createdA.overlapBaseSessionId = baseSess.body.id;

    // 6a. Same faculty (fac1AId), DIFFERENT room (LH-999), overlapping time 10:30-11:30 -> 409 faculty conflict
    const facConflict = await asA(
      request(app.getHttpServer()).post(`${BASE}/sessions`).send({
        offering_id: offeringA1Id,
        employee_id: fac1AId,
        session_type: 'lecture',
        held_on: '2026-09-02',
        starts_at: '10:30',
        ends_at: '11:30',
        room: 'LH-999',
      })
    );
    expect(facConflict.status).toBe(409);
    expect(facConflict.body.code).toBe('SESSION_OVERLAP_CONFLICT');
    expect(facConflict.body.detail).toContain('Faculty');

    // 6b. DIFFERENT faculty (fac2AId on offeringA2Id), SAME room (lh-501), overlapping time 10:15-11:15 -> 409 room conflict
    const roomConflict = await asA(
      request(app.getHttpServer()).post(`${BASE}/sessions`).send({
        offering_id: offeringA2Id,
        employee_id: fac2AId,
        session_type: 'lecture',
        held_on: '2026-09-02',
        starts_at: '10:15',
        ends_at: '11:15',
        room: 'lh-501',
      })
    );
    expect(roomConflict.status).toBe(409);
    expect(roomConflict.body.code).toBe('SESSION_OVERLAP_CONFLICT');
    expect(roomConflict.body.detail).toContain('Room');

    // 6c. Adjacent non-overlapping time 11:00-12:00 in LH-501 -> succeeds!
    const adjacentOk = await asA(
      request(app.getHttpServer()).post(`${BASE}/sessions`).send({
        offering_id: offeringA2Id,
        employee_id: fac2AId,
        session_type: 'lecture',
        held_on: '2026-09-02',
        starts_at: '11:00',
        ends_at: '12:00',
        room: 'LH-501',
      })
    );
    expect(adjacentOk.status).toBe(201);
  });

  it('7. Business Rule 2: Server-side enforcement of all remaining Session Rules (restrict_add_*, block_session_update, restrict_multiple_faculty_edit, lock_after_complete, block_learner_attendance, block_all_session_edits) & Teaching Methodologies', async () => {
    // Teaching methodology CRUD
    const addMethod = await asA(
      request(app.getHttpServer()).post(`${BASE}/teaching-methodologies`).send({
        code: 'SOCRATIC_LAB',
        label: 'Socratic Code Review & Pair Debugging',
      })
    );
    expect(addMethod.status).toBe(201);
    const updMethod = await asA(
      request(app.getHttpServer()).put(`${BASE}/teaching-methodologies/${addMethod.body.id}`).send({
        code: 'SOCRATIC_LAB',
        label: 'Socratic Code Review & Guided Debugging',
      })
    );
    expect(updMethod.status).toBe(200);
    expect(updMethod.body.label).toContain('Guided Debugging');

    // 7a. restrict_add_session, restrict_add_tutorial, restrict_add_revision
    await asA(
      request(app.getHttpServer()).put(`${BASE}/rules/bulk`).send({
        rules: [
          { rule_code: 'restrict_add_session', is_enabled: true },
          { rule_code: 'restrict_add_tutorial', is_enabled: true },
          { rule_code: 'restrict_add_revision', is_enabled: true },
        ],
      })
    );

    const facAddLecBlocked = await asA(
      request(app.getHttpServer()).post(`${BASE}/sessions`).send({
        offering_id: offeringA1Id,
        session_type: 'lecture',
        held_on: '2026-09-10',
        starts_at: '09:00',
        ends_at: '10:00',
      }),
      faculty1AToken
    );
    expect(facAddLecBlocked.status).toBe(403);
    expect(facAddLecBlocked.body.code).toBe('SESSION_RULE_RESTRICT_ADD_SESSION');

    const facAddTutBlocked = await asA(
      request(app.getHttpServer()).post(`${BASE}/sessions`).send({
        offering_id: offeringA1Id,
        session_type: 'tutorial',
        held_on: '2026-09-10',
        starts_at: '11:00',
        ends_at: '12:00',
      }),
      faculty1AToken
    );
    expect(facAddTutBlocked.status).toBe(403);
    expect(facAddTutBlocked.body.code).toBe('SESSION_RULE_RESTRICT_ADD_TUTORIAL');

    const facAddRevBlocked = await asA(
      request(app.getHttpServer()).post(`${BASE}/sessions`).send({
        offering_id: offeringA1Id,
        session_type: 'revision',
        held_on: '2026-09-10',
        starts_at: '14:00',
        ends_at: '15:00',
      }),
      faculty1AToken
    );
    expect(facAddRevBlocked.status).toBe(403);
    expect(facAddRevBlocked.body.code).toBe('SESSION_RULE_RESTRICT_ADD_REVISION');

    // 7b. block_session_update + restrict_multiple_faculty_edit
    await asA(
      request(app.getHttpServer()).put(`${BASE}/rules/bulk`).send({
        rules: [
          { rule_code: 'block_session_update', is_enabled: true },
          { rule_code: 'restrict_multiple_faculty_edit', is_enabled: true },
          { rule_code: 'lock_after_complete', is_enabled: true },
        ],
      })
    );

    // Faculty 1 blocked from updating metadata when block_session_update is on
    const facUpdBlocked = await asA(
      request(app.getHttpServer())
        .put(`${BASE}/sessions/${createdA.overlapBaseSessionId}`)
        .send({ room: 'LH-600' }),
      faculty1AToken
    );
    expect(facUpdBlocked.status).toBe(403);
    expect(facUpdBlocked.body.code).toBe('SESSION_RULE_BLOCK_UPDATE');

    // Faculty 1 CAN still select topics (V3) on their own session, whereas Faculty 2 is blocked by restrict_multiple_faculty_edit!
    const fac2TopicsBlocked = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/sessions/${createdA.overlapBaseSessionId}/topics`)
        .send({ topic_ids: [topicA2Id] }),
      faculty2AToken
    );
    expect(fac2TopicsBlocked.status).toBe(403);
    expect(fac2TopicsBlocked.body.code).toBe('SESSION_MULTIPLE_FACULTY_EDIT_RESTRICTED');

    const fac1TopicsAllowed = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/sessions/${createdA.overlapBaseSessionId}/topics`)
        .send({ topic_ids: [topicA2Id] }),
      faculty1AToken
    );
    expect(fac1TopicsAllowed.status).toBe(201);

    // 7c. lock_after_complete: mark session complete, then verify edits/topics are locked even for Admin & Faculty
    const markDone = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/sessions/${createdA.overlapBaseSessionId}/complete`)
        .send({ remarks: 'Completed lecture cleanly' }),
      faculty1AToken
    );
    expect(markDone.status).toBe(201);
    expect(markDone.body.status).toBe('completed');

    const lockedAfterComplete = await asA(
      request(app.getHttpServer())
        .put(`${BASE}/sessions/${createdA.overlapBaseSessionId}`)
        .send({ remarks: 'Attempt edit after complete' }),
      adminAToken
    );
    expect(lockedAfterComplete.status).toBe(403);
    expect(lockedAfterComplete.body.code).toBe('SESSION_LOCKED_AFTER_COMPLETE');

    // 7d. block_learner_attendance
    const learnerAllowed = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/sessions/${createdA.overlapBaseSessionId}/learner-attendance`)
        .send({ status: 'P' }),
      studentAToken
    );
    expect(learnerAllowed.status).toBe(201);

    await asA(
      request(app.getHttpServer()).post(`${BASE}/rules`).send({
        rule_code: 'block_learner_attendance',
        is_enabled: true,
      })
    );

    const learnerBlocked = await asA(
      request(app.getHttpServer()).get(`${BASE}/sessions/${createdA.overlapBaseSessionId}/learner-attendance`),
      studentAToken
    );
    expect(learnerBlocked.status).toBe(403);
    expect(learnerBlocked.body.code).toBe('LEARNER_ATTENDANCE_BLOCKED');

    // 7e. block_all_session_edits freezes even V3 topic selection for non-admins
    await asA(
      request(app.getHttpServer()).post(`${BASE}/rules`).send({
        rule_code: 'block_all_session_edits',
        is_enabled: true,
      })
    );
    const allBlocked = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/sessions/${createdA.adminGeneratedSessionId}/topics`)
        .send({ topic_ids: [topicA1Id] }),
      faculty1AToken
    );
    expect(allBlocked.status).toBe(403);
    expect(allBlocked.body.code).toBe('SESSION_RULE_BLOCK_ALL_EDITS');

    // Reset block_all_session_edits back to false for remaining workflow tests
    await asA(
      request(app.getHttpServer()).post(`${BASE}/rules`).send({
        rule_code: 'block_all_session_edits',
        is_enabled: false,
      })
    );
  });

  // =========================================================================
  // 5. SESSION REQUESTS APPROVAL PANEL, TRANSFERS, REPORTS & WORKER PDF PRINT
  // =========================================================================

  it('8. Session Request & Transfer Request Approval Panel (workflow engine), Consolidated Teaching Hours, Enhanced Attendance & Editable Print Template PDF', async () => {
    // Faculty raises a revision session request (since restrict_add_revision is enabled!)
    const reqCreate = await asA(
      request(app.getHttpServer()).post(`${BASE}/session-requests`).send({
        offering_id: offeringA1Id,
        kind: 'revision_session',
        details: {
          held_on: '2026-09-18',
          starts_at: '15:00',
          ends_at: '16:00',
          session_type: 'revision',
          room: 'LH-108',
          reason: 'Pre-midterm doubt clearing session',
        },
      }),
      faculty1AToken
    );
    expect(reqCreate.status).toBe(201);
    expect(reqCreate.body.workflow_instance_id).toBeTruthy();
    createdA.sessionRequestId = reqCreate.body.id;

    // Admin approves request -> automatically creates scheduled class_session
    const reqApprove = await asA(
      request(app.getHttpServer()).post(`${BASE}/session-requests/${createdA.sessionRequestId}/approve`).send({
        remark: 'Approved for LH-108',
        create_session: true,
      })
    );
    expect(reqApprove.status).toBe(201);
    expect(reqApprove.body.status).toBe('approved');
    expect(reqApprove.body.created_session_id).toBeTruthy();

    // Faculty raises a session transfer request from fac1AId -> fac2AId
    const trCreate = await asA(
      request(app.getHttpServer()).post(`${BASE}/transfer-requests`).send({
        session_id: reqApprove.body.created_session_id,
        to_employee_id: fac2AId,
        reason: 'University academic council duty',
      }),
      faculty1AToken
    );
    expect(trCreate.status).toBe(201);
    createdA.transferRequestId = trCreate.body.id;

    const trAccept = await asA(
      request(app.getHttpServer()).post(`${BASE}/transfer-requests/${createdA.transferRequestId}/accept`).send({
        remark: 'Swap approved',
      })
    );
    expect(trAccept.status).toBe(201);
    expect(trAccept.body.status).toBe('accepted');

    // Verify class_session now has employee_id = fac2AId and owner_employee_id = fac1AId
    const swappedSess = await asA(
      request(app.getHttpServer()).get(`${BASE}/sessions/${reqApprove.body.created_session_id}`)
    );
    expect(swappedSess.status).toBe(200);
    expect(swappedSess.body.employee_id).toBe(fac2AId);
    expect(swappedSess.body.owner_employee_id).toBe(fac1AId);

    // Consolidated Faculty Teaching Hours Report
    const hoursRep = await asA(request(app.getHttpServer()).get(`${BASE}/reports/faculty-teaching-hours`));
    expect(hoursRep.status).toBe(200);
    expect(hoursRep.body.summary.total_sessions).toBeGreaterThanOrEqual(5);
    expect(Number(hoursRep.body.summary.total_scheduled_hours)).toBeGreaterThan(0);

    // Enhanced Attendance Report – Academic Planning
    const attRep = await asA(request(app.getHttpServer()).get(`${BASE}/reports/enhanced-attendance`));
    expect(attRep.status).toBe(200);
    expect(attRep.body.summary.present_count).toBeGreaterThanOrEqual(1);
    expect(attRep.body.summary.learner_attendance_blocked).toBe(true);

    // Editable document_template + PDF print rendered in worker
    const tmplUpsert = await asA(
      request(app.getHttpServer()).post(`${BASE}/templates`).send({
        name: 'Custom Autonomous Timetable & Workload Register',
        orientation: 'landscape',
        body_html: '<div><h2>{{report_title}}</h2>{{summary_html}}{{table_html}}</div>',
        is_default: true,
      })
    );
    expect(tmplUpsert.status).toBe(201);

    const printRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/print`).send({
        report_type: 'faculty_teaching_hours',
        template_id: tmplUpsert.body.id,
      })
    );
    expect(printRes.status).toBe(201);
    expect(printRes.body.rendered_html).toContain('Consolidated Faculty Teaching Hours Report');

    const workerPdf = await renderDocumentTemplateToPdf({
      institutionId: collegeAId,
      exportJobId: printRes.body.export_job_id,
      templateId: printRes.body.template_id,
      reportCode: 'print_timetable_faculty_teaching_hours',
      orientation: 'landscape',
      renderedHtml: printRes.body.rendered_html,
    });
    expect(workerPdf.status).toBe('done');
    expect(Buffer.from(workerPdf.pdfBase64, 'base64').toString('utf8')).toContain('%PDF-1.4');

    // Verify audit_log rows recorded for mutating timetable actions
    await withTenantTransaction(collegeAId, async ({ query }) => {
      const aud = await query(
        `SELECT COUNT(*)::int AS cnt FROM audit_log WHERE entity LIKE 'timetable.%'`
      );
      expect(aud.rows[0].cnt).toBeGreaterThan(5);
    });
  });

  // =========================================================================
  // 6. TWO-COLLEGE RLS ISOLATION ACROSS ALL 7 MODULE-OWNED TABLES & ENDPOINTS
  // =========================================================================

  it('9. Two-college isolation: College A and College B are strictly isolated across all 7 timetable tables and API endpoints', async () => {
    // Seed records in College B across all 7 tables
    const slotB = await asB(
      request(app.getHttpServer()).post(`${BASE}/slots`).send({
        offering_id: offeringBId,
        weekday: 2,
        starts_at: '10:00',
        ends_at: '11:00',
        room: 'B-LH-01',
        employee_id: facBId,
      })
    );
    expect(slotB.status).toBe(201);
    createdB.slotId = slotB.body.id;

    const sessB = await asB(
      request(app.getHttpServer()).post(`${BASE}/sessions`).send({
        offering_id: offeringBId,
        employee_id: facBId,
        session_type: 'lecture',
        held_on: '2026-08-12',
        starts_at: '10:00',
        ends_at: '11:00',
        room: 'B-LH-01',
        topic_ids: [topicBId],
      })
    );
    expect(sessB.status).toBe(201);
    createdB.sessionId = sessB.body.id;

    const matB = await asB(
      request(app.getHttpServer()).post(`${BASE}/sessions/${createdB.sessionId}/materials`).send({
        title: 'College B Confidential Lecture Deck',
        url: 'https://timetable-b.test/deck.pdf',
      })
    );
    expect(matB.status).toBe(201);
    createdB.materialId = matB.body.id;

    const ruleB = await asB(
      request(app.getHttpServer()).post(`${BASE}/rules`).send({
        rule_code: 'restrict_overlap',
        is_enabled: true,
      })
    );
    expect(ruleB.status).toBe(201);
    createdB.ruleId = ruleB.body.id;

    const reqB = await asB(
      request(app.getHttpServer()).post(`${BASE}/session-requests`).send({
        offering_id: offeringBId,
        requested_by: facBId,
        kind: 'extra_session',
        details: { held_on: '2026-08-20', starts_at: '14:00', ends_at: '15:00' },
      })
    );
    expect(reqB.status).toBe(201);
    createdB.requestId = reqB.body.id;

    // Cross-tenant HTTP reads/updates from College A against College B IDs must 404
    const getSlotCross = await asA(request(app.getHttpServer()).get(`${BASE}/slots/${createdB.slotId}`));
    expect(getSlotCross.status).toBe(404);

    const getSessCross = await asA(request(app.getHttpServer()).get(`${BASE}/sessions/${createdB.sessionId}`));
    expect(getSessCross.status).toBe(404);

    const getMatCross = await asA(request(app.getHttpServer()).get(`${BASE}/materials/${createdB.materialId}`));
    expect(getMatCross.status).toBe(404);

    const getRuleCross = await asA(request(app.getHttpServer()).get(`${BASE}/rules/${createdB.ruleId}`));
    expect(getRuleCross.status).toBe(404);

    const approveReqCross = await asA(
      request(app.getHttpServer()).post(`${BASE}/session-requests/${createdB.requestId}/approve`).send({})
    );
    expect(approveReqCross.status).toBe(404);

    const getTransferCross = await asB(
      request(app.getHttpServer()).get(`${BASE}/transfer-requests/${createdA.transferRequestId}`)
    );
    expect(getTransferCross.status).toBe(404);

    // Direct PostgreSQL RLS verification across all 7 tables under app_tenant
    const moduleTables = [
      'timetable_slot',
      'class_session',
      'session_topic',
      'academic_rule',
      'session_request',
      'session_material',
      'session_transfer_request',
    ];

    await withTenantTransaction(collegeAId, async ({ query }) => {
      for (const tbl of moduleTables) {
        const leakCheck = await query(
          `SELECT COUNT(*)::int AS leaked FROM ${tbl} WHERE institution_id <> $1`,
          [Number(collegeAId)]
        );
        expect(leakCheck.rows[0].leaked).toBe(0);
      }
    });

    await withTenantTransaction(collegeBId, async ({ query }) => {
      for (const tbl of moduleTables) {
        const leakCheck = await query(
          `SELECT COUNT(*)::int AS leaked FROM ${tbl} WHERE institution_id <> $1`,
          [Number(collegeBId)]
        );
        expect(leakCheck.rows[0].leaked).toBe(0);
      }
    });
  });
});
