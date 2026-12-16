import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { NestFactory } from '@nestjs/core';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import { withPlatformTransaction, closePools } from '@campus-erp/db';
import { AppModule } from '../src/app.module.js';
import { renderDocumentTemplateToPdf } from '../../worker/dist/index.js';

const JWT_SECRET = process.env.JWT_SECRET || 'campus_erp_super_secret_jwt_key_2026_dev';
const BASE = '/api/v1/student-details';
const HOST_A = 'studdetails-a.test';
const HOST_B = 'studdetails-b.test';

async function cleanupStudentDetailsColleges(query: any) {
  const insts = await query("SELECT id FROM institution WHERE code IN ('test_studdet_a', 'test_studdet_b')");
  const ids = insts.rows.map((r: any) => r.id);
  if (ids.length === 0) return;
  const del = (sql: string) => query(sql, [ids]);

  await del('DELETE FROM audit_log WHERE institution_id = ANY($1)');
  await del('DELETE FROM login_activity WHERE institution_id = ANY($1)');
  await del('DELETE FROM user_screen_preference WHERE institution_id = ANY($1)');
  await del('DELETE FROM access_grant WHERE institution_id = ANY($1)');
  await del('DELETE FROM student_diary_entry WHERE institution_id = ANY($1)');
  await del('DELETE FROM student_subgroup_member WHERE institution_id = ANY($1)');
  await del('DELETE FROM student_subgroup WHERE institution_id = ANY($1)');
  await del('DELETE FROM guardian WHERE institution_id = ANY($1)');
  await del('DELETE FROM mentor_assignment WHERE institution_id = ANY($1)');
  await del('DELETE FROM course_result WHERE institution_id = ANY($1)');
  await del('DELETE FROM term_result WHERE institution_id = ANY($1)');
  await del('DELETE FROM course_registration WHERE institution_id = ANY($1)');
  await del('DELETE FROM offering_faculty WHERE institution_id = ANY($1)');
  await del('DELETE FROM course_offering WHERE institution_id = ANY($1)');
  await del('DELETE FROM course WHERE institution_id = ANY($1)');
  await del('DELETE FROM fee_invoice WHERE institution_id = ANY($1)');
  await del('DELETE FROM student_enrollment WHERE institution_id = ANY($1)');
  await del('DELETE FROM section WHERE institution_id = ANY($1)');
  await del('DELETE FROM batch WHERE institution_id = ANY($1)');
  await del('DELETE FROM term WHERE institution_id = ANY($1)');
  await del('DELETE FROM program WHERE institution_id = ANY($1)');
  await del('DELETE FROM message WHERE institution_id = ANY($1)');
  await del('DELETE FROM import_job WHERE institution_id = ANY($1)');
  await del('DELETE FROM export_job WHERE institution_id = ANY($1)');
  await del('DELETE FROM document_template WHERE institution_id = ANY($1)');
  await del('DELETE FROM custom_field_def WHERE institution_id = ANY($1)');
  await del('DELETE FROM module_setting WHERE institution_id = ANY($1)');
  await del('DELETE FROM access_lock WHERE institution_id = ANY($1)');
  await del('DELETE FROM user_module_access WHERE institution_id = ANY($1)');
  await del('DELETE FROM student WHERE institution_id = ANY($1)');
  await del('DELETE FROM employee WHERE institution_id = ANY($1)');
  await del('DELETE FROM department WHERE institution_id = ANY($1)');
  await del('DELETE FROM academic_year WHERE institution_id = ANY($1)');
  await del('DELETE FROM institution_profile WHERE institution_id = ANY($1)');
  await del('DELETE FROM role_permission WHERE institution_id = ANY($1)');
  await del('DELETE FROM user_role WHERE user_id IN (SELECT id FROM app_user WHERE institution_id = ANY($1))');
  await del('DELETE FROM role WHERE institution_id = ANY($1)');
  await del('UPDATE person SET photo_file_id = NULL WHERE institution_id = ANY($1)');
  await del('DELETE FROM stored_file WHERE institution_id = ANY($1)');
  await del('DELETE FROM app_user WHERE institution_id = ANY($1)');
  await del('DELETE FROM person WHERE institution_id = ANY($1)');
  await del('DELETE FROM tenant_module WHERE institution_id = ANY($1)');
  await del('DELETE FROM tenant_domain WHERE institution_id = ANY($1)');
  await del('DELETE FROM institution WHERE id = ANY($1)');
}

const FACULTY_PERMS = [
  'student_details.student.view',
  'student_details.student.update',
  'student_details.student.export',
  'student_details.guardian.view',
  'student_details.guardian.create',
  'student_details.guardian.update',
  'student_details.student_subgroup.view',
  'student_details.student_subgroup.create',
  'student_details.student_subgroup.update',
  'student_details.student_subgroup_member.view',
  'student_details.student_subgroup_member.create',
  'student_details.student_subgroup_member.update',
  'student_details.student_subgroup_member.delete',
  'student_details.student_diary_entry.view',
  'student_details.student_diary_entry.create',
  'student_details.student_diary_entry.update',
  'student_details.student_diary_entry.delete',
  'student_details.student_diary_entry.export',
  'student_details.student_enrollment.view',
  'student_details.message.view',
  'student_details.message.create',
  'student_details.message.export',
];

