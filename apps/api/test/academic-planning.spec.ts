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
const BASE = '/api/v1/academic-planning';
const HOST_A = 'academic-planning-a.test';
const HOST_B = 'academic-planning-b.test';

function nonSundayDateIso(offsetDays: number): string {
  const d = new Date(Date.now() + offsetDays * 86400000);
  if (d.getUTCDay() === 0) {
    // Shift Sunday to Saturday (if past/today) or Monday (if future)
    d.setUTCDate(d.getUTCDate() + (offsetDays <= 0 ? -1 : 1));
  }
  return d.toISOString().slice(0, 10);
}

function nextSundayIso(): string {
  const d = new Date();
  const add = (7 - d.getUTCDay()) % 7 || 7;
  d.setUTCDate(d.getUTCDate() + add);
  return d.toISOString().slice(0, 10);
}

async function cleanupApColleges(query: any) {
  const insts = await query("SELECT id FROM institution WHERE code IN ('test_ap_a', 'test_ap_b')");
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
  await del('DELETE FROM notification WHERE institution_id = ANY($1)');
  await del('DELETE FROM message WHERE institution_id = ANY($1)');
  await del('DELETE FROM attendance_notification_rule WHERE institution_id = ANY($1)');
  await del('DELETE FROM message_template WHERE institution_id = ANY($1)');
  await del('DELETE FROM student_poll_response WHERE institution_id = ANY($1)');
  await del('DELETE FROM student_poll WHERE institution_id = ANY($1)');
  await del('DELETE FROM biometric_punch WHERE institution_id = ANY($1)');
  await del('DELETE FROM biometric_user_map WHERE institution_id = ANY($1)');
  await del('DELETE FROM biometric_device WHERE institution_id = ANY($1)');
  await del('DELETE FROM student_leave WHERE institution_id = ANY($1)');
  await del('DELETE FROM student_status_history WHERE institution_id = ANY($1)');
  await del('DELETE FROM guardian WHERE institution_id = ANY($1)');
  await del('DELETE FROM attendance_record WHERE institution_id = ANY($1)');
  await del('DELETE FROM session_transfer_request WHERE institution_id = ANY($1)');
  await del('DELETE FROM session_request WHERE institution_id = ANY($1)');
  await del('DELETE FROM session_material WHERE institution_id = ANY($1)');
  await del('DELETE FROM session_topic WHERE institution_id = ANY($1)');
  await del('DELETE FROM class_session WHERE institution_id = ANY($1)');
  await del('DELETE FROM timetable_slot WHERE institution_id = ANY($1)');
  await del('DELETE FROM academic_rule WHERE institution_id = ANY($1)');
  await del('DELETE FROM academic_calendar_event WHERE institution_id = ANY($1)');
  await del('DELETE FROM co_po_map WHERE institution_id = ANY($1)');
  await del('DELETE FROM program_outcome WHERE institution_id = ANY($1)');
  await del('DELETE FROM course_statement WHERE institution_id = ANY($1)');
  await del('DELETE FROM learning_outcome WHERE institution_id = ANY($1)');
  await del('DELETE FROM course_outcome WHERE institution_id = ANY($1)');
  await del('DELETE FROM syllabus_edit_access WHERE institution_id = ANY($1)');
  await del('DELETE FROM syllabus_topic WHERE institution_id = ANY($1)');
  await del('DELETE FROM syllabus_unit WHERE institution_id = ANY($1)');
  await del('DELETE FROM offering_batch_member WHERE institution_id = ANY($1)');
  await del('DELETE FROM offering_batch WHERE institution_id = ANY($1)');
  await del('DELETE FROM course_registration WHERE institution_id = ANY($1)');
  await del('DELETE FROM student_enrollment WHERE institution_id = ANY($1)');
  await del('DELETE FROM offering_faculty WHERE institution_id = ANY($1)');
  await del('DELETE FROM course_offering WHERE institution_id = ANY($1)');
  await del('DELETE FROM curriculum_course WHERE institution_id = ANY($1)');
  await del('DELETE FROM course_group_item WHERE institution_id = ANY($1)');
  await del('DELETE FROM course_group WHERE institution_id = ANY($1)');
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

describe('Prompt 21: Academic planning and attendance (academic_planning) Module Suite', () => {
  let app: INestApplication;

  let collegeAId: string;
  let collegeBId: string;

  let ayAId: string;
  let deptAId: string;
  let progAId: string;
  let po1AId: string;
  let po2AId: string;
  let termAId: string;
  let sectionAId: string;
  let courseA1Id: string;
  let courseA2Id: string;
  let offeringA1Id: string;
  let offeringA2Id: string;

  let fac1AId: string;
  let fac1PersonAId: string;
  let fac2AId: string;
  let stu1AId: string; // Student with approved leave
  let stu1PersonAId: string;
  let stu2AId: string; // Genuinely absent student with guardian
  let stu2PersonAId: string;
  let stu3AId: string; // Present student for biometric sync
  let stu3PersonAId: string;
  let parent1PersonAId: string;
  let parent2PersonAId: string;

  let adminAToken: string;
  let faculty1AToken: string;
  let faculty2AToken: string;
  let student1AToken: string;
  let parent1AToken: string;
  let restrictedAToken: string;
  let adminBToken: string;

  // College B fixture IDs for two-college RLS isolation checks
  const createdB: Record<string, string> = {};
  const createdA: Record<string, string> = {};

  const recentDateIso = nonSundayDateIso(0);
  const leaveSessionDateIso = nonSundayDateIso(-2);
  const oldSessionDateIso = nonSundayDateIso(-12);
  const transferSessionDateIso = nonSundayDateIso(2);
  const bioSessionDateIso = nonSundayDateIso(3);

  const asA = (req: request.Test, token = adminAToken) =>
    req.set('Host', HOST_A).set('Authorization', `Bearer ${token}`);
  const asB = (req: request.Test, token = adminBToken) =>
    req.set('Host', HOST_B).set('Authorization', `Bearer ${token}`);

  beforeAll(async () => {
    const pwHash = await bcrypt.hash('Password@123', 10);
    let adminAUserId = '';
    let fac1AUserId = '';
    let fac2AUserId = '';
    let stu1AUserId = '';
    let parent1AUserId = '';
    let restrictedAUserId = '';
    let adminBUserId = '';

    await withPlatformTransaction(async ({ query }) => {
      await cleanupApColleges(query);

      // ----------------- COLLEGE A (starts with academic_planning OFF by default) -----------------
      const instA = await query(
        `INSERT INTO institution (code, name, type, status)
         VALUES ('test_ap_a', 'Academic Planning Autonomous College A', 'autonomous_college', 'active')
         RETURNING id`
      );
      collegeAId = String(instA.rows[0].id);

      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeAId,
        HOST_A,
      ]);

      // Dependencies enabled; academic_planning stays OFF initially to test MODULE_DISABLED
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'course_management', true), ($1, 'syllabus', true), ($1, 'timetable', true)`,
        [collegeAId]
      );

      await query(
        `INSERT INTO institution_profile (institution_id, short_name, institute_code, email)
         VALUES ($1, 'APACA', 'AISHE-C-91001', 'info@academic-planning-a.test')`,
        [collegeAId]
      );

      const ayA = await query(
        `INSERT INTO academic_year (institution_id, label, starts_on, ends_on, is_current)
         VALUES ($1, '2026-27', '2026-01-01', '2027-12-31', true) RETURNING id`,
        [collegeAId]
      );
      ayAId = String(ayA.rows[0].id);

      const tA = await query(
        `INSERT INTO term (institution_id, academic_year_id, name, seq, starts_on, ends_on)
         VALUES ($1, $2, 'Semester 1', 1, '2026-01-01', '2027-12-31') RETURNING id`,
        [collegeAId, ayAId]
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

      const po1 = await query(
        `INSERT INTO program_outcome (institution_id, program_id, code, kind, statement)
         VALUES ($1, $2, 'PO1', 'PO', 'Engineering knowledge and algorithmic reasoning.') RETURNING id`,
        [collegeAId, progAId]
      );
      po1AId = String(po1.rows[0].id);

      const po2 = await query(
        `INSERT INTO program_outcome (institution_id, program_id, code, kind, statement)
         VALUES ($1, $2, 'PO2', 'PO', 'Problem analysis and formal verification.') RETURNING id`,
        [collegeAId, progAId]
      );
      po2AId = String(po2.rows[0].id);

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
      sectionAId = String(secA.rows[0].id);

      // Courses & Offerings
      const cA1 = await query(
        `INSERT INTO course (institution_id, department_id, code, title, course_type, course_kind, credits, is_elective, is_experiential)
         VALUES ($1, $2, 'CSE-101', 'Data Structures & Algorithms', 'theory', 'theory', 4.0, false, false) RETURNING id`,
        [collegeAId, deptAId]
      );
      courseA1Id = String(cA1.rows[0].id);

      const cA2 = await query(
        `INSERT INTO course (institution_id, department_id, code, title, course_type, course_kind, credits, is_elective, is_experiential)
         VALUES ($1, $2, 'CSE-301E', 'Cloud Native Engineering Elective', 'elective', 'theory', 3.5, true, true) RETURNING id`,
        [collegeAId, deptAId]
      );
      courseA2Id = String(cA2.rows[0].id);

      await query(
        `INSERT INTO curriculum_course (institution_id, program_id, course_id, term_no, is_elective)
         VALUES ($1, $2, $3, 1, false), ($1, $2, $4, 5, true)`,
        [collegeAId, progAId, courseA1Id, courseA2Id]
      );

      const offA1 = await query(
        `INSERT INTO course_offering (institution_id, course_id, term_id, section_id, status)
         VALUES ($1, $2, $3, $4, 'running') RETURNING id`,
        [collegeAId, courseA1Id, termAId, sectionAId]
      );
      offeringA1Id = String(offA1.rows[0].id);

      const offA2 = await query(
        `INSERT INTO course_offering (institution_id, course_id, term_id, section_id, status)
         VALUES ($1, $2, $3, $4, 'running') RETURNING id`,
        [collegeAId, courseA2Id, termAId, sectionAId]
      );
      offeringA2Id = String(offA2.rows[0].id);

      // People, Employees, Students, Guardians & Users in College A
      const pAdmin = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Rajesh', 'Planner', 'admin@ap-a.test') RETURNING id`,
        [collegeAId]
      );
      const pFac1 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Aarav', 'Sharma', 'fac1@ap-a.test') RETURNING id`,
        [collegeAId]
      );
      fac1PersonAId = String(pFac1.rows[0].id);

      const pFac2 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Meera', 'Krishnan', 'fac2@ap-a.test') RETURNING id`,
        [collegeAId]
      );

      const pStu1 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email, phone, extra)
         VALUES ($1, 'Rohan', 'Deshmukh', 'stu1@ap-a.test', '+919800000001', '{"middle_name":"Vikas"}'::jsonb) RETURNING id`,
        [collegeAId]
      );
      stu1PersonAId = String(pStu1.rows[0].id);

      const pStu2 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email, phone, extra)
         VALUES ($1, 'Ananya', 'Patil', 'stu2@ap-a.test', '+919800000002', '{"middle_name":"Suresh"}'::jsonb) RETURNING id`,
        [collegeAId]
      );
      stu2PersonAId = String(pStu2.rows[0].id);

      const pStu3 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email, phone)
         VALUES ($1, 'Vikram', 'Joshi', 'stu3@ap-a.test', '+919800000003') RETURNING id`,
        [collegeAId]
      );
      stu3PersonAId = String(pStu3.rows[0].id);

      const pPar1 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email, phone)
         VALUES ($1, 'Vikas', 'Deshmukh', 'parent1@ap-a.test', '+919800000011') RETURNING id`,
        [collegeAId]
      );
      parent1PersonAId = String(pPar1.rows[0].id);

      const pPar2 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email, phone)
         VALUES ($1, 'Suresh', 'Patil', 'parent2@ap-a.test', '+919800000012') RETURNING id`,
        [collegeAId]
      );
      parent2PersonAId = String(pPar2.rows[0].id);

      const pRest = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Library', 'Clerk', 'clerk@ap-a.test') RETURNING id`,
        [collegeAId]
      );

      await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type)
         VALUES ($1, $2, 'ADM-AP-01', $3, 'Dean Academics', 'teaching')`,
        [collegeAId, pAdmin.rows[0].id, deptAId]
      );
      const eFac1 = await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type)
         VALUES ($1, $2, 'FAC-AP-01', $3, 'Professor', 'teaching') RETURNING id`,
        [collegeAId, fac1PersonAId, deptAId]
      );
      fac1AId = String(eFac1.rows[0].id);

      const eFac2 = await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type)
         VALUES ($1, $2, 'FAC-AP-02', $3, 'Associate Professor', 'teaching') RETURNING id`,
        [collegeAId, pFac2.rows[0].id, deptAId]
      );
      fac2AId = String(eFac2.rows[0].id);

      await query(
        `INSERT INTO offering_faculty (institution_id, offering_id, employee_id, role, from_date)
         VALUES ($1, $2, $3, 'primary', '2026-01-01'), ($1, $4, $5, 'primary', '2026-01-01')`,
        [collegeAId, offeringA1Id, fac1AId, offeringA2Id, fac2AId]
      );

      const st1 = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, roll_no, erp_id, prn, status)
         VALUES ($1, $2, 'ADM-AP-001', 'CSE-01', 'ERP-AP-001', 'PRN20260001', 'active') RETURNING id`,
        [collegeAId, stu1PersonAId]
      );
      stu1AId = String(st1.rows[0].id);

      const st2 = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, roll_no, erp_id, prn, status)
         VALUES ($1, $2, 'ADM-AP-002', 'CSE-02', 'ERP-AP-002', 'PRN20260002', 'active') RETURNING id`,
        [collegeAId, stu2PersonAId]
      );
      stu2AId = String(st2.rows[0].id);

      const st3 = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, roll_no, erp_id, prn, status)
         VALUES ($1, $2, 'ADM-AP-003', 'CSE-03', 'ERP-AP-003', 'PRN20260003', 'active') RETURNING id`,
        [collegeAId, stu3PersonAId]
      );
      stu3AId = String(st3.rows[0].id);

      for (const sid of [stu1AId, stu2AId, stu3AId]) {
        await query(
          `INSERT INTO course_registration (institution_id, student_id, offering_id, attempt_type)
           VALUES ($1, $2, $3, 'regular')`,
          [collegeAId, sid, offeringA1Id]
        );
        await query(
          `INSERT INTO student_enrollment (institution_id, student_id, section_id, roll_no, status)
           VALUES ($1, $2, $3, $4, 'active')`,
          [collegeAId, sid, sectionAId, `R-${sid}`]
        );
      }

      // Guardians linking parent1 -> stu1 and parent2 -> stu2
      await query(
        `INSERT INTO guardian (institution_id, person_id, student_id, relation)
         VALUES ($1, $2, $3, 'father'), ($1, $4, $5, 'father')`,
        [collegeAId, parent1PersonAId, stu1AId, parent2PersonAId, stu2AId]
      );

      // Users & Roles in College A
      const uAdmin = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin_ap_a', $3, 'active') RETURNING id`,
        [collegeAId, pAdmin.rows[0].id, pwHash]
      );
      adminAUserId = String(uAdmin.rows[0].id);

      const uFac1 = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'fac1_ap_a', $3, 'active') RETURNING id`,
        [collegeAId, fac1PersonAId, pwHash]
      );
      fac1AUserId = String(uFac1.rows[0].id);

      const uFac2 = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'fac2_ap_a', $3, 'active') RETURNING id`,
        [collegeAId, pFac2.rows[0].id, pwHash]
      );
      fac2AUserId = String(uFac2.rows[0].id);

      const uStu1 = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'stu1_ap_a', $3, 'active') RETURNING id`,
        [collegeAId, stu1PersonAId, pwHash]
      );
      stu1AUserId = String(uStu1.rows[0].id);

      const uPar1 = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'par1_ap_a', $3, 'active') RETURNING id`,
        [collegeAId, parent1PersonAId, pwHash]
      );
      parent1AUserId = String(uPar1.rows[0].id);

      const uPar2 = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'par2_ap_a', $3, 'active') RETURNING id`,
        [collegeAId, parent2PersonAId, pwHash]
      );

      const uRest = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'clerk_ap_a', $3, 'active') RETURNING id`,
        [collegeAId, pRest.rows[0].id, pwHash]
      );
      restrictedAUserId = String(uRest.rows[0].id);

      const rAdmin = await query(
        `INSERT INTO role (institution_id, code, name)
         VALUES ($1, 'college_admin', 'College admin') RETURNING id`,
        [collegeAId]
      );
      const rFac = await query(
        `INSERT INTO role (institution_id, code, name)
         VALUES ($1, 'faculty', 'Faculty') RETURNING id`,
        [collegeAId]
      );
      const rStu = await query(
        `INSERT INTO role (institution_id, code, name)
         VALUES ($1, 'student', 'Student') RETURNING id`,
        [collegeAId]
      );
      const rPar = await query(
        `INSERT INTO role (institution_id, code, name)
         VALUES ($1, 'parent', 'Parent') RETURNING id`,
        [collegeAId]
      );
      const rRest = await query(
        `INSERT INTO role (institution_id, code, name)
         VALUES ($1, 'clerk', 'Clerk') RETURNING id`,
        [collegeAId]
      );

      await query(
        `INSERT INTO user_role (institution_id, user_id, role_id)
         VALUES ($1, $2, $3), ($1, $4, $5), ($1, $6, $5), ($1, $7, $8), ($1, $9, $10), ($1, $11, $10), ($1, $12, $13)`,
        [
          collegeAId,
          adminAUserId,
          rAdmin.rows[0].id,
          fac1AUserId,
          rFac.rows[0].id,
          fac2AUserId,
          stu1AUserId,
          rStu.rows[0].id,
          parent1AUserId,
          rPar.rows[0].id,
          uPar2.rows[0].id,
          restrictedAUserId,
          rRest.rows[0].id,
        ]
      );

      // Grant all academic_planning.* permissions to college_admin
      await query(
        `INSERT INTO role_permission (institution_id, role_id, permission_id)
         SELECT $1, $2, id FROM permission WHERE code LIKE 'academic_planning.%'`,
        [collegeAId, rAdmin.rows[0].id]
      );

      // Faculty gets all academic_planning.* EXCEPT settings.configure
      await query(
        `INSERT INTO role_permission (institution_id, role_id, permission_id)
         SELECT $1, $2, id FROM permission
         WHERE code LIKE 'academic_planning.%'
           AND code <> 'academic_planning.settings.configure'`,
        [collegeAId, rFac.rows[0].id]
      );

      // Student & Parent get view + leave create + poll vote
      for (const lrId of [rStu.rows[0].id, rPar.rows[0].id]) {
        await query(
          `INSERT INTO role_permission (institution_id, role_id, permission_id)
           SELECT $1, $2, id FROM permission
           WHERE code LIKE 'academic_planning.%.view'
              OR code IN (
                'academic_planning.student_leave.create',
                'academic_planning.student_poll_response.create'
              )`,
          [collegeAId, lrId]
        );
      }

      // ----------------- COLLEGE B (enabled, populated across every module-owned table for RLS checks) -----------------
      const instB = await query(
        `INSERT INTO institution (code, name, type, status)
         VALUES ('test_ap_b', 'Academic Planning Affiliated College B', 'affiliated_college', 'active')
         RETURNING id`
      );
      collegeBId = String(instB.rows[0].id);

      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeBId,
        HOST_B,
      ]);
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'course_management', true), ($1, 'syllabus', true), ($1, 'timetable', true), ($1, 'academic_planning', true)`,
        [collegeBId]
      );

      const ayB = await query(
        `INSERT INTO academic_year (institution_id, label, starts_on, ends_on, is_current)
         VALUES ($1, '2026-27', '2026-01-01', '2027-12-31', true) RETURNING id`,
        [collegeBId]
      );
      const tB = await query(
        `INSERT INTO term (institution_id, academic_year_id, name, seq, starts_on, ends_on)
         VALUES ($1, $2, 'Semester 1', 1, '2026-01-01', '2027-12-31') RETURNING id`,
        [collegeBId, ayB.rows[0].id]
      );
      const dB = await query(
        `INSERT INTO department (institution_id, code, name)
         VALUES ($1, 'IT', 'Information Technology') RETURNING id`,
        [collegeBId]
      );
      const progB = await query(
        `INSERT INTO program (institution_id, department_id, code, name, level, duration_terms, sanctioned_intake, is_active)
         VALUES ($1, $2, 'BSC-IT', 'B.Sc Information Technology', 'ug', 6, 60, true) RETURNING id`,
        [collegeBId, dB.rows[0].id]
      );
      const poB = await query(
        `INSERT INTO program_outcome (institution_id, program_id, code, kind, statement)
         VALUES ($1, $2, 'PO1', 'PO', 'College B PO1') RETURNING id`,
        [collegeBId, progB.rows[0].id]
      );
      const cB = await query(
        `INSERT INTO course (institution_id, department_id, code, title, course_type, course_kind, credits)
         VALUES ($1, $2, 'IT-101', 'College B Programming', 'theory', 'theory', 4.0) RETURNING id`,
        [collegeBId, dB.rows[0].id]
      );
      createdB.courseId = String(cB.rows[0].id);

      const offB = await query(
        `INSERT INTO course_offering (institution_id, course_id, term_id, status)
         VALUES ($1, $2, $3, 'running') RETURNING id`,
        [collegeBId, cB.rows[0].id, tB.rows[0].id]
      );
      createdB.offeringId = String(offB.rows[0].id);

      const pAdminB = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Sneha', 'Principal', 'admin@ap-b.test') RETURNING id`,
        [collegeBId]
      );
      const pFacB2 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Kiran', 'Rao', 'fac2@ap-b.test') RETURNING id`,
        [collegeBId]
      );
      const pStuB = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Neha', 'Kulkarni', 'stu@ap-b.test') RETURNING id`,
        [collegeBId]
      );

      const eB1 = await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type)
         VALUES ($1, $2, 'FAC-B-01', $3, 'Professor', 'teaching') RETURNING id`,
        [collegeBId, pAdminB.rows[0].id, dB.rows[0].id]
      );
      const eB2 = await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type)
         VALUES ($1, $2, 'FAC-B-02', $3, 'Assistant Professor', 'teaching') RETURNING id`,
        [collegeBId, pFacB2.rows[0].id, dB.rows[0].id]
      );
      const stB = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, prn, status)
         VALUES ($1, $2, 'ADM-B-01', 'PRNB0001', 'active') RETURNING id`,
        [collegeBId, pStuB.rows[0].id]
      );
      createdB.studentId = String(stB.rows[0].id);

      await query(
        `INSERT INTO course_registration (institution_id, student_id, offering_id, attempt_type)
         VALUES ($1, $2, $3, 'regular')`,
        [collegeBId, stB.rows[0].id, createdB.offeringId]
      );
      await query(
        `INSERT INTO offering_faculty (institution_id, offering_id, employee_id, role, from_date)
         VALUES ($1, $2, $3, 'primary', '2026-01-01')`,
        [collegeBId, createdB.offeringId, eB1.rows[0].id]
      );

      const uAdminB = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin_ap_b', $3, 'active') RETURNING id`,
        [collegeBId, pAdminB.rows[0].id, pwHash]
      );
      adminBUserId = String(uAdminB.rows[0].id);

      const rAdminB = await query(
        `INSERT INTO role (institution_id, code, name)
         VALUES ($1, 'college_admin', 'College admin') RETURNING id`,
        [collegeBId]
      );
      await query(`INSERT INTO user_role (institution_id, user_id, role_id) VALUES ($1, $2, $3)`, [
        collegeBId,
        adminBUserId,
        rAdminB.rows[0].id,
      ]);
      await query(
        `INSERT INTO role_permission (institution_id, role_id, permission_id)
         SELECT $1, $2, id FROM permission WHERE code LIKE 'academic_planning.%'`,
        [collegeBId, rAdminB.rows[0].id]
      );

      // Populate every module-owned table in College B so RLS isolation tests every single table!
      const uB = await query(
        `INSERT INTO syllabus_unit (institution_id, course_id, seq, title, planned_hours)
         VALUES ($1, $2, 1, 'College B Unit 1', 10.0) RETURNING id`,
        [collegeBId, createdB.courseId]
      );
      createdB.unitId = String(uB.rows[0].id);

      const tpB = await query(
        `INSERT INTO syllabus_topic (institution_id, unit_id, seq, title, planned_hours)
         VALUES ($1, $2, 1, 'College B Secret Topic', 3.0) RETURNING id`,
        [collegeBId, createdB.unitId]
      );
      createdB.topicId = String(tpB.rows[0].id);

      await query(
        `INSERT INTO syllabus_edit_access (institution_id, offering_id, is_open) VALUES ($1, $2, true)`,
        [collegeBId, createdB.offeringId]
      );

      const coB = await query(
        `INSERT INTO course_outcome (institution_id, course_id, code, statement, bloom_level)
         VALUES ($1, $2, 'CO1', 'College B CO1', 4) RETURNING id`,
        [collegeBId, createdB.courseId]
      );
      createdB.coId = String(coB.rows[0].id);

      await query(
        `INSERT INTO co_po_map (institution_id, co_id, po_id, strength, justification, is_published)
         VALUES ($1, $2, $3, 3, 'College B CO-PO', true)`,
        [collegeBId, createdB.coId, poB.rows[0].id]
      );

      const loB = await query(
        `INSERT INTO learning_outcome (institution_id, course_id, unit_id, code, statement, seq)
         VALUES ($1, $2, $3, 'LO1', 'College B LO1', 1) RETURNING id`,
        [collegeBId, createdB.courseId, createdB.unitId]
      );
      createdB.loId = String(loB.rows[0].id);

      const csB = await query(
        `INSERT INTO course_statement (institution_id, course_id, kind, code, statement, seq)
         VALUES ($1, $2, 'course_objective', 'OBJ-B1', 'College B Objective', 1) RETURNING id`,
        [collegeBId, createdB.courseId]
      );
      createdB.statementId = String(csB.rows[0].id);

      const obB = await query(
        `INSERT INTO offering_batch (institution_id, offering_id, name, employee_id)
         VALUES ($1, $2, 'College B Batch 1', $3) RETURNING id`,
        [collegeBId, createdB.offeringId, eB1.rows[0].id]
      );
      createdB.batchId = String(obB.rows[0].id);

      const sessB = await query(
        `INSERT INTO class_session (institution_id, offering_id, employee_id, owner_employee_id, session_type, kind, held_on, starts_at, ends_at, status)
         VALUES ($1, $2, $3, $3, 'lecture', 'lecture', $4::date, '09:00', '10:00', 'scheduled') RETURNING id`,
        [collegeBId, createdB.offeringId, eB1.rows[0].id, recentDateIso]
      );
      createdB.sessionId = String(sessB.rows[0].id);

      await query(`INSERT INTO session_topic (institution_id, session_id, topic_id) VALUES ($1, $2, $3)`, [
        collegeBId,
        createdB.sessionId,
        createdB.topicId,
      ]);

      await query(
        `INSERT INTO session_material (institution_id, session_id, title, url, uploaded_by)
         VALUES ($1, $2, 'College B Handout', 'https://ap-b.test/h.pdf', $3)`,
        [collegeBId, createdB.sessionId, adminBUserId]
      );

      await query(
        `INSERT INTO attendance_record (institution_id, session_id, student_id, status)
         VALUES ($1, $2, $3, 'P')`,
        [collegeBId, createdB.sessionId, createdB.studentId]
      );

      const trB = await query(
        `INSERT INTO session_transfer_request (institution_id, session_id, from_employee_id, to_employee_id, reason, status)
         VALUES ($1, $2, $3, $4, 'College B transfer', 'pending') RETURNING id`,
        [collegeBId, createdB.sessionId, eB1.rows[0].id, eB2.rows[0].id]
      );
      createdB.transferId = String(trB.rows[0].id);

      const calB = await query(
        `INSERT INTO academic_calendar_event (institution_id, academic_year_id, title, kind, starts_on, ends_on, is_active, created_by)
         VALUES ($1, $2, 'College B Secret Event', 'event', '2026-09-10', '2026-09-11', true, $3) RETURNING id`,
        [collegeBId, ayB.rows[0].id, adminBUserId]
      );
      createdB.calendarId = String(calB.rows[0].id);

      const lvB = await query(
        `INSERT INTO student_leave (institution_id, student_id, from_date, to_date, reason, status, source)
         VALUES ($1, $2, '2026-09-12', '2026-09-13', 'College B leave', 'pending', 'admin') RETURNING id`,
        [collegeBId, createdB.studentId]
      );
      createdB.leaveId = String(lvB.rows[0].id);

      const pollB = await query(
        `INSERT INTO student_poll (institution_id, offering_id, session_id, question, options, created_by)
         VALUES ($1, $2, $3, 'College B Poll?', '["Yes","No"]'::jsonb, $4) RETURNING id`,
        [collegeBId, createdB.offeringId, createdB.sessionId, eB1.rows[0].id]
      );
      createdB.pollId = String(pollB.rows[0].id);

      await query(
        `INSERT INTO student_poll_response (institution_id, poll_id, student_id, choice)
         VALUES ($1, $2, $3, '"Yes"'::jsonb)`,
        [collegeBId, createdB.pollId, createdB.studentId]
      );

      await query(
        `INSERT INTO academic_rule (institution_id, program_id, rule_code, is_enabled, value)
         VALUES ($1, NULL, 'attendance_edit_window_hours', false, '{"hours": 48}'::jsonb)`,
        [collegeBId]
      );

      const nrB = await query(
        `INSERT INTO attendance_notification_rule (institution_id, trigger, threshold_pct, recipients, is_active)
         VALUES ($1, 'below_threshold', 75.00, ARRAY['student','parent'], true) RETURNING id`,
        [collegeBId]
      );
      createdB.notifRuleId = String(nrB.rows[0].id);

      const bdB = await query(
        `INSERT INTO biometric_device (institution_id, serial_no, location_label, purpose)
         VALUES ($1, 'BIO-TEST-AP-B-01', 'College B Gate', 'student') RETURNING id`,
        [collegeBId]
      );
      await query(
        `INSERT INTO biometric_user_map (institution_id, person_id, device_id, device_user_id, context)
         VALUES ($1, $2, $3, 'STU-B-ALPHA01', 'academic')`,
        [collegeBId, pStuB.rows[0].id, bdB.rows[0].id]
      );
      await query(
        `INSERT INTO biometric_punch (institution_id, device_id, person_id, punched_at, processed)
         VALUES ($1, $2, $3, now(), true)`,
        [collegeBId, bdB.rows[0].id, pStuB.rows[0].id]
      );
    });

    const allApPerms = await withPlatformTransaction(async ({ query }) => {
      const r = await query(`SELECT code FROM permission WHERE code LIKE 'academic_planning.%'`);
      return r.rows.map((x: any) => x.code as string);
    });
    const facultyPerms = allApPerms.filter((c) => c !== 'academic_planning.settings.configure');
    const learnerPerms = allApPerms.filter(
      (c) =>
        c.endsWith('.view') ||
        c === 'academic_planning.student_leave.create' ||
        c === 'academic_planning.student_poll_response.create'
    );

    const sign = (userId: string, institutionId: string, roles: string[], permissions: string[]) =>
      jwt.sign({ userId, institutionId, roles, permissions }, JWT_SECRET, { expiresIn: '1h' });

    adminAToken = sign(adminAUserId, collegeAId, ['College admin'], allApPerms);
    faculty1AToken = sign(fac1AUserId, collegeAId, ['Faculty'], facultyPerms);
    faculty2AToken = sign(fac2AUserId, collegeAId, ['Faculty'], facultyPerms);
    student1AToken = sign(stu1AUserId, collegeAId, ['Student'], learnerPerms);
    parent1AToken = sign(parent1AUserId, collegeAId, ['Parent'], learnerPerms);
    restrictedAToken = sign(restrictedAUserId, collegeAId, ['Clerk'], [
      'institute_settings.institution_profile.view',
    ]);
    adminBToken = sign(adminBUserId, collegeBId, ['College admin'], allApPerms);

    app = await NestFactory.create(AppModule, { logger: false });
    app.setGlobalPrefix('api/v1');
    app.use(cookieParser());
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  }, 60000);

  afterAll(async () => {
    if (app) await app.close();
    await withPlatformTransaction(async ({ query }) => {
      await cleanupApColleges(query);
    });
    await closePools();
  });

  // =========================================================================
  // 1. MODULE SWITCH & NAVIGATION GATING
  // =========================================================================

  it('1. hides academic_planning from navigation and returns 403 MODULE_DISABLED when off, then activates cleanly', async () => {
    const navOff = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    expect(navOff.status).toBe(200);
    const codesOff = (navOff.body.suites || []).flatMap((s: any) => s.modules.map((m: any) => m.code));
    expect(codesOff).not.toContain('academic_planning');

    const blocked = await asA(request(app.getHttpServer()).get(`${BASE}/overview`));
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe('MODULE_DISABLED');

    await withPlatformTransaction(async ({ query }) => {
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'academic_planning', true)
         ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
        [collegeAId]
      );
    });

    const navOn = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    expect(navOn.status).toBe(200);
    const codesOn = (navOn.body.suites || []).flatMap((s: any) => s.modules.map((m: any) => m.code));
    expect(codesOn).toContain('academic_planning');

    const overviewOk = await asA(request(app.getHttpServer()).get(`${BASE}/overview`));
    expect(overviewOk.status).toBe(200);
    expect(overviewOk.body.kpis).toBeDefined();
  });

  // =========================================================================
  // 2. ROLE PERMISSIONS PER PERSONA
  // =========================================================================

  it('2. enforces granular permissions across College Admin, Faculty, Student, Parent, and Restricted roles', async () => {
    // Restricted user with no academic_planning.* permissions gets 403 MODULE_ACCESS_DENIED / PERMISSION_DENIED
    const clerkRes = await asA(request(app.getHttpServer()).get(`${BASE}/overview`), restrictedAToken);
    expect(clerkRes.status).toBe(403);
    expect(['MODULE_ACCESS_DENIED', 'PERMISSION_DENIED']).toContain(clerkRes.body.code);

    // Faculty can view overview & faculty portal, but cannot configure rules (403)
    const facPortal = await asA(request(app.getHttpServer()).get(`${BASE}/faculty/portal`), faculty1AToken);
    expect(facPortal.status).toBe(200);
    expect(Array.isArray(facPortal.body.assigned_courses)).toBe(true);

    const facRuleDenied = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/settings/rules`)
        .send({ rule_code: 'attendance_edit_window_hours', is_enabled: true, value: { hours: 24 } }),
      faculty1AToken
    );
    expect(facRuleDenied.status).toBe(403);
    expect(facRuleDenied.body.code).toBe('PERMISSION_DENIED');

    // Student can view student portal, cannot create sessions (403)
    const stuPortal = await asA(request(app.getHttpServer()).get(`${BASE}/student/portal`), student1AToken);
    expect(stuPortal.status).toBe(200);
    expect(stuPortal.body.student_id).toBe(stu1AId);

    const stuSessionDenied = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/sessions`)
        .send({ offering_id: offeringA1Id, held_on: recentDateIso, starts_at: '09:00', ends_at: '10:00' }),
      student1AToken
    );
    expect(stuSessionDenied.status).toBe(403);
    expect(stuSessionDenied.body.code).toBe('PERMISSION_DENIED');

    // Parent linked via guardian table views ward attendance portal
    const parPortal = await asA(request(app.getHttpServer()).get(`${BASE}/parent/portal`), parent1AToken);
    expect(parPortal.status).toBe(200);
    expect(parPortal.body.ward_student_id).toBe(stu1AId);
  });

  // =========================================================================
  // 3. BUSINESS RULE 1: ATTENDANCE EDIT WINDOW ENFORCEMENT
  // =========================================================================

  it('3. Business Rule 1: allows editing attendance inside the academic_rule window and rejects edits outside it', async () => {
    // Create one recent session (inside 48h window) and one historical session (12 days ago, outside 48h window)
    const recentSess = await asA(
      request(app.getHttpServer()).post(`${BASE}/sessions`).send({
        offering_id: offeringA1Id,
        employee_id: fac1AId,
        session_type: 'lecture',
        kind: 'lecture',
        held_on: recentDateIso,
        starts_at: '09:00',
        ends_at: '10:00',
        room: 'LH-101',
      })
    );
    expect(recentSess.status).toBe(201);
    createdA.recentSessionId = recentSess.body.id;

    const oldSess = await asA(
      request(app.getHttpServer()).post(`${BASE}/sessions`).send({
        offering_id: offeringA1Id,
        employee_id: fac1AId,
        session_type: 'lecture',
        kind: 'lecture',
        held_on: oldSessionDateIso,
        starts_at: '09:00',
        ends_at: '10:00',
        room: 'LH-101',
      })
    );
    expect(oldSess.status).toBe(201);
    createdA.oldSessionId = oldSess.body.id;

    // Enable 48-hour attendance edit window in academic_rule
    const ruleOn = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/settings/rules`)
        .send({ rule_code: 'attendance_edit_window_hours', is_enabled: true, value: { hours: 48 } })
    );
    expect(ruleOn.status).toBe(201);
    expect(ruleOn.body.is_enabled).toBe(true);

    // Marking attendance on today/recent session (including V3 bulk comma-separated absent IDs) succeeds!
    const okMark = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/sessions/${createdA.recentSessionId}/attendance`)
        .send({
          absent_identifiers_csv: 'CSE-02',
          default_status: 'P',
          mark_session_complete: true,
        }),
      faculty1AToken
    );
    expect(okMark.status).toBe(201);
    expect(okMark.body.saved_count).toBe(3);

    // Marking attendance on 12-day-old session fails with 403 ATTENDANCE_EDIT_WINDOW_EXPIRED
    const expiredHours = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/sessions/${createdA.oldSessionId}/attendance`)
        .send({
          records: [{ student_id: stu1AId, status: 'P' }],
        }),
      faculty1AToken
    );
    expect(expiredHours.status).toBe(403);
    expect(expiredHours.body.code).toBe('ATTENDANCE_EDIT_WINDOW_EXPIRED');

    // Also verify backdated_attendance_days rule enforcement
    await asA(
      request(app.getHttpServer())
        .post(`${BASE}/settings/rules`)
        .send({ rule_code: 'attendance_edit_window_hours', is_enabled: false, value: { hours: 48 } })
    );
    await asA(
      request(app.getHttpServer())
        .post(`${BASE}/settings/rules`)
        .send({ rule_code: 'backdated_attendance_days', is_enabled: true, value: { days: 3 } })
    );

    const expiredDays = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/sessions/${createdA.oldSessionId}/attendance`)
        .send({
          records: [{ student_id: stu1AId, status: 'P' }],
        }),
      faculty1AToken
    );
    expect(expiredDays.status).toBe(403);
    expect(expiredDays.body.code).toBe('ATTENDANCE_EDIT_WINDOW_EXPIRED');

    // Disable window rules so subsequent backdated leave & report tests can mark historical dates freely
    await asA(
      request(app.getHttpServer())
        .post(`${BASE}/settings/rules`)
        .send({ rule_code: 'backdated_attendance_days', is_enabled: false, value: { days: 30 } })
    );
  });

  // =========================================================================
  // 4. BUSINESS RULE 2: APPROVED STUDENT LEAVE SHOWS AS LEAVE, NEVER ABSENT
  // =========================================================================

  it('4. Business Rule 2: displays approved student_leave as Leave (L), never Absent (A), across every attendance report and portal', async () => {
    // Create leave type in lookup_value
    const ltRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/settings/lookups`)
        .send({ list_code: 'student_leave_type', code: 'OD_SPORTS', label: 'Sports Representation Leave' })
    );
    expect(ltRes.status).toBe(201);

    // Create a session on leaveSessionDateIso and initially mark BOTH stu1 and stu2 Absent ('A'), stu3 Present ('P')
    const lvSess = await asA(
      request(app.getHttpServer()).post(`${BASE}/sessions`).send({
        offering_id: offeringA1Id,
        employee_id: fac1AId,
        session_type: 'lecture',
        kind: 'lecture',
        held_on: leaveSessionDateIso,
        starts_at: '10:00',
        ends_at: '11:00',
        room: 'LH-102',
      })
    );
    expect(lvSess.status).toBe(201);
    createdA.leaveSessionId = lvSess.body.id;

    const initMark = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/sessions/${createdA.leaveSessionId}/attendance`)
        .send({
          records: [
            { student_id: stu1AId, status: 'A' },
            { student_id: stu2AId, status: 'A' },
            { student_id: stu3AId, status: 'P' },
          ],
          mark_session_complete: true,
        })
    );
    expect(initMark.status).toBe(201);

    // Verify PRN search finds stu1
    const prnSearch = await asA(request(app.getHttpServer()).get(`${BASE}/students/search?q=PRN20260001`));
    expect(prnSearch.status).toBe(200);
    expect(prnSearch.body.data.some((s: any) => s.id === stu1AId)).toBe(true);

    // Student 1 requests leave covering leaveSessionDateIso -> Admin approves it
    const reqLeave = await asA(
      request(app.getHttpServer()).post(`${BASE}/student-leaves`).send({
        student_id: stu1AId,
        leave_type_id: ltRes.body.id,
        from_date: leaveSessionDateIso,
        to_date: leaveSessionDateIso,
        reason: 'Representing college at Inter-University Coding Championship',
        source: 'student_app',
      }),
      student1AToken
    );
    expect(reqLeave.status).toBe(201);
    expect(reqLeave.body.status).toBe('pending');
    createdA.studentLeaveId = reqLeave.body.id;

    const appLeave = await asA(
      request(app.getHttpServer()).post(`${BASE}/student-leaves/${createdA.studentLeaveId}/approve`)
    );
    expect(appLeave.status).toBe(201);
    expect(appLeave.body.status).toBe('approved');

    // 4a. Session Attendance Roster shows stu1 as 'L', stu2 as 'A', stu3 as 'P'
    const sessAtt = await asA(
      request(app.getHttpServer()).get(`${BASE}/sessions/${createdA.leaveSessionId}/attendance`)
    );
    expect(sessAtt.status).toBe(200);
    const s1Row = sessAtt.body.students.find((s: any) => s.student_id === stu1AId);
    const s2Row = sessAtt.body.students.find((s: any) => s.student_id === stu2AId);
    expect(s1Row.effective_status).toBe('L');
    expect(s2Row.effective_status).toBe('A');
    expect(sessAtt.body.summary.leave_count).toBe(1);
    expect(sessAtt.body.summary.absent_count).toBe(1);

    // 4b. Course Attendance Matrix (A/P & 0/1) shows 'L', never 'A', and 0 absent_sessions for stu1
    const matrixAp = await asA(
      request(app.getHttpServer()).get(`${BASE}/offerings/${offeringA1Id}/attendance-matrix?mode=ap`)
    );
    expect(matrixAp.status).toBe(200);
    const mStu1 = matrixAp.body.students.find((s: any) => s.student_id === stu1AId);
    expect(mStu1.absent_count).toBe(0);
    expect(mStu1.leave_count).toBeGreaterThanOrEqual(1);
    const leaveCell = mStu1.cells.find((c: any) => c.session_id === createdA.leaveSessionId);
    expect(leaveCell.ap_value).toBe('L');

    // 4c. Course Dashboard student summary shows absent_count === 0 & approved_leave_count >= 1 for stu1
    const dash = await asA(request(app.getHttpServer()).get(`${BASE}/offerings/${offeringA1Id}/dashboard`));
    expect(dash.status).toBe(200);
    const dStu1 = dash.body.students.find((s: any) => s.student_id === stu1AId);
    expect(dStu1.absent_count).toBe(0);
    expect(dStu1.approved_leave_count).toBeGreaterThanOrEqual(1);

    // 4d. Admin V3 Reports: semester_absent, master_attendance, month_wise_attendance
    const semAbs = await asA(request(app.getHttpServer()).get(`${BASE}/reports/semester_absent`));
    expect(semAbs.status).toBe(200);
    const saStu1 = semAbs.body.rows.find((r: any) => r.student_id === stu1AId);
    const saStu2 = semAbs.body.rows.find((r: any) => r.student_id === stu2AId);
    expect(saStu1.absent_sessions).toBe(0);
    expect(saStu1.approved_leave_sessions).toBeGreaterThanOrEqual(1);
    expect(saStu2.absent_sessions).toBeGreaterThanOrEqual(1);

    const masterAtt = await asA(request(app.getHttpServer()).get(`${BASE}/reports/master_attendance`));
    expect(masterAtt.status).toBe(200);
    const mCourse = masterAtt.body.rows.find((r: any) => r.course_code === 'CSE-101');
    expect(mCourse.leave_count).toBeGreaterThanOrEqual(1);

    // 4e. Student Web/App Portal & Parent App Portal show 'L' and 0 absences for stu1
    const stuPortal = await asA(request(app.getHttpServer()).get(`${BASE}/student/portal`), student1AToken);
    expect(stuPortal.status).toBe(200);
    expect(stuPortal.body.summary.absent_sessions).toBe(0);
    expect(stuPortal.body.summary.leave_sessions).toBeGreaterThanOrEqual(1);
    const streamItem = stuPortal.body.sessions_stream.find((s: any) => s.id === createdA.leaveSessionId);
    expect(streamItem.attendance_status).toBe('L');

    const parPortal = await asA(request(app.getHttpServer()).get(`${BASE}/parent/portal`), parent1AToken);
    expect(parPortal.status).toBe(200);
    expect(parPortal.body.attendance_summary.absent_sessions).toBe(0);
    expect(parPortal.body.attendance_summary.leave_sessions).toBeGreaterThanOrEqual(1);
  });

  // =========================================================================
  // 5. BUSINESS RULE 3: ABSENT & LOW-ATTENDANCE EMAILS FOLLOW NOTIFICATION RULE
  // =========================================================================

  it('5. Business Rule 3: dispatches absent and low-attendance emails & push alerts strictly per attendance_notification_rule', async () => {
    const ruleAbsent = await asA(
      request(app.getHttpServer()).post(`${BASE}/notification-rules`).send({
        trigger: 'absent_today',
        recipients: ['student', 'parent'],
        send_at: '17:30',
        is_active: true,
      })
    );
    expect(ruleAbsent.status).toBe(201);
    createdA.absentRuleId = ruleAbsent.body.id;

    const ruleLow = await asA(
      request(app.getHttpServer()).post(`${BASE}/notification-rules`).send({
        trigger: 'below_threshold',
        threshold_pct: 75.0,
        recipients: ['student', 'parent'],
        send_at: '18:00',
        is_active: true,
      })
    );
    expect(ruleLow.status).toBe(201);
    createdA.lowRuleId = ruleLow.body.id;

    // Dispatch absent_today for leaveSessionDateIso:
    // stu1 had approved leave ('L') -> MUST NOT receive absent_today alert!
    // stu2 was genuinely absent ('A') -> stu2 AND parent2 MUST receive Resend email!
    const dispAbsent = await asA(
      request(app.getHttpServer()).post(`${BASE}/notification-rules/dispatch`).send({
        trigger: 'absent_today',
        target_date: leaveSessionDateIso,
        offering_id: offeringA1Id,
        include_sms: true,
      })
    );
    expect(dispAbsent.status).toBe(201);
    expect(dispAbsent.body.emails_sent).toBe(2); // stu2 + parent2
    expect(dispAbsent.body.notified_student_ids).toEqual([stu2AId]);
    expect(dispAbsent.body.notified_student_ids).not.toContain(stu1AId);

    // Dispatch below_threshold (< 75%): stu2 has 0% (0/2 sessions) -> receives low-attendance emails + push
    const dispLow = await asA(
      request(app.getHttpServer()).post(`${BASE}/notification-rules/dispatch`).send({
        trigger: 'below_threshold',
        offering_id: offeringA1Id,
      })
    );
    expect(dispLow.status).toBe(201);
    expect(dispLow.body.emails_sent).toBeGreaterThanOrEqual(2);
    expect(dispLow.body.notified_student_ids).toContain(stu2AId);

    // Defaulter report reflects V3 email_history_count >= 2 for stu2
    const defRep = await asA(request(app.getHttpServer()).get(`${BASE}/reports/defaulters?threshold_pct=75`));
    expect(defRep.status).toBe(200);
    const defStu2 = defRep.body.rows.find((r: any) => r.student_id === stu2AId);
    expect(defStu2).toBeDefined();
    expect(defStu2.email_history_count).toBeGreaterThanOrEqual(2);

    // Deactivate both rules and confirm dispatch sends 0 emails
    await asA(
      request(app.getHttpServer())
        .put(`${BASE}/notification-rules/${createdA.absentRuleId}`)
        .send({ trigger: 'absent_today', recipients: ['student'], is_active: false })
    );
    await asA(
      request(app.getHttpServer())
        .put(`${BASE}/notification-rules/${createdA.lowRuleId}`)
        .send({ trigger: 'below_threshold', threshold_pct: 75, recipients: ['student'], is_active: false })
    );

    const dispDisabled = await asA(
      request(app.getHttpServer()).post(`${BASE}/notification-rules/dispatch`).send({
        target_date: leaveSessionDateIso,
        offering_id: offeringA1Id,
      })
    );
    expect(dispDisabled.status).toBe(201);
    expect(dispDisabled.body.emails_sent).toBe(0);
  });

  // =========================================================================
  // 6. BUSINESS RULE 4: ACCEPTING A TRANSFER MOVES owner_employee_id
  // =========================================================================

  it('6. Business Rule 4: moves owner_employee_id on class_session when a session transfer request is accepted', async () => {
    const sessRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/sessions`).send({
        offering_id: offeringA1Id,
        employee_id: fac1AId,
        session_type: 'tutorial',
        kind: 'tutorial',
        held_on: transferSessionDateIso,
        starts_at: '14:00',
        ends_at: '15:00',
        room: 'TR-104',
      }),
      faculty1AToken
    );
    expect(sessRes.status).toBe(201);
    expect(sessRes.body.owner_employee_id).toBe(fac1AId);
    const trSessionId = sessRes.body.id;

    // Faculty 1 raises transfer request to Faculty 2
    const createTr = await asA(
      request(app.getHttpServer()).post(`${BASE}/transfer-requests`).send({
        session_id: trSessionId,
        to_employee_ids: [fac2AId],
        reason: 'Attending University Academic Council meeting',
      }),
      faculty1AToken
    );
    expect(createTr.status).toBe(201);
    const trId = createTr.body.id;

    // Faculty 2 sees it in received requests and accepts it
    const rxList = await asA(
      request(app.getHttpServer()).get(`${BASE}/transfer-requests?box=received&status=pending`),
      faculty2AToken
    );
    expect(rxList.status).toBe(200);
    expect(rxList.body.data.some((r: any) => r.id === trId)).toBe(true);

    const acceptRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/transfer-requests/${trId}/accept`)
        .send({ remark: 'Happy to cover the tutorial session' }),
      faculty2AToken
    );
    expect(acceptRes.status).toBe(201);
    expect(acceptRes.body.status).toBe('accepted');
    expect(acceptRes.body.session_owner_employee_id).toBe(fac2AId);
    expect(acceptRes.body.session_employee_id).toBe(fac2AId);

    // Verify Session Owner column updated in sessions list & workload report
    const sessList = await asA(request(app.getHttpServer()).get(`${BASE}/sessions?offering_id=${offeringA1Id}`));
    expect(sessList.status).toBe(200);
    const movedSess = sessList.body.data.find((s: any) => s.id === trSessionId);
    expect(movedSess.owner_employee_id).toBe(fac2AId);
    expect(movedSess.session_owner_name).toContain('Meera Krishnan');

    const workload = await asA(request(app.getHttpServer()).get(`${BASE}/workload`));
    expect(workload.status).toBe(200);
    expect(workload.body.assigned_courses.some((r: any) => String(r.session_owner || '').includes('Meera Krishnan'))).toBe(
      true
    );
  });

  // =========================================================================
  // 7. COURSE DASHBOARD OBE, VIRTUAL CLASSROOM, POLLS, HOLIDAY CHECK & BIOMETRIC
  // =========================================================================

  it('7. manages decimal-credit courses, OBE syllabus/CO-PO/LO/objectives/skills, virtual classroom, polls, holiday blocks & biometric sync', async () => {
    // 7a. Create course with decimal credit 1.5
    const decCourse = await asA(
      request(app.getHttpServer()).post(`${BASE}/courses`).send({
        department_id: deptAId,
        code: 'CSE-105L',
        title: 'Experiential IoT Workshop Lab',
        course_kind: 'practical',
        credits: 1.5,
        is_elective: false,
        is_experiential: true,
        term_id: termAId,
        section_id: sectionAId,
      })
    );
    expect(decCourse.status).toBe(201);
    expect(Number(decCourse.body.credits)).toBe(1.5);

    // 7b. Syllabus Unit, Topic, Subtopic & Content Beyond Syllabus + Bulk Edit Access Lock
    const unit1 = await asA(
      request(app.getHttpServer()).post(`${BASE}/syllabus/units`).send({
        course_id: courseA1Id,
        seq: 1,
        title: 'Unit 1: Asymptotic Complexity & Recurrences',
        planned_hours: 10,
      })
    );
    expect(unit1.status).toBe(201);
    createdA.unitId = unit1.body.id;

    const topic1 = await asA(
      request(app.getHttpServer()).post(`${BASE}/syllabus/topics`).send({
        unit_id: createdA.unitId,
        seq: 1,
        title: 'Master Theorem & Amortized Analysis',
        instructor_employee_id: fac1AId,
        planned_hours: 4,
        teaching_method: 'Interactive Lecture',
        book_reference: 'CLRS 4th Ed. Ch. 4',
        is_beyond_syllabus: false,
      })
    );
    expect(topic1.status).toBe(201);
    createdA.topicId = topic1.body.id;

    const beyondTopic = await asA(
      request(app.getHttpServer()).post(`${BASE}/syllabus/topics`).send({
        unit_id: createdA.unitId,
        seq: 2,
        title: 'Cache-Oblivious B-Trees (Beyond Syllabus)',
        instructor_employee_id: fac1AId,
        planned_hours: 2,
        teaching_method: 'Research Seminar',
        book_reference: 'Prokop MIT Thesis',
        is_beyond_syllabus: true,
      })
    );
    expect(beyondTopic.status).toBe(201);
    expect(beyondTopic.body.is_beyond_syllabus).toBe(true);

    // Copy & link syllabus from courseA1 to courseA2
    const copySyl = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/courses/${courseA2Id}/copy-syllabus`)
        .send({ source_course_id: courseA1Id, link_units: true })
    );
    expect(copySyl.status).toBe(201);
    expect(copySyl.body.linked).toBe(true);

    // Close syllabus edit access in bulk -> Faculty blocked with 403 SYLLABUS_EDIT_ACCESS_CLOSED -> Re-open
    await asA(
      request(app.getHttpServer())
        .post(`${BASE}/syllabus/edit-access/bulk-toggle`)
        .send({ offering_ids: [offeringA1Id], is_open: false })
    );
    const closedTry = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/syllabus/units`)
        .send({ course_id: courseA1Id, title: 'Blocked Faculty Unit' }),
      faculty1AToken
    );
    expect(closedTry.status).toBe(403);
    expect(closedTry.body.code).toBe('SYLLABUS_EDIT_ACCESS_CLOSED');

    await asA(
      request(app.getHttpServer())
        .post(`${BASE}/syllabus/edit-access/bulk-toggle`)
        .send({ offering_ids: [offeringA1Id], is_open: true })
    );

    // 7c. Course Outcome, CO-PO Mapping (Max 3.00 average, publish), Learning Outcome & all 4 Course Statement kinds
    const co1 = await asA(
      request(app.getHttpServer()).post(`${BASE}/course-outcomes`).send({
        course_id: courseA1Id,
        code: 'CO1',
        statement: 'Derive tight asymptotic complexity bounds for recursive algorithms.',
        bloom_level: 4,
        target_pct: 70,
        outcome_type: 'Cognitive',
      })
    );
    expect(co1.status).toBe(201);
    createdA.coId = co1.body.id;

    const map1 = await asA(
      request(app.getHttpServer()).post(`${BASE}/co-po-mappings`).send({
        co_id: createdA.coId,
        po_id: po1AId,
        strength: 3,
        desired_strength: 3,
        justification: 'Direct algorithmic proof alignment',
      })
    );
    expect(map1.status).toBe(201);

    const pubCoPo = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/co-po-mappings/publish`)
        .send({ course_id: courseA1Id, is_published: true })
    );
    expect(pubCoPo.status).toBe(201);

    const mapList = await asA(request(app.getHttpServer()).get(`${BASE}/co-po-mappings?course_id=${courseA1Id}`));
    expect(mapList.status).toBe(200);
    expect(Number(mapList.body.average_co_correlation)).toBeLessThanOrEqual(3.0);
    expect(Number(mapList.body.average_co_correlation)).toBe(3.0);

    const lo1 = await asA(
      request(app.getHttpServer()).post(`${BASE}/learning-outcomes`).send({
        course_id: courseA1Id,
        unit_id: createdA.unitId,
        code: 'LO1.1',
        statement: 'Apply Master Theorem across all three cases.',
        bloom_level: 'Analyze (L4)',
        co_id: createdA.coId,
      })
    );
    expect(lo1.status).toBe(201);

    for (const kind of ['course_objective', 'learning_objective', 'intellectual_skill', 'motor_skill'] as const) {
      const stRes = await asA(
        request(app.getHttpServer()).post(`${BASE}/course-statements`).send({
          course_id: courseA1Id,
          unit_id: createdA.unitId,
          kind,
          code: `${kind.toUpperCase().slice(0, 4)}-1`,
          statement: `Sample ${kind} statement for accreditation dossier.`,
          seq: 1,
        })
      );
      expect(stRes.status).toBe(201);
    }

    // 7d. Link Zoom Virtual Classroom + Recording, Recess Session, Sunday/Holiday Block & Student Poll
    const zoomLink = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/sessions/${createdA.recentSessionId}/virtual-classroom`)
        .send({
          provider: 'zoom',
          online_link: 'https://zoom.us/j/8123456789',
          recording_url: 'https://recordings.campus-erp.edu.in/dsa-lec1.mp4',
        }),
      faculty1AToken
    );
    expect(zoomLink.status).toBe(201);
    expect(zoomLink.body.virtual_provider).toBe('zoom');

    // Recess session
    const recessRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/sessions`).send({
        offering_id: offeringA1Id,
        employee_id: fac1AId,
        session_type: 'recess',
        kind: 'recess',
        held_on: recentDateIso,
        starts_at: '12:30',
        ends_at: '13:15',
      })
    );
    expect(recessRes.status).toBe(201);
    expect(recessRes.body.session_type).toBe('recess');

    // Sunday weekly-off validation block
    const sundayTry = await asA(
      request(app.getHttpServer()).post(`${BASE}/sessions`).send({
        offering_id: offeringA1Id,
        held_on: nextSundayIso(),
        starts_at: '09:00',
        ends_at: '10:00',
      })
    );
    expect(sundayTry.status).toBe(400);

    // Calendar Holiday blocks session creation unless overridden
    const holidayDateIso = nonSundayDateIso(15);
    const holEv = await asA(
      request(app.getHttpServer()).post(`${BASE}/calendar-events`).send({
        academic_year_id: ayAId,
        department_id: deptAId,
        program_id: progAId,
        semester_no: 1,
        title: 'Founder Memorial Holiday',
        kind: 'holiday',
        starts_on: holidayDateIso,
        ends_on: holidayDateIso,
      })
    );
    expect(holEv.status).toBe(201);

    const holidaySessTry = await asA(
      request(app.getHttpServer()).post(`${BASE}/sessions`).send({
        offering_id: offeringA1Id,
        held_on: holidayDateIso,
        starts_at: '09:00',
        ends_at: '10:00',
      })
    );
    expect(holidaySessTry.status).toBe(400);
    expect(holidaySessTry.body.code).toBe('HOLIDAY_SCHEDULING_BLOCKED');

    // Student Poll & Vote
    const pollRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/polls`).send({
        offering_id: offeringA1Id,
        session_id: createdA.recentSessionId,
        question: 'Which topic needs extra revision?',
        options: ['Master Theorem', 'AVL Rotations'],
      }),
      faculty1AToken
    );
    expect(pollRes.status).toBe(201);

    const voteRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/polls/${pollRes.body.id}/vote`)
        .send({ choice: 'Master Theorem' }),
      student1AToken
    );
    expect(voteRes.status).toBe(201);

    // 7e. Biometric Alphanumeric Mapping & Biometric Punch -> Attendance Record Sync
    const bioDev = await asA(
      request(app.getHttpServer()).post(`${BASE}/biometric/devices`).send({
        serial_no: 'BIO-TEST-AP-A-LH101',
        location_label: 'Lecture Hall LH-101 Biometric Scanner',
        purpose: 'student',
      })
    );
    expect(bioDev.status).toBe(201);

    const empMap = await asA(
      request(app.getHttpServer()).post(`${BASE}/biometric/mappings`).send({
        person_id: fac1PersonAId,
        device_id: bioDev.body.id,
        device_user_id: 'EMP-CSE-01ALPHA',
        context: 'academic',
      })
    );
    expect(empMap.status).toBe(201);
    expect(empMap.body.device_user_id).toBe('EMP-CSE-01ALPHA');

    const stuMap = await asA(
      request(app.getHttpServer()).post(`${BASE}/biometric/mappings`).send({
        person_id: stu3PersonAId,
        device_id: bioDev.body.id,
        device_user_id: 'STU-2026-03ALPHA',
        context: 'academic',
      })
    );
    expect(stuMap.status).toBe(201);

    const bioSess = await asA(
      request(app.getHttpServer()).post(`${BASE}/sessions`).send({
        offering_id: offeringA1Id,
        employee_id: fac1AId,
        session_type: 'lecture',
        kind: 'lecture',
        held_on: bioSessionDateIso,
        starts_at: '11:00',
        ends_at: '12:00',
        room: 'LH-101',
      })
    );
    expect(bioSess.status).toBe(201);

    const syncRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/biometric/sync`)
        .send({
          punches: [
            {
              device_serial_no: 'BIO-TEST-AP-A-LH101',
              device_user_id: 'STU-2026-03ALPHA',
              punched_at: `${bioSessionDateIso}T11:05:00+05:30`,
            },
          ],
        })
    );
    expect(syncRes.status).toBe(201);
    expect(syncRes.body.punches_ingested).toBe(1);
    expect(syncRes.body.attendance_records_marked).toBeGreaterThanOrEqual(1);

    const bioCourseRep = await asA(
      request(app.getHttpServer()).get(`${BASE}/biometric/student-course-report?offering_id=${offeringA1Id}`)
    );
    expect(bioCourseRep.status).toBe(200);
    const bioStu3 = bioCourseRep.body.data.find((r: any) => r.student_id === stu3AId);
    expect(bioStu3.device_user_id).toBe('STU-2026-03ALPHA');
    expect(bioStu3.biometric_punches_count).toBeGreaterThanOrEqual(1);
  });

  // =========================================================================
  // 8. CSV IMPORTS (TEMPLATE, VALIDATION ERRORS, ROUND TRIP), EXPORTS & WORKER PDF
  // =========================================================================

  it('8. supports CSV import templates, error CSV downloads, valid round trips, filtered exports, worker PDF rendering & audit_log', async () => {
    // 8a. Download Syllabus CSV Template (includes V3 teaching_method, book_reference, is_beyond_syllabus)
    const tmplCsv = await asA(request(app.getHttpServer()).get(`${BASE}/imports/syllabus/template`));
    expect(tmplCsv.status).toBe(200);
    expect(tmplCsv.text).toContain('teaching_method,book_reference,is_beyond_syllabus');

    // 8b. Import with validation error + valid row, plus unsupported header inspection
    const mixedCsv = [
      'course_code,unit_seq,unit_title,topic_seq,topic_title,subtopic_title,planned_hours,instructor_code,teaching_method,book_reference,is_beyond_syllabus,legacy_unused_col',
      'CSE-101,2,Unit 2: Trees & Graphs,1,Red-Black Tree Balancing,,3.0,FAC-AP-01,Flipped Classroom,CLRS Ch. 13,false,ignored',
      'UNKNOWN-999,1,Missing Course,1,Invalid Row,,2.0,,,,,false,ignored',
    ].join('\n');

    const impRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/imports/syllabus`).send({ csv: mixedCsv, mode: 'upsert' })
    );
    expect(impRes.status).toBe(201);
    expect(impRes.body.ok_rows).toBe(1);
    expect(impRes.body.error_rows).toBe(1);
    expect(impRes.body.unsupported_fields).toContain('legacy_unused_col');

    // Download error CSV file
    const errCsv = await asA(
      request(app.getHttpServer()).get(`${BASE}/import-jobs/${impRes.body.import_job_id}/errors`)
    );
    expect(errCsv.status).toBe(200);
    expect(errCsv.text).toContain('COURSE_NOT_FOUND');

    // Round-trip CO-PO Mapping CSV import
    const copoCsv = [
      'course_code,co_code,po_code,strength,desired_strength,justification',
      'CSE-101,CO1,PO2,2,3,Imported formal analysis correlation',
    ].join('\n');
    const copoImp = await asA(
      request(app.getHttpServer()).post(`${BASE}/imports/co_po_map`).send({ csv: copoCsv })
    );
    expect(copoImp.status).toBe(201);
    expect(copoImp.body.ok_rows).toBe(1);

    // Filtered CSV Export matches on-screen department filter
    const expCsv = await asA(
      request(app.getHttpServer()).get(`${BASE}/reports/master_attendance/export?department_id=${deptAId}`)
    );
    expect(expCsv.status).toBe(200);
    expect(expCsv.body.csv).toContain('CSE-101');
    expect(expCsv.body.export_job_id).toBeDefined();

    // 8c. Editable document_template Header/Footer & Worker Chromium PDF Verification
    const customTmpl = await asA(
      request(app.getHttpServer()).post(`${BASE}/templates`).send({
        name: 'Custom Autonomous OBE & Attendance Register',
        orientation: 'landscape',
        header_html: '<header><h1>{{institute_name}} — {{report_title}} [CUSTOM HEADER]</h1></header>',
        body_html: '<main>{{summary_html}}{{table_html}}</main>',
        footer_html: '<footer>Printed {{printed_timestamp}} — Verified Academic Register</footer>',
        is_default: true,
      })
    );
    expect(customTmpl.status).toBe(201);

    const printRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/print`).send({
        report_type: 'co_po_mapping',
        course_id: courseA1Id,
        template_id: customTmpl.body.id,
      })
    );
    expect(printRes.status).toBe(201);
    expect(printRes.body.rendered_html).toContain('[CUSTOM HEADER]');

    const workerPdf = await renderDocumentTemplateToPdf({
      institutionId: collegeAId,
      exportJobId: printRes.body.export_job_id,
      templateId: printRes.body.template_id,
      reportCode: 'print_ap_co_po_mapping',
      orientation: 'landscape',
      renderedHtml: printRes.body.rendered_html,
    });
    expect(workerPdf.status).toBe('done');
    expect(Buffer.from(workerPdf.pdfBase64, 'base64').toString('utf8')).toContain('%PDF-');

    // 8d. Audit log recorded writes
    await withTenantTransaction(collegeAId, async ({ query }) => {
      const aud = await query(`SELECT COUNT(*)::int AS cnt FROM audit_log`);
      expect(aud.rows[0].cnt).toBeGreaterThan(0);
    });
  });

  // =========================================================================
  // 9. TWO-COLLEGE ROW-LEVEL SECURITY (RLS) ISOLATION SUITE
  // =========================================================================

  it('9. strictly isolates every module-owned table and endpoint between College A and College B', async () => {
    // 9a. Cross-tenant HTTP requests from College A targeting College B IDs must return 404 or 0 leaked rows
    const crossDash = await asA(
      request(app.getHttpServer()).get(`${BASE}/offerings/${createdB.offeringId}/dashboard`)
    );
    expect(crossDash.status).toBe(404);

    const crossAtt = await asA(
      request(app.getHttpServer()).get(`${BASE}/sessions/${createdB.sessionId}/attendance`)
    );
    expect(crossAtt.status).toBe(404);

    const crossTransfer = await asA(
      request(app.getHttpServer()).post(`${BASE}/transfer-requests/${createdB.transferId}/accept`)
    );
    expect(crossTransfer.status).toBe(404);

    const crossLeave = await asA(
      request(app.getHttpServer()).post(`${BASE}/student-leaves/${createdB.leaveId}/approve`)
    );
    expect(crossLeave.status).toBe(404);

    const crossCal = await asA(
      request(app.getHttpServer()).delete(`${BASE}/calendar-events/${createdB.calendarId}`)
    );
    expect(crossCal.status).toBe(404);

    const crossPoll = await asA(
      request(app.getHttpServer()).post(`${BASE}/polls/${createdB.pollId}/vote`).send({ choice: 'Yes' }),
      student1AToken
    );
    expect(crossPoll.status).toBe(404);

    const crossNotif = await asA(
      request(app.getHttpServer()).delete(`${BASE}/notification-rules/${createdB.notifRuleId}`)
    );
    expect(crossNotif.status).toBe(404);

    // 9b. Database-level app_tenant RLS check across all 22 module-owned/managed tables
    const rlsTables = [
      'class_session',
      'attendance_record',
      'session_topic',
      'session_transfer_request',
      'academic_calendar_event',
      'student_leave',
      'learning_outcome',
      'course_statement',
      'session_material',
      'offering_faculty',
      'offering_batch',
      'syllabus_unit',
      'syllabus_topic',
      'syllabus_edit_access',
      'course_outcome',
      'co_po_map',
      'student_poll',
      'student_poll_response',
      'academic_rule',
      'attendance_notification_rule',
      'biometric_user_map',
      'biometric_punch',
    ];

    await withTenantTransaction(collegeAId, async ({ query }) => {
      for (const tbl of rlsTables) {
        const leak = await query(`SELECT COUNT(*)::int AS cnt FROM ${tbl} WHERE institution_id = $1`, [collegeBId]);
        expect(leak.rows[0].cnt, `RLS leak detected on table ${tbl}`).toBe(0);
      }
    });
  });
});
