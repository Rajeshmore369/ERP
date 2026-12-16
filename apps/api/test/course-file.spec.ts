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
const BASE = '/api/v1/course-file';
const HOST_A = 'coursefile-a.test';
const HOST_B = 'coursefile-b.test';

async function cleanupCourseFileColleges(query: any) {
  const insts = await query("SELECT id FROM institution WHERE code IN ('test_cf_a', 'test_cf_b')");
  const ids = insts.rows.map((r: any) => r.id);
  if (ids.length === 0) return;
  const del = (sql: string) => query(sql, [ids]);

  await del('DELETE FROM audit_log WHERE institution_id = ANY($1)');
  await del('DELETE FROM user_screen_preference WHERE institution_id = ANY($1)');
  await del('DELETE FROM module_setting WHERE institution_id = ANY($1)');
  await del('DELETE FROM course_file_entry WHERE institution_id = ANY($1)');
  await del('DELETE FROM course_file WHERE institution_id = ANY($1)');
  await del('DELETE FROM course_file_template_item WHERE institution_id = ANY($1)');
  await del('DELETE FROM course_file_template WHERE institution_id = ANY($1)');
  await del('DELETE FROM mentoring_participant WHERE institution_id = ANY($1)');
  await del('DELETE FROM mentoring_meeting WHERE institution_id = ANY($1)');
  await del('DELETE FROM mentor_assignment WHERE institution_id = ANY($1)');
  await del('DELETE FROM learner_level_rule WHERE institution_id = ANY($1)');
  await del('DELETE FROM question_score WHERE institution_id = ANY($1)');
  await del('DELETE FROM exam_attempt WHERE institution_id = ANY($1)');
  await del('DELETE FROM paper_question WHERE institution_id = ANY($1)');
  await del('DELETE FROM paper_set WHERE institution_id = ANY($1)');
  await del('DELETE FROM exam_paper WHERE institution_id = ANY($1)');
  await del('DELETE FROM exam WHERE institution_id = ANY($1)');
  await del('DELETE FROM question WHERE institution_id = ANY($1)');
  await del('DELETE FROM attainment_result WHERE institution_id = ANY($1)');
  await del('DELETE FROM co_po_map WHERE institution_id = ANY($1)');
  await del('DELETE FROM course_outcome WHERE institution_id = ANY($1)');
  await del('DELETE FROM program_outcome WHERE institution_id = ANY($1)');
  await del('DELETE FROM attendance_record WHERE institution_id = ANY($1)');
  await del('DELETE FROM session_topic WHERE institution_id = ANY($1)');
  await del('DELETE FROM class_session WHERE institution_id = ANY($1)');
  await del('DELETE FROM syllabus_topic WHERE institution_id = ANY($1)');
  await del('DELETE FROM syllabus_unit WHERE institution_id = ANY($1)');
  await del('DELETE FROM offering_faculty WHERE institution_id = ANY($1)');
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

describe('Prompt 28: Course file (course_file) Module Suite', () => {
  let app: INestApplication;

  let collegeAId: string;
  let collegeBId: string;

  let offeringAId: string;
  let facInChargeAId: string;
  let facOtherMentorAId: string;
  let student1AId: string;
  let student2AId: string;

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
      await cleanupCourseFileColleges(query);

      // ----------------- COLLEGE A (starts with course_file OFF by default) -----------------
      const instA = await query(
        `INSERT INTO institution (code, name, type, status)
         VALUES ('test_cf_a', 'Course File Autonomous Institute A', 'autonomous_college', 'active')
         RETURNING id`
      );
      collegeAId = String(instA.rows[0].id);

      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeAId,
        HOST_A,
      ]);

      // Enable prerequisite academic_planning chain, keep course_file OFF initially
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES
           ($1, 'course_management', true),
           ($1, 'syllabus', true),
           ($1, 'timetable', true),
           ($1, 'academic_planning', true)`,
        [collegeAId]
      );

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
         VALUES ($1, $2, $3, 'Division A') RETURNING id`,
        [collegeAId, bA.rows[0].id, tA.rows[0].id]
      );
      const cA = await query(
        `INSERT INTO course (institution_id, department_id, code, title, course_type, course_kind, credits)
         VALUES ($1, $2, 'CSE-501', 'Operating Systems & Kernel Internals', 'theory', 'theory', 4.0) RETURNING id`,
        [collegeAId, dA.rows[0].id]
      );
      const offA = await query(
        `INSERT INTO course_offering (institution_id, course_id, term_id, section_id, status)
         VALUES ($1, $2, $3, $4, 'running') RETURNING id`,
        [collegeAId, cA.rows[0].id, tA.rows[0].id, secA.rows[0].id]
      );
      offeringAId = String(offA.rows[0].id);

      // Persons, 2 Faculty Mentors, 2 Students (1 Advanced, 1 Slow Learner)
      const pAdmin = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Rajesh', 'HOD', 'hod@cf-a.test') RETURNING id`,
        [collegeAId]
      );
      const pFac1 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Kavita', 'Deshmukh', 'kavita@cf-a.test') RETURNING id`,
        [collegeAId]
      );
      const pFac2 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Sandeep', 'Menon', 'sandeep@cf-a.test') RETURNING id`,
        [collegeAId]
      );
      const pStu1 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, gender, email, phone)
         VALUES ($1, 'Aditi', 'Rao', 'Female', 'aditi@cf-a.test', '+919800000001') RETURNING id`,
        [collegeAId]
      );
      const pStu2 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, gender, email, phone)
         VALUES ($1, 'Pranav', 'Joshi', 'Male', 'pranav@cf-a.test', '+919800000002') RETURNING id`,
        [collegeAId]
      );
      const pRest = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Mohan', 'Warden', 'warden@cf-a.test') RETURNING id`,
        [collegeAId]
      );

      const emp1 = await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type)
         VALUES ($1, $2, 'FAC-CF-01', $3, 'Associate Professor', 'teaching') RETURNING id`,
        [collegeAId, pFac1.rows[0].id, dA.rows[0].id]
      );
      facInChargeAId = String(emp1.rows[0].id);

      const emp2 = await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type)
         VALUES ($1, $2, 'FAC-CF-02', $3, 'Assistant Professor', 'teaching') RETURNING id`,
        [collegeAId, pFac2.rows[0].id, dA.rows[0].id]
      );
      facOtherMentorAId = String(emp2.rows[0].id);

      await query(
        `INSERT INTO offering_faculty (institution_id, offering_id, employee_id, role, from_date)
         VALUES
           ($1, $2, $3, 'primary', '2026-07-01'),
           ($1, $2, $4, 'co_teacher', '2026-07-01')`,
        [collegeAId, offeringAId, facInChargeAId, facOtherMentorAId]
      );

      const st1 = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, roll_no, erp_id, prn, status)
         VALUES ($1, $2, 'ADM-CF-001', 'CSE-01', 'ERP-CF-01', 'PRN2026CF01', 'active') RETURNING id`,
        [collegeAId, pStu1.rows[0].id]
      );
      student1AId = String(st1.rows[0].id);

      const st2 = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, roll_no, erp_id, prn, status)
         VALUES ($1, $2, 'ADM-CF-002', 'CSE-02', 'ERP-CF-02', 'PRN2026CF02', 'active') RETURNING id`,
        [collegeAId, pStu2.rows[0].id]
      );
      student2AId = String(st2.rows[0].id);

      await query(
        `INSERT INTO student_enrollment (institution_id, student_id, section_id, roll_no, status)
         VALUES ($1, $2, $3, 'CSE-01', 'active'), ($1, $4, $3, 'CSE-02', 'active')`,
        [collegeAId, student1AId, secA.rows[0].id, student2AId]
      );

      // Seed Syllabus Units, Topics, Class Sessions (Proposed = 10, Completed = 3 incl 1 beyond syllabus), and Attendance (P & A)
      const u1 = await query(
        `INSERT INTO syllabus_unit (institution_id, course_id, seq, title, planned_hours)
         VALUES ($1, $2, 1, 'Process Scheduling & Concurrency', 10.0) RETURNING id`,
        [collegeAId, cA.rows[0].id]
      );
      const top1 = await query(
        `INSERT INTO syllabus_topic (institution_id, unit_id, seq, title, planned_hours)
         VALUES ($1, $2, 1, 'Preemptive Priority & CFS Scheduling', 5.0) RETURNING id`,
        [collegeAId, u1.rows[0].id]
      );
      const cs1 = await query(
        `INSERT INTO class_session (institution_id, offering_id, employee_id, session_type, held_on, is_beyond_syllabus)
         VALUES ($1, $2, $3, 'lecture', '2026-08-03', false) RETURNING id`,
        [collegeAId, offeringAId, facInChargeAId]
      );
      const cs2 = await query(
        `INSERT INTO class_session (institution_id, offering_id, employee_id, session_type, held_on, is_beyond_syllabus)
         VALUES ($1, $2, $3, 'extra', '2026-08-05', true) RETURNING id`,
        [collegeAId, offeringAId, facInChargeAId]
      );
      await query(
        `INSERT INTO session_topic (institution_id, session_id, topic_id)
         VALUES ($1, $2, $3)`,
        [collegeAId, cs1.rows[0].id, top1.rows[0].id]
      );
      await query(
        `INSERT INTO attendance_record (institution_id, session_id, student_id, status)
         VALUES
           ($1, $2, $4, 'P'),
           ($1, $2, $5, 'A'),
           ($1, $3, $4, 'P'),
           ($1, $3, $5, 'P')`,
        [collegeAId, cs1.rows[0].id, cs2.rows[0].id, student1AId, student2AId]
      );

      // Seed Program Outcomes in scrambled order (PO10, PO1, PSO2, PO2, PO12, PSO1) to test PO Order Dependency!
      const po10 = await query(
        `INSERT INTO program_outcome (institution_id, program_id, code, kind, statement)
         VALUES ($1, $2, 'PO10', 'PO', 'Communication') RETURNING id`,
        [collegeAId, pA.rows[0].id]
      );
      const po1 = await query(
        `INSERT INTO program_outcome (institution_id, program_id, code, kind, statement)
         VALUES ($1, $2, 'PO1', 'PO', 'Engineering Knowledge') RETURNING id`,
        [collegeAId, pA.rows[0].id]
      );
      await query(
        `INSERT INTO program_outcome (institution_id, program_id, code, kind, statement)
         VALUES
           ($1, $2, 'PSO2', 'PSO', 'Cloud & Systems Engineering'),
           ($1, $2, 'PO2', 'PO', 'Problem Analysis'),
           ($1, $2, 'PO12', 'PO', 'Life-long Learning'),
           ($1, $2, 'PSO1', 'PSO', 'Algorithmic Design')`,
        [collegeAId, pA.rows[0].id]
      );

      const co1 = await query(
        `INSERT INTO course_outcome (institution_id, course_id, code, statement, bloom_level, target_pct)
         VALUES ($1, $2, 'CO1', 'Analyze CPU scheduling and synchronization primitives.', 4, 60.00) RETURNING id`,
        [collegeAId, cA.rows[0].id]
      );

      await query(
        `INSERT INTO co_po_map (institution_id, co_id, po_id, strength, justification)
         VALUES
           ($1, $2, $3, 3, 'Direct analytical derivation of scheduling turnaround bounds.'),
           ($1, $2, $4, 2, 'Technical report writing on kernel lock contention.')`,
        [collegeAId, co1.rows[0].id, po1.rows[0].id, po10.rows[0].id]
      );

      await query(
        `INSERT INTO attainment_result (institution_id, offering_id, outcome_type, outcome_id, method, value, attainment_level, pct_students)
         VALUES
           ($1, $2, 'CO', $3, 'direct', 2.60, 3, 80.00),
           ($1, $2, 'CO', $3, 'indirect', 2.40, 2, 75.00),
           ($1, $2, 'CO', $3, 'final', 2.56, 3, 79.00)`,
        [collegeAId, offeringAId, co1.rows[0].id]
      );

      // Seed Exam Paper with Section & Sub-Section structure + Student Attempts (Advanced 90% vs Slow Learner 30%)
      const q1 = await query(
        `INSERT INTO question (institution_id, course_id, co_id, bloom_level, qtype, body, default_marks)
         VALUES ($1, $2, $3, 3, 'descriptive', 'Compare Linux CFS red-black tree vruntime scheduling with MLFQ.', 10.00) RETURNING id`,
        [collegeAId, cA.rows[0].id, co1.rows[0].id]
      );
      const q2 = await query(
        `INSERT INTO question (institution_id, course_id, co_id, bloom_level, qtype, body, default_marks)
         VALUES ($1, $2, $3, 4, 'descriptive', 'Prove deadlock avoidance invariants in Banker algorithm.', 10.00) RETURNING id`,
        [collegeAId, cA.rows[0].id, co1.rows[0].id]
      );
      const exA = await query(
        `INSERT INTO exam (institution_id, term_id, offering_id, name, category, scheme, mode, status)
         VALUES ($1, $2, $3, 'CIE Unit Test 1 — Kernel Scheduling', 'internal', 'regular', 'offline', 'published') RETURNING id`,
        [collegeAId, tA.rows[0].id, offeringAId]
      );
      const paperSettings = {
        sections: [
          { id: 'sec_a', seq: 1, title: 'Section A — Core Concepts' },
          { id: 'sec_b', seq: 2, title: 'Section B — Formal Proofs' },
        ],
        question_meta: {
          [q1.rows[0].id]: { section_id: 'sec_a', sub_section: 'Sub-Section A1' },
          [q2.rows[0].id]: { section_id: 'sec_b', sub_section: 'Sub-Section B1' },
        },
      };
      const epA = await query(
        `INSERT INTO exam_paper (institution_id, exam_id, offering_id, max_marks, pass_marks, settings)
         VALUES ($1, $2, $3, 20.00, 8.00, $4::jsonb) RETURNING id`,
        [collegeAId, exA.rows[0].id, offeringAId, JSON.stringify(paperSettings)]
      );
      const psA = await query(
        `INSERT INTO paper_set (institution_id, paper_id, label) VALUES ($1, $2, 'A') RETURNING id`,
        [collegeAId, epA.rows[0].id]
      );
      await query(
        `INSERT INTO paper_question (institution_id, set_id, question_id, seq, marks)
         VALUES ($1, $2, $3, 1, 10.00), ($1, $2, $4, 2, 10.00)`,
        [collegeAId, psA.rows[0].id, q1.rows[0].id, q2.rows[0].id]
      );

      const att1 = await query(
        `INSERT INTO exam_attempt (institution_id, paper_id, set_id, student_id, status, total_marks)
         VALUES ($1, $2, $3, $4, 'graded', 18.00) RETURNING id`,
        [collegeAId, epA.rows[0].id, psA.rows[0].id, student1AId]
      );
      const att2 = await query(
        `INSERT INTO exam_attempt (institution_id, paper_id, set_id, student_id, status, total_marks)
         VALUES ($1, $2, $3, $4, 'graded', 6.00) RETURNING id`,
        [collegeAId, epA.rows[0].id, psA.rows[0].id, student2AId]
      );
      await query(
        `INSERT INTO question_score (institution_id, attempt_id, question_id, marks, graded_by)
         VALUES
           ($1, $2, $4, 9.00, $6),
           ($1, $2, $5, 9.00, $6),
           ($1, $3, $4, 3.00, $6),
           ($1, $3, $5, 3.00, $6)`,
        [collegeAId, att1.rows[0].id, att2.rows[0].id, q1.rows[0].id, q2.rows[0].id, facInChargeAId]
      );

      await query(
        `INSERT INTO learner_level_rule (institution_id, module_code, offering_id, levels, remedial_assignment)
         VALUES (
           $1, 'course_file', $2,
           '[{"name":"slow","max_pct":40},{"name":"advanced","min_pct":75}]'::jsonb,
           true
         )`,
        [collegeAId, offeringAId]
      );

      // Seed Mentoring Meetings: 1 for facInChargeAId (MUST appear) and 1 for facOtherMentorAId (MUST NOT appear)
      await query(
        `INSERT INTO mentor_assignment (institution_id, mentor_id, student_id, from_date)
         VALUES ($1, $2, $3, '2026-07-01'), ($1, $4, $5, '2026-07-01')`,
        [collegeAId, facInChargeAId, student1AId, facOtherMentorAId, student2AId]
      );
      await query(
        `INSERT INTO mentoring_meeting (institution_id, mentor_id, agenda, held_at, remarks)
         VALUES
           ($1, $2, 'IN_CHARGE_MENTORING_AGENDA_VISIBLE', now() - interval '5 days', 'In-charge mentee review'),
           ($1, $3, 'OTHER_FACULTY_MENTORING_AGENDA_EXCLUDED', now() - interval '3 days', 'Other mentor meeting')`,
        [collegeAId, facInChargeAId, facOtherMentorAId]
      );

      // Users & Roles in College A
      const uAdmin = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin_cf_a', $3, 'active') RETURNING id`,
        [collegeAId, pAdmin.rows[0].id, pwHash]
      );
      adminAUserId = String(uAdmin.rows[0].id);

      const uFac = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'fac_cf_a', $3, 'active') RETURNING id`,
        [collegeAId, pFac1.rows[0].id, pwHash]
      );
      facAUserId = String(uFac.rows[0].id);

      const uStu = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'stu_cf_a', $3, 'active') RETURNING id`,
        [collegeAId, pStu1.rows[0].id, pwHash]
      );
      stuAUserId = String(uStu.rows[0].id);

      const uRest = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'warden_cf_a', $3, 'active') RETURNING id`,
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
         SELECT $1, $2, id FROM permission WHERE code LIKE 'course_file.%'`,
        [collegeAId, rAdmin.rows[0].id]
      );
      await query(
        `INSERT INTO role_permission (institution_id, role_id, permission_id)
         SELECT $1, $2, id FROM permission
         WHERE code LIKE 'course_file.%'
           AND code NOT IN ('course_file.settings.configure', 'course_file.course_file.approve')`,
        [collegeAId, rFac.rows[0].id]
      );
      await query(
        `INSERT INTO role_permission (institution_id, role_id, permission_id)
         SELECT $1, $2, id FROM permission WHERE code LIKE 'course_file.%.view'`,
        [collegeAId, rStu.rows[0].id]
      );

      // ----------------- COLLEGE B (populated across all 4 module-owned tables for RLS isolation) -----------------
      const instB = await query(
        `INSERT INTO institution (code, name, type, status)
         VALUES ('test_cf_b', 'Course File Affiliated College B', 'affiliated_college', 'active')
         RETURNING id`
      );
      collegeBId = String(instB.rows[0].id);

      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeBId,
        HOST_B,
      ]);
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'academic_planning', true), ($1, 'course_file', true)`,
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
         VALUES ($1, $2, 'IT-101', 'College B Confidential Course', 'theory', 'theory', 4.0) RETURNING id`,
        [collegeBId, dB.rows[0].id]
      );
      const offB = await query(
        `INSERT INTO course_offering (institution_id, course_id, term_id, status)
         VALUES ($1, $2, $3, 'running') RETURNING id`,
        [collegeBId, cB.rows[0].id, tB.rows[0].id]
      );

      const tmplB = await query(
        `INSERT INTO course_file_template (institution_id, name, is_active)
         VALUES ($1, 'College B Secret Accreditation Template', true) RETURNING id`,
        [collegeBId]
      );
      createdB.templateId = String(tmplB.rows[0].id);

      const itemB = await query(
        `INSERT INTO course_file_template_item (institution_id, template_id, seq, title, report_code, needs_upload)
         VALUES ($1, $2, 1, 'College B Confidential Upload', NULL, true) RETURNING id`,
        [collegeBId, tmplB.rows[0].id]
      );
      createdB.itemId = String(itemB.rows[0].id);

      const cfB = await query(
        `INSERT INTO course_file (institution_id, offering_id, template_id, status)
         VALUES ($1, $2, $3, 'in_progress') RETURNING id`,
        [collegeBId, offB.rows[0].id, tmplB.rows[0].id]
      );
      createdB.courseFileId = String(cfB.rows[0].id);

      const sfB = await query(
        `INSERT INTO stored_file (institution_id, storage_key, file_name, mime_type, size_bytes)
         VALUES ($1, 'b/secret.pdf', 'secret_b.pdf', 'application/pdf', 1024) RETURNING id`,
        [collegeBId]
      );
      const entryB = await query(
        `INSERT INTO course_file_entry (institution_id, course_file_id, item_id, file_id, notes)
         VALUES ($1, $2, $3, $4, 'College B confidential entry') RETURNING id`,
        [collegeBId, cfB.rows[0].id, itemB.rows[0].id, sfB.rows[0].id]
      );
      createdB.entryId = String(entryB.rows[0].id);

      const pAdminB = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Neha', 'AdminB', 'admin@cf-b.test') RETURNING id`,
        [collegeBId]
      );
      const uAdminB = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin_cf_b', $3, 'active') RETURNING id`,
        [collegeBId, pAdminB.rows[0].id, pwHash]
      );
      adminBUserId = String(uAdminB.rows[0].id);
    });

    const allCfPerms = await withPlatformTransaction(async ({ query }) => {
      const r = await query(`SELECT code FROM permission WHERE code LIKE 'course_file.%'`);
      return r.rows.map((x: any) => x.code as string);
    });
    const facPerms = allCfPerms.filter(
      (c) => c !== 'course_file.settings.configure' && c !== 'course_file.course_file.approve'
    );
    const stuPerms = allCfPerms.filter((c) => c.endsWith('.view'));

    const sign = (userId: string, institutionId: string, roles: string[], permissions: string[]) =>
      jwt.sign({ userId, institutionId, roles, permissions }, JWT_SECRET, { expiresIn: '1h' });

    adminAToken = sign(adminAUserId, collegeAId, ['College admin'], allCfPerms);
    facultyAToken = sign(facAUserId, collegeAId, ['Faculty'], facPerms);
    studentAToken = sign(stuAUserId, collegeAId, ['Student'], stuPerms);
    restrictedAToken = sign(restrictedAUserId, collegeAId, ['Warden'], ['institute_settings.institution_profile.view']);
    adminBToken = sign(adminBUserId, collegeBId, ['College admin'], allCfPerms);

    app = await NestFactory.create(AppModule, { logger: false });
    app.setGlobalPrefix('api/v1');
    app.use(cookieParser());
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  }, 60000);

  afterAll(async () => {
    if (app) await app.close();
    await withPlatformTransaction(async ({ query }) => {
      await cleanupCourseFileColleges(query);
    });
    await closePools();
  });

  // =========================================================================
  // 1. MODULE SWITCH & NAVIGATION VISIBILITY
  // =========================================================================

  it('hides course_file from navigation and returns 403 MODULE_DISABLED when off, and exposes it when on', async () => {
    const navOff = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    expect(navOff.status).toBe(200);
    const codesOff = (navOff.body.suites || []).flatMap((s: any) => s.modules.map((m: any) => m.code));
    expect(codesOff).not.toContain('course_file');

    for (const ep of [`${BASE}/overview`, `${BASE}/templates`, `${BASE}/files`]) {
      const res = await asA(request(app.getHttpServer()).get(ep));
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('MODULE_DISABLED');
    }

    await withPlatformTransaction(async ({ query }) => {
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'course_file', true)
         ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
        [collegeAId]
      );
    });

    const navOn = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    const codesOn = (navOn.body.suites || []).flatMap((s: any) => s.modules.map((m: any) => m.code));
    expect(codesOn).toContain('course_file');
  });

  // =========================================================================
  // 2. ROLE PERMISSIONS & SETTINGS (IN-CHARGE DISPLAY + TERMINOLOGY UPDATE)
  // =========================================================================

  it('enforces permissions across Restricted, Student, Faculty, and Admin roles and saves In-Charge & Terminology settings', async () => {
    const restRes = await asA(request(app.getHttpServer()).get(`${BASE}/overview`), restrictedAToken);
    expect(restRes.status).toBe(403);
    expect(restRes.body.code).toBe('MODULE_ACCESS_DENIED');

    const stuView = await asA(request(app.getHttpServer()).get(`${BASE}/overview`), studentAToken);
    expect(stuView.status).toBe(200);

    const stuCreate = await asA(
      request(app.getHttpServer()).post(`${BASE}/templates`).send({ name: 'Unauthorized Student Template' }),
      studentAToken
    );
    expect(stuCreate.status).toBe(403);
    expect(stuCreate.body.code).toBe('PERMISSION_DENIED');

    const facSettings = await asA(
      request(app.getHttpServer()).put(`${BASE}/settings`).send({ default_ap_parameter: 'A_P' }),
      facultyAToken
    );
    expect(facSettings.status).toBe(403);
    expect(facSettings.body.code).toBe('PERMISSION_DENIED');

    // Admin updates Course In-Charge Name Display Settings + Terminology Update dictionary
    const admSettings = await asA(
      request(app.getHttpServer())
        .put(`${BASE}/settings`)
        .send({
          in_charge_display_mode: 'in_charge_and_co_faculty',
          show_in_charge_employee_code: true,
          show_in_charge_department: true,
          default_ap_parameter: 'A_P',
          terminology: {
            course_label: 'Autonomous Course',
            in_charge_label: 'Course Coordinator',
            proposed_sessions_label: 'Proposed Lecture Sessions',
            completed_sessions_label: 'Completed Lecture Sessions',
            slow_learner_label: 'Slow Learners',
            advance_learner_label: 'Advanced Learners',
            completion_certificate_label: 'Course Work File Completion Certificate',
          },
        })
    );
    expect(admSettings.status).toBe(200);
    expect(admSettings.body.general_settings.in_charge_display_mode).toBe('in_charge_and_co_faculty');
    expect(admSettings.body.terminology.in_charge_label).toBe('Course Coordinator');
  });

  // =========================================================================
  // 3. TEMPLATE MANAGEMENT, STUDENT LIST TOGGLES & ATTAINMENT ALTERNATIVE SWITCH
  // =========================================================================

  it('supports Template Management, Configurable Report Columns, Student List Toggle Control, and CO Attainment Alternative Mode', async () => {
    const createTmpl = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/templates`)
        .send({
          name: 'OBE Semester 5 Accreditation Template',
          is_active: true,
          items: [
            { seq: 1, title: 'Student Roster', report_code: 'student_list', needs_upload: false },
            { seq: 2, title: 'Syllabus Sessions Report', report_code: 'syllabus_coverage', needs_upload: false },
            { seq: 3, title: 'Attendance Register', report_code: 'attendance_register', needs_upload: false },
            { seq: 4, title: 'CO-PO Matrix & Justification', report_code: 'co_po_mapping', needs_upload: false },
            { seq: 5, title: 'Question Paper Structure', report_code: 'question_paper_structure', needs_upload: false },
            { seq: 6, title: 'Result Analysis & Q-Wise Attainment', report_code: 'result_analysis', needs_upload: false },
            { seq: 7, title: 'Slow vs Advance Learners', report_code: 'slow_advance_learners', needs_upload: false },
            { seq: 8, title: 'Outcome Attainment', report_code: 'outcome_attainment', needs_upload: false },
            { seq: 9, title: 'Mentoring Meetings', report_code: 'mentoring_meetings', needs_upload: false },
          ],
        }),
      facultyAToken
    );
    expect(createTmpl.status).toBe(201);
    expect(createTmpl.body.items_count).toBe(9);
    createdA.templateId = createTmpl.body.id;

    const itemByCode: Record<string, string> = {};
    for (const it of createTmpl.body.items) {
      if (it.report_code) itemByCode[it.report_code] = it.id;
    }
    createdA.itemMapJson = JSON.stringify(itemByCode);

    // Add a required manual upload item ("Add / Modify / Delete Reports to Template")
    const addUploadItem = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/template-items`)
        .send({
          template_id: createdA.templateId,
          seq: 10,
          title: 'Signed Approved Syllabus & Sample Graded Scripts (Required Upload)',
          report_code: null,
          needs_upload: true,
        }),
      facultyAToken
    );
    expect(addUploadItem.status).toBe(201);
    createdA.requiredUploadItemId = addUploadItem.body.id;

    // Add & delete a temporary item to verify Modify & Delete on template items
    const tempItem = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/template-items`)
        .send({
          template_id: createdA.templateId,
          seq: 11,
          title: 'Temporary Removable Checklist Item',
          needs_upload: true,
        })
    );
    expect(tempItem.status).toBe(201);
    const delTempItem = await asA(
      request(app.getHttpServer()).delete(`${BASE}/template-items/${tempItem.body.id}`)
    );
    expect(delTempItem.status).toBe(200);

    // Student List Report – Toggle-Based Column Control (enable mentor_name, disable phone & gender)
    const toggleRes = await asA(
      request(app.getHttpServer())
        .put(`${BASE}/template-items/${itemByCode.student_list}/student-list-toggles`)
        .send({
          toggles: {
            roll_no: true,
            admission_no: true,
            student_name: true,
            mentor_name: true,
            phone: false,
            gender: false,
          },
        }),
      facultyAToken
    );
    expect(toggleRes.status).toBe(200);
    expect(toggleRes.body.columns.enabled_columns).toEqual([
      'roll_no',
      'admission_no',
      'student_name',
      'mentor_name',
    ]);

    // Switch item 8 from outcome_attainment to co_attainment ("CO Attainment Report as Alternative to Outcome Attainment Report")
    const switchAtt = await asA(
      request(app.getHttpServer())
        .put(`${BASE}/template-items/${itemByCode.outcome_attainment}/attainment-mode`)
        .send({
          report_code: 'co_attainment',
          attainment_method: 'direct',
          target_level_threshold: 2.0,
          show_gap_analysis: true,
        }),
      facultyAToken
    );
    expect(switchAtt.status).toBe(200);
    expect(switchAtt.body.report_code).toBe('co_attainment');
    createdA.coAttainmentItemId = switchAtt.body.id;
  });

  // =========================================================================
  // 4. GENERATED REPORTS VERIFICATION (ALL 9 REPORT ENHANCEMENTS)
  // =========================================================================

  it('generates accurate live Course File reports honoring PO natural order, A/P parameter, section/sub-section questions, total sessions, question-wise attainment, slow/advance learners, and faculty-only mentoring', async () => {
    const createCf = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/files`)
        .send({
          offering_id: offeringAId,
          template_id: createdA.templateId,
          in_charge_id: facInChargeAId,
        }),
      facultyAToken
    );
    expect(createCf.status).toBe(201);
    expect(createCf.body.ready_to_complete).toBe(false);
    expect(createCf.body.missing_items_count).toBe(1);
    expect(createCf.body.in_charge_display.formatted_header_line).toContain('Course Coordinator:');
    expect(createCf.body.in_charge_display.formatted_header_line).toContain('Kavita Deshmukh');
    expect(createCf.body.in_charge_display.formatted_header_line).toContain('Co-Faculty: Sandeep Menon');
    createdA.courseFileId = createCf.body.id;

    const itemMap: Record<string, string> = JSON.parse(createdA.itemMapJson);

    // 1. Student List Report reflects Toggle-Based Column Control
    const stuListRep = await asA(
      request(app.getHttpServer()).get(`${BASE}/files/${createdA.courseFileId}/items/${itemMap.student_list}/report`)
    );
    expect(stuListRep.status).toBe(200);
    expect(stuListRep.body.enabled_columns).toEqual(['roll_no', 'admission_no', 'student_name', 'mentor_name']);
    expect(stuListRep.body.rows[0]).toHaveProperty('mentor_name');
    expect(stuListRep.body.rows[0]).not.toHaveProperty('phone');

    // 2. Syllabus Coverage Report shows Total Proposed & Completed Sessions with updated terminology
    const sylRep = await asA(
      request(app.getHttpServer()).get(`${BASE}/files/${createdA.courseFileId}/items/${itemMap.syllabus_coverage}/report`)
    );
    expect(sylRep.status).toBe(200);
    expect(sylRep.body.summary.proposed_sessions_label).toBe('Proposed Lecture Sessions');
    expect(sylRep.body.summary.total_proposed_sessions).toBe(10);
    expect(sylRep.body.summary.total_completed_sessions).toBe(2);
    expect(sylRep.body.summary.total_beyond_syllabus_sessions).toBe(1);

    // 3. Attendance Report A/P Parameter Enhancement (A_P vs P_ONLY)
    const attAp = await asA(
      request(app.getHttpServer()).get(
        `${BASE}/files/${createdA.courseFileId}/items/${itemMap.attendance_register}/report?ap_parameter=A_P`
      )
    );
    expect(attAp.status).toBe(200);
    const stu2RowAp = attAp.body.rows.find((r: any) => r.admission_no === 'ADM-CF-002');
    expect(Object.values(stu2RowAp.session_matrix)).toContain('A');
    expect(Object.values(stu2RowAp.session_matrix)).toContain('P');

    const attPOnly = await asA(
      request(app.getHttpServer()).get(
        `${BASE}/files/${createdA.courseFileId}/items/${itemMap.attendance_register}/report?ap_parameter=P_ONLY`
      )
    );
    const stu2RowPOnly = attPOnly.body.rows.find((r: any) => r.admission_no === 'ADM-CF-002');
    expect(Object.values(stu2RowPOnly.session_matrix)).not.toContain('A');

    // 4. CO-PO Mapping: Program Outcome (PO) Natural Order Dependency + Justification Display
    const coPoRep = await asA(
      request(app.getHttpServer()).get(`${BASE}/files/${createdA.courseFileId}/items/${itemMap.co_po_mapping}/report`)
    );
    expect(coPoRep.status).toBe(200);
    expect(coPoRep.body.summary.ordered_po_codes).toEqual([
      'PO1',
      'PO2',
      'PO10',
      'PO12',
      'PSO1',
      'PSO2',
    ]);
    expect(coPoRep.body.justifications.length).toBe(2);
    expect(coPoRep.body.justifications[0].justification).toContain('Direct analytical derivation');

    // 5. Section & Sub-Section Wise Question Paper Structure
    const qpRep = await asA(
      request(app.getHttpServer()).get(
        `${BASE}/files/${createdA.courseFileId}/items/${itemMap.question_paper_structure}/report`
      )
    );
    expect(qpRep.status).toBe(200);
    expect(qpRep.body.sections_hierarchy.length).toBe(2);
    expect(qpRep.body.sections_hierarchy[0].sub_sections[0].sub_section_title).toBe('Sub-Section A1');

    // 6. Enhanced Result Analysis with Question-Wise Performance & Attainment
    const raRep = await asA(
      request(app.getHttpServer()).get(`${BASE}/files/${createdA.courseFileId}/items/${itemMap.result_analysis}/report`)
    );
    expect(raRep.status).toBe(200);
    expect(raRep.body.rows[0].appeared).toBe(2);
    expect(raRep.body.question_wise_attainment.length).toBe(2);
    expect(raRep.body.question_wise_attainment[0].co_code).toBe('CO1');

    // 7. Slow vs Advance Learner Report – Course File Integration
    const learnerRep = await asA(
      request(app.getHttpServer()).get(
        `${BASE}/files/${createdA.courseFileId}/items/${itemMap.slow_advance_learners}/report`
      )
    );
    expect(learnerRep.status).toBe(200);
    expect(learnerRep.body.summary.slow_learners_count).toBe(1);
    expect(learnerRep.body.summary.advanced_learners_count).toBe(1);

    // 8. Course-wise CO Attainment Report (Alternative to Outcome Attainment) with direct parameter
    const coAttRep = await asA(
      request(app.getHttpServer()).get(
        `${BASE}/files/${createdA.courseFileId}/items/${createdA.coAttainmentItemId}/report`
      )
    );
    expect(coAttRep.status).toBe(200);
    expect(coAttRep.body.is_alternative_to_outcome_attainment).toBe(true);
    expect(coAttRep.body.rows[0].selected_method_value).toBe('2.60');
    expect(coAttRep.body.rows[0].status).toBe('Target Attained');

    // 9. Mentoring Meetings: ONLY faculty-assigned mentoring meetings displayed in course file
    const mentRep = await asA(
      request(app.getHttpServer()).get(
        `${BASE}/files/${createdA.courseFileId}/items/${itemMap.mentoring_meetings}/report`
      )
    );
    expect(mentRep.status).toBe(200);
    expect(mentRep.body.rows.length).toBe(1);
    expect(mentRep.body.rows[0].agenda).toBe('IN_CHARGE_MENTORING_AGENDA_VISIBLE');
    expect(JSON.stringify(mentRep.body.rows)).not.toContain('OTHER_FACULTY_MENTORING_AGENDA_EXCLUDED');
  });

  // =========================================================================
  // 5. BUSINESS RULE: COMPLETION REQUIRES ALL ITEMS + ISSUES CERTIFICATE
  // =========================================================================

  it('enforces Business Rule: blocks completion until every required item has a report or upload, then issues numbered Completion Certificate PDF', async () => {
    // 1. Attempting completion while required upload item 10 is missing must fail with 400 COURSE_FILE_INCOMPLETE
    const prematureComplete = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/files/${createdA.courseFileId}/complete`)
        .send({}),
      facultyAToken
    );
    expect(prematureComplete.status).toBe(400);
    expect(prematureComplete.body.code).toBe('COURSE_FILE_INCOMPLETE');

    // 2. PostgreSQL trigger defense-in-depth must also block marking completed_at/submitted in SQL without upload
    await expect(
      withTenantTransaction(collegeAId, async ({ query }) => {
        await query(
          `UPDATE course_file SET status = 'submitted', completed_at = now() WHERE id = $1`,
          [Number(createdA.courseFileId)]
        );
      })
    ).rejects.toThrow(/COURSE_FILE_INCOMPLETE/);

    // 3. Upload the required document for Section 10
    const uploadEntry = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/entries`)
        .send({
          course_file_id: createdA.courseFileId,
          item_id: createdA.requiredUploadItemId,
          file_name: 'hod_signed_os_syllabus_and_sample_scripts.pdf',
          notes: 'Attached signed syllabus and 3 graded scripts.',
        }),
      facultyAToken
    );
    expect(uploadEntry.status).toBe(201);
    expect(uploadEntry.body.ready_to_complete).toBe(true);
    expect(uploadEntry.body.missing_items_count).toBe(0);

    // 4. Complete Course File -> issues numbered Completion Certificate PDF!
    const completedRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/files/${createdA.courseFileId}/complete`)
        .send({ remarks: 'All 10 checklist items verified.' }),
      facultyAToken
    );
    expect(completedRes.status).toBe(201);
    expect(completedRes.body.course_file.status).toBe('submitted');
    expect(completedRes.body.course_file.certificate_file_id).toBeTruthy();
    expect(completedRes.body.certificate.certificate_no).toMatch(/^CFCC-\d{5}$/);

    // Verify worker renders the Completion Certificate template to valid %PDF-1.4
    const workerCertPdf = await renderDocumentTemplateToPdf({
      institutionId: collegeAId,
      exportJobId: completedRes.body.certificate.export_job_id,
      templateId: completedRes.body.certificate.template_id,
      orientation: completedRes.body.certificate.orientation,
      renderedHtml: completedRes.body.certificate.rendered_html,
    });
    expect(workerCertPdf.status).toBe('done');
    expect(Buffer.from(workerCertPdf.pdfBase64, 'base64').toString('utf8').startsWith('%PDF-1.4')).toBe(true);

    // 5. Faculty cannot verify (requires course_file.course_file.approve); HOD/Admin verifies
    const facVerify = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/files/${createdA.courseFileId}/verify`)
        .send({ decision: 'verified' }),
      facultyAToken
    );
    expect(facVerify.status).toBe(403);

    const admVerify = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/files/${createdA.courseFileId}/verify`)
        .send({ decision: 'verified' })
    );
    expect(admVerify.status).toBe(201);
    expect(admVerify.body.course_file.status).toBe('verified');
  });

  // =========================================================================
  // 6. IMPORTS, EXPORTS, CONSOLIDATED DOSSIER PRINT (PAGE NUMBERING NOTICE) & AUDIT LOG
  // =========================================================================

  it('supports CSV templates, validation error CSVs, round-trip imports, filtered exports, consolidated print with page numbering notice, and audit_log', async () => {
    const tmplCsv = await asA(request(app.getHttpServer()).get(`${BASE}/templates/import/template`));
    expect(tmplCsv.status).toBe(200);
    expect(tmplCsv.text).toContain('name,is_active,item_specs');

    const impTmpl = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/templates/import`)
        .send({
          csv: [
            'name,is_active,item_specs',
            '"Imported Seminar Course File Template",true,"1:Student Roster:student_list:false"',
            '"Invalid Template Bad Code",true,"1:Broken Report:non_existent_report:false"',
          ].join('\n'),
        })
    );
    expect(impTmpl.status).toBe(201);
    expect(impTmpl.body.ok_rows).toBe(1);
    expect(impTmpl.body.error_rows).toBe(1);

    const errCsv = await asA(
      request(app.getHttpServer()).get(`${BASE}/import-jobs/${impTmpl.body.import_job_id}/errors`)
    );
    expect(errCsv.status).toBe(200);
    expect(errCsv.text).toContain('Invalid report_code');

    const expFiles = await asA(
      request(app.getHttpServer()).get(`${BASE}/files/export?status=verified`)
    );
    expect(expFiles.status).toBe(200);
    expect(expFiles.body.total).toBe(1);
    expect(expFiles.body.csv).toContain('CSE-501');

    // Consolidated Course File Print includes Page Numbering Technical Limitation Notice & Section Index
    const printDossier = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/print`)
        .send({
          print_type: 'consolidated_dossier',
          course_file_id: createdA.courseFileId,
        })
    );
    expect(printDossier.status).toBe(201);
    expect(printDossier.body.automatic_page_numbering_applied).toBe(false);
    expect(printDossier.body.page_numbering_notice).toContain('page numbering');
    expect(printDossier.body.rendered_html).toContain('Section Index Note:');

    await withTenantTransaction(collegeAId, async ({ query }) => {
      const aud = await query(
        `SELECT COUNT(*)::int AS cnt FROM audit_log WHERE entity LIKE 'course-file.%'`
      );
      expect(aud.rows[0].cnt).toBeGreaterThan(5);
    });
  });

  // =========================================================================
  // 7. TWO-COLLEGE RLS ISOLATION ACROSS ALL 4 TABLES & ALL ENDPOINTS
  // =========================================================================

  it('enforces strict two-college RLS isolation across all 4 course_file tables and API endpoints', async () => {
    await withTenantTransaction(collegeAId, async ({ query }) => {
      const t1 = await query(`SELECT id FROM course_file_template WHERE id = $1`, [
        Number(createdB.templateId),
      ]);
      expect(t1.rows.length).toBe(0);

      const t2 = await query(`SELECT id FROM course_file_template_item WHERE id = $1`, [
        Number(createdB.itemId),
      ]);
      expect(t2.rows.length).toBe(0);

      const t3 = await query(`SELECT id FROM course_file WHERE id = $1`, [
        Number(createdB.courseFileId),
      ]);
      expect(t3.rows.length).toBe(0);

      const t4 = await query(`SELECT id FROM course_file_entry WHERE id = $1`, [
        Number(createdB.entryId),
      ]);
      expect(t4.rows.length).toBe(0);
    });

    const getTmplB = await asA(
      request(app.getHttpServer()).get(`${BASE}/templates/${createdB.templateId}`)
    );
    expect(getTmplB.status).toBe(404);

    const getItemB = await asA(
      request(app.getHttpServer()).get(`${BASE}/template-items/${createdB.itemId}`)
    );
    expect(getItemB.status).toBe(404);

    const getCfB = await asA(
      request(app.getHttpServer()).get(`${BASE}/files/${createdB.courseFileId}`)
    );
    expect(getCfB.status).toBe(404);

    const getEntryB = await asA(
      request(app.getHttpServer()).get(`${BASE}/entries/${createdB.entryId}`)
    );
    expect(getEntryB.status).toBe(404);

    const delCfB = await asA(
      request(app.getHttpServer()).delete(`${BASE}/files/${createdB.courseFileId}`)
    );
    expect(delCfB.status).toBe(404);

    // College B's own admin still reads its Course File intact
    const okB = await request(app.getHttpServer())
      .get(`${BASE}/files/${createdB.courseFileId}`)
      .set('Host', HOST_B)
      .set('Authorization', `Bearer ${adminBToken}`);
    expect(okB.status).toBe(200);
    expect(okB.body.course_code).toBe('IT-101');
  });
});
