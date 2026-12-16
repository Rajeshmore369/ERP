import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { NestFactory } from '@nestjs/core';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import { withPlatformTransaction, closePools } from '@campus-erp/db';
import { AppModule } from '../src/app.module.js';
import { renderDocumentTemplateToPdf } from '../../worker/dist/index.js';

const JWT_SECRET = process.env.JWT_SECRET || 'campus_erp_super_secret_jwt_key_2026_dev';
const RAZORPAY_SECRET = process.env.RAZORPAY_KEY_SECRET || 'rzp_test_mock_secret';
const BASE = '/api/v1/autonomous-exam';
const HOST_A = 'autoexam-a.test';
const HOST_B = 'autoexam-b.test';
const HOST_AFF = 'autoexam-aff.test';

async function cleanupAutoExamTestColleges(query: any) {
  const insts = await query(
    "SELECT id FROM institution WHERE code IN ('test_aex_a', 'test_aex_b', 'test_aex_aff')"
  );
  const ids = insts.rows.map((r: any) => r.id);
  if (ids.length === 0) return;
  const del = (sql: string) => query(sql, [ids]);

  await del('DELETE FROM audit_log WHERE institution_id = ANY($1)');
  await del('DELETE FROM notification WHERE institution_id = ANY($1)');
  await del('DELETE FROM message WHERE institution_id = ANY($1)');
  await del('DELETE FROM workflow_action WHERE institution_id = ANY($1)');

  await del('DELETE FROM grade_card_issue WHERE institution_id = ANY($1)');
  await del('DELETE FROM grade_card_structure WHERE institution_id = ANY($1)');
  await del('DELETE FROM result_ledger_source WHERE institution_id = ANY($1)');
  await del('DELETE FROM result_ledger WHERE institution_id = ANY($1)');
  await del('DELETE FROM grace_award WHERE institution_id = ANY($1)');
  await del('DELETE FROM revaluation_request WHERE institution_id = ANY($1)');
  await del('DELETE FROM course_result WHERE institution_id = ANY($1)');
  await del('DELETE FROM term_result WHERE institution_id = ANY($1)');
  await del('DELETE FROM exam_result WHERE institution_id = ANY($1)');

  await del('DELETE FROM exam_form_course WHERE institution_id = ANY($1)');
  await del('DELETE FROM exam_form_application WHERE institution_id = ANY($1)');
  await del('DELETE FROM exam_form WHERE institution_id = ANY($1)');
  await del('DELETE FROM transcript_request WHERE institution_id = ANY($1)');

  await del('DELETE FROM evaluation_remuneration WHERE institution_id = ANY($1)');
  await del('DELETE FROM marks_moderation WHERE institution_id = ANY($1)');
  await del('DELETE FROM answer_booklet WHERE institution_id = ANY($1)');
  await del('DELETE FROM answer_sheet_packet WHERE institution_id = ANY($1)');
  await del('DELETE FROM moderator_suggestion WHERE institution_id = ANY($1)');
  await del('DELETE FROM exam_moderator_assignment WHERE institution_id = ANY($1)');
  await del('DELETE FROM exam_moderator WHERE institution_id = ANY($1)');
  await del('DELETE FROM moderation_criteria WHERE institution_id = ANY($1)');

  await del('DELETE FROM hall_invigilation WHERE institution_id = ANY($1)');
  await del('DELETE FROM seat_assignment WHERE institution_id = ANY($1)');
  await del('DELETE FROM hall_ticket WHERE institution_id = ANY($1)');
  await del('DELETE FROM malpractice_case WHERE institution_id = ANY($1)');
  await del('DELETE FROM detention_record WHERE institution_id = ANY($1)');
  await del('DELETE FROM question_paper_review WHERE institution_id = ANY($1)');
  await del('DELETE FROM question_score WHERE institution_id = ANY($1)');
  await del('DELETE FROM exam_attempt WHERE institution_id = ANY($1)');
  await del('DELETE FROM paper_question WHERE institution_id = ANY($1)');
  await del('DELETE FROM paper_set WHERE institution_id = ANY($1)');
  await del('DELETE FROM exam_paper WHERE institution_id = ANY($1)');
  await del('DELETE FROM exam WHERE institution_id = ANY($1)');
  await del('DELETE FROM question_paper_pattern WHERE institution_id = ANY($1)');
  await del('DELETE FROM assessment WHERE institution_id = ANY($1)');
  await del('DELETE FROM course_exam_setting WHERE institution_id = ANY($1)');
  await del('DELETE FROM result_template_column WHERE institution_id = ANY($1)');
  await del('DELETE FROM result_template WHERE institution_id = ANY($1)');
  await del('DELETE FROM grade_pattern_band WHERE institution_id = ANY($1)');
  await del('DELETE FROM grade_pattern WHERE institution_id = ANY($1)');
  await del('DELETE FROM grade_penalty WHERE institution_id = ANY($1)');
  await del('DELETE FROM passing_rule WHERE institution_id = ANY($1)');
  await del('DELETE FROM grace_mark_rule WHERE institution_id = ANY($1)');
  await del('DELETE FROM exam_fee_head WHERE institution_id = ANY($1)');
  await del('DELETE FROM exam_hall WHERE institution_id = ANY($1)');
  await del('DELETE FROM campus_building WHERE institution_id = ANY($1)');
  await del('DELETE FROM assessment_type WHERE institution_id = ANY($1)');
  await del('DELETE FROM exam_session WHERE institution_id = ANY($1)');

  await del('DELETE FROM learner_level_rule WHERE institution_id = ANY($1)');
  await del('DELETE FROM question WHERE institution_id = ANY($1)');
  await del('DELETE FROM course_outcome WHERE institution_id = ANY($1)');
  await del('DELETE FROM webhook_event WHERE institution_id = ANY($1)');
  await del('DELETE FROM gateway_order WHERE institution_id = ANY($1)');
  await del('DELETE FROM payment WHERE institution_id = ANY($1)');
  await del('DELETE FROM fee_invoice WHERE institution_id = ANY($1)');
  await del('DELETE FROM form_response WHERE institution_id = ANY($1)');
  await del('DELETE FROM form_definition WHERE institution_id = ANY($1)');
  await del('DELETE FROM workflow_instance WHERE institution_id = ANY($1)');
  await del('DELETE FROM workflow_definition WHERE institution_id = ANY($1)');
  await del('DELETE FROM approver_assignment WHERE institution_id = ANY($1)');
  await del('DELETE FROM access_grant WHERE institution_id = ANY($1)');
  await del('DELETE FROM lookup_value WHERE institution_id = ANY($1)');
  await del('DELETE FROM number_series WHERE institution_id = ANY($1)');
  await del('DELETE FROM module_setting WHERE institution_id = ANY($1)');
  await del('DELETE FROM import_job WHERE institution_id = ANY($1)');
  await del('DELETE FROM export_job WHERE institution_id = ANY($1)');
  await del('DELETE FROM document_template WHERE institution_id = ANY($1)');
  await del('DELETE FROM stored_file WHERE institution_id = ANY($1)');
  await del('DELETE FROM integration_account WHERE institution_id = ANY($1)');

  await del('DELETE FROM course_registration WHERE institution_id = ANY($1)');
  await del('DELETE FROM student_enrollment WHERE institution_id = ANY($1)');
  await del('DELETE FROM course_offering WHERE institution_id = ANY($1)');
  await del('DELETE FROM course WHERE institution_id = ANY($1)');
  await del('DELETE FROM section WHERE institution_id = ANY($1)');
  await del('DELETE FROM batch WHERE institution_id = ANY($1)');
  await del('DELETE FROM term WHERE institution_id = ANY($1)');
  await del('DELETE FROM academic_year WHERE institution_id = ANY($1)');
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

describe('Prompt 33: Exam office (autonomous) [autonomous_exam] Module Suite', () => {
  let app: INestApplication;

  let collegeAId: string;
  let collegeBId: string;
  let collegeAffId: string;

  let ayAId: string;
  let termAId: string;
  let progAId: string;
  let course1AId: string;
  let course2AId: string;
  let offering1AId: string;
  let offering2AId: string;
  let emp1PersonAId: string;
  let student1AId: string;
  let student2AId: string;
  let student3AId: string;

  let ayBId: string;

  let platformToken: string;
  let adminAToken: string;
  let coeRoleAToken: string;
  let viewerAToken: string;
  let restrictedAToken: string;
  let student1AToken: string;
  let student2AToken: string;
  let adminBToken: string;
  let adminAffToken: string;

  const state: Record<string, any> = {};

  const asA = (req: request.Test, token = adminAToken) =>
    req.set('Host', HOST_A).set('Authorization', `Bearer ${token}`);
  const asB = (req: request.Test, token = adminBToken) =>
    req.set('Host', HOST_B).set('Authorization', `Bearer ${token}`);
  const asAff = (req: request.Test, token = adminAffToken) =>
    req.set('Host', HOST_AFF).set('Authorization', `Bearer ${token}`);

  beforeAll(async () => {
    const pwHash = await bcrypt.hash('Password@123', 10);

    await withPlatformTransaction(async ({ query }) => {
      await cleanupAutoExamTestColleges(query);

      // ----------------- COLLEGE A (autonomous_college, starts with autonomous_exam OFF) -----------------
      const instA = await query(
        `INSERT INTO institution (code, name, type, status)
         VALUES ('test_aex_a', 'Test Autonomous Engineering College A', 'autonomous_college', 'active')
         RETURNING id`
      );
      collegeAId = String(instA.rows[0].id);
      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeAId,
        HOST_A,
      ]);

      await query(
        `INSERT INTO integration_account (institution_id, kind, provider, public_config, secret_ref, is_active)
         VALUES
           ($1, 'payment', 'razorpay', '{"key_id":"rzp_test_aex_a"}'::jsonb, 'vault://aex_a/razorpay', true),
           ($1, 'email', 'resend', '{"domain":"aex-a.edu.in"}'::jsonb, 'vault://aex_a/resend', true)`,
        [collegeAId]
      );

      const ayA = await query(
        `INSERT INTO academic_year (institution_id, label, starts_on, ends_on, is_current)
         VALUES ($1, '2026-27', '2026-06-01', '2027-05-31', true) RETURNING id`,
        [collegeAId]
      );
      ayAId = String(ayA.rows[0].id);

      const tA = await query(
        `INSERT INTO term (institution_id, academic_year_id, name, seq, starts_on, ends_on)
         VALUES ($1, $2, 'Semester 1', 1, '2026-07-01', '2026-12-31') RETURNING id`,
        [collegeAId, ayAId]
      );
      termAId = String(tA.rows[0].id);

      const dA = await query(
        `INSERT INTO department (institution_id, code, name)
         VALUES ($1, 'CSE', 'Computer Science & Engineering') RETURNING id`,
        [collegeAId]
      );
      const pA = await query(
        `INSERT INTO program (institution_id, department_id, code, name, level, duration_terms, sanctioned_intake)
         VALUES ($1, $2, 'BTECH-CSE', 'B.Tech Computer Science', 'ug', 8, 120) RETURNING id`,
        [collegeAId, dA.rows[0].id]
      );
      progAId = String(pA.rows[0].id);

      const bA = await query(
        `INSERT INTO batch (institution_id, program_id, start_year, end_year)
         VALUES ($1, $2, 2026, 2030) RETURNING id`,
        [collegeAId, progAId]
      );
      const secA = await query(
        `INSERT INTO section (institution_id, batch_id, term_id, name)
         VALUES ($1, $2, $3, 'A') RETURNING id`,
        [collegeAId, bA.rows[0].id, termAId]
      );

      const c1 = await query(
        `INSERT INTO course (institution_id, department_id, code, title, course_type, credits)
         VALUES ($1, $2, 'CS101', 'Data Structures & Algorithms', 'theory', 4.0) RETURNING id`,
        [collegeAId, dA.rows[0].id]
      );
      course1AId = String(c1.rows[0].id);

      const c2 = await query(
        `INSERT INTO course (institution_id, department_id, code, title, course_type, credits)
         VALUES ($1, $2, 'AU102', 'Environmental Constitution Audit', 'theory', 3.0) RETURNING id`,
        [collegeAId, dA.rows[0].id]
      );
      course2AId = String(c2.rows[0].id);

      const off1 = await query(
        `INSERT INTO course_offering (institution_id, course_id, term_id, section_id, status)
         VALUES ($1, $2, $3, $4, 'running') RETURNING id`,
        [collegeAId, course1AId, termAId, secA.rows[0].id]
      );
      offering1AId = String(off1.rows[0].id);

      const off2 = await query(
        `INSERT INTO course_offering (institution_id, course_id, term_id, section_id, status)
         VALUES ($1, $2, $3, $4, 'running') RETURNING id`,
        [collegeAId, course2AId, termAId, secA.rows[0].id]
      );
      offering2AId = String(off2.rows[0].id);

      const co1 = await query(
        `INSERT INTO course_outcome (institution_id, course_id, code, statement, bloom_level)
         VALUES ($1, $2, 'CO1', 'Analyze asymptotic time and space complexity', 4) RETURNING id`,
        [collegeAId, course1AId]
      );
      await query(
        `INSERT INTO question (institution_id, course_id, co_id, bloom_level, qtype, body, default_marks, is_active)
         VALUES
           ($1, $2, $3, 2, 'descriptive', 'Derive amortized complexity of dynamic arrays.', 10, true),
           ($1, $2, $3, 4, 'descriptive', 'Prove correctness of Dijkstra shortest-path algorithm.', 10, true)`,
        [collegeAId, course1AId, co1.rows[0].id]
      );

      // Admin & Employees for College A
      const pAdminA = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Vikram', 'COE', 'coe@aex-a.test') RETURNING id`,
        [collegeAId]
      );
      emp1PersonAId = String(pAdminA.rows[0].id);
      await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type)
         VALUES ($1, $2, 'EMP-A01', $3, 'Controller of Examinations', 'teaching')`,
        [collegeAId, emp1PersonAId, dA.rows[0].id]
      );
      const uAdminA = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'coe@aex-a.test', $3, 'active') RETURNING id`,
        [collegeAId, emp1PersonAId, pwHash]
      );

      const pViewerA = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Neha', 'Viewer', 'viewer@aex-a.test') RETURNING id`,
        [collegeAId]
      );
      const uViewerA = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'viewer@aex-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pViewerA.rows[0].id, pwHash]
      );

      const pRestrA = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Kiran', 'NoAccess', 'noaccess@aex-a.test') RETURNING id`,
        [collegeAId]
      );
      const uRestrA = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'noaccess@aex-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pRestrA.rows[0].id, pwHash]
      );

      // 3 Students for College A
      const ps1 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, date_of_birth, email)
         VALUES ($1, 'Aarav', 'Kulkarni', '2006-05-15', 'aarav@aex-a.test') RETURNING id`,
        [collegeAId]
      );
      const st1 = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, prn, roll_no, serial_no, category, status)
         VALUES ($1, $2, 'AEX-ADM-001', 'AEXPRN001', 'R01', 1, 'general', 'active') RETURNING id`,
        [collegeAId, ps1.rows[0].id]
      );
      student1AId = String(st1.rows[0].id);
      const uStud1A = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'aarav@aex-a.test', $3, 'active') RETURNING id`,
        [collegeAId, ps1.rows[0].id, pwHash]
      );

      const ps2 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, date_of_birth, email)
         VALUES ($1, 'Riya', 'Deshmukh', '2006-08-20', 'riya@aex-a.test') RETURNING id`,
        [collegeAId]
      );
      const st2 = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, prn, roll_no, serial_no, category, status)
         VALUES ($1, $2, 'AEX-ADM-002', 'AEXPRN002', 'R02', 2, 'obc', 'active') RETURNING id`,
        [collegeAId, ps2.rows[0].id]
      );
      student2AId = String(st2.rows[0].id);
      const uStud2A = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'riya@aex-a.test', $3, 'active') RETURNING id`,
        [collegeAId, ps2.rows[0].id, pwHash]
      );

      // Student 2 has an UNPAID fee_invoice (for Business Rule 3 hall ticket fee restriction test!)
      await query(
        `INSERT INTO fee_invoice (institution_id, invoice_no, student_id, academic_year_id, total, balance, status)
         VALUES ($1, 'INV-AEX-UNPAID-002', $2, $3, 45000.00, 12000.00, 'partially_paid')`,
        [collegeAId, student2AId, ayAId]
      );

      const ps3 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, date_of_birth, email)
         VALUES ($1, 'Siddharth', 'Iyer', '2006-11-10', 'sid@aex-a.test') RETURNING id`,
        [collegeAId]
      );
      const st3 = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, prn, roll_no, serial_no, category, status)
         VALUES ($1, $2, 'AEX-ADM-003', 'AEXPRN003', 'R03', 3, 'general', 'active') RETURNING id`,
        [collegeAId, ps3.rows[0].id]
      );
      student3AId = String(st3.rows[0].id);

      for (const sid of [student1AId, student2AId, student3AId]) {
        await query(
          `INSERT INTO course_registration (institution_id, student_id, offering_id, attempt_type)
           VALUES ($1, $2, $3, 'regular'), ($1, $2, $4, 'regular')`,
          [collegeAId, sid, offering1AId, offering2AId]
        );
      }

      // ----------------- COLLEGE B (university, for Two-College RLS Isolation) -----------------
      const instB = await query(
        `INSERT INTO institution (code, name, type, status)
         VALUES ('test_aex_b', 'Test Technological University B', 'university', 'active')
         RETURNING id`
      );
      collegeBId = String(instB.rows[0].id);
      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeBId,
        HOST_B,
      ]);
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'course_management', true), ($1, 'question_bank', true), ($1, 'autonomous_exam', true)`,
        [collegeBId]
      );
      const ayB = await query(
        `INSERT INTO academic_year (institution_id, label, starts_on, ends_on, is_current)
         VALUES ($1, '2026-27', '2026-06-01', '2027-05-31', true) RETURNING id`,
        [collegeBId]
      );
      ayBId = String(ayB.rows[0].id);
      const pAdminB = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Meera', 'Registrar', 'admin@aex-b.test') RETURNING id`,
        [collegeBId]
      );
      const uAdminB = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin@aex-b.test', $3, 'active') RETURNING id`,
        [collegeBId, pAdminB.rows[0].id, pwHash]
      );

      // ----------------- COLLEGE AFF (affiliated_college, must be REFUSED by Business Rule 1) -----------------
      const instAff = await query(
        `INSERT INTO institution (code, name, type, status)
         VALUES ('test_aex_aff', 'Test Affiliated Degree College', 'affiliated_college', 'active')
         RETURNING id`
      );
      collegeAffId = String(instAff.rows[0].id);
      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeAffId,
        HOST_AFF,
      ]);
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'course_management', true), ($1, 'question_bank', true)`,
        [collegeAffId]
      );
      const pAdminAff = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Suresh', 'Principal', 'admin@aex-aff.test') RETURNING id`,
        [collegeAffId]
      );
      const uAdminAff = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin@aex-aff.test', $3, 'active') RETURNING id`,
        [collegeAffId, pAdminAff.rows[0].id, pwHash]
      );

      // Issue JWT tokens
      platformToken = jwt.sign(
        { operatorId: '1', email: 'operator@platform.local', isPlatformOperator: true, roles: ['owner'] },
        JWT_SECRET,
        { expiresIn: '2h' }
      );
      adminAToken = jwt.sign(
        {
          userId: String(uAdminA.rows[0].id),
          institutionId: collegeAId,
          roles: ['College admin'],
          permissions: ['*'],
        },
        JWT_SECRET,
        { expiresIn: '2h' }
      );
      coeRoleAToken = jwt.sign(
        {
          userId: String(uAdminA.rows[0].id),
          institutionId: collegeAId,
          roles: ['Controller of Examination'],
          permissions: ['autonomous_exam.*'],
        },
        JWT_SECRET,
        { expiresIn: '2h' }
      );
      viewerAToken = jwt.sign(
        {
          userId: String(uViewerA.rows[0].id),
          institutionId: collegeAId,
          roles: ['Exam Clerk'],
          permissions: [
            'autonomous_exam.assessment.view',
            'autonomous_exam.exam_session.view',
            'autonomous_exam.exam_result.view',
          ],
        },
        JWT_SECRET,
        { expiresIn: '2h' }
      );
      restrictedAToken = jwt.sign(
        {
          userId: String(uRestrA.rows[0].id),
          institutionId: collegeAId,
          roles: ['Library Staff'],
          permissions: ['library.book.view'],
        },
        JWT_SECRET,
        { expiresIn: '2h' }
      );
      student1AToken = jwt.sign(
        {
          userId: String(uStud1A.rows[0].id),
          institutionId: collegeAId,
          roles: ['Student'],
          permissions: [
            'autonomous_exam.assessment.view',
            'autonomous_exam.exam_form.view',
            'autonomous_exam.exam_form_application.create',
            'autonomous_exam.exam_form.create',
          ],
        },
        JWT_SECRET,
        { expiresIn: '2h' }
      );
      student2AToken = jwt.sign(
        {
          userId: String(uStud2A.rows[0].id),
          institutionId: collegeAId,
          roles: ['Student'],
          permissions: ['autonomous_exam.assessment.view'],
        },
        JWT_SECRET,
        { expiresIn: '2h' }
      );
      adminBToken = jwt.sign(
        {
          userId: String(uAdminB.rows[0].id),
          institutionId: collegeBId,
          roles: ['College admin'],
          permissions: ['*'],
        },
        JWT_SECRET,
        { expiresIn: '2h' }
      );
      adminAffToken = jwt.sign(
        {
          userId: String(uAdminAff.rows[0].id),
          institutionId: collegeAffId,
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
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  }, 60000);

  afterAll(async () => {
    if (app) await app.close();
    await withPlatformTransaction(async ({ query }) => {
      await cleanupAutoExamTestColleges(query);
    });
    await closePools();
  });

  // =========================================================================
  // 1. MODULE SWITCHES & BUSINESS RULE 1 (INSTITUTION TYPE RESTRICTION)
  // =========================================================================

  it('hides navigation and returns 403 MODULE_DISABLED when autonomous_exam is off on College A', async () => {
    const navRes = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    expect(navRes.status).toBe(200);
    const codes = (navRes.body.suites || []).flatMap((s: any) => s.modules.map((m: any) => m.code));
    expect(codes).not.toContain('autonomous_exam');

    const ovRes = await asA(request(app.getHttpServer()).get(`${BASE}/overview`));
    expect(ovRes.status).toBe(403);
    expect(ovRes.body.code).toBe('MODULE_DISABLED');
  });

  it('Business Rule 1: platform switchboard refuses enabling autonomous_exam on an affiliated_college', async () => {
    const swRes = await request(app.getHttpServer())
      .post(`/api/v1/platform/colleges/${collegeAffId}/modules`)
      .set('Authorization', `Bearer ${platformToken}`)
      .send({ moduleCode: 'autonomous_exam', enabled: true });

    expect(swRes.status).toBe(400);
    expect(swRes.body.code).toBe('INCOMPATIBLE_TYPE');

    const affRes = await asAff(request(app.getHttpServer()).get(`${BASE}/overview`));
    expect(affRes.status).toBe(403);
    expect(affRes.body.code).toBe('MODULE_DISABLED');
  });

  it('enforces module requires (course_management & question_bank) before switching autonomous_exam on for College A', async () => {
    const missingDep = await request(app.getHttpServer())
      .post(`/api/v1/platform/colleges/${collegeAId}/modules`)
      .set('Authorization', `Bearer ${platformToken}`)
      .send({ moduleCode: 'autonomous_exam', enabled: true });
    expect(missingDep.status).toBe(400);
    expect(missingDep.body.code).toBe('DEPENDENCY_MISSING');

    for (const dep of ['course_management', 'question_bank', 'autonomous_exam']) {
      const ok = await request(app.getHttpServer())
        .post(`/api/v1/platform/colleges/${collegeAId}/modules`)
        .set('Authorization', `Bearer ${platformToken}`)
        .send({ moduleCode: dep, enabled: true });
      expect([200, 201]).toContain(ok.status);
    }

    const navRes = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    const codes = (navRes.body.suites || []).flatMap((s: any) => s.modules.map((m: any) => m.code));
    expect(codes).toContain('autonomous_exam');
  });

  // =========================================================================
  // 2. ROLE-BASED PERMISSIONS
  // =========================================================================

  it('enforces granular permissions: viewer can view, gets 403 on create; restricted user gets 403 MODULE_ACCESS_DENIED', async () => {
    const deniedModule = await asA(request(app.getHttpServer()).get(`${BASE}/overview`), restrictedAToken);
    expect(deniedModule.status).toBe(403);
    expect(deniedModule.body.code).toBe('MODULE_ACCESS_DENIED');

    const viewOk = await asA(request(app.getHttpServer()).get(`${BASE}/overview`), viewerAToken);
    expect(viewOk.status).toBe(200);

    const createDenied = await asA(
      request(app.getHttpServer()).post(`${BASE}/sessions`).send({
        academic_year_id: ayAId,
        title: 'Unauthorized Session',
      }),
      viewerAToken
    );
    expect(createDenied.status).toBe(403);
    expect(createDenied.body.code).toBe('PERMISSION_DENIED');

    const coeAllowed = await asA(
      request(app.getHttpServer()).post(`${BASE}/sessions`).send({
        academic_year_id: ayAId,
        title: 'Nov-Dec 2026 Regular Session',
        month_year: '2026-12-01',
      }),
      coeRoleAToken
    );
    expect(coeAllowed.status).toBe(201);
    state.sessionAId = coeAllowed.body.id;
  });

  // =========================================================================
  // 3. SETTINGS, TEMPLATES, COURSE-WISE SETTINGS & CSV IMPORT/ERROR REPORT
  // =========================================================================

  it('configures assessment types, lookups, seating halls, fee heads, grace rules, passing rules, grade patterns & templates', async () => {
    const atRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/assessment-types`).send({
        name: 'End-Semester Regular Theory',
        is_external: true,
      })
    );
    expect(atRes.status).toBe(201);
    state.assessmentTypeAId = atRes.body.id;

    const lvRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/lookups`).send({
        list_code: 'grade_card_remark',
        label: 'First Class with Distinction',
      })
    );
    expect(lvRes.status).toBe(201);
    state.remarkAId = lvRes.body.id;

    const bldgRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/settings/buildings`).send({
        name: 'Examination Block A',
        floors: 3,
      })
    );
    expect(bldgRes.status).toBe(201);

    const hallRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/settings/exam-halls`).send({
        name: 'Hall A-101',
        rows_count: 4,
        cols_count: 4,
        building_id: bldgRes.body.id,
        floor_no: 1,
      })
    );
    expect(hallRes.status).toBe(201);
    state.hallAId = hallRes.body.id;

    await asA(
      request(app.getHttpServer()).post(`${BASE}/settings/fee-heads`).send({
        kind: 'exam',
        name: 'Regular Exam Form Fee',
        amount: '1500.00',
        per: 'form',
      })
    ).expect(201);

    await asA(
      request(app.getHttpServer()).post(`${BASE}/settings/fee-heads`).send({
        kind: 'revaluation',
        name: 'Re-evaluation Per Paper Fee',
        amount: '600.00',
        per: 'course',
      })
    ).expect(201);

    await asA(
      request(app.getHttpServer()).post(`${BASE}/settings/grace-rules`).send({
        grace_type: 'passing',
        rule: { max_per_course: 5, max_per_term: 8, symbol: '*' },
      })
    ).expect(201);

    const passRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/settings/passing-rules`).send({
        title: 'First Year Passing Ordinance',
        program_id: progAId,
        year_no: 1,
        rule: { min_total_pct: 40 },
      })
    );
    expect(passRes.status).toBe(201);

    const gpAbs = await asA(
      request(app.getHttpServer()).post(`${BASE}/settings/grade-patterns`).send({
        name: 'CBCS Absolute 10-Point',
        kind: 'absolute',
        bands: [
          { grade: 'O', min_value: 90, max_value: 100, grade_point: 10, is_pass: true },
          { grade: 'A+', min_value: 80, max_value: 89.99, grade_point: 9, is_pass: true },
          { grade: 'A', min_value: 70, max_value: 79.99, grade_point: 8, is_pass: true },
          { grade: 'B', min_value: 50, max_value: 69.99, grade_point: 6, is_pass: true },
          { grade: 'P', min_value: 40, max_value: 49.99, grade_point: 4, is_pass: true },
          { grade: 'F', min_value: 0, max_value: 39.99, grade_point: 0, is_pass: false },
        ],
      })
    );
    expect(gpAbs.status).toBe(201);
    state.absGradePatternAId = gpAbs.body.id;

    const gpRel = await asA(
      request(app.getHttpServer()).post(`${BASE}/settings/grade-patterns`).send({
        name: 'Statistical Relative Mean±SD',
        kind: 'relative',
        relative_method: { formula: 'mean_sd', min_pass_marks: 40 },
      })
    );
    expect(gpRel.status).toBe(201);
    state.relGradePatternAId = gpRel.body.id;

    const copyGp = await asA(request(app.getHttpServer()).post(`${BASE}/settings/grade-patterns/${gpAbs.body.id}/copy`));
    expect(copyGp.status).toBe(201);

    await asA(
      request(app.getHttpServer()).post(`${BASE}/settings/result-templates`).send({
        name: 'Autonomous CIE+ESE Result Template',
        columns: [
          { seq: 1, name: 'Total', operation: 'sum', operands: ['internal_marks', 'external_marks'] },
          { seq: 2, name: 'Second Highest', operation: 'second_highest', operands: [] },
          { seq: 3, name: 'Grace', operation: 'applied_grace_marks', operands: [] },
          { seq: 4, name: 'Pass With Grace', operation: 'pass_with_grace', operands: [] },
        ],
      })
    ).expect(201);

    await asA(
      request(app.getHttpServer()).post(`${BASE}/settings/moderation-criteria`).send({
        name: 'VTU 15% Difference L3 Trigger',
        config: { diff_pct_threshold: 15, levels: [1, 2, 3] },
      })
    ).expect(201);

    // Course 1: consider_for_sgpa = true; Course 2: consider_for_sgpa = false (for Business Rule 5!)
    await asA(
      request(app.getHttpServer()).post(`${BASE}/settings/course-wise`).send({
        course_id: course1AId,
        assessment_type_id: state.assessmentTypeAId,
        grade_pattern_id: state.absGradePatternAId,
        consider_for_sgpa: true,
        regular_fee: '350.00',
        backlog_fee: '500.00',
        applicable_credits: 4.0,
      })
    ).expect(201);

    await asA(
      request(app.getHttpServer()).post(`${BASE}/settings/course-wise`).send({
        course_id: course2AId,
        assessment_type_id: state.assessmentTypeAId,
        grade_pattern_id: state.absGradePatternAId,
        consider_for_sgpa: false,
        exclude_credit_based_sgpa: true,
        regular_fee: '200.00',
        backlog_fee: '300.00',
        applicable_credits: 3.0,
      })
    ).expect(201);

    // Editable templates (Hall ticket + Grade Card + Transcript)
    const htTmpl = await asA(
      request(app.getHttpServer()).post(`${BASE}/templates`).send({
        kind: 'hall_ticket',
        name: 'Official Hall Ticket (Sem & Detention)',
        body_html: '<div>Hall Ticket Sem {{semester_no}} - {{student_name}} ({{prn}}) - {{detention_remark}}</div>',
        is_default: true,
      })
    );
    expect(htTmpl.status).toBe(201);
    state.htTemplateAId = htTmpl.body.id;

    const preview = await asA(request(app.getHttpServer()).get(`${BASE}/templates/${htTmpl.body.id}/preview`));
    expect(preview.status).toBe(200);
    expect(preview.body.rendered_html).toContain('Hall Ticket Sem');

    const gcTmpl = await asA(
      request(app.getHttpServer()).post(`${BASE}/templates`).send({
        kind: 'grade_card',
        name: 'Official Grade Card Template',
        body_html: '<div>Grade Card {{serial_no}} - SGPA {{sgpa}} CGPA {{cgpa}}</div>',
        is_default: true,
      })
    );
    expect(gcTmpl.status).toBe(201);
    state.gcTemplateAId = gcTmpl.body.id;

    // CSV Import template download, validation error file & round trip
    const tmplCsv = await asA(request(app.getHttpServer()).get(`${BASE}/settings/course-wise/import/template`));
    expect(tmplCsv.status).toBe(200);
    expect(tmplCsv.text).toContain('course_code,assessment_type');

    const impRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/settings/course-wise/import`)
        .send({
          csv: [
            'course_code,assessment_type,consider_for_sgpa,regular_fee,backlog_fee,applicable_credits,exclude_credit_based_sgpa',
            'CS101,End-Semester Regular Theory,true,400.00,550.00,4.0,false',
            'UNKNOWN999,End-Semester Regular Theory,true,300.00,400.00,3.0,false',
          ].join('\n'),
        })
    );
    expect(impRes.status).toBe(201);
    expect(impRes.body.ok_rows).toBe(1);
    expect(impRes.body.error_rows).toBe(1);

    const errCsv = await asA(
      request(app.getHttpServer()).get(`${BASE}/import-jobs/${impRes.body.import_job_id}/errors`)
    );
    expect(errCsv.status).toBe(200);
    expect(errCsv.text).toContain('UNKNOWN999');
  });

  // =========================================================================
  // 4. ASSESSMENTS, EXAMS, AUTO QP, HALL TICKETS (RULE 3), SEATING & DEADLINES (RULE 2)
  // =========================================================================

  it('creates assessment & exams, generates QP from Question Bank, enforces Rule 3 hall ticket unpaid fee block, and generates alternative seating', async () => {
    const assRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/assessments`).send({
        exam_session_id: state.sessionAId,
        assessment_type_id: state.assessmentTypeAId,
        program_id: progAId,
        semester_no: 1,
        title: 'B.Tech Sem 1 End-Sem Assessment',
        faculty_can_add_exams: true,
        hall_ticket_fee_restriction: true,
        hall_ticket_template_id: state.htTemplateAId,
        marks_entry_until: new Date(Date.now() + 86400000).toISOString(),
        answer_sheet_view_until: new Date(Date.now() + 86400000).toISOString(),
      })
    );
    expect(assRes.status).toBe(201);
    state.assessmentAId = assRes.body.id;

    const ex1 = await asA(
      request(app.getHttpServer()).post(`${BASE}/exams`).send({
        assessment_id: state.assessmentAId,
        term_id: termAId,
        offering_id: offering1AId,
        name: 'CS101 End-Sem Theory',
        max_marks: 100,
        pass_marks: 40,
        paper_setter_id: emp1PersonAId,
        set_labels: ['Set A'],
      })
    );
    expect(ex1.status).toBe(201);
    state.exam1AId = ex1.body.id;
    state.set1AId = ex1.body.sets[0].id;

    const ex2 = await asA(
      request(app.getHttpServer()).post(`${BASE}/exams`).send({
        assessment_id: state.assessmentAId,
        term_id: termAId,
        offering_id: offering2AId,
        name: 'AU102 Audit Paper',
        max_marks: 100,
        pass_marks: 40,
      })
    );
    expect(ex2.status).toBe(201);
    state.exam2AId = ex2.body.id;

    // Auto-generate QP from Question Bank + Review Question Paper
    const autoQp = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/exams/${state.exam1AId}/sets/${state.set1AId}/auto-generate`)
        .send({ question_count: 2 })
    );
    expect(autoQp.status).toBe(201);
    expect(autoQp.body.questions_added).toBe(2);

    await asA(
      request(app.getHttpServer())
        .post(`${BASE}/sets/${state.set1AId}/review`)
        .send({ status: 'approved', remarks: 'Approved by QP Scrutiny Board' })
    ).expect(201);

    // Register students to both exams
    await asA(
      request(app.getHttpServer())
        .post(`${BASE}/exams/${state.exam1AId}/register-students`)
        .send({ from_academic_planning: true, set_id: state.set1AId })
    ).expect(201);
    await asA(
      request(app.getHttpServer())
        .post(`${BASE}/exams/${state.exam2AId}/register-students`)
        .send({ from_academic_planning: true })
    ).expect(201);

    // Business Rule 3: Hall tickets blocked for Student 2 (unpaid fee_invoice) when restriction is on!
    const htGen = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/assessments/${state.assessmentAId}/generate-hall-tickets`)
        .send({})
    );
    expect(htGen.status).toBe(201);
    expect(htGen.body.issued_count).toBe(4); // Student 1 & Student 3 across 2 exams
    expect(htGen.body.blocked_count).toBe(2); // Student 2 blocked across 2 exams

    const stud1Ht = await asA(
      request(app.getHttpServer()).get(`${BASE}/student/exams/${state.exam1AId}/hall-ticket`),
      student1AToken
    );
    expect(stud1Ht.status).toBe(200);
    expect(stud1Ht.body.eligible).toBe(true);

    const stud2BlockedHt = await asA(
      request(app.getHttpServer()).get(`${BASE}/student/exams/${state.exam1AId}/hall-ticket`),
      student2AToken
    );
    expect(stud2BlockedHt.status).toBe(403);
    expect(stud2BlockedHt.body.code).toBe('HALL_TICKET_BLOCKED_UNPAID_FEES');

    // Alternative seating arrangement across multiple exams + CSV export
    const seatGen = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/seating/generate`)
        .send({
          assessment_id: state.assessmentAId,
          hall_ids: [state.hallAId],
          alternative_seating: true,
        })
    );
    expect(seatGen.status).toBe(201);
    expect(seatGen.body.assigned_count).toBe(4);

    const seatCsv = await asA(
      request(app.getHttpServer()).get(`${BASE}/seating/export?assessment_id=${state.assessmentAId}`)
    );
    expect(seatCsv.status).toBe(200);
    expect(seatCsv.text).toContain('Hall A-101');
  });

  it('Business Rule 2: closes marks entry and answer-sheet viewing after assessment deadlines', async () => {
    // Enter initial marks while open
    await asA(
      request(app.getHttpServer())
        .post(`${BASE}/exams/${state.exam1AId}/performance`)
        .send({
          entries: [
            { student_id: student1AId, total_marks: 85, status: 'graded' },
            { student_id: student2AId, total_marks: 65, status: 'graded' },
            { student_id: student3AId, total_marks: 37, status: 'graded' }, // 37/100 -> 3 marks short of 40 for Grace Rule test!
          ],
        })
    ).expect(201);

    await asA(
      request(app.getHttpServer())
        .post(`${BASE}/exams/${state.exam2AId}/performance`)
        .send({
          entries: [
            { student_id: student1AId, total_marks: 42, status: 'graded' }, // Low grade in excluded course AU102 must NOT lower SGPA!
            { student_id: student2AId, total_marks: 72, status: 'graded' },
            { student_id: student3AId, total_marks: 78, status: 'graded' },
          ],
        })
    ).expect(201);

    // Answer sheet view succeeds while open
    const openView = await asA(
      request(app.getHttpServer()).get(`${BASE}/student/exams/${state.exam1AId}/answer-sheet`),
      student1AToken
    );
    expect(openView.status).toBe(200);

    // Close both deadlines (past timestamp)
    const pastIso = new Date(Date.now() - 3600_000).toISOString();
    await asA(
      request(app.getHttpServer())
        .put(`${BASE}/assessments/${state.assessmentAId}`)
        .send({ marks_entry_until: pastIso, answer_sheet_view_until: pastIso })
    ).expect(200);

    // Marks entry must now fail with MARKS_ENTRY_CLOSED
    const closedMarks = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/exams/${state.exam1AId}/performance`)
        .send({ entries: [{ student_id: student1AId, total_marks: 90 }] })
    );
    expect(closedMarks.status).toBe(422);
    expect(closedMarks.body.code).toBe('MARKS_ENTRY_CLOSED');

    // Answer sheet view must now fail with ANSWER_SHEET_VIEW_CLOSED
    const closedSheet = await asA(
      request(app.getHttpServer()).get(`${BASE}/student/exams/${state.exam1AId}/answer-sheet`),
      student1AToken
    );
    expect(closedSheet.status).toBe(403);
    expect(closedSheet.body.code).toBe('ANSWER_SHEET_VIEW_CLOSED');

    // Reopen deadlines for subsequent DVS evaluation tests
    const futureIso = new Date(Date.now() + 7 * 86400_000).toISOString();
    await asA(
      request(app.getHttpServer())
        .put(`${BASE}/assessments/${state.assessmentAId}`)
        .send({ marks_entry_until: futureIso, answer_sheet_view_until: futureIso })
    ).expect(200);
  });

  // =========================================================================
  // 5. BARCODES, PACKETS, MODERATORS, RESEND EMAIL & BLIND DVS (RULE 7)
  // =========================================================================

  it('Business Rule 7: evaluates answer booklets by barcode / dummy number with zero student identity exposed, plus packets & Resend emails', async () => {
    const bcRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/exams/${state.exam1AId}/barcodes`).send({ prefix: 'BC-CS101' })
    );
    expect(bcRes.status).toBe(201);
    expect(bcRes.body.count).toBe(3);
    const firstBarcode = bcRes.body.booklets[0].barcode;
    state.firstBarcode = firstBarcode;

    // Add external moderator & send Resend credentials email
    const modRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/moderators`).send({
        first_name: 'Prof. Narayana',
        last_name: 'Murthy',
        email: 'narayana.mod@vtu.test',
        is_external: true,
        organisation: 'State Technological University',
      })
    );
    expect(modRes.status).toBe(201);
    state.moderatorAId = modRes.body.id;

    const emailRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/emails/send`).send({
        purpose: 'moderator_credentials',
        moderator_id: state.moderatorAId,
        exam_id: state.exam1AId,
      })
    );
    expect(emailRes.status).toBe(201);
    expect(emailRes.body.provider_ref).toBe('resend');

    // Create packet, add barcode, lock packet, upload scan
    const pktRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/packets`).send({
        exam_id: state.exam1AId,
        packet_no: 'PKT-001',
        moderator_id: state.moderatorAId,
      })
    );
    expect(pktRes.status).toBe(201);
    state.packetAId = pktRes.body.id;

    await asA(
      request(app.getHttpServer()).post(`${BASE}/packets/${state.packetAId}/barcodes`).send({ barcode: firstBarcode })
    ).expect(201);

    await asA(
      request(app.getHttpServer())
        .put(`${BASE}/packets/${state.packetAId}`)
        .send({ exam_id: state.exam1AId, packet_no: 'PKT-001', is_locked: true })
    ).expect(200);

    // Locked packet refuses adding another barcode
    const lockedAdd = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/packets/${state.packetAId}/barcodes`)
        .send({ barcode: bcRes.body.booklets[1].barcode })
    );
    expect(lockedAdd.status).toBe(409);
    expect(lockedAdd.body.code).toBe('PACKET_LOCKED');

    await asA(
      request(app.getHttpServer()).post(`${BASE}/booklets/upload-scan`).send({ barcode: firstBarcode, pages: 20 })
    ).expect(201);

    // Verify blind DVS list and detail expose ZERO student identity fields!
    const blindList = await asA(request(app.getHttpServer()).get(`${BASE}/moderator/booklets`));
    expect(blindList.status).toBe(200);
    expect(blindList.body.data.length).toBe(3);

    const forbiddenKeys = [
      'student_id',
      'student_name',
      'first_name',
      'last_name',
      'admission_no',
      'prn',
      'roll_no',
      'enrollment_no',
      'person_id',
      'email',
    ];
    for (const item of blindList.body.data) {
      for (const fk of forbiddenKeys) {
        expect(item).not.toHaveProperty(fk);
      }
      expect(item.barcode).toBeTruthy();
      expect(item.dummy_no).toBeTruthy();
    }

    // L1 & L2 blind evaluation
    const evalL1 = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/moderator/booklets/${encodeURIComponent(firstBarcode)}/evaluate`)
        .send({ level: 1, marks: 84, moderator_id: state.moderatorAId })
    );
    expect(evalL1.status).toBe(201);
    for (const fk of forbiddenKeys) {
      expect(evalL1.body).not.toHaveProperty(fk);
    }

    const evalL2 = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/moderator/booklets/${encodeURIComponent(firstBarcode)}/evaluate`)
        .send({ level: 2, marks: 86, moderator_id: state.moderatorAId })
    );
    expect(evalL2.status).toBe(201);
    expect(evalL2.body.evaluated_marks).toBe('86.00');
  });

  // =========================================================================
  // 6. EXAM FORMS & RAZORPAY INTEGRATION
  // =========================================================================

  it('processes exam form applications, Razorpay orders, HMAC signature verification, receipts & webhooks', async () => {
    const efRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/exam-forms`).send({
        exam_session_id: state.sessionAId,
        title: 'Nov-Dec 2026 Semester 1 Exam Form',
        semester_type: 'odd',
        fee_applicable: true,
        auto_select_subjects: true,
      })
    );
    expect(efRes.status).toBe(201);
    state.examFormAId = efRes.body.id;

    const appRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/exam-forms/${state.examFormAId}/applications`).send({}),
      student1AToken
    );
    expect(appRes.status).toBe(201);
    expect(appRes.body.fee_amount).toBe('1500.00');
    state.applicationAId = appRes.body.id;

    const ordRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/exam-form-applications/${state.applicationAId}/razorpay-order`).send({}),
      student1AToken
    );
    expect(ordRes.status).toBe(201);
    expect(ordRes.body.amount_inr).toBe('1500.00');

    // Invalid signature rejected
    const badSig = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/exam-form-applications/${state.applicationAId}/razorpay-verify`)
        .send({
          provider_order_id: ordRes.body.provider_order_id,
          provider_payment_id: 'pay_test_001',
          signature: 'invalid_signature',
        }),
      student1AToken
    );
    expect(badSig.status).toBe(400);
    expect(badSig.body.code).toBe('INVALID_RAZORPAY_SIGNATURE');

    // Valid HMAC-SHA256 signature books receipt
    const validSig = crypto
      .createHmac('sha256', RAZORPAY_SECRET)
      .update(`${ordRes.body.provider_order_id}|pay_test_001`)
      .digest('hex');

    const okVerify = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/exam-form-applications/${state.applicationAId}/razorpay-verify`)
        .send({
          provider_order_id: ordRes.body.provider_order_id,
          provider_payment_id: 'pay_test_001',
          signature: validSig,
        }),
      student1AToken
    );
    expect(okVerify.status).toBe(201);
    expect(okVerify.body.verified).toBe(true);
    expect(okVerify.body.receipt_no).toContain('EXF-');

    // Idempotent webhook test
    const wh1 = await request(app.getHttpServer())
      .post(`${BASE}/webhooks/razorpay`)
      .set('Host', HOST_A)
      .send({
        id: 'evt_aex_unique_001',
        event: 'payment.captured',
        payload: { payment: { entity: { order_id: ordRes.body.provider_order_id, id: 'pay_test_001' } } },
      });
    expect(wh1.status).toBe(201);
    expect(wh1.body.processed).toBe(true);

    const whDup = await request(app.getHttpServer())
      .post(`${BASE}/webhooks/razorpay`)
      .set('Host', HOST_A)
      .send({ id: 'evt_aex_unique_001', event: 'payment.captured' });
    expect(whDup.status).toBe(201);
    expect(whDup.body.duplicate).toBe(true);
  });

  // =========================================================================
  // 7. RESULTS ENGINE (RULES 4, 5, 6), REVALUATION, LEDGERS, GRADE CARDS, PDF WORKER
  // =========================================================================

  it('Business Rules 4, 5, 6: enforces SGPA consider_for_sgpa filter, relative grading SD, separate grace mark caps, full result lifecycle & locked immutability', async () => {
    const resCreate = await asA(
      request(app.getHttpServer()).post(`${BASE}/results`).send({
        exam_session_id: state.sessionAId,
        assessment_id: state.assessmentAId,
        title: 'B.Tech Sem 1 Final Result',
        consider_for_sgpa: true,
        website_slug: 'aex-a-sem1-2026',
      })
    );
    expect(resCreate.status).toBe(201);
    expect(resCreate.body.status).toBe('draft');
    state.resultAId = resCreate.body.id;

    // Out-of-order publish from draft must fail
    const badPublish = await asA(request(app.getHttpServer()).post(`${BASE}/results/${state.resultAId}/publish`));
    expect(badPublish.status).toBe(400);
    expect(badPublish.body.code).toBe('INVALID_RESULT_STATUS_TRANSITION');

    // Step 1: Calculate result (with Relative Grading test first, then Absolute + Grace test)
    const relCalc = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/results/${state.resultAId}/calculate`)
        .send({ grade_pattern_id: state.relGradePatternAId, apply_grace_marks: false })
    );
    expect(relCalc.status).toBe(201);
    expect(relCalc.body.status).toBe('calculated');
    expect(relCalc.body.course_statistics.length).toBeGreaterThanOrEqual(2);
    expect(relCalc.body.course_statistics[0].std_dev).toBeGreaterThan(0);

    // Recalculate using Absolute pattern WITHOUT auto-grace so we test explicit Grace Cap & Raw Marks Separation (Rule 6)
    const absCalc = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/results/${state.resultAId}/calculate`)
        .send({ grade_pattern_id: state.absGradePatternAId, apply_grace_marks: false })
    );
    expect(absCalc.status).toBe(201);

    // Business Rule 5 Check: Student 1 scored 86 in CS101 (A+, 9.00 GP, consider_for_sgpa = true)
    // and 42 in AU102 (P, 4.00 GP, consider_for_sgpa = false, exclude_credit_based_sgpa = true).
    // Because AU102 is excluded from SGPA, Student 1's SGPA MUST be 9.00 (NOT weighted average with 4.00)!
    const s1Term = absCalc.body.term_results.find((t: any) => t.student_id === student1AId);
    expect(s1Term.sgpa).toBe('9.00');
    expect(s1Term.cgpa).toBe('9.00');

    // Business Rule 6 Check: Student 3 scored 37.00 in CS101 (fail). Grace cap per course = 5.
    const s3Course1 = absCalc.body.course_results.find(
      (cr: any) => cr.student_id === student3AId && cr.course_code === 'CS101'
    );
    expect(s3Course1.total_marks).toBe('37.00');
    expect(s3Course1.result).toBe('fail');

    // Exceeding grace cap (requesting 6 > max_per_course 5) must be rejected!
    const capExceeded = await asA(
      request(app.getHttpServer()).post(`${BASE}/results/${state.resultAId}/award-grace`).send({
        course_result_id: s3Course1.course_result_id,
        marks: 6,
        rule_code: 'passing',
      })
    );
    expect(capExceeded.status).toBe(400);
    expect(capExceeded.body.code).toBe('GRACE_MARK_CAP_EXCEEDED');

    // Awarding 3 grace marks succeeds, passes the student, AND keeps raw total_marks = 37.00 separate!
    const graceOk = await asA(
      request(app.getHttpServer()).post(`${BASE}/results/${state.resultAId}/award-grace`).send({
        course_result_id: s3Course1.course_result_id,
        marks: 3,
        rule_code: 'passing',
      })
    );
    expect(graceOk.status).toBe(201);
    expect(graceOk.body.raw_total_marks).toBe('37.00');
    expect(graceOk.body.effective_marks).toBe('40.00');

    const checkSep = await asA(request(app.getHttpServer()).get(`${BASE}/results/${state.resultAId}`));
    const s3After = checkSep.body.course_results.find((cr: any) => cr.course_result_id === s3Course1.course_result_id);
    expect(s3After.total_marks).toBe('37.00'); // Raw marks untouched!
    expect(s3After.grace_marks).toBe('3.00'); // Stored separately in grace_award!
    expect(s3After.result).toBe('pass');

    // Business Rule 4 Lifecycle: calculated -> pending_approval -> approved -> published -> locked
    const sendApp = await asA(request(app.getHttpServer()).post(`${BASE}/results/${state.resultAId}/send-for-approval`));
    expect(sendApp.status).toBe(201);
    expect(sendApp.body.status).toBe('pending_approval');

    const approveRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/results/${state.resultAId}/approve`)
        .send({ decision: 'approved', remark: 'Verified by Result Moderation Committee' })
    );
    expect(approveRes.status).toBe(201);
    expect(approveRes.body.status).toBe('approved');

    const pubRes = await asA(request(app.getHttpServer()).post(`${BASE}/results/${state.resultAId}/publish`));
    expect(pubRes.status).toBe(201);
    expect(pubRes.body.status).toBe('published');

    // Public Website Result Lookup via PRN & DOB
    const pubLookupWrongDob = await request(app.getHttpServer())
      .post(`${BASE}/public/results/aex-a-sem1-2026/lookup`)
      .set('Host', HOST_A)
      .send({ prn: 'AEXPRN001', dob: '2001-01-01' });
    expect(pubLookupWrongDob.status).toBe(401);
    expect(pubLookupWrongDob.body.code).toBe('INVALID_PRN_DOB');

    const pubLookupOk = await request(app.getHttpServer())
      .post(`${BASE}/public/results/aex-a-sem1-2026/lookup`)
      .set('Host', HOST_A)
      .send({ prn: 'AEXPRN001', dob: '15/05/2006' });
    expect(pubLookupOk.status).toBe(201);
    expect(pubLookupOk.body.summary.sgpa).toBe('9.00');

    // Lock result
    const lockRes = await asA(request(app.getHttpServer()).post(`${BASE}/results/${state.resultAId}/lock`));
    expect(lockRes.status).toBe(201);
    expect(lockRes.body.status).toBe('locked');

    // Recalculating a locked result MUST be refused with 409 RESULT_LOCKED!
    const recalcLocked = await asA(
      request(app.getHttpServer()).post(`${BASE}/results/${state.resultAId}/calculate`).send({})
    );
    expect(recalcLocked.status).toBe(409);
    expect(recalcLocked.body.code).toBe('RESULT_LOCKED');
  });

  it('handles re-evaluations, result ledgers, grade card serial series, transcripts, reports & worker PDF rendering', async () => {
    const exDet = await asA(request(app.getHttpServer()).get(`${BASE}/exams/${state.exam1AId}`));
    const attemptId = exDet.body.registered_students[0].attempt_id;

    const revRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/revaluations`).send({
        attempt_id: attemptId,
        kind: 'revaluation',
        reason: 'Recount Section B',
        re_evaluator_id: state.moderatorAId,
      })
    );
    expect(revRes.status).toBe(201);

    await asA(
      request(app.getHttpServer())
        .put(`${BASE}/revaluations/${revRes.body.id}`)
        .send({ new_marks: 88, status: 'recheck_confirmed', notify_email: true })
    ).expect(200);

    // Result Ledger with hide_failed_sgpa
    const ledRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/ledgers`).send({
        title: 'Sem 1 Master Ledger',
        sources: [{ exam_result_id: state.resultAId, consider_backlog: true }],
      })
    );
    expect(ledRes.status).toBe(201);

    const ledView = await asA(
      request(app.getHttpServer()).get(`${BASE}/ledgers/${ledRes.body.id}/view?hide_failed_sgpa=true`)
    );
    expect(ledView.status).toBe(200);
    expect(ledView.body.students.length).toBe(3);

    // Grade Card Structure & Issue with number_series serial_no
    const gcsRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/grade-cards/structures`).send({
        academic_year_id: ayAId,
        program_id: progAId,
        template_id: state.gcTemplateAId,
        config: { degree_grading_basis: 'cgpa', show_graph: true },
      })
    );
    expect(gcsRes.status).toBe(201);

    const gciRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/grade-cards/issue`).send({
        structure_id: gcsRes.body.id,
        exam_result_id: state.resultAId,
        remark_ids: [state.remarkAId],
      })
    );
    expect(gciRes.status).toBe(201);
    expect(gciRes.body.issued_count).toBe(3);
    expect(gciRes.body.issues[0].serial_no).toContain('GC-');

    // Transcript request & workflow decision
    const trReq = await asA(
      request(app.getHttpServer()).post(`${BASE}/transcripts`).send({ kind: 'transcript', copies: 2 }),
      student1AToken
    );
    expect(trReq.status).toBe(201);

    const trDec = await asA(
      request(app.getHttpServer()).post(`${BASE}/transcripts/${trReq.body.id}/decide`).send({ decision: 'issued' })
    );
    expect(trDec.status).toBe(201);
    expect(trDec.body.status).toBe('issued');

    // COE & IQAC Reports
    const iqacRep = await asA(request(app.getHttpServer()).get(`${BASE}/reports/iqac_assessment`));
    expect(iqacRep.status).toBe(200);
    expect(iqacRep.body.rows.length).toBeGreaterThanOrEqual(1);

    // Editable document_template print + Worker PDF rendering verification
    const printRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/print`).send({
        document_kind: 'hall_ticket',
        template_id: state.htTemplateAId,
      })
    );
    expect(printRes.status).toBe(201);
    expect(printRes.body.status).toBe('done');
    expect(printRes.body.byte_length).toBeGreaterThan(100);

    const workerRendered = await renderDocumentTemplateToPdf(printRes.body.worker_payload);
    expect(workerRendered.status).toBe('done');
    expect(Buffer.from(workerRendered.pdfBase64, 'base64').toString('utf8')).toContain('%PDF-1.4');

    // Audit log check
    const logsRes = await asA(request(app.getHttpServer()).get(`${BASE}/activity-logs`));
    expect(logsRes.status).toBe(200);
    expect(logsRes.body.total).toBeGreaterThan(5);
  });

  // =========================================================================
  // 8. TWO-COLLEGE RLS TENANT ISOLATION (COLLEGE A vs COLLEGE B)
  // =========================================================================

  it('proves strict PostgreSQL RLS two-college isolation across all autonomous_exam tables and endpoints', async () => {
    const bSessions = await asB(request(app.getHttpServer()).get(`${BASE}/sessions`));
    expect(bSessions.status).toBe(200);
    expect(bSessions.body.data).toHaveLength(0);

    const bAssessments = await asB(request(app.getHttpServer()).get(`${BASE}/assessments`));
    expect(bAssessments.status).toBe(200);
    expect(bAssessments.body.data).toHaveLength(0);

    const bExams = await asB(request(app.getHttpServer()).get(`${BASE}/exams`));
    expect(bExams.status).toBe(200);
    expect(bExams.body.data).toHaveLength(0);

    const bBooklets = await asB(request(app.getHttpServer()).get(`${BASE}/moderator/booklets`));
    expect(bBooklets.status).toBe(200);
    expect(bBooklets.body.data).toHaveLength(0);

    const bResults = await asB(request(app.getHttpServer()).get(`${BASE}/results`));
    expect(bResults.status).toBe(200);
    expect(bResults.body.data).toHaveLength(0);

    const bCrossResult = await asB(request(app.getHttpServer()).get(`${BASE}/results/${state.resultAId}`));
    expect(bCrossResult.status).toBe(404);

    const bCrossUpdateSession = await asB(
      request(app.getHttpServer()).put(`${BASE}/sessions/${state.sessionAId}`).send({ title: 'Tampered' })
    );
    expect(bCrossUpdateSession.status).toBe(404);

    // College B can create its own isolated session cleanly
    const bOwnSession = await asB(
      request(app.getHttpServer()).post(`${BASE}/sessions`).send({
        academic_year_id: ayBId,
        title: 'University B Summer Session 2027',
      })
    );
    expect(bOwnSession.status).toBe(201);
  });
});
