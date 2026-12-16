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
const BASE = '/api/v1/notice-board';
const HOST_A = 'noticeboard-a.test';
const HOST_B = 'noticeboard-b.test';

async function cleanupNoticeBoardColleges(query: any) {
  const insts = await query("SELECT id FROM institution WHERE code IN ('test_nb_a', 'test_nb_b')");
  const ids = insts.rows.map((r: any) => r.id);
  if (ids.length === 0) return;
  const del = (sql: string) => query(sql, [ids]);

  await del('DELETE FROM audit_log WHERE institution_id = ANY($1)');
  await del('DELETE FROM login_activity WHERE institution_id = ANY($1)');
  await del('DELETE FROM notification WHERE institution_id = ANY($1)');
  await del('DELETE FROM device_token WHERE institution_id = ANY($1)');
  await del('DELETE FROM message WHERE institution_id = ANY($1)');
  await del('DELETE FROM notice_recipient WHERE institution_id = ANY($1)');
  await del('DELETE FROM notice WHERE institution_id = ANY($1)');
  await del(
    'DELETE FROM workflow_action WHERE instance_id IN (SELECT id FROM workflow_instance WHERE institution_id = ANY($1))'
  );
  await del('DELETE FROM workflow_instance WHERE institution_id = ANY($1)');
  await del('DELETE FROM workflow_definition WHERE institution_id = ANY($1)');
  await del('DELETE FROM approver_assignment WHERE institution_id = ANY($1)');
  await del('DELETE FROM access_grant WHERE institution_id = ANY($1)');
  await del('DELETE FROM transport_pass WHERE institution_id = ANY($1)');
  await del('DELETE FROM route_stop WHERE institution_id = ANY($1)');
  await del('DELETE FROM route WHERE institution_id = ANY($1)');
  await del('DELETE FROM hostel_allocation WHERE institution_id = ANY($1)');
  await del('DELETE FROM hostel_room WHERE institution_id = ANY($1)');
  await del('DELETE FROM hostel WHERE institution_id = ANY($1)');
  await del('DELETE FROM student_subgroup_member WHERE institution_id = ANY($1)');
  await del('DELETE FROM student_subgroup WHERE institution_id = ANY($1)');
  await del('DELETE FROM guardian WHERE institution_id = ANY($1)');
  await del('DELETE FROM student_enrollment WHERE institution_id = ANY($1)');
  await del('DELETE FROM section WHERE institution_id = ANY($1)');
  await del('DELETE FROM batch WHERE institution_id = ANY($1)');
  await del('DELETE FROM term WHERE institution_id = ANY($1)');
  await del('DELETE FROM program WHERE institution_id = ANY($1)');
  await del('DELETE FROM import_job WHERE institution_id = ANY($1)');
  await del('DELETE FROM export_job WHERE institution_id = ANY($1)');
  await del('DELETE FROM document_template WHERE institution_id = ANY($1)');
  await del('DELETE FROM lookup_value WHERE institution_id = ANY($1)');
  await del('DELETE FROM student WHERE institution_id = ANY($1)');
  await del('DELETE FROM employee WHERE institution_id = ANY($1)');
  await del('DELETE FROM department WHERE institution_id = ANY($1)');
  await del('DELETE FROM academic_year WHERE institution_id = ANY($1)');
  await del('DELETE FROM institution_profile WHERE institution_id = ANY($1)');
  await del('DELETE FROM role_permission WHERE institution_id = ANY($1)');
  await del('DELETE FROM user_role WHERE user_id IN (SELECT id FROM app_user WHERE institution_id = ANY($1))');
  await del('DELETE FROM role WHERE institution_id = ANY($1)');
  await del('DELETE FROM stored_file WHERE institution_id = ANY($1)');
  await del('DELETE FROM app_user WHERE institution_id = ANY($1)');
  await del('DELETE FROM person WHERE institution_id = ANY($1)');
  await del('DELETE FROM tenant_module WHERE institution_id = ANY($1)');
  await del('DELETE FROM tenant_domain WHERE institution_id = ANY($1)');
  await del('DELETE FROM institution WHERE id = ANY($1)');
}

const FACULTY_POSTER_PERMS = [
  'notice_board.notice.view',
  'notice_board.notice.create',
  'notice_board.notice.update',
  'notice_board.notice.export',
  'notice_board.notice.approve',
  'notice_board.notice_recipient.view',
  'notice_board.notice_recipient.create',
  'notice_board.notice_recipient.update',
  'notice_board.notice_recipient.delete',
];

