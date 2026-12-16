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

async function cleanupTestColleges(query: any) {
  const insts = await query("SELECT id FROM institution WHERE code IN ('test_am_a', 'test_am_b')");
  const ids = insts.rows.map((r: any) => r.id);
  if (ids.length > 0) {
    await query('DELETE FROM audit_log WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM login_activity WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM document_template WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM api_allowed_origin WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM api_secret_key WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM access_lock WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM user_module_access WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM access_grant WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM student WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM employee WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM role_permission WHERE institution_id = ANY($1)', [ids]);
    await query(
      'DELETE FROM user_role WHERE user_id IN (SELECT id FROM app_user WHERE person_id IN (SELECT id FROM person WHERE institution_id = ANY($1)))',
      [ids]
    );
    await query('DELETE FROM role WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM app_user WHERE person_id IN (SELECT id FROM person WHERE institution_id = ANY($1))', [ids]);
    await query('DELETE FROM person WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM tenant_module WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM tenant_domain WHERE institution_id = ANY($1)', [ids]);
    await query('DELETE FROM institution WHERE id = ANY($1)', [ids]);
  }
}

describe('Prompt 03: Access Management Module Suite', () => {
  let app: INestApplication;

  let collegeAId: string;
  let collegeBId: string;
  let adminAId: string;
  let facultyAId: string;
  let studentAId: string;
  let studentUserAId: string;
  let adminBId: string;

  let adminAToken: string;
  let facultyAToken: string;
  let studentAToken: string;
  let adminBToken: string;

  beforeAll(async () => {
    await withPlatformTransaction(async ({ query }) => {
      await cleanupTestColleges(query);

      // College A (Autonomous)
      const aRes = await query(`
        INSERT INTO institution (code, name, type, affiliation, status)
        VALUES ('test_am_a', 'Access Mgmt Test College A', 'autonomous_college', 'State Univ', 'active')
        RETURNING id
      `);
      collegeAId = aRes.rows[0].id.toString();

      await query(
        `INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, 'am-a.test', true)`,
        [collegeAId]
      );

      // Admin A
      const pAdminA = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email) VALUES ($1, 'Admin', 'AM-A', 'admin@am-a.test') RETURNING id`,
        [collegeAId]
      );
      const uAdminA = await query(
        `INSERT INTO app_user (institution_id, person_id, username, status) VALUES ($1, $2, 'admin@am-a.test', 'active') RETURNING id`,
        [collegeAId, pAdminA.rows[0].id]
      );
      adminAId = uAdminA.rows[0].id.toString();

      // Faculty A
      const pFacA = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email) VALUES ($1, 'Faculty', 'AM-A', 'faculty@am-a.test') RETURNING id`,
        [collegeAId]
      );
      const uFacA = await query(
        `INSERT INTO app_user (institution_id, person_id, username, status) VALUES ($1, $2, 'faculty@am-a.test', 'active') RETURNING id`,
        [collegeAId, pFacA.rows[0].id]
      );
      facultyAId = uFacA.rows[0].id.toString();

      // Student A
      const pStudA = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email) VALUES ($1, 'Student', 'AM-A', 'student@am-a.test') RETURNING id`,
        [collegeAId]
      );
      const uStudA = await query(
        `INSERT INTO app_user (institution_id, person_id, username, status) VALUES ($1, $2, 'student@am-a.test', 'active') RETURNING id`,
        [collegeAId, pStudA.rows[0].id]
      );
      studentUserAId = uStudA.rows[0].id.toString();
      const sRowA = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, category, status) VALUES ($1, $2, 'ADM-AM-001', 'general', 'active') RETURNING id`,
        [collegeAId, pStudA.rows[0].id]
      );
      studentAId = sRowA.rows[0].id.toString();

      // College B (Affiliated)
      const bRes = await query(`
        INSERT INTO institution (code, name, type, affiliation, status)
        VALUES ('test_am_b', 'Access Mgmt Test College B', 'affiliated_college', 'National Univ', 'active')
        RETURNING id
      `);
      collegeBId = bRes.rows[0].id.toString();

      await query(
        `INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, 'am-b.test', true)`,
        [collegeBId]
      );

      const pAdminB = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email) VALUES ($1, 'Admin', 'AM-B', 'admin@am-b.test') RETURNING id`,
        [collegeBId]
      );
      const uAdminB = await query(
        `INSERT INTO app_user (institution_id, person_id, username, status) VALUES ($1, $2, 'admin@am-b.test', 'active') RETURNING id`,
        [collegeBId, pAdminB.rows[0].id]
      );
      adminBId = uAdminB.rows[0].id.toString();

      // Enable core + notice_board for College A; leave 'fees' DISABLED for College A
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES
           ($1, 'access_management', true),
           ($1, 'institute_settings', true),
           ($1, 'notice_board', true),
           ($1, 'fees', false),
           ($2, 'access_management', true),
           ($2, 'institute_settings', true)`,
        [collegeAId, collegeBId]
      );
    });

    // Seed default document_template in College A
    await withTenantTransaction(collegeAId, async ({ query }) => {
      await query(`
        INSERT INTO document_template (
          institution_id, module_code, kind, name, page_size, orientation, body_html, layout, is_default, parameters
        )
        VALUES (
          $1, 'access_management', 'other', 'Module and User Wise Access Report',
          'A4', 'landscape', '<div>{{table_html}}</div>',
          '{"header_html":"<header>Access Report</header>"}'::jsonb, true,
          ARRAY['table_html']
        )
      `, [collegeAId]);
    });

    adminAToken = jwt.sign(
      {
        userId: adminAId,
        institutionId: collegeAId,
        email: 'admin@am-a.test',
        displayName: 'Admin AM-A',
        roles: ['College admin'],
        permissions: ['*'],
        issuedAtMs: Date.now(),
      },
      JWT_SECRET,
      { expiresIn: '2h' }
    );

    facultyAToken = jwt.sign(
      {
        userId: facultyAId,
        institutionId: collegeAId,
        email: 'faculty@am-a.test',
        displayName: 'Faculty AM-A',
        roles: ['Faculty Member'],
        permissions: ['institute_settings.institution_profile.view'],
        issuedAtMs: Date.now(),
      },
      JWT_SECRET,
      { expiresIn: '2h' }
    );

    studentAToken = jwt.sign(
      {
        userId: studentUserAId,
        institutionId: collegeAId,
        email: 'student@am-a.test',
        displayName: 'Student AM-A',
        roles: ['Student'],
        permissions: ['institute_settings.institution_profile.view'],
        issuedAtMs: Date.now(),
      },
      JWT_SECRET,
      { expiresIn: '2h' }
    );

    adminBToken = jwt.sign(
      {
        userId: adminBId,
        institutionId: collegeBId,
        email: 'admin@am-b.test',
        displayName: 'Admin AM-B',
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
      await cleanupTestColleges(query);
    });
    await closePools();
  });

  // =========================================================================
  // 1. TWO-COLLEGE ISOLATION TESTS (ALL MODULE-OWNED TABLES & ENDPOINTS)
  // =========================================================================

  describe('1. Two-College Multi-Tenant Isolation', () => {
    let lockAId: string;
    let secretKeyAId: string;
    let originAId: string;

    it('1.1 user_module_access isolation between College A and College B', async () => {
      const grantRes = await request(app.getHttpServer())
        .post('/api/v1/access-management/module-access/grant')
        .set('Host', 'am-a.test')
        .set('Authorization', `Bearer ${adminAToken}`)
        .send({ userId: facultyAId, moduleCode: 'notice_board' });

      expect(grantRes.status).toBe(201);

      const listB = await request(app.getHttpServer())
        .get('/api/v1/access-management/module-access')
        .set('Host', 'am-b.test')
        .set('Authorization', `Bearer ${adminBToken}`);

      expect(listB.status).toBe(200);
      expect(listB.body.data.length).toBe(0);

      const directB = await request(app.getHttpServer())
        .get(`/api/v1/access-management/module-access/${facultyAId}/notice_board`)
        .set('Host', 'am-b.test')
        .set('Authorization', `Bearer ${adminBToken}`);

      expect(directB.status).toBe(404);
    });

    it('1.2 access_lock isolation between College A and College B', async () => {
      const lockRes = await request(app.getHttpServer())
        .post('/api/v1/access-management/locks')
        .set('Host', 'am-a.test')
        .set('Authorization', `Bearer ${adminAToken}`)
        .send({ userId: facultyAId, moduleCode: 'notice_board', reason: 'Isolation test lock' });

      expect(lockRes.status).toBe(201);
      lockAId = lockRes.body.id.toString();

      const listB = await request(app.getHttpServer())
        .get('/api/v1/access-management/locks')
        .set('Host', 'am-b.test')
        .set('Authorization', `Bearer ${adminBToken}`);

      expect(listB.status).toBe(200);
      expect(listB.body.data.map((l: any) => l.id.toString())).not.toContain(lockAId);

      const directB = await request(app.getHttpServer())
        .get(`/api/v1/access-management/locks/${lockAId}`)
        .set('Host', 'am-b.test')
        .set('Authorization', `Bearer ${adminBToken}`);

      expect(directB.status).toBe(404);

      // Unlock so faculty can be tested in later suites
      await request(app.getHttpServer())
        .post(`/api/v1/access-management/locks/${lockAId}/unlock`)
        .set('Host', 'am-a.test')
        .set('Authorization', `Bearer ${adminAToken}`);
    });

    it('1.3 api_secret_key isolation between College A and College B', async () => {
      const keyRes = await request(app.getHttpServer())
        .post('/api/v1/access-management/secret-keys')
        .set('Host', 'am-a.test')
        .set('Authorization', `Bearer ${adminAToken}`)
        .send({ name: 'College A Secret', scopes: ['admission.write'] });

      expect(keyRes.status).toBe(201);
      secretKeyAId = keyRes.body.id.toString();

      const listB = await request(app.getHttpServer())
        .get('/api/v1/access-management/secret-keys')
        .set('Host', 'am-b.test')
        .set('Authorization', `Bearer ${adminBToken}`);

      expect(listB.status).toBe(200);
      expect(listB.body.data.length).toBe(0);

      const directB = await request(app.getHttpServer())
        .get(`/api/v1/access-management/secret-keys/${secretKeyAId}`)
        .set('Host', 'am-b.test')
        .set('Authorization', `Bearer ${adminBToken}`);

      expect(directB.status).toBe(404);
    });

    it('1.4 api_allowed_origin isolation between College A and College B', async () => {
      const originRes = await request(app.getHttpServer())
        .post('/api/v1/access-management/allowed-origins')
        .set('Host', 'am-a.test')
        .set('Authorization', `Bearer ${adminAToken}`)
        .send({ integration: 'admission_api', kind: 'domain', value: 'https://admissions.am-a.test' });

      expect(originRes.status).toBe(201);
      originAId = originRes.body.id.toString();

      const listB = await request(app.getHttpServer())
        .get('/api/v1/access-management/allowed-origins')
        .set('Host', 'am-b.test')
        .set('Authorization', `Bearer ${adminBToken}`);

      expect(listB.status).toBe(200);
      expect(listB.body.data.length).toBe(0);

      const directB = await request(app.getHttpServer())
        .delete(`/api/v1/access-management/allowed-origins/${originAId}`)
        .set('Host', 'am-b.test')
        .set('Authorization', `Bearer ${adminBToken}`);

      expect(directB.status).toBe(404);
    });
  });

  // =========================================================================
  // 2. ROLE-BASED PERMISSION TESTS
  // =========================================================================

  describe('2. Role-Based Permission Checks', () => {
    it('2.1 College Admin succeeds on access management endpoints', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/access-management/settings')
        .set('Host', 'am-a.test')
        .set('Authorization', `Bearer ${adminAToken}`);

      expect(res.status).toBe(200);
      expect(res.body.studentDetailsAccessControl).toBeDefined();
    });

    it('2.2 Faculty Member gets 403 PERMISSION_DENIED on module-access, locks, secret-keys, and settings', async () => {
      const res1 = await request(app.getHttpServer())
        .post('/api/v1/access-management/module-access/grant')
        .set('Host', 'am-a.test')
        .set('Authorization', `Bearer ${facultyAToken}`)
        .send({ userId: facultyAId, moduleCode: 'institute_settings' });
      expect(res1.status).toBe(403);
      expect(res1.body.code).toBe('MODULE_ACCESS_DENIED');

      const res2 = await request(app.getHttpServer())
        .post('/api/v1/access-management/secret-keys')
        .set('Host', 'am-a.test')
        .set('Authorization', `Bearer ${facultyAToken}`)
        .send({ name: 'Rogue Key' });
      expect(res2.status).toBe(403);

      const res3 = await request(app.getHttpServer())
        .put('/api/v1/access-management/settings')
        .set('Host', 'am-a.test')
        .set('Authorization', `Bearer ${facultyAToken}`)
        .send({ globalLockdownEnabled: true });
      expect(res3.status).toBe(403);
    });
  });

  // =========================================================================
  // 3. BUSINESS RULES TESTS
  // =========================================================================

  describe('3. Core Business Rules', () => {
    it('3.1 Rule 1: User can open a module only if college has it enabled (tenant_module) AND user has access', async () => {
      // Case A: Module is OFF for college ('fees' = false) -> College Admin or User cannot grant or open
      const grantDisabled = await request(app.getHttpServer())
        .post('/api/v1/access-management/module-access/grant')
        .set('Host', 'am-a.test')
        .set('Authorization', `Bearer ${adminAToken}`)
        .send({ userId: facultyAId, moduleCode: 'fees' });

      expect(grantDisabled.status).toBe(403);
      expect(grantDisabled.body.code).toBe('MODULE_DISABLED');

      const checkDisabled = await request(app.getHttpServer())
        .get('/api/v1/access-management/modules/fees/check')
        .set('Host', 'am-a.test')
        .set('Authorization', `Bearer ${facultyAToken}`);

      expect(checkDisabled.status).toBe(403);
      expect(checkDisabled.body.code).toBe('MODULE_DISABLED');

      // Case B: Module is ON ('notice_board' = true) and granted to facultyA -> allowed
      const checkGranted = await request(app.getHttpServer())
        .get('/api/v1/access-management/modules/notice_board/check')
        .set('Host', 'am-a.test')
        .set('Authorization', `Bearer ${facultyAToken}`);

      expect(checkGranted.status).toBe(200);
      expect(checkGranted.body.allowed).toBe(true);

      // Case C: Remove access from facultyA -> now denied even though tenant_module is ON
      const removeRes = await request(app.getHttpServer())
        .delete(`/api/v1/access-management/module-access/${facultyAId}/notice_board`)
        .set('Host', 'am-a.test')
        .set('Authorization', `Bearer ${adminAToken}`);
      expect(removeRes.status).toBe(200);

      const checkAfterRemove = await request(app.getHttpServer())
        .get('/api/v1/access-management/modules/notice_board/check')
        .set('Host', 'am-a.test')
        .set('Authorization', `Bearer ${facultyAToken}`);

      expect(checkAfterRemove.status).toBe(403);
      expect(checkAfterRemove.body.code).toBe('MODULE_ACCESS_DENIED');

      // Also verify navigation reflects only allowed modules
      const navRes = await request(app.getHttpServer())
        .get('/api/v1/me/navigation')
        .set('Host', 'am-a.test')
        .set('Authorization', `Bearer ${facultyAToken}`);

      expect(navRes.status).toBe(200);
      const navCodes = navRes.body.suites.flatMap((s: any) => s.modules.map((m: any) => m.code));
      expect(navCodes).toContain('institute_settings');
      expect(navCodes).not.toContain('notice_board');
      expect(navCodes).not.toContain('fees');
    });

    it('3.2 Rule 2: Locking a login revokes active sessions immediately', async () => {
      // 1. Before locking: Student's existing JWT token works
      const beforeRes = await request(app.getHttpServer())
        .get('/api/v1/institute-settings/profile')
        .set('Host', 'am-a.test')
        .set('Authorization', `Bearer ${studentAToken}`);

      expect(beforeRes.status).toBe(200);

      // 2. Lock student's login via Access Management
      const lockRes = await request(app.getHttpServer())
        .post('/api/v1/access-management/locks')
        .set('Host', 'am-a.test')
        .set('Authorization', `Bearer ${adminAToken}`)
        .send({
          userId: studentUserAId,
          moduleCode: null,
          reason: 'Disciplinary hold',
        });

      expect(lockRes.status).toBe(201);
      const lockId = lockRes.body.id.toString();

      // 3. Immediately after locking: same previously-valid JWT is rejected with 401 SESSION_REVOKED
      const afterLockRes = await request(app.getHttpServer())
        .get('/api/v1/institute-settings/profile')
        .set('Host', 'am-a.test')
        .set('Authorization', `Bearer ${studentAToken}`);

      expect(afterLockRes.status).toBe(401);
      expect(afterLockRes.body.code).toBe('SESSION_REVOKED');

      // 4. Unlock student login -> old token issued before session_revoked_at remains revoked!
      const unlockRes = await request(app.getHttpServer())
        .post(`/api/v1/access-management/locks/${lockId}/unlock`)
        .set('Host', 'am-a.test')
        .set('Authorization', `Bearer ${adminAToken}`);

      expect(unlockRes.status).toBe(201);

      const oldTokenAfterUnlock = await request(app.getHttpServer())
        .get('/api/v1/institute-settings/profile')
        .set('Host', 'am-a.test')
        .set('Authorization', `Bearer ${studentAToken}`);

      expect(oldTokenAfterUnlock.status).toBe(401);
      expect(oldTokenAfterUnlock.body.code).toBe('SESSION_REVOKED');

      // 5. A newly issued token after unlock succeeds
      const freshStudentToken = jwt.sign(
        {
          userId: studentUserAId,
          institutionId: collegeAId,
          email: 'student@am-a.test',
          displayName: 'Student AM-A',
          roles: ['Student'],
          permissions: ['institute_settings.institution_profile.view'],
          issuedAtMs: Date.now() + 1000,
        },
        JWT_SECRET,
        { expiresIn: '2h' }
      );
      const freshRes = await request(app.getHttpServer())
        .get('/api/v1/institute-settings/profile')
        .set('Host', 'am-a.test')
        .set('Authorization', `Bearer ${freshStudentToken}`);

      expect(freshRes.status).toBe(200);
    });

    it('3.3 Rule 3: Secret keys are shown once; only hash and last4 are stored, and regeneration revokes old key', async () => {
      // 1. Create secret key
      const createRes = await request(app.getHttpServer())
        .post('/api/v1/access-management/secret-keys')
        .set('Host', 'am-a.test')
        .set('Authorization', `Bearer ${adminAToken}`)
        .send({ name: 'LMS Sync Key', scopes: ['lms.read', 'courses.read'] });

      expect(createRes.status).toBe(201);
      expect(createRes.body.secretKey).toMatch(/^cerp_sk_/);
      expect(createRes.body.last4).toBe(createRes.body.secretKey.slice(-4));
      const keyId = createRes.body.id.toString();

      // 2. Subsequent GET/list MUST NOT return secretKey or key_hash
      const getRes = await request(app.getHttpServer())
        .get(`/api/v1/access-management/secret-keys/${keyId}`)
        .set('Host', 'am-a.test')
        .set('Authorization', `Bearer ${adminAToken}`);

      expect(getRes.status).toBe(200);
      expect(getRes.body.secretKey).toBeUndefined();
      expect(getRes.body.key_hash).toBeUndefined();
      expect(getRes.body.last4).toBe(createRes.body.last4);

      // Verify raw DB row stores 64-char SHA-256 hash, not plaintext
      await withTenantTransaction(collegeAId, async ({ query }) => {
        const dbRow = await query('SELECT key_hash, last4 FROM api_secret_key WHERE id = $1', [keyId]);
        expect(dbRow.rows[0].key_hash).toHaveLength(64);
        expect(dbRow.rows[0].key_hash).not.toContain('cerp_sk_');
      });

      // 3. Regenerate key -> old key is revoked, new key returned once
      const regenRes = await request(app.getHttpServer())
        .post(`/api/v1/access-management/secret-keys/${keyId}/regenerate`)
        .set('Host', 'am-a.test')
        .set('Authorization', `Bearer ${adminAToken}`);

      expect(regenRes.status).toBe(201);
      expect(regenRes.body.secretKey).toMatch(/^cerp_sk_/);
      expect(regenRes.body.secretKey).not.toBe(createRes.body.secretKey);

      const oldKeyCheck = await request(app.getHttpServer())
        .get(`/api/v1/access-management/secret-keys/${keyId}`)
        .set('Host', 'am-a.test')
        .set('Authorization', `Bearer ${adminAToken}`);

      expect(oldKeyCheck.body.is_active).toBe(false);
      expect(oldKeyCheck.body.revoked_at).not.toBeNull();

      // 4. Delete regenerated key
      const delRes = await request(app.getHttpServer())
        .delete(`/api/v1/access-management/secret-keys/${regenRes.body.id}`)
        .set('Host', 'am-a.test')
        .set('Authorization', `Bearer ${adminAToken}`);

      expect(delRes.status).toBe(200);
    });
  });

  // =========================================================================
  // 4. STUDENT ACCESS CONTROL, SETTINGS, IMPORT/EXPORT, REPORTS & SECURITY
  // =========================================================================

  describe('4. Student Access Control, Reports, Import/Export & Security Testing', () => {
    it('4.1 Student Details Access Control toggles student lock & policy settings', async () => {
      const toggleRes = await request(app.getHttpServer())
        .post(`/api/v1/access-management/student-access/${studentAId}/toggle-lock`)
        .set('Host', 'am-a.test')
        .set('Authorization', `Bearer ${adminAToken}`)
        .send({ locked: true, reason: 'Fee arrears' });

      expect(toggleRes.status).toBe(201);
      expect(toggleRes.body.is_login_locked).toBe(true);

      const unlockToggle = await request(app.getHttpServer())
        .post(`/api/v1/access-management/student-access/${studentAId}/toggle-lock`)
        .set('Host', 'am-a.test')
        .set('Authorization', `Bearer ${adminAToken}`)
        .send({ locked: false });

      expect(unlockToggle.status).toBe(201);
      expect(unlockToggle.body.is_login_locked).toBe(false);

      const settingsUpd = await request(app.getHttpServer())
        .put('/api/v1/access-management/settings')
        .set('Host', 'am-a.test')
        .set('Authorization', `Bearer ${adminAToken}`)
        .send({
          globalLockdownEnabled: false,
          studentDetailsAccessControl: {
            allowProfileEdit: false,
            maskSensitiveFields: true,
          },
        });

      expect(settingsUpd.status).toBe(200);
      expect(settingsUpd.body.studentDetailsAccessControl.allowProfileEdit).toBe(false);
      expect(settingsUpd.body.studentDetailsAccessControl.maskSensitiveFields).toBe(true);
    });

    it('4.2 Import template, validation error handling, and round-trip batch grant + filtered CSV export', async () => {
      const tpl = await request(app.getHttpServer())
        .get('/api/v1/access-management/module-access/import/template')
        .set('Host', 'am-a.test')
        .set('Authorization', `Bearer ${adminAToken}`);

      expect(tpl.status).toBe(200);
      expect(tpl.text).toContain('username,module_code');

      const imp = await request(app.getHttpServer())
        .post('/api/v1/access-management/module-access/import')
        .set('Host', 'am-a.test')
        .set('Authorization', `Bearer ${adminAToken}`)
        .send({
          data: [
            { username: '', module_code: 'notice_board' },
            { username: 'faculty@am-a.test', module_code: 'fees' }, // disabled module!
            { username: 'faculty@am-a.test', module_code: 'notice_board' },
          ],
        });

      expect(imp.status).toBe(201);
      expect(imp.body.imported).toBe(1);
      expect(imp.body.errors.length).toBe(2);

      const exp = await request(app.getHttpServer())
        .get('/api/v1/access-management/module-access/export?module_code=notice_board')
        .set('Host', 'am-a.test')
        .set('Authorization', `Bearer ${adminAToken}`);

      expect(exp.status).toBe(200);
      expect(exp.text).toContain('faculty@am-a.test');
      expect(exp.text).toContain('notice_board');
    });

    it('4.3 Module and User Wise Access Report & PDF render job', async () => {
      const reportRes = await request(app.getHttpServer())
        .get('/api/v1/access-management/reports/module-user-access')
        .set('Host', 'am-a.test')
        .set('Authorization', `Bearer ${adminAToken}`);

      expect(reportRes.status).toBe(200);
      expect(reportRes.body.data.length).toBeGreaterThanOrEqual(3);

      const pdfRes = await request(app.getHttpServer())
        .post('/api/v1/access-management/reports/module-user-access/render-pdf')
        .set('Host', 'am-a.test')
        .set('Authorization', `Bearer ${adminAToken}`)
        .send({});

      expect(pdfRes.status).toBe(201);
      expect(pdfRes.body.status).toBe('queued');
      expect(pdfRes.body.templateName).toBe('Module and User Wise Access Report');
    });

    it('4.4 Faculty Side – Security and Compliance Enhancement probe returns COMPLIANT', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/access-management/security-testing/faculty-compliance')
        .set('Host', 'am-a.test')
        .set('Authorization', `Bearer ${adminAToken}`);

      expect(res.status).toBe(200);
      expect(res.body.overallStatus).toBe('COMPLIANT');
      expect(res.body.checks.every((c: any) => c.status === 'PASS')).toBe(true);
    });
  });
});
