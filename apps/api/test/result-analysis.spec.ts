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
const BASE = '/api/v1/result-analysis';
const HOST_A = 'ra-a.test';
const HOST_B = 'ra-b.test';

async function cleanupResultAnalysisColleges(query: any) {
  const insts = await query("SELECT id FROM institution WHERE code IN ('test_ra_a', 'test_ra_b')");
  const ids = insts.rows.map((r: any) => r.id);
  if (ids.length === 0) return;
  const del = (sql: string) => query(sql, [ids]);

  await del('DELETE FROM audit_log WHERE institution_id = ANY($1)');
  await del('DELETE FROM login_activity WHERE institution_id = ANY($1)');
  await del('DELETE FROM notification WHERE institution_id = ANY($1)');
  await del('DELETE FROM user_screen_preference WHERE institution_id = ANY($1)');
  await del('DELETE FROM module_setting WHERE institution_id = ANY($1)');
  await del('DELETE FROM workflow_action WHERE institution_id = ANY($1)');
  await del('DELETE FROM workflow_instance WHERE institution_id = ANY($1)');
  await del('DELETE FROM workflow_definition WHERE institution_id = ANY($1)');
  await del('DELETE FROM result_update_request WHERE institution_id = ANY($1)');
  await del('DELETE FROM result_sheet WHERE institution_id = ANY($1)');
  await del('DELETE FROM exam_module_template_user WHERE institution_id = ANY($1)');
  await del('DELETE FROM exam_module_template WHERE institution_id = ANY($1)');
  await del('DELETE FROM attainment_result WHERE institution_id = ANY($1)');
  await del('DELETE FROM question_score WHERE institution_id = ANY($1)');
  await del('DELETE FROM exam_attempt WHERE institution_id = ANY($1)');
  await del('DELETE FROM paper_question WHERE institution_id = ANY($1)');
  await del('DELETE FROM paper_set WHERE institution_id = ANY($1)');
  await del('DELETE FROM exam_paper WHERE institution_id = ANY($1)');
  await del('DELETE FROM exam WHERE institution_id = ANY($1)');
  await del('DELETE FROM learner_level_rule WHERE institution_id = ANY($1)');
  await del('DELETE FROM question WHERE institution_id = ANY($1)');
  await del('DELETE FROM co_po_map WHERE institution_id = ANY($1)');
  await del('DELETE FROM performance_indicator WHERE institution_id = ANY($1)');
  await del('DELETE FROM program_outcome WHERE institution_id = ANY($1)');
  await del('DELETE FROM course_outcome WHERE institution_id = ANY($1)');
  await del('DELETE FROM syllabus_unit WHERE institution_id = ANY($1)');
  await del('DELETE FROM attendance_record WHERE institution_id = ANY($1)');
  await del('DELETE FROM class_session WHERE institution_id = ANY($1)');
  await del('DELETE FROM guardian WHERE institution_id = ANY($1)');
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

describe('Prompt 26: Result analysis (result_analysis) Module Suite', () => {
  let app: INestApplication;

  let collegeAId: string;
  let collegeBId: string;

  let courseAId: string;
  let offeringAId: string;
  let sectionAId: string;
  let co1AId: string;
  let co2AId: string;
  let student1AId: string;
  let student2AId: string;
  let student3AId: string;
  let facAUserId: string;

  let adminAToken: string;
  let facultyAToken: string;
  let studentAToken: string;
  let parentAToken: string;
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
    let facAPersonId = '';
    let stu1AUserId = '';
    let stu1APersonId = '';
    let parAUserId = '';
    let parAPersonId = '';
    let restAUserId = '';
    let restAPersonId = '';
    let adminBUserId = '';
    let adminBPersonId = '';

    let facPerms: string[] = [];
    let learnerPerms: string[] = [];

    await withPlatformTransaction(async ({ query }) => {
      await cleanupResultAnalysisColleges(query);

      // ----------------- COLLEGE A (starts with result_analysis OFF by default) -----------------
      const instA = await query(
        `INSERT INTO institution (code, name, type, status)
         VALUES ('test_ra_a', 'Result Analysis Autonomous College A', 'autonomous_college', 'active')
         RETURNING id`
      );
      collegeAId = String(instA.rows[0].id);

      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeAId,
        HOST_A,
      ]);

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
         VALUES ($1, $2, 'Semester 4', 4, '2026-07-01', '2026-12-31') RETURNING id`,
        [collegeAId, ayA.rows[0].id]
      );
      const termAId = String(tA.rows[0].id);

      const dA = await query(
        `INSERT INTO department (institution_id, code, name)
         VALUES ($1, 'CSE', 'Computer Science & Engineering') RETURNING id`,
        [collegeAId]
      );
      const deptAId = String(dA.rows[0].id);

      const pA = await query(
        `INSERT INTO program (institution_id, department_id, code, name, level, duration_terms, sanctioned_intake, is_active)
         VALUES ($1, $2, 'BTECH-CSE', 'B.Tech Computer Science', 'ug', 8, 120, true) RETURNING id`,
        [collegeAId, deptAId]
      );
      const progAId = String(pA.rows[0].id);

      const bA = await query(
        `INSERT INTO batch (institution_id, program_id, start_year, end_year)
         VALUES ($1, $2, 2025, 2029) RETURNING id`,
        [collegeAId, progAId]
      );
      const secA = await query(
        `INSERT INTO section (institution_id, batch_id, term_id, name)
         VALUES ($1, $2, $3, 'Division A') RETURNING id`,
        [collegeAId, bA.rows[0].id, termAId]
      );
      sectionAId = String(secA.rows[0].id);

      const cA = await query(
        `INSERT INTO course (institution_id, department_id, code, title, course_type, course_kind, credits)
         VALUES ($1, $2, 'CSE-401', 'Database Management Systems', 'theory', 'theory', 4.0) RETURNING id`,
        [collegeAId, deptAId]
      );
      courseAId = String(cA.rows[0].id);

      const offA = await query(
        `INSERT INTO course_offering (institution_id, course_id, term_id, section_id, status)
         VALUES ($1, $2, $3, $4, 'running') RETURNING id`,
        [collegeAId, courseAId, termAId, sectionAId]
      );
      offeringAId = String(offA.rows[0].id);

      // Course Outcomes & Program Outcomes + CO-PO Map for Average PO Attainment Calculation
      const co1 = await query(
        `INSERT INTO course_outcome (institution_id, course_id, code, statement, bloom_level, target_pct)
         VALUES ($1, $2, 'CO1', 'Design normalized relational schemas and B+ tree indexes.', 3, 60) RETURNING id`,
        [collegeAId, courseAId]
      );
      co1AId = String(co1.rows[0].id);

      const co2 = await query(
        `INSERT INTO course_outcome (institution_id, course_id, code, statement, bloom_level, target_pct)
         VALUES ($1, $2, 'CO2', 'Analyze ACID transaction concurrency and serializability.', 4, 60) RETURNING id`,
        [collegeAId, courseAId]
      );
      co2AId = String(co2.rows[0].id);

      const po1 = await query(
        `INSERT INTO program_outcome (institution_id, program_id, code, kind, statement, is_active)
         VALUES ($1, $2, 'PO1', 'PO', 'Engineering knowledge', true) RETURNING id`,
        [collegeAId, progAId]
      );
      const po2 = await query(
        `INSERT INTO program_outcome (institution_id, program_id, code, kind, statement, is_active)
         VALUES ($1, $2, 'PO2', 'PO', 'Problem analysis', true) RETURNING id`,
        [collegeAId, progAId]
      );
      await query(
        `INSERT INTO co_po_map (institution_id, co_id, po_id, strength)
         VALUES ($1, $2, $4, 3), ($1, $2, $5, 2), ($1, $3, $4, 2), ($1, $3, $5, 3)`,
        [collegeAId, co1AId, co2AId, po1.rows[0].id, po2.rows[0].id]
      );

      // Persons, Employee, 3 Students, Parent & Users
      const pAdmin = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Vikram', 'DeanA', 'admin@ra-a.test') RETURNING id`,
        [collegeAId]
      );
      adminAPersonId = String(pAdmin.rows[0].id);

      const pFac = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Ananya', 'ProfA', 'faculty@ra-a.test') RETURNING id`,
        [collegeAId]
      );
      facAPersonId = String(pFac.rows[0].id);

      const empA = await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type)
         VALUES ($1, $2, 'EMP-RA-01', $3, 'Associate Professor', 'teaching') RETURNING id`,
        [collegeAId, facAPersonId, deptAId]
      );
      await query(
        `INSERT INTO offering_faculty (institution_id, offering_id, employee_id, role, from_date)
         VALUES ($1, $2, $3, 'primary', '2026-07-01')`,
        [collegeAId, offeringAId, empA.rows[0].id]
      );

      const pStu1 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Aarav', 'Kulkarni', 'aarav@ra-a.test') RETURNING id`,
        [collegeAId]
      );
      stu1APersonId = String(pStu1.rows[0].id);

      const pStu2 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Diya', 'Menon', 'diya@ra-a.test') RETURNING id`,
        [collegeAId]
      );
      const pStu3 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Rohan', 'Patil', 'rohan@ra-a.test') RETURNING id`,
        [collegeAId]
      );
      const pPar = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Suresh', 'Kulkarni', 'parent@ra-a.test') RETURNING id`,
        [collegeAId]
      );
      parAPersonId = String(pPar.rows[0].id);

      const pRest = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Clerk', 'NoAccess', 'clerk@ra-a.test') RETURNING id`,
        [collegeAId]
      );
      restAPersonId = String(pRest.rows[0].id);

      const s1 = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, erp_id, prn, roll_no, status)
         VALUES ($1, $2, 'ADM-RA-01', 'ERP-RA-001', 'PRN2026RA01', '01', 'active') RETURNING id`,
        [collegeAId, stu1APersonId]
      );
      student1AId = String(s1.rows[0].id);

      const s2 = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, erp_id, prn, roll_no, status)
         VALUES ($1, $2, 'ADM-RA-02', 'ERP-RA-002', 'PRN2026RA02', '02', 'active') RETURNING id`,
        [collegeAId, pStu2.rows[0].id]
      );
      student2AId = String(s2.rows[0].id);

      const s3 = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, erp_id, prn, roll_no, status)
         VALUES ($1, $2, 'ADM-RA-03', 'ERP-RA-003', 'PRN2026RA03', '03', 'active') RETURNING id`,
        [collegeAId, pStu3.rows[0].id]
      );
      student3AId = String(s3.rows[0].id);

      await query(
        `INSERT INTO student_enrollment (institution_id, student_id, section_id, roll_no, status)
         VALUES ($1, $2, $5, '01', 'active'), ($1, $3, $5, '02', 'active'), ($1, $4, $5, '03', 'active')`,
        [collegeAId, student1AId, student2AId, student3AId, sectionAId]
      );

      await query(
        `INSERT INTO guardian (institution_id, person_id, student_id, relation)
         VALUES ($1, $2, $3, 'Father')`,
        [collegeAId, parAPersonId, student1AId]
      );

      // Users & Roles
      const uAdmin = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin@ra-a.test', $3, 'active') RETURNING id`,
        [collegeAId, adminAPersonId, pwHash]
      );
      adminAUserId = String(uAdmin.rows[0].id);

      const uFac = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'faculty@ra-a.test', $3, 'active') RETURNING id`,
        [collegeAId, facAPersonId, pwHash]
      );
      facAUserId = String(uFac.rows[0].id);

      const uStu = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'aarav@ra-a.test', $3, 'active') RETURNING id`,
        [collegeAId, stu1APersonId, pwHash]
      );
      stu1AUserId = String(uStu.rows[0].id);

      const uPar = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'parent@ra-a.test', $3, 'active') RETURNING id`,
        [collegeAId, parAPersonId, pwHash]
      );
      parAUserId = String(uPar.rows[0].id);

      const uRest = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'clerk@ra-a.test', $3, 'active') RETURNING id`,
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
        `INSERT INTO role (institution_id, code, name) VALUES ($1, 'clerk', 'Clerk') RETURNING id`,
        [collegeAId]
      );

      await query(
        `INSERT INTO user_role (institution_id, user_id, role_id)
         VALUES ($1, $2, $7), ($1, $3, $8), ($1, $4, $9), ($1, $5, $9), ($1, $6, $10)`,
        [
          collegeAId,
          adminAUserId,
          facAUserId,
          stu1AUserId,
          parAUserId,
          restAUserId,
          rAdmin.rows[0].id,
          rFac.rows[0].id,
          rStu.rows[0].id,
          rRest.rows[0].id,
        ]
      );

      const facPermRes = await query(
        `SELECT id, code FROM permission
         WHERE code LIKE 'result_analysis.%'
           AND code NOT IN ('result_analysis.settings.configure', 'result_analysis.result_update_request.approve')`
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
        `SELECT id, code FROM permission WHERE code LIKE 'result_analysis.%.view'`
      );
      learnerPerms = stuPermRes.rows.map((r: any) => r.code);
      for (const p of stuPermRes.rows) {
        await query(`INSERT INTO role_permission (institution_id, role_id, permission_id) VALUES ($1, $2, $3)`, [
          collegeAId,
          rStu.rows[0].id,
          p.id,
        ]);
      }

      // ----------------- COLLEGE B (Affiliated College with result_analysis ON + own records) -----------------
      const instB = await query(
        `INSERT INTO institution (code, name, type, status)
         VALUES ('test_ra_b', 'Result Analysis Affiliated College B', 'affiliated_college', 'active')
         RETURNING id`
      );
      collegeBId = String(instB.rows[0].id);

      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeBId,
        HOST_B,
      ]);

      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'course_management', true), ($1, 'result_analysis', true)`,
        [collegeBId]
      );

      const ayB = await query(
        `INSERT INTO academic_year (institution_id, label, starts_on, ends_on, is_current)
         VALUES ($1, '2026-27', '2026-06-01', '2027-05-31', true) RETURNING id`,
        [collegeBId]
      );
      const tB = await query(
        `INSERT INTO term (institution_id, academic_year_id, name, seq, starts_on, ends_on)
         VALUES ($1, $2, 'Semester 2', 2, '2026-07-01', '2026-12-31') RETURNING id`,
        [collegeBId, ayB.rows[0].id]
      );
      const dB = await query(
        `INSERT INTO department (institution_id, code, name)
         VALUES ($1, 'IT', 'Information Technology') RETURNING id`,
        [collegeBId]
      );
      const cB = await query(
        `INSERT INTO course (institution_id, department_id, code, title, course_type, course_kind, credits)
         VALUES ($1, $2, 'IT-202', 'Operating Systems', 'theory', 'theory', 4.0) RETURNING id`,
        [collegeBId, dB.rows[0].id]
      );
      const offB = await query(
        `INSERT INTO course_offering (institution_id, course_id, term_id, status)
         VALUES ($1, $2, $3, 'running') RETURNING id`,
        [collegeBId, cB.rows[0].id, tB.rows[0].id]
      );
      createdB.offeringId = String(offB.rows[0].id);

      const pAdminB = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Principal', 'CollegeB', 'admin@ra-b.test') RETURNING id`,
        [collegeBId]
      );
      adminBPersonId = String(pAdminB.rows[0].id);

      const uAdminB = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin@ra-b.test', $3, 'active') RETURNING id`,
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

      // Seed rows in every module-owned table for College B to test cross-tenant isolation
      const tmplB = await query(
        `INSERT INTO exam_module_template (institution_id, name, modules, is_active)
         VALUES ($1, 'College B Confidential Template', '[{"id":"m1","name":"UT1","max":20,"kind":"theory"}]'::jsonb, true)
         RETURNING id`,
        [collegeBId]
      );
      createdB.templateId = String(tmplB.rows[0].id);

      await query(
        `INSERT INTO exam_module_template_user (institution_id, template_id, user_id)
         VALUES ($1, $2, $3)`,
        [collegeBId, createdB.templateId, adminBUserId]
      );

      const exB = await query(
        `INSERT INTO exam (institution_id, term_id, offering_id, name, category, scheme, mode, status, created_by)
         VALUES ($1, $2, $3, 'College B Confidential Internal Test', 'internal', 'regular', 'offline', 'published', $4)
         RETURNING id`,
        [collegeBId, tB.rows[0].id, createdB.offeringId, adminBUserId]
      );
      createdB.examId = String(exB.rows[0].id);

      const epB = await query(
        `INSERT INTO exam_paper (institution_id, exam_id, offering_id, max_marks, pass_marks)
         VALUES ($1, $2, $3, 20.00, 8.00) RETURNING id`,
        [collegeBId, createdB.examId, createdB.offeringId]
      );
      createdB.paperId = String(epB.rows[0].id);

      const psB = await query(
        `INSERT INTO paper_set (institution_id, paper_id, label) VALUES ($1, $2, 'A') RETURNING id`,
        [collegeBId, createdB.paperId]
      );
      createdB.setId = String(psB.rows[0].id);

      const qB = await query(
        `INSERT INTO question (institution_id, course_id, qtype, body, default_marks, is_active)
         VALUES ($1, $2, 'descriptive', 'College B Secret Question', 10.00, true) RETURNING id`,
        [collegeBId, cB.rows[0].id]
      );
      createdB.questionId = String(qB.rows[0].id);

      await query(
        `INSERT INTO paper_question (institution_id, set_id, question_id, seq, marks)
         VALUES ($1, $2, $3, 1, 10.00)`,
        [collegeBId, createdB.setId, createdB.questionId]
      );

      const pStuB = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'StuB', 'One', 'stub@ra-b.test') RETURNING id`,
        [collegeBId]
      );
      const stuB = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, status)
         VALUES ($1, $2, 'ADM-B-01', 'active') RETURNING id`,
        [collegeBId, pStuB.rows[0].id]
      );
      const attB = await query(
        `INSERT INTO exam_attempt (institution_id, paper_id, set_id, student_id, status, total_marks)
         VALUES ($1, $2, $3, $4, 'graded', 9.00) RETURNING id`,
        [collegeBId, createdB.paperId, createdB.setId, stuB.rows[0].id]
      );
      await query(
        `INSERT INTO question_score (institution_id, attempt_id, question_id, marks)
         VALUES ($1, $2, $3, 9.00)`,
        [collegeBId, attB.rows[0].id, createdB.questionId]
      );

      const rsB = await query(
        `INSERT INTO result_sheet (institution_id, offering_id, template_id, columns, round_off, score_out_of, published_at)
         VALUES ($1, $2, $3, '{"title":"College B Sheet"}'::jsonb, 0, 25.00, now()) RETURNING id`,
        [collegeBId, createdB.offeringId, createdB.templateId]
      );
      createdB.sheetId = String(rsB.rows[0].id);

      const rurB = await query(
        `INSERT INTO result_update_request (institution_id, result_sheet_id, requested_by, reason, status)
         VALUES ($1, $2, $3, 'College B request', 'pending') RETURNING id`,
        [collegeBId, createdB.sheetId, adminBUserId]
      );
      createdB.requestId = String(rurB.rows[0].id);

      await query(
        `INSERT INTO attainment_result (institution_id, offering_id, outcome_type, outcome_id, method, value)
         VALUES ($1, $2, 'CO', 1, 'final', 2.40)`,
        [collegeBId, createdB.offeringId]
      );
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

    studentAToken = jwt.sign(
      {
        userId: stu1AUserId,
        personId: stu1APersonId,
        institutionId: collegeAId,
        roles: ['Student'],
        permissions: learnerPerms,
      },
      JWT_SECRET,
      { expiresIn: '2h' }
    );

    parentAToken = jwt.sign(
      {
        userId: parAUserId,
        personId: parAPersonId,
        institutionId: collegeAId,
        roles: ['Parent'],
        permissions: learnerPerms,
      },
      JWT_SECRET,
      { expiresIn: '2h' }
    );

    restrictedAToken = jwt.sign(
      {
        userId: restAUserId,
        personId: restAPersonId,
        institutionId: collegeAId,
        roles: ['Clerk'],
        permissions: [],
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
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  }, 60000);

  afterAll(async () => {
    if (app) await app.close();
    try {
      await withPlatformTransaction(async ({ query }) => {
        await cleanupResultAnalysisColleges(query);
      });
    } catch {
      // ignore cleanup errors
    }
    await closePools();
  });

  // =========================================================================
  // 1. MODULE SWITCH & OFF-BY-DEFAULT GUARD (MODULE_DISABLED)
  // =========================================================================

  it('1. hides result_analysis in navigation and returns 403 MODULE_DISABLED on all endpoints when off, then enables cleanly', async () => {
    const navOff = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    expect(navOff.status).toBe(200);
    const codesOff = navOff.body.suites.flatMap((s: any) => s.modules.map((m: any) => m.code));
    expect(codesOff).not.toContain('result_analysis');

    for (const ep of [
      `${BASE}/overview`,
      `${BASE}/exams`,
      `${BASE}/result-sheets`,
      `${BASE}/templates`,
      `${BASE}/outcomes`,
      `${BASE}/reports`,
      `${BASE}/student/portal`,
    ]) {
      const blocked = await asA(request(app.getHttpServer()).get(ep));
      expect(blocked.status).toBe(403);
      expect(blocked.body.code).toBe('MODULE_DISABLED');
    }

    // Switch result_analysis ON for College A
    await withPlatformTransaction(async ({ query }) => {
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'result_analysis', true)
         ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
        [collegeAId]
      );
    });

    const navOn = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    expect(navOn.status).toBe(200);
    const codesOn = navOn.body.suites.flatMap((s: any) => s.modules.map((m: any) => m.code));
    expect(codesOn).toContain('result_analysis');
  });

  // =========================================================================
  // 2. ROLE-BASED PERMISSIONS
  // =========================================================================

  it('2. enforces granular permissions across College Admin, Faculty, Student, Parent, and Restricted roles', async () => {
    // Restricted user with 0 permissions gets 403
    const restDenied = await asA(request(app.getHttpServer()).get(`${BASE}/overview`), restrictedAToken);
    expect(restDenied.status).toBe(403);

    // Student & Parent can view portals & sheets, but cannot create exams or configure settings
    const stuView = await asA(request(app.getHttpServer()).get(`${BASE}/student/portal`), studentAToken);
    expect(stuView.status).toBe(200);

    const parView = await asA(request(app.getHttpServer()).get(`${BASE}/parent/portal`), parentAToken);
    expect(parView.status).toBe(200);

    const stuBlockedCreate = await asA(
      request(app.getHttpServer()).post(`${BASE}/exams`).send({ offering_id: offeringAId, name: 'Blocked' }),
      studentAToken
    );
    expect(stuBlockedCreate.status).toBe(403);

    // Faculty cannot configure settings or approve result_update_requests
    const facBlockedSettings = await asA(
      request(app.getHttpServer()).put(`${BASE}/settings`).send({ default_round_off: 1 }),
      facultyAToken
    );
    expect(facBlockedSettings.status).toBe(403);

    // Admin can configure settings & column types
    const adminSettings = await asA(
      request(app.getHttpServer()).put(`${BASE}/settings`).send({ default_round_off: 0, default_score_out_of: '25.00' })
    );
    expect(adminSettings.status).toBe(200);
    expect(adminSettings.body.default_score_out_of).toBe('25.00');
  });

  // =========================================================================
  // 3. EXAM MODULES (THEORY & PRACTICAL), QUESTION PAPER, IMAGE PX & QUALITY
  // =========================================================================

  it('3. builds Theory & Practical exam modules, question papers with 5 question types, custom image_px, quality report, and copies', async () => {
    // 3a. Faculty creates Theory Subject Internal Exam Module
    const theoryRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/exams`).send({
        offering_id: offeringAId,
        name: 'Internal Unit Test 1 (Theory) — Relational Design & Transactions',
        subject_kind: 'theory',
        category: 'internal',
        max_marks: '20.00',
        pass_marks: '8.00',
        duration_min: 60,
        status: 'published',
        show_result_to_students: true,
        show_marks_without_decimal: true,
      }),
      facultyAToken
    );
    expect(theoryRes.status).toBe(201);
    expect(theoryRes.body.subject_kind).toBe('theory');
    expect(theoryRes.body.paper_sets.length).toBe(1);
    createdA.theoryExamId = theoryRes.body.id;
    createdA.theorySetId = theoryRes.body.paper_sets[0].id;

    // 3b. Faculty creates Practical Subject Internal Exam Module
    const pracRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/exams`).send({
        offering_id: offeringAId,
        name: 'Internal Practical Lab Viva 1 — SQL & Indexing Lab',
        subject_kind: 'practical',
        category: 'practical',
        max_marks: '10.00',
        pass_marks: '4.00',
        duration_min: 90,
        status: 'published',
        show_result_to_students: true,
      }),
      facultyAToken
    );
    expect(pracRes.status).toBe(201);
    expect(pracRes.body.subject_kind).toBe('practical');
    createdA.pracExamId = pracRes.body.id;

    // 3c. Save instructions, sections, header customization & supportive attachment
    const cfgRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/exams/${createdA.theoryExamId}/paper-config`)
        .send({
          instructions: 'Attempt all 5 questions across Section A and Section B.',
          sections: [
            { id: 'sec_a', title: 'Section A — Objective' },
            { id: 'sec_b', title: 'Section B — Descriptive' },
          ],
          header_config: { exam_subtitle: 'CIE-1 Autonomous Assessment' },
          show_marks_without_decimal: true,
        }),
      facultyAToken
    );
    expect(cfgRes.status).toBe(201);
    expect(cfgRes.body.sections.length).toBe(2);

    const attRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/exams/${createdA.theoryExamId}/attachments`)
        .send({ file_name: 'dbms_ut1_rubric.pdf' }),
      facultyAToken
    );
    expect(attRes.status).toBe(201);
    expect(attRes.body.attachments[0].file_name).toBe('dbms_ut1_rubric.pdf');

    // 3d. Add all 5 question types (Single Choice, Multiple Choice, True/False, One Word, Descriptive with custom image_px)
    const q1 = await asA(
      request(app.getHttpServer()).post(`${BASE}/questions`).send({
        course_id: courseAId,
        co_id: co1AId,
        bloom_level: 2,
        qtype: 'mcq_single',
        body: 'Which normal form eliminates transitive functional dependencies?',
        options: [
          { key: 'A', text: '3NF' },
          { key: 'B', text: '1NF' },
        ],
        answer_key: { answer: 'A' },
        marks: '2.00',
        set_id: createdA.theorySetId,
        section_id: 'sec_a',
      }),
      facultyAToken
    );
    expect(q1.status).toBe(201);
    createdA.q1Id = q1.body.id;

    const q2 = await asA(
      request(app.getHttpServer()).post(`${BASE}/questions`).send({
        course_id: courseAId,
        co_id: co1AId,
        bloom_level: 3,
        qtype: 'mcq_multi',
        body: 'Select all ACID properties of database transactions:',
        options: [
          { key: 'A', text: 'Atomicity' },
          { key: 'B', text: 'Consistency' },
          { key: 'C', text: 'Isolation' },
          { key: 'D', text: 'Durability' },
        ],
        answer_key: { answer: ['A', 'B', 'C', 'D'] },
        marks: '3.00',
        set_id: createdA.theorySetId,
        section_id: 'sec_a',
      }),
      facultyAToken
    );
    expect(q2.status).toBe(201);
    createdA.q2Id = q2.body.id;

    const q3 = await asA(
      request(app.getHttpServer()).post(`${BASE}/questions`).send({
        course_id: courseAId,
        co_id: co2AId,
        bloom_level: 1,
        qtype: 'true_false',
        body: 'Strict Two-Phase Locking prevents cascading rollbacks.',
        answer_key: { answer: true },
        marks: '2.00',
        set_id: createdA.theorySetId,
        section_id: 'sec_a',
      }),
      facultyAToken
    );
    expect(q3.status).toBe(201);
    createdA.q3Id = q3.body.id;

    const q4 = await asA(
      request(app.getHttpServer()).post(`${BASE}/questions`).send({
        course_id: courseAId,
        co_id: co2AId,
        bloom_level: 2,
        qtype: 'one_word',
        body: 'Name the graph constructed to test conflict serializability of a schedule.',
        answer_key: { answer: 'Precedence' },
        marks: '3.00',
        set_id: createdA.theorySetId,
        section_id: 'sec_a',
      }),
      facultyAToken
    );
    expect(q4.status).toBe(201);
    createdA.q4Id = q4.body.id;

    const q5 = await asA(
      request(app.getHttpServer()).post(`${BASE}/questions`).send({
        course_id: courseAId,
        co_id: co2AId,
        bloom_level: 4,
        qtype: 'descriptive',
        body: 'Construct the conflict precedence graph for the attached schedule diagram and determine serializability.',
        image_file_name: 'schedule_precedence_diagram.png',
        image_px: { width: 380, height: 210 },
        marks: '10.00',
        set_id: createdA.theorySetId,
        section_id: 'sec_b',
      }),
      facultyAToken
    );
    expect(q5.status).toBe(201);
    expect(q5.body.image_px).toEqual({ width: 380, height: 210 });
    createdA.q5Id = q5.body.id;

    // 3e. Paper Quality Report & Copy Exam
    const qualRes = await asA(
      request(app.getHttpServer()).get(`${BASE}/exams/${createdA.theoryExamId}/paper-quality`),
      facultyAToken
    );
    expect(qualRes.status).toBe(200);
    expect(qualRes.body.total_questions).toBe(5);
    expect(qualRes.body.configured_questions_marks).toBe('20.00');
    expect(Number(qualRes.body.higher_order_thinking_pct)).toBeGreaterThan(50);

    const copiedExam = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/exams/${createdA.theoryExamId}/copy`)
        .send({ name: 'Internal Unit Test 1 — Make-up Copy' }),
      facultyAToken
    );
    expect(copiedExam.status).toBe(201);
    expect(copiedExam.body.questions.length).toBe(5);
  });

  // =========================================================================
  // 4. BUSINESS RULE 1: MARKS IMPORT VALIDATES AGAINST MAX MARKS PER QUESTION
  // =========================================================================

  it('4. enforces Business Rule 1: marks import and entry validate against max marks per question (API + CSV Import + PG Trigger)', async () => {
    // 4a. Download Question-wise Scores Import Template
    const tmpl = await asA(
      request(app.getHttpServer()).get(`${BASE}/question-scores/import/template?exam_id=${createdA.theoryExamId}`),
      facultyAToken
    );
    expect(tmpl.status).toBe(200);
    expect(tmpl.text).toContain('erp_id,status,Q1,Q2,Q3,Q4,Q5');

    // 4b. Import CSV where Student 1 & Student 3 have valid marks, while Student 2 has Q1 = 5.00 (> Q1 max 2.00!)
    const mixedCsv = [
      'erp_id,status,Q1,Q2,Q3,Q4,Q5',
      'ERP-RA-001,present,2.00,3.00,2.00,3.00,9.00', // 19.00 / 20.00 (95% -> Advanced Learner)
      'ERP-RA-002,present,5.00,2.00,1.00,2.00,6.00', // INVALID: Q1 = 5.00 exceeds Q1 max 2.00!
      'ERP-RA-003,present,1.00,1.00,0.50,1.00,3.00', // 6.50 / 20.00 (32.5% -> Slow Learner)
    ].join('\n');

    const impRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/question-scores/import`).send({
        exam_id: createdA.theoryExamId,
        csv: mixedCsv,
      }),
      facultyAToken
    );
    expect(impRes.status).toBe(201);
    expect(impRes.body.total_rows).toBe(3);
    expect(impRes.body.ok_rows).toBe(2);
    expect(impRes.body.error_rows).toBe(1);
    expect(impRes.body.errors[0].row).toBe(3);
    expect(impRes.body.errors[0].field).toBe('Q1');
    expect(impRes.body.errors[0].message).toContain('QUESTION_MARKS_EXCEED_MAX');
    expect(impRes.body.error_csv).toContain('QUESTION_MARKS_EXCEED_MAX');

    // 4c. Direct API POST /question-scores exceeding question max marks returns 422 QUESTION_MARKS_EXCEED_MAX
    const badEntry = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/question-scores`)
        .send({
          exam_id: createdA.theoryExamId,
          student_id: student2AId,
          status: 'graded',
          scores: [{ question_id: createdA.q1Id, marks: '4.50' }],
        }),
      facultyAToken
    );
    expect(badEntry.status).toBe(422);
    expect(badEntry.body.code).toBe('QUESTION_MARKS_EXCEED_MAX');

    // 4d. Valid marks entry for Student 2 (14.50 / 20.00 = 72.5%) succeeds
    const okEntry = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/question-scores`)
        .send({
          exam_id: createdA.theoryExamId,
          student_id: student2AId,
          status: 'graded',
          scores: [
            { question_id: createdA.q1Id, marks: '2.00' },
            { question_id: createdA.q2Id, marks: '2.50' },
            { question_id: createdA.q3Id, marks: '2.00' },
            { question_id: createdA.q4Id, marks: '2.00' },
            { question_id: createdA.q5Id, marks: '6.00' },
          ],
        }),
      facultyAToken
    );
    expect(okEntry.status).toBe(201);
    expect(okEntry.body.kpis.graded_count).toBe(3);
    expect(okEntry.body.kpis.slow_learners_count).toBe(1);
    expect(okEntry.body.kpis.advanced_learners_count).toBe(1);

    // 4e. PostgreSQL trigger defense-in-depth check: direct SQL UPDATE exceeding question max marks raises QUESTION_MARKS_EXCEED_MAX
    await expect(
      withTenantTransaction(collegeAId, async ({ query }) => {
        await query(`UPDATE question_score SET marks = 99.00 WHERE question_id = $1`, [Number(createdA.q1Id)]);
      })
    ).rejects.toThrow(/QUESTION_MARKS_EXCEED_MAX/);

    // Also enter Practical Exam Student Performance scores via CCE Mark Sheet Import
    const pracCsv = [
      'erp_id,status,total_marks',
      'ERP-RA-001,present,9.50',
      'ERP-RA-002,present,8.00',
      'ERP-RA-003,present,4.00',
    ].join('\n');
    const pracImp = await asA(
      request(app.getHttpServer()).post(`${BASE}/mark-sheet/import`).send({
        exam_id: createdA.pracExamId,
        csv: pracCsv,
      }),
      facultyAToken
    );
    expect(pracImp.status).toBe(201);
    expect(pracImp.body.ok_rows).toBe(3);
  });

  // =========================================================================
  // 5. BUSINESS RULE 2: UNPUBLISHING NEEDS AN APPROVED RESULT_UPDATE_REQUEST
  // =========================================================================

  it('5. enforces Business Rule 2: unpublishing a result needs an approved result_update_request (API + PG Trigger + Lifecycle)', async () => {
    // Create Exam Module Template & Assign to Faculty
    const tmplRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/templates`)
        .send({
          name: 'Autonomous Semester 4 CIE Template',
          modules: [
            { name: 'Unit Test 1 (Theory)', max: 20, kind: 'theory' },
            { name: 'Practical Lab Viva 1', max: 10, kind: 'practical' },
          ],
        })
    );
    expect(tmplRes.status).toBe(201);
    createdA.templateId = tmplRes.body.id;

    const assignRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/template-users`)
        .send({ template_id: createdA.templateId, user_ids: [facAUserId] })
    );
    expect(assignRes.status).toBe(201);
    expect(assignRes.body.assigned_users.length).toBe(1);

    // Create & Publish Result Sheet with Custom Weightage (70% Theory + 30% Practical), Round Off = 0, Score Out Of = 25
    const sheetRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/result-sheets`)
        .send({
          offering_id: offeringAId,
          template_id: createdA.templateId,
          title: 'DBMS Consolidated CIE Result Sheet',
          round_off: 0,
          score_out_of: '25.00',
          publish: true,
          custom_weightage: {
            enabled: true,
            weights: {
              [createdA.theoryExamId]: 70,
              [createdA.pracExamId]: 30,
            },
          },
        }),
      facultyAToken
    );
    expect(sheetRes.status).toBe(201);
    expect(sheetRes.body.is_published).toBe(true);
    expect(sheetRes.body.students.length).toBe(3);
    createdA.sheetId = sheetRes.body.id;

    // 5a. Attempt to unpublish with NO result_update_request -> fails 409 APPROVED_UPDATE_REQUEST_REQUIRED
    const blockedNoReq = await asA(
      request(app.getHttpServer()).post(`${BASE}/result-sheets/${createdA.sheetId}/unpublish`),
      facultyAToken
    );
    expect(blockedNoReq.status).toBe(409);
    expect(blockedNoReq.body.code).toBe('APPROVED_UPDATE_REQUEST_REQUIRED');

    // 5b. Faculty raises a pending result_update_request
    const req1 = await asA(
      request(app.getHttpServer()).post(`${BASE}/result-update-requests`).send({
        result_sheet_id: createdA.sheetId,
        reason: 'Need to update re-evaluated Q5 marks for Roll No 03.',
      }),
      facultyAToken
    );
    expect(req1.status).toBe(201);
    expect(req1.body.status).toBe('pending');

    // Attempt to unpublish while request is still PENDING -> fails 409 APPROVED_UPDATE_REQUEST_REQUIRED
    const blockedPending = await asA(
      request(app.getHttpServer()).post(`${BASE}/result-sheets/${createdA.sheetId}/unpublish`),
      facultyAToken
    );
    expect(blockedPending.status).toBe(409);
    expect(blockedPending.body.code).toBe('APPROVED_UPDATE_REQUEST_REQUIRED');

    // PostgreSQL trigger defense-in-depth check while pending -> raises APPROVED_UPDATE_REQUEST_REQUIRED
    await expect(
      withTenantTransaction(collegeAId, async ({ query }) => {
        await query(`UPDATE result_sheet SET published_at = NULL WHERE id = $1`, [Number(createdA.sheetId)]);
      })
    ).rejects.toThrow(/APPROVED_UPDATE_REQUEST_REQUIRED/);

    // 5c. Admin declines req1 -> unpublish STILL fails 409
    const declined = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/result-update-requests/${req1.body.id}/decide`)
        .send({ status: 'declined', remark: 'Supporting memo missing' })
    );
    expect(declined.status).toBe(201);
    expect(declined.body.status).toBe('declined');

    const blockedDeclined = await asA(
      request(app.getHttpServer()).post(`${BASE}/result-sheets/${createdA.sheetId}/unpublish`),
      facultyAToken
    );
    expect(blockedDeclined.status).toBe(409);
    expect(blockedDeclined.body.code).toBe('APPROVED_UPDATE_REQUEST_REQUIRED');

    // 5d. Faculty submits req2 with memo reference; Admin approves -> unpublish SUCCEEDS!
    const req2 = await asA(
      request(app.getHttpServer()).post(`${BASE}/result-update-requests`).send({
        result_sheet_id: createdA.sheetId,
        reason: 'Memo #COE-2026-88 attached for Q5 re-evaluation update.',
      }),
      facultyAToken
    );
    const approved = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/result-update-requests/${req2.body.id}/decide`)
        .send({ status: 'approved', remark: 'Approved by Dean Academics' })
    );
    expect(approved.status).toBe(201);
    expect(approved.body.status).toBe('approved');

    const unpubOk = await asA(
      request(app.getHttpServer()).post(`${BASE}/result-sheets/${createdA.sheetId}/unpublish`),
      facultyAToken
    );
    expect(unpubOk.status).toBe(201);
    expect(unpubOk.body.is_published).toBe(false);
    expect(unpubOk.body.published_at).toBeNull();

    // 5e. Re-publish sheet, then verify unpublishing AGAIN requires a NEW approved request!
    const repub = await asA(
      request(app.getHttpServer()).post(`${BASE}/result-sheets/${createdA.sheetId}/publish`),
      facultyAToken
    );
    expect(repub.status).toBe(201);
    expect(repub.body.is_published).toBe(true);

    const blockedSecondUnpub = await asA(
      request(app.getHttpServer()).post(`${BASE}/result-sheets/${createdA.sheetId}/unpublish`),
      facultyAToken
    );
    expect(blockedSecondUnpub.status).toBe(409);
    expect(blockedSecondUnpub.body.code).toBe('APPROVED_UPDATE_REQUEST_REQUIRED');
  });

  // =========================================================================
  // 6. ATTAINMENT, AVERAGE PO ATTAINMENT, REPORTS, EXPORTS, PDF & AUDIT_LOG
  // =========================================================================

  it('6. computes CO & Average PO Attainment, runs Top 3 Rank Holders & Reports, imports/exports CSV, renders worker PDF, and writes audit_log', async () => {
    // 6a. Calculate CO/PO Attainment & verify Average PO Attainment Calculation column
    const attCalc = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/attainment/calculate`)
        .send({ offering_id: offeringAId }),
      facultyAToken
    );
    expect(attCalc.status).toBe(201);
    expect(attCalc.body.co_attainment.length).toBe(2);
    expect(attCalc.body.co_po_attainment_matrix.length).toBe(2);
    expect(Number(attCalc.body.overall_average_po_attainment)).toBeGreaterThan(0);
    expect(attCalc.body.co_po_attainment_matrix[0].average_po_attainment).toBeDefined();

    // 6b. Overview Top 3 Rank Holders + Faculty/Semester/Consolidated Group Reports
    const ov = await asA(request(app.getHttpServer()).get(`${BASE}/overview`));
    expect(ov.status).toBe(200);
    expect(ov.body.top_rank_holders.length).toBe(3);
    expect(ov.body.top_rank_holders[0].erp_id).toBe('ERP-RA-001');

    const rep = await asA(request(app.getHttpServer()).get(`${BASE}/reports?section_id=${sectionAId}`));
    expect(rep.status).toBe(200);
    expect(rep.body.faculty_wise_report.length).toBeGreaterThanOrEqual(1);
    expect(rep.body.semester_wise_report.length).toBeGreaterThanOrEqual(1);
    expect(rep.body.consolidated_group_report.students.length).toBe(3);
    expect(rep.body.consolidated_group_report.students[0].rank).toBe(1);

    // 6c. Question Paper Excel/CSV Import + Customized Grid Export + Outcome Analysis Exports
    const qpTmpl = await asA(request(app.getHttpServer()).get(`${BASE}/paper-questions/import/template`));
    expect(qpTmpl.status).toBe(200);
    expect(qpTmpl.text).toContain('seq,qtype,body,marks,co_code');

    const qpImp = await asA(
      request(app.getHttpServer()).post(`${BASE}/paper-questions/import`).send({
        exam_id: createdA.pracExamId,
        csv: [
          'seq,qtype,body,marks,co_code,bloom_level,difficulty,option_a,option_b,option_c,option_d,answer,section_title',
          '1,descriptive,"Build composite B+ tree index and inspect EXPLAIN ANALYZE plan.",6.00,CO1,3,2,,,,,"Index Scan","Lab"',
          '2,one_word,"SQL command used to inspect query execution plan:",4.00,CO1,2,1,,,,,EXPLAIN,"Viva"',
        ].join('\n'),
      }),
      facultyAToken
    );
    expect(qpImp.status).toBe(201);
    expect(qpImp.body.ok_rows).toBe(2);

    const qpExp = await asA(
      request(app.getHttpServer()).get(
        `${BASE}/paper-questions/export?exam_id=${createdA.theoryExamId}&columns=seq,body,co_code,marks&show_marks_without_decimal=true`
      )
    );
    expect(qpExp.status).toBe(200);
    expect(qpExp.text).toContain('seq,body,co_code,marks');
    expect(qpExp.text).toContain(',10'); // without decimal!

    const outQExp = await asA(
      request(app.getHttpServer()).get(`${BASE}/outcome-analysis/export?exam_id=${createdA.theoryExamId}&basis=question`)
    );
    expect(outQExp.status).toBe(200);
    expect(outQExp.text).toContain('attainment_percentage');

    const outNExp = await asA(
      request(app.getHttpServer()).get(`${BASE}/outcome-analysis/export?exam_id=${createdA.theoryExamId}&basis=number`)
    );
    expect(outNExp.status).toBe(200);
    expect(outNExp.text).toContain('co_final_attainment_pct');

    const rsExp = await asA(
      request(app.getHttpServer()).get(`${BASE}/result-sheets/${createdA.sheetId}/export`)
    );
    expect(rsExp.status).toBe(200);
    expect(rsExp.text).toContain('ERP-RA-001');

    // 6d. Editable document_template + Worker PDF rendering
    const customTmpl = await asA(
      request(app.getHttpServer()).post(`${BASE}/settings/templates`).send({
        name: 'Custom Autonomous Question Paper Header Template',
        kind: 'question_paper',
        header_html: '<header><h1>{{institute_name}} — OFFICIAL QUESTION PAPER</h1><p>{{report_meta}}</p></header>',
        is_default: true,
      })
    );
    expect(customTmpl.status).toBe(201);

    const printQp = await asA(
      request(app.getHttpServer()).post(`${BASE}/print`).send({
        print_type: 'question_paper',
        exam_id: createdA.theoryExamId,
        template_id: customTmpl.body.id,
        show_marks_without_decimal: true,
      })
    );
    expect(printQp.status).toBe(201);
    expect(printQp.body.rendered_html).toContain('OFFICIAL QUESTION PAPER');
    expect(printQp.body.rendered_html).toContain('380px × 210px');
    expect(printQp.body.rendered_html).toContain('[10 Marks');

    const workerPdf = await renderDocumentTemplateToPdf({
      institutionId: collegeAId,
      exportJobId: printQp.body.export_job_id,
      templateId: printQp.body.template_id,
      renderedHtml: printQp.body.rendered_html,
    });
    expect(workerPdf.status).toBe('done');
    expect(Buffer.from(workerPdf.pdfBase64, 'base64').toString('utf8')).toContain('%PDF-1.4');

    // 6e. Verify audit_log captured Result Analysis mutations
    await withTenantTransaction(collegeAId, async ({ query }) => {
      const logs = await query(
        `SELECT COUNT(*)::int AS cnt FROM audit_log WHERE entity LIKE 'result-analysis.%'`
      );
      expect(logs.rows[0].cnt).toBeGreaterThan(5);
    });
  });

  // =========================================================================
  // 7. TWO-COLLEGE TENANT ISOLATION (API + DIRECT POSTGRESQL RLS)
  // =========================================================================

  it('7. enforces strict two-college isolation across all 11 module tables and every endpoint', async () => {
    // College A cannot see or mutate College B's exam, template, result sheet, or update request
    const aGetBExam = await asA(request(app.getHttpServer()).get(`${BASE}/exams/${createdB.examId}`));
    expect(aGetBExam.status).toBe(404);

    const aDelBExam = await asA(request(app.getHttpServer()).delete(`${BASE}/exams/${createdB.examId}`));
    expect(aDelBExam.status).toBe(404);

    const aGetBSheet = await asA(request(app.getHttpServer()).get(`${BASE}/result-sheets/${createdB.sheetId}`));
    expect(aGetBSheet.status).toBe(404);

    const aGetBTmpl = await asA(request(app.getHttpServer()).get(`${BASE}/templates/${createdB.templateId}`));
    expect(aGetBTmpl.status).toBe(404);

    const aApproveBReq = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/result-update-requests/${createdB.requestId}/decide`)
        .send({ status: 'approved' })
    );
    expect(aApproveBReq.status).toBe(404);

    // College B still sees its own records intact
    const bOwnSheet = await asB(request(app.getHttpServer()).get(`${BASE}/result-sheets/${createdB.sheetId}`));
    expect(bOwnSheet.status).toBe(200);
    expect(bOwnSheet.body.title).toBe('College B Sheet');

    // Direct PostgreSQL app_tenant RLS leak check across all 11 tables listed in Prompt 26
    const rlsTables = [
      'exam',
      'exam_paper',
      'paper_set',
      'paper_question',
      'question_score',
      'exam_module_template',
      'result_sheet',
      'result_update_request',
      'attainment_result',
      'question',
      'exam_module_template_user',
    ];
    await withTenantTransaction(collegeAId, async ({ query }) => {
      for (const tbl of rlsTables) {
        const leak = await query(`SELECT COUNT(*)::int AS cnt FROM ${tbl} WHERE institution_id = $1`, [collegeBId]);
        expect(leak.rows[0].cnt, `RLS leak detected on table ${tbl}`).toBe(0);
      }
    });
  });
});
