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

async function cleanupWorkspaceTestColleges(query: any) {
  await query("DELETE FROM platform_announcement WHERE title LIKE '[WS-TEST]%'");
  const insts = await query("SELECT id FROM institution WHERE code IN ('test_ws_a', 'test_ws_b')");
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
    await query('DELETE FROM workflow_instance WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM workflow_definition WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM import_job WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM export_job WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM document_template WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM module_setting WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM notification WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM recognition_post WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM bookmark WHERE institution_id = ANY($1)', [ids]);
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

describe('Prompt 04: Workspace Module Suite', () => {
  let app: INestApplication;

  let collegeAId: string;
  let collegeBId: string;

  let adminAUserId: string;
  let facultyAUserId: string;
  let facultyAPersonId: string;
  let studentAUserId: string;
  let studentAPersonId: string;
  let restrictedAUserId: string;

  let adminBUserId: string;
  let facultyBPersonId: string;

  let platformOperatorToken: string;
  let adminAToken: string;
  let facultyAToken: string;
  let studentAToken: string;
  let restrictedAToken: string;
  let adminBToken: string;

  let createdAnnouncementId: string;

  beforeAll(async () => {
    await withPlatformTransaction(async ({ query }) => {
      await cleanupWorkspaceTestColleges(query);

      // College A (Autonomous)
      const aRes = await query(`
        INSERT INTO institution (code, name, type, affiliation, status)
        VALUES ('test_ws_a', 'Workspace Test College A', 'autonomous_college', 'State Tech Univ', 'active')
        RETURNING id
      `);
      collegeAId = aRes.rows[0].id.toString();

      await query(
        `INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, 'ws-a.test', true)`,
        [collegeAId]
      );
      await query(
        `INSERT INTO institution_profile (institution_id, short_name, institute_code) VALUES ($1, 'WTCA', 'AISHE-WS-A')`,
        [collegeAId]
      );

      const deptARes = await query(
        `INSERT INTO department (institution_id, code, name, kind, is_active)
         VALUES ($1, 'CSE', 'Computer Science', 'academic', true) RETURNING id`,
        [collegeAId]
      );
      const deptAId = deptARes.rows[0].id;

      // Admin A
      const pAdminA = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Admin', 'WS-A', 'admin@ws-a.test') RETURNING id`,
        [collegeAId]
      );
      const uAdminA = await query(
        `INSERT INTO app_user (institution_id, person_id, username, status)
         VALUES ($1, $2, 'admin@ws-a.test', 'active') RETURNING id`,
        [collegeAId, pAdminA.rows[0].id]
      );
      adminAUserId = uAdminA.rows[0].id.toString();

      // Faculty A (birthday today + 5 year work anniversary today!)
      const pFacA = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email, date_of_birth)
         VALUES ($1, 'Kavita', 'Iyer', 'faculty1@ws-a.test', ((now() AT TIME ZONE 'Asia/Kolkata')::date - interval '34 years')::date)
         RETURNING id`,
        [collegeAId]
      );
      facultyAPersonId = pFacA.rows[0].id.toString();
      await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type, joined_on)
         VALUES ($1, $2, 'EMP-WSA-101', $3, 'Associate Professor', 'teaching', ((now() AT TIME ZONE 'Asia/Kolkata')::date - interval '5 years')::date)`,
        [collegeAId, facultyAPersonId, deptAId]
      );
      const uFacA = await query(
        `INSERT INTO app_user (institution_id, person_id, username, status)
         VALUES ($1, $2, 'faculty1@ws-a.test', 'active') RETURNING id`,
        [collegeAId, facultyAPersonId]
      );
      facultyAUserId = uFacA.rows[0].id.toString();

      // Assign Faculty Role in DB for compliance probe verification
      const rAdminA = await query(
        `INSERT INTO role (institution_id, code, name) VALUES ($1, 'college_admin', 'College admin') RETURNING id`,
        [collegeAId]
      );
      await query(
        `INSERT INTO user_role (institution_id, user_id, role_id, scope_type) VALUES ($1, $2, $3, 'institution')`,
        [collegeAId, adminAUserId, rAdminA.rows[0].id]
      );

      const rFacA = await query(
        `INSERT INTO role (institution_id, code, name) VALUES ($1, 'faculty', 'Faculty Member') RETURNING id`,
        [collegeAId]
      );
      const facPermIds = await query(
        `SELECT id FROM permission WHERE code IN (
           'workspace.platform_announcement.view',
           'workspace.bookmark.view',
           'workspace.bookmark.create',
           'workspace.bookmark.update',
           'workspace.bookmark.delete',
           'workspace.recognition_post.view'
         )`
      );
      for (const fp of facPermIds.rows) {
        await query(
          `INSERT INTO role_permission (institution_id, role_id, permission_id) VALUES ($1, $2, $3)`,
          [collegeAId, rFacA.rows[0].id, fp.id]
        );
      }
      await query(
        `INSERT INTO user_role (institution_id, user_id, role_id, scope_type, scope_id)
         VALUES ($1, $2, $3, 'department', $4)`,
        [collegeAId, facultyAUserId, rFacA.rows[0].id, deptAId]
      );

      // Student A (birthday today!)
      const pStudA = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email, date_of_birth)
         VALUES ($1, 'Rohan', 'Deshmukh', 'student1@ws-a.test', ((now() AT TIME ZONE 'Asia/Kolkata')::date - interval '20 years')::date)
         RETURNING id`,
        [collegeAId]
      );
      studentAPersonId = pStudA.rows[0].id.toString();
      await query(
        `INSERT INTO student (institution_id, person_id, admission_no, category, status)
         VALUES ($1, $2, 'ADM-WSA-001', 'general', 'active')`,
        [collegeAId, studentAPersonId]
      );
      const uStudA = await query(
        `INSERT INTO app_user (institution_id, person_id, username, status)
         VALUES ($1, $2, 'student1@ws-a.test', 'active') RETURNING id`,
        [collegeAId, studentAPersonId]
      );
      studentAUserId = uStudA.rows[0].id.toString();

      // Restricted User A (zero workspace permissions)
      const pRestA = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Guest', 'Auditor', 'guest@ws-a.test') RETURNING id`,
        [collegeAId]
      );
      const uRestA = await query(
        `INSERT INTO app_user (institution_id, person_id, username, status)
         VALUES ($1, $2, 'guest@ws-a.test', 'active') RETURNING id`,
        [collegeAId, pRestA.rows[0].id]
      );
      restrictedAUserId = uRestA.rows[0].id.toString();

      // College B (Affiliated)
      const bRes = await query(`
        INSERT INTO institution (code, name, type, affiliation, status)
        VALUES ('test_ws_b', 'Workspace Test College B', 'affiliated_college', 'Central Univ', 'active')
        RETURNING id
      `);
      collegeBId = bRes.rows[0].id.toString();

      await query(
        `INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, 'ws-b.test', true)`,
        [collegeBId]
      );

      const pAdminB = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Admin', 'WS-B', 'admin@ws-b.test') RETURNING id`,
        [collegeBId]
      );
      const uAdminB = await query(
        `INSERT INTO app_user (institution_id, person_id, username, status)
         VALUES ($1, $2, 'admin@ws-b.test', 'active') RETURNING id`,
        [collegeBId, pAdminB.rows[0].id]
      );
      adminBUserId = uAdminB.rows[0].id.toString();

      const pFacB = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Meera', 'Nair', 'faculty1@ws-b.test') RETURNING id`,
        [collegeBId]
      );
      facultyBPersonId = pFacB.rows[0].id.toString();
      await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, designation, staff_type, joined_on)
         VALUES ($1, $2, 'EMP-WSB-101', 'Assistant Professor', 'teaching', CURRENT_DATE - interval '2 years')`,
        [collegeBId, facultyBPersonId]
      );
    });

    platformOperatorToken = jwt.sign(
      {
        userId: '999999',
        email: 'operator@platform.local',
        displayName: 'Platform Superadmin',
        isPlatformOperator: true,
        roles: ['owner'],
        permissions: ['*'],
        issuedAtMs: Date.now(),
      },
      JWT_SECRET,
      { expiresIn: '2h' }
    );

    adminAToken = jwt.sign(
      {
        userId: adminAUserId,
        institutionId: collegeAId,
        email: 'admin@ws-a.test',
        displayName: 'Admin WS-A',
        roles: ['College admin'],
        permissions: ['*'],
        issuedAtMs: Date.now(),
      },
      JWT_SECRET,
      { expiresIn: '2h' }
    );

    facultyAToken = jwt.sign(
      {
        userId: facultyAUserId,
        institutionId: collegeAId,
        email: 'faculty1@ws-a.test',
        displayName: 'Kavita Iyer',
        roles: ['Faculty Member'],
        permissions: [
          'workspace.platform_announcement.view',
          'workspace.bookmark.view',
          'workspace.bookmark.create',
          'workspace.bookmark.update',
          'workspace.bookmark.delete',
          'workspace.recognition_post.view',
        ],
        issuedAtMs: Date.now(),
      },
      JWT_SECRET,
      { expiresIn: '2h' }
    );

    studentAToken = jwt.sign(
      {
        userId: studentAUserId,
        institutionId: collegeAId,
        email: 'student1@ws-a.test',
        displayName: 'Rohan Deshmukh',
        roles: ['Student'],
        permissions: [
          'workspace.platform_announcement.view',
          'workspace.bookmark.view',
          'workspace.bookmark.create',
          'workspace.bookmark.update',
          'workspace.bookmark.delete',
          'workspace.recognition_post.view',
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
        email: 'guest@ws-a.test',
        displayName: 'Guest Auditor',
        roles: ['Auditor'],
        permissions: ['institute_settings.institution_profile.view'],
        issuedAtMs: Date.now(),
      },
      JWT_SECRET,
      { expiresIn: '2h' }
    );

    adminBToken = jwt.sign(
      {
        userId: adminBUserId,
        institutionId: collegeBId,
        email: 'admin@ws-b.test',
        displayName: 'Admin WS-B',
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
      await cleanupWorkspaceTestColleges(query);
    });
    await closePools();
  });

  // =========================================================================
  // 1. BUSINESS RULE 1: PLATFORM ANNOUNCEMENTS READ-ONLY FOR COLLEGES
  // =========================================================================

  describe('1. Business Rule 1 & Clickable Latest Announcements', () => {
    it('allows Platform Operator to publish a clickable announcement and blocks unsafe javascript: links', async () => {
      const unsafeRes = await request(app.getHttpServer())
        .post('/api/v1/workspace/announcements')
        .set('Host', 'ws-a.test')
        .set('Authorization', `Bearer ${platformOperatorToken}`)
        .send({
          title: '[WS-TEST] Malicious Link',
          link: 'javascript:alert(1)',
        });
      expect(unsafeRes.status).toBe(400);
      expect(unsafeRes.body.code).toBe('UNSAFE_TARGET_URL');

      const createRes = await request(app.getHttpServer())
        .post('/api/v1/workspace/announcements')
        .set('Host', 'ws-a.test')
        .set('Authorization', `Bearer ${platformOperatorToken}`)
        .send({
          title: '[WS-TEST] NIRF 2027 Submission Portal Open',
          body: 'Click to verify institutional parameters before submission.',
          link: '/institute-settings',
          audience: ['admin', 'faculty'],
        });
      expect(createRes.status).toBe(201);
      expect(createRes.body.link).toBe('/institute-settings');
      createdAnnouncementId = createRes.body.id;
    });

    it('rejects College Admin and Faculty attempts to create, update, or delete announcements (403 PLATFORM_ANNOUNCEMENT_READ_ONLY)', async () => {
      const postRes = await request(app.getHttpServer())
        .post('/api/v1/workspace/announcements')
        .set('Host', 'ws-a.test')
        .set('Authorization', `Bearer ${adminAToken}`)
        .send({
          title: '[WS-TEST] Unauthorized College Announcement',
          body: 'Should be blocked',
        });
      expect(postRes.status).toBe(403);
      expect(postRes.body.code).toBe('PLATFORM_ANNOUNCEMENT_READ_ONLY');

      const putRes = await request(app.getHttpServer())
        .put(`/api/v1/workspace/announcements/${createdAnnouncementId}`)
        .set('Host', 'ws-a.test')
        .set('Authorization', `Bearer ${adminAToken}`)
        .send({ title: 'Tampered Title' });
      expect(putRes.status).toBe(403);
      expect(putRes.body.code).toBe('PLATFORM_ANNOUNCEMENT_READ_ONLY');

      const delRes = await request(app.getHttpServer())
        .delete(`/api/v1/workspace/announcements/${createdAnnouncementId}`)
        .set('Host', 'ws-a.test')
        .set('Authorization', `Bearer ${adminAToken}`);
      expect(delRes.status).toBe(403);
      expect(delRes.body.code).toBe('PLATFORM_ANNOUNCEMENT_READ_ONLY');

      // Also verify PostgreSQL app_tenant role cannot write to platform_announcement
      await expect(
        withTenantTransaction(collegeAId, async ({ query }) => {
          await query(`INSERT INTO platform_announcement (title) VALUES ('DB Direct Bypass')`);
        })
      ).rejects.toThrow(/permission denied/i);
    });

    it('shows clickable announcements to matching audiences across colleges and filters audience accurately', async () => {
      const listRes = await request(app.getHttpServer())
        .get('/api/v1/workspace/announcements?search=NIRF%202027&active_only=true')
        .set('Host', 'ws-b.test')
        .set('Authorization', `Bearer ${adminBToken}`);
      expect(listRes.status).toBe(200);
      expect(listRes.body.data.some((a: any) => a.id === createdAnnouncementId && a.is_clickable === true)).toBe(true);

      // Student audience should NOT see an ['admin','faculty']-only announcement on dashboard
      const studentDash = await request(app.getHttpServer())
        .get('/api/v1/workspace/dashboard')
        .set('Host', 'ws-a.test')
        .set('Authorization', `Bearer ${studentAToken}`);
      expect(studentDash.status).toBe(200);
      expect(
        studentDash.body.announcements.some((a: any) => a.id === createdAnnouncementId)
      ).toBe(false);

      // Faculty audience DOES see it on dashboard with clickable link
      const facDash = await request(app.getHttpServer())
        .get('/api/v1/workspace/dashboard')
        .set('Host', 'ws-a.test')
        .set('Authorization', `Bearer ${facultyAToken}`);
      expect(facDash.status).toBe(200);
      expect(
        facDash.body.announcements.some(
          (a: any) => a.id === createdAnnouncementId && a.link === '/institute-settings'
        )
      ).toBe(true);
    });
  });

  // =========================================================================
  // 2. BUSINESS RULE 2: BOOKMARK LIMIT IS A MODULE_SETTING (DEFAULT 20)
  // =========================================================================

  describe('2. Business Rule 2 & Increased Bookmark Limit in My Workspace', () => {
    it('defaults bookmarkLimit to 20 when no module_setting row exists', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/workspace/settings')
        .set('Host', 'ws-a.test')
        .set('Authorization', `Bearer ${adminAToken}`);
      expect(res.status).toBe(200);
      expect(res.body.bookmarkLimit).toBe(20);
    });

    it('enforces configured module_setting bookmarkLimit and allows increasing limit above 20', async () => {
      // Configure limit = 2 on College A to test limit enforcement
      const setLow = await request(app.getHttpServer())
        .put('/api/v1/workspace/settings')
        .set('Host', 'ws-a.test')
        .set('Authorization', `Bearer ${adminAToken}`)
        .send({ bookmarkLimit: 2 });
      expect(setLow.status).toBe(200);
      expect(setLow.body.bookmarkLimit).toBe(2);

      // College B still has default 20!
      const bSettings = await request(app.getHttpServer())
        .get('/api/v1/workspace/settings')
        .set('Host', 'ws-b.test')
        .set('Authorization', `Bearer ${adminBToken}`);
      expect(bSettings.status).toBe(200);
      expect(bSettings.body.bookmarkLimit).toBe(20);

      // Faculty A creates 2 bookmarks -> succeeds
      const bm1 = await request(app.getHttpServer())
        .post('/api/v1/workspace/bookmarks')
        .set('Host', 'ws-a.test')
        .set('Authorization', `Bearer ${facultyAToken}`)
        .send({ title: 'My Courses', target: '/course-management' });
      expect(bm1.status).toBe(201);

      const bm2 = await request(app.getHttpServer())
        .post('/api/v1/workspace/bookmarks')
        .set('Host', 'ws-a.test')
        .set('Authorization', `Bearer ${facultyAToken}`)
        .send({ title: 'Notice Board', target: '/notice-board' });
      expect(bm2.status).toBe(201);

      // 3rd bookmark blocked with BOOKMARK_LIMIT_REACHED
      const bm3Blocked = await request(app.getHttpServer())
        .post('/api/v1/workspace/bookmarks')
        .set('Host', 'ws-a.test')
        .set('Authorization', `Bearer ${facultyAToken}`)
        .send({ title: 'Help Desk', target: '/help-desk' });
      expect(bm3Blocked.status).toBe(400);
      expect(bm3Blocked.body.code).toBe('BOOKMARK_LIMIT_REACHED');

      // Admin increases Bookmark Limit to 30 (Increased Bookmark Limit feature!)
      const setIncreased = await request(app.getHttpServer())
        .put('/api/v1/workspace/settings')
        .set('Host', 'ws-a.test')
        .set('Authorization', `Bearer ${adminAToken}`)
        .send({ bookmarkLimit: 30 });
      expect(setIncreased.status).toBe(200);
      expect(setIncreased.body.bookmarkLimit).toBe(30);

      // Now Faculty A can pin the 3rd bookmark and reorder them!
      const bm3Allowed = await request(app.getHttpServer())
        .post('/api/v1/workspace/bookmarks')
        .set('Host', 'ws-a.test')
        .set('Authorization', `Bearer ${facultyAToken}`)
        .send({ title: 'Help Desk', target: '/help-desk' });
      expect(bm3Allowed.status).toBe(201);

      const reorderRes = await request(app.getHttpServer())
        .post('/api/v1/workspace/bookmarks/reorder')
        .set('Host', 'ws-a.test')
        .set('Authorization', `Bearer ${facultyAToken}`)
        .send({ orderedIds: [bm3Allowed.body.id, bm1.body.id, bm2.body.id] });
      expect(reorderRes.status).toBe(201);
      expect(reorderRes.body[0].id).toBe(bm3Allowed.body.id);
    });
  });

  // =========================================================================
  // 3. SEPARATE EMPLOYEE & STUDENT CELEBRATION WIDGETS + WORKFLOW APPROVAL
  // =========================================================================

  describe('3. Separate Employee & Student Celebration Widgets and Recognition Workflow', () => {
    let empPostId: string;
    let studPostId: string;

    it('routes recognition posts through workflow approval, notifies recipient, and separates Employee vs Student widgets', async () => {
      // Create Employee Recognition Post (starts pending)
      const empPostRes = await request(app.getHttpServer())
        .post('/api/v1/workspace/recognition-posts')
        .set('Host', 'ws-a.test')
        .set('Authorization', `Bearer ${adminAToken}`)
        .send({
          kind: 'award',
          person_id: facultyAPersonId,
          title: 'AICTE Best Researcher Award',
          body: 'Published 6 Q1 journals on AI in education.',
        });
      expect(empPostRes.status).toBe(201);
      expect(empPostRes.body.status).toBe('pending');
      empPostId = empPostRes.body.id;

      // Create Student Recognition Post (starts pending)
      const studPostRes = await request(app.getHttpServer())
        .post('/api/v1/workspace/recognition-posts')
        .set('Host', 'ws-a.test')
        .set('Authorization', `Bearer ${adminAToken}`)
        .send({
          kind: 'appreciation',
          person_id: studentAPersonId,
          title: 'Smart India Hackathon Winner',
          body: 'First prize in Smart Education track.',
        });
      expect(studPostRes.status).toBe(201);
      studPostId = studPostRes.body.id;

      // Pending posts should NOT appear in live celebration widgets yet
      const beforeApprove = await request(app.getHttpServer())
        .get('/api/v1/workspace/celebrations')
        .set('Host', 'ws-a.test')
        .set('Authorization', `Bearer ${adminAToken}`);
      expect(beforeApprove.status).toBe(200);
      expect(beforeApprove.body.employeeCelebrations.recognitions).toHaveLength(0);
      expect(beforeApprove.body.studentCelebrations.recognitions).toHaveLength(0);

      // Approve both via workflow engine
      const appEmp = await request(app.getHttpServer())
        .post(`/api/v1/workspace/recognition-posts/${empPostId}/approve`)
        .set('Host', 'ws-a.test')
        .set('Authorization', `Bearer ${adminAToken}`)
        .send({ remark: 'Verified by Principal' });
      expect(appEmp.status).toBe(201);
      expect(appEmp.body.status).toBe('approved');

      const appStud = await request(app.getHttpServer())
        .post(`/api/v1/workspace/recognition-posts/${studPostId}/approve`)
        .set('Host', 'ws-a.test')
        .set('Authorization', `Bearer ${adminAToken}`)
        .send({ remark: 'Verified by Dean Student Welfare' });
      expect(appStud.status).toBe(201);

      // Verify workflow trail recorded on recognition post
      const getEmpPost = await request(app.getHttpServer())
        .get(`/api/v1/workspace/recognition-posts/${empPostId}`)
        .set('Host', 'ws-a.test')
        .set('Authorization', `Bearer ${adminAToken}`);
      expect(getEmpPost.status).toBe(200);
      expect(getEmpPost.body.workflow.status).toBe('approved');
      expect(getEmpPost.body.workflow.actions[0].decision).toBe('approved');

      // Verify Separate Employee and Student Celebration Widgets!
      const dashRes = await request(app.getHttpServer())
        .get('/api/v1/workspace/dashboard')
        .set('Host', 'ws-a.test')
        .set('Authorization', `Bearer ${adminAToken}`);
      expect(dashRes.status).toBe(200);

      // Employee widget has Kavita Iyer's birthday, 5-year anniversary, and AICTE award — ZERO students!
      const empWidget = dashRes.body.employeeCelebrations;
      expect(empWidget.birthdays.some((b: any) => b.full_name.includes('Kavita'))).toBe(true);
      expect(empWidget.birthdays.some((b: any) => b.full_name.includes('Rohan'))).toBe(false);
      expect(
        empWidget.workAnniversaries.some(
          (w: any) => w.full_name.includes('Kavita') && Number(w.years_completed) === 5
        )
      ).toBe(true);
      expect(empWidget.recognitions.map((r: any) => r.title)).toContain('AICTE Best Researcher Award');
      expect(empWidget.recognitions.map((r: any) => r.title)).not.toContain(
        'Smart India Hackathon Winner'
      );

      // Student widget has Rohan Deshmukh's birthday and Hackathon appreciation — ZERO employees!
      const studWidget = dashRes.body.studentCelebrations;
      expect(studWidget.birthdays.some((b: any) => b.full_name.includes('Rohan'))).toBe(true);
      expect(studWidget.birthdays.some((b: any) => b.full_name.includes('Kavita'))).toBe(false);
      expect(studWidget.recognitions.map((r: any) => r.title)).toContain(
        'Smart India Hackathon Winner'
      );
      expect(studWidget.recognitions.map((r: any) => r.title)).not.toContain(
        'AICTE Best Researcher Award'
      );

      // Verify Faculty A received an in-app notification for the approved recognition and can mark it read
      const facNotifs = await request(app.getHttpServer())
        .get('/api/v1/workspace/notifications?unread_only=true')
        .set('Host', 'ws-a.test')
        .set('Authorization', `Bearer ${facultyAToken}`);
      expect(facNotifs.status).toBe(200);
      expect(facNotifs.body.unreadCount).toBeGreaterThanOrEqual(1);
      const notifId = facNotifs.body.data[0].id;

      const markRead = await request(app.getHttpServer())
        .post(`/api/v1/workspace/notifications/${notifId}/read`)
        .set('Host', 'ws-a.test')
        .set('Authorization', `Bearer ${facultyAToken}`);
      expect(markRead.status).toBe(201);
      expect(markRead.body.read_at).toBeTruthy();
    });
  });

  // =========================================================================
  // 4. TWO-COLLEGE MULTI-TENANT ISOLATION (EVERY TABLE & ENDPOINT)
  // =========================================================================

  describe('4. Two-College Multi-Tenant Isolation', () => {
    it('completely isolates bookmarks, recognition posts, notifications, and settings between College A and College B', async () => {
      // Admin A pins a bookmark
      const adminBm = await request(app.getHttpServer())
        .post('/api/v1/workspace/bookmarks')
        .set('Host', 'ws-a.test')
        .set('Authorization', `Bearer ${adminAToken}`)
        .send({ title: 'College A Secret Link', target: '/institute-settings' });
      expect(adminBm.status).toBe(201);
      const bmAId = adminBm.body.id;

      // College B cannot see, get, update, or delete College A's bookmark
      const listBmB = await request(app.getHttpServer())
        .get('/api/v1/workspace/bookmarks')
        .set('Host', 'ws-b.test')
        .set('Authorization', `Bearer ${adminBToken}`);
      expect(listBmB.status).toBe(200);
      expect(listBmB.body.data).toHaveLength(0);

      const getBmB = await request(app.getHttpServer())
        .get(`/api/v1/workspace/bookmarks/${bmAId}`)
        .set('Host', 'ws-b.test')
        .set('Authorization', `Bearer ${adminBToken}`);
      expect(getBmB.status).toBe(404);

      // College B cannot see College A's recognition posts or celebrations
      const listRecB = await request(app.getHttpServer())
        .get('/api/v1/workspace/recognition-posts')
        .set('Host', 'ws-b.test')
        .set('Authorization', `Bearer ${adminBToken}`);
      expect(listRecB.status).toBe(200);
      expect(listRecB.body.data).toHaveLength(0);

      const celebB = await request(app.getHttpServer())
        .get('/api/v1/workspace/celebrations')
        .set('Host', 'ws-b.test')
        .set('Authorization', `Bearer ${adminBToken}`);
      expect(celebB.status).toBe(200);
      expect(celebB.body.employeeCelebrations.recognitions).toHaveLength(0);
      expect(celebB.body.studentCelebrations.recognitions).toHaveLength(0);

      // College B attempting to create a recognition post referencing College A's person_id gets 404
      const crossPersonPost = await request(app.getHttpServer())
        .post('/api/v1/workspace/recognition-posts')
        .set('Host', 'ws-b.test')
        .set('Authorization', `Bearer ${adminBToken}`)
        .send({
          kind: 'award',
          person_id: facultyAPersonId,
          title: 'Cross-Tenant Attempt',
        });
      expect(crossPersonPost.status).toBe(404);
      expect(crossPersonPost.body.code).toBe('PERSON_NOT_FOUND');

      // Direct DB RLS verification under College B context
      await withTenantTransaction(collegeBId, async ({ query }) => {
        const bmRows = await query('SELECT * FROM bookmark');
        const recRows = await query('SELECT * FROM recognition_post');
        const notifRows = await query('SELECT * FROM notification');
        expect(bmRows.rows).toHaveLength(0);
        expect(recRows.rows).toHaveLength(0);
        expect(notifRows.rows).toHaveLength(0);
      });
    });
  });

  // =========================================================================
  // 5. PERMISSION ENFORCEMENT PER ROLE & PER-USER ISOLATION
  // =========================================================================

  describe('5. Role Permissions & Faculty Security Boundaries', () => {
    it('blocks users without workspace permissions (403 MODULE_ACCESS_DENIED)', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/workspace/dashboard')
        .set('Host', 'ws-a.test')
        .set('Authorization', `Bearer ${restrictedAToken}`);
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('MODULE_ACCESS_DENIED');
    });

    it('prevents Faculty from configuring settings, approving/deleting recognition posts, or touching Admin bookmarks', async () => {
      const cfgRes = await request(app.getHttpServer())
        .put('/api/v1/workspace/settings')
        .set('Host', 'ws-a.test')
        .set('Authorization', `Bearer ${facultyAToken}`)
        .send({ bookmarkLimit: 99 });
      expect(cfgRes.status).toBe(403);
      expect(cfgRes.body.code).toBe('PERMISSION_DENIED');

      const secRes = await request(app.getHttpServer())
        .get('/api/v1/workspace/security-testing/faculty-compliance')
        .set('Host', 'ws-a.test')
        .set('Authorization', `Bearer ${facultyAToken}`);
      expect(secRes.status).toBe(403);
      expect(secRes.body.code).toBe('PERMISSION_DENIED');

      // Admin A's bookmarks are not accessible to Faculty A
      const adminBms = await request(app.getHttpServer())
        .get('/api/v1/workspace/bookmarks')
        .set('Host', 'ws-a.test')
        .set('Authorization', `Bearer ${adminAToken}`);
      const adminBmId = adminBms.body.data[0].id;

      const facStealBm = await request(app.getHttpServer())
        .delete(`/api/v1/workspace/bookmarks/${adminBmId}`)
        .set('Host', 'ws-a.test')
        .set('Authorization', `Bearer ${facultyAToken}`);
      expect(facStealBm.status).toBe(404);
      expect(facStealBm.body.code).toBe('BOOKMARK_NOT_FOUND');
    });
  });

  // =========================================================================
  // 6. IMPORTS, TEMPLATES, VALIDATION ERRORS & FILTERED EXPORTS
  // =========================================================================

  describe('6. Import Templates, Validation Errors, Round-Trips & Filtered Exports', () => {
    it('supports bookmark template download, import validation errors CSV, round-trip import, and filtered CSV export', async () => {
      const tmpl = await request(app.getHttpServer())
        .get('/api/v1/workspace/bookmarks/import/template')
        .set('Host', 'ws-a.test')
        .set('Authorization', `Bearer ${adminAToken}`);
      expect(tmpl.status).toBe(200);
      expect(tmpl.text).toContain('title,target,sort_order');

      const impRes = await request(app.getHttpServer())
        .post('/api/v1/workspace/bookmarks/import')
        .set('Host', 'ws-a.test')
        .set('Authorization', `Bearer ${adminAToken}`)
        .send({
          data: [
            { title: 'Imported Valid Link', target: '/access-management', sort_order: 2 },
            { title: '', target: '/missing-title' },
            { title: 'Bad JS Link', target: 'javascript:void(0)' },
          ],
        });
      expect(impRes.status).toBe(201);
      expect(impRes.body.imported).toBe(1);
      expect(impRes.body.errorRows).toBe(2);

      const errCsv = await request(app.getHttpServer())
        .get(`/api/v1/workspace/bookmarks/import/${impRes.body.jobId}/errors`)
        .set('Host', 'ws-a.test')
        .set('Authorization', `Bearer ${adminAToken}`);
      expect(errCsv.status).toBe(200);
      expect(errCsv.text).toContain('row,error');

      const expCsv = await request(app.getHttpServer())
        .get('/api/v1/workspace/bookmarks/export?search=Imported%20Valid')
        .set('Host', 'ws-a.test')
        .set('Authorization', `Bearer ${adminAToken}`);
      expect(expCsv.status).toBe(200);
      expect(expCsv.text).toContain('Imported Valid Link');
      expect(expCsv.text).not.toContain('College A Secret Link');
    });

    it('supports recognition post template download, import validation errors, round-trip, and filtered CSV export', async () => {
      const tmpl = await request(app.getHttpServer())
        .get('/api/v1/workspace/recognition-posts/import/template')
        .set('Host', 'ws-a.test')
        .set('Authorization', `Bearer ${adminAToken}`);
      expect(tmpl.status).toBe(200);
      expect(tmpl.text).toContain('person_email,kind,title,body');

      const impRes = await request(app.getHttpServer())
        .post('/api/v1/workspace/recognition-posts/import')
        .set('Host', 'ws-a.test')
        .set('Authorization', `Bearer ${adminAToken}`)
        .send({
          data: [
            {
              person_email: 'faculty1@ws-a.test',
              kind: 'appreciation',
              title: 'Imported Patent Filing Appreciation',
              body: 'Filed Indian utility patent.',
            },
            {
              person_email: 'nonexistent@ws-a.test',
              kind: 'award',
              title: 'Unknown Person Row',
            },
          ],
        });
      expect(impRes.status).toBe(201);
      expect(impRes.body.imported).toBe(1);
      expect(impRes.body.errorRows).toBe(1);

      // Filtered export matching person_type=student & status=approved
      const expStudOnly = await request(app.getHttpServer())
        .get('/api/v1/workspace/recognition-posts/export?person_type=student&status=approved')
        .set('Host', 'ws-a.test')
        .set('Authorization', `Bearer ${adminAToken}`);
      expect(expStudOnly.status).toBe(200);
      expect(expStudOnly.text).toContain('Smart India Hackathon Winner');
      expect(expStudOnly.text).not.toContain('AICTE Best Researcher Award');
    });
  });

  // =========================================================================
  // 7. EDITABLE DOCUMENT_TEMPLATE, WORKER PDF, COMPLIANCE & AUDIT LOG
  // =========================================================================

  describe('7. Editable Print Digest Template, Worker PDF, Security Compliance & Audit Log', () => {
    it('edits document_template and queues PDF render job in worker', async () => {
      const getTmpl = await request(app.getHttpServer())
        .get('/api/v1/workspace/templates/digest')
        .set('Host', 'ws-a.test')
        .set('Authorization', `Bearer ${adminAToken}`);
      expect(getTmpl.status).toBe(200);
      expect(getTmpl.body.renderedHtml).toContain('Workspace Test College A');

      const updTmpl = await request(app.getHttpServer())
        .put('/api/v1/workspace/templates/digest')
        .set('Host', 'ws-a.test')
        .set('Authorization', `Bearer ${adminAToken}`)
        .send({
          name: 'Custom Autonomous Bulletin',
          body_html: '<section class="custom-bulletin"><h1>Monthly Digest</h1>{{digest_html}}</section>',
        });
      expect(updTmpl.status).toBe(200);
      expect(updTmpl.body.template.name).toBe('Custom Autonomous Bulletin');
      expect(updTmpl.body.renderedHtml).toContain('custom-bulletin');

      const pdfRes = await request(app.getHttpServer())
        .post('/api/v1/workspace/templates/render-pdf')
        .set('Host', 'ws-a.test')
        .set('Authorization', `Bearer ${adminAToken}`)
        .send({ title: 'December Digest' });
      expect(pdfRes.status).toBe(201);
      expect(pdfRes.body.status).toBe('queued');
      expect(pdfRes.body.templateName).toBe('Custom Autonomous Bulletin');
    });

    it('passes Faculty Security & Compliance probes and records audit_log entries', async () => {
      const compRes = await request(app.getHttpServer())
        .get('/api/v1/workspace/security-testing/faculty-compliance')
        .set('Host', 'ws-a.test')
        .set('Authorization', `Bearer ${adminAToken}`);
      expect(compRes.status).toBe(200);
      expect(compRes.body.overallStatus).toBe('COMPLIANT');
      expect(compRes.body.checks.every((c: any) => c.status === 'PASS')).toBe(true);

      // Verify audit_log captured workspace mutations
      await withTenantTransaction(collegeAId, async ({ query }) => {
        const auditRes = await query(
          `SELECT COUNT(*) FROM audit_log WHERE entity LIKE 'workspace%'`
        );
        expect(Number(auditRes.rows[0]?.count || 0)).toBeGreaterThan(0);
      });
    });
  });
});
