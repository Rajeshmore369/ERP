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
  resolveTenantHost,
} from '@campus-erp/db';
import { AppModule } from '../src/app.module.js';

const JWT_SECRET = process.env.JWT_SECRET || 'campus_erp_super_secret_jwt_key_2026_dev';

async function cleanupTestColleges(query: any) {
  const insts = await query("SELECT id FROM institution WHERE code IN ('test_inst_a', 'test_inst_b')");
  const ids = insts.rows.map((r: any) => r.id);
  if (ids.length > 0) {
    await query("DELETE FROM audit_log WHERE institution_id = ANY($1)", [ids]);
    await query("DELETE FROM document_template WHERE institution_id = ANY($1)", [ids]);
    await query("DELETE FROM access_grant WHERE institution_id = ANY($1)", [ids]);
    await query("DELETE FROM institution_profile WHERE institution_id = ANY($1)", [ids]);
    await query("DELETE FROM stored_file WHERE institution_id = ANY($1)", [ids]);
    await query("DELETE FROM campus_building WHERE institution_id = ANY($1)", [ids]);
    await query("DELETE FROM term WHERE institution_id = ANY($1)", [ids]);
    await query("DELETE FROM academic_year WHERE institution_id = ANY($1)", [ids]);
    await query("DELETE FROM program WHERE institution_id = ANY($1)", [ids]);
    await query("DELETE FROM department WHERE institution_id = ANY($1)", [ids]);
    await query("DELETE FROM user_role WHERE user_id IN (SELECT id FROM app_user WHERE person_id IN (SELECT id FROM person WHERE institution_id = ANY($1)))", [ids]);
    await query("DELETE FROM app_user WHERE person_id IN (SELECT id FROM person WHERE institution_id = ANY($1))", [ids]);
    await query("DELETE FROM person WHERE institution_id = ANY($1)", [ids]);
    await query("DELETE FROM tenant_module WHERE institution_id = ANY($1)", [ids]);
    await query("DELETE FROM tenant_domain WHERE institution_id = ANY($1)", [ids]);
    await query("DELETE FROM institution WHERE id = ANY($1)", [ids]);
  }
}