describe('Prompt 09: Notice Board Module Suite', () => {
  let app: INestApplication;

  let collegeAId: string;
  let collegeBId: string;
  let dept1Id: string;
  let dept2Id: string;
  let prog1Id: string;
  let secAId: string;
  let secBId: string;
  let subgroupA1Id: string;
  let hostel1Id: string;
  let route1Id: string;

  let facPosterUserId: string;
  let facApproverUserId: string;
  let stud1UserId: string; // Sec A, Subgroup A1, Hostel 1, has push device_token
  let stud2UserId: string; // Sec A, Route 1
  let stud3UserId: string; // Sec B (Dept 2)
  let parent1UserId: string; // Guardian of Stud 1

  let adminAToken: string;
  let facPosterToken: string;
  let facApproverToken: string;
  let stud1Token: string;
  let stud2Token: string;
  let stud3Token: string;
  let parent1Token: string;
  let restrictedToken: string;
  let adminBToken: string;

  const createdA: Record<string, string> = {};

  const asA = (req: request.Test, token = adminAToken) =>
    req.set('Host', HOST_A).set('Authorization', `Bearer ${token}`);
  const asB = (req: request.Test) => req.set('Host', HOST_B).set('Authorization', `Bearer ${adminBToken}`);

  beforeAll(async () => {
    const pwHash = await bcrypt.hash('Password@123', 10);
    let adminAUserId = '';
    let restrictedUserId = '';
    let adminBUserId = '';

    await withPlatformTransaction(async ({ query }) => {
      await cleanupNoticeBoardColleges(query);

      // Ensure all Prompt 09 permissions exist
      const permEntries = [
        ['notice_board.notice', 'view'],
        ['notice_board.notice', 'create'],
        ['notice_board.notice', 'update'],
        ['notice_board.notice', 'delete'],
        ['notice_board.notice', 'export'],
        ['notice_board.notice', 'import'],
        ['notice_board.notice', 'approve'],
        ['notice_board.notice_recipient', 'view'],
        ['notice_board.notice_recipient', 'create'],
        ['notice_board.notice_recipient', 'update'],
        ['notice_board.notice_recipient', 'delete'],
        ['notice_board.notice_recipient', 'export'],
        ['notice_board.settings', 'configure'],
        ['notice_board.settings', 'approve'],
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
         VALUES ('test_nb_a', 'Notice Board Test College A', 'autonomous_college', 'State Univ', 'active')
         RETURNING id`
      );
      collegeAId = aRes.rows[0].id.toString();
      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeAId,
        HOST_A,
      ]);
      await query(
        `INSERT INTO institution_profile (institution_id, short_name, institute_code) VALUES ($1, 'NBCA', 'AISHE-NB-A')`,
        [collegeAId]
      );

      const ayRes = await query(
        `INSERT INTO academic_year (institution_id, label, starts_on, ends_on, is_current)
         VALUES ($1, '2026-27', '2026-06-01', '2027-05-31', true) RETURNING id`,
        [collegeAId]
      );
      const termRes = await query(
        `INSERT INTO term (institution_id, academic_year_id, name, seq, starts_on, ends_on)
         VALUES ($1, $2, 'Semester 1', 1, '2026-06-01', '2026-11-30') RETURNING id`,
        [collegeAId, ayRes.rows[0].id]
      );
      const termAId = termRes.rows[0].id;

      const d1 = await query(
        `INSERT INTO department (institution_id, code, name, kind) VALUES ($1, 'CSE', 'Computer Science', 'academic') RETURNING id`,
        [collegeAId]
      );
      dept1Id = d1.rows[0].id.toString();

      const d2 = await query(
        `INSERT INTO department (institution_id, code, name, kind) VALUES ($1, 'ECE', 'Electronics Engineering', 'academic') RETURNING id`,
        [collegeAId]
      );
      dept2Id = d2.rows[0].id.toString();

      const pr1 = await query(
        `INSERT INTO program (institution_id, department_id, code, name, level, duration_terms)
         VALUES ($1, $2, 'BTECH-CSE', 'B.Tech CSE', 'ug', 8) RETURNING id`,
        [collegeAId, dept1Id]
      );
      prog1Id = pr1.rows[0].id.toString();

      const pr2 = await query(
        `INSERT INTO program (institution_id, department_id, code, name, level, duration_terms)
         VALUES ($1, $2, 'BTECH-ECE', 'B.Tech ECE', 'ug', 8) RETURNING id`,
        [collegeAId, dept2Id]
      );

      const b1 = await query(
        `INSERT INTO batch (institution_id, program_id, start_year, end_year) VALUES ($1, $2, 2026, 2030) RETURNING id`,
        [collegeAId, prog1Id]
      );
      const b2 = await query(
        `INSERT INTO batch (institution_id, program_id, start_year, end_year) VALUES ($1, $2, 2026, 2030) RETURNING id`,
        [collegeAId, pr2.rows[0].id]
      );

      const sA = await query(
        `INSERT INTO section (institution_id, batch_id, term_id, name) VALUES ($1, $2, $3, 'CSE-Div-A') RETURNING id`,
        [collegeAId, b1.rows[0].id, termAId]
      );
      secAId = sA.rows[0].id.toString();

      const sB = await query(
        `INSERT INTO section (institution_id, batch_id, term_id, name) VALUES ($1, $2, $3, 'ECE-Div-B') RETURNING id`,
        [collegeAId, b2.rows[0].id, termAId]
      );
      secBId = sB.rows[0].id.toString();

      // Admin A
      const pAdmin = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email) VALUES ($1, 'Admin', 'NB-A', 'admin@nb-a.test') RETURNING id`,
        [collegeAId]
      );
      const uAdmin = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin@nb-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pAdmin.rows[0].id, pwHash]
      );
      adminAUserId = uAdmin.rows[0].id.toString();

      // Faculty Role
      const facRole = await query(
        `INSERT INTO role (institution_id, code, name) VALUES ($1, 'faculty', 'Faculty Member') RETURNING id`,
        [collegeAId]
      );

      // Faculty Poster
      const pFac1 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email) VALUES ($1, 'Poster', 'Faculty', 'poster@nb-a.test') RETURNING id`,
        [collegeAId]
      );
      await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type, joined_on)
         VALUES ($1, $2, 'FAC-NB-01', $3, 'Assistant Professor', 'teaching', '2024-06-01')`,
        [collegeAId, pFac1.rows[0].id, dept1Id]
      );
      const uFac1 = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'poster@nb-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pFac1.rows[0].id, pwHash]
      );
      facPosterUserId = uFac1.rows[0].id.toString();
      await query(`INSERT INTO user_role (institution_id, user_id, role_id, scope_type) VALUES ($1, $2, $3, 'institution')`, [
        collegeAId,
        facPosterUserId,
        facRole.rows[0].id,
      ]);

      // Faculty Approver (HOD)
      const pFac2 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email) VALUES ($1, 'Approver', 'HOD', 'approver@nb-a.test') RETURNING id`,
        [collegeAId]
      );
      await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type, joined_on)
         VALUES ($1, $2, 'FAC-NB-02', $3, 'HOD & Professor', 'teaching', '2020-06-01')`,
        [collegeAId, pFac2.rows[0].id, dept1Id]
      );
      const uFac2 = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'approver@nb-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pFac2.rows[0].id, pwHash]
      );
      facApproverUserId = uFac2.rows[0].id.toString();
      await query(`INSERT INTO user_role (institution_id, user_id, role_id, scope_type) VALUES ($1, $2, $3, 'institution')`, [
        collegeAId,
        facApproverUserId,
        facRole.rows[0].id,
      ]);

      // Student 1 (CSE-Div-A, Practical Subgroup A1, Hostel 1, Push Token) + Parent 1
      const pStud1 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email) VALUES ($1, 'Aarav', 'Hosteller', 'stud1@nb-a.test') RETURNING id`,
        [collegeAId]
      );
      const st1 = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, status) VALUES ($1, $2, 'ADM-NB-01', 'active') RETURNING id`,
        [collegeAId, pStud1.rows[0].id]
      );
      await query(
        `INSERT INTO student_enrollment (institution_id, student_id, section_id, roll_no, status) VALUES ($1, $2, $3, 'R-01', 'active')`,
        [collegeAId, st1.rows[0].id, secAId]
      );
      const uStud1 = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'stud1@nb-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pStud1.rows[0].id, pwHash]
      );
      stud1UserId = uStud1.rows[0].id.toString();
      await query(
        `INSERT INTO device_token (institution_id, user_id, app, platform, token)
         VALUES ($1, $2, 'student', 'android', 'fcm_tok_stud1_nb_test')`,
        [collegeAId, stud1UserId]
      );

      // Subgroup A1 -> Student 1
      const sg1 = await query(
        `INSERT INTO student_subgroup (institution_id, section_id, name, kind, is_active)
         VALUES ($1, $2, 'CSE Batch A1 Lab', 'practical', true) RETURNING id`,
        [collegeAId, secAId]
      );
      subgroupA1Id = sg1.rows[0].id.toString();
      await query(`INSERT INTO student_subgroup_member (institution_id, subgroup_id, student_id) VALUES ($1, $2, $3)`, [
        collegeAId,
        subgroupA1Id,
        st1.rows[0].id,
      ]);

      // Hostel 1 -> Student 1
      const h1 = await query(
        `INSERT INTO hostel (institution_id, name, gender) VALUES ($1, 'Kaveri Hostel', 'male') RETURNING id`,
        [collegeAId]
      );
      hostel1Id = h1.rows[0].id.toString();
      const hr1 = await query(
        `INSERT INTO hostel_room (institution_id, hostel_id, room_no, room_type, capacity)
         VALUES ($1, $2, '101', 'double', 2) RETURNING id`,
        [collegeAId, hostel1Id]
      );
      await query(
        `INSERT INTO hostel_allocation (institution_id, room_id, student_id, from_date)
         VALUES ($1, $2, $3, CURRENT_DATE - interval '10 days')`,
        [collegeAId, hr1.rows[0].id, st1.rows[0].id]
      );

      // Parent 1 (guardian of Student 1)
      const pPar1 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email) VALUES ($1, 'Rajesh', 'Parent', 'parent1@nb-a.test') RETURNING id`,
        [collegeAId]
      );
      await query(`INSERT INTO guardian (institution_id, person_id, student_id, relation) VALUES ($1, $2, $3, 'father')`, [
        collegeAId,
        pPar1.rows[0].id,
        st1.rows[0].id,
      ]);
      const uPar1 = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'parent1@nb-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pPar1.rows[0].id, pwHash]
      );
      parent1UserId = uPar1.rows[0].id.toString();

      // Student 2 (CSE-Div-A, Transport Route 1)
      const pStud2 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email) VALUES ($1, 'Ananya', 'Commuter', 'stud2@nb-a.test') RETURNING id`,
        [collegeAId]
      );
      const st2 = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, status) VALUES ($1, $2, 'ADM-NB-02', 'active') RETURNING id`,
        [collegeAId, pStud2.rows[0].id]
      );
      await query(
        `INSERT INTO student_enrollment (institution_id, student_id, section_id, roll_no, status) VALUES ($1, $2, $3, 'R-02', 'active')`,
        [collegeAId, st2.rows[0].id, secAId]
      );
      const uStud2 = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'stud2@nb-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pStud2.rows[0].id, pwHash]
      );
      stud2UserId = uStud2.rows[0].id.toString();

      const rt1 = await query(
        `INSERT INTO route (institution_id, name) VALUES ($1, 'Route 01 Express') RETURNING id`,
        [collegeAId]
      );
      route1Id = rt1.rows[0].id.toString();
      const rs1 = await query(
        `INSERT INTO route_stop (institution_id, route_id, seq, name) VALUES ($1, $2, 1, 'Central Square') RETURNING id`,
        [collegeAId, route1Id]
      );
      await query(
        `INSERT INTO transport_pass (institution_id, person_id, stop_id, pass_type, valid_from, valid_to)
         VALUES ($1, $2, $3, 'annual', CURRENT_DATE - interval '15 days', CURRENT_DATE + interval '180 days')`,
        [collegeAId, pStud2.rows[0].id, rs1.rows[0].id]
      );

      // Student 3 (ECE-Div-B)
      const pStud3 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email) VALUES ($1, 'Karthik', 'ECE', 'stud3@nb-a.test') RETURNING id`,
        [collegeAId]
      );
      const st3 = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, status) VALUES ($1, $2, 'ADM-NB-03', 'active') RETURNING id`,
        [collegeAId, pStud3.rows[0].id]
      );
      await query(
        `INSERT INTO student_enrollment (institution_id, student_id, section_id, roll_no, status) VALUES ($1, $2, $3, 'E-01', 'active')`,
        [collegeAId, st3.rows[0].id, secBId]
      );
      const uStud3 = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'stud3@nb-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pStud3.rows[0].id, pwHash]
      );
      stud3UserId = uStud3.rows[0].id.toString();

      // Restricted User
      const pRest = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email) VALUES ($1, 'NoPerm', 'Visitor', 'visitor@nb-a.test') RETURNING id`,
        [collegeAId]
      );
      const uRest = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'visitor@nb-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pRest.rows[0].id, pwHash]
      );
      restrictedUserId = uRest.rows[0].id.toString();

      // ----------------- COLLEGE B -----------------
      const bRes = await query(
        `INSERT INTO institution (code, name, type, affiliation, status)
         VALUES ('test_nb_b', 'Notice Board Test College B', 'affiliated_college', 'Central Univ', 'active')
         RETURNING id`
      );
      collegeBId = bRes.rows[0].id.toString();
      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeBId,
        HOST_B,
      ]);
      await query(
        `INSERT INTO institution_profile (institution_id, short_name, institute_code) VALUES ($1, 'NBCB', 'AISHE-NB-B')`,
        [collegeBId]
      );
      const pAdminB = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email) VALUES ($1, 'Admin', 'NB-B', 'admin@nb-b.test') RETURNING id`,
        [collegeBId]
      );
      const uAdminB = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin@nb-b.test', $3, 'active') RETURNING id`,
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
    facPosterToken = signToken({
      userId: facPosterUserId,
      institutionId: collegeAId,
      roles: ['Faculty Member'],
      permissions: FACULTY_POSTER_PERMS,
    });
    facApproverToken = signToken({
      userId: facApproverUserId,
      institutionId: collegeAId,
      roles: ['Faculty Member'],
      permissions: FACULTY_POSTER_PERMS,
    });
    stud1Token = signToken({
      userId: stud1UserId,
      institutionId: collegeAId,
      roles: ['Student'],
      permissions: ['notice_board.notice.view'],
    });
    stud2Token = signToken({
      userId: stud2UserId,
      institutionId: collegeAId,
      roles: ['Student'],
      permissions: ['notice_board.notice.view'],
    });
    stud3Token = signToken({
      userId: stud3UserId,
      institutionId: collegeAId,
      roles: ['Student'],
      permissions: ['notice_board.notice.view'],
    });
    parent1Token = signToken({
      userId: parent1UserId,
      institutionId: collegeAId,
      roles: ['Parent / Guardian'],
      permissions: ['notice_board.notice.view'],
    });
    restrictedToken = signToken({
      userId: restrictedUserId,
      institutionId: collegeAId,
      roles: ['Visitor'],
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
      await cleanupNoticeBoardColleges(query);
    });
    await closePools();
  });

  // =========================================================================
  // 1. ROLE PERMISSIONS & GRANT ACCESS SETTINGS
  // =========================================================================

  it('1. Enforces granular role permissions (allowed roles succeed, unauthorized roles receive 403)', async () => {
    // Restricted user without notice_board access gets 403
    const denied = await asA(request(app.getHttpServer()).get(`${BASE}/overview`), restrictedToken);
    expect(denied.status).toBe(403);

    // Student cannot post notices or configure categories
    const studDeniedPost = await asA(request(app.getHttpServer()).post(`${BASE}/notices`), stud1Token).send({
      title: 'Unauthorized Notice',
    });
    expect(studDeniedPost.status).toBe(403);
    expect(studDeniedPost.body.code).toBe('PERMISSION_DENIED');

    // Faculty without settings.configure cannot create categories
    const facDeniedCat = await asA(request(app.getHttpServer()).post(`${BASE}/categories`), facPosterToken).send({
      label: 'Unauthorized Category',
    });
    expect(facDeniedCat.status).toBe(403);
    expect(facDeniedCat.body.code).toBe('PERMISSION_DENIED');

    // Admin creates two categories: one direct-publish ('Academic') and one approval-gated ('Examination')
    const catDirect = await asA(request(app.getHttpServer()).post(`${BASE}/categories`)).send({
      label: 'Academic Circulars',
      requires_approval: false,
    });
    expect(catDirect.status).toBe(201);
    createdA.catDirectId = String(catDirect.body.id);

    const catApproval = await asA(request(app.getHttpServer()).post(`${BASE}/categories`)).send({
      label: 'Examination Notifications',
      requires_approval: true,
    });
    expect(catApproval.status).toBe(201);
    expect(catApproval.body.requires_approval).toBe(true);
    createdA.catApprovalId = String(catApproval.body.id);
  });

  // =========================================================================
  // 2. BUSINESS RULE 1: CATEGORY POSTING GRANTS & APPROVAL WORKFLOW
  // =========================================================================

  it('2. Business Rule 1: Users can post only in categories granted to them; categories can require approval via workflow engine', async () => {
    // Before grant, Faculty Poster is refused with 403 CATEGORY_POST_NOT_GRANTED
    const deniedUngranted = await asA(request(app.getHttpServer()).post(`${BASE}/notices`), facPosterToken).send({
      category_id: createdA.catDirectId,
      title: 'Ungranted Post Attempt',
      body: 'Should fail until access_grant is assigned',
    });
    expect(deniedUngranted.status).toBe(403);
    expect(deniedUngranted.body.code).toBe('CATEGORY_POST_NOT_GRANTED');

    // Admin grants Faculty Poster posting access ONLY to Academic Circulars (direct publish)
    const g1 = await asA(request(app.getHttpServer()).post(`${BASE}/grants`)).send({
      user_id: facPosterUserId,
      category_id: createdA.catDirectId,
      can_add: true,
      can_edit: true,
    });
    expect(g1.status).toBe(201);
    createdA.grant1Id = String(g1.body.id);

    // Faculty Poster still cannot post in Examination Notifications (not granted yet!)
    const stillDeniedExam = await asA(request(app.getHttpServer()).post(`${BASE}/notices`), facPosterToken).send({
      category_id: createdA.catApprovalId,
      title: 'Exam Schedule Attempt',
    });
    expect(stillDeniedExam.status).toBe(403);
    expect(stillDeniedExam.body.code).toBe('CATEGORY_POST_NOT_GRANTED');

    // Admin grants Faculty Poster posting access to Examination Notifications AND assigns facApproverUserId in approver_assignment
    await asA(request(app.getHttpServer()).post(`${BASE}/grants`)).send({
      user_id: facPosterUserId,
      category_id: createdA.catApprovalId,
      can_add: true,
      can_edit: true,
    });
    const appAssign = await asA(request(app.getHttpServer()).post(`${BASE}/approvers`)).send({
      category_id: createdA.catApprovalId,
      approver_user_id: facApproverUserId,
      level: 1,
    });
    expect(appAssign.status).toBe(201);

    // Faculty Poster posts in approval-gated Examination Notifications -> status is 'pending_approval'
    const pendingRes = await asA(request(app.getHttpServer()).post(`${BASE}/notices`), facPosterToken).send({
      category_id: createdA.catApprovalId,
      title: 'End-Semester Theory Timetable',
      body: 'Pending approval before students can view.',
      audience: { section_ids: [Number(secAId)] },
    });
    expect(pendingRes.status).toBe(201);
    expect(pendingRes.body.status).toBe('pending_approval');
    expect(pendingRes.body.workflow.workflow_status).toBe('pending');
    createdA.approvedNoticeId = String(pendingRes.body.id);

    // While pending_approval, Student 1 does NOT see it in my-notices feed and gets 403 on direct read!
    const studFeedBefore = await asA(request(app.getHttpServer()).get(`${BASE}/my-notices`), stud1Token);
    expect(studFeedBefore.body.total).toBe(0);

    const studDirectBefore = await asA(
      request(app.getHttpServer()).get(`${BASE}/notices/${createdA.approvedNoticeId}`),
      stud1Token
    );
    expect(studDirectBefore.status).toBe(403);
    expect(studDirectBefore.body.code).toBe('NOTICE_NOT_PUBLISHED');

    // Faculty Poster (NOT an assigned approver) tries to self-approve -> 403 NOT_ASSIGNED_APPROVER
    const selfApproveDenied = await asA(
      request(app.getHttpServer()).post(`${BASE}/notices/${createdA.approvedNoticeId}/decision`),
      facPosterToken
    ).send({ decision: 'approved' });
    expect(selfApproveDenied.status).toBe(403);
    expect(selfApproveDenied.body.code).toBe('NOT_ASSIGNED_APPROVER');

    // Assigned Approver (facApproverToken) approves the notice -> transitions to 'published', materializes recipients, dispatches push & Resend email!
    const approveOk = await asA(
      request(app.getHttpServer()).post(`${BASE}/notices/${createdA.approvedNoticeId}/decision`),
      facApproverToken
    ).send({ decision: 'approved', remark: 'Verified exam dates and approved' });
    expect(approveOk.status).toBe(201);
    expect(approveOk.body.status).toBe('published');
    expect(approveOk.body.recipient_count).toBe(2); // Stud 1 & Stud 2 in CSE-Div-A

    // Student 1 now sees the approved notice in my-notices feed!
    const studFeedAfter = await asA(request(app.getHttpServer()).get(`${BASE}/my-notices`), stud1Token);
    expect(studFeedAfter.body.total).toBe(1);
    expect(studFeedAfter.body.overview.unread_notices).toBe(1);

    // Parent 1 (guardian of Student 1) ALSO sees the ward's approved notice in Parent App feed!
    const parentFeedAfter = await asA(request(app.getHttpServer()).get(`${BASE}/my-notices`), parent1Token);
    expect(parentFeedAfter.body.total).toBe(1);
  });

  // =========================================================================
  // 3. BUSINESS RULE 2: MULTI-DIMENSION AUDIENCES (DEPT, SECTION, ROLE, HOSTEL, ROUTE, SUBGROUP, SELECT ALL)
  // =========================================================================

  it('3. Business Rule 2: Resolves audiences across departments, sections, roles, hostels, transport routes, practical subgroups & select-all options', async () => {
    // 3a. Hostel audience -> matches ONLY Student 1 (in Kaveri Hostel)
    const hostelNotice = await asA(request(app.getHttpServer()).post(`${BASE}/notices`), facPosterToken).send({
      category_id: createdA.catDirectId,
      title: 'Kaveri Hostel Water Tank Maintenance',
      body: 'Morning water supply maintenance from 10:00 to 12:00 IST.',
      audience: { hostel_ids: [Number(hostel1Id)] },
    });
    expect(hostelNotice.status).toBe(201);
    expect(hostelNotice.body.recipient_count).toBe(1);

    // 3b. Transport Route audience -> matches ONLY Student 2 (holding Route 01 annual pass)
    const routeNotice = await asA(request(app.getHttpServer()).post(`${BASE}/notices`), facPosterToken).send({
      category_id: createdA.catDirectId,
      title: 'Route 01 Express Morning Pickup Timing Change',
      body: 'Pickup at Central Square shifted by 10 minutes.',
      audience: { route_ids: [Number(route1Id)] },
    });
    expect(routeNotice.status).toBe(201);
    expect(routeNotice.body.recipient_count).toBe(1);

    // Student 2 sees Route notice; Student 3 (ECE) does NOT see Hostel or Route notices!
    const stud2Feed = await asA(request(app.getHttpServer()).get(`${BASE}/my-notices`), stud2Token);
    const stud2Titles = stud2Feed.body.data.map((n: any) => n.title);
    expect(stud2Titles).toContain('Route 01 Express Morning Pickup Timing Change');
    expect(stud2Titles).not.toContain('Kaveri Hostel Water Tank Maintenance');

    const stud3Feed = await asA(request(app.getHttpServer()).get(`${BASE}/my-notices`), stud3Token);
    expect(stud3Feed.body.total).toBe(0);

    // 3c. Subgroup / Practical Batch audience -> matches ONLY Student 1 (in CSE Batch A1 Lab)
    const sgNotice = await asA(request(app.getHttpServer()).post(`${BASE}/notices`), facPosterToken).send({
      category_id: createdA.catDirectId,
      title: 'Batch A1 Lab Practical Record Submission',
      audience: { subgroup_ids: [Number(subgroupA1Id)] },
    });
    expect(sgNotice.status).toBe(201);
    expect(sgNotice.body.recipient_count).toBe(1);

    // 3d. Role audience ('faculty') -> matches Faculty Poster & Faculty Approver (2 users)
    const roleNotice = await asA(request(app.getHttpServer()).post(`${BASE}/notices`)).send({
      category_id: createdA.catDirectId,
      title: 'Faculty Academic Council Meeting',
      audience: { role_codes: ['faculty'] },
    });
    expect(roleNotice.status).toBe(201);
    expect(roleNotice.body.recipient_count).toBe(2);

    // 3e. Select All Institute Departments -> matches all employees & enrolled students across CSE + ECE (5 users: 2 faculty + 3 students)
    const allDeptNotice = await asA(request(app.getHttpServer()).post(`${BASE}/notices`)).send({
      category_id: createdA.catDirectId,
      title: 'Inter-Departmental Tech Fest Circular',
      audience: { select_all_departments: true },
    });
    expect(allDeptNotice.status).toBe(201);
    expect(allDeptNotice.body.recipient_count).toBe(5);
    createdA.allDeptNoticeId = String(allDeptNotice.body.id);

    // Verify Push notifications (device_token user Stud 1 got 'push' + 'in_app') and Resend email messages were written!
    await withPlatformTransaction(async ({ query }) => {
      const pushRes = await query(
        `SELECT COUNT(*)::int AS c FROM notification WHERE institution_id = $1 AND user_id = $2 AND channel = 'push' AND module_code = 'notice_board'`,
        [collegeAId, stud1UserId]
      );
      expect(pushRes.rows[0].c).toBeGreaterThanOrEqual(3);

      const emailRes = await query(
        `SELECT COUNT(*)::int AS c FROM message WHERE institution_id = $1 AND provider_ref LIKE 'resend_notice_%'`,
        [collegeAId]
      );
      expect(emailRes.rows[0].c).toBeGreaterThanOrEqual(5);
    });
  });

  // =========================================================================
  // 4. BUSINESS RULE 3: PER-RECIPIENT READ RECEIPTS & ANALYTICS + ASSIGNEE CRUD
  // =========================================================================

  it('4. Business Rule 3: Stores read receipts per recipient, computes analytics, and manages assignees & notice_recipient CRUD', async () => {
    // Initially 0 reads on approvedNoticeId (2 recipients: Stud 1 & Stud 2)
    const beforeAnalytics = await asA(
      request(app.getHttpServer()).get(`${BASE}/notices/${createdA.approvedNoticeId}/analytics`)
    );
    expect(beforeAnalytics.status).toBe(200);
    expect(beforeAnalytics.body.summary.totalRecipients).toBe(2);
    expect(beforeAnalytics.body.summary.readCount).toBe(0);
    expect(beforeAnalytics.body.summary.readPercentage).toBe(0);

    // Student 1 opens & marks notice read
    const readRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/notices/${createdA.approvedNoticeId}/read`),
      stud1Token
    );
    expect(readRes.status).toBe(201);
    expect(readRes.body.is_read_by_me).toBe(true);

    // Analytics now shows 1 / 2 read = 50%
    const midAnalytics = await asA(
      request(app.getHttpServer()).get(`${BASE}/notices/${createdA.approvedNoticeId}/analytics`)
    );
    expect(midAnalytics.body.summary.readCount).toBe(1);
    expect(midAnalytics.body.summary.unreadCount).toBe(1);
    expect(midAnalytics.body.summary.readPercentage).toBe(50);

    // Add Assignee (Stud 3) & Remove Assignee
    const addAssignee = await asA(
      request(app.getHttpServer()).post(`${BASE}/notices/${createdA.approvedNoticeId}/assignees`),
      facPosterToken
    ).send({ user_ids: [stud3UserId] });
    expect(addAssignee.status).toBe(201);
    expect(addAssignee.body.total).toBe(3);

    const remAssignee = await asA(
      request(app.getHttpServer()).delete(`${BASE}/notices/${createdA.approvedNoticeId}/assignees/${stud3UserId}`),
      facPosterToken
    );
    expect(remAssignee.status).toBe(200);

    // Direct notice_recipient list & export
    const recList = await asA(
      request(app.getHttpServer()).get(`${BASE}/recipients?notice_id=${createdA.approvedNoticeId}`)
    );
    expect(recList.status).toBe(200);
    expect(recList.body.total).toBe(2);
    createdA.recipientRowId = String(recList.body.data[0].id);

    const recExport = await asA(request(app.getHttpServer()).get(`${BASE}/recipients/export?read_status=read`));
    expect(recExport.status).toBe(200);
    expect(recExport.body.csv).toContain('End-Semester Theory Timetable');
  });

  // =========================================================================
  // 5. IMPORT / EXPORT, REPORTS, EDITABLE TEMPLATES, WORKER PDF & RESEND DIGEST
  // =========================================================================

  it('5. Supports CSV import template/errors/round-trip, departmental reports, editable templates, worker PDF rendering & Resend email digest', async () => {
    const tmplCsv = await asA(request(app.getHttpServer()).get(`${BASE}/notices/import/template`));
    expect(tmplCsv.status).toBe(200);
    expect(tmplCsv.text).toContain('category,title,body,expires_at,audience_all');

    const csvImportPayload = [
      'category,title,body,expires_at,audience_all',
      'Academic Circulars,Imported Convocation Rehearsal Notice,Assemble at Main Auditorium at 15:00 IST.,2027-05-20,true',
      ',Missing Category Notice,Invalid row,,true',
      'UnknownNonExistentCategory,Unknown Cat Title,Invalid category,,true',
    ].join('\n');

    const impRes = await asA(request(app.getHttpServer()).post(`${BASE}/notices/import`)).send({
      csvContent: csvImportPayload,
    });
    expect(impRes.status).toBe(201);
    expect(impRes.body.totalRows).toBe(3);
    expect(impRes.body.okRows).toBe(1);
    expect(impRes.body.errorRows).toBe(2);

    const errCsv = await asA(request(app.getHttpServer()).get(`${BASE}/imports/${impRes.body.jobId}/errors`));
    expect(errCsv.status).toBe(200);
    expect(errCsv.text).toContain('category is required');

    // Filtered export matches search query
    const expFiltered = await asA(request(app.getHttpServer()).get(`${BASE}/notices/export?search=Convocation`));
    expect(expFiltered.status).toBe(200);
    expect(expFiltered.body.rowCount).toBe(1);
    expect(expFiltered.body.csv).toContain('Imported Convocation Rehearsal Notice');

    // Reports: Overview, Department Count, Department List, Notices List
    const repOv = await asA(request(app.getHttpServer()).get(`${BASE}/reports/overview`));
    expect(repOv.status).toBe(200);
    expect(repOv.body.summary.total_notices).toBeGreaterThanOrEqual(6);

    const deptCount = await asA(request(app.getHttpServer()).get(`${BASE}/reports/department-count`));
    expect(deptCount.status).toBe(200);
    expect(deptCount.body.rows.length).toBe(2);

    const deptList = await asA(
      request(app.getHttpServer()).get(`${BASE}/reports/department-list?department_id=${dept1Id}`)
    );
    expect(deptList.status).toBe(200);
    expect(deptList.body.total).toBeGreaterThanOrEqual(1);

    // Editable document_template + Worker PDF Print + Resend Digest
    const tmpls = await asA(request(app.getHttpServer()).get(`${BASE}/templates`));
    expect(tmpls.status).toBe(200);
    const printTmpl = tmpls.body.data.find((t: any) => t.kind === 'other');
    expect(printTmpl).toBeDefined();

    const updTmpl = await asA(request(app.getHttpServer()).put(`${BASE}/templates/${printTmpl.id}`)).send({
      name: 'Custom Notice Bulletin Header v2',
      header_html: '<header><h1>{{institute_name}} — Verified Notice Register</h1></header>',
    });
    expect(updTmpl.status).toBe(200);

    const pdfJob = await asA(request(app.getHttpServer()).post(`${BASE}/print`)).send({
      report_code: 'department_count',
    });
    expect(pdfJob.status).toBe(201);
    expect(pdfJob.body.renderedHtml).toContain('Verified Notice Register');
    expect(Buffer.from(pdfJob.body.pdfBase64, 'base64').toString('utf8')).toContain('%PDF-1.4');

    const workerPdf = await renderDocumentTemplateToPdf({
      institutionId: collegeAId,
      exportJobId: pdfJob.body.jobId,
      templateId: String(printTmpl.id),
      renderedHtml: pdfJob.body.renderedHtml,
    });
    expect(workerPdf.status).toBe('done');

    const digestRes = await asA(request(app.getHttpServer()).post(`${BASE}/notices/send-digest`)).send({
      notice_ids: [createdA.approvedNoticeId],
    });
    expect(digestRes.status).toBe(201);
    expect(digestRes.body.sentCount).toBe(2);
  });

  // =========================================================================
  // 6. TWO-COLLEGE RLS ISOLATION & AUDIT LOG VERIFICATION
  // =========================================================================

  it('6. Enforces strict two-college RLS isolation across notice, notice_recipient, categories, grants, approvers & reports, and writes audit_log', async () => {
    const bOv = await asB(request(app.getHttpServer()).get(`${BASE}/overview`));
    expect(bOv.status).toBe(200);
    expect(bOv.body.metrics.total_notices).toBe(0);

    const bNotices = await asB(request(app.getHttpServer()).get(`${BASE}/notices`));
    expect(bNotices.body.total).toBe(0);

    const bNoticeA = await asB(
      request(app.getHttpServer()).get(`${BASE}/notices/${createdA.approvedNoticeId}`)
    );
    expect(bNoticeA.status).toBe(404);

    const bRecipients = await asB(request(app.getHttpServer()).get(`${BASE}/recipients`));
    expect(bRecipients.body.total).toBe(0);

    const bRecipientA = await asB(
      request(app.getHttpServer()).get(`${BASE}/recipients/${createdA.recipientRowId}`)
    );
    expect(bRecipientA.status).toBe(404);

    const bCategories = await asB(request(app.getHttpServer()).get(`${BASE}/categories`));
    expect(bCategories.body.total).toBe(0);

    const bGrants = await asB(request(app.getHttpServer()).get(`${BASE}/grants`));
    expect(bGrants.body.total).toBe(0);

    const bApprovers = await asB(request(app.getHttpServer()).get(`${BASE}/approvers`));
    expect(bApprovers.body.total).toBe(0);

    // Cross-tenant JWT rejected
    const crossJwt = await request(app.getHttpServer())
      .get(`${BASE}/notices`)
      .set('Host', HOST_B)
      .set('Authorization', `Bearer ${adminAToken}`);
    expect(crossJwt.status).toBe(403);
    expect(crossJwt.body.code).toBe('CROSS_TENANT_ACCESS');

    await withPlatformTransaction(async ({ query }) => {
      const auditRes = await query(`SELECT COUNT(*)::int AS c FROM audit_log WHERE institution_id = $1`, [
        collegeAId,
      ]);
      expect(auditRes.rows[0].c).toBeGreaterThan(8);
    });
  });
});