describe('Prompt 08: Student Details Module Suite', () => {
  let app: INestApplication;

  let collegeAId: string;
  let collegeBId: string;
  let deptAId: string;
  let progAId: string;
  let progA2Id: string;
  let sectionA1Id: string; // Taught by Faculty 1
  let sectionA2Id: string; // NOT taught or mentored by Faculty 1
  let student1Id: string; // Enrolled in Section A1 (taught by Faculty 1)
  let student2Id: string; // Enrolled in Section A1 (same section, different student)
  let student3Id: string; // Enrolled in Section A2 (outside Faculty 1 scope)
  let fac1UserId: string;

  // Tokens
  let adminAToken: string;
  let fac1AToken: string;
  let student1AToken: string;
  let student2AToken: string;
  let student3AToken: string;
  let parent1AToken: string;
  let parent3AToken: string;
  let restrictedAToken: string;
  let adminBToken: string;

  // Created record IDs in College A for CRUD & Two-College RLS isolation checks
  const createdA: Record<string, string> = {};

  const asA = (req: request.Test, token = adminAToken) =>
    req.set('Host', HOST_A).set('Authorization', `Bearer ${token}`);
  const asB = (req: request.Test) => req.set('Host', HOST_B).set('Authorization', `Bearer ${adminBToken}`);

  beforeAll(async () => {
    const pwHash = await bcrypt.hash('Password@123', 10);
    let adminAUserId = '';
    let student1UserId = '';
    let student2UserId = '';
    let student3UserId = '';
    let parent1UserId = '';
    let parent3UserId = '';
    let restrictedUserId = '';
    let adminBUserId = '';

    await withPlatformTransaction(async ({ query }) => {
      await cleanupStudentDetailsColleges(query);

      // Ensure all Prompt 08 permissions exist in permission catalog
      const permEntries = [
        ['student_details.guardian', 'view'],
        ['student_details.guardian', 'create'],
        ['student_details.guardian', 'update'],
        ['student_details.guardian', 'delete'],
        ['student_details.guardian', 'export'],
        ['student_details.student_subgroup', 'view'],
        ['student_details.student_subgroup', 'create'],
        ['student_details.student_subgroup', 'update'],
        ['student_details.student_subgroup', 'delete'],
        ['student_details.student_subgroup', 'export'],
        ['student_details.student_subgroup_member', 'view'],
        ['student_details.student_subgroup_member', 'create'],
        ['student_details.student_subgroup_member', 'update'],
        ['student_details.student_subgroup_member', 'delete'],
        ['student_details.student_subgroup_member', 'export'],
        ['student_details.student_diary_entry', 'view'],
        ['student_details.student_diary_entry', 'create'],
        ['student_details.student_diary_entry', 'update'],
        ['student_details.student_diary_entry', 'delete'],
        ['student_details.student_diary_entry', 'export'],
        ['student_details.student_enrollment', 'view'],
        ['student_details.student_enrollment', 'create'],
        ['student_details.student_enrollment', 'update'],
        ['student_details.student_enrollment', 'delete'],
        ['student_details.student_enrollment', 'export'],
        ['student_details.student', 'view'],
        ['student_details.student', 'create'],
        ['student_details.student', 'update'],
        ['student_details.student', 'delete'],
        ['student_details.student', 'export'],
        ['student_details.student', 'import'],
        ['student_details.message', 'view'],
        ['student_details.message', 'create'],
        ['student_details.message', 'export'],
        ['student_details.settings', 'configure'],
        ['student_details.settings', 'approve'],
      ];
      for (const [mod, act] of permEntries) {
        await query(
          `INSERT INTO permission (module, action, code)
           VALUES ($1, $2, $3)
           ON CONFLICT (module, action) DO UPDATE SET code = EXCLUDED.code`,
          [mod, act, `${mod}.${act}`]
        );
      }

      // ----------------- COLLEGE A -----------------
      const aRes = await query(
        `INSERT INTO institution (code, name, type, affiliation, status)
         VALUES ('test_studdet_a', 'Student Details Test College A', 'autonomous_college', 'State Tech Univ', 'active')
         RETURNING id`
      );
      collegeAId = aRes.rows[0].id.toString();
      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeAId,
        HOST_A,
      ]);
      await query(
        `INSERT INTO institution_profile (institution_id, short_name, institute_code) VALUES ($1, 'SDCA', 'AISHE-SD-A')`,
        [collegeAId]
      );
      const ayRes = await query(
        `INSERT INTO academic_year (institution_id, label, starts_on, ends_on, is_current)
         VALUES ($1, '2026-27', '2026-06-01', '2027-05-31', true)
         RETURNING id`,
        [collegeAId]
      );
      const ayAId = ayRes.rows[0].id;
      const termRes = await query(
        `INSERT INTO term (institution_id, academic_year_id, name, seq, starts_on, ends_on)
         VALUES ($1, $2, 'Semester 1', 1, '2026-06-01', '2026-11-30')
         RETURNING id`,
        [collegeAId, ayAId]
      );
      const termAId = termRes.rows[0].id;

      const dRes = await query(
        `INSERT INTO department (institution_id, code, name, kind) VALUES ($1, 'CSE', 'Computer Science & Engineering', 'academic') RETURNING id`,
        [collegeAId]
      );
      deptAId = dRes.rows[0].id.toString();

      const pr1Res = await query(
        `INSERT INTO program (institution_id, department_id, code, name, level, duration_terms, sanctioned_intake)
         VALUES ($1, $2, 'BTECH-CSE', 'B.Tech Computer Science', 'ug', 8, 120)
         RETURNING id`,
        [collegeAId, deptAId]
      );
      progAId = pr1Res.rows[0].id.toString();

      const pr2Res = await query(
        `INSERT INTO program (institution_id, department_id, code, name, level, duration_terms, sanctioned_intake)
         VALUES ($1, $2, 'MTECH-CSE', 'M.Tech Computer Science', 'pg', 4, 30)
         RETURNING id`,
        [collegeAId, deptAId]
      );
      progA2Id = pr2Res.rows[0].id.toString();

      const batchRes = await query(
        `INSERT INTO batch (institution_id, program_id, start_year, end_year)
         VALUES ($1, $2, 2026, 2030) RETURNING id`,
        [collegeAId, progAId]
      );
      const batchAId = batchRes.rows[0].id;

      // Admin User A
      const pAdmin = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email) VALUES ($1, 'Admin', 'SD-A', 'admin@studdetails-a.test') RETURNING id`,
        [collegeAId]
      );
      const uAdmin = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin@studdetails-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pAdmin.rows[0].id, pwHash]
      );
      adminAUserId = uAdmin.rows[0].id.toString();

      // Faculty 1 (teaches Section A1 ONLY)
      const pFac = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Nandini', 'Kulkarni', 'fac1@studdetails-a.test') RETURNING id`,
        [collegeAId]
      );
      const eFac = await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type, joined_on)
         VALUES ($1, $2, 'FAC-SD-01', $3, 'Associate Professor', 'teaching', '2023-06-01') RETURNING id`,
        [collegeAId, pFac.rows[0].id, deptAId]
      );
      const fac1EmpId = eFac.rows[0].id;
      const uFac = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'fac1@studdetails-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pFac.rows[0].id, pwHash]
      );
      fac1UserId = uFac.rows[0].id.toString();

      // Section A1 (class_teacher_id = fac1EmpId) and Section A2 (unassigned to fac1)
      const sec1 = await query(
        `INSERT INTO section (institution_id, batch_id, term_id, name, class_teacher_id)
         VALUES ($1, $2, $3, 'Division A', $4) RETURNING id`,
        [collegeAId, batchAId, termAId, fac1EmpId]
      );
      sectionA1Id = sec1.rows[0].id.toString();

      const sec2 = await query(
        `INSERT INTO section (institution_id, batch_id, term_id, name, class_teacher_id)
         VALUES ($1, $2, $3, 'Division B', NULL) RETURNING id`,
        [collegeAId, batchAId, termAId]
      );
      sectionA2Id = sec2.rows[0].id.toString();

      // Student 1 (in Division A) + Parent 1
      const pStud1 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, gender, email, phone)
         VALUES ($1, 'Aarav', 'Deshmukh', 'male', 'stud1@studdetails-a.test', '+91 9845001101') RETURNING id`,
        [collegeAId]
      );
      const s1 = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, roll_no, erp_id, prn, abc_id, category, status)
         VALUES ($1, $2, 'ADM-SDA-001', 'A-101', 'ERP-SDA-001', 'PRN-SDA-001', '910000001111', 'general', 'active') RETURNING id`,
        [collegeAId, pStud1.rows[0].id]
      );
      student1Id = s1.rows[0].id.toString();
      await query(
        `INSERT INTO student_enrollment (institution_id, student_id, section_id, roll_no, status)
         VALUES ($1, $2, $3, 'A-101', 'active')`,
        [collegeAId, student1Id, sectionA1Id]
      );
      const uStud1 = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'stud1@studdetails-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pStud1.rows[0].id, pwHash]
      );
      student1UserId = uStud1.rows[0].id.toString();

      // Fee invoice & assessment result for Student 1
      await query(
        `INSERT INTO fee_invoice (institution_id, invoice_no, student_id, academic_year_id, total, balance, status)
         VALUES ($1, 'INV-SDA-001', $2, $3, 95000.00, 20000.00, 'partially_paid')`,
        [collegeAId, student1Id, ayAId]
      );
      await query(
        `INSERT INTO term_result (institution_id, student_id, term_id, sgpa, cgpa, credits_earned, published_at)
         VALUES ($1, $2, $3, 9.25, 9.25, 22.0, now())`,
        [collegeAId, student1Id, termAId]
      );
      const cRes = await query(
        `INSERT INTO course (institution_id, department_id, code, title, course_type, credits)
         VALUES ($1, $2, 'CS101', 'Data Structures', 'theory', 4.0) RETURNING id`,
        [collegeAId, deptAId]
      );
      const coRes = await query(
        `INSERT INTO course_offering (institution_id, course_id, term_id, section_id, status)
         VALUES ($1, $2, $3, $4, 'running') RETURNING id`,
        [collegeAId, cRes.rows[0].id, termAId, sectionA1Id]
      );
      const crReg = await query(
        `INSERT INTO course_registration (institution_id, student_id, offering_id, attempt_type)
         VALUES ($1, $2, $3, 'regular') RETURNING id`,
        [collegeAId, student1Id, coRes.rows[0].id]
      );
      await query(
        `INSERT INTO course_result (institution_id, registration_id, internal_marks, external_marks, total_marks, grade, grade_points, result)
         VALUES ($1, $2, 38.00, 54.00, 92.00, 'O', 10.00, 'pass')`,
        [collegeAId, crReg.rows[0].id]
      );

      const pParent1 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email, phone)
         VALUES ($1, 'Rajesh', 'Deshmukh', 'parent1@studdetails-a.test', '+91 9845001102') RETURNING id`,
        [collegeAId]
      );
      const g1 = await query(
        `INSERT INTO guardian (institution_id, person_id, student_id, relation, occupation, annual_income)
         VALUES ($1, $2, $3, 'father', 'Engineer', 850000.00) RETURNING id`,
        [collegeAId, pParent1.rows[0].id, student1Id]
      );
      createdA.seededGuardianId = g1.rows[0].id.toString();
      const uParent1 = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'parent1@studdetails-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pParent1.rows[0].id, pwHash]
      );
      parent1UserId = uParent1.rows[0].id.toString();

      // Student 2 (in Division A — same section as Student 1)
      const pStud2 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, gender, email)
         VALUES ($1, 'Ananya', 'Joshi', 'female', 'stud2@studdetails-a.test') RETURNING id`,
        [collegeAId]
      );
      const s2 = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, roll_no, category, status)
         VALUES ($1, $2, 'ADM-SDA-002', 'A-102', 'general', 'active') RETURNING id`,
        [collegeAId, pStud2.rows[0].id]
      );
      student2Id = s2.rows[0].id.toString();
      await query(
        `INSERT INTO student_enrollment (institution_id, student_id, section_id, roll_no, status)
         VALUES ($1, $2, $3, 'A-102', 'active')`,
        [collegeAId, student2Id, sectionA1Id]
      );
      const uStud2 = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'stud2@studdetails-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pStud2.rows[0].id, pwHash]
      );
      student2UserId = uStud2.rows[0].id.toString();

      // Student 3 (in Division B — NOT taught or mentored by Faculty 1!) + Parent 3
      const pStud3 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, gender, email)
         VALUES ($1, 'Siddharth', 'Menon', 'male', 'stud3@studdetails-a.test') RETURNING id`,
        [collegeAId]
      );
      const s3 = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, roll_no, category, status)
         VALUES ($1, $2, 'ADM-SDA-003', 'B-201', 'obc', 'active') RETURNING id`,
        [collegeAId, pStud3.rows[0].id]
      );
      student3Id = s3.rows[0].id.toString();
      await query(
        `INSERT INTO student_enrollment (institution_id, student_id, section_id, roll_no, status)
         VALUES ($1, $2, $3, 'B-201', 'active')`,
        [collegeAId, student3Id, sectionA2Id]
      );
      const uStud3 = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'stud3@studdetails-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pStud3.rows[0].id, pwHash]
      );
      student3UserId = uStud3.rows[0].id.toString();

      const pParent3 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Suresh', 'Menon', 'parent3@studdetails-a.test') RETURNING id`,
        [collegeAId]
      );
      await query(
        `INSERT INTO guardian (institution_id, person_id, student_id, relation)
         VALUES ($1, $2, $3, 'father')`,
        [collegeAId, pParent3.rows[0].id, student3Id]
      );
      const uParent3 = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'parent3@studdetails-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pParent3.rows[0].id, pwHash]
      );
      parent3UserId = uParent3.rows[0].id.toString();

      // Restricted User (no student_details permissions)
      const pRest = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Guest', 'NoPerm', 'guest@studdetails-a.test') RETURNING id`,
        [collegeAId]
      );
      const uRest = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'guest@studdetails-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pRest.rows[0].id, pwHash]
      );
      restrictedUserId = uRest.rows[0].id.toString();

      // ----------------- COLLEGE B -----------------
      const bRes = await query(
        `INSERT INTO institution (code, name, type, affiliation, status)
         VALUES ('test_studdet_b', 'Student Details Test College B', 'affiliated_college', 'Central Univ', 'active')
         RETURNING id`
      );
      collegeBId = bRes.rows[0].id.toString();
      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeBId,
        HOST_B,
      ]);
      await query(
        `INSERT INTO institution_profile (institution_id, short_name, institute_code) VALUES ($1, 'SDCB', 'AISHE-SD-B')`,
        [collegeBId]
      );
      const pAdminB = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email) VALUES ($1, 'Admin', 'SD-B', 'admin@studdetails-b.test') RETURNING id`,
        [collegeBId]
      );
      const uAdminB = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin@studdetails-b.test', $3, 'active') RETURNING id`,
        [collegeBId, pAdminB.rows[0].id, pwHash]
      );
      adminBUserId = uAdminB.rows[0].id.toString();
    });

    const signToken = (payload: Record<string, any>) =>
      jwt.sign({ ...payload, issuedAtMs: Date.now() }, JWT_SECRET, { expiresIn: '2h' });

    adminAToken = signToken({
      userId: adminAUserId,
      institutionId: collegeAId,
      roles: ['College admin'],
      permissions: ['*'],
    });
    fac1AToken = signToken({
      userId: fac1UserId,
      institutionId: collegeAId,
      roles: ['Faculty Member'],
      permissions: FACULTY_PERMS,
    });
    student1AToken = signToken({
      userId: student1UserId,
      institutionId: collegeAId,
      roles: ['Student'],
      permissions: ['student_details.student_diary_entry.view'],
    });
    student2AToken = signToken({
      userId: student2UserId,
      institutionId: collegeAId,
      roles: ['Student'],
      permissions: ['student_details.student_diary_entry.view'],
    });
    student3AToken = signToken({
      userId: student3UserId,
      institutionId: collegeAId,
      roles: ['Student'],
      permissions: ['student_details.student_diary_entry.view'],
    });
    parent1AToken = signToken({
      userId: parent1UserId,
      institutionId: collegeAId,
      roles: ['Parent / Guardian'],
      permissions: ['student_details.student_diary_entry.view'],
    });
    parent3AToken = signToken({
      userId: parent3UserId,
      institutionId: collegeAId,
      roles: ['Parent / Guardian'],
      permissions: ['student_details.student_diary_entry.view'],
    });
    restrictedAToken = signToken({
      userId: restrictedUserId,
      institutionId: collegeAId,
      roles: ['Library Guest'],
      permissions: ['workspace.bookmark.view'],
    });
    adminBToken = signToken({
      userId: adminBUserId,
      institutionId: collegeBId,
      roles: ['College admin'],
      permissions: ['*'],
    });

    app = await NestFactory.create(AppModule, { logger: false });
    app.setGlobalPrefix('api/v1');
    app.use(cookieParser());
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  });

  afterAll(async () => {
    if (app) await app.close();
    await withPlatformTransaction(async ({ query }) => {
      await cleanupStudentDetailsColleges(query);
    });
    await closePools();
  });

  // =========================================================================
  // 1. PERMISSION & CORE MODULE ACCESS CONTROL TESTS
  // =========================================================================

  it('1. Enforces granular permissions per role (allowed roles succeed, unauthorized roles receive 403)', async () => {
    // Restricted user without student_details access is refused with 403
    const deniedOverview = await asA(request(app.getHttpServer()).get(`${BASE}/overview`), restrictedAToken);
    expect(deniedOverview.status).toBe(403);

    // Student role has diary view permission, NOT settings.configure or guardian.delete
    const deniedSettings = await asA(request(app.getHttpServer()).post(`${BASE}/templates`), student1AToken).send({
      name: 'Unauthorized Template',
    });
    expect(deniedSettings.status).toBe(403);
    expect(deniedSettings.body.code).toBe('PERMISSION_DENIED');

    // Faculty role lacks settings.configure and guardian.delete
    const facDeniedConfig = await asA(
      request(app.getHttpServer()).get(`${BASE}/access-control`),
      fac1AToken
    );
    expect(facDeniedConfig.status).toBe(403);
    expect(facDeniedConfig.body.code).toBe('PERMISSION_DENIED');

    // Admin succeeds
    const adminOk = await asA(request(app.getHttpServer()).get(`${BASE}/overview`));
    expect(adminOk.status).toBe(200);
    expect(adminOk.body.metrics.total_students).toBe(3);
  });

  // =========================================================================
  // 2. BUSINESS RULE 1: FACULTY SECTION / MENTEE SCOPING & WIDER ACCESS GRANTS
  // =========================================================================

  it('2. Business Rule 1: Faculty sees only sections they teach or mentor unless granted wider access', async () => {
    // Faculty 1 teaches Division A (student1 & student2), NOT Division B (student3)
    const facList = await asA(request(app.getHttpServer()).get(`${BASE}/students`), fac1AToken);
    expect(facList.status).toBe(200);
    expect(facList.body.total).toBe(2);
    const listedIds = facList.body.data.map((s: any) => String(s.id));
    expect(listedIds).toContain(student1Id);
    expect(listedIds).toContain(student2Id);
    expect(listedIds).not.toContain(student3Id);

    // Faculty 1 requesting Student 3's profile directly receives 403 SECTION_ACCESS_RESTRICTED
    const forbiddenStud3 = await asA(
      request(app.getHttpServer()).get(`${BASE}/students/${student3Id}`),
      fac1AToken
    );
    expect(forbiddenStud3.status).toBe(403);
    expect(forbiddenStud3.body.code).toBe('SECTION_ACCESS_RESTRICTED');

    // Now Admin grants wider institution access to Faculty 1 via access_grant
    const grantRes = await asA(request(app.getHttpServer()).post(`${BASE}/access-control/grants`)).send({
      user_id: fac1UserId,
      screen: 'student_details.all_sections',
      scope: { all: true },
      can_view: true,
    });
    expect(grantRes.status).toBe(201);
    const grantId = String(grantRes.body.id);

    // With wider access grant, Faculty 1 now sees all 3 students including Division B!
    const facWideList = await asA(request(app.getHttpServer()).get(`${BASE}/students`), fac1AToken);
    expect(facWideList.status).toBe(200);
    expect(facWideList.body.total).toBe(3);
    expect(facWideList.body.scope.hasWiderGrant).toBe(true);

    const allowedStud3 = await asA(
      request(app.getHttpServer()).get(`${BASE}/students/${student3Id}`),
      fac1AToken
    );
    expect(allowedStud3.status).toBe(200);

    // Revoke wider access grant -> Faculty 1 immediately reverts to seeing only Division A (2 students)
    const revokeRes = await asA(request(app.getHttpServer()).delete(`${BASE}/access-control/grants/${grantId}`));
    expect(revokeRes.status).toBe(200);

    const facReverted = await asA(request(app.getHttpServer()).get(`${BASE}/students`), fac1AToken);
    expect(facReverted.body.total).toBe(2);
  });

  // =========================================================================
  // 3. BUSINESS RULE 2: STUDENT DIARY VISIBILITY TO STUDENTS & PARENTS
  // =========================================================================

  it('3. Business Rule 2: Student diary entries are visible to target student and parents (and isolated from other students/parents)', async () => {
    // Faculty 1 posts a private remark for Student 1
    const privRes = await asA(request(app.getHttpServer()).post(`${BASE}/diary-entries`), fac1AToken).send({
      student_id: student1Id,
      section_id: sectionA1Id,
      kind: 'remark',
      body: 'Excellent algorithm analysis in Data Structures tutorial.',
    });
    expect(privRes.status).toBe(201);
    createdA.diaryPrivateId = String(privRes.body.id);

    // Faculty 1 posts a section-wide homework for Division A (student_id = null, section_id = sectionA1Id)
    const secHwRes = await asA(request(app.getHttpServer()).post(`${BASE}/diary-entries`), fac1AToken).send({
      section_id: sectionA1Id,
      kind: 'homework',
      body: 'Submit AVL Tree lab notebook on Monday morning.',
    });
    expect(secHwRes.status).toBe(201);
    createdA.diaryHomeworkId = String(secHwRes.body.id);

    // 1. Student 1 sees BOTH their private remark AND Division A homework
    const stud1Diary = await asA(request(app.getHttpServer()).get(`${BASE}/diary-entries`), student1AToken);
    expect(stud1Diary.status).toBe(200);
    const stud1Ids = stud1Diary.body.data.map((d: any) => String(d.id));
    expect(stud1Ids).toContain(createdA.diaryPrivateId);
    expect(stud1Ids).toContain(createdA.diaryHomeworkId);

    // 2. Parent 1 (guardian of Student 1) ALSO sees BOTH Student 1's private remark AND Division A homework!
    const parent1Diary = await asA(request(app.getHttpServer()).get(`${BASE}/diary-entries`), parent1AToken);
    expect(parent1Diary.status).toBe(200);
    const parent1Ids = parent1Diary.body.data.map((d: any) => String(d.id));
    expect(parent1Ids).toContain(createdA.diaryPrivateId);
    expect(parent1Ids).toContain(createdA.diaryHomeworkId);

    // Parent 1 acknowledges Student 1's private remark
    const ackRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/diary-entries/${createdA.diaryPrivateId}/acknowledge`),
      parent1AToken
    );
    expect(ackRes.status).toBe(201);
    expect(ackRes.body.is_acknowledged).toBe(true);

    // 3. Student 2 (same section Division A) sees Division A homework, NOT Student 1's private remark!
    const stud2Diary = await asA(request(app.getHttpServer()).get(`${BASE}/diary-entries`), student2AToken);
    expect(stud2Diary.status).toBe(200);
    const stud2Ids = stud2Diary.body.data.map((d: any) => String(d.id));
    expect(stud2Ids).toContain(createdA.diaryHomeworkId);
    expect(stud2Ids).not.toContain(createdA.diaryPrivateId);

    const stud2DirectForbidden = await asA(
      request(app.getHttpServer()).get(`${BASE}/diary-entries/${createdA.diaryPrivateId}`),
      student2AToken
    );
    expect(stud2DirectForbidden.status).toBe(403);

    // 4. Student 3 & Parent 3 (Division B) see NEITHER entry!
    const stud3Diary = await asA(request(app.getHttpServer()).get(`${BASE}/diary-entries`), student3AToken);
    expect(stud3Diary.body.total).toBe(0);

    const parent3Diary = await asA(request(app.getHttpServer()).get(`${BASE}/diary-entries`), parent3AToken);
    expect(parent3Diary.body.total).toBe(0);
  });

  // =========================================================================
  // 4. CRUD + EXPORT FOR ALL 5 MODULE-OWNED TABLES & PROFILE ENHANCEMENTS
  // =========================================================================

  it('4. Manages Guardians, Subgroups, Subgroup Members, Enrollments, Profile Fee & Assessment Visibility, Enlarged Photo & Column Preferences', async () => {
    // 4a. Guardian CRUD + exact NUMERIC(12,2) validation + Export
    const badGuardian = await asA(request(app.getHttpServer()).post(`${BASE}/guardians`)).send({
      student_id: student1Id,
      first_name: 'Sunita',
      relation: 'mother',
      annual_income: 'invalid_float',
    });
    expect(badGuardian.status).toBe(400);
    expect(badGuardian.body.code).toBe('INVALID_DECIMAL_AMOUNT');

    const createGuardian = await asA(request(app.getHttpServer()).post(`${BASE}/guardians`)).send({
      student_id: student1Id,
      first_name: 'Sunita',
      last_name: 'Deshmukh',
      relation: 'mother',
      email: 'sunita.deshmukh@studdetails-a.test',
      phone: '+91 9845001103',
      occupation: 'Architect',
      annual_income: '725000.50',
    });
    expect(createGuardian.status).toBe(201);
    expect(createGuardian.body.annual_income).toBe('725000.50');
    createdA.guardianId = String(createGuardian.body.id);

    const updGuardian = await asA(
      request(app.getHttpServer()).put(`${BASE}/guardians/${createdA.guardianId}`)
    ).send({ occupation: 'Principal Architect', annual_income: '780000.00' });
    expect(updGuardian.status).toBe(200);
    expect(updGuardian.body.annual_income).toBe('780000.00');

    const expGuardians = await asA(request(app.getHttpServer()).get(`${BASE}/guardians/export`));
    expect(expGuardians.status).toBe(200);
    expect(expGuardians.body.csv).toContain('Sunita Deshmukh');

    // 4b. Subgroups (Add Subgroup, Update Subgroup, Mark Active/Inactive, Export)
    const createSg = await asA(request(app.getHttpServer()).post(`${BASE}/subgroups`), fac1AToken).send({
      section_id: sectionA1Id,
      name: 'Batch A1 — AI Lab',
      kind: 'practical',
      student_ids: [student1Id],
    });
    expect(createSg.status).toBe(201);
    expect(createSg.body.member_count).toBe(1);
    createdA.subgroupId = String(createSg.body.id);

    const createSg2 = await asA(request(app.getHttpServer()).post(`${BASE}/subgroups`), fac1AToken).send({
      section_id: sectionA1Id,
      name: 'Batch A2 — Systems Lab',
      kind: 'practical',
    });
    expect(createSg2.status).toBe(201);
    createdA.subgroup2Id = String(createSg2.body.id);

    const toggleInactive = await asA(
      request(app.getHttpServer()).post(`${BASE}/subgroups/${createdA.subgroup2Id}/toggle-active`),
      fac1AToken
    ).send({ is_active: false });
    expect(toggleInactive.status).toBe(201);
    expect(toggleInactive.body.is_active).toBe(false);

    const toggleActiveAgain = await asA(
      request(app.getHttpServer()).post(`${BASE}/subgroups/${createdA.subgroup2Id}/toggle-active`),
      fac1AToken
    ).send({ is_active: true });
    expect(toggleActiveAgain.body.is_active).toBe(true);

    const expSg = await asA(request(app.getHttpServer()).get(`${BASE}/subgroups/export`));
    expect(expSg.status).toBe(200);
    expect(expSg.body.csv).toContain('Batch A1 — AI Lab');

    // 4c. Subgroup Members CRUD + Export
    const assignMem = await asA(
      request(app.getHttpServer()).post(`${BASE}/subgroup-members`),
      fac1AToken
    ).send({
      subgroup_id: createdA.subgroupId,
      student_id: student2Id,
    });
    expect(assignMem.status).toBe(201);

    const moveMem = await asA(
      request(app.getHttpServer()).put(`${BASE}/subgroup-members/${createdA.subgroupId}/${student2Id}`),
      fac1AToken
    ).send({ new_subgroup_id: createdA.subgroup2Id });
    expect(moveMem.status).toBe(200);
    expect(String(moveMem.body.subgroup_id)).toBe(createdA.subgroup2Id);

    const expMem = await asA(request(app.getHttpServer()).get(`${BASE}/subgroup-members/export`));
    expect(expMem.status).toBe(200);
    expect(expMem.body.rowCount).toBeGreaterThanOrEqual(2);

    // 4d. Enrollments list & export
    const enrList = await asA(request(app.getHttpServer()).get(`${BASE}/enrollments`));
    expect(enrList.status).toBe(200);
    expect(enrList.body.total).toBeGreaterThanOrEqual(3);
    createdA.enrollmentId = String(enrList.body.data[0].id);

    const expEnr = await asA(request(app.getHttpServer()).get(`${BASE}/enrollments/export`));
    expect(expEnr.status).toBe(200);
    expect(expEnr.body.csv).toContain('ADM-SDA-001');

    // 4e. Student Profile: Fee Information Visibility, Assessment Results & Enlarged Photo View
    const profRes = await asA(request(app.getHttpServer()).get(`${BASE}/students/${student1Id}`), fac1AToken);
    expect(profRes.status).toBe(200);
    expect(profRes.body.fee_summary.visible).toBe(true);
    expect(profRes.body.fee_summary.total_invoiced).toBe('95000.00');
    expect(profRes.body.fee_summary.total_paid).toBe('75000.00');
    expect(profRes.body.fee_summary.pending_balance).toBe('20000.00');
    expect(profRes.body.assessment_results.term_results[0].sgpa).toBe('9.25');
    expect(profRes.body.assessment_results.course_results[0].grade).toBe('O');

    const photoRes = await asA(request(app.getHttpServer()).get(`${BASE}/students/${student1Id}/photo`), fac1AToken);
    expect(photoRes.status).toBe(200);
    expect(photoRes.body.enlarged_url).toContain('data:image/svg+xml');

    // 4f. Faculty Security & Compliance Enhancement: Mask Sensitive Fields & Toggle Fee Visibility
    await asA(request(app.getHttpServer()).put(`${BASE}/access-control/policy`)).send({
      maskSensitiveFields: true,
      showFeeInformationToFaculty: false,
    });
    const maskedProf = await asA(request(app.getHttpServer()).get(`${BASE}/students/${student1Id}`), fac1AToken);
    expect(maskedProf.status).toBe(200);
    expect(maskedProf.body.masked_by_compliance).toBe(true);
    expect(maskedProf.body.phone).toContain('******');
    expect(maskedProf.body.fee_summary.visible).toBe(false);

    // Restore default policy
    await asA(request(app.getHttpServer()).put(`${BASE}/access-control/policy`)).send({
      maskSensitiveFields: false,
      showFeeInformationToFaculty: true,
    });

    // 4g. Customize Columns (Global & Program-Wise)
    await asA(request(app.getHttpServer()).put(`${BASE}/column-preferences`), fac1AToken).send({
      columns: ['admission_no', 'full_name', 'fee_balance'],
    });
    await asA(request(app.getHttpServer()).put(`${BASE}/column-preferences`), fac1AToken).send({
      program_id: progAId,
      columns: ['photo', 'roll_no', 'full_name', 'prn', 'latest_cgpa'],
    });
    await asA(request(app.getHttpServer()).put(`${BASE}/column-preferences`), fac1AToken).send({
      program_id: progA2Id,
      columns: ['admission_no', 'full_name', 'erp_id'],
    });

    const globalCols = await asA(request(app.getHttpServer()).get(`${BASE}/column-preferences`), fac1AToken);
    expect(globalCols.body.columns).toEqual(['admission_no', 'full_name', 'fee_balance']);

    const prog1Cols = await asA(
      request(app.getHttpServer()).get(`${BASE}/column-preferences?program_id=${progAId}`),
      fac1AToken
    );
    expect(prog1Cols.body.columns).toEqual(['photo', 'roll_no', 'full_name', 'prn', 'latest_cgpa']);

    const prog2Cols = await asA(
      request(app.getHttpServer()).get(`${BASE}/column-preferences?program_id=${progA2Id}`),
      fac1AToken
    );
    expect(prog2Cols.body.columns).toEqual(['admission_no', 'full_name', 'erp_id']);
  });

  // =========================================================================
  // 5. IMPORT ROUND-TRIP (TEMPLATE, VALIDATION ERRORS, SUCCESS) & FILTERED EXPORT
  // =========================================================================

  it('5. Supports CSV template download, import validation error CSV, round-trip student import, and filtered export', async () => {
    const tmplRes = await asA(request(app.getHttpServer()).get(`${BASE}/students/import/template`));
    expect(tmplRes.status).toBe(200);
    expect(tmplRes.text).toContain('admission_no,first_name,last_name,email');

    // Import 1 valid row and 2 invalid rows (missing admission_no, invalid email)
    const csvPayload = [
      'admission_no,first_name,last_name,email,phone,gender,date_of_birth,roll_no,erp_id,prn,abc_id,category,status,section_name,guardian_name,guardian_relation,guardian_email,guardian_phone',
      'ADM-SDA-IMP1,Meera,Nair,meera.nair@studdetails-a.test,+91 9845990011,female,2006-05-14,A-109,ERP-IMP1,PRN-IMP1,910099998888,general,active,Division A,Gopal Nair,father,gopal.nair@studdetails-a.test,+91 9845990012',
      ',MissingAdm,Row,missing@studdetails-a.test,+91 9845990013,male,2006-01-01,A-110,,,,general,active,Division A,,,,',
      'ADM-SDA-BADMAIL,Bad,Email,not-an-email,+91 9845990014,male,2006-01-01,A-111,,,,general,active,Division A,,,,',
    ].join('\n');

    const impRes = await asA(request(app.getHttpServer()).post(`${BASE}/students/import`)).send({
      csvContent: csvPayload,
      mode: 'insert',
    });
    expect(impRes.status).toBe(201);
    expect(impRes.body.totalRows).toBe(3);
    expect(impRes.body.okRows).toBe(1);
    expect(impRes.body.errorRows).toBe(2);

    const errCsvRes = await asA(
      request(app.getHttpServer()).get(`${BASE}/imports/${impRes.body.jobId}/errors`)
    );
    expect(errCsvRes.status).toBe(200);
    expect(errCsvRes.text).toContain('admission_no is required');
    expect(errCsvRes.text).toContain('Invalid email format');

    // Filtered export matches search filter for imported student "Meera"
    const expFiltered = await asA(request(app.getHttpServer()).get(`${BASE}/students/export?search=Meera`));
    expect(expFiltered.status).toBe(200);
    expect(expFiltered.body.rowCount).toBe(1);
    expect(expFiltered.body.csv).toContain('ADM-SDA-IMP1');
    expect(expFiltered.body.csv).not.toContain('ADM-SDA-003');
  });

  // =========================================================================
  // 6. LOGIN DISPATCH, SEND MAIL, TEMPLATES, REPORT PARAMETERS & WORKER PDF PRINTS
  // =========================================================================

  it('6. Sends student/parent logins & mails, configures editable templates with report parameters, and renders PDFs in worker', async () => {
    // 6a. Send Student Login Details, Send Parent Login Details, Send Mail to Student & Parents
    const studLoginRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/students/send-login-details`),
      fac1AToken
    ).send({ student_ids: [student1Id] });
    expect(studLoginRes.status).toBe(201);
    expect(studLoginRes.body.sentCount).toBe(1);

    const parentLoginRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/students/send-parent-login-details`),
      fac1AToken
    ).send({ student_ids: [student1Id] });
    expect(parentLoginRes.status).toBe(201);
    expect(parentLoginRes.body.sentCount).toBeGreaterThanOrEqual(1);

    const mailRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/students/send-mail`),
      fac1AToken
    ).send({
      student_ids: [student1Id],
      recipient_type: 'both',
      subject: 'Practical Lab Assessment Notice',
      body: 'Bring your lab observation record for Viva Voce.',
    });
    expect(mailRes.status).toBe(201);
    expect(mailRes.body.sentCount).toBeGreaterThanOrEqual(2);

    // 6b. Custom Field Definition & Editable Template Configuration with Profile Report Parameters
    const cfRes = await asA(request(app.getHttpServer()).post(`${BASE}/custom-fields`)).send({
      section: 'Academic',
      key: 'scholarship_code',
      label: 'Scholarship Code',
      field_type: 'text',
    });
    expect(cfRes.status).toBe(201);
    createdA.customFieldId = String(cfRes.body.id);

    await asA(request(app.getHttpServer()).put(`${BASE}/students/${student1Id}`)).send({
      custom_fields: { scholarship_code: 'AICTE-MERIT-2026' },
    });

    const tmplCreate = await asA(request(app.getHttpServer()).post(`${BASE}/templates`)).send({
      name: 'Custom College Dossier Template',
      kind: 'student_report',
      orientation: 'portrait',
      body_html:
        '<div class="dossier"><h1>{{report_title}}</h1><p>Scholarship: {{custom_field:scholarship_code}}</p>{{content_html}}</div>',
      is_default: true,
      report_parameters: {
        include_photo: true,
        include_guardian_details: true,
        include_fee_summary: false,
        include_assessment_results: true,
        include_subgroup_batches: true,
        include_diary_remarks: true,
        include_custom_fields: true,
        include_communication_log: true,
      },
    });
    expect(tmplCreate.status).toBe(201);
    createdA.templateId = String(tmplCreate.body.id);

    const tmplEdit = await asA(
      request(app.getHttpServer()).put(`${BASE}/templates/${createdA.templateId}`)
    ).send({
      name: 'Edited College Dossier Template v2',
      report_parameters: {
        include_fee_summary: false,
        include_guardian_details: true,
      },
    });
    expect(tmplEdit.status).toBe(200);
    expect(tmplEdit.body.name).toBe('Edited College Dossier Template v2');

    // 6c. Generate Profile Report PDF (respecting include_fee_summary = false & custom field merge tag!)
    const profPdf = await asA(request(app.getHttpServer()).post(`${BASE}/reports/profile`), fac1AToken).send({
      student_id: student1Id,
      template_id: createdA.templateId,
    });
    expect(profPdf.status).toBe(201);
    expect(profPdf.body.renderedHtml).toContain('AICTE-MERIT-2026');
    expect(profPdf.body.renderedHtml).not.toContain('Fee Summary (INR)');
    expect(Buffer.from(profPdf.body.pdfBase64, 'base64').toString('utf8')).toContain('%PDF-1.4');

    // Verify Worker PDF renderer directly on the export job
    const workerOut = await renderDocumentTemplateToPdf({
      institutionId: collegeAId,
      exportJobId: profPdf.body.jobId,
      templateId: createdA.templateId,
      renderedHtml: profPdf.body.renderedHtml,
      orientation: 'portrait',
    });
    expect(workerOut.status).toBe('done');
    expect(Buffer.from(workerOut.pdfBase64, 'base64').toString('utf8')).toContain('%PDF-1.4');

    // 6d. Generate Academic Progress Report PDF
    const progPdf = await asA(request(app.getHttpServer()).post(`${BASE}/reports/progress`), fac1AToken).send({
      student_id: student1Id,
    });
    expect(progPdf.status).toBe(201);
    expect(progPdf.body.renderedHtml).toContain('9.25');
    expect(progPdf.body.renderedHtml).toContain('Data Structures');
    expect(Buffer.from(progPdf.body.pdfBase64, 'base64').toString('utf8')).toContain('%PDF-1.4');

    // 6e. Admin Web: Bulk Print Option for Communication History
    const commsList = await asA(request(app.getHttpServer()).get(`${BASE}/communications`));
    expect(commsList.status).toBe(200);
    expect(commsList.body.total).toBeGreaterThanOrEqual(4);
    const firstTwoMsgIds = commsList.body.data.slice(0, 2).map((m: any) => String(m.id));

    const bulkPrintRes = await asA(request(app.getHttpServer()).post(`${BASE}/communications/bulk-print`)).send({
      message_ids: firstTwoMsgIds,
    });
    expect(bulkPrintRes.status).toBe(201);
    expect(bulkPrintRes.body.printedCount).toBe(2);
    expect(Buffer.from(bulkPrintRes.body.pdfBase64, 'base64').toString('utf8')).toContain('%PDF-1.4');
  });

  // =========================================================================
  // 7. TWO-COLLEGE RLS ISOLATION & AUDIT LOG VERIFICATION
  // =========================================================================

  it('7. Proves strict two-college RLS isolation across every module-owned table and endpoint, plus audit_log recording', async () => {
    // College B Admin cannot see any students, guardians, subgroups, subgroup members, diary entries, enrollments, communications, or templates of College A
    const bOverview = await asB(request(app.getHttpServer()).get(`${BASE}/overview`));
    expect(bOverview.status).toBe(200);
    expect(bOverview.body.metrics.total_students).toBe(0);

    const bStudents = await asB(request(app.getHttpServer()).get(`${BASE}/students`));
    expect(bStudents.body.total).toBe(0);

    const bStudentA = await asB(request(app.getHttpServer()).get(`${BASE}/students/${student1Id}`));
    expect(bStudentA.status).toBe(404);

    const bGuardians = await asB(request(app.getHttpServer()).get(`${BASE}/guardians`));
    expect(bGuardians.body.total).toBe(0);
    const bGuardianA = await asB(
      request(app.getHttpServer()).get(`${BASE}/guardians/${createdA.guardianId}`)
    );
    expect(bGuardianA.status).toBe(404);

    const bSubgroups = await asB(request(app.getHttpServer()).get(`${BASE}/subgroups`));
    expect(bSubgroups.body.total).toBe(0);
    const bSubgroupA = await asB(
      request(app.getHttpServer()).get(`${BASE}/subgroups/${createdA.subgroupId}`)
    );
    expect(bSubgroupA.status).toBe(404);

    const bSgMembers = await asB(request(app.getHttpServer()).get(`${BASE}/subgroup-members`));
    expect(bSgMembers.body.total).toBe(0);

    const bDiary = await asB(request(app.getHttpServer()).get(`${BASE}/diary-entries`));
    expect(bDiary.body.total).toBe(0);
    const bDiaryA = await asB(
      request(app.getHttpServer()).get(`${BASE}/diary-entries/${createdA.diaryPrivateId}`)
    );
    expect(bDiaryA.status).toBe(404);

    const bEnrollments = await asB(request(app.getHttpServer()).get(`${BASE}/enrollments`));
    expect(bEnrollments.body.total).toBe(0);
    const bEnrollmentA = await asB(
      request(app.getHttpServer()).get(`${BASE}/enrollments/${createdA.enrollmentId}`)
    );
    expect(bEnrollmentA.status).toBe(404);

    const bComms = await asB(request(app.getHttpServer()).get(`${BASE}/communications`));
    expect(bComms.body.total).toBe(0);

    const bTemplates = await asB(request(app.getHttpServer()).get(`${BASE}/templates`));
    expect(bTemplates.body.data.length).toBe(0);

    // Cross-tenant token rejected with 403 CROSS_TENANT_ACCESS
    const crossToken = await request(app.getHttpServer())
      .get(`${BASE}/students`)
      .set('Host', HOST_B)
      .set('Authorization', `Bearer ${adminAToken}`);
    expect(crossToken.status).toBe(403);
    expect(crossToken.body.code).toBe('CROSS_TENANT_ACCESS');

    // Audit log recorded writes for College A
    await withPlatformTransaction(async ({ query }) => {
      const auditRes = await query(
        `SELECT COUNT(*)::int AS c FROM audit_log WHERE institution_id = $1`,
        [collegeAId]
      );
      expect(auditRes.rows[0].c).toBeGreaterThan(5);
    });
  });
});
