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
const BASE = '/api/v1/outcomes';
const HOST_A = 'outcomes-a.test';
const HOST_B = 'outcomes-b.test';

async function cleanupOutcomesColleges(query: any) {
  const insts = await query("SELECT id FROM institution WHERE code IN ('test_obe_a', 'test_obe_b')");
  const ids = insts.rows.map((r: any) => r.id);
  if (ids.length === 0) return;
  const del = (sql: string) => query(sql, [ids]);

  await del('DELETE FROM audit_log WHERE institution_id = ANY($1)');
  await del('DELETE FROM module_setting WHERE institution_id = ANY($1)');
  await del('DELETE FROM feedback_response WHERE institution_id = ANY($1)');
  await del('DELETE FROM feedback_survey WHERE institution_id = ANY($1)');
  await del('DELETE FROM feedback_question WHERE institution_id = ANY($1)');
  await del('DELETE FROM feedback_type WHERE institution_id = ANY($1)');
  await del('DELETE FROM question_score WHERE institution_id = ANY($1)');
  await del('DELETE FROM exam_attempt WHERE institution_id = ANY($1)');
  await del('DELETE FROM paper_question WHERE institution_id = ANY($1)');
  await del('DELETE FROM paper_set WHERE institution_id = ANY($1)');
  await del('DELETE FROM exam_paper WHERE institution_id = ANY($1)');
  await del('DELETE FROM exam WHERE institution_id = ANY($1)');
  await del('DELETE FROM question WHERE institution_id = ANY($1)');
  await del('DELETE FROM attainment_result WHERE institution_id = ANY($1)');
  await del('DELETE FROM attainment_rule WHERE institution_id = ANY($1)');
  await del('DELETE FROM obe_setting WHERE institution_id = ANY($1)');
  await del('DELETE FROM unit_co_map WHERE institution_id = ANY($1)');
  await del('DELETE FROM co_po_map WHERE institution_id = ANY($1)');
  await del('DELETE FROM performance_indicator WHERE institution_id = ANY($1)');
  await del('DELETE FROM competency WHERE institution_id = ANY($1)');
  await del('DELETE FROM peo_mission_map WHERE institution_id = ANY($1)');
  await del('DELETE FROM department_mission WHERE institution_id = ANY($1)');
  await del('DELETE FROM program_educational_objective WHERE institution_id = ANY($1)');
  await del('DELETE FROM program_outcome WHERE institution_id = ANY($1)');
  await del('DELETE FROM course_outcome WHERE institution_id = ANY($1)');
  await del('DELETE FROM syllabus_topic WHERE institution_id = ANY($1)');
  await del('DELETE FROM syllabus_unit WHERE institution_id = ANY($1)');
  await del('DELETE FROM course_registration WHERE institution_id = ANY($1)');
  await del('DELETE FROM student_enrollment WHERE institution_id = ANY($1)');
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

describe('Prompt 22: Outcome-based education (outcomes) Module Suite', () => {
  let app: INestApplication;

  let collegeAId: string;
  let collegeBId: string;

  let ayAId: string;
  let deptAId: string;
  let progAId: string;
  let batchAId: string;
  let termAId: string;
  let sectionAId: string;
  let courseAId: string;
  let unitAId: string;
  let offeringAId: string;
  let facAId: string;
  let studentAIds: string[] = [];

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
    studentAIds = [];

    await withPlatformTransaction(async ({ query }) => {
      await cleanupOutcomesColleges(query);

      // ----------------- COLLEGE A (starts with outcomes OFF by default) -----------------
      const instA = await query(
        `INSERT INTO institution (code, name, type, status)
         VALUES ('test_obe_a', 'OBE Autonomous Institute A', 'autonomous_college', 'active')
         RETURNING id`
      );
      collegeAId = String(instA.rows[0].id);

      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeAId,
        HOST_A,
      ]);

      // Enable course_management dependency; keep outcomes OFF initially
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'course_management', true)`,
        [collegeAId]
      );

      await query(
        `INSERT INTO institution_profile (institution_id, short_name, institute_code, email)
         VALUES ($1, 'OBEIA', 'AISHE-C-94001', 'info@outcomes-a.test')`,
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
         VALUES ($1, $2, 'Semester 1', 1, '2026-07-01', '2026-11-30') RETURNING id`,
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

      const bA = await query(
        `INSERT INTO batch (institution_id, program_id, start_year, end_year)
         VALUES ($1, $2, 2026, 2030) RETURNING id`,
        [collegeAId, progAId]
      );
      batchAId = String(bA.rows[0].id);

      const secA = await query(
        `INSERT INTO section (institution_id, batch_id, term_id, name)
         VALUES ($1, $2, $3, 'Division A') RETURNING id`,
        [collegeAId, batchAId, termAId]
      );
      sectionAId = String(secA.rows[0].id);

      const cA = await query(
        `INSERT INTO course (institution_id, department_id, code, title, course_type, course_kind, credits)
         VALUES ($1, $2, 'CSE-101', 'Design & Analysis of Algorithms', 'theory', 'theory', 4.0) RETURNING id`,
        [collegeAId, deptAId]
      );
      courseAId = String(cA.rows[0].id);

      await query(
        `INSERT INTO curriculum_course (institution_id, program_id, course_id, term_no, is_elective)
         VALUES ($1, $2, $3, 1, false)`,
        [collegeAId, progAId, courseAId]
      );

      const uA = await query(
        `INSERT INTO syllabus_unit (institution_id, course_id, seq, title, planned_hours)
         VALUES ($1, $2, 1, 'Unit 1: Recurrences & Asymptotic Bounds', 12.0) RETURNING id`,
        [collegeAId, courseAId]
      );
      unitAId = String(uA.rows[0].id);

      const offA = await query(
        `INSERT INTO course_offering (institution_id, course_id, term_id, section_id, status)
         VALUES ($1, $2, $3, $4, 'running') RETURNING id`,
        [collegeAId, courseAId, termAId, sectionAId]
      );
      offeringAId = String(offA.rows[0].id);

      // People & Users in College A
      const pAdmin = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Arjun', 'Coordinator', 'admin@obe-a.test') RETURNING id`,
        [collegeAId]
      );
      const pFac = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Kavita', 'Menon', 'fac@obe-a.test') RETURNING id`,
        [collegeAId]
      );
      const pRest = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Hostel', 'Warden', 'warden@obe-a.test') RETURNING id`,
        [collegeAId]
      );

      const eFac = await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type)
         VALUES ($1, $2, 'FAC-OBE-01', $3, 'Professor', 'teaching') RETURNING id`,
        [collegeAId, pFac.rows[0].id, deptAId]
      );
      facAId = String(eFac.rows[0].id);

      await query(
        `INSERT INTO offering_faculty (institution_id, offering_id, employee_id, role, from_date)
         VALUES ($1, $2, $3, 'primary', '2026-07-01')`,
        [collegeAId, offeringAId, facAId]
      );

      // Create 4 students for exact 75% / 50% / 100% attainment math
      for (let i = 1; i <= 4; i++) {
        const ps = await query(
          `INSERT INTO person (institution_id, first_name, last_name, email)
           VALUES ($1, $2, 'Learner', $3) RETURNING id`,
          [collegeAId, `Student${i}`, `stu${i}@obe-a.test`]
        );
        const st = await query(
          `INSERT INTO student (institution_id, person_id, admission_no, roll_no, status)
           VALUES ($1, $2, $3, $4, 'active') RETURNING id`,
          [collegeAId, ps.rows[0].id, `ADM-OBE-0${i}`, `CSE-0${i}`]
        );
        studentAIds.push(String(st.rows[0].id));
        await query(
          `INSERT INTO course_registration (institution_id, student_id, offering_id, attempt_type)
           VALUES ($1, $2, $3, 'regular')`,
          [collegeAId, st.rows[0].id, offeringAId]
        );
        if (i === 1) {
          const uStu = await query(
            `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
             VALUES ($1, $2, 'stu1_obe_a', $3, 'active') RETURNING id`,
            [collegeAId, ps.rows[0].id, pwHash]
          );
          stuAUserId = String(uStu.rows[0].id);
        }
      }

      const uAdmin = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin_obe_a', $3, 'active') RETURNING id`,
        [collegeAId, pAdmin.rows[0].id, pwHash]
      );
      adminAUserId = String(uAdmin.rows[0].id);

      const uFac = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'fac_obe_a', $3, 'active') RETURNING id`,
        [collegeAId, pFac.rows[0].id, pwHash]
      );
      facAUserId = String(uFac.rows[0].id);

      const uRest = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'warden_obe_a', $3, 'active') RETURNING id`,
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
         SELECT $1, $2, id FROM permission WHERE code LIKE 'outcomes.%'`,
        [collegeAId, rAdmin.rows[0].id]
      );
      await query(
        `INSERT INTO role_permission (institution_id, role_id, permission_id)
         SELECT $1, $2, id FROM permission WHERE code LIKE 'outcomes.%' AND code <> 'outcomes.settings.configure'`,
        [collegeAId, rFac.rows[0].id]
      );
      await query(
        `INSERT INTO role_permission (institution_id, role_id, permission_id)
         SELECT $1, $2, id FROM permission WHERE code LIKE 'outcomes.%.view'`,
        [collegeAId, rStu.rows[0].id]
      );

      // ----------------- COLLEGE B (populated across all 12 module-owned tables for RLS isolation tests) -----------------
      const instB = await query(
        `INSERT INTO institution (code, name, type, status)
         VALUES ('test_obe_b', 'OBE Affiliated College B', 'affiliated_college', 'active')
         RETURNING id`
      );
      collegeBId = String(instB.rows[0].id);

      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeBId,
        HOST_B,
      ]);
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'course_management', true), ($1, 'outcomes', true)`,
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
        `INSERT INTO department (institution_id, code, name) VALUES ($1, 'IT', 'Information Technology') RETURNING id`,
        [collegeBId]
      );
      const progB = await query(
        `INSERT INTO program (institution_id, department_id, code, name, level, duration_terms, sanctioned_intake, is_active)
         VALUES ($1, $2, 'BSC-IT', 'B.Sc IT', 'ug', 6, 60, true) RETURNING id`,
        [collegeBId, dB.rows[0].id]
      );
      const bB = await query(
        `INSERT INTO batch (institution_id, program_id, start_year, end_year)
         VALUES ($1, $2, 2026, 2029) RETURNING id`,
        [collegeBId, progB.rows[0].id]
      );
      const cB = await query(
        `INSERT INTO course (institution_id, department_id, code, title, course_type, course_kind, credits)
         VALUES ($1, $2, 'IT-101', 'College B Networks', 'theory', 'theory', 4.0) RETURNING id`,
        [collegeBId, dB.rows[0].id]
      );
      const uB = await query(
        `INSERT INTO syllabus_unit (institution_id, course_id, seq, title, planned_hours)
         VALUES ($1, $2, 1, 'College B Unit 1', 10.0) RETURNING id`,
        [collegeBId, cB.rows[0].id]
      );
      const offB = await query(
        `INSERT INTO course_offering (institution_id, course_id, term_id, status)
         VALUES ($1, $2, $3, 'running') RETURNING id`,
        [collegeBId, cB.rows[0].id, tB.rows[0].id]
      );
      createdB.offeringId = String(offB.rows[0].id);

      const poB = await query(
        `INSERT INTO program_outcome (institution_id, program_id, code, kind, statement, is_active)
         VALUES ($1, $2, 'PO1', 'PO', 'College B PO1', true) RETURNING id`,
        [collegeBId, progB.rows[0].id]
      );
      createdB.poId = String(poB.rows[0].id);

      const peoB = await query(
        `INSERT INTO program_educational_objective (institution_id, program_id, code, statement, is_active)
         VALUES ($1, $2, 'PEO1', 'College B PEO1', true) RETURNING id`,
        [collegeBId, progB.rows[0].id]
      );
      createdB.peoId = String(peoB.rows[0].id);

      const dmB = await query(
        `INSERT INTO department_mission (institution_id, department_id, kind, code, statement, is_active)
         VALUES ($1, $2, 'mission', 'M1', 'College B Mission 1', true) RETURNING id`,
        [collegeBId, dB.rows[0].id]
      );
      createdB.missionId = String(dmB.rows[0].id);

      await query(
        `INSERT INTO peo_mission_map (institution_id, peo_id, mission_id, strength, justification)
         VALUES ($1, $2, $3, 3, 'College B PEO-Mission')`,
        [collegeBId, createdB.peoId, createdB.missionId]
      );

      const compB = await query(
        `INSERT INTO competency (institution_id, po_id, code, statement)
         VALUES ($1, $2, 'CL-B1', 'College B Competency') RETURNING id`,
        [collegeBId, createdB.poId]
      );
      createdB.compId = String(compB.rows[0].id);

      const piB = await query(
        `INSERT INTO performance_indicator (institution_id, po_id, competency_id, code, statement)
         VALUES ($1, $2, $3, 'B.1.1', 'College B PI') RETURNING id`,
        [collegeBId, createdB.poId, createdB.compId]
      );
      createdB.piId = String(piB.rows[0].id);

      const coB = await query(
        `INSERT INTO course_outcome (institution_id, course_id, code, statement, bloom_level, target_pct)
         VALUES ($1, $2, 'CO1', 'College B CO1', 4, 60.00) RETURNING id`,
        [collegeBId, cB.rows[0].id]
      );
      createdB.coId = String(coB.rows[0].id);

      await query(
        `INSERT INTO co_po_map (institution_id, co_id, po_id, strength, desired_strength, justification, is_published)
         VALUES ($1, $2, $3, 3, 3, 'College B CO-PO', true)`,
        [collegeBId, createdB.coId, createdB.poId]
      );

      await query(
        `INSERT INTO unit_co_map (institution_id, unit_id, co_id) VALUES ($1, $2, $3)`,
        [collegeBId, uB.rows[0].id, createdB.coId]
      );

      const ruleB = await query(
        `INSERT INTO attainment_rule (institution_id, program_id, level, min_pct_students, direct_weight, indirect_weight)
         VALUES ($1, $2, 3, 70.00, 0.80, 0.20) RETURNING id`,
        [collegeBId, progB.rows[0].id]
      );
      createdB.ruleId = String(ruleB.rows[0].id);

      await query(
        `INSERT INTO attainment_result (institution_id, offering_id, batch_id, outcome_type, outcome_id, method, value)
         VALUES ($1, $2, $3, 'CO', $4, 'final', 2.80)`,
        [collegeBId, createdB.offeringId, bB.rows[0].id, createdB.coId]
      );

      const setB = await query(
        `INSERT INTO obe_setting (institution_id, program_id, academic_year_id, kind, config)
         VALUES ($1, $2, $3, 'exam_weightage', '{"internal":40,"external":60}'::jsonb) RETURNING id`,
        [collegeBId, progB.rows[0].id, ayB.rows[0].id]
      );
      createdB.settingId = String(setB.rows[0].id);

      const pAdminB = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Meera', 'Dean', 'admin@obe-b.test') RETURNING id`,
        [collegeBId]
      );
      const uAdminB = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin_obe_b', $3, 'active') RETURNING id`,
        [collegeBId, pAdminB.rows[0].id, pwHash]
      );
      adminBUserId = String(uAdminB.rows[0].id);
    });

    const allObePerms = await withPlatformTransaction(async ({ query }) => {
      const r = await query(`SELECT code FROM permission WHERE code LIKE 'outcomes.%'`);
      return r.rows.map((x: any) => x.code as string);
    });
    const facPerms = allObePerms.filter((c) => c !== 'outcomes.settings.configure');
    const stuPerms = allObePerms.filter((c) => c.endsWith('.view'));

    const sign = (userId: string, institutionId: string, roles: string[], permissions: string[]) =>
      jwt.sign({ userId, institutionId, roles, permissions }, JWT_SECRET, { expiresIn: '1h' });

    adminAToken = sign(adminAUserId, collegeAId, ['College admin'], allObePerms);
    facultyAToken = sign(facAUserId, collegeAId, ['Faculty'], facPerms);
    studentAToken = sign(stuAUserId, collegeAId, ['Student'], stuPerms);
    restrictedAToken = sign(restrictedAUserId, collegeAId, ['Warden'], ['institute_settings.institution_profile.view']);
    adminBToken = sign(adminBUserId, collegeBId, ['College admin'], allObePerms);

    app = await NestFactory.create(AppModule, { logger: false });
    app.setGlobalPrefix('api/v1');
    app.use(cookieParser());
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  }, 60000);

  afterAll(async () => {
    if (app) await app.close();
    await withPlatformTransaction(async ({ query }) => {
      await cleanupOutcomesColleges(query);
    });
    await closePools();
  });

  // =========================================================================
  // 1. MODULE SWITCH & NAVIGATION GATING
  // =========================================================================

  it('1. hides outcomes from navigation and returns 403 MODULE_DISABLED when off, then activates cleanly', async () => {
    const navOff = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    expect(navOff.status).toBe(200);
    const codesOff = (navOff.body.suites || []).flatMap((s: any) => s.modules.map((m: any) => m.code));
    expect(codesOff).not.toContain('outcomes');

    const blocked = await asA(request(app.getHttpServer()).get(`${BASE}/overview`));
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe('MODULE_DISABLED');

    await withPlatformTransaction(async ({ query }) => {
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'outcomes', true)
         ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
        [collegeAId]
      );
    });

    const navOn = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    expect(navOn.status).toBe(200);
    const codesOn = (navOn.body.suites || []).flatMap((s: any) => s.modules.map((m: any) => m.code));
    expect(codesOn).toContain('outcomes');

    const overviewOk = await asA(request(app.getHttpServer()).get(`${BASE}/overview`));
    expect(overviewOk.status).toBe(200);
    expect(overviewOk.body.kpis).toBeDefined();
  });

  // =========================================================================
  // 2. ROLE PERMISSIONS PER PERSONA
  // =========================================================================

  it('2. enforces granular permissions across College Admin, Faculty, Student & Restricted roles', async () => {
    const wardenDenied = await asA(request(app.getHttpServer()).get(`${BASE}/overview`), restrictedAToken);
    expect(wardenDenied.status).toBe(403);
    expect(['MODULE_ACCESS_DENIED', 'PERMISSION_DENIED']).toContain(wardenDenied.body.code);

    const facViewOk = await asA(request(app.getHttpServer()).get(`${BASE}/program-outcomes`), facultyAToken);
    expect(facViewOk.status).toBe(200);

    const facSettingsDenied = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/settings`)
        .send({ kind: 'exam_weightage', config: { internal: 40, external: 60 } }),
      facultyAToken
    );
    expect(facSettingsDenied.status).toBe(403);
    expect(facSettingsDenied.body.code).toBe('PERMISSION_DENIED');

    const stuViewOk = await asA(request(app.getHttpServer()).get(`${BASE}/program-outcomes`), studentAToken);
    expect(stuViewOk.status).toBe(200);

    const stuCreateDenied = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/program-outcomes`)
        .send({ program_id: progAId, kind: 'PO', code: 'PO99', statement: 'Unauthorized PO' }),
      studentAToken
    );
    expect(stuCreateDenied.status).toBe(403);
    expect(stuCreateDenied.body.code).toBe('PERMISSION_DENIED');
  });

  // =========================================================================
  // 3. PO / PSO, COMPETENCIES, PIs, PEOs, MISSIONS & PEO-MISSION CORRELATION
  // =========================================================================

  it('3. manages POs, PSOs, Competency Levels, Performance Indicators, PEOs, Missions & PEO-Mission justifications', async () => {
    const po1 = await asA(
      request(app.getHttpServer()).post(`${BASE}/program-outcomes`).send({
        program_id: progAId,
        kind: 'PO',
        code: 'PO1',
        statement: 'Apply engineering mathematics and algorithmic fundamentals.',
      })
    );
    expect(po1.status).toBe(201);
    createdA.po1Id = po1.body.id;

    const pso1 = await asA(
      request(app.getHttpServer()).post(`${BASE}/program-outcomes`).send({
        program_id: progAId,
        kind: 'PSO',
        code: 'PSO1',
        statement: 'Architect distributed systems with provable latency bounds.',
      })
    );
    expect(pso1.status).toBe(201);
    createdA.pso1Id = pso1.body.id;

    // Competency Level & Performance Indicator under PO1
    const cl1 = await asA(
      request(app.getHttpServer()).post(`${BASE}/competencies`).send({
        po_id: createdA.po1Id,
        code: 'CL1.1',
        statement: 'Demonstrate competence in recurrence modelling.',
      })
    );
    expect(cl1.status).toBe(201);
    createdA.compId = cl1.body.id;

    const pi1 = await asA(
      request(app.getHttpServer()).post(`${BASE}/performance-indicators`).send({
        po_id: createdA.po1Id,
        competency_id: createdA.compId,
        code: '1.1.1',
        statement: 'Solve divide-and-conquer recurrences using Master Theorem.',
      })
    );
    expect(pi1.status).toBe(201);
    createdA.piId = pi1.body.id;

    // Toggle Active/Inactive & verify nested hierarchy + PO vs PSO guide
    const listPos = await asA(request(app.getHttpServer()).get(`${BASE}/program-outcomes?program_id=${progAId}`));
    expect(listPos.status).toBe(200);
    expect(listPos.body.po_vs_pso_guide.PO).toBeDefined();
    expect(listPos.body.po_vs_pso_guide.PSO).toBeDefined();
    const loadedPo1 = listPos.body.data.find((p: any) => p.id === createdA.po1Id);
    expect(loadedPo1.competencies.length).toBe(1);
    expect(loadedPo1.competencies[0].performance_indicators.length).toBe(1);

    // PEO, Department Mission & PEO-Mission Mapping with Justification
    const peo1 = await asA(
      request(app.getHttpServer()).post(`${BASE}/peos`).send({
        program_id: progAId,
        code: 'PEO1',
        statement: 'Excel in systems engineering and ethical innovation.',
      })
    );
    expect(peo1.status).toBe(201);
    createdA.peo1Id = peo1.body.id;

    const mis1 = await asA(
      request(app.getHttpServer()).post(`${BASE}/missions`).send({
        department_id: deptAId,
        kind: 'mission',
        code: 'M1',
        statement: 'Impart rigorous theoretical and experiential computing education.',
      })
    );
    expect(mis1.status).toBe(201);
    createdA.mission1Id = mis1.body.id;

    const pmMap = await asA(
      request(app.getHttpServer()).post(`${BASE}/peo-mission-maps`).send({
        peo_id: createdA.peo1Id,
        mission_id: createdA.mission1Id,
        strength: 3,
        justification: 'Direct alignment between systems engineering PEO and foundational computing mission.',
      })
    );
    expect(pmMap.status).toBe(201);
    expect(pmMap.body.strength).toBe(3);
    expect(pmMap.body.justification).toContain('Direct alignment');
  });

  // =========================================================================
  // 4. BUSINESS RULES 1, 2 & 3: CO & PO ATTAINMENT FROM EXAMS & FEEDBACK
  // =========================================================================

  it('4. Business Rules 1, 2 & 3: computes CO attainment from CO-tagged exam questions & feedback weighted by direct/indirect weightage, maps levels from programme/year attainment range bands, and weights PO attainment by CO-PO strength', async () => {
    // 4a. Create CO1 & CO2 (target_pct = 60%) + Unit-CO mapping + CO-PO mapping (CO1->PO1 strength 3, CO2->PO1 strength 1)
    const co1 = await asA(
      request(app.getHttpServer()).post(`${BASE}/course-outcomes`).send({
        course_id: courseAId,
        code: 'CO1',
        statement: 'Analyze asymptotic bounds of recursive algorithms.',
        bloom_level: 4,
        target_pct: 60,
      })
    );
    expect(co1.status).toBe(201);
    createdA.co1Id = co1.body.id;

    const co2 = await asA(
      request(app.getHttpServer()).post(`${BASE}/course-outcomes`).send({
        course_id: courseAId,
        code: 'CO2',
        statement: 'Design balanced search trees and priority queues.',
        bloom_level: 6,
        target_pct: 60,
      })
    );
    expect(co2.status).toBe(201);
    createdA.co2Id = co2.body.id;

    const ucm = await asA(
      request(app.getHttpServer()).post(`${BASE}/unit-co-maps`).send({
        unit_id: unitAId,
        co_id: createdA.co1Id,
      })
    );
    expect(ucm.status).toBe(201);

    // Map CO1 -> PO1 with strength = 3 (desired 3), and CO2 -> PO1 with strength = 1 (desired 2)
    await asA(
      request(app.getHttpServer()).post(`${BASE}/co-po-maps`).send({
        co_id: createdA.co1Id,
        po_id: createdA.po1Id,
        strength: 3,
        desired_strength: 3,
        justification: 'High correlation on recurrence proofs.',
      })
    );
    await asA(
      request(app.getHttpServer()).post(`${BASE}/co-po-maps`).send({
        co_id: createdA.co2Id,
        po_id: createdA.po1Id,
        strength: 1,
        desired_strength: 2,
        justification: 'Foundational data-structure correlation.',
      })
    );

    // 4b. Seed real Exam Questions tagged to CO1 & CO2 + Student Scores AND Course-Exit Feedback Survey tagged to CO1 & CO2
    await withTenantTransaction(collegeAId, async ({ query }) => {
      const q1 = await query(
        `INSERT INTO question (course_id, unit_id, co_id, pi_id, bloom_level, qtype, body, default_marks, created_by)
         VALUES ($1, $2, $3, $4, 4, 'descriptive', 'Solve T(n) = 2T(n/2) + n log n.', 10, $5) RETURNING id`,
        [courseAId, unitAId, createdA.co1Id, createdA.piId, facAId]
      );
      const q2 = await query(
        `INSERT INTO question (course_id, unit_id, co_id, bloom_level, qtype, body, default_marks, created_by)
         VALUES ($1, $2, $3, 6, 'descriptive', 'Perform AVL double rotation.', 10, $4) RETURNING id`,
        [courseAId, unitAId, createdA.co2Id, facAId]
      );

      const ex = await query(
        `INSERT INTO exam (term_id, offering_id, name, category, scheme, mode, status)
         VALUES ($1, $2, 'Mid-Semester Internal Exam', 'internal', 'regular', 'offline', 'published') RETURNING id`,
        [termAId, offeringAId]
      );
      const ep = await query(
        `INSERT INTO exam_paper (exam_id, offering_id, max_marks, pass_marks)
         VALUES ($1, $2, 20, 8) RETURNING id`,
        [ex.rows[0].id, offeringAId]
      );
      const pset = await query(
        `INSERT INTO paper_set (paper_id, label) VALUES ($1, 'A') RETURNING id`,
        [ep.rows[0].id]
      );
      await query(
        `INSERT INTO paper_question (set_id, question_id, seq, marks)
         VALUES ($1, $2, 1, 10), ($1, $3, 2, 10)`,
        [pset.rows[0].id, q1.rows[0].id, q2.rows[0].id]
      );

      // CO1 exam marks: [8, 7, 6, 4] out of 10 -> 3/4 >= 60% = 75% students!
      // CO2 exam marks: [8, 7, 5, 3] out of 10 -> 2/4 >= 60% = 50% students!
      const co1Scores = [8, 7, 6, 4];
      const co2Scores = [8, 7, 5, 3];
      for (let i = 0; i < 4; i++) {
        const att = await query(
          `INSERT INTO exam_attempt (paper_id, set_id, student_id, status, total_marks)
           VALUES ($1, $2, $3, 'graded', $4) RETURNING id`,
          [ep.rows[0].id, pset.rows[0].id, studentAIds[i], co1Scores[i] + co2Scores[i]]
        );
        await query(
          `INSERT INTO question_score (attempt_id, question_id, marks, graded_by)
           VALUES ($1, $2, $3, $5), ($1, $4, $6, $5)`,
          [att.rows[0].id, q1.rows[0].id, co1Scores[i], q2.rows[0].id, facAId, co2Scores[i]]
        );
      }

      // Course-exit feedback survey tagged to CO1 & CO2 (likert5: >= 3/5 = 60% meets target)
      const fbType = await query(
        `INSERT INTO feedback_type (name, stakeholder) VALUES ('Course Exit Survey', 'student') RETURNING id`
      );
      const fq1 = await query(
        `INSERT INTO feedback_question (type_id, body, qkind, outcome_type, outcome_id)
         VALUES ($1, 'Rate your confidence in recurrence analysis (CO1)', 'likert5', 'CO', $2) RETURNING id`,
        [fbType.rows[0].id, createdA.co1Id]
      );
      const fq2 = await query(
        `INSERT INTO feedback_question (type_id, body, qkind, outcome_type, outcome_id)
         VALUES ($1, 'Rate your confidence in balanced search trees (CO2)', 'likert5', 'CO', $2) RETURNING id`,
        [fbType.rows[0].id, createdA.co2Id]
      );
      const survey = await query(
        `INSERT INTO feedback_survey (type_id, title, offering_id, is_anonymous)
         VALUES ($1, 'CSE-101 Course Exit Survey', $2, true) RETURNING id`,
        [fbType.rows[0].id, offeringAId]
      );

      // CO1 feedback ratings: [5, 4, 2, 2] -> 2/4 >= 60% = 50% students!
      // CO2 feedback ratings: [5, 5, 4, 4] -> 4/4 >= 60% = 100% students!
      const fbCo1 = [5, 4, 2, 2];
      const fbCo2 = [5, 5, 4, 4];
      for (let i = 0; i < 4; i++) {
        const ans = { [String(fq1.rows[0].id)]: fbCo1[i], [String(fq2.rows[0].id)]: fbCo2[i] };
        await query(
          `INSERT INTO feedback_response (survey_id, answers) VALUES ($1, $2::jsonb)`,
          [survey.rows[0].id, JSON.stringify(ans)]
        );
      }
    });

    // 4c. Configure OBE Settings for (progAId, ayAId):
    // Range bands: L3 >= 70%, L2 >= 60%, L1 >= 50%; Direct/Indirect = 80/20; Desired = 2.50; Exam = 40/60
    await asA(
      request(app.getHttpServer()).post(`${BASE}/settings`).send({
        program_id: progAId,
        academic_year_id: ayAId,
        kind: 'attainment_range',
        config: {
          levels: [
            { level: 3, min: 70, max: 100 },
            { level: 2, min: 60, max: 69.99 },
            { level: 1, min: 50, max: 59.99 },
          ],
        },
      })
    );
    await asA(
      request(app.getHttpServer()).post(`${BASE}/settings`).send({
        program_id: progAId,
        academic_year_id: ayAId,
        kind: 'direct_indirect_weightage',
        config: { direct: 80, indirect: 20 },
      })
    );
    await asA(
      request(app.getHttpServer()).post(`${BASE}/settings`).send({
        program_id: progAId,
        academic_year_id: ayAId,
        kind: 'desired_attainment_range',
        config: { target_level: 2.5 },
      })
    );
    await asA(
      request(app.getHttpServer()).post(`${BASE}/settings`).send({
        program_id: progAId,
        academic_year_id: ayAId,
        kind: 'exam_weightage',
        config: { internal: 40, external: 60 },
      })
    );

    // Compute attainment!
    const comp1 = await asA(
      request(app.getHttpServer()).post(`${BASE}/attainment/compute`).send({ offering_id: offeringAId })
    );
    expect(comp1.status).toBe(201);

    const resCo1 = comp1.body.co_attainment.find((c: any) => c.co_code === 'CO1');
    const resCo2 = comp1.body.co_attainment.find((c: any) => c.co_code === 'CO2');

    // Business Rule 1 & 2 verification:
    // CO1: Direct 75% -> Level 3 (3.00); Indirect 50% -> Level 1 (1.00); Final = 3*0.8 + 1*0.2 = 2.60
    expect(resCo1.direct_pct_students).toBe(75);
    expect(resCo1.direct_value).toBe(3);
    expect(resCo1.indirect_pct_students).toBe(50);
    expect(resCo1.indirect_value).toBe(1);
    expect(resCo1.final_value).toBe(2.6);

    // CO2: Direct 50% -> Level 1 (1.00); Indirect 100% -> Level 3 (3.00); Final = 1*0.8 + 3*0.2 = 1.40
    expect(resCo2.direct_pct_students).toBe(50);
    expect(resCo2.direct_value).toBe(1);
    expect(resCo2.indirect_pct_students).toBe(100);
    expect(resCo2.indirect_value).toBe(3);
    expect(resCo2.final_value).toBe(1.4);

    // Business Rule 3 verification:
    // PO1 weighted by CO1 (strength 3) and CO2 (strength 1):
    // Final PO1 = (2.60 * 3 + 1.40 * 1) / (3 + 1) = 9.20 / 4 = 2.30!
    // Direct PO1 = (3.00 * 3 + 1.00 * 1) / 4 = 2.50!
    // Indirect PO1 = (1.00 * 3 + 3.00 * 1) / 4 = 1.50!
    const resPo1 = comp1.body.po_attainment.find((p: any) => p.po_code === 'PO1');
    expect(resPo1.direct_value).toBe(2.5);
    expect(resPo1.indirect_value).toBe(1.5);
    expect(resPo1.final_value).toBe(2.3);

    // 4d. Prove Business Rule 2 dynamic band shift per programme & academic year:
    // Raise bands to L3 >= 80%, L2 >= 70%, L1 >= 60% and Direct/Indirect = 75/25 -> recompute!
    await asA(
      request(app.getHttpServer()).post(`${BASE}/settings`).send({
        program_id: progAId,
        academic_year_id: ayAId,
        kind: 'attainment_range',
        config: {
          levels: [
            { level: 3, min: 80, max: 100 },
            { level: 2, min: 70, max: 79.99 },
            { level: 1, min: 60, max: 69.99 },
          ],
        },
      })
    );
    await asA(
      request(app.getHttpServer()).post(`${BASE}/settings`).send({
        program_id: progAId,
        academic_year_id: ayAId,
        kind: 'direct_indirect_weightage',
        config: { direct: 75, indirect: 25 },
      })
    );

    const comp2 = await asA(
      request(app.getHttpServer()).post(`${BASE}/attainment/compute`).send({ offering_id: offeringAId })
    );
    expect(comp2.status).toBe(201);
    const shiftedCo1 = comp2.body.co_attainment.find((c: any) => c.co_code === 'CO1');
    // Under L3>=80, L2>=70, L1>=60: CO1 Direct (75%) is now Level 2, Indirect (50%) is now Level 0 -> Final = 2*0.75 + 0*0.25 = 1.50!
    expect(shiftedCo1.direct_value).toBe(2);
    expect(shiftedCo1.indirect_value).toBe(0);
    expect(shiftedCo1.final_value).toBe(1.5);
  });

  // =========================================================================
  // 5. ALL 13 OBE REPORTS, CSV IMPORTS/EXPORTS, WORKER PDF & AUDIT LOG
  // =========================================================================

  it('5. serves all 13 OBE reports, CSV import templates/validation errors/round trips, filtered CSV exports, worker PDF rendering & audit_log', async () => {
    const reportKeys = [
      'course_outcomes',
      'desired_co_po',
      'desired_co_po_justification',
      'course_po_matrix',
      'co_attainment',
      'course_code_co_attainment',
      'course_co_po_attainment',
      'co_attainment_gap',
      'direct_attainment',
      'instructor_direct_attainment',
      'indirect_attainment',
      'combined_direct_indirect',
      'batch_wise_outcome',
    ];

    for (const rk of reportKeys) {
      const rep = await asA(request(app.getHttpServer()).get(`${BASE}/reports/${rk}`));
      expect(rep.status, `Report ${rk} failed`).toBe(200);
      expect(Array.isArray(rep.body.rows)).toBe(true);
      expect(rep.body.rows.length, `Report ${rk} returned 0 rows`).toBeGreaterThan(0);
    }

    // CSV Template Download, Validation Error File & Valid Round-Trip Import
    const tmpl = await asA(request(app.getHttpServer()).get(`${BASE}/imports/program_outcomes/template`));
    expect(tmpl.status).toBe(200);
    expect(tmpl.text).toContain('program_code,kind,code,statement,is_active');

    const mixedCsv = [
      'program_code,kind,code,statement,is_active',
      'BTECH-CSE,PO,PO2,Problem analysis and formal reasoning.,true',
      'UNKNOWN-PROG,PO,PO9,Invalid programme code row.,true',
    ].join('\n');
    const imp = await asA(
      request(app.getHttpServer()).post(`${BASE}/imports/program_outcomes`).send({ csv: mixedCsv })
    );
    expect(imp.status).toBe(201);
    expect(imp.body.ok_rows).toBe(1);
    expect(imp.body.error_rows).toBe(1);

    const errCsv = await asA(
      request(app.getHttpServer()).get(`${BASE}/import-jobs/${imp.body.import_job_id}/errors`)
    );
    expect(errCsv.status).toBe(200);
    expect(errCsv.text).toContain('PROGRAM_NOT_FOUND');

    // Filtered CSV exports across PO/PSO/CL/PI, PEO, Mission, PEO-Mission, Settings & Reports
    const expPo = await asA(
      request(app.getHttpServer()).get(`${BASE}/program-outcomes/export?program_id=${progAId}`)
    );
    expect(expPo.status).toBe(200);
    expect(expPo.body.csv).toContain('CL1.1');
    expect(expPo.body.csv).toContain('1.1.1');

    const expGap = await asA(
      request(app.getHttpServer()).get(`${BASE}/reports/co_attainment_gap/export?department_id=${deptAId}`)
    );
    expect(expGap.status).toBe(200);
    expect(expGap.body.csv).toContain('CSE-101');

    // Editable document_template & Worker Chromium PDF Verification
    const customTmpl = await asA(
      request(app.getHttpServer()).post(`${BASE}/templates`).send({
        name: 'Custom NBA Criterion 3 Attainment Register',
        orientation: 'landscape',
        header_html: '<header><h1>{{institute_name}} — {{report_title}} [NBA CRITERION 3]</h1></header>',
        body_html: '<main>{{summary_html}}{{table_html}}</main>',
        footer_html: '<footer>Printed {{printed_timestamp}}</footer>',
        is_default: true,
      })
    );
    expect(customTmpl.status).toBe(201);

    const printRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/print`).send({
        report_type: 'course_co_po_attainment',
        template_id: customTmpl.body.id,
      })
    );
    expect(printRes.status).toBe(201);
    expect(printRes.body.rendered_html).toContain('[NBA CRITERION 3]');

    const workerPdf = await renderDocumentTemplateToPdf({
      institutionId: collegeAId,
      exportJobId: printRes.body.export_job_id,
      templateId: printRes.body.template_id,
      reportCode: 'print_outcomes_course_co_po_attainment',
      orientation: 'landscape',
      renderedHtml: printRes.body.rendered_html,
    });
    expect(workerPdf.status).toBe('done');
    expect(Buffer.from(workerPdf.pdfBase64, 'base64').toString('utf8')).toContain('%PDF-');

    await withTenantTransaction(collegeAId, async ({ query }) => {
      const aud = await query(`SELECT COUNT(*)::int AS cnt FROM audit_log`);
      expect(aud.rows[0].cnt).toBeGreaterThan(0);
    });
  });

  // =========================================================================
  // 6. TWO-COLLEGE ROW-LEVEL SECURITY (RLS) ISOLATION ACROSS ALL 12 TABLES
  // =========================================================================

  it('6. strictly isolates all 12 outcomes tables and endpoints between College A and College B', async () => {
    // Cross-tenant HTTP mutations/reads from College A targeting College B IDs must return 404
    const crossPo = await asA(request(app.getHttpServer()).delete(`${BASE}/program-outcomes/${createdB.poId}`));
    expect(crossPo.status).toBe(404);

    const crossPeo = await asA(request(app.getHttpServer()).delete(`${BASE}/peos/${createdB.peoId}`));
    expect(crossPeo.status).toBe(404);

    const crossMission = await asA(request(app.getHttpServer()).delete(`${BASE}/missions/${createdB.missionId}`));
    expect(crossMission.status).toBe(404);

    const crossComp = await asA(request(app.getHttpServer()).delete(`${BASE}/competencies/${createdB.compId}`));
    expect(crossComp.status).toBe(404);

    const crossPi = await asA(request(app.getHttpServer()).delete(`${BASE}/performance-indicators/${createdB.piId}`));
    expect(crossPi.status).toBe(404);

    const crossCompute = await asA(
      request(app.getHttpServer()).post(`${BASE}/attainment/compute`).send({ offering_id: createdB.offeringId })
    );
    expect(crossCompute.status).toBe(404);

    const crossSetting = await asA(
      request(app.getHttpServer())
        .put(`${BASE}/settings/${createdB.settingId}`)
        .send({ kind: 'exam_weightage', config: { internal: 50, external: 50 } })
    );
    expect(crossSetting.status).toBe(404);

    // Database-level app_tenant RLS leak check across all 12 module-owned tables
    const rlsTables = [
      'program_outcome',
      'program_educational_objective',
      'department_mission',
      'peo_mission_map',
      'competency',
      'performance_indicator',
      'course_outcome',
      'co_po_map',
      'unit_co_map',
      'attainment_rule',
      'attainment_result',
      'obe_setting',
    ];

    await withTenantTransaction(collegeAId, async ({ query }) => {
      for (const tbl of rlsTables) {
        const leak = await query(`SELECT COUNT(*)::int AS cnt FROM ${tbl} WHERE institution_id = $1`, [collegeBId]);
        expect(leak.rows[0].cnt, `RLS leak detected on table ${tbl}`).toBe(0);
      }
    });
  });
});
