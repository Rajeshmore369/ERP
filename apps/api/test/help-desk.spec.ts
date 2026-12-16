import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { NestFactory } from '@nestjs/core';
import { INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import { withPlatformTransaction, closePools } from '@campus-erp/db';
import { AppModule } from '../src/app.module.js';
import { renderDocumentTemplateToPdf } from '../../worker/dist/index.js';

const JWT_SECRET = process.env.JWT_SECRET || 'campus_erp_super_secret_jwt_key_2026_dev';
const BASE = '/api/v1/help-desk';
const HOST_A = 'helpdesk-a.test';
const HOST_B = 'helpdesk-b.test';

async function cleanupHelpDeskColleges(query: any) {
  const insts = await query("SELECT id FROM institution WHERE code IN ('test_hd_a', 'test_hd_b')");
  const ids = insts.rows.map((r: any) => r.id);
  if (ids.length === 0) return;
  const del = (sql: string) => query(sql, [ids]);

  await del('DELETE FROM audit_log WHERE institution_id = ANY($1)');
  await del('DELETE FROM support_ticket WHERE institution_id = ANY($1)');
  await del('DELETE FROM module_training_session WHERE institution_id = ANY($1)');
  await del('DELETE FROM helpdesk_coordinator WHERE institution_id = ANY($1)');
  await del('DELETE FROM referral WHERE institution_id = ANY($1)');
  await del('DELETE FROM module_setting WHERE institution_id = ANY($1)');
  await del('DELETE FROM import_job WHERE institution_id = ANY($1)');
  await del('DELETE FROM export_job WHERE institution_id = ANY($1)');
  await del('DELETE FROM document_template WHERE institution_id = ANY($1)');
  await del('DELETE FROM stored_file WHERE institution_id = ANY($1)');
  await del('DELETE FROM employee WHERE institution_id = ANY($1)');
  await del('DELETE FROM department WHERE institution_id = ANY($1)');
  await del('DELETE FROM academic_year WHERE institution_id = ANY($1)');
  await del('DELETE FROM institution_profile WHERE institution_id = ANY($1)');
  await del('DELETE FROM role_permission WHERE institution_id = ANY($1)');
  await del('DELETE FROM user_role WHERE user_id IN (SELECT id FROM app_user WHERE institution_id = ANY($1))');
  await del('DELETE FROM role WHERE institution_id = ANY($1)');
  await del('DELETE FROM app_user WHERE institution_id = ANY($1)');
  await del('DELETE FROM person WHERE institution_id = ANY($1)');
  await del('DELETE FROM tenant_module WHERE institution_id = ANY($1)');
  await del('DELETE FROM tenant_domain WHERE institution_id = ANY($1)');
  await del('DELETE FROM institution WHERE id = ANY($1)');
}

const FACULTY_HELPDESK_PERMS = [
  'help_desk.support_ticket.view',
  'help_desk.support_ticket.create',
  'help_desk.support_ticket.export',
  'help_desk.support_ticket.import',
  'help_desk.module_training_session.view',
  'help_desk.module_training_session.create',
  'help_desk.module_training_session.update',
  'help_desk.module_training_session.export',
  'help_desk.helpdesk_coordinator.view',
  'help_desk.referral.view',
  'help_desk.referral.create',
  'help_desk.referral.update',
  'help_desk.referral.export',
];

describe('Prompt 10: Help Desk Module Suite', () => {
  let app: INestApplication;

  let collegeAId: string;
  let collegeBId: string;

  let empCoord1Id: string; // Assigned ['library', 'notice_board'] in College A
  let empCoord2Id: string; // Assigned ['student_details'] in College A
  let empNonCoordId: string; // Not assigned as coordinator
  let empCoordBId: string; // Coordinator in College B

  let coord1UserId: string;
  let coord2UserId: string;
  let nonCoordUserId: string;

  let adminAToken: string;
  let coord1Token: string;
  let coord2Token: string;
  let nonCoordToken: string;
  let restrictedToken: string;
  let adminBToken: string;
  let coordBToken: string;
  let platformOperatorToken: string;

  const createdA: Record<string, string> = {};
  const createdB: Record<string, string> = {};

  const asA = (req: request.Test, token = adminAToken) =>
    req.set('Host', HOST_A).set('Authorization', `Bearer ${token}`);
  const asB = (req: request.Test, token = adminBToken) =>
    req.set('Host', HOST_B).set('Authorization', `Bearer ${token}`);

  beforeAll(async () => {
    const pwHash = await bcrypt.hash('Password@123', 10);
    let adminAUserId = '';
    let restrictedUserId = '';
    let adminBUserId = '';
    let coordBUserId = '';

    await withPlatformTransaction(async ({ query }) => {
      await cleanupHelpDeskColleges(query);

      // Register all Prompt 10 permissions
      const permEntries = [
        ['help_desk.support_ticket', 'view'],
        ['help_desk.support_ticket', 'create'],
        ['help_desk.support_ticket', 'update'],
        ['help_desk.support_ticket', 'delete'],
        ['help_desk.support_ticket', 'export'],
        ['help_desk.support_ticket', 'import'],
        ['help_desk.module_training_session', 'view'],
        ['help_desk.module_training_session', 'create'],
        ['help_desk.module_training_session', 'update'],
        ['help_desk.module_training_session', 'delete'],
        ['help_desk.module_training_session', 'export'],
        ['help_desk.module_training_session', 'import'],
        ['help_desk.helpdesk_coordinator', 'view'],
        ['help_desk.helpdesk_coordinator', 'create'],
        ['help_desk.helpdesk_coordinator', 'update'],
        ['help_desk.helpdesk_coordinator', 'delete'],
        ['help_desk.helpdesk_coordinator', 'export'],
        ['help_desk.helpdesk_coordinator', 'import'],
        ['help_desk.referral', 'view'],
        ['help_desk.referral', 'create'],
        ['help_desk.referral', 'update'],
        ['help_desk.referral', 'delete'],
        ['help_desk.referral', 'export'],
        ['help_desk.referral', 'import'],
        ['help_desk.settings', 'configure'],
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
         VALUES ('test_hd_a', 'Help Desk Test College A', 'autonomous_college', 'State Univ', 'active')
         RETURNING id`
      );
      collegeAId = aRes.rows[0].id.toString();
      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeAId,
        HOST_A,
      ]);
      await query(
        `INSERT INTO institution_profile (institution_id, short_name, institute_code) VALUES ($1, 'HDCA', 'AISHE-HD-A')`,
        [collegeAId]
      );
      await query(
        `INSERT INTO academic_year (institution_id, label, starts_on, ends_on, is_current)
         VALUES ($1, '2026-27', '2026-06-01', '2027-05-31', true)`,
        [collegeAId]
      );

      const d1 = await query(
        `INSERT INTO department (institution_id, code, name, kind)
         VALUES ($1, 'CSE', 'Computer Science', 'academic') RETURNING id`,
        [collegeAId]
      );
      const deptAId = d1.rows[0].id;

      // Admin A (intentionally NOT an employee/coordinator so we verify even Admin cannot bypass Business Rule 2!)
      const pAdmin = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Admin', 'HD-A', 'admin@hd-a.test') RETURNING id`,
        [collegeAId]
      );
      const uAdmin = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin@hd-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pAdmin.rows[0].id, pwHash]
      );
      adminAUserId = uAdmin.rows[0].id.toString();

      // Coordinator 1 Employee & User
      const pCoord1 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Kiran', 'LibraryCoord', 'coord1@hd-a.test') RETURNING id`,
        [collegeAId]
      );
      const eCoord1 = await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type, joined_on)
         VALUES ($1, $2, 'HD-EMP-01', $3, 'Chief Librarian', 'non_teaching', '2022-06-01') RETURNING id`,
        [collegeAId, pCoord1.rows[0].id, deptAId]
      );
      empCoord1Id = eCoord1.rows[0].id.toString();
      const uCoord1 = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'coord1@hd-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pCoord1.rows[0].id, pwHash]
      );
      coord1UserId = uCoord1.rows[0].id.toString();

      // Coordinator 2 Employee & User
      const pCoord2 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Nandini', 'StudentCoord', 'coord2@hd-a.test') RETURNING id`,
        [collegeAId]
      );
      const eCoord2 = await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type, joined_on)
         VALUES ($1, $2, 'HD-EMP-02', $3, 'Associate Professor', 'teaching', '2021-06-01') RETURNING id`,
        [collegeAId, pCoord2.rows[0].id, deptAId]
      );
      empCoord2Id = eCoord2.rows[0].id.toString();
      const uCoord2 = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'coord2@hd-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pCoord2.rows[0].id, pwHash]
      );
      coord2UserId = uCoord2.rows[0].id.toString();

      // Non-Coordinator Faculty Employee & User (has permissions, NOT in helpdesk_coordinator)
      const pNonCoord = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Suresh', 'RegularFaculty', 'noncoord@hd-a.test') RETURNING id`,
        [collegeAId]
      );
      const eNonCoord = await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type, joined_on)
         VALUES ($1, $2, 'HD-EMP-03', $3, 'Assistant Professor', 'teaching', '2023-06-01') RETURNING id`,
        [collegeAId, pNonCoord.rows[0].id, deptAId]
      );
      empNonCoordId = eNonCoord.rows[0].id.toString();
      const uNonCoord = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'noncoord@hd-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pNonCoord.rows[0].id, pwHash]
      );
      nonCoordUserId = uNonCoord.rows[0].id.toString();

      // Restricted User (no help_desk permissions)
      const pRest = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Visitor', 'NoAccess', 'visitor@hd-a.test') RETURNING id`,
        [collegeAId]
      );
      const uRest = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'visitor@hd-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pRest.rows[0].id, pwHash]
      );
      restrictedUserId = uRest.rows[0].id.toString();

      // ----------------- COLLEGE B -----------------
      const bRes = await query(
        `INSERT INTO institution (code, name, type, affiliation, status)
         VALUES ('test_hd_b', 'Help Desk Test College B', 'affiliated_college', 'Central Univ', 'active')
         RETURNING id`
      );
      collegeBId = bRes.rows[0].id.toString();
      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeBId,
        HOST_B,
      ]);
      await query(
        `INSERT INTO institution_profile (institution_id, short_name, institute_code) VALUES ($1, 'HDCB', 'AISHE-HD-B')`,
        [collegeBId]
      );

      const pAdminB = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Admin', 'HD-B', 'admin@hd-b.test') RETURNING id`,
        [collegeBId]
      );
      const uAdminB = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin@hd-b.test', $3, 'active') RETURNING id`,
        [collegeBId, pAdminB.rows[0].id, pwHash]
      );
      adminBUserId = uAdminB.rows[0].id.toString();

      const dB = await query(
        `INSERT INTO department (institution_id, code, name, kind)
         VALUES ($1, 'COM', 'Commerce', 'academic') RETURNING id`,
        [collegeBId]
      );
      const pCoordB = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Meera', 'CoordB', 'coord@hd-b.test') RETURNING id`,
        [collegeBId]
      );
      const eCoordB = await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type, joined_on)
         VALUES ($1, $2, 'HDB-EMP-01', $3, 'Lecturer', 'teaching', '2022-06-01') RETURNING id`,
        [collegeBId, pCoordB.rows[0].id, dB.rows[0].id]
      );
      empCoordBId = eCoordB.rows[0].id.toString();
      const uCoordB = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'coord@hd-b.test', $3, 'active') RETURNING id`,
        [collegeBId, pCoordB.rows[0].id, pwHash]
      );
      coordBUserId = uCoordB.rows[0].id.toString();
    });

    const signToken = (payload: Record<string, any>) =>
      jwt.sign({ ...payload, issuedAtMs: Date.now() }, JWT_SECRET, { expiresIn: '2h' });

    adminAToken = signToken({
      userId: adminAUserId,
      institutionId: collegeAId,
      roles: ['College admin'],
      permissions: ['*'],
    });
    coord1Token = signToken({
      userId: coord1UserId,
      institutionId: collegeAId,
      roles: ['Faculty Member'],
      permissions: FACULTY_HELPDESK_PERMS,
    });
    coord2Token = signToken({
      userId: coord2UserId,
      institutionId: collegeAId,
      roles: ['Faculty Member'],
      permissions: FACULTY_HELPDESK_PERMS,
    });
    nonCoordToken = signToken({
      userId: nonCoordUserId,
      institutionId: collegeAId,
      roles: ['Faculty Member'],
      permissions: FACULTY_HELPDESK_PERMS,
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
    coordBToken = signToken({
      userId: coordBUserId,
      institutionId: collegeBId,
      roles: ['Faculty Member'],
      permissions: FACULTY_HELPDESK_PERMS,
    });
    platformOperatorToken = signToken({
      operatorId: '1',
      email: 'ops@campus-erp.platform',
      isPlatformOperator: true,
      roles: ['platform_operator'],
      permissions: ['*'],
    });

    app = await NestFactory.create(AppModule, { logger: false });
    app.setGlobalPrefix('api/v1');
    app.use(cookieParser());
    await app.init();
  });

  afterAll(async () => {
    if (app) await app.close();
    await withPlatformTransaction(async ({ query }) => {
      await cleanupHelpDeskColleges(query);
    });
    await closePools();
  });

  // =========================================================================
  // 1. GRANULAR ROLE PERMISSIONS TEST
  // =========================================================================

  it('1. Enforces granular role permissions (allowed roles succeed, unauthorized roles receive 403)', async () => {
    const deniedDash = await asA(request(app.getHttpServer()).get(`${BASE}/dashboard`), restrictedToken);
    expect(deniedDash.status).toBe(403);

    const deniedTickets = await asA(request(app.getHttpServer()).get(`${BASE}/tickets`), restrictedToken);
    expect(deniedTickets.status).toBe(403);

    const deniedCoordAdd = await asA(request(app.getHttpServer()).post(`${BASE}/coordinators`), coord1Token).send({
      employee_id: empCoord1Id,
      modules: ['library'],
    });
    expect(deniedCoordAdd.status).toBe(403);

    const deniedSettings = await asA(
      request(app.getHttpServer()).put(`${BASE}/settings/library-scan-out`),
      coord1Token
    ).send({ enabled: true, scan_out_time: '20:00' });
    expect(deniedSettings.status).toBe(403);

    const okDash = await asA(request(app.getHttpServer()).get(`${BASE}/dashboard`), coord1Token);
    expect(okDash.status).toBe(200);
    expect(okDash.body.kpis.total_tickets).toBe(0);
  });

  // =========================================================================
  // 2. BUSINESS RULE 2: CO-ORDINATORS ARE THE ONLY USERS WHO CAN RAISE TICKETS FOR THEIR MODULES
  // =========================================================================

  it('2. Business Rule 2: Co-ordinators are the only users who can raise tickets for their modules', async () => {
    // 2a. Non-coordinator faculty (has help_desk.support_ticket.create permission!) is denied 403 NOT_MODULE_COORDINATOR
    const nonCoordAttempt = await asA(request(app.getHttpServer()).post(`${BASE}/tickets`), nonCoordToken).send({
      module: 'library',
      kind: 'issue',
      subject: 'Attempt by non-coordinator faculty',
      body: 'Should be rejected because caller is not in helpdesk_coordinator',
    });
    expect(nonCoordAttempt.status).toBe(403);
    expect(nonCoordAttempt.body.code).toBe('NOT_MODULE_COORDINATOR');

    // 2b. Even College Admin (not registered as a coordinator) cannot raise a module ticket directly
    const adminUnassignedAttempt = await asA(request(app.getHttpServer()).post(`${BASE}/tickets`), adminAToken).send({
      module: 'library',
      kind: 'question',
      subject: 'Attempt by unassigned admin',
      body: 'Co-ordinators are the only users who can raise tickets for their modules',
    });
    expect(adminUnassignedAttempt.status).toBe(403);
    expect(adminUnassignedAttempt.body.code).toBe('NOT_MODULE_COORDINATOR');

    // 2c. Admin assigns Coordinator 1 -> ['library', 'notice_board'] and Coordinator 2 -> ['student_details']
    const assign1 = await asA(request(app.getHttpServer()).post(`${BASE}/coordinators`)).send({
      employee_id: empCoord1Id,
      modules: ['library', 'notice_board'],
    });
    expect(assign1.status).toBe(201);
    expect(assign1.body.modules).toEqual(['library', 'notice_board']);

    const assign2 = await asA(request(app.getHttpServer()).post(`${BASE}/coordinators`)).send({
      employee_id: empCoord2Id,
      modules: ['student_details'],
    });
    expect(assign2.status).toBe(201);

    // 2d. Coordinator 1 raises a ticket for 'library' -> succeeds (201) and binds coordinator_id
    const c1LibTicket = await asA(request(app.getHttpServer()).post(`${BASE}/tickets`), coord1Token).send({
      module: 'library',
      kind: 'issue',
      subject: 'Central Library RFID Gate Evening Scan-Out Issue',
      body: 'Evening visitors after 20:00 IST remain checked in.',
    });
    expect(c1LibTicket.status).toBe(201);
    expect(String(c1LibTicket.body.coordinator_id)).toBe(empCoord1Id);
    expect(c1LibTicket.body.status).toBe('open');
    createdA.libTicketId = String(c1LibTicket.body.id);

    // 2e. Coordinator 1 attempts to raise a ticket for 'student_details' (Coordinator 2's module!) -> 403 NOT_MODULE_COORDINATOR
    const c1WrongMod = await asA(request(app.getHttpServer()).post(`${BASE}/tickets`), coord1Token).send({
      module: 'student_details',
      kind: 'question',
      subject: 'Cross-module attempt by Coordinator 1',
      body: 'Coordinator 1 is not assigned to student_details.',
    });
    expect(c1WrongMod.status).toBe(403);
    expect(c1WrongMod.body.code).toBe('NOT_MODULE_COORDINATOR');

    // 2f. Coordinator 2 raises a ticket for 'student_details' -> succeeds (201)
    const c2StudTicket = await asA(request(app.getHttpServer()).post(`${BASE}/tickets`), coord2Token).send({
      module: 'student_details',
      kind: 'enhancement',
      subject: 'Add Blood Group Filter to Practical Subgroup Sheet',
      body: 'Helpful during clinical lab allocations.',
    });
    expect(c2StudTicket.status).toBe(201);
    expect(String(c2StudTicket.body.coordinator_id)).toBe(empCoord2Id);
    createdA.studTicketId = String(c2StudTicket.body.id);

    // 2g. Deleting Coordinator 2 revokes their ticket-raising right; re-adding restores it
    const delC2 = await asA(request(app.getHttpServer()).delete(`${BASE}/coordinators/${empCoord2Id}`));
    expect(delC2.status).toBe(200);

    const c2AfterDel = await asA(request(app.getHttpServer()).post(`${BASE}/tickets`), coord2Token).send({
      module: 'student_details',
      subject: 'Should fail after removal',
      body: 'Removed coordinator cannot raise tickets',
    });
    expect(c2AfterDel.status).toBe(403);
    expect(c2AfterDel.body.code).toBe('NOT_MODULE_COORDINATOR');

    await asA(request(app.getHttpServer()).post(`${BASE}/coordinators`)).send({
      employee_id: empCoord2Id,
      modules: ['student_details'],
    });
  });

  // =========================================================================
  // 3. BUSINESS RULE 1: TICKETS VISIBLE TO THAT COLLEGE AND PLATFORM CONSOLE
  // =========================================================================

  it('3. Business Rule 1: Tickets raised by a college are visible to that college and the platform console (and hidden from other colleges)', async () => {
    // Assign coordinator in College B and raise a College B ticket
    const assignB = await asB(request(app.getHttpServer()).post(`${BASE}/coordinators`)).send({
      employee_id: empCoordBId,
      modules: ['notice_board'],
    });
    expect(assignB.status).toBe(201);

    const bTicket = await asB(request(app.getHttpServer()).post(`${BASE}/tickets`), coordBToken).send({
      module: 'notice_board',
      kind: 'question',
      subject: 'College B Notice Digest Schedule Query',
      body: 'Checking daily digest time for affiliated college.',
    });
    expect(bTicket.status).toBe(201);
    createdB.ticketId = String(bTicket.body.id);

    // College A sees ONLY College A's 2 tickets (and logbook scope=my_raised filters to Coordinator 1's 1 ticket)
    const aList = await asA(request(app.getHttpServer()).get(`${BASE}/tickets`));
    expect(aList.status).toBe(200);
    expect(aList.body.total).toBe(2);
    expect(aList.body.data.map((t: any) => String(t.id))).not.toContain(createdB.ticketId);

    const c1Logbook = await asA(request(app.getHttpServer()).get(`${BASE}/logbook?scope=my_raised`), coord1Token);
    expect(c1Logbook.status).toBe(200);
    expect(c1Logbook.body.total).toBe(1);
    expect(String(c1Logbook.body.data[0].id)).toBe(createdA.libTicketId);

    // College A Admin CANNOT open Platform Console cross-college support-tickets -> 403 PLATFORM_OPERATOR_REQUIRED
    const collegeAdminPlatformDenied = await asA(
      request(app.getHttpServer()).get('/api/v1/platform/support-tickets'),
      adminAToken
    );
    expect(collegeAdminPlatformDenied.status).toBe(403);
    expect(collegeAdminPlatformDenied.body.code).toBe('PLATFORM_OPERATOR_REQUIRED');

    // Platform Operator Console (app_platform BYPASSRLS) sees BOTH College A's tickets AND College B's ticket!
    const platformList = await request(app.getHttpServer())
      .get('/api/v1/platform/support-tickets')
      .set('Host', HOST_A)
      .set('Authorization', `Bearer ${platformOperatorToken}`);
    expect(platformList.status).toBe(200);
    const platformTicketIds = platformList.body.data.map((t: any) => String(t.id));
    expect(platformTicketIds).toContain(createdA.libTicketId);
    expect(platformTicketIds).toContain(createdA.studTicketId);
    expect(platformTicketIds).toContain(createdB.ticketId);

    // Platform Operator resolves College A's Library ticket -> visible immediately as 'resolved' in College A!
    const platformResolve = await request(app.getHttpServer())
      .patch(`/api/v1/platform/support-tickets/${createdA.libTicketId}/status`)
      .set('Host', HOST_A)
      .set('Authorization', `Bearer ${platformOperatorToken}`)
      .send({ status: 'resolved' });
    expect(platformResolve.status).toBe(200);
    expect(platformResolve.body.status).toBe('resolved');
    expect(platformResolve.body.resolved_at).toBeTruthy();

    const collegeACheck = await asA(request(app.getHttpServer()).get(`${BASE}/tickets/${createdA.libTicketId}`));
    expect(collegeACheck.status).toBe(200);
    expect(collegeACheck.body.status).toBe('resolved');
    expect(collegeACheck.body.resolved_at_ist).toBeTruthy();
  });

  // =========================================================================
  // 4. MODULE TRAINING, CANCEL DEMO, REWARDS, LIBRARY SCAN-OUT, ONBOARDING & CERTIFICATION
  // =========================================================================

  it('4. Manages Module Training (Schedule, Update, Cancel Demo), Earn Rewards, Library Auto Scan-Out, Onboarding & Certifications', async () => {
    // Schedule 2 trainings / demos
    const tr1 = await asA(request(app.getHttpServer()).post(`${BASE}/trainings`), coord1Token).send({
      module_code: 'library',
      scheduled_at: '2027-01-18T10:30:00.000Z',
      mode: 'online',
      meeting_link: 'https://meet.campus-erp.in/library-training',
      attendee_user_ids: [coord1UserId, nonCoordUserId],
    });
    expect(tr1.status).toBe(201);
    expect(tr1.body.status).toBe('scheduled');
    createdA.training1Id = String(tr1.body.id);

    const tr2 = await asA(request(app.getHttpServer()).post(`${BASE}/trainings`), coord2Token).send({
      module_code: 'student_details',
      scheduled_at: '2027-01-25T14:00:00.000Z',
      mode: 'hybrid',
      meeting_link: 'https://meet.campus-erp.in/student-demo',
    });
    expect(tr2.status).toBe(201);
    createdA.training2Id = String(tr2.body.id);

    // Update Training 1 -> mark 'done'
    const updTr1 = await asA(request(app.getHttpServer()).put(`${BASE}/trainings/${createdA.training1Id}`)).send({
      status: 'done',
      meeting_link: 'https://meet.campus-erp.in/library-training-recording',
    });
    expect(updTr1.status).toBe(200);
    expect(updTr1.body.status).toBe('done');

    // Cancel Demo on Training 2
    const cancelTr2 = await asA(
      request(app.getHttpServer()).post(`${BASE}/trainings/${createdA.training2Id}/cancel`),
      coord2Token
    );
    expect(cancelTr2.status).toBe(201);
    expect(cancelTr2.body.status).toBe('cancelled');

    // Certifications automatically issued for completed Training 1 attendees (2 attendees)
    const certs = await asA(request(app.getHttpServer()).get(`${BASE}/certifications`));
    expect(certs.status).toBe(200);
    expect(certs.body.summary.total_certificates_issued).toBe(2);
    expect(certs.body.summary.certified_coordinators_count).toBe(1);

    // Library Module – Automatic Scan-Out Time Configuration
    const libSave = await asA(request(app.getHttpServer()).put(`${BASE}/settings/library-scan-out`)).send({
      enabled: true,
      scan_out_time: '20:30',
      grace_minutes: 20,
      notify_members: true,
      weekend_scan_out_time: '18:30',
    });
    expect(libSave.status).toBe(200);
    expect(libSave.body.setting.scan_out_time).toBe('20:30');

    // Onboarding matrix & stage update
    const onbBefore = await asA(request(app.getHttpServer()).get(`${BASE}/onboarding`));
    expect(onbBefore.status).toBe(200);
    expect(onbBefore.body.rows.length).toBeGreaterThan(0);

    const onbUpd = await asA(request(app.getHttpServer()).put(`${BASE}/onboarding/help_desk`)).send({
      stage: 'completed',
      data_migrated: true,
      notes: 'All module co-ordinators onboarded',
    });
    expect(onbUpd.status).toBe(200);
    const hdRow = onbUpd.body.rows.find((r: any) => r.module_code === 'help_desk');
    expect(hdRow.stage).toBe('completed');

    // Earn Rewards: submit referral + edit institute reference details
    const refCreate = await asA(request(app.getHttpServer()).post(`${BASE}/referrals`), coord1Token).send({
      referred_name: 'Vidya Vikas Autonomous Engineering College',
      contact_name: 'Dr. Anand Kulkarni',
      contact_phone: '+91-9845099887',
      contact_email: 'principal@vidyavikas.edu.in',
    });
    expect(refCreate.status).toBe(201);
    expect(refCreate.body.reward_points).toBe(50);
    createdA.referralId = String(refCreate.body.id);

    const refEdit = await asA(
      request(app.getHttpServer()).put(`${BASE}/referrals/${createdA.referralId}`),
      adminAToken
    ).send({
      contact_name: 'Dr. Anand S. Kulkarni (Principal)',
      status: 'converted',
    });
    expect(refEdit.status).toBe(200);
    expect(refEdit.body.contact_name).toBe('Dr. Anand S. Kulkarni (Principal)');
    expect(refEdit.body.reward_points).toBe(500);

    // Recent Updates & Dashboard KPIs reflect everything
    const dash = await asA(request(app.getHttpServer()).get(`${BASE}/dashboard`), coord1Token);
    expect(dash.status).toBe(200);
    expect(dash.body.moduleOverview.myCoordinatorProfile.isCoordinator).toBe(true);
    expect(dash.body.kpis.total_reward_points).toBe(500);

    const recentDemos = await asA(
      request(app.getHttpServer()).get(`${BASE}/recent-updates?category=demos`),
      coord1Token
    );
    expect(recentDemos.status).toBe(200);
    expect(recentDemos.body.total).toBe(2);
  });

  // =========================================================================
  // 5. CSV IMPORT TEMPLATES/ERRORS/ROUND-TRIPS, FILTERED EXPORTS & WORKER PDF
  // =========================================================================

  it('5. Supports CSV import template, validation errors, round-trips, filtered exports, editable templates & worker PDF rendering', async () => {
    // Ticket CSV template + import with 1 valid row (library, coordinated by coord1Token) and 2 invalid rows
    const tmplCsv = await asA(request(app.getHttpServer()).get(`${BASE}/tickets/import/template`), coord1Token);
    expect(tmplCsv.status).toBe(200);
    expect(tmplCsv.text).toContain('module,kind,subject,body');

    const ticketCsv = [
      'module,kind,subject,body',
      'library,question,Imported Library Barcode Scanner Query,Checking USB scanner compatibility with circulation desk.',
      'student_details,issue,Unauthorized Module Row,Should fail because coord1 does not coordinate student_details.',
      ',issue,Missing Module Row,Should fail because module is blank.',
    ].join('\n');

    const impRes = await asA(request(app.getHttpServer()).post(`${BASE}/tickets/import`), coord1Token).send({
      csvContent: ticketCsv,
    });
    expect(impRes.status).toBe(201);
    expect(impRes.body.totalRows).toBe(3);
    expect(impRes.body.okRows).toBe(1);
    expect(impRes.body.errorRows).toBe(2);

    const errCsv = await asA(request(app.getHttpServer()).get(`${BASE}/imports/${impRes.body.jobId}/errors`));
    expect(errCsv.status).toBe(200);
    expect(errCsv.text).toContain('module is required');

    // Filtered ticket export matches search filter
    const expTickets = await asA(
      request(app.getHttpServer()).get(`${BASE}/tickets/export?search=Barcode`),
      coord1Token
    );
    expect(expTickets.status).toBe(200);
    expect(expTickets.body.rowCount).toBe(1);
    expect(expTickets.body.csv).toContain('Imported Library Barcode Scanner Query');

    // Referral CSV import round-trip & filtered export
    const refImp = await asA(request(app.getHttpServer()).post(`${BASE}/referrals/import`), coord1Token).send({
      csvContent: [
        'referred_name,contact_name,contact_phone,contact_email',
        'Konkan Institute of Science,Dr. Pai,+91-9900112233,info@konkan-sci.edu.in',
        'Invalid Email College,Dr. Test,+91-9900000000,not-an-email',
      ].join('\n'),
    });
    expect(refImp.status).toBe(201);
    expect(refImp.body.okRows).toBe(1);
    expect(refImp.body.errorRows).toBe(1);

    const expRefs = await asA(
      request(app.getHttpServer()).get(`${BASE}/referrals/export?status=converted`),
      coord1Token
    );
    expect(expRefs.status).toBe(200);
    expect(expRefs.body.rowCount).toBe(1);
    expect(expRefs.body.csv).toContain('Vidya Vikas Autonomous Engineering College');

    // Editable document_template + Worker PDF rendering for both Logbook & Certificate
    const tmpls = await asA(request(app.getHttpServer()).get(`${BASE}/templates`));
    expect(tmpls.status).toBe(200);
    const logbookTmpl = tmpls.body.data.find((t: any) => t.kind === 'other');
    const certTmpl = tmpls.body.data.find((t: any) => t.kind === 'certificate');
    expect(logbookTmpl).toBeDefined();
    expect(certTmpl).toBeDefined();

    const updTmpl = await asA(request(app.getHttpServer()).put(`${BASE}/templates/${logbookTmpl.id}`)).send({
      name: 'Custom Help Desk Audit Logbook v2',
      header_html: '<header><h1>{{institute_name}} — Verified Help Desk Register</h1></header>',
    });
    expect(updTmpl.status).toBe(200);

    const logbookPdf = await asA(request(app.getHttpServer()).post(`${BASE}/print`)).send({
      report_code: 'logbook',
    });
    expect(logbookPdf.status).toBe(201);
    expect(logbookPdf.body.renderedHtml).toContain('Verified Help Desk Register');
    expect(Buffer.from(logbookPdf.body.pdfBase64, 'base64').toString('utf8')).toContain('%PDF-1.4');

    const certPdf = await asA(request(app.getHttpServer()).post(`${BASE}/print`)).send({
      report_code: 'certificate',
      training_session_id: createdA.training1Id,
      user_id: coord1UserId,
    });
    expect(certPdf.status).toBe(201);
    expect(certPdf.body.renderedHtml).toContain('Certificate of Module Proficiency');

    const workerRes = await renderDocumentTemplateToPdf({
      institutionId: collegeAId,
      exportJobId: certPdf.body.jobId,
      templateId: String(certTmpl.id),
      renderedHtml: certPdf.body.renderedHtml,
    });
    expect(workerRes.status).toBe('done');
  });

  // =========================================================================
  // 6. TWO-COLLEGE RLS ISOLATION & AUDIT LOG VERIFICATION
  // =========================================================================

  it('6. Enforces strict two-college RLS isolation across support_ticket, module_training_session, helpdesk_coordinator & referral, and writes audit_log', async () => {
    // College B sees only its 1 ticket, 1 coordinator, 0 trainings, 0 referrals, and default 20:00 scan-out time
    const bDash = await asB(request(app.getHttpServer()).get(`${BASE}/dashboard`));
    expect(bDash.status).toBe(200);
    expect(bDash.body.kpis.total_tickets).toBe(1);
    expect(bDash.body.kpis.total_trainings).toBe(0);
    expect(bDash.body.kpis.total_referrals).toBe(0);
    expect(bDash.body.moduleOverview.libraryAutoScanOut.scan_out_time).toBe('20:00');

    // Direct ID access from College B to College A's resources returns 404
    const bTicketA = await asB(request(app.getHttpServer()).get(`${BASE}/tickets/${createdA.libTicketId}`));
    expect(bTicketA.status).toBe(404);

    const bTrainingA = await asB(request(app.getHttpServer()).get(`${BASE}/trainings/${createdA.training1Id}`));
    expect(bTrainingA.status).toBe(404);

    const bCoordA = await asB(request(app.getHttpServer()).get(`${BASE}/coordinators/${empCoord1Id}`));
    expect(bCoordA.status).toBe(404);

    const bRefA = await asB(request(app.getHttpServer()).get(`${BASE}/referrals/${createdA.referralId}`));
    expect(bRefA.status).toBe(404);

    // Cross-tenant JWT rejected
    const crossJwt = await request(app.getHttpServer())
      .get(`${BASE}/tickets`)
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