describe('Prompt 02: Institute Settings Module Suite', () => {
  let app: INestApplication;

  let collegeAId: string;
  let collegeBId: string;
  let userAAdminId: string;
  let userAFacultyId: string;
  let userBAdminId: string;
  let userAAdminToken: string;
  let userAFacultyToken: string;
  let userBAdminToken: string;
  let platformOperatorToken: string;

  beforeAll(async () => {
    // 1. Setup Test DB fixtures for College A and College B
    await withPlatformTransaction(async ({ query }) => {
      await cleanupTestColleges(query);

      // College A (Autonomous)
      const aRes = await query(`
        INSERT INTO institution (code, name, type, affiliation, status)
        VALUES ('test_inst_a', 'Institute Settings College A', 'autonomous_college', 'State Tech Univ', 'active')
        RETURNING id
      `);
      collegeAId = aRes.rows[0].id.toString();

      await query(`
        INSERT INTO tenant_domain (institution_id, hostname, is_primary)
        VALUES ($1, 'inst-a.test', true)
      `, [collegeAId]);

      // College A Admin Person & User
      const pAdminA = await query(`
        INSERT INTO person (institution_id, first_name, last_name, email)
        VALUES ($1, 'Admin', 'InstA', 'admin@inst-a.test')
        RETURNING id
      `, [collegeAId]);

      const uAdminA = await query(`
        INSERT INTO app_user (institution_id, person_id, username, status)
        VALUES ($1, $2, 'admin@inst-a.test', 'active')
        RETURNING id
      `, [collegeAId, pAdminA.rows[0].id]);
      userAAdminId = uAdminA.rows[0].id.toString();

      // College A Faculty Person & User
      const pFacA = await query(`
        INSERT INTO person (institution_id, first_name, last_name, email)
        VALUES ($1, 'Faculty', 'InstA', 'faculty@inst-a.test')
        RETURNING id
      `, [collegeAId]);

      const uFacA = await query(`
        INSERT INTO app_user (institution_id, person_id, username, status)
        VALUES ($1, $2, 'faculty@inst-a.test', 'active')
        RETURNING id
      `, [collegeAId, pFacA.rows[0].id]);
      userAFacultyId = uFacA.rows[0].id.toString();

      // College B (Affiliated)
      const bRes = await query(`
        INSERT INTO institution (code, name, type, affiliation, status)
        VALUES ('test_inst_b', 'Institute Settings College B', 'affiliated_college', 'National Univ', 'active')
        RETURNING id
      `);
      collegeBId = bRes.rows[0].id.toString();

      await query(`
        INSERT INTO tenant_domain (institution_id, hostname, is_primary)
        VALUES ($1, 'inst-b.test', true)
      `, [collegeBId]);

      const pAdminB = await query(`
        INSERT INTO person (institution_id, first_name, last_name, email)
        VALUES ($1, 'Admin', 'InstB', 'admin@inst-b.test')
        RETURNING id
      `, [collegeBId]);

      const uAdminB = await query(`
        INSERT INTO app_user (institution_id, person_id, username, status)
        VALUES ($1, $2, 'admin@inst-b.test', 'active')
        RETURNING id
      `, [collegeBId, pAdminB.rows[0].id]);
      userBAdminId = uAdminB.rows[0].id.toString();

      // Assign module
      await query(`
        INSERT INTO tenant_module (institution_id, module_code, enabled)
        VALUES ($1, 'institute_settings', true), ($2, 'institute_settings', true)
      `, [collegeAId, collegeBId]);
    });

    // Seed initial profile for College A inside College A tenant transaction
    await withTenantTransaction(collegeAId, async ({ query }) => {
      await query(`
        INSERT INTO institution_profile (
          institution_id, short_name, institute_code, vision, mission, phone, email, website, established_year
        )
        VALUES ($1, 'ISCA', 'AISHE-A-001', 'Vision A', 'Mission A', '+91 9111111111', 'info@inst-a.test', 'https://inst-a.test', 2005)
      `, [collegeAId]);

      // Default Letterhead template
      await query(`
        INSERT INTO document_template (
          institution_id, module_code, kind, name, page_size, orientation, body_html, layout, is_default, parameters
        )
        VALUES (
          $1, 'institute_settings', 'report_header_footer', 'Official College A Letterhead',
          'A4', 'portrait', '<div>{{content}}</div>',
          jsonb_build_object(
            'header_html', '<header><h1>{{institute_name}}</h1><p>{{institute_code}}</p><span>{{institute_logo}}</span><span>{{secondary_logo}}</span></header>',
            'footer_html', '<footer><p>Official Footer</p></footer>'
          ),
          true, ARRAY['institute_name', 'institute_code', 'institute_logo', 'secondary_logo', 'content']
        )
      `, [collegeAId]);
    });

    // Seed initial profile for College B inside College B tenant transaction
    await withTenantTransaction(collegeBId, async ({ query }) => {
      await query(`
        INSERT INTO institution_profile (
          institution_id, short_name, institute_code, vision, mission, phone, email, website, established_year
        )
        VALUES ($1, 'ISCB', 'AISHE-B-002', 'Vision B', 'Mission B', '+91 9222222222', 'info@inst-b.test', 'https://inst-b.test', 2012)
      `, [collegeBId]);
    });

    // Generate JWT Tokens
    userAAdminToken = jwt.sign(
      {
        userId: userAAdminId,
        institutionId: collegeAId,
        email: 'admin@inst-a.test',
        displayName: 'Admin InstA',
        roles: ['College admin'],
        permissions: ['*'],
      },
      JWT_SECRET,
      { expiresIn: '2h' }
    );

    userAFacultyToken = jwt.sign(
      {
        userId: userAFacultyId,
        institutionId: collegeAId,
        email: 'faculty@inst-a.test',
        displayName: 'Faculty InstA',
        roles: ['Faculty Member'],
        permissions: ['institute_settings.institution_profile.view'], // Only view profile!
      },
      JWT_SECRET,
      { expiresIn: '2h' }
    );

    userBAdminToken = jwt.sign(
      {
        userId: userBAdminId,
        institutionId: collegeBId,
        email: 'admin@inst-b.test',
        displayName: 'Admin InstB',
        roles: ['College admin'],
        permissions: ['*'],
      },
      JWT_SECRET,
      { expiresIn: '2h' }
    );

    platformOperatorToken = jwt.sign(
      {
        userId: '9999',
        isPlatformOperator: true,
        email: 'operator@platform.local',
        displayName: 'Platform Operator',
        roles: ['superadmin'],
        permissions: ['*'],
      },
      JWT_SECRET,
      { expiresIn: '2h' }
    );

    // Bootstrap NestJS test application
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
  // SUITE 1: TWO-COLLEGE ISOLATION TESTS
  // =========================================================================

  describe('1. Two-College Multi-Tenant Isolation', () => {
    let buildingAId: string;
    let deptAId: string;
    let progAId: string;

    it('1.1 College A reads its own profile; cannot see College B details', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/institute-settings/profile')
        .set('Host', 'inst-a.test')
        .set('Authorization', `Bearer ${userAAdminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.short_name).toBe('ISCA');
      expect(res.body.institute_code).toBe('AISHE-A-001');
      expect(res.body.vision).toBe('Vision A');
    });

    it('1.2 College B reads its own profile; cannot see College A details', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/institute-settings/profile')
        .set('Host', 'inst-b.test')
        .set('Authorization', `Bearer ${userBAdminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.short_name).toBe('ISCB');
      expect(res.body.institute_code).toBe('AISHE-B-002');
      expect(res.body.vision).toBe('Vision B');
    });

    it('1.3 Campus Building isolation: Building created in College A is invisible in College B', async () => {
      // College A creates building
      const createRes = await request(app.getHttpServer())
        .post('/api/v1/institute-settings/buildings')
        .set('Host', 'inst-a.test')
        .set('Authorization', `Bearer ${userAAdminToken}`)
        .send({ name: 'Ramanujan Academic Block', floors: 5 });

      expect(createRes.status).toBe(201);
      buildingAId = createRes.body.id.toString();
      expect(createRes.body.name).toBe('Ramanujan Academic Block');

      // College B queries buildings: Ramanujan Academic Block must NOT appear
      const listBRes = await request(app.getHttpServer())
        .get('/api/v1/institute-settings/buildings')
        .set('Host', 'inst-b.test')
        .set('Authorization', `Bearer ${userBAdminToken}`);

      expect(listBRes.status).toBe(200);
      const namesB = listBRes.body.data.map((b: any) => b.name);
      expect(namesB).not.toContain('Ramanujan Academic Block');

      // College B direct GET by buildingAId returns 404
      const directB = await request(app.getHttpServer())
        .get(`/api/v1/institute-settings/buildings/${buildingAId}`)
        .set('Host', 'inst-b.test')
        .set('Authorization', `Bearer ${userBAdminToken}`);

      expect(directB.status).toBe(404);
    });

    it('1.4 Department isolation: Department created in College A is invisible in College B', async () => {
      // College A creates department
      const createDeptRes = await request(app.getHttpServer())
        .post('/api/v1/institute-settings/departments')
        .set('Host', 'inst-a.test')
        .set('Authorization', `Bearer ${userAAdminToken}`)
        .send({ code: 'AERO_A', name: 'Aerospace Engineering', kind: 'academic', is_active: true });

      expect(createDeptRes.status).toBe(201);
      deptAId = createDeptRes.body.id.toString();

      // College B queries departments: AERO_A must NOT appear
      const listDeptB = await request(app.getHttpServer())
        .get('/api/v1/institute-settings/departments')
        .set('Host', 'inst-b.test')
        .set('Authorization', `Bearer ${userBAdminToken}`);

      expect(listDeptB.status).toBe(200);
      const codesB = listDeptB.body.data.map((d: any) => d.code);
      expect(codesB).not.toContain('AERO_A');

      // College B direct GET by deptAId returns 404
      const directDeptB = await request(app.getHttpServer())
        .get(`/api/v1/institute-settings/departments/${deptAId}`)
        .set('Host', 'inst-b.test')
        .set('Authorization', `Bearer ${userBAdminToken}`);

      expect(directDeptB.status).toBe(404);
    });

    it('1.5 Program isolation: Program created in College A cannot be read or edited by College B', async () => {
      // College A creates program under deptAId
      const createProgRes = await request(app.getHttpServer())
        .post('/api/v1/institute-settings/programs')
        .set('Host', 'inst-a.test')
        .set('Authorization', `Bearer ${userAAdminToken}`)
        .send({
          department_id: deptAId,
          code: 'BTECH-AERO',
          name: 'B.Tech in Aerospace Engineering',
          level: 'ug',
          duration_terms: 8,
          sanctioned_intake: 45,
          is_active: true,
        });

      expect(createProgRes.status).toBe(201);
      progAId = createProgRes.body.id.toString();

      // College B queries programs: BTECH-AERO must NOT appear
      const listProgB = await request(app.getHttpServer())
        .get('/api/v1/institute-settings/programs')
        .set('Host', 'inst-b.test')
        .set('Authorization', `Bearer ${userBAdminToken}`);

      expect(listProgB.status).toBe(200);
      const codesB = listProgB.body.data.map((p: any) => p.code);
      expect(codesB).not.toContain('BTECH-AERO');

      // College B direct GET returns 404
      const directProgB = await request(app.getHttpServer())
        .get(`/api/v1/institute-settings/programs/${progAId}`)
        .set('Host', 'inst-b.test')
        .set('Authorization', `Bearer ${userBAdminToken}`);

      expect(directProgB.status).toBe(404);
    });
  });

  // =========================================================================
  // SUITE 2: PERMISSION TEST PER ROLE
  // =========================================================================

  describe('2. Role-Based Permission Tests', () => {
    it('2.1 Allowed role (College Admin) succeeds on all settings operations', async () => {
      // Update profile
      const res = await request(app.getHttpServer())
        .put('/api/v1/institute-settings/profile')
        .set('Host', 'inst-a.test')
        .set('Authorization', `Bearer ${userAAdminToken}`)
        .send({
          name: 'Institute Settings College A Updated',
          vision: 'Updated Vision for College A',
          mission: 'Updated Mission for College A',
        });

      expect(res.status).toBe(200);
      expect(res.body.name).toBe('Institute Settings College A Updated');
      expect(res.body.vision).toBe('Updated Vision for College A');
    });

    it('2.2 Faculty role is allowed to view institute profile (read-only)', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/institute-settings/profile')
        .set('Host', 'inst-a.test')
        .set('Authorization', `Bearer ${userAFacultyToken}`);

      expect(res.status).toBe(200);
      expect(res.body.name).toBeDefined();
    });

    it('2.3 Unauthorized role (Faculty) gets 403 PERMISSION_DENIED when attempting profile updates', async () => {
      const res = await request(app.getHttpServer())
        .put('/api/v1/institute-settings/profile')
        .set('Host', 'inst-a.test')
        .set('Authorization', `Bearer ${userAFacultyToken}`)
        .send({
          name: 'Hacked by Faculty',
        });

      expect(res.status).toBe(403);
      expect(res.body.code).toBe('PERMISSION_DENIED');
    });

    it('2.4 Unauthorized role (Faculty) gets 403 when attempting to create a building', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/institute-settings/buildings')
        .set('Host', 'inst-a.test')
        .set('Authorization', `Bearer ${userAFacultyToken}`)
        .send({ name: 'Unauthorized Building', floors: 2 });

      expect(res.status).toBe(403);
      expect(res.body.code).toBe('PERMISSION_DENIED');
    });

    it('2.5 Unauthorized role (Faculty) gets 403 when attempting to create a department', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/institute-settings/departments')
        .set('Host', 'inst-a.test')
        .set('Authorization', `Bearer ${userAFacultyToken}`)
        .send({ code: 'UNAUTH_DEPT', name: 'Unauthorized Department' });

      expect(res.status).toBe(403);
      expect(res.body.code).toBe('PERMISSION_DENIED');
    });
  });

  // =========================================================================
  // SUITE 3: BUSINESS RULES TESTS
  // =========================================================================

  describe('3. Core Business Rules Tests', () => {
    it('3.1 Rule 1: Only college admin edits profile; platform edits type and status (Tenant gets 403)', async () => {
      // College admin attempts to change type to 'university'
      const adminAttempt = await request(app.getHttpServer())
        .put('/api/v1/institute-settings/profile')
        .set('Host', 'inst-a.test')
        .set('Authorization', `Bearer ${userAAdminToken}`)
        .send({
          type: 'university',
          status: 'suspended',
        });

      expect(adminAttempt.status).toBe(403);
      expect(adminAttempt.body.code).toBe('FORBIDDEN_PLATFORM_FIELD');

      // Platform Operator updates type and status successfully
      const platformAttempt = await request(app.getHttpServer())
        .put('/api/v1/institute-settings/profile')
        .set('Host', 'inst-a.test')
        .set('Authorization', `Bearer ${platformOperatorToken}`)
        .send({
          type: 'autonomous_college',
          status: 'active',
        });

      expect(platformAttempt.status).toBe(200);
      expect(platformAttempt.body.type).toBe('autonomous_college');
      expect(platformAttempt.body.status).toBe('active');
    });

    it('3.2 Rule 2: Logo and banner are stored files and are reused by every document_template', async () => {
      // 1. Upload Logo (creates stored_file)
      const logoRes = await request(app.getHttpServer())
        .post('/api/v1/institute-settings/profile/logo')
        .set('Host', 'inst-a.test')
        .set('Authorization', `Bearer ${userAAdminToken}`)
        .send({ fileName: 'college_crest_official.png', mimeType: 'image/png', fileSize: 4096 });

      expect(logoRes.status).toBe(201);
      expect(logoRes.body.fileId).toBeDefined();

      // 2. Upload Secondary Logo for Report Headers
      const secLogoRes = await request(app.getHttpServer())
        .post('/api/v1/institute-settings/profile/secondary-logo')
        .set('Host', 'inst-a.test')
        .set('Authorization', `Bearer ${userAAdminToken}`)
        .send({ fileName: 'naac_accreditation_logo.png', mimeType: 'image/png', fileSize: 2048 });

      expect(secLogoRes.status).toBe(201);
      expect(secLogoRes.body.fileId).toBeDefined();

      // 3. Upload Banner Image
      const bannerRes = await request(app.getHttpServer())
        .post('/api/v1/institute-settings/profile/banner')
        .set('Host', 'inst-a.test')
        .set('Authorization', `Bearer ${userAAdminToken}`)
        .send({ fileName: 'campus_aerial_banner.png', mimeType: 'image/png', fileSize: 8192 });

      expect(bannerRes.status).toBe(201);
      expect(bannerRes.body.fileId).toBeDefined();

      // 4. Verify Letterhead document_template merges and reuses logos
      const letterheadRes = await request(app.getHttpServer())
        .get('/api/v1/institute-settings/templates/letterhead')
        .set('Host', 'inst-a.test')
        .set('Authorization', `Bearer ${userAAdminToken}`);

      expect(letterheadRes.status).toBe(200);
      expect(letterheadRes.body.renderedHeader).toContain('[Institute Logo #');
      expect(letterheadRes.body.renderedHeader).toContain('[Secondary Logo #');
    });

    it('3.3 Rule 3: Exactly one academic_year per college can be is_current', async () => {
      // 1. Create Academic Year 1 with is_current = true
      const ay1 = await request(app.getHttpServer())
        .post('/api/v1/institute-settings/academic-years')
        .set('Host', 'inst-a.test')
        .set('Authorization', `Bearer ${userAAdminToken}`)
        .send({
          label: '2025-26',
          starts_on: '2025-06-01',
          ends_on: '2026-05-31',
          is_current: true,
        });

      expect(ay1.status).toBe(201);
      expect(ay1.body.is_current).toBe(true);
      const ay1Id = ay1.body.id.toString();

      // 2. Create Academic Year 2 with is_current = true
      const ay2 = await request(app.getHttpServer())
        .post('/api/v1/institute-settings/academic-years')
        .set('Host', 'inst-a.test')
        .set('Authorization', `Bearer ${userAAdminToken}`)
        .send({
          label: '2026-27',
          starts_on: '2026-06-01',
          ends_on: '2027-05-31',
          is_current: true,
        });

      expect(ay2.status).toBe(201);
      expect(ay2.body.is_current).toBe(true);
      const ay2Id = ay2.body.id.toString();

      // 3. Verify in DB that only AY2 is current, AY1 is no longer current
      await withTenantTransaction(collegeAId, async ({ query }) => {
        const countRes = await query(
          'SELECT COUNT(*) FROM academic_year WHERE institution_id = $1 AND is_current = true',
          [collegeAId]
        );
        expect(Number(countRes.rows[0].count)).toBe(1);

        const activeRes = await query(
          'SELECT id FROM academic_year WHERE institution_id = $1 AND is_current = true',
          [collegeAId]
        );
        expect(activeRes.rows[0].id.toString()).toBe(ay2Id);
      });

      // 4. Switch current year back to AY1 via setCurrentAcademicYear endpoint
      const switchRes = await request(app.getHttpServer())
        .post(`/api/v1/institute-settings/academic-years/${ay1Id}/set-current`)
        .set('Host', 'inst-a.test')
        .set('Authorization', `Bearer ${userAAdminToken}`);

      expect(switchRes.status).toBe(201);
      expect(switchRes.body.is_current).toBe(true);

      // Verify again: exactly 1 is current, and it's AY1
      await withTenantTransaction(collegeAId, async ({ query }) => {
        const countRes = await query(
          'SELECT COUNT(*) FROM academic_year WHERE institution_id = $1 AND is_current = true',
          [collegeAId]
        );
        expect(Number(countRes.rows[0].count)).toBe(1);

        const activeRes = await query(
          'SELECT id FROM academic_year WHERE institution_id = $1 AND is_current = true',
          [collegeAId]
        );
        expect(activeRes.rows[0].id.toString()).toBe(ay1Id);
      });
    });
  });

  // =========================================================================
  // SUITE 4: DEPARTMENT & PROGRAM ACTIVE/INACTIVE LIFECYCLE & FILTERS
  // =========================================================================

  describe('4. Active/Inactive Lifecycle & Filter Queries', () => {
    let testDeptId: string;
    let testProgId: string;

    it('4.1 Can create department and mark as inactive, and query active/inactive', async () => {
      // Create active department
      const d = await request(app.getHttpServer())
        .post('/api/v1/institute-settings/departments')
        .set('Host', 'inst-a.test')
        .set('Authorization', `Bearer ${userAAdminToken}`)
        .send({ code: 'BIOTECH', name: 'Biotechnology', kind: 'academic', is_active: true });

      expect(d.status).toBe(201);
      testDeptId = d.body.id.toString();
      expect(d.body.is_active).toBe(true);

      // Mark department as inactive
      const deact = await request(app.getHttpServer())
        .post(`/api/v1/institute-settings/departments/${testDeptId}/deactivate`)
        .set('Host', 'inst-a.test')
        .set('Authorization', `Bearer ${userAAdminToken}`);

      expect(deact.status).toBe(201);
      expect(deact.body.is_active).toBe(false);

      // Query active-only: BIOTECH must not be in active list
      const activeList = await request(app.getHttpServer())
        .get('/api/v1/institute-settings/departments?status=active')
        .set('Host', 'inst-a.test')
        .set('Authorization', `Bearer ${userAAdminToken}`);

      expect(activeList.status).toBe(200);
      const activeCodes = activeList.body.data.map((x: any) => x.code);
      expect(activeCodes).not.toContain('BIOTECH');

      // Query inactive-only: BIOTECH MUST be in inactive list
      const inactiveList = await request(app.getHttpServer())
        .get('/api/v1/institute-settings/departments?status=inactive')
        .set('Host', 'inst-a.test')
        .set('Authorization', `Bearer ${userAAdminToken}`);

      expect(inactiveList.status).toBe(200);
      const inactiveCodes = inactiveList.body.data.map((x: any) => x.code);
      expect(inactiveCodes).toContain('BIOTECH');

      // Reactivate
      const react = await request(app.getHttpServer())
        .post(`/api/v1/institute-settings/departments/${testDeptId}/activate`)
        .set('Host', 'inst-a.test')
        .set('Authorization', `Bearer ${userAAdminToken}`);

      expect(react.status).toBe(201);
      expect(react.body.is_active).toBe(true);
    });

    it('4.2 Can create program and mark as inactive, and query active/inactive', async () => {
      // Create active program
      const p = await request(app.getHttpServer())
        .post('/api/v1/institute-settings/programs')
        .set('Host', 'inst-a.test')
        .set('Authorization', `Bearer ${userAAdminToken}`)
        .send({
          department_id: testDeptId,
          code: 'BTECH-BIO',
          name: 'B.Tech in Biotechnology',
          level: 'ug',
          duration_terms: 8,
          sanctioned_intake: 30,
          is_active: true,
        });

      expect(p.status).toBe(201);
      testProgId = p.body.id.toString();

      // Deactivate program
      const deact = await request(app.getHttpServer())
        .post(`/api/v1/institute-settings/programs/${testProgId}/deactivate`)
        .set('Host', 'inst-a.test')
        .set('Authorization', `Bearer ${userAAdminToken}`);

      expect(deact.status).toBe(201);
      expect(deact.body.is_active).toBe(false);

      // Query active-only
      const activeList = await request(app.getHttpServer())
        .get('/api/v1/institute-settings/programs?status=active')
        .set('Host', 'inst-a.test')
        .set('Authorization', `Bearer ${userAAdminToken}`);

      expect(activeList.status).toBe(200);
      const activeCodes = activeList.body.data.map((x: any) => x.code);
      expect(activeCodes).not.toContain('BTECH-BIO');

      // Query inactive-only
      const inactiveList = await request(app.getHttpServer())
        .get('/api/v1/institute-settings/programs?status=inactive')
        .set('Host', 'inst-a.test')
        .set('Authorization', `Bearer ${userAAdminToken}`);

      expect(inactiveList.status).toBe(200);
      const inactiveCodes = inactiveList.body.data.map((x: any) => x.code);
      expect(inactiveCodes).toContain('BTECH-BIO');
    });
  });

  // =========================================================================
  // SUITE 5: IMPORT & EXPORT VERIFICATION
  // =========================================================================

  describe('5. Import and Export Verification', () => {
    it('5.1 Template download returns valid CSV headers', async () => {
      // Department template
      const dTemp = await request(app.getHttpServer())
        .get('/api/v1/institute-settings/departments/import/template')
        .set('Host', 'inst-a.test')
        .set('Authorization', `Bearer ${userAAdminToken}`);

      expect(dTemp.status).toBe(200);
      expect(dTemp.text).toContain('code,name,kind,is_active');

      // Program template
      const pTemp = await request(app.getHttpServer())
        .get('/api/v1/institute-settings/programs/import/template')
        .set('Host', 'inst-a.test')
        .set('Authorization', `Bearer ${userAAdminToken}`);

      expect(pTemp.status).toBe(200);
      expect(pTemp.text).toContain('code,name,department_code,level');

      // Building template
      const bTemp = await request(app.getHttpServer())
        .get('/api/v1/institute-settings/buildings/import/template')
        .set('Host', 'inst-a.test')
        .set('Authorization', `Bearer ${userAAdminToken}`);

      expect(bTemp.status).toBe(200);
      expect(bTemp.text).toContain('name,floors');
    });

    it('5.2 Import handles validation errors properly', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/institute-settings/departments/import')
        .set('Host', 'inst-a.test')
        .set('Authorization', `Bearer ${userAAdminToken}`)
        .send({
          data: [
            { code: '', name: 'Missing Code Dept' }, // Invalid!
            { code: 'VALID_CSV', name: 'Valid Dept', kind: 'academic' },
          ],
        });

      expect(res.status).toBe(201);
      expect(res.body.imported).toBe(1);
      expect(res.body.errors.length).toBe(1);
      expect(res.body.errors[0].row).toBe(1);
    });

    it('5.3 Successful round-trip import of buildings', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/institute-settings/buildings/import')
        .set('Host', 'inst-a.test')
        .set('Authorization', `Bearer ${userAAdminToken}`)
        .send({
          data: [
            { name: 'Aryabhata Research Wing', floors: 3 },
            { name: 'Kalam Innovation Hub', floors: 4 },
          ],
        });

      expect(res.status).toBe(201);
      expect(res.body.imported).toBe(2);
      expect(res.body.errors.length).toBe(0);

      // Verify in list
      const list = await request(app.getHttpServer())
        .get('/api/v1/institute-settings/buildings')
        .set('Host', 'inst-a.test')
        .set('Authorization', `Bearer ${userAAdminToken}`);

      const names = list.body.data.map((b: any) => b.name);
      expect(names).toContain('Aryabhata Research Wing');
      expect(names).toContain('Kalam Innovation Hub');
    });

    it('5.4 Department export matches active/inactive filters', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/institute-settings/departments/export?status=active')
        .set('Host', 'inst-a.test')
        .set('Authorization', `Bearer ${userAAdminToken}`);

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('text/csv');
      expect(res.text).toContain('id,code,name,kind,is_active');
    });
  });

  // =========================================================================
  // SUITE 6: MBBS ACCESS MANAGEMENT & SECURITY COMPLIANCE TESTING
  // =========================================================================

  describe('6. Department Scope Access & Security Compliance Probes', () => {
    it('6.1 Can grant department-level scoped access (MBBS/Faculty)', async () => {
      const grantRes = await request(app.getHttpServer())
        .post('/api/v1/institute-settings/access-management/grant')
        .set('Host', 'inst-a.test')
        .set('Authorization', `Bearer ${userAAdminToken}`)
        .send({
          userId: userAFacultyId,
          module_code: 'institute_settings',
          screen: 'department_program_access',
          scope: {
            faculty_category: 'MBBS_CLINICAL_EDUCATOR',
          },
          can_view: true,
          can_add: false,
          can_edit: false,
        });

      expect(grantRes.status).toBe(201);
      expect(grantRes.body.id).toBeDefined();

      // Verify list
      const list = await request(app.getHttpServer())
        .get('/api/v1/institute-settings/access-management')
        .set('Host', 'inst-a.test')
        .set('Authorization', `Bearer ${userAAdminToken}`);

      expect(list.status).toBe(200);
      expect(list.body.accessGrants.length).toBeGreaterThan(0);
    });

    it('6.2 Summary header returns accurate statistics and quick action links', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/institute-settings/summary-header')
        .set('Host', 'inst-a.test')
        .set('Authorization', `Bearer ${userAAdminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.institute).toBeDefined();
      expect(res.body.counts.activeDepartments).toBeGreaterThan(0);
      expect(res.body.quickActions.length).toBeGreaterThan(0);
    });

    it('6.3 Security Testing: faculty-side security and compliance probe returns COMPLIANT', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/institute-settings/security-testing/faculty-compliance')
        .set('Host', 'inst-a.test')
        .set('Authorization', `Bearer ${userAAdminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.overallStatus).toBe('COMPLIANT');
      expect(res.body.checks.length).toBeGreaterThan(0);

      const checkIds = res.body.checks.map((c: any) => c.id);
      expect(checkIds).toContain('faculty_role_privilege_separation');
      expect(checkIds).toContain('department_program_scope_isolation');
      expect(checkIds).toContain('database_rls_tenancy_enforcement');
      expect(checkIds).toContain('platform_field_protection');

      // Every check passes
      expect(res.body.checks.every((c: any) => c.status === 'PASS')).toBe(true);
    });

    it('6.4 Worker PDF render job dispatch returns queued status', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/institute-settings/templates/render-pdf')
        .set('Host', 'inst-a.test')
        .set('Authorization', `Bearer ${userAAdminToken}`)
        .send({
          title: 'Official Accreditation Circular',
          content: 'Notice regarding upcoming autonomous NAAC peer team visit.',
        });

      expect(res.status).toBe(201);
      expect(res.body.status).toBe('queued');
      expect(res.body.jobId).toBeDefined();
      expect(res.body.pdfUrl).toBeDefined();
    });
  });
});
