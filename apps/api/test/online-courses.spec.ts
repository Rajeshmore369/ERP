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
const BASE = '/api/v1/online-courses';
const HOST_A = 'online-courses-a.test';
const HOST_B = 'online-courses-b.test';

async function cleanupOnlineCoursesTestColleges(query: any) {
  const insts = await query(
    "SELECT id FROM institution WHERE code IN ('test_oc_a', 'test_oc_b')"
  );
  const ids = insts.rows.map((r: any) => r.id);
  if (ids.length === 0) return;
  const del = (sql: string) => query(sql, [ids]);

  await query(
    'DELETE FROM lms_collaboration_request WHERE sender_institution_id = ANY($1) OR receiver_institution_id = ANY($1)',
    [ids]
  );
  await del('DELETE FROM audit_log WHERE institution_id = ANY($1)');
  await del('DELETE FROM lms_progress WHERE institution_id = ANY($1)');
  await del('DELETE FROM lms_content_review WHERE institution_id = ANY($1)');
  await del('DELETE FROM lms_content WHERE institution_id = ANY($1)');
  await del('DELETE FROM lms_module WHERE institution_id = ANY($1)');
  await del('DELETE FROM lms_rating WHERE institution_id = ANY($1)');
  await del('DELETE FROM lms_course_assignment WHERE institution_id = ANY($1)');
  await del('DELETE FROM lms_enrollment WHERE institution_id = ANY($1)');
  await del('DELETE FROM external_learner WHERE institution_id = ANY($1)');
  await del('DELETE FROM lms_course WHERE institution_id = ANY($1)');
  await del('DELETE FROM approver_assignment WHERE institution_id = ANY($1)');
  await del('DELETE FROM number_series WHERE institution_id = ANY($1)');
  await del('DELETE FROM import_job WHERE institution_id = ANY($1)');
  await del('DELETE FROM export_job WHERE institution_id = ANY($1)');
  await del('DELETE FROM document_template WHERE institution_id = ANY($1)');
  await del('DELETE FROM stored_file WHERE institution_id = ANY($1)');
  await del('DELETE FROM employee WHERE institution_id = ANY($1)');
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

describe('Prompt 30: Online courses (public) (online_courses) Module Suite', () => {
  let app: INestApplication;

  let collegeAId: string;
  let collegeBId: string;
  let ownerEmpAId: string;
  let ownerEmpBId: string;
  let instituteOnlyCourseAId: string;

  let adminAToken: string;
  let viewerAToken: string;
  let coordinatorAToken: string;
  let noAccessAToken: string;
  let adminBToken: string;

  const state: Record<string, any> = {};

  const asA = (req: request.Test, token = adminAToken) =>
    req.set('Host', HOST_A).set('Authorization', `Bearer ${token}`);
  const asB = (req: request.Test, token = adminBToken) =>
    req.set('Host', HOST_B).set('Authorization', `Bearer ${token}`);
  const pubA = (req: request.Test, learnerToken?: string) => {
    const r = req.set('Host', HOST_A);
    return learnerToken ? r.set('Authorization', `Bearer ${learnerToken}`) : r;
  };
  const pubB = (req: request.Test, learnerToken?: string) => {
    const r = req.set('Host', HOST_B);
    return learnerToken ? r.set('Authorization', `Bearer ${learnerToken}`) : r;
  };

  beforeAll(async () => {
    const pwHash = await bcrypt.hash('Password@123', 10);

    await withPlatformTransaction(async ({ query }) => {
      await cleanupOnlineCoursesTestColleges(query);

      // ----------------- COLLEGE A (Autonomous, starts with online_courses OFF) -----------------
      const instA = await query(
        `INSERT INTO institution (code, name, type, status)
         VALUES ('test_oc_a', 'Online Courses Autonomous College A', 'autonomous_college', 'active')
         RETURNING id`
      );
      collegeAId = String(instA.rows[0].id);
      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeAId,
        HOST_A,
      ]);
      // Enable prerequisite 'lms', leave 'online_courses' disabled initially
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled) VALUES ($1, 'lms', true)`,
        [collegeAId]
      );

      const deptA = await query(
        `INSERT INTO department (institution_id, code, name)
         VALUES ($1, 'CSE', 'Computer Science & Engineering') RETURNING id`,
        [collegeAId]
      );

      const pAdminA = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Meera', 'Nair', 'admin@oc-a.test') RETURNING id`,
        [collegeAId]
      );
      const uAdminA = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin@oc-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pAdminA.rows[0].id, pwHash]
      );
      const empA = await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type)
         VALUES ($1, $2, 'EMP-OCA-01', $3, 'Professor', 'teaching') RETURNING id`,
        [collegeAId, pAdminA.rows[0].id, deptA.rows[0].id]
      );
      ownerEmpAId = String(empA.rows[0].id);

      // Viewer user (read-only permissions)
      const pViewerA = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Vikram', 'Viewer', 'viewer@oc-a.test') RETURNING id`,
        [collegeAId]
      );
      const uViewerA = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'viewer@oc-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pViewerA.rows[0].id, pwHash]
      );

      // Coordinator user (full online_courses permissions)
      const pCoordA = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Priya', 'Coordinator', 'coord@oc-a.test') RETURNING id`,
        [collegeAId]
      );
      const uCoordA = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'coord@oc-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pCoordA.rows[0].id, pwHash]
      );

      // No-access user
      const pNoAccA = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Nitin', 'Library', 'noaccess@oc-a.test') RETURNING id`,
        [collegeAId]
      );
      const uNoAccA = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'noaccess@oc-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pNoAccA.rows[0].id, pwHash]
      );

      // Seed an internal 'institute' visibility LMS course in College A to prove it never leaks publicly
      const instOnlyRes = await query(
        `INSERT INTO lms_course (institution_id, title, description, owner_id, is_published, visibility, self_enrol)
         VALUES ($1, 'Internal Faculty Senate Confidentiality Briefing', 'Private internal course', $2, true, 'institute', false)
         RETURNING id`,
        [collegeAId, ownerEmpAId]
      );
      instituteOnlyCourseAId = String(instOnlyRes.rows[0].id);

      // ----------------- COLLEGE B (Affiliated, with online_courses ON) -----------------
      const instB = await query(
        `INSERT INTO institution (code, name, type, status)
         VALUES ('test_oc_b', 'Online Courses Affiliated College B', 'affiliated_college', 'active')
         RETURNING id`
      );
      collegeBId = String(instB.rows[0].id);
      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeBId,
        HOST_B,
      ]);
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'lms', true), ($1, 'online_courses', true)`,
        [collegeBId]
      );

      const deptB = await query(
        `INSERT INTO department (institution_id, code, name)
         VALUES ($1, 'IT', 'Information Technology') RETURNING id`,
        [collegeBId]
      );
      const pAdminB = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Arjun', 'Kulkarni', 'admin@oc-b.test') RETURNING id`,
        [collegeBId]
      );
      const uAdminB = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin@oc-b.test', $3, 'active') RETURNING id`,
        [collegeBId, pAdminB.rows[0].id, pwHash]
      );
      const empB = await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type)
         VALUES ($1, $2, 'EMP-OCB-01', $3, 'Associate Professor', 'teaching') RETURNING id`,
        [collegeBId, pAdminB.rows[0].id, deptB.rows[0].id]
      );
      ownerEmpBId = String(empB.rows[0].id);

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

      viewerAToken = jwt.sign(
        {
          userId: String(uViewerA.rows[0].id),
          institutionId: collegeAId,
          roles: ['Online Courses Auditor'],
          permissions: [
            'online_courses.lms_course.view',
            'online_courses.external_learner.view',
            'online_courses.lms_enrollment.view',
          ],
        },
        JWT_SECRET,
        { expiresIn: '2h' }
      );

      coordinatorAToken = jwt.sign(
        {
          userId: String(uCoordA.rows[0].id),
          institutionId: collegeAId,
          roles: ['Online Courses Coordinator'],
          permissions: [
            'online_courses.lms_course.view',
            'online_courses.lms_course.create',
            'online_courses.lms_course.update',
            'online_courses.lms_course.delete',
            'online_courses.lms_course.export',
            'online_courses.external_learner.view',
            'online_courses.external_learner.create',
            'online_courses.external_learner.update',
            'online_courses.external_learner.delete',
            'online_courses.external_learner.export',
            'online_courses.lms_enrollment.view',
            'online_courses.lms_enrollment.create',
            'online_courses.lms_enrollment.update',
            'online_courses.lms_enrollment.delete',
            'online_courses.lms_enrollment.export',
            'online_courses.settings.configure',
          ],
        },
        JWT_SECRET,
        { expiresIn: '2h' }
      );

      noAccessAToken = jwt.sign(
        {
          userId: String(uNoAccA.rows[0].id),
          institutionId: collegeAId,
          roles: ['Library Staff'],
          permissions: ['library.book.view'],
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
    });

    app = await NestFactory.create(AppModule, { logger: false });
    app.setGlobalPrefix('api/v1');
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidUnknownValues: false,
      })
    );
    await app.init();
  });

  afterAll(async () => {
    if (app) await app.close();
    try {
      await withPlatformTransaction(async ({ query }) => {
        await cleanupOnlineCoursesTestColleges(query);
      });
    } catch {
      // ignore cleanup errors
    }
    await closePools();
  });

  // =========================================================================
  // 1. MODULE CATALOG, MODULE SWITCH OFF/ON & NAVIGATION VISIBILITY
  // =========================================================================

  it('1. Module catalogue registers online_courses as non-core in academics suite requiring lms', async () => {
    await withPlatformTransaction(async ({ query }) => {
      const cat = await query(
        `SELECT code, name, suite, requires, institution_types, is_core
         FROM module_catalog WHERE code = 'online_courses'`
      );
      expect(cat.rows.length).toBe(1);
      expect(cat.rows[0].suite).toBe('academics');
      expect(cat.rows[0].is_core).toBe(false);
      expect(cat.rows[0].requires).toContain('lms');
    });
  });

  it('2. When online_courses is switched OFF, navigation hides it and BOTH admin and public endpoints return 403 MODULE_DISABLED', async () => {
    const navOff = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    expect(navOff.status).toBe(200);
    const allCodesOff = (navOff.body.suites || []).flatMap((s: any) =>
      s.modules.map((m: any) => m.code)
    );
    expect(allCodesOff).not.toContain('online_courses');

    const adminOff = await asA(request(app.getHttpServer()).get(`${BASE}/dashboard`));
    expect(adminOff.status).toBe(403);
    expect(adminOff.body.code).toBe('MODULE_DISABLED');

    const pubCatOff = await pubA(request(app.getHttpServer()).get(`${BASE}/public/catalogue`));
    expect(pubCatOff.status).toBe(403);
    expect(pubCatOff.body.code).toBe('MODULE_DISABLED');

    const pubSignupOff = await pubA(
      request(app.getHttpServer())
        .post(`${BASE}/public/signup`)
        .send({ name: 'Blocked Learner', email: 'blocked@example.in', password: 'Password@123' })
    );
    expect(pubSignupOff.status).toBe(403);
    expect(pubSignupOff.body.code).toBe('MODULE_DISABLED');

    // Switch online_courses ON for College A
    await withPlatformTransaction(async ({ query }) => {
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'online_courses', true)
         ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
        [collegeAId]
      );
    });

    const navOn = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    expect(navOn.status).toBe(200);
    const allModulesOn = (navOn.body.suites || []).flatMap((s: any) => s.modules);
    const ocMod = allModulesOn.find((m: any) => m.code === 'online_courses');
    expect(ocMod).toBeDefined();
    expect(ocMod.path).toBe('/online-courses');
  });

  // =========================================================================
  // 2. ROLE PERMISSIONS ENFORCEMENT
  // =========================================================================

  it('3. Permission enforcement per role: no-access gets 403, read-only viewer cannot mutate/export, coordinator succeeds', async () => {
    const noAcc = await asA(request(app.getHttpServer()).get(`${BASE}/dashboard`), noAccessAToken);
    expect(noAcc.status).toBe(403);
    expect(noAcc.body.code).toBe('MODULE_ACCESS_DENIED');

    const viewerRead = await asA(request(app.getHttpServer()).get(`${BASE}/dashboard`), viewerAToken);
    expect(viewerRead.status).toBe(200);

    const viewerCreate = await asA(
      request(app.getHttpServer()).post(`${BASE}/courses`).send({ title: 'Unauthorized Course' }),
      viewerAToken
    );
    expect(viewerCreate.status).toBe(403);
    expect(viewerCreate.body.code).toBe('PERMISSION_DENIED');

    const viewerExport = await asA(
      request(app.getHttpServer()).get(`${BASE}/courses/export`),
      viewerAToken
    );
    expect(viewerExport.status).toBe(403);
    expect(viewerExport.body.code).toBe('PERMISSION_DENIED');

    const viewerSettings = await asA(
      request(app.getHttpServer())
        .put(`${BASE}/settings`)
        .send({ allow_public_signup: false }),
      viewerAToken
    );
    expect(viewerSettings.status).toBe(403);
    expect(viewerSettings.body.code).toBe('PERMISSION_DENIED');

    const coordRead = await asA(
      request(app.getHttpServer()).get(`${BASE}/dashboard`),
      coordinatorAToken
    );
    expect(coordRead.status).toBe(200);
  });

  // =========================================================================
  // 3. CREATE COURSES, CURRICULUM, VISIBILITY & SLUG UNIQUENESS
  // =========================================================================

  it('4. Admin/Coordinator creates published & draft public/global courses, enforces slug uniqueness, and hides draft/institute courses from public catalogue', async () => {
    // 1. Create published sequential public course with 2 starter lessons
    const c1Res = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/courses`)
        .send({
          title: 'Applied Data Science & Machine Learning',
          description: 'Public certificate course for external learners.',
          visibility: 'public',
          public_slug: 'oc-a-applied-data-science',
          owner_id: ownerEmpAId,
          self_enrol: true,
          is_published: true,
          config: {
            category: 'Data Science',
            level: 'Beginner',
            duration_hours: 20,
            sequential_unlock: true,
          },
          starter_units: [
            {
              title: 'Unit 1: Statistical Foundations',
              lessons: [
                {
                  title: 'Lesson 1: Exploratory Data Analysis',
                  kind: 'url',
                  url: 'https://campus-erp.edu.in/ds/eda',
                },
                {
                  title: 'Lesson 2: Supervised Classification',
                  kind: 'url',
                  url: 'https://campus-erp.edu.in/ds/classification',
                },
              ],
            },
          ],
        }),
      coordinatorAToken
    );
    expect(c1Res.status).toBe(201);
    expect(c1Res.body.public_slug).toBe('oc-a-applied-data-science');
    expect(c1Res.body.modules.length).toBe(1);
    expect(c1Res.body.modules[0].contents.length).toBe(2);
    state.course1Id = c1Res.body.id;
    state.lesson1Id = c1Res.body.modules[0].contents[0].id;
    state.lesson2Id = c1Res.body.modules[0].contents[1].id;

    // 2. Duplicate public_slug rejected with 409 DUPLICATE_PUBLIC_SLUG
    const dupSlug = await asA(
      request(app.getHttpServer()).post(`${BASE}/courses`).send({
        title: 'Another Course With Same Slug',
        public_slug: 'oc-a-applied-data-science',
        visibility: 'public',
      })
    );
    expect(dupSlug.status).toBe(409);
    expect(dupSlug.body.code).toBe('DUPLICATE_PUBLIC_SLUG');

    // 3. Create unpublished draft global course + invite-only (self_enrol=false) published course
    const draftRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/courses`).send({
        title: 'Draft Quantum Computing Workshop',
        visibility: 'global',
        public_slug: 'oc-a-draft-quantum',
        is_published: false,
        self_enrol: true,
      })
    );
    expect(draftRes.status).toBe(201);
    state.draftCourseId = draftRes.body.id;

    const inviteRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/courses`).send({
        title: 'Executive Cyber Law Symposium (Invite Only)',
        visibility: 'public',
        public_slug: 'oc-a-invite-cyber-law',
        is_published: true,
        self_enrol: false,
      })
    );
    expect(inviteRes.status).toBe(201);
    state.inviteCourseId = inviteRes.body.id;

    // 4. Verify QR endpoint
    const qrRes = await asA(
      request(app.getHttpServer()).get(`${BASE}/courses/${state.course1Id}/qr`)
    );
    expect(qrRes.status).toBe(200);
    expect(qrRes.body.public_url).toBe('/public/courses/oc-a-applied-data-science');
    expect(qrRes.body.qr_svg).toContain('<svg');

    // 5. Public catalogue ONLY lists published public/global courses (never draft or institute-only!)
    const pubCat = await pubA(request(app.getHttpServer()).get(`${BASE}/public/catalogue`));
    expect(pubCat.status).toBe(200);
    const pubTitles = pubCat.body.data.map((c: any) => c.title);
    expect(pubTitles).toContain('Applied Data Science & Machine Learning');
    expect(pubTitles).toContain('Executive Cyber Law Symposium (Invite Only)');
    expect(pubTitles).not.toContain('Draft Quantum Computing Workshop');
    expect(pubTitles).not.toContain('Internal Faculty Senate Confidentiality Briefing');

    // Draft slug returns 404 on public course detail endpoint
    const draftPublic = await pubA(
      request(app.getHttpServer()).get(`${BASE}/public/courses/oc-a-draft-quantum`)
    );
    expect(draftPublic.status).toBe(404);
    expect(draftPublic.body.code).toBe('PUBLIC_COURSE_NOT_FOUND');
  });

  // =========================================================================
  // 4. EXTERNAL LEARNER SIGN-UP, SETTINGS RULES, LOG-IN & SELF-ENROLMENT
  // =========================================================================

  it('5. Public sign-up enforces settings rules, hashes passwords, rejects duplicates, and rejects learner tokens on admin routes', async () => {
    // 1. Disable public sign-up via settings -> verify 403 SIGNUP_DISABLED
    await asA(
      request(app.getHttpServer())
        .put(`${BASE}/settings`)
        .send({ allow_public_signup: false, require_phone_on_signup: true }),
      coordinatorAToken
    ).expect(200);

    const closedSignup = await pubA(
      request(app.getHttpServer()).post(`${BASE}/public/signup`).send({
        name: 'Aarav External',
        email: 'aarav.ext@example.in',
        phone: '+919820012345',
        password: 'StrongPassword@1',
      })
    );
    expect(closedSignup.status).toBe(403);
    expect(closedSignup.body.code).toBe('SIGNUP_DISABLED');

    // 2. Re-open public sign-up with require_phone_on_signup = true
    await asA(
      request(app.getHttpServer())
        .put(`${BASE}/settings`)
        .send({ allow_public_signup: true, require_phone_on_signup: true }),
      coordinatorAToken
    ).expect(200);

    const missingPhone = await pubA(
      request(app.getHttpServer()).post(`${BASE}/public/signup`).send({
        name: 'Aarav External',
        email: 'aarav.ext@example.in',
        password: 'StrongPassword@1',
      })
    );
    expect(missingPhone.status).toBe(400);
    expect(missingPhone.body.code).toBe('PHONE_REQUIRED');

    // 3. Weak password rejected
    const weakPw = await pubA(
      request(app.getHttpServer()).post(`${BASE}/public/signup`).send({
        name: 'Aarav External',
        email: 'aarav.ext@example.in',
        phone: '+919820012345',
        password: 'short',
      })
    );
    expect(weakPw.status).toBe(400);
    expect(weakPw.body.code).toBe('WEAK_PASSWORD');

    // 4. Valid sign-up with instant course_slug enrolment
    const okSignup = await pubA(
      request(app.getHttpServer()).post(`${BASE}/public/signup`).send({
        name: 'Aarav External',
        email: 'aarav.ext@example.in',
        phone: '+919820012345',
        password: 'StrongPassword@1',
        course_slug: 'oc-a-applied-data-science',
      })
    );
    expect(okSignup.status).toBe(201);
    expect(okSignup.body.token).toBeTruthy();
    expect(okSignup.body.learner.email).toBe('aarav.ext@example.in');
    expect(okSignup.body.learner.password_hash).toBeUndefined();
    expect(okSignup.body.enrolled_course.public_slug).toBe('oc-a-applied-data-science');
    state.learnerAToken = okSignup.body.token;
    state.learnerAId = okSignup.body.learner.id;
    state.enrollmentAId = okSignup.body.enrolled_course.enrollment_id;

    // Reset require_phone_on_signup back to false
    await asA(
      request(app.getHttpServer())
        .put(`${BASE}/settings`)
        .send({ require_phone_on_signup: false }),
      coordinatorAToken
    ).expect(200);

    // 5. Duplicate sign-up email in same college rejected with 409
    const dupEmail = await pubA(
      request(app.getHttpServer()).post(`${BASE}/public/signup`).send({
        name: 'Aarav Duplicate',
        email: 'AARAV.EXT@EXAMPLE.IN',
        password: 'StrongPassword@1',
      })
    );
    expect(dupEmail.status).toBe(409);
    expect(dupEmail.body.code).toBe('LEARNER_EMAIL_EXISTS');

    // 6. Verify password_hash is stored as bcrypt hash in DB, never plaintext, and never returned in admin GET /learners
    await withTenantTransaction(collegeAId, async ({ query }) => {
      const dbRow = await query(`SELECT password_hash FROM external_learner WHERE id = $1`, [
        Number(state.learnerAId),
      ]);
      expect(dbRow.rows[0].password_hash).not.toBe('StrongPassword@1');
      expect(dbRow.rows[0].password_hash.startsWith('$2')).toBe(true);
    });

    const adminListLearners = await asA(request(app.getHttpServer()).get(`${BASE}/learners`));
    expect(adminListLearners.status).toBe(200);
    expect(adminListLearners.body.data[0].password_hash).toBeUndefined();
    expect(adminListLearners.body.data[0].has_password).toBe(true);

    // 7. External learner token CANNOT access admin endpoints
    const learnerOnAdmin = await request(app.getHttpServer())
      .get(`${BASE}/learners`)
      .set('Host', HOST_A)
      .set('Authorization', `Bearer ${state.learnerAToken}`);
    expect(learnerOnAdmin.status).toBe(403);
  });

  it('6. Public log-in, self-enrolment business rules, sequential lesson player, rating, and completion certificate PDF', async () => {
    // 1. Invalid password rejected with 401
    const badLogin = await pubA(
      request(app.getHttpServer())
        .post(`${BASE}/public/login`)
        .send({ email: 'aarav.ext@example.in', password: 'WrongPassword@99' })
    );
    expect(badLogin.status).toBe(401);
    expect(badLogin.body.code).toBe('INVALID_LEARNER_CREDENTIALS');

    // 2. Valid login returns learner JWT + summary
    const okLogin = await pubA(
      request(app.getHttpServer())
        .post(`${BASE}/public/login`)
        .send({ email: 'aarav.ext@example.in', password: 'StrongPassword@1' })
    );
    expect(okLogin.status).toBe(201);
    expect(okLogin.body.summary.enrollments_count).toBe(1);
    state.learnerAToken = okLogin.body.token;

    // 3. Duplicate self-enrol rejected with 409 ALREADY_ENROLLED
    const dupEnroll = await pubA(
      request(app.getHttpServer()).post(`${BASE}/public/courses/oc-a-applied-data-science/enroll`),
      state.learnerAToken
    );
    expect(dupEnroll.status).toBe(409);
    expect(dupEnroll.body.code).toBe('ALREADY_ENROLLED');

    // 4. Invite-only course (self_enrol = false) rejects self-enrolment with 403 SELF_ENROL_DISABLED
    const closedEnroll = await pubA(
      request(app.getHttpServer()).post(`${BASE}/public/courses/oc-a-invite-cyber-law/enroll`),
      state.learnerAToken
    );
    expect(closedEnroll.status).toBe(403);
    expect(closedEnroll.body.code).toBe('SELF_ENROL_DISABLED');

    // 5. Accessing course player for unenrolled course returns 403 NOT_ENROLLED
    const notEnrolledLearn = await pubA(
      request(app.getHttpServer()).get(`${BASE}/public/courses/oc-a-invite-cyber-law/learn`),
      state.learnerAToken
    );
    expect(notEnrolledLearn.status).toBe(403);
    expect(notEnrolledLearn.body.code).toBe('NOT_ENROLLED');

    // 6. Course player returns sequential unlock state & learner watermark
    const playerBefore = await pubA(
      request(app.getHttpServer()).get(`${BASE}/public/courses/oc-a-applied-data-science/learn`),
      state.learnerAToken
    );
    expect(playerBefore.status).toBe(200);
    expect(playerBefore.body.watermark).toContain('aarav.ext@example.in');
    const lessonsBefore = playerBefore.body.modules[0].lessons;
    expect(lessonsBefore[0].is_locked).toBe(false);
    expect(lessonsBefore[1].is_locked).toBe(true);

    // 7. Requesting certificate before 100% completion returns 400 COURSE_NOT_COMPLETED
    const prematureCert = await pubA(
      request(app.getHttpServer()).post(
        `${BASE}/public/enrollments/${state.enrollmentAId}/certificate`
      ),
      state.learnerAToken
    );
    expect(prematureCert.status).toBe(400);
    expect(prematureCert.body.code).toBe('COURSE_NOT_COMPLETED');

    // 8. Complete Lesson 1 -> 50% progress, Lesson 2 unlocks
    const prog1 = await pubA(
      request(app.getHttpServer())
        .post(`${BASE}/public/enrollments/${state.enrollmentAId}/progress`)
        .send({ content_id: state.lesson1Id }),
      state.learnerAToken
    );
    expect(prog1.status).toBe(201);
    expect(Number(prog1.body.enrollment.progress_pct)).toBe(50);

    // 9. Complete Lesson 2 -> 100% progress, completed_at set, certificate auto-issued!
    const prog2 = await pubA(
      request(app.getHttpServer())
        .post(`${BASE}/public/enrollments/${state.enrollmentAId}/progress`)
        .send({ content_id: state.lesson2Id }),
      state.learnerAToken
    );
    expect(prog2.status).toBe(201);
    expect(Number(prog2.body.enrollment.progress_pct)).toBe(100);
    expect(prog2.body.enrollment.completed_at).toBeTruthy();
    expect(prog2.body.certificate.certificate_no).toMatch(/^OCC-\d{5}$/);
    expect(prog2.body.certificate.pdf_base64.startsWith('JVBERi0xLjQ')).toBe(true);

    // 10. Rate completed course 5 stars
    const rateRes = await pubA(
      request(app.getHttpServer())
        .post(`${BASE}/public/courses/oc-a-applied-data-science/rate`)
        .send({ rating: 5, comment: 'Outstanding public data science curriculum!' }),
      state.learnerAToken
    );
    expect(rateRes.status).toBe(201);
    expect(rateRes.body.rating).toBe(5);
  });

  // =========================================================================
  // 5. CSV IMPORTS (TEMPLATE, VALIDATION ERRORS, ROUND-TRIP) & FILTERED EXPORTS
  // =========================================================================

  it('7. Courses, External Learners, and Enrollments support CSV template downloads, validation error CSVs, round-trip imports, and filtered exports', async () => {
    // 1. Templates download
    const cTmpl = await asA(
      request(app.getHttpServer()).get(`${BASE}/courses/import/template`)
    );
    expect(cTmpl.status).toBe(200);
    expect(cTmpl.text).toContain('title,description,visibility,public_slug');

    const lTmpl = await asA(
      request(app.getHttpServer()).get(`${BASE}/learners/import/template`)
    );
    expect(lTmpl.status).toBe(200);
    expect(lTmpl.text).toContain('name,email,phone,password,course_slug');

    const eTmpl = await asA(
      request(app.getHttpServer()).get(`${BASE}/enrollments/import/template`)
    );
    expect(eTmpl.status).toBe(200);
    expect(eTmpl.text).toContain('learner_email,course_slug,progress_pct,points');

    // 2. Import courses with 1 valid row and 1 invalid row -> verify error file download
    const courseImportCsv = [
      'title,description,visibility,public_slug,self_enrol,is_published,owner_email,category,level,duration_hours',
      '"Imported Renewable Energy Course","Solar & Wind Engineering",global,oc-a-imported-energy,true,true,,Sustainability,Intermediate,15',
      ',Missing Title Row,invalid_vis,,,,',
    ].join('\n');

    const cImp = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/courses/import`)
        .send({ csv: courseImportCsv, mode: 'upsert' })
    );
    expect(cImp.status).toBe(201);
    expect(cImp.body.total_rows).toBe(2);
    expect(cImp.body.ok_rows).toBe(1);
    expect(cImp.body.error_rows).toBe(1);

    const errCsv = await asA(
      request(app.getHttpServer()).get(`${BASE}/import-jobs/${cImp.body.import_job_id}/errors`)
    );
    expect(errCsv.status).toBe(200);
    expect(errCsv.text).toContain('row,field,message');
    expect(errCsv.text).toContain('Course title is required');

    // 3. Import external learners with 1 valid row and 1 bad email row
    const learnerImportCsv = [
      'name,email,phone,password,course_slug',
      '"imported Learner Diya",diya.imported@example.in,+919811122233,Learner@2026,',
      '"Broken Email Learner",not-an-email,+919800000000,Learner@2026,',
    ].join('\n');
    const lImp = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/learners/import`)
        .send({ csv: learnerImportCsv, mode: 'upsert' })
    );
    expect(lImp.status).toBe(201);
    expect(lImp.body.ok_rows).toBe(1);
    expect(lImp.body.error_rows).toBe(1);

    // 4. Import enrollments CSV round-trip
    const enrImportCsv = [
      'learner_email,course_slug,progress_pct,points',
      'diya.imported@example.in,oc-a-imported-energy,75,30',
      'unknown@example.in,oc-a-imported-energy,50,10',
    ].join('\n');
    const eImp = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/enrollments/import`)
        .send({ csv: enrImportCsv, mode: 'upsert' })
    );
    expect(eImp.status).toBe(201);
    expect(eImp.body.ok_rows).toBe(1);
    expect(eImp.body.error_rows).toBe(1);

    // 5. Filtered CSV exports match on-screen filters
    const globalExport = await asA(
      request(app.getHttpServer()).get(`${BASE}/courses/export?visibility=global&is_published=true`)
    );
    expect(globalExport.status).toBe(200);
    expect(globalExport.text).toContain('Imported Renewable Energy Course');
    expect(globalExport.text).not.toContain('Applied Data Science & Machine Learning');
    expect(globalExport.text).not.toContain('Draft Quantum Computing Workshop');

    const learnersExport = await asA(
      request(app.getHttpServer()).get(`${BASE}/learners/export?search=diya.imported`)
    );
    expect(learnersExport.status).toBe(200);
    expect(learnersExport.text).toContain('diya.imported@example.in');
    expect(learnersExport.text).not.toContain('aarav.ext@example.in');

    const enrExport = await asA(
      request(app.getHttpServer()).get(`${BASE}/enrollments/export?status=completed`)
    );
    expect(enrExport.status).toBe(200);
    expect(enrExport.text).toContain('aarav.ext@example.in');
    expect(enrExport.text).not.toContain('diya.imported@example.in');
  });

  // =========================================================================
  // 6. EDITABLE DOCUMENT_TEMPLATE, WORKER PDF RENDER, SAFE DELETE & AUDIT LOG
  // =========================================================================

  it('8. Editable document_template customizes PDF print output, worker renders PDF, safe delete unpublishes enrolled courses, and audit_log records all mutations', async () => {
    // 1. Edit certificate document_template
    const tmplList = await asA(request(app.getHttpServer()).get(`${BASE}/templates`));
    expect(tmplList.status).toBe(200);
    const certTmpl = tmplList.body.data.find((t: any) => t.kind === 'certificate');
    expect(certTmpl).toBeDefined();

    const customUpd = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/templates`)
        .send({
          id: certTmpl.id,
          kind: 'certificate',
          name: 'Gold Seal Public Online Certificate',
          orientation: 'landscape',
          body_html:
            '<div><p>GOLD SEAL AWARD: <strong>{{learner_name}}</strong> mastered <strong>{{course_title}}</strong> ({{certificate_no}}).</p></div>',
          is_default: true,
        }),
      coordinatorAToken
    );
    expect(customUpd.status).toBe(201);
    expect(customUpd.body.name).toBe('Gold Seal Public Online Certificate');

    // 2. Print certificate via /print and verify custom template HTML + worker renderDocumentTemplateToPdf
    const printCert = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/print`)
        .send({ print_type: 'certificate', enrollment_id: state.enrollmentAId })
    );
    expect(printCert.status).toBe(201);
    expect(printCert.body.rendered_html).toContain('GOLD SEAL AWARD: <strong>Aarav External</strong>');
    expect(printCert.body.pdf_base64.startsWith('JVBERi0xLjQ')).toBe(true);

    const workerRendered = await renderDocumentTemplateToPdf({
      institutionId: collegeAId,
      exportJobId: printCert.body.export_job_id,
      templateId: printCert.body.template_id,
      reportCode: 'online_courses_certificate',
      orientation: 'landscape',
      renderedHtml: printCert.body.rendered_html,
    });
    expect(workerRendered.status).toBe('done');
    expect(workerRendered.pdfBase64.startsWith('JVBERi0xLjQ')).toBe(true);

    // 3. Delete course WITH enrollments -> safely unpublishes/deactivates instead of hard-deleting
    const delEnrolled = await asA(
      request(app.getHttpServer()).delete(`${BASE}/courses/${state.course1Id}`)
    );
    expect(delEnrolled.status).toBe(200);
    expect(delEnrolled.body.deleted).toBe(false);
    expect(delEnrolled.body.deactivated).toBe(true);

    // Delete course WITHOUT enrollments -> hard-deletes
    const delDraft = await asA(
      request(app.getHttpServer()).delete(`${BASE}/courses/${state.draftCourseId}`)
    );
    expect(delDraft.status).toBe(200);
    expect(delDraft.body.deleted).toBe(true);

    // 4. Verify audit_log captured public signup, public login, self/progress, template update, and course actions
    await withTenantTransaction(collegeAId, async ({ query }) => {
      const audits = await query(
        `SELECT entity, action FROM audit_log WHERE entity LIKE 'online_courses.%'`
      );
      const actions = audits.rows.map((r: any) => `${r.entity}:${r.action}`);
      expect(actions).toContain('online_courses.external_learner:PUBLIC_SIGNUP');
      expect(actions).toContain('online_courses.external_learner:PUBLIC_LOGIN');
      expect(actions).toContain('online_courses.lms_progress:RECORD_PROGRESS');
      expect(actions).toContain('online_courses.document_template:UPDATE');
      expect(actions).toContain('online_courses.lms_course:DEACTIVATE');
      expect(actions).toContain('online_courses.lms_course:DELETE');
    });
  });

  // =========================================================================
  // 7. TWO-COLLEGE TENANT ISOLATION (RLS + ALL ADMIN & PUBLIC ENDPOINTS)
  // =========================================================================

  it('9. Two-college isolation: College B cannot read, mutate, or authenticate against College A rows across lms_course, external_learner, and lms_enrollment', async () => {
    // Re-publish College A course 1 so it is active in College A's public catalogue
    await asA(
      request(app.getHttpServer())
        .post(`${BASE}/courses/${state.course1Id}/publish`)
        .send({ is_published: true, self_enrol: true })
    ).expect(201);

    // 1. Database RLS check from College B's transaction
    await withTenantTransaction(collegeBId, async ({ query }) => {
      const cRows = await query(`SELECT id FROM lms_course WHERE id = $1`, [Number(state.course1Id)]);
      expect(cRows.rows.length).toBe(0);

      const lRows = await query(`SELECT id FROM external_learner WHERE id = $1`, [
        Number(state.learnerAId),
      ]);
      expect(lRows.rows.length).toBe(0);

      const eRows = await query(`SELECT id FROM lms_enrollment WHERE id = $1`, [
        Number(state.enrollmentAId),
      ]);
      expect(eRows.rows.length).toBe(0);

      const updCourse = await query(
        `UPDATE lms_course SET title = 'Cross-Tenant Tamper' WHERE id = $1`,
        [Number(state.course1Id)]
      );
      expect(updCourse.rowCount).toBe(0);

      const delLearner = await query(`DELETE FROM external_learner WHERE id = $1`, [
        Number(state.learnerAId),
      ]);
      expect(delLearner.rowCount).toBe(0);
    });

    // 2. College B admin API sees 0 of College A's courses, learners, and enrollments
    const bDash = await asB(request(app.getHttpServer()).get(`${BASE}/dashboard`));
    expect(bDash.status).toBe(200);
    expect(bDash.body.kpis.total_courses).toBe(0);
    expect(bDash.body.kpis.total_external_learners).toBe(0);
    expect(bDash.body.kpis.total_external_enrollments).toBe(0);

    await asB(request(app.getHttpServer()).get(`${BASE}/courses/${state.course1Id}`)).expect(404);
    await asB(request(app.getHttpServer()).get(`${BASE}/learners/${state.learnerAId}`)).expect(404);
    await asB(
      request(app.getHttpServer()).get(`${BASE}/enrollments/${state.enrollmentAId}`)
    ).expect(404);

    // 3. College B public catalogue & slug lookup cannot see College A's published public course
    const bPubCat = await pubB(request(app.getHttpServer()).get(`${BASE}/public/catalogue`));
    expect(bPubCat.status).toBe(200);
    expect(bPubCat.body.total).toBe(0);

    await pubB(
      request(app.getHttpServer()).get(`${BASE}/public/courses/oc-a-applied-data-science`)
    ).expect(404);

    // 4. College A external learner credentials cannot log in on College B, and College A learner token is rejected on College B with 403 CROSS_TENANT_ACCESS
    await pubB(
      request(app.getHttpServer())
        .post(`${BASE}/public/login`)
        .send({ email: 'aarav.ext@example.in', password: 'StrongPassword@1' })
    ).expect(401);

    const crossTokenMe = await pubB(
      request(app.getHttpServer()).get(`${BASE}/public/me`),
      state.learnerAToken
    );
    expect(crossTokenMe.status).toBe(403);
    expect(crossTokenMe.body.code).toBe('CROSS_TENANT_ACCESS');

    // 5. Same email CAN independently sign up on College B without colliding with College A!
    const bCourse = await asB(
      request(app.getHttpServer()).post(`${BASE}/courses`).send({
        title: 'College B Public Commerce Analytics',
        visibility: 'public',
        public_slug: 'oc-b-commerce-analytics',
        owner_id: ownerEmpBId,
        is_published: true,
        self_enrol: true,
      })
    );
    expect(bCourse.status).toBe(201);

    const bSignup = await pubB(
      request(app.getHttpServer()).post(`${BASE}/public/signup`).send({
        name: 'Aarav On College B',
        email: 'aarav.ext@example.in',
        password: 'CollegeBPassword@1',
        course_slug: 'oc-b-commerce-analytics',
      })
    );
    expect(bSignup.status).toBe(201);
    expect(bSignup.body.enrolled_course.public_slug).toBe('oc-b-commerce-analytics');
  });
});
