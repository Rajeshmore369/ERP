import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { NestFactory } from '@nestjs/core';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import {
  withPlatformTransaction,
  withTenantTransaction,
  closePools,
} from '@campus-erp/db';
import { AppModule } from '../src/app.module.js';

const JWT_SECRET = process.env.JWT_SECRET || 'campus_erp_super_secret_jwt_key_2026_dev';

async function cleanupSummaryTestColleges(query: any) {
  const insts = await query("SELECT id FROM institution WHERE code IN ('test_sp_a', 'test_sp_b')");
  const ids = insts.rows.map((r: any) => r.id);
  if (ids.length > 0) {
    await query('DELETE FROM audit_log WHERE institution_id = ANY($1)', [ids]);
    await query(
      `DELETE FROM workflow_action WHERE instance_id IN (
         SELECT wi.id FROM workflow_instance wi
         JOIN workflow_definition wd ON wd.id = wi.definition_id
         WHERE wd.institution_id = ANY($1)
       )`,
      [ids]
    );
    await query('DELETE FROM leave_request WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM leave_type WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM workflow_instance WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM workflow_definition WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM import_job WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM export_job WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM document_template WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM support_ticket WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM payment WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM activity_point WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM class_session WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM course_offering WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM course WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM section WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM batch WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM program WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM term WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM academic_year WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM event WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM notice WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM notification WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM recognition_post WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM bookmark WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM module_setting WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM user_module_access WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM access_lock WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM student WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM employee WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM department WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM institution_profile WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM role_permission WHERE institution_id = ANY($1)', [ids]);
    await query(
      'DELETE FROM user_role WHERE user_id IN (SELECT id FROM app_user WHERE institution_id = ANY($1))',
      [ids]
    );
    await query('DELETE FROM role WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM app_user WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM person WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM tenant_module WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM tenant_domain WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM institution WHERE id = ANY($1)', [ids]);
  }
}

