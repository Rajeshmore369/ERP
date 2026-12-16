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
const BASE = '/api/v1/course-management';
const HOST_A = 'courses-a.test';
const HOST_B = 'courses-b.test';

async function cleanupCourseManagementColleges(query: any) {
  const insts = await query("SELECT id FROM institution WHERE code IN ('test_cm_a', 'test_cm_b')");
  const ids = insts.rows.map((r: any) => r.id);
  if (ids.length === 0) return;
  const del = (sql: string) => query(sql, [ids]);

  await del('DELETE FROM audit_log WHERE institution_id = ANY($1)');
  await del('DELETE FROM class_session WHERE institution_id = ANY($1)');
  await del('DELETE FROM syllabus_edit_access WHERE institution_id = ANY($1)');
  await del('DELETE FROM syllabus_topic WHERE institution_id = ANY($1)');
  await del('DELETE FROM syllabus_unit WHERE institution_id = ANY($1)');
  await del('DELETE FROM offering_batch_member WHERE institution_id = ANY($1)');
  await del('DELETE FROM offering_batch WHERE institution_id = ANY($1)');
  await del('DELETE FROM course_registration WHERE institution_id = ANY($1)');
  await del('DELETE FROM offering_faculty WHERE institution_id = ANY($1)');
  await del('DELETE FROM course_group_item WHERE institution_id = ANY($1)');
  await del('DELETE FROM course_group WHERE institution_id = ANY($1)');
  await del('DELETE FROM curriculum_course WHERE institution_id = ANY($1)');
  await del('DELETE FROM course_skill WHERE institution_id = ANY($1)');
  await del('DELETE FROM skill WHERE institution_id = ANY($1)');
  await del('DELETE FROM course_offering WHERE institution_id = ANY($1)');
  await del('DELETE FROM course WHERE institution_id = ANY($1)');
  await del('DELETE FROM student_enrollment WHERE institution_id = ANY($1)');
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

describe('Prompt 18: Courses (course_management) Module Suite', () => {
  let app: INestApplication;

  let collegeAId: string;
  let collegeBId: string;

  let deptAId: string;
  let prog1AId: string;
  let prog2NoCbcsAId: string;
  let prevAyAId: string;
  let prevTermAId: string;
  let prevSectionAId: string;
  let currAyAId: string;
  let currTermAId: string;
  let currSectionAId: string;
  let fac1AId: string;
  let fac2AId: string;
  let stu1AId: string;
  let stu2AId: string;
  let prevCourseAId: string;
  let prevOfferingAId: string;

  let deptBId: string;
  let progBId: string;
  let termBId: string;
  let sectionBId: string;
  let facBId: string;
  let stuBId: string;

  let adminAToken: string;
  let plannerToken: string;
  let viewerToken: string;
  let restrictedToken: string;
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
    let plannerUserId = '';
    let viewerUserId = '';
    let restrictedUserId = '';
    let adminBUserId = '';

    await withPlatformTransaction(async ({ query }) => {
      await cleanupCourseManagementColleges(query);

      // ----------------- COLLEGE A (starts with course_management OFF by default) -----------------
      const instA = await query(
        `INSERT INTO institution (code, name, type, status)
         VALUES ('test_cm_a', 'Courses Test Autonomous College A', 'autonomous_college', 'active')
         RETURNING id`
      );
      collegeAId = String(instA.rows[0].id);

      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeAId,
        HOST_A,
      ]);

      await query(
        `INSERT INTO institution_profile (institution_id, short_name, institute_code, email)
         VALUES ($1, 'CTACA', 'AISHE-C-81001', 'info@courses-a.test')`,
        [collegeAId]
      );

      // Previous AY (2025-26) & Current AY (2026-27)
      const ayPrev = await query(
        `INSERT INTO academic_year (institution_id, label, starts_on, ends_on, is_current)
         VALUES ($1, '2025-26', '2025-06-01', '2026-05-31', false) RETURNING id`,
        [collegeAId]
      );
      prevAyAId = String(ayPrev.rows[0].id);

      const ayCurr = await query(
        `INSERT INTO academic_year (institution_id, label, starts_on, ends_on, is_current)
         VALUES ($1, '2026-27', '2026-06-01', '2027-05-31', true) RETURNING id`,
        [collegeAId]
      );
      currAyAId = String(ayCurr.rows[0].id);

      const tPrev = await query(
        `INSERT INTO term (institution_id, academic_year_id, name, seq, starts_on, ends_on)
         VALUES ($1, $2, 'Semester 1', 1, '2025-06-01', '2025-11-30') RETURNING id`,
        [collegeAId, prevAyAId]
      );
      prevTermAId = String(tPrev.rows[0].id);

      const tCurr = await query(
        `INSERT INTO term (institution_id, academic_year_id, name, seq, starts_on, ends_on)
         VALUES ($1, $2, 'Semester 1', 1, '2026-06-01', '2026-11-30') RETURNING id`,
        [collegeAId, currAyAId]
      );
      currTermAId = String(tCurr.rows[0].id);

      const dA = await query(
        `INSERT INTO department (institution_id, code, name, kind, is_active)
         VALUES ($1, 'CSE', 'Computer Science & Engineering', 'academic', true) RETURNING id`,
        [collegeAId]
      );
      deptAId = String(dA.rows[0].id);

      const p1A = await query(
        `INSERT INTO program (institution_id, department_id, code, name, level, duration_terms, sanctioned_intake, is_active)
         VALUES ($1, $2, 'BTECH-CSE', 'B.Tech Computer Science', 'ug', 8, 120, true) RETURNING id`,
        [collegeAId, deptAId]
      );
      prog1AId = String(p1A.rows[0].id);

      const p2A = await query(
        `INSERT INTO program (institution_id, department_id, code, name, level, duration_terms, sanctioned_intake, is_active)
         VALUES ($1, $2, 'DIP-CORE', 'Diploma in Core Computing (Non-CBCS)', 'diploma', 4, 60, true) RETURNING id`,
        [collegeAId, deptAId]
      );
      prog2NoCbcsAId = String(p2A.rows[0].id);

      const bPrev = await query(
        `INSERT INTO batch (institution_id, program_id, start_year, end_year, is_active)
         VALUES ($1, $2, 2025, 2029, true) RETURNING id`,
        [collegeAId, prog1AId]
      );
      const sPrev = await query(
        `INSERT INTO section (institution_id, batch_id, term_id, name, is_active)
         VALUES ($1, $2, $3, 'Division A', true) RETURNING id`,
        [collegeAId, bPrev.rows[0].id, prevTermAId]
      );
      prevSectionAId = String(sPrev.rows[0].id);

      const bCurr = await query(
        `INSERT INTO batch (institution_id, program_id, start_year, end_year, is_active)
         VALUES ($1, $2, 2026, 2030, true) RETURNING id`,
        [collegeAId, prog1AId]
      );
      const sCurr = await query(
        `INSERT INTO section (institution_id, batch_id, term_id, name, is_active)
         VALUES ($1, $2, $3, 'Division A', true) RETURNING id`,
        [collegeAId, bCurr.rows[0].id, currTermAId]
      );
      currSectionAId = String(sCurr.rows[0].id);

      // Admin A + 2 Faculty Employees + 2 Students
      const pAdminA = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Vikram', 'Deshmukh', 'admin@courses-a.test') RETURNING id`,
        [collegeAId]
      );
      const uAdminA = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin@courses-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pAdminA.rows[0].id, pwHash]
      );
      adminAUserId = String(uAdminA.rows[0].id);

      const e1 = await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type, joined_on)
         VALUES ($1, $2, 'FAC-A-01', $3, 'Professor', 'teaching', '2020-06-01') RETURNING id`,
        [collegeAId, pAdminA.rows[0].id, deptAId]
      );
      fac1AId = String(e1.rows[0].id);

      const pFac2 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Meera', 'Krishnan', 'meera@courses-a.test') RETURNING id`,
        [collegeAId]
      );
      const e2 = await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type, joined_on)
         VALUES ($1, $2, 'FAC-A-02', $3, 'Assistant Professor', 'teaching', '2022-07-01') RETURNING id`,
        [collegeAId, pFac2.rows[0].id, deptAId]
      );
      fac2AId = String(e2.rows[0].id);

      const pStu1 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Rohan', 'Kulkarni', 'rohan@student-a.test') RETURNING id`,
        [collegeAId]
      );
      const st1 = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, roll_no, status)
         VALUES ($1, $2, 'ADM-CMA-01', 'CSE-01', 'active') RETURNING id`,
        [collegeAId, pStu1.rows[0].id]
      );
      stu1AId = String(st1.rows[0].id);

      const pStu2 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Sneha', 'Iyer', 'sneha@student-a.test') RETURNING id`,
        [collegeAId]
      );
      const st2 = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, roll_no, status)
         VALUES ($1, $2, 'ADM-CMA-02', 'CSE-02', 'active') RETURNING id`,
        [collegeAId, pStu2.rows[0].id]
      );
      stu2AId = String(st2.rows[0].id);

      // Seed Previous Academic Year (2025-26) Course + Syllabus + Faculty + Batch + Students for Business Rule 2!
      const prevC = await query(
        `INSERT INTO course (
           institution_id, department_id, code, title, course_type, credits, course_kind,
           is_experiential, is_elective, is_active
         )
         VALUES ($1, $2, 'CSE-101', 'Algorithms & Data Structures', 'theory', 4.0, 'theory', false, false, true)
         RETURNING id`,
        [collegeAId, deptAId]
      );
      prevCourseAId = String(prevC.rows[0].id);

      await query(
        `INSERT INTO curriculum_course (institution_id, program_id, course_id, term_no, is_elective)
         VALUES ($1, $2, $3, 1, false)`,
        [collegeAId, prog1AId, prevCourseAId]
      );

      const prevUnit = await query(
        `INSERT INTO syllabus_unit (institution_id, course_id, seq, title, planned_hours)
         VALUES ($1, $2, 1, 'Unit 1: Asymptotic Complexity & Trees', 10.0) RETURNING id`,
        [collegeAId, prevCourseAId]
      );
      const prevParentTopic = await query(
        `INSERT INTO syllabus_topic (institution_id, unit_id, seq, title, instructor_employee_id, planned_hours, is_covered)
         VALUES ($1, $2, 1, 'AVL and Red-Black Trees', $3, 4.0, true) RETURNING id`,
        [collegeAId, prevUnit.rows[0].id, fac1AId]
      );
      await query(
        `INSERT INTO syllabus_topic (institution_id, unit_id, seq, title, parent_topic_id, instructor_employee_id, planned_hours, is_covered)
         VALUES ($1, $2, 2, 'Rotations & Balancing Proofs', $3, $4, 2.0, true)`,
        [collegeAId, prevUnit.rows[0].id, prevParentTopic.rows[0].id, fac1AId]
      );

      const prevOff = await query(
        `INSERT INTO course_offering (institution_id, course_id, term_id, section_id, status)
         VALUES ($1, $2, $3, $4, 'completed') RETURNING id`,
        [collegeAId, prevCourseAId, prevTermAId, prevSectionAId]
      );
      prevOfferingAId = String(prevOff.rows[0].id);

      await query(
        `INSERT INTO syllabus_edit_access (institution_id, offering_id, is_open)
         VALUES ($1, $2, true)`,
        [collegeAId, prevOfferingAId]
      );
      await query(
        `INSERT INTO offering_faculty (institution_id, offering_id, employee_id, role, from_date, to_date)
         VALUES ($1, $2, $3, 'primary', '2025-06-01', '2025-11-30')`,
        [collegeAId, prevOfferingAId, fac1AId]
      );
      const prevPracBatch = await query(
        `INSERT INTO offering_batch (institution_id, offering_id, name, employee_id)
         VALUES ($1, $2, 'Tutorial Lab Batch A1', $3) RETURNING id`,
        [collegeAId, prevOfferingAId, fac2AId]
      );
      // Enroll students in 2025-26 offering and batch (MUST NOT be copied to 2026-27!)
      await query(
        `INSERT INTO course_registration (institution_id, student_id, offering_id, attempt_type)
         VALUES ($1, $2, $4, 'regular'), ($1, $3, $4, 'regular')`,
        [collegeAId, stu1AId, stu2AId, prevOfferingAId]
      );
      await query(
        `INSERT INTO offering_batch_member (institution_id, batch_id, student_id)
         VALUES ($1, $2, $3)`,
        [collegeAId, prevPracBatch.rows[0].id, stu1AId]
      );

      // Roles & Users for College A
      const rAdminA = await query(
        `INSERT INTO role (institution_id, code, name) VALUES ($1, 'college_admin', 'College admin') RETURNING id`,
        [collegeAId]
      );
      await query(
        `INSERT INTO user_role (institution_id, user_id, role_id, scope_type) VALUES ($1, $2, $3, 'institution')`,
        [collegeAId, adminAUserId, rAdminA.rows[0].id]
      );
      await query(
        `INSERT INTO role_permission (institution_id, role_id, permission_id)
         SELECT $1, $2, id FROM permission WHERE code LIKE 'course_management.%'`,
        [collegeAId, rAdminA.rows[0].id]
      );

      // Academic Planner (all course_management.* except settings.configure)
      const pPlan = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Neha', 'Planner', 'planner@courses-a.test') RETURNING id`,
        [collegeAId]
      );
      const uPlan = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'planner@courses-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pPlan.rows[0].id, pwHash]
      );
      plannerUserId = String(uPlan.rows[0].id);
      const rPlan = await query(
        `INSERT INTO role (institution_id, code, name) VALUES ($1, 'academic_planner', 'Academic Planner') RETURNING id`,
        [collegeAId]
      );
      await query(
        `INSERT INTO user_role (institution_id, user_id, role_id, scope_type) VALUES ($1, $2, $3, 'institution')`,
        [collegeAId, plannerUserId, rPlan.rows[0].id]
      );
      await query(
        `INSERT INTO role_permission (institution_id, role_id, permission_id)
         SELECT $1, $2, id FROM permission
         WHERE code LIKE 'course_management.%' AND code <> 'course_management.settings.configure'`,
        [collegeAId, rPlan.rows[0].id]
      );

      // Read-Only Viewer
      const pView = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Arjun', 'Viewer', 'viewer@courses-a.test') RETURNING id`,
        [collegeAId]
      );
      const uView = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'viewer@courses-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pView.rows[0].id, pwHash]
      );
      viewerUserId = String(uView.rows[0].id);
      const rView = await query(
        `INSERT INTO role (institution_id, code, name) VALUES ($1, 'cm_viewer', 'Courses Viewer') RETURNING id`,
        [collegeAId]
      );
      await query(
        `INSERT INTO user_role (institution_id, user_id, role_id, scope_type) VALUES ($1, $2, $3, 'institution')`,
        [collegeAId, viewerUserId, rView.rows[0].id]
      );
      await query(
        `INSERT INTO role_permission (institution_id, role_id, permission_id)
         SELECT $1, $2, id FROM permission WHERE code LIKE 'course_management.%.view'`,
        [collegeAId, rView.rows[0].id]
      );

      // Restricted User
      const pRest = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Suresh', 'TransportClerk', 'restricted@courses-a.test') RETURNING id`,
        [collegeAId]
      );
      const uRest = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'restricted@courses-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pRest.rows[0].id, pwHash]
      );
      restrictedUserId = String(uRest.rows[0].id);
      const rRest = await query(
        `INSERT INTO role (institution_id, code, name) VALUES ($1, 'no_cm_role', 'No Courses Role') RETURNING id`,
        [collegeAId]
      );
      await query(
        `INSERT INTO user_role (institution_id, user_id, role_id, scope_type) VALUES ($1, $2, $3, 'institution')`,
        [collegeAId, restrictedUserId, rRest.rows[0].id]
      );

      // ----------------- COLLEGE B (Affiliated college with course_management ON) -----------------
      const instB = await query(
        `INSERT INTO institution (code, name, type, status)
         VALUES ('test_cm_b', 'Courses Test Affiliated College B', 'affiliated_college', 'active')
         RETURNING id`
      );
      collegeBId = String(instB.rows[0].id);

      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeBId,
        HOST_B,
      ]);
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled) VALUES ($1, 'course_management', true)`,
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
      termBId = String(tB.rows[0].id);

      const dB = await query(
        `INSERT INTO department (institution_id, code, name, kind, is_active)
         VALUES ($1, 'IT', 'Information Technology', 'academic', true) RETURNING id`,
        [collegeBId]
      );
      deptBId = String(dB.rows[0].id);

      const pB = await query(
        `INSERT INTO program (institution_id, department_id, code, name, level, duration_terms, sanctioned_intake, is_active)
         VALUES ($1, $2, 'BSC-IT', 'B.Sc Information Technology', 'ug', 6, 60, true) RETURNING id`,
        [collegeBId, deptBId]
      );
      progBId = String(pB.rows[0].id);

      const bB = await query(
        `INSERT INTO batch (institution_id, program_id, start_year, end_year, is_active)
         VALUES ($1, $2, 2026, 2029, true) RETURNING id`,
        [collegeBId, progBId]
      );
      const sB = await query(
        `INSERT INTO section (institution_id, batch_id, term_id, name, is_active)
         VALUES ($1, $2, $3, 'Division B1', true) RETURNING id`,
        [collegeBId, bB.rows[0].id, termBId]
      );
      sectionBId = String(sB.rows[0].id);

      const pAdminB = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Kavita', 'AdminB', 'admin@courses-b.test') RETURNING id`,
        [collegeBId]
      );
      const uAdminB = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin@courses-b.test', $3, 'active') RETURNING id`,
        [collegeBId, pAdminB.rows[0].id, pwHash]
      );
      adminBUserId = String(uAdminB.rows[0].id);

      const eB = await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type, joined_on)
         VALUES ($1, $2, 'FAC-B-01', $3, 'Associate Professor', 'teaching', '2021-06-01') RETURNING id`,
        [collegeBId, pAdminB.rows[0].id, deptBId]
      );
      facBId = String(eB.rows[0].id);

      const pStuB = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Deepak', 'StudentB', 'deepak@student-b.test') RETURNING id`,
        [collegeBId]
      );
      const stB = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, roll_no, status)
         VALUES ($1, $2, 'ADM-CMB-01', 'IT-01', 'active') RETURNING id`,
        [collegeBId, pStuB.rows[0].id]
      );
      stuBId = String(stB.rows[0].id);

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
         SELECT $1, $2, id FROM permission WHERE code LIKE 'course_management.%'`,
        [collegeBId, rAdminB.rows[0].id]
      );
    });

    const allCmPerms = await withPlatformTransaction(async ({ query }) => {
      const r = await query(`SELECT code FROM permission WHERE code LIKE 'course_management.%'`);
      return r.rows.map((x: any) => x.code as string);
    });

    const sign = (userId: string, institutionId: string, roles: string[], permissions: string[]) =>
      jwt.sign({ userId, sub: userId, institutionId, roles, permissions }, JWT_SECRET, { expiresIn: '2h' });

    adminAToken = sign(adminAUserId, collegeAId, ['College admin'], allCmPerms);
    plannerToken = sign(
      plannerUserId,
      collegeAId,
      ['Academic Planner'],
      allCmPerms.filter((c) => c !== 'course_management.settings.configure')
    );
    viewerToken = sign(
      viewerUserId,
      collegeAId,
      ['Courses Viewer'],
      allCmPerms.filter((c) => c.endsWith('.view'))
    );
    restrictedToken = sign(restrictedUserId, collegeAId, ['No Courses Role'], ['workspace.notice.view']);
    adminBToken = sign(adminBUserId, collegeBId, ['College admin'], allCmPerms);

    app = await NestFactory.create(AppModule, { logger: false });
    app.setGlobalPrefix('api/v1');
    app.use(cookieParser());
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  });

  afterAll(async () => {
    if (app) await app.close();
    await withPlatformTransaction(async ({ query }) => {
      await cleanupCourseManagementColleges(query);
    });
    await closePools();
  });

  // =========================================================================
  // 1. MODULE SWITCH & NAVIGATION HIDING
  // =========================================================================

  it('hides course_management from navigation and returns 403 MODULE_DISABLED when switched off, and enables cleanly when switched on', async () => {
    const ovOff = await asA(request(app.getHttpServer()).get(`${BASE}/overview`));
    expect(ovOff.status).toBe(403);
    expect(ovOff.body.code).toBe('MODULE_DISABLED');

    const coursesOff = await asA(request(app.getHttpServer()).get(`${BASE}/courses`));
    expect(coursesOff.status).toBe(403);
    expect(coursesOff.body.code).toBe('MODULE_DISABLED');

    const navOff = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    expect(navOff.status).toBe(200);
    const codesOff = (navOff.body.suites || []).flatMap((s: any) => s.modules.map((m: any) => m.code));
    expect(codesOff).not.toContain('course_management');

    // Switch course_management ON for College A
    await withPlatformTransaction(async ({ query }) => {
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'course_management', true)
         ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
        [collegeAId]
      );
    });

    const navOn = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    expect(navOn.status).toBe(200);
    const cmNav = (navOn.body.suites || [])
      .flatMap((s: any) => s.modules)
      .find((m: any) => m.code === 'course_management');
    expect(cmNav).toBeDefined();
    expect(cmNav.name).toBe('Courses');
    expect(cmNav.path).toBe('/course-management');

    const ovOn = await asA(request(app.getHttpServer()).get(`${BASE}/overview`));
    expect(ovOn.status).toBe(200);
    expect(ovOn.body.kpis).toBeDefined();
  });

  // =========================================================================
  // 2. ROLE-BASED PERMISSIONS TEST
  // =========================================================================

  it('enforces role-based permissions across College Admin, Academic Planner, Read-Only Viewer and Restricted roles', async () => {
    // Restricted user -> 403 on module access
    const restOv = await asA(request(app.getHttpServer()).get(`${BASE}/overview`), restrictedToken);
    expect(restOv.status).toBe(403);

    const restSkills = await asA(request(app.getHttpServer()).get(`${BASE}/skills`), restrictedToken);
    expect(restSkills.status).toBe(403);

    // Read-Only Viewer -> 200 on GET, 403 on POST and export
    const viewList = await asA(request(app.getHttpServer()).get(`${BASE}/courses`), viewerToken);
    expect(viewList.status).toBe(200);

    const viewCreate = await asA(
      request(app.getHttpServer()).post(`${BASE}/skills`).send({ name: 'Forbidden Skill' }),
      viewerToken
    );
    expect(viewCreate.status).toBe(403);
    expect(viewCreate.body.code).toBe('PERMISSION_DENIED');

    const viewExport = await asA(request(app.getHttpServer()).get(`${BASE}/courses/export`), viewerToken);
    expect(viewExport.status).toBe(403);
    expect(viewExport.body.code).toBe('PERMISSION_DENIED');

    // Academic Planner lacks course_management.settings.configure -> 403 on POST /templates and POST /custom-course-types
    const plannerTmpl = await asA(
      request(app.getHttpServer()).post(`${BASE}/templates`).send({ name: 'Unauthorized Template' }),
      plannerToken
    );
    expect(plannerTmpl.status).toBe(403);
    expect(plannerTmpl.body.code).toBe('PERMISSION_DENIED');

    const plannerCustomType = await asA(
      request(app.getHttpServer()).post(`${BASE}/custom-course-types`).send({ code: 'X', label: 'Forbidden' }),
      plannerToken
    );
    expect(plannerCustomType.status).toBe(403);

    // College Admin succeeds on custom-course-types
    const adminCustomType = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/custom-course-types`)
        .send({ code: 'PEC', label: 'Professional Elective Course', sort_order: 1 })
    );
    expect(adminCustomType.status).toBe(201);
    createdA.customTypeId = adminCustomType.body.id;
  });

  // =========================================================================
  // 3. BUSINESS RULE 1 (CREDITS ALLOW ONE DECIMAL 1.5) & THEORY / PRACTICAL / EXPERIENTIAL WORKFLOWS
  // =========================================================================

  it('enforces Business Rule 1 (one-decimal credits e.g. 1.5) and builds Theory Regular, Theory Elective, Practical, and Experiential Tag features', async () => {
    // Reject >1 decimal place (1.55)
    const twoDecimals = await asA(
      request(app.getHttpServer()).post(`${BASE}/courses`).send({
        department_id: deptAId,
        code: 'CSE-BAD-1',
        title: 'Invalid Two Decimal Credits',
        credits: 1.55,
        course_kind: 'theory',
      }),
      plannerToken
    );
    expect(twoDecimals.status).toBe(400);
    expect(twoDecimals.body.code).toBe('INVALID_COURSE_CREDITS');

    // Reject negative credits (-1.5)
    const negCredits = await asA(
      request(app.getHttpServer()).post(`${BASE}/courses`).send({
        department_id: deptAId,
        code: 'CSE-BAD-2',
        title: 'Invalid Negative Credits',
        credits: -1.5,
        course_kind: 'theory',
      }),
      plannerToken
    );
    expect(negCredits.status).toBe(400);
    expect(negCredits.body.code).toBe('INVALID_COURSE_CREDITS');

    // Create Skills & map via course_skill
    const sk1 = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/skills`)
        .send({ name: 'Distributed Cloud Engineering', category: 'technical' }),
      plannerToken
    );
    expect(sk1.status).toBe(201);
    createdA.skill1Id = sk1.body.id;

    const sk2 = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/skills`)
        .send({ name: 'Systems Benchmarking', category: 'employability' }),
      plannerToken
    );
    expect(sk2.status).toBe(201);
    createdA.skill2Id = sk2.body.id;

    // 1. Add Theory (Regular) Subject / Course (3.5 credits -> 1 decimal!)
    const theoryReg = await asA(
      request(app.getHttpServer()).post(`${BASE}/courses`).send({
        department_id: deptAId,
        code: 'CSE-201',
        title: 'Operating Systems & Kernel Internals',
        credits: 3.5,
        course_kind: 'theory',
        is_elective: false,
        is_experiential: false,
        program_id: prog1AId,
        term_no: 1,
        term_id: currTermAId,
        section_id: currSectionAId,
        faculty_employee_id: fac1AId,
        faculty_role: 'primary',
        skill_ids: [createdA.skill1Id],
      }),
      plannerToken
    );
    expect(theoryReg.status).toBe(201);
    expect(theoryReg.body.credits).toBe('3.5');
    expect(theoryReg.body.course_kind).toBe('theory');
    expect(theoryReg.body.is_elective).toBe(false);
    expect(theoryReg.body.offering_id).toBeTruthy();
    createdA.theoryRegCourseId = theoryReg.body.id;
    createdA.theoryRegOfferingId = theoryReg.body.offering_id;

    // 2. Add Theory (Elective) Subject / Course (3.0 credits)
    const theoryElec = await asA(
      request(app.getHttpServer()).post(`${BASE}/courses`).send({
        department_id: deptAId,
        code: 'CSE-301E',
        title: 'Cloud Native Architecture & Field Capstone',
        credits: 3,
        course_kind: 'theory',
        course_type: 'elective',
        custom_type_id: createdA.customTypeId,
        is_elective: true,
        is_experiential: false,
        program_id: prog1AId,
        term_no: 1,
        term_id: currTermAId,
        section_id: currSectionAId,
      }),
      plannerToken
    );
    expect(theoryElec.status).toBe(201);
    expect(theoryElec.body.credits).toBe('3.0');
    expect(theoryElec.body.is_elective).toBe(true);
    createdA.theoryElecCourseId = theoryElec.body.id;
    createdA.theoryElecOfferingId = theoryElec.body.offering_id;

    // 3. Add Practical Subject / Course (1.5 credits — exact Business Rule 1 check!)
    const pracElec = await asA(
      request(app.getHttpServer()).post(`${BASE}/courses`).send({
        department_id: deptAId,
        code: 'CSE-302EL',
        title: 'Cloud Systems Elective Practical Laboratory',
        credits: 1.5,
        course_kind: 'practical',
        course_type: 'practical',
        is_elective: true,
        is_experiential: false,
        program_id: prog1AId,
        term_no: 1,
        term_id: currTermAId,
        section_id: currSectionAId,
      }),
      plannerToken
    );
    expect(pracElec.status).toBe(201);
    expect(pracElec.body.credits).toBe('1.5');
    expect(pracElec.body.course_kind).toBe('practical');
    expect(pracElec.body.is_elective).toBe(true);
    createdA.pracElecCourseId = pracElec.body.id;
    createdA.pracElecOfferingId = pracElec.body.offering_id;

    // Reject invalid 2-decimal credit update on PUT /courses/:id too!
    const badUpd = await asA(
      request(app.getHttpServer()).put(`${BASE}/courses/${createdA.pracElecCourseId}`).send({ credits: '2.25' }),
      plannerToken
    );
    expect(badUpd.status).toBe(400);
    expect(badUpd.body.code).toBe('INVALID_COURSE_CREDITS');

    // 4. Add & Remove Experiential Learning Tag on Theory (Regular / Elective) and Practical (Regular / Elective)
    const tagTheoryOn = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/courses/${createdA.theoryElecCourseId}/experiential-tag`)
        .send({ is_experiential: true }),
      plannerToken
    );
    expect(tagTheoryOn.status).toBe(201);
    expect(tagTheoryOn.body.is_experiential).toBe(true);

    const tagTheoryRegToggle = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/courses/${createdA.theoryRegCourseId}/experiential-tag`)
        .send({ is_experiential: true }),
      plannerToken
    );
    expect(tagTheoryRegToggle.status).toBe(201);
    expect(tagTheoryRegToggle.body.is_experiential).toBe(true);

    const tagTheoryRegOff = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/courses/${createdA.theoryRegCourseId}/experiential-tag`)
        .send({ is_experiential: false }),
      plannerToken
    );
    expect(tagTheoryRegOff.status).toBe(201);
    expect(tagTheoryRegOff.body.is_experiential).toBe(false);

    const tagPracOn = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/courses/${createdA.pracElecCourseId}/experiential-tag`)
        .send({ is_experiential: true }),
      plannerToken
    );
    expect(tagPracOn.status).toBe(201);
    expect(tagPracOn.body.is_experiential).toBe(true);

    // 5. Non-CBCS programme gets only a mandatory core course (so CBCS report is 1 of 2 programmes = 50.00%)
    const dipCc = await asA(
      request(app.getHttpServer()).post(`${BASE}/curriculum-courses`).send({
        program_id: prog2NoCbcsAId,
        course_id: createdA.theoryRegCourseId,
        term_no: 1,
        is_elective: false,
      }),
      plannerToken
    );
    expect(dipCc.status).toBe(201);
  });

  // =========================================================================
  // 4. ELECTIVES, PRACTICAL BATCHES, FACULTY ASSIGNMENTS, REMOVE THEORY FROM GROUP & ALL 9 TABLES CRUD
  // =========================================================================

  it('manages course_group, course_group_item, theory elective students, practical batches & members, faculty assignments, course_skill, and removing theory subject from group', async () => {
    // 1. CBCS Elective Basket (course_group & course_group_item)
    const cg = await asA(
      request(app.getHttpServer()).post(`${BASE}/course-groups`).send({
        name: 'Semester 1 Cloud Elective Basket',
        term_id: currTermAId,
        section_id: currSectionAId,
        min_select: 1,
        max_select: 1,
      }),
      plannerToken
    );
    expect(cg.status).toBe(201);
    createdA.courseGroupId = cg.body.id;

    const cgi = await asA(
      request(app.getHttpServer()).post(`${BASE}/course-group-items`).send({
        course_group_id: createdA.courseGroupId,
        course_id: createdA.theoryElecCourseId,
      }),
      plannerToken
    );
    expect(cgi.status).toBe(201);

    // 2. Add Students to Theory Elective Course & View Students of Theory Elective Course (course_registration)
    const addElecStu = await asA(
      request(app.getHttpServer()).post(`${BASE}/course-registrations`).send({
        offering_id: createdA.theoryElecOfferingId,
        student_ids: [stu1AId, stu2AId],
        attempt_type: 'regular',
      }),
      plannerToken
    );
    expect(addElecStu.status).toBe(201);
    expect(addElecStu.body.registered_count).toBe(2);
    createdA.registration1Id = addElecStu.body.registrations[0].id;

    const viewElecStu = await asA(
      request(app.getHttpServer()).get(
        `${BASE}/course-registrations?offering_id=${createdA.theoryElecOfferingId}`
      ),
      plannerToken
    );
    expect(viewElecStu.status).toBe(200);
    expect(viewElecStu.body.total).toBe(2);
    expect(viewElecStu.body.data.map((r: any) => r.admission_no)).toEqual(
      expect.arrayContaining(['ADM-CMA-01', 'ADM-CMA-02'])
    );

    // 3. Add Batch for Elective Practical Course & Add Students to Elective Practical Batch
    const batch1 = await asA(
      request(app.getHttpServer()).post(`${BASE}/offering-batches`).send({
        offering_id: createdA.pracElecOfferingId,
        name: 'Elective Lab Batch P1',
        employee_id: fac2AId,
      }),
      plannerToken
    );
    expect(batch1.status).toBe(201);
    createdA.batch1Id = batch1.body.id;

    const addBatchMembers = await asA(
      request(app.getHttpServer()).post(`${BASE}/offering-batch-members`).send({
        batch_id: createdA.batch1Id,
        student_ids: [stu1AId, stu2AId],
      }),
      plannerToken
    );
    expect(addBatchMembers.status).toBe(201);
    expect(addBatchMembers.body.added_count).toBe(2);

    const listBatchMembers = await asA(
      request(app.getHttpServer()).get(`${BASE}/offering-batch-members?batch_id=${createdA.batch1Id}`),
      plannerToken
    );
    expect(listBatchMembers.status).toBe(200);
    expect(listBatchMembers.body.total).toBe(2);

    // 4. Assign Faculty to Theory (Elective) and Practical (Elective) Subject / Course
    const faTheory = await asA(
      request(app.getHttpServer()).post(`${BASE}/offering-faculty`).send({
        offering_id: createdA.theoryElecOfferingId,
        employee_id: fac1AId,
        role: 'primary',
        from_date: '2026-06-01',
      }),
      plannerToken
    );
    expect(faTheory.status).toBe(201);
    expect(faTheory.body.role).toBe('primary');

    const faPrac = await asA(
      request(app.getHttpServer()).post(`${BASE}/offering-faculty`).send({
        offering_id: createdA.pracElecOfferingId,
        employee_id: fac2AId,
        role: 'lab',
        from_date: '2026-06-01',
      }),
      plannerToken
    );
    expect(faPrac.status).toBe(201);
    expect(faPrac.body.role).toBe('lab');

    // 5. Map second skill via POST /course-skills
    const cs = await asA(
      request(app.getHttpServer()).post(`${BASE}/course-skills`).send({
        course_id: createdA.pracElecCourseId,
        skill_id: createdA.skill2Id,
      }),
      plannerToken
    );
    expect(cs.status).toBe(201);

    // 6. Remove Theory Subject / Course from Group / Semester
    const tempTheory = await asA(
      request(app.getHttpServer()).post(`${BASE}/courses`).send({
        department_id: deptAId,
        code: 'CSE-TEMP-TH',
        title: 'Temporary Theory Course in Group',
        credits: 2.0,
        course_kind: 'theory',
        term_id: currTermAId,
        section_id: currSectionAId,
      }),
      plannerToken
    );
    expect(tempTheory.status).toBe(201);
    const tempOffId = tempTheory.body.offering_id;

    const removed = await asA(
      request(app.getHttpServer()).post(`${BASE}/offerings/${tempOffId}/remove-from-group`),
      plannerToken
    );
    expect(removed.status).toBe(201);
    expect(removed.body.removed).toBe(true);

    const checkGone = await asA(request(app.getHttpServer()).get(`${BASE}/offerings/${tempOffId}`), plannerToken);
    expect(checkGone.status).toBe(404);

    // Master course remains intact in catalog
    const checkMasterCourse = await asA(
      request(app.getHttpServer()).get(`${BASE}/courses/${tempTheory.body.id}`),
      plannerToken
    );
    expect(checkMasterCourse.status).toBe(200);
  });

  // =========================================================================
  // 5. BUSINESS RULE 2: COPYING FROM LAST YEAR COPIES COURSES, FACULTY & SYLLABUS BUT NOT STUDENTS
  // =========================================================================

  it('enforces Business Rule 2: copying from previous academic year copies courses, faculty and syllabus (both carry-forward and deep-clone) but NEVER copies students', async () => {
    // 1. Preview previous academic year (2025-26)
    const preview = await asA(
      request(app.getHttpServer()).get(
        `${BASE}/copy-from-previous-year/preview?source_academic_year_id=${prevAyAId}`
      ),
      plannerToken
    );
    expect(preview.status).toBe(200);
    expect(preview.body.will_copy_students).toBe(false);
    expect(preview.body.total_offerings).toBe(1);
    expect(preview.body.items[0].course_code).toBe('CSE-101');
    expect(preview.body.items[0].faculty_count).toBe(1);
    expect(preview.body.items[0].syllabus_units_count).toBe(1);
    expect(preview.body.items[0].syllabus_topics_count).toBe(2);
    expect(preview.body.items[0].excluded_students_count).toBe(2);

    // 2. Copy from 2025-26 into 2026-27 (standard catalog carry-forward)
    const copied = await asA(
      request(app.getHttpServer()).post(`${BASE}/copy-from-previous-year`).send({
        source_academic_year_id: prevAyAId,
        target_academic_year_id: currAyAId,
        target_term_id: currTermAId,
        target_section_id: currSectionAId,
      }),
      plannerToken
    );
    expect(copied.status).toBe(201);
    expect(copied.body.copied_offerings_count).toBe(1);
    expect(copied.body.copied_faculty_assignments_count).toBe(1);
    expect(copied.body.copied_batches_count).toBe(1);
    expect(copied.body.copied_syllabus_units_count).toBe(1);
    expect(copied.body.copied_syllabus_topics_count).toBe(2);
    expect(copied.body.copied_students_count).toBe(0);

    const newOffId = copied.body.offerings[0].target_offering_id;

    // Verify faculty WAS copied to new offering
    const facCheck = await asA(
      request(app.getHttpServer()).get(`${BASE}/offering-faculty?offering_id=${newOffId}`),
      plannerToken
    );
    expect(facCheck.status).toBe(200);
    expect(facCheck.body.total).toBe(1);
    expect(facCheck.body.data[0].employee_id).toBe(fac1AId);

    // Verify batch shell + batch faculty WAS copied, with ZERO batch student members
    const batchCheck = await asA(
      request(app.getHttpServer()).get(`${BASE}/offering-batches?offering_id=${newOffId}`),
      plannerToken
    );
    expect(batchCheck.status).toBe(200);
    expect(batchCheck.body.total).toBe(1);
    expect(batchCheck.body.data[0].employee_id).toBe(fac2AId);
    expect(batchCheck.body.data[0].member_count).toBe(0);

    // Verify ZERO student course_registrations on new offering!
    const regCheck = await asA(
      request(app.getHttpServer()).get(`${BASE}/course-registrations?offering_id=${newOffId}`),
      plannerToken
    );
    expect(regCheck.status).toBe(200);
    expect(regCheck.body.total).toBe(0);

    // Verify syllabus topics had is_covered reset to false for the new academic cycle
    await withTenantTransaction(collegeAId, async ({ query }) => {
      const tp = await query(
        `SELECT st.is_covered
         FROM syllabus_topic st JOIN syllabus_unit su ON su.id = st.unit_id
         WHERE su.course_id = $1`,
        [Number(prevCourseAId)]
      );
      expect(tp.rows.length).toBe(2);
      expect(tp.rows.every((r: any) => r.is_covered === false)).toBe(true);
    });

    // 3. Also test clone_courses: true (deep-clones course + syllabus_unit + hierarchical syllabus_topic + faculty, 0 students)
    const cloned = await asA(
      request(app.getHttpServer()).post(`${BASE}/copy-from-previous-year`).send({
        source_academic_year_id: prevAyAId,
        target_term_id: currTermAId,
        target_section_id: currSectionAId,
        clone_courses: true,
        code_suffix: '-REV26',
      }),
      plannerToken
    );
    expect(cloned.status).toBe(201);
    expect(cloned.body.copied_courses_count).toBe(1);
    expect(cloned.body.copied_syllabus_units_count).toBe(1);
    expect(cloned.body.copied_syllabus_topics_count).toBe(2);
    expect(cloned.body.copied_students_count).toBe(0);
  });

  // =========================================================================
  // 6. BULK FACULTY IMPORT (V2 & V3), REPORTS (CBCS & EXPERIENTIAL), EXPORTS & WORKER PDF
  // =========================================================================

  it('runs Bulk Faculty Import (Academic Planning V2 & V3) with template & error CSV, computes Experiential & CBCS Reports, exports filtered CSVs, and renders editable document_template to PDF', async () => {
    // 1. Download V2 & V3 CSV template
    const tmplCsv = await asA(
      request(app.getHttpServer()).get(`${BASE}/offering-faculty/import/template`),
      plannerToken
    );
    expect(tmplCsv.status).toBe(200);
    expect(tmplCsv.text).toContain('course_code,term_name,section_name,employee_code,role,from_date,to_date,batch_name');

    // 2. Import with validation errors -> returns error_rows + downloadable error CSV
    const badImport = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/offering-faculty/import`)
        .send({
          csv: [
            'course_code,term_name,section_name,employee_code,role,from_date,to_date,batch_name',
            'CSE-201,Semester 1,Division A,UNKNOWN-FAC,primary,2026-06-01,,',
            'CSE-201,Semester 1,Division A,FAC-A-02,invalid_role,2026-06-01,,',
          ].join('\n'),
        }),
      plannerToken
    );
    expect(badImport.status).toBe(201);
    expect(badImport.body.error_rows).toBe(2);
    expect(badImport.body.ok_rows).toBe(0);
    expect(badImport.body.error_csv).toContain('UNKNOWN-FAC');

    const dlErrors = await asA(
      request(app.getHttpServer()).get(
        `${BASE}/offering-faculty/import-jobs/${badImport.body.import_job_id}/errors`
      ),
      plannerToken
    );
    expect(dlErrors.status).toBe(200);
    expect(dlErrors.text).toContain('Invalid role');

    // 3. Valid V2 (co_teacher on theory) + V3 (lab faculty + practical batch_name) round-trip import
    const goodImport = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/offering-faculty/import`)
        .send({
          csv: [
            'course_code,term_name,section_name,employee_code,role,from_date,to_date,batch_name',
            'CSE-201,Semester 1,Division A,FAC-A-02,co_teacher,2026-06-15,,',
            'CSE-302EL,Semester 1,Division A,FAC-A-01,lab,2026-06-15,,Elective Lab Batch P2',
          ].join('\n'),
        }),
      plannerToken
    );
    expect(goodImport.status).toBe(201);
    expect(goodImport.body.ok_rows).toBe(2);
    expect(goodImport.body.error_rows).toBe(0);

    // Verify V3 created 'Elective Lab Batch P2' with fac1AId assigned
    const batchesAfterImport = await asA(
      request(app.getHttpServer()).get(
        `${BASE}/offering-batches?offering_id=${createdA.pracElecOfferingId}`
      ),
      plannerToken
    );
    expect(batchesAfterImport.body.data.map((b: any) => b.name)).toContain('Elective Lab Batch P2');

    // 4. Filtered CSV export matches on-screen filter
    const expOnlyCsv = await asA(
      request(app.getHttpServer()).get(`${BASE}/courses/export?is_experiential=true`),
      plannerToken
    );
    expect(expOnlyCsv.status).toBe(200);
    expect(expOnlyCsv.body.csv).toContain('CSE-301E');
    expect(expOnlyCsv.body.csv).toContain('CSE-302EL');
    expect(expOnlyCsv.body.csv).not.toContain('CSE-201');

    // 5. Report 1: Average Percentage of Courses that include Experiential Learning
    const expRep = await asA(
      request(app.getHttpServer()).get(
        `${BASE}/reports/experiential-learning?academic_year_id=${currAyAId}`
      ),
      plannerToken
    );
    expect(expRep.status).toBe(200);
    expect(expRep.body.summary.experiential_courses_count).toBe(2);
    expect(Number(expRep.body.summary.average_percentage)).toBeGreaterThan(0);

    const expRepCsv = await asA(
      request(app.getHttpServer()).get(
        `${BASE}/reports/experiential-learning/export?academic_year_id=${currAyAId}`
      ),
      plannerToken
    );
    expect(expRepCsv.status).toBe(200);
    expect(expRepCsv.body.csv).toContain('Average Percentage of Experiential Learning Courses');

    // 6. Report 2: Percentage of Programmes in which CBCS / Elective Course System Implemented
    const cbcsRep = await asA(
      request(app.getHttpServer()).get(`${BASE}/reports/cbcs-implementation`),
      plannerToken
    );
    expect(cbcsRep.status).toBe(200);
    // College A has 2 active programmes: BTECH-CSE (CBCS implemented) and DIP-CORE (no electives -> not implemented) = 50.00%
    expect(cbcsRep.body.summary.total_programmes).toBe(2);
    expect(cbcsRep.body.summary.cbcs_implemented_programmes).toBe(1);
    expect(cbcsRep.body.summary.cbcs_percentage).toBe('50.00');

    const cbcsRepCsv = await asA(
      request(app.getHttpServer()).get(`${BASE}/reports/cbcs-implementation/export`),
      plannerToken
    );
    expect(cbcsRepCsv.status).toBe(200);
    expect(cbcsRepCsv.body.csv).toContain('50.00%');

    // 7. Editable document_template & Worker PDF Rendering
    const savedTmpl = await asA(
      request(app.getHttpServer()).post(`${BASE}/templates`).send({
        name: 'College A Custom CBCS & Experiential Dossier',
        orientation: 'landscape',
        body_html:
          '<div><h1>{{institute_name}} — {{report_title}}</h1>{{summary_kpis_html}}{{report_table_html}}</div>',
        is_default: true,
      })
    );
    expect(savedTmpl.status).toBe(201);

    const printed = await asA(
      request(app.getHttpServer()).post(`${BASE}/reports/print`).send({
        report_type: 'cbcs_implementation',
        template_id: savedTmpl.body.id,
      })
    );
    expect(printed.status).toBe(201);
    expect(printed.body.rendered_html).toContain('50.00%');
    expect(printed.body.rendered_html).toContain('BTECH-CSE');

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
  // 7. TWO-COLLEGE RLS ISOLATION ACROSS EVERY TABLE & ENDPOINT + AUDIT LOG
  // =========================================================================

  it('proves strict two-college RLS isolation across all 9 module-owned tables, shared course/offering tables, and every endpoint, and records audit_log', async () => {
    // Seed College B records across all 9 module-owned tables
    const skB = await asB(
      request(app.getHttpServer()).post(`${BASE}/skills`).send({ name: 'College B Data Science', category: 'technical' })
    );
    expect(skB.status).toBe(201);
    createdB.skillId = skB.body.id;

    const cB = await asB(
      request(app.getHttpServer()).post(`${BASE}/courses`).send({
        department_id: deptBId,
        code: 'IT-301E',
        title: 'College B Elective Practical & Theory',
        credits: 1.5,
        course_kind: 'practical',
        is_elective: true,
        is_experiential: true,
        program_id: progBId,
        term_no: 1,
        term_id: termBId,
        section_id: sectionBId,
        faculty_employee_id: facBId,
        faculty_role: 'lab',
        skill_ids: [createdB.skillId],
      })
    );
    expect(cB.status).toBe(201);
    createdB.courseId = cB.body.id;
    createdB.offeringId = cB.body.offering_id;

    const cgB = await asB(
      request(app.getHttpServer()).post(`${BASE}/course-groups`).send({
        name: 'College B Elective Group',
        term_id: termBId,
        section_id: sectionBId,
        course_ids: [createdB.courseId],
      })
    );
    expect(cgB.status).toBe(201);
    createdB.courseGroupId = cgB.body.id;

    const batchB = await asB(
      request(app.getHttpServer()).post(`${BASE}/offering-batches`).send({
        offering_id: createdB.offeringId,
        name: 'College B Lab Batch 1',
        employee_id: facBId,
      })
    );
    expect(batchB.status).toBe(201);
    createdB.batchId = batchB.body.id;

    const bmB = await asB(
      request(app.getHttpServer()).post(`${BASE}/offering-batch-members`).send({
        batch_id: createdB.batchId,
        student_ids: [stuBId],
      })
    );
    expect(bmB.status).toBe(201);

    // 1. Database-level RLS isolation across all 9 module-owned tables + course + course_offering
    const allTables = [
      'curriculum_course',
      'course_group',
      'course_group_item',
      'offering_batch',
      'offering_batch_member',
      'course_registration',
      'offering_faculty',
      'skill',
      'course_skill',
      'course',
      'course_offering',
    ];

    for (const tbl of allTables) {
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

    // 2. Endpoint-level isolation: College B cannot read, mutate, tag, or delete College A's resources
    expect((await asB(request(app.getHttpServer()).get(`${BASE}/courses/${createdA.theoryElecCourseId}`))).status).toBe(404);
    expect(
      (
        await asB(
          request(app.getHttpServer())
            .post(`${BASE}/courses/${createdA.theoryElecCourseId}/experiential-tag`)
            .send({ is_experiential: false })
        )
      ).status
    ).toBe(404);
    expect((await asB(request(app.getHttpServer()).get(`${BASE}/offerings/${createdA.theoryElecOfferingId}`))).status).toBe(404);
    expect(
      (
        await asB(
          request(app.getHttpServer()).post(`${BASE}/offerings/${createdA.theoryElecOfferingId}/remove-from-group`)
        )
      ).status
    ).toBe(404);
    expect(
      (await asB(request(app.getHttpServer()).get(`${BASE}/curriculum-courses/${prog1AId}/${createdA.theoryRegCourseId}`)))
        .status
    ).toBe(404);
    expect((await asB(request(app.getHttpServer()).get(`${BASE}/course-groups/${createdA.courseGroupId}`))).status).toBe(404);
    expect(
      (
        await asB(
          request(app.getHttpServer()).get(
            `${BASE}/course-group-items/${createdA.courseGroupId}/${createdA.theoryElecCourseId}`
          )
        )
      ).status
    ).toBe(404);
    expect((await asB(request(app.getHttpServer()).get(`${BASE}/offering-batches/${createdA.batch1Id}`))).status).toBe(404);
    expect(
      (await asB(request(app.getHttpServer()).get(`${BASE}/offering-batch-members/${createdA.batch1Id}/${stu1AId}`))).status
    ).toBe(404);
    expect(
      (await asB(request(app.getHttpServer()).get(`${BASE}/course-registrations/${createdA.registration1Id}`))).status
    ).toBe(404);
    expect(
      (
        await asB(
          request(app.getHttpServer()).get(
            `${BASE}/offering-faculty/${createdA.theoryElecOfferingId}/${fac1AId}/2026-06-01`
          )
        )
      ).status
    ).toBe(404);
    expect((await asB(request(app.getHttpServer()).get(`${BASE}/skills/${createdA.skill1Id}`))).status).toBe(404);
    expect(
      (await asB(request(app.getHttpServer()).get(`${BASE}/course-skills/${createdA.theoryRegCourseId}/${createdA.skill1Id}`)))
        .status
    ).toBe(404);

    // Cross-tenant foreign key injection blocked with 404 under RLS
    const crossEnroll = await asB(
      request(app.getHttpServer()).post(`${BASE}/course-registrations`).send({
        offering_id: createdA.theoryElecOfferingId,
        student_ids: [stuBId],
      })
    );
    expect(crossEnroll.status).toBe(404);

    // 3. Verify audit_log captured College A course_management writes
    const auditCount = await withPlatformTransaction(async ({ query }) => {
      const r = await query(
        `SELECT COUNT(*)::int AS cnt FROM audit_log WHERE institution_id = $1 AND entity LIKE 'course-management%'`,
        [collegeAId]
      );
      return r.rows[0].cnt;
    });
    expect(auditCount).toBeGreaterThan(15);
  });
});