describe('Prompt 05: Summary Page Module Suite', () => {
  let app: INestApplication;

  let collegeAId: string;
  let collegeBId: string;

  let adminAUserId: string;
  let fac1UserId: string;
  let fac1PersonId: string;
  let fac1EmpId: string;
  let fac2EmpId: string;
  let studAPersonId: string;
  let offeringAId: string;
  let leaveTypeAId: string;
  let restrictedAUserId: string;

  let adminBUserId: string;

  let adminAToken: string;
  let fac1AToken: string;
  let restrictedAToken: string;
  let adminBToken: string;

  let todayIstStr: string;

  beforeAll(async () => {
    await withPlatformTransaction(async ({ query }) => {
      await cleanupSummaryTestColleges(query);

      const tRes = await query(`SELECT ((now() AT TIME ZONE 'Asia/Kolkata')::date)::text AS today_ist`);
      todayIstStr = tRes.rows[0].today_ist;

      // 1. College A (Autonomous)
      const aRes = await query(`
        INSERT INTO institution (code, name, type, affiliation, status)
        VALUES ('test_sp_a', 'Summary Page Test College A', 'autonomous_college', 'State Univ', 'active')
        RETURNING id
      `);
      collegeAId = aRes.rows[0].id.toString();

      await query(
        `INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, 'sp-a.test', true)`,
        [collegeAId]
      );
      await query(
        `INSERT INTO institution_profile (institution_id, short_name, institute_code, vision, mission, phone, email, established_year)
         VALUES ($1, 'SPTCA', 'AISHE-SP-A', 'Empowering rural and urban innovators.', 'Outcome-based engineering excellence.', '+91 8040009999', 'help@sp-a.test', 2001)`,
        [collegeAId]
      );

      const ayRes = await query(
        `INSERT INTO academic_year (institution_id, label, starts_on, ends_on, is_current)
         VALUES ($1, '2026-27', '2026-06-01', '2027-05-31', true) RETURNING id`,
        [collegeAId]
      );
      const termRes = await query(
        `INSERT INTO term (institution_id, academic_year_id, name, seq, starts_on, ends_on)
         VALUES ($1, $2, 'Semester 1', 1, '2026-06-01', '2026-12-31') RETURNING id`,
        [collegeAId, ayRes.rows[0].id]
      );
      const deptRes = await query(
        `INSERT INTO department (institution_id, code, name, kind, is_active)
         VALUES ($1, 'CSE', 'Computer Science', 'academic', true) RETURNING id`,
        [collegeAId]
      );
      const deptAId = deptRes.rows[0].id;

      const courseRes = await query(
        `INSERT INTO course (institution_id, department_id, code, title, course_type, credits)
         VALUES ($1, $2, 'CS-301', 'Compiler Design', 'theory', 4.0) RETURNING id`,
        [collegeAId, deptAId]
      );
      const offRes = await query(
        `INSERT INTO course_offering (institution_id, course_id, term_id, status)
         VALUES ($1, $2, $3, 'running') RETURNING id`,
        [collegeAId, courseRes.rows[0].id, termRes.rows[0].id]
      );
      offeringAId = offRes.rows[0].id.toString();

      const ltRes = await query(
        `INSERT INTO leave_type (institution_id, code, name, is_paid, needs_responsible_person)
         VALUES ($1, 'CL', 'Casual Leave', true, true) RETURNING id`,
        [collegeAId]
      );
      leaveTypeAId = ltRes.rows[0].id.toString();

      // Pure Admin A (no employee record -> verifies Rule 2 empty lectures for non-faculty)
      const pAdminA = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Admin', 'SP-A', 'admin@sp-a.test') RETURNING id`,
        [collegeAId]
      );
      const uAdminA = await query(
        `INSERT INTO app_user (institution_id, person_id, username, status)
         VALUES ($1, $2, 'admin@sp-a.test', 'active') RETURNING id`,
        [collegeAId, pAdminA.rows[0].id]
      );
      adminAUserId = uAdminA.rows[0].id.toString();

      // Faculty 1 A (has birthday in 3 days -> weekly celebrations!)
      const pFac1 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email, date_of_birth)
         VALUES ($1, 'Ananya', 'Rao', 'fac1@sp-a.test', (((now() AT TIME ZONE 'Asia/Kolkata')::date + 3) - interval '30 years')::date)
         RETURNING id`,
        [collegeAId]
      );
      fac1PersonId = pFac1.rows[0].id.toString();
      const eFac1 = await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type, joined_on)
         VALUES ($1, $2, 'EMP-SPA-101', $3, 'Assistant Professor', 'teaching', (((now() AT TIME ZONE 'Asia/Kolkata')::date + 2) - interval '4 years')::date)
         RETURNING id`,
        [collegeAId, fac1PersonId, deptAId]
      );
      fac1EmpId = eFac1.rows[0].id.toString();
      const uFac1 = await query(
        `INSERT INTO app_user (institution_id, person_id, username, status)
         VALUES ($1, $2, 'fac1@sp-a.test', 'active') RETURNING id`,
        [collegeAId, fac1PersonId]
      );
      fac1UserId = uFac1.rows[0].id.toString();

      // Faculty 2 A
      const pFac2 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Vikram', 'Menon', 'fac2@sp-a.test') RETURNING id`,
        [collegeAId]
      );
      const eFac2 = await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type, joined_on)
         VALUES ($1, $2, 'EMP-SPA-102', $3, 'Associate Professor', 'teaching', CURRENT_DATE - interval '6 years')
         RETURNING id`,
        [collegeAId, pFac2.rows[0].id, deptAId]
      );
      fac2EmpId = eFac2.rows[0].id.toString();

      // Student A (for payments & leaderboard)
      const pStudA = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Sneha', 'Kulkarni', 'student1@sp-a.test') RETURNING id`,
        [collegeAId]
      );
      studAPersonId = pStudA.rows[0].id.toString();
      await query(
        `INSERT INTO student (institution_id, person_id, admission_no, category, status)
         VALUES ($1, $2, 'ADM-SPA-001', 'general', 'active')`,
        [collegeAId, studAPersonId]
      );

      // Seed today's payments (UPI 35000.00 + Card 15250.75 - Refund 250.25 = Net 50000.50!)
      await query(
        `INSERT INTO payment (institution_id, receipt_no, payer_person_id, amount, mode, gateway_ref, paid_at, collected_by)
         VALUES
           ($1, 'RCPT-SPA-001', $2, 35000.00, 'upi', 'pay_spa_1', now(), $3),
           ($1, 'RCPT-SPA-002', $2, 15250.75, 'card', 'pay_spa_2', now(), $3),
           ($1, 'RCPT-SPA-003-REF', $2, -250.25, 'upi', 'rfnd_spa_1', now(), $3)`,
        [collegeAId, studAPersonId, adminAUserId]
      );

      // Restricted User A (no workspace permissions)
      const pRest = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'NoAccess', 'User', 'noaccess@sp-a.test') RETURNING id`,
        [collegeAId]
      );
      const uRest = await query(
        `INSERT INTO app_user (institution_id, person_id, username, status)
         VALUES ($1, $2, 'noaccess@sp-a.test', 'active') RETURNING id`,
        [collegeAId, pRest.rows[0].id]
      );
      restrictedAUserId = uRest.rows[0].id.toString();

      // Configure College A modules: events ON, timetable ON, leave ON, leaderboard ON, fees OFF initially!
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES
           ($1, 'events', true),
           ($1, 'timetable', true),
           ($1, 'leave', true),
           ($1, 'leaderboard', true),
           ($1, 'fees', false)`,
        [collegeAId]
      );

      // Grant Faculty 1 access ONLY to timetable and notice_board (NOT events, NOT fees!)
      await query(
        `INSERT INTO user_module_access (institution_id, user_id, module_code, granted_by)
         VALUES
           ($1, $2, 'timetable', $3),
           ($1, $2, 'notice_board', $3)`,
        [collegeAId, fac1UserId, adminAUserId]
      );

      // 2. College B (Affiliated)
      const bRes = await query(`
        INSERT INTO institution (code, name, type, affiliation, status)
        VALUES ('test_sp_b', 'Summary Page Test College B', 'affiliated_college', 'Central Univ', 'active')
        RETURNING id
      `);
      collegeBId = bRes.rows[0].id.toString();
      await query(
        `INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, 'sp-b.test', true)`,
        [collegeBId]
      );
      const pAdminB = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Admin', 'SP-B', 'admin@sp-b.test') RETURNING id`,
        [collegeBId]
      );
      const uAdminB = await query(
        `INSERT INTO app_user (institution_id, person_id, username, status)
         VALUES ($1, $2, 'admin@sp-b.test', 'active') RETURNING id`,
        [collegeBId, pAdminB.rows[0].id]
      );
      adminBUserId = uAdminB.rows[0].id.toString();

      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES
           ($1, 'events', true),
           ($1, 'timetable', true),
           ($1, 'leave', true),
           ($1, 'leaderboard', true),
           ($1, 'fees', true)`,
        [collegeBId]
      );
    });

    adminAToken = jwt.sign(
      {
        userId: adminAUserId,
        institutionId: collegeAId,
        email: 'admin@sp-a.test',
        displayName: 'Admin SP-A',
        roles: ['College admin'],
        permissions: ['*'],
        issuedAtMs: Date.now(),
      },
      JWT_SECRET,
      { expiresIn: '2h' }
    );

    fac1AToken = jwt.sign(
      {
        userId: fac1UserId,
        institutionId: collegeAId,
        email: 'fac1@sp-a.test',
        displayName: 'Ananya Rao',
        roles: ['Faculty Member'],
        permissions: [
          'workspace.notice.view',
          'workspace.class_session.view',
          'workspace.class_session.update',
          'workspace.leave_request.view',
          'workspace.leave_request.create',
          'workspace.institution_profile.view',
        ],
        issuedAtMs: Date.now(),
      },
      JWT_SECRET,
      { expiresIn: '2h' }
    );

    restrictedAToken = jwt.sign(
      {
        userId: restrictedAUserId,
        institutionId: collegeAId,
        email: 'noaccess@sp-a.test',
        displayName: 'NoAccess User',
        roles: ['Guest'],
        permissions: ['institute_settings.department.view'],
        issuedAtMs: Date.now(),
      },
      JWT_SECRET,
      { expiresIn: '2h' }
    );

    adminBToken = jwt.sign(
      {
        userId: adminBUserId,
        institutionId: collegeBId,
        email: 'admin@sp-b.test',
        displayName: 'Admin SP-B',
        roles: ['College admin'],
        permissions: ['*'],
        issuedAtMs: Date.now(),
      },
      JWT_SECRET,
      { expiresIn: '2h' }
    );

    app = await NestFactory.create(AppModule, { logger: false });
    app.setGlobalPrefix('api/v1');
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: false,
      })
    );
    await app.init();
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
    await withPlatformTransaction(async ({ query }) => {
      await cleanupSummaryTestColleges(query);
    });
    await closePools();
  });

  // =========================================================================
  // 1. BUSINESS RULE 1: WIDGETS ONLY SHOW IF USER CAN ACCESS SOURCE MODULE
  // =========================================================================

  describe('1. Business Rule 1: Source-Module Widget Visibility & Daily Collection Report', () => {
    it('hides Daily Collection widget even for Admin when fees module is disabled, and shows exact NUMERIC(12,2) totals once switched on', async () => {
      // Create a notice and an event first
      const nRes = await request(app.getHttpServer())
        .post('/api/v1/workspace/notices')
        .set('Host', 'sp-a.test')
        .set('Authorization', `Bearer ${adminAToken}`)
        .send({
          category: 'Academic',
          title: 'Semester Registration Deadline',
          body: 'Submit course selections before Friday.',
        });
      expect(nRes.status).toBe(201);

      const evRes = await request(app.getHttpServer())
        .post('/api/v1/workspace/events')
        .set('Host', 'sp-a.test')
        .set('Authorization', `Bearer ${adminAToken}`)
        .send({
          category: 'seminar',
          title: 'Quantum Computing Colloquium',
          starts_at: new Date(Date.now() + 86400000).toISOString(),
          ends_at: new Date(Date.now() + 90000000).toISOString(),
          venue: 'Main Auditorium',
          fee_amount: '150.50',
        });
      expect(evRes.status).toBe(201);
      expect(evRes.body.fee_amount).toBe('150.50');

      // Fees module is OFF -> dailyCollectionReport hidden!
      const summaryBefore = await request(app.getHttpServer())
        .get('/api/v1/workspace/summary')
        .set('Host', 'sp-a.test')
        .set('Authorization', `Bearer ${adminAToken}`);
      expect(summaryBefore.status).toBe(200);
      expect(summaryBefore.body.visibleWidgets.events).toBe(true);
      expect(summaryBefore.body.visibleWidgets.dailyCollectionReport).toBe(false);
      expect(summaryBefore.body.widgets.dailyCollectionReport).toBeNull();

      const directBlocked = await request(app.getHttpServer())
        .get('/api/v1/workspace/daily-collection')
        .set('Host', 'sp-a.test')
        .set('Authorization', `Bearer ${adminAToken}`);
      expect(directBlocked.status).toBe(403);
      expect(directBlocked.body.code).toBe('SOURCE_MODULE_INACCESSIBLE');

      // Switch fees module ON for College A
      await withPlatformTransaction(async ({ query }) => {
        await query(
          `UPDATE tenant_module SET enabled = true WHERE institution_id = $1 AND module_code = 'fees'`,
          [collegeAId]
        );
      });

      // Now Admin sees Daily Collection Report with exact decimal totals (35000.00 + 15250.75 - 250.25 = 50000.50)
      const summaryAfter = await request(app.getHttpServer())
        .get('/api/v1/workspace/summary')
        .set('Host', 'sp-a.test')
        .set('Authorization', `Bearer ${adminAToken}`);
      expect(summaryAfter.status).toBe(200);
      expect(summaryAfter.body.visibleWidgets.dailyCollectionReport).toBe(true);
      expect(summaryAfter.body.widgets.dailyCollectionReport.grossCollected).toBe('50250.75');
      expect(summaryAfter.body.widgets.dailyCollectionReport.refundsTotal).toBe('250.25');
      expect(summaryAfter.body.widgets.dailyCollectionReport.netCollected).toBe('50000.50');
    });

    it('shows Faculty only widgets for modules they have access to, and dynamically updates on grant or lock', async () => {
      // Faculty 1 has timetable & notice_board, NOT events or fees
      const facSummary1 = await request(app.getHttpServer())
        .get('/api/v1/workspace/summary')
        .set('Host', 'sp-a.test')
        .set('Authorization', `Bearer ${fac1AToken}`);
      expect(facSummary1.status).toBe(200);
      expect(facSummary1.body.visibleWidgets.notices).toBe(true);
      expect(facSummary1.body.visibleWidgets.todaysLectures).toBe(true);
      expect(facSummary1.body.visibleWidgets.events).toBe(false);
      expect(facSummary1.body.widgets.events).toBeNull();
      expect(facSummary1.body.visibleWidgets.dailyCollectionReport).toBe(false);
      expect(facSummary1.body.widgets.dailyCollectionReport).toBeNull();

      // Grant Faculty 1 access to 'events' and lock 'notice_board'
      await withPlatformTransaction(async ({ query }) => {
        await query(
          `INSERT INTO user_module_access (institution_id, user_id, module_code, granted_by)
           VALUES ($1, $2, 'events', $3)`,
          [collegeAId, fac1UserId, adminAUserId]
        );
        await query(
          `INSERT INTO access_lock (institution_id, user_id, module_code, reason, locked_by)
           VALUES ($1, $2, 'notice_board', 'Temporary review lock', $3)`,
          [collegeAId, fac1UserId, adminAUserId]
        );
      });

      const facSummary2 = await request(app.getHttpServer())
        .get('/api/v1/workspace/summary')
        .set('Host', 'sp-a.test')
        .set('Authorization', `Bearer ${fac1AToken}`);
      expect(facSummary2.status).toBe(200);
      expect(facSummary2.body.visibleWidgets.events).toBe(true);
      expect(facSummary2.body.widgets.events).toHaveLength(1);
      expect(facSummary2.body.visibleWidgets.notices).toBe(false);
      expect(facSummary2.body.widgets.notices).toBeNull();

      // Unlock notice_board again
      await withPlatformTransaction(async ({ query }) => {
        await query(
          `UPDATE access_lock SET unlocked_at = now()
           WHERE institution_id = $1 AND user_id = $2 AND module_code = 'notice_board'`,
          [collegeAId, fac1UserId]
        );
      });
    });
  });

  // =========================================================================
  // 2. BUSINESS RULE 2: TODAY'S LECTURES FROM CLASS_SESSION FOR SIGNED-IN FACULTY
  // =========================================================================

  describe('2. Business Rule 2: Today’s Lectures Scoped to Signed-In Faculty Member', () => {
    it('returns only today’s class_session rows belonging to the signed-in faculty member', async () => {
      // Schedule session today for Faculty 1
      const s1 = await request(app.getHttpServer())
        .post('/api/v1/workspace/class-sessions')
        .set('Host', 'sp-a.test')
        .set('Authorization', `Bearer ${adminAToken}`)
        .send({
          offering_id: offeringAId,
          employee_id: fac1EmpId,
          held_on: todayIstStr,
          starts_at: '09:00:00',
          ends_at: '10:00:00',
          session_type: 'lecture',
          remarks: 'Faculty 1 Lexical Analysis Lecture',
        });
      expect(s1.status).toBe(201);

      // Schedule session today for Faculty 2 (should NOT appear in Faculty 1's Today's Lectures!)
      const s2 = await request(app.getHttpServer())
        .post('/api/v1/workspace/class-sessions')
        .set('Host', 'sp-a.test')
        .set('Authorization', `Bearer ${adminAToken}`)
        .send({
          offering_id: offeringAId,
          employee_id: fac2EmpId,
          held_on: todayIstStr,
          starts_at: '11:00:00',
          ends_at: '12:00:00',
          session_type: 'practical',
          remarks: 'Faculty 2 Parser Lab',
        });
      expect(s2.status).toBe(201);

      // Faculty 1 sees ONLY their own lecture today
      const facSummary = await request(app.getHttpServer())
        .get('/api/v1/workspace/summary')
        .set('Host', 'sp-a.test')
        .set('Authorization', `Bearer ${fac1AToken}`);
      expect(facSummary.status).toBe(200);
      expect(facSummary.body.widgets.todaysLectures).toHaveLength(1);
      expect(facSummary.body.widgets.todaysLectures[0].remarks).toBe(
        'Faculty 1 Lexical Analysis Lecture'
      );

      // Pure Admin (no employee record) sees empty todaysLectures
      const adminSummary = await request(app.getHttpServer())
        .get('/api/v1/workspace/summary')
        .set('Host', 'sp-a.test')
        .set('Authorization', `Bearer ${adminAToken}`);
      expect(adminSummary.status).toBe(200);
      expect(adminSummary.body.overview.signedInEmployeeId).toBeNull();
      expect(adminSummary.body.widgets.todaysLectures).toHaveLength(0);

      // Faculty 1 marks their lecture completed
      const compRes = await request(app.getHttpServer())
        .post(`/api/v1/workspace/class-sessions/${s1.body.id}/complete`)
        .set('Host', 'sp-a.test')
        .set('Authorization', `Bearer ${fac1AToken}`);
      expect(compRes.status).toBe(201);
      expect(compRes.body.status).toBe('completed');
    });
  });

  // =========================================================================
  // 3. ALL SUMMARY PAGE FEATURES: LEAVE WITH ALTERNATE, LEADERBOARD, PROFILE, HELP
  // =========================================================================

  describe('3. Leave With Alternate Responsible, Leaderboard, Update Profile, Vision & Help', () => {
    it('tracks Employee on Leave Today with Alternate Responsible acceptance and workflow approval', async () => {
      const lrRes = await request(app.getHttpServer())
        .post('/api/v1/workspace/leave-requests')
        .set('Host', 'sp-a.test')
        .set('Authorization', `Bearer ${fac1AToken}`)
        .send({
          employee_id: fac2EmpId,
          leave_type_id: leaveTypeAId,
          from_date: todayIstStr,
          to_date: todayIstStr,
          reason: 'University Senate Meeting',
          responsible_employee_id: fac1EmpId,
        });
      expect(lrRes.status).toBe(201);
      expect(lrRes.body.responsible_status).toBe('pending');
      expect(lrRes.body.workflow_instance_id).toBeTruthy();
      const leaveId = lrRes.body.id;

      // Alternate responsible accepts handover
      const altAccept = await request(app.getHttpServer())
        .post(`/api/v1/workspace/leave-requests/${leaveId}/respond-alternate`)
        .set('Host', 'sp-a.test')
        .set('Authorization', `Bearer ${adminAToken}`)
        .send({ decision: 'accepted' });
      expect(altAccept.status).toBe(201);
      expect(altAccept.body.responsible_status).toBe('accepted');

      // Admin approves leave request via workflow
      const approveLr = await request(app.getHttpServer())
        .post(`/api/v1/workspace/leave-requests/${leaveId}/approve`)
        .set('Host', 'sp-a.test')
        .set('Authorization', `Bearer ${adminAToken}`)
        .send({ remark: 'Approved with alternate handover' });
      expect(approveLr.status).toBe(201);
      expect(approveLr.body.status).toBe('approved');

      // Summary Page now shows Vikram Menon on leave today with Ananya Rao as accepted Alternate Responsible!
      const summary = await request(app.getHttpServer())
        .get('/api/v1/workspace/summary')
        .set('Host', 'sp-a.test')
        .set('Authorization', `Bearer ${adminAToken}`);
      const onLeave = summary.body.widgets.employeesOnLeaveToday;
      expect(onLeave).toHaveLength(1);
      expect(onLeave[0].employee_name).toContain('Vikram Menon');
      expect(onLeave[0].responsible_employee_name).toContain('Ananya Rao');
      expect(onLeave[0].responsible_status).toBe('accepted');
    });

    it('computes Leaderboard, Weekly Celebrations, Update Profile completion %, Vision & Mission, and Contact Us tickets', async () => {
      // Award activity points
      await request(app.getHttpServer())
        .post('/api/v1/workspace/activity-points')
        .set('Host', 'sp-a.test')
        .set('Authorization', `Bearer ${adminAToken}`)
        .send({ person_id: studAPersonId, source: 'hackathon', points: 150 });
      await request(app.getHttpServer())
        .post('/api/v1/workspace/activity-points')
        .set('Host', 'sp-a.test')
        .set('Authorization', `Bearer ${adminAToken}`)
        .send({ person_id: fac1PersonId, source: 'peer_session', points: 80 });

      // Update Profile Tab
      const profUpdate = await request(app.getHttpServer())
        .put('/api/v1/workspace/my-profile')
        .set('Host', 'sp-a.test')
        .set('Authorization', `Bearer ${fac1AToken}`)
        .send({
          phone: '+91 9845012345',
          gender: 'female',
          address: { city: 'Bengaluru', state: 'Karnataka' },
        });
      expect(profUpdate.status).toBe(200);
      expect(profUpdate.body.completionPercentage).toBe(100);

      // Submit Contact Us support ticket
      const ticketRes = await request(app.getHttpServer())
        .post('/api/v1/workspace/contact-support')
        .set('Host', 'sp-a.test')
        .set('Authorization', `Bearer ${fac1AToken}`)
        .send({
          module: 'workspace',
          kind: 'question',
          subject: 'Leaderboard Point Rules',
          body: 'How are peer session points calculated?',
        });
      expect(ticketRes.status).toBe(201);
      expect(ticketRes.body.status).toBe('open');

      // Verify Summary Page aggregates Leaderboard, Weekly Celebrations, Vision & Mission, Module Filter, and Help
      const summary = await request(app.getHttpServer())
        .get('/api/v1/workspace/summary?module_code=events')
        .set('Host', 'sp-a.test')
        .set('Authorization', `Bearer ${adminAToken}`);
      expect(summary.status).toBe(200);
      expect(summary.body.activeModuleFilter).toBe('events');
      expect(summary.body.widgets.visionAndMission.vision).toContain('Empowering rural');
      expect(
        summary.body.widgets.weeklyCelebrations.employeeCelebrations.birthdays.some((b: any) =>
          b.full_name.includes('Ananya')
        )
      ).toBe(true);
      expect(summary.body.widgets.productDocumentation.length).toBeGreaterThan(0);
      expect(summary.body.widgets.contactUs.recentTickets.length).toBeGreaterThanOrEqual(1);

      const lbRes = await request(app.getHttpServer())
        .get('/api/v1/workspace/leaderboard')
        .set('Host', 'sp-a.test')
        .set('Authorization', `Bearer ${adminAToken}`);
      expect(lbRes.status).toBe(200);
      expect(lbRes.body[0].full_name).toContain('Sneha Kulkarni');
      expect(lbRes.body[0].total_points).toBe(150);
    });
  });

  // =========================================================================
  // 4. TWO-COLLEGE ISOLATION & ROLE PERMISSIONS
  // =========================================================================

  describe('4. Two-College Multi-Tenant Isolation & Role Permissions', () => {
    it('completely isolates notices, events, class_sessions, leave_requests, activity_points, and payments from College B', async () => {
      const summaryB = await request(app.getHttpServer())
        .get('/api/v1/workspace/summary')
        .set('Host', 'sp-b.test')
        .set('Authorization', `Bearer ${adminBToken}`);
      expect(summaryB.status).toBe(200);
      expect(summaryB.body.widgets.notices).toHaveLength(0);
      expect(summaryB.body.widgets.events).toHaveLength(0);
      expect(summaryB.body.widgets.employeesOnLeaveToday).toHaveLength(0);
      expect(summaryB.body.widgets.leaderboard).toHaveLength(0);
      expect(summaryB.body.widgets.dailyCollectionReport.netCollected).toBe('0.00');

      await withTenantTransaction(collegeBId, async ({ query }) => {
        for (const tbl of [
          'notice',
          'event',
          'class_session',
          'leave_request',
          'activity_point',
          'payment',
          'support_ticket',
        ]) {
          const r = await query(`SELECT COUNT(*) FROM ${tbl}`);
          expect(Number(r.rows[0].count)).toBe(0);
        }
      });
    });

    it('enforces role permissions (403 for unauthorized faculty mutations and restricted users)', async () => {
      const blockedUser = await request(app.getHttpServer())
        .get('/api/v1/workspace/summary')
        .set('Host', 'sp-a.test')
        .set('Authorization', `Bearer ${restrictedAToken}`);
      expect(blockedUser.status).toBe(403);
      expect(blockedUser.body.code).toBe('MODULE_ACCESS_DENIED');

      const facPostNotice = await request(app.getHttpServer())
        .post('/api/v1/workspace/notices')
        .set('Host', 'sp-a.test')
        .set('Authorization', `Bearer ${fac1AToken}`)
        .send({ title: 'Unauthorized Faculty Notice' });
      expect(facPostNotice.status).toBe(403);
      expect(facPostNotice.body.code).toBe('PERMISSION_DENIED');
    });
  });

  // =========================================================================
  // 5. IMPORTS, TEMPLATES, EXPORTS & PRINTABLE SUMMARY PDF TEMPLATE
  // =========================================================================

  describe('5. Import Round-Trips, Filtered CSV Exports & Summary Report PDF Worker', () => {
    it('supports templates, validation errors, round-trips, and filtered exports across Summary Page resources', async () => {
      // Notice import + template + export
      const nTmpl = await request(app.getHttpServer())
        .get('/api/v1/workspace/notices/import/template')
        .set('Host', 'sp-a.test')
        .set('Authorization', `Bearer ${adminAToken}`);
      expect(nTmpl.status).toBe(200);
      expect(nTmpl.text).toContain('category,title,body');

      const nImp = await request(app.getHttpServer())
        .post('/api/v1/workspace/notices/import')
        .set('Host', 'sp-a.test')
        .set('Authorization', `Bearer ${adminAToken}`)
        .send({
          data: [
            { category: 'Placement', title: 'Campus Recruitment Orientation', body: 'Final year CSE' },
            { category: 'Placement', title: '' },
          ],
        });
      expect(nImp.status).toBe(201);
      expect(nImp.body.imported).toBe(1);
      expect(nImp.body.errorRows).toBe(1);

      const nExp = await request(app.getHttpServer())
        .get('/api/v1/workspace/notices/export?category=Placement')
        .set('Host', 'sp-a.test')
        .set('Authorization', `Bearer ${adminAToken}`);
      expect(nExp.status).toBe(200);
      expect(nExp.text).toContain('Campus Recruitment Orientation');
      expect(nExp.text).not.toContain('Semester Registration Deadline');

      // Activity point import + export
      const apImp = await request(app.getHttpServer())
        .post('/api/v1/workspace/activity-points/import')
        .set('Host', 'sp-a.test')
        .set('Authorization', `Bearer ${adminAToken}`)
        .send({
          data: [
            { person_email: 'student1@sp-a.test', source: 'nss_camp', points: 40 },
            { person_email: 'missing@sp-a.test', source: 'nss_camp', points: 40 },
          ],
        });
      expect(apImp.status).toBe(201);
      expect(apImp.body.imported).toBe(1);
      expect(apImp.body.errorRows).toBe(1);

      // Daily Collection CSV Export
      const feeExp = await request(app.getHttpServer())
        .get('/api/v1/workspace/daily-collection/export')
        .set('Host', 'sp-a.test')
        .set('Authorization', `Bearer ${adminAToken}`);
      expect(feeExp.status).toBe(200);
      expect(feeExp.text).toContain('RCPT-SPA-001');
      expect(feeExp.text).toContain('35000.00');
    });

    it('edits Summary & Daily Collection document_template, queues worker PDF, and writes audit_log', async () => {
      const updTmpl = await request(app.getHttpServer())
        .put('/api/v1/workspace/templates/summary-report')
        .set('Host', 'sp-a.test')
        .set('Authorization', `Bearer ${adminAToken}`)
        .send({
          name: 'Principal Daily Operational Briefing',
          body_html: '<div class="principal-briefing"><h2>Daily Briefing ({{report_date}})</h2>{{summary_html}}</div>',
        });
      expect(updTmpl.status).toBe(200);
      expect(updTmpl.body.renderedHtml).toContain('principal-briefing');
      expect(updTmpl.body.renderedHtml).toContain('50000.50');

      const pdfRes = await request(app.getHttpServer())
        .post('/api/v1/workspace/templates/summary-report/render-pdf')
        .set('Host', 'sp-a.test')
        .set('Authorization', `Bearer ${adminAToken}`)
        .send({});
      expect(pdfRes.status).toBe(201);
      expect(pdfRes.body.status).toBe('queued');
      expect(pdfRes.body.templateName).toBe('Principal Daily Operational Briefing');

      await withTenantTransaction(collegeAId, async ({ query }) => {
        const auditRes = await query(
          `SELECT COUNT(*) FROM audit_log WHERE entity LIKE 'workspace%'`
        );
        expect(Number(auditRes.rows[0].count)).toBeGreaterThan(0);
      });
    });
  });
});
