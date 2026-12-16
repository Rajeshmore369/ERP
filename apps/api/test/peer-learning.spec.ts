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
const BASE = '/api/v1/peer-learning';
const HOST_A = 'peer-learning-a.test';
const HOST_B = 'peer-learning-b.test';

async function cleanupPeerLearningTestColleges(query: any) {
  const insts = await query(
    "SELECT id FROM institution WHERE code IN ('test_peer_a', 'test_peer_b')"
  );
  const ids = insts.rows.map((r: any) => r.id);
  if (ids.length === 0) return;
  const del = (sql: string) => query(sql, [ids]);

  await del('DELETE FROM audit_log WHERE institution_id = ANY($1)');
  await del('DELETE FROM activity_point WHERE institution_id = ANY($1)');
  await del('DELETE FROM workflow_action WHERE institution_id = ANY($1)');
  await del('DELETE FROM workflow_instance WHERE institution_id = ANY($1)');
  await del('DELETE FROM workflow_definition WHERE institution_id = ANY($1)');
  await del('DELETE FROM peer_session_attendee WHERE institution_id = ANY($1)');
  await del('DELETE FROM peer_session WHERE institution_id = ANY($1)');
  await del('DELETE FROM peer_answer WHERE institution_id = ANY($1)');
  await del('DELETE FROM peer_post WHERE institution_id = ANY($1)');
  await del('DELETE FROM course_offering WHERE institution_id = ANY($1)');
  await del('DELETE FROM course WHERE institution_id = ANY($1)');
  await del('DELETE FROM section WHERE institution_id = ANY($1)');
  await del('DELETE FROM batch WHERE institution_id = ANY($1)');
  await del('DELETE FROM term WHERE institution_id = ANY($1)');
  await del('DELETE FROM academic_year WHERE institution_id = ANY($1)');
  await del('DELETE FROM import_job WHERE institution_id = ANY($1)');
  await del('DELETE FROM export_job WHERE institution_id = ANY($1)');
  await del('DELETE FROM document_template WHERE institution_id = ANY($1)');
  await del('DELETE FROM stored_file WHERE institution_id = ANY($1)');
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

describe('Prompt 31: Peer learning (peer_learning) Module Suite', () => {
  let app: INestApplication;

  let collegeAId: string;
  let collegeBId: string;
  let courseAId: string;
  let offeringAId: string;
  let student1AId: string;
  let student2AId: string;
  let facultyPersonAId: string;
  let student1PersonAId: string;

  let adminAToken: string;
  let facultyAToken: string;
  let student1AToken: string;
  let student2AToken: string;
  let viewerAToken: string;
  let restrictedAToken: string;
  let adminBToken: string;

  const state: Record<string, any> = {};

  const asA = (req: request.Test, token = adminAToken) =>
    req.set('Host', HOST_A).set('Authorization', `Bearer ${token}`);
  const asB = (req: request.Test, token = adminBToken) =>
    req.set('Host', HOST_B).set('Authorization', `Bearer ${token}`);

  beforeAll(async () => {
    const pwHash = await bcrypt.hash('Password@123', 10);

    await withPlatformTransaction(async ({ query }) => {
      await cleanupPeerLearningTestColleges(query);

      // ----------------- COLLEGE A (Autonomous, starts with peer_learning OFF) -----------------
      const instA = await query(
        `INSERT INTO institution (code, name, type, status)
         VALUES ('test_peer_a', 'Peer Learning Autonomous College A', 'autonomous_college', 'active')
         RETURNING id`
      );
      collegeAId = String(instA.rows[0].id);
      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeAId,
        HOST_A,
      ]);

      const ayA = await query(
        `INSERT INTO academic_year (institution_id, label, starts_on, ends_on, is_current)
         VALUES ($1, '2026-27', '2026-06-01', '2027-05-31', true) RETURNING id`,
        [collegeAId]
      );
      const tA = await query(
        `INSERT INTO term (institution_id, academic_year_id, name, seq, starts_on, ends_on)
         VALUES ($1, $2, 'Semester 4', 4, '2026-07-01', '2026-11-30') RETURNING id`,
        [collegeAId, ayA.rows[0].id]
      );
      const dA = await query(
        `INSERT INTO department (institution_id, code, name)
         VALUES ($1, 'CSE', 'Computer Science & Engineering') RETURNING id`,
        [collegeAId]
      );
      const progA = await query(
        `INSERT INTO program (institution_id, department_id, code, name, level, duration_terms, sanctioned_intake, is_active)
         VALUES ($1, $2, 'BTECH-CSE', 'B.Tech Computer Science', 'ug', 8, 120, true) RETURNING id`,
        [collegeAId, dA.rows[0].id]
      );
      const batchA = await query(
        `INSERT INTO batch (institution_id, program_id, start_year, end_year)
         VALUES ($1, $2, 2024, 2028) RETURNING id`,
        [collegeAId, progA.rows[0].id]
      );
      const secA = await query(
        `INSERT INTO section (institution_id, batch_id, term_id, name)
         VALUES ($1, $2, $3, 'Section A') RETURNING id`,
        [collegeAId, batchA.rows[0].id, tA.rows[0].id]
      );
      const cA = await query(
        `INSERT INTO course (institution_id, department_id, code, title, course_type, course_kind, credits)
         VALUES ($1, $2, 'CSE-301', 'Design & Analysis of Algorithms', 'theory', 'theory', 4.0) RETURNING id`,
        [collegeAId, dA.rows[0].id]
      );
      courseAId = String(cA.rows[0].id);
      const offA = await query(
        `INSERT INTO course_offering (institution_id, course_id, term_id, section_id, status)
         VALUES ($1, $2, $3, $4, 'running') RETURNING id`,
        [collegeAId, cA.rows[0].id, tA.rows[0].id, secA.rows[0].id]
      );
      offeringAId = String(offA.rows[0].id);

      // Persons & Accounts in College A
      const pAdmin = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Vikram', 'Dean', 'admin@peer-a.test') RETURNING id`,
        [collegeAId]
      );
      const uAdmin = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin@peer-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pAdmin.rows[0].id, pwHash]
      );

      const pFac = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Meera', 'Nair', 'meera.fac@peer-a.test') RETURNING id`,
        [collegeAId]
      );
      facultyPersonAId = String(pFac.rows[0].id);
      const uFac = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'meera.fac@peer-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pFac.rows[0].id, pwHash]
      );
      await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type)
         VALUES ($1, $2, 'FAC-PA-01', $3, 'Associate Professor', 'teaching')`,
        [collegeAId, pFac.rows[0].id, dA.rows[0].id]
      );

      const pStu1 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Riya', 'Sharma', 'riya.stu@peer-a.test') RETURNING id`,
        [collegeAId]
      );
      student1PersonAId = String(pStu1.rows[0].id);
      const uStu1 = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'riya.stu@peer-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pStu1.rows[0].id, pwHash]
      );
      const s1 = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, roll_no, status)
         VALUES ($1, $2, 'ADM-PA-01', 'CSE-01', 'active') RETURNING id`,
        [collegeAId, pStu1.rows[0].id]
      );
      student1AId = String(s1.rows[0].id);

      const pStu2 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Aarav', 'Desai', 'aarav.stu@peer-a.test') RETURNING id`,
        [collegeAId]
      );
      const uStu2 = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'aarav.stu@peer-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pStu2.rows[0].id, pwHash]
      );
      const s2 = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, roll_no, status)
         VALUES ($1, $2, 'ADM-PA-02', 'CSE-02', 'active') RETURNING id`,
        [collegeAId, pStu2.rows[0].id]
      );
      student2AId = String(s2.rows[0].id);

      const pViewer = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Kiran', 'Observer', 'viewer@peer-a.test') RETURNING id`,
        [collegeAId]
      );
      const uViewer = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'viewer@peer-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pViewer.rows[0].id, pwHash]
      );

      const pRest = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Suresh', 'Hostel', 'hostel@peer-a.test') RETURNING id`,
        [collegeAId]
      );
      const uRest = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'hostel@peer-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pRest.rows[0].id, pwHash]
      );

      // ----------------- COLLEGE B (Affiliated, with peer_learning ON) -----------------
      const instB = await query(
        `INSERT INTO institution (code, name, type, status)
         VALUES ('test_peer_b', 'Peer Learning Affiliated College B', 'affiliated_college', 'active')
         RETURNING id`
      );
      collegeBId = String(instB.rows[0].id);
      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeBId,
        HOST_B,
      ]);
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled) VALUES ($1, 'peer_learning', true)`,
        [collegeBId]
      );

      const pAdminB = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Arjun', 'Kulkarni', 'admin@peer-b.test') RETURNING id`,
        [collegeBId]
      );
      const uAdminB = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin@peer-b.test', $3, 'active') RETURNING id`,
        [collegeBId, pAdminB.rows[0].id, pwHash]
      );

      const studentPerms = [
        'peer_learning.peer_post.view',
        'peer_learning.peer_post.create',
        'peer_learning.peer_post.update',
        'peer_learning.peer_post.delete',
        'peer_learning.peer_answer.view',
        'peer_learning.peer_answer.create',
        'peer_learning.peer_answer.update',
        'peer_learning.peer_answer.delete',
        'peer_learning.peer_session.view',
        'peer_learning.peer_session.create',
        'peer_learning.peer_session_attendee.view',
        'peer_learning.peer_session_attendee.create',
        'peer_learning.peer_session_attendee.update',
      ];

      const facultyPerms = [
        ...studentPerms,
        'peer_learning.peer_post.export',
        'peer_learning.peer_answer.export',
        'peer_learning.peer_session.update',
        'peer_learning.peer_session.export',
        'peer_learning.peer_session.approve',
        'peer_learning.peer_session_attendee.export',
      ];

      adminAToken = jwt.sign(
        {
          userId: String(uAdmin.rows[0].id),
          institutionId: collegeAId,
          roles: ['College admin'],
          permissions: ['*'],
        },
        JWT_SECRET,
        { expiresIn: '2h' }
      );

      facultyAToken = jwt.sign(
        {
          userId: String(uFac.rows[0].id),
          institutionId: collegeAId,
          roles: ['Faculty'],
          permissions: facultyPerms,
        },
        JWT_SECRET,
        { expiresIn: '2h' }
      );

      student1AToken = jwt.sign(
        {
          userId: String(uStu1.rows[0].id),
          institutionId: collegeAId,
          roles: ['Student'],
          permissions: studentPerms,
        },
        JWT_SECRET,
        { expiresIn: '2h' }
      );

      student2AToken = jwt.sign(
        {
          userId: String(uStu2.rows[0].id),
          institutionId: collegeAId,
          roles: ['Student'],
          permissions: studentPerms,
        },
        JWT_SECRET,
        { expiresIn: '2h' }
      );

      viewerAToken = jwt.sign(
        {
          userId: String(uViewer.rows[0].id),
          institutionId: collegeAId,
          roles: ['Peer Auditor'],
          permissions: [
            'peer_learning.peer_post.view',
            'peer_learning.peer_answer.view',
            'peer_learning.peer_session.view',
            'peer_learning.peer_session_attendee.view',
          ],
        },
        JWT_SECRET,
        { expiresIn: '2h' }
      );

      restrictedAToken = jwt.sign(
        {
          userId: String(uRest.rows[0].id),
          institutionId: collegeAId,
          roles: ['Hostel Warden'],
          permissions: ['hostel.room.view'],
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
        await cleanupPeerLearningTestColleges(query);
      });
    } catch {
      // ignore cleanup errors
    }
    await closePools();
  });

  // =========================================================================
  // 1. MODULE SWITCH OFF/ON & NAVIGATION VISIBILITY
  // =========================================================================

  it('1. Hides peer_learning from navigation and returns 403 MODULE_DISABLED when off, then activates cleanly', async () => {
    const navOff = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    expect(navOff.status).toBe(200);
    const codesOff = (navOff.body.suites || []).flatMap((s: any) =>
      s.modules.map((m: any) => m.code)
    );
    expect(codesOff).not.toContain('peer_learning');

    const ovOff = await asA(request(app.getHttpServer()).get(`${BASE}/overview`));
    expect(ovOff.status).toBe(403);
    expect(ovOff.body.code).toBe('MODULE_DISABLED');

    await withPlatformTransaction(async ({ query }) => {
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'peer_learning', true)
         ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
        [collegeAId]
      );
    });

    const navOn = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    expect(navOn.status).toBe(200);
    const modulesOn = (navOn.body.suites || []).flatMap((s: any) => s.modules);
    const plMod = modulesOn.find((m: any) => m.code === 'peer_learning');
    expect(plMod).toBeDefined();
    expect(plMod.path).toBe('/peer-learning');
  });

  // =========================================================================
  // 2. GRANULAR ROLE PERMISSIONS
  // =========================================================================

  it('2. Enforces granular role permissions across Admin, Faculty, Student, Viewer, and Restricted users', async () => {
    const denied = await asA(
      request(app.getHttpServer()).get(`${BASE}/overview`),
      restrictedAToken
    );
    expect(denied.status).toBe(403);
    expect(denied.body.code).toBe('MODULE_ACCESS_DENIED');

    const viewerOk = await asA(request(app.getHttpServer()).get(`${BASE}/overview`), viewerAToken);
    expect(viewerOk.status).toBe(200);

    const viewerPostDenied = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/posts`)
        .send({ title: 'Blocked', body: 'No create perm' }),
      viewerAToken
    );
    expect(viewerPostDenied.status).toBe(403);
    expect(viewerPostDenied.body.code).toBe('PERMISSION_DENIED');

    const studentSettingsDenied = await asA(
      request(app.getHttpServer())
        .put(`${BASE}/settings`)
        .send({ allow_global_posts: false }),
      student1AToken
    );
    expect(studentSettingsDenied.status).toBe(403);
    expect(studentSettingsDenied.body.code).toBe('PERMISSION_DENIED');

    const helpRes = await asA(request(app.getHttpServer()).get(`${BASE}/help`), student1AToken);
    expect(helpRes.status).toBe(200);
    expect(helpRes.body.faculty_app_help.sections.length).toBeGreaterThan(0);
    expect(helpRes.body.student_app_help.sections.length).toBeGreaterThan(0);
  });

  // =========================================================================
  // 3. LOCAL & GLOBAL QUESTIONS, ATTACHMENTS & SCOPE SETTINGS RULE
  // =========================================================================

  it('3. Supports Faculty & Student posting of Local and Global questions with attachments and enforces allow_global_posts setting', async () => {
    // Student 1 posts a Local course question with attachment
    const localRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/posts`)
        .send({
          title: 'How do we prove Bellman-Ford detects negative weight cycles on the V-th pass?',
          body: 'Attached my proof sketch for simple shortest paths of length at most V-1.',
          scope: 'local',
          course_id: courseAId,
          attachments: [
            {
              file_name: 'bellman_ford_sketch.pdf',
              mime_type: 'application/pdf',
              size_bytes: 65536,
            },
          ],
        }),
      student1AToken
    );
    expect(localRes.status).toBe(201);
    expect(localRes.body.scope).toBe('local');
    expect(localRes.body.author_role).toBe('student');
    expect(localRes.body.attachments.length).toBe(1);
    expect(localRes.body.attachments[0].file_name).toBe('bellman_ford_sketch.pdf');
    state.localPostId = localRes.body.id;

    // Faculty posts a Global question
    const globalRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/posts`)
        .send({
          title: 'Reproducible Benchmark Design for Undergraduate Algorithm Capstones',
          body: 'How do your teams standardize input generators and memory profiling?',
          scope: 'global',
          course_id: courseAId,
        }),
      facultyAToken
    );
    expect(globalRes.status).toBe(201);
    expect(globalRes.body.scope).toBe('global');
    expect(globalRes.body.author_role).toBe('faculty');
    state.globalPostId = globalRes.body.id;

    // Disable allow_global_posts -> non-admin global post rejected with 403 GLOBAL_POSTS_DISABLED
    await asA(
      request(app.getHttpServer()).put(`${BASE}/settings`).send({ allow_global_posts: false })
    ).expect(200);

    const blockedGlobal = await asA(
      request(app.getHttpServer()).post(`${BASE}/posts`).send({
        title: 'Blocked Global Question',
        body: 'Should be blocked while allow_global_posts is false',
        scope: 'global',
      }),
      student2AToken
    );
    expect(blockedGlobal.status).toBe(403);
    expect(blockedGlobal.body.code).toBe('GLOBAL_POSTS_DISABLED');

    // Re-enable allow_global_posts
    await asA(
      request(app.getHttpServer()).put(`${BASE}/settings`).send({ allow_global_posts: true })
    ).expect(200);

    // Verify Global vs Local filtering
    const globList = await asA(
      request(app.getHttpServer()).get(`${BASE}/posts?scope=global`),
      student2AToken
    );
    expect(globList.status).toBe(200);
    expect(globList.body.total).toBe(1);
    expect(globList.body.data[0].id).toBe(state.globalPostId);

    const locList = await asA(
      request(app.getHttpServer()).get(`${BASE}/posts?scope=local`),
      facultyAToken
    );
    expect(locList.status).toBe(200);
    expect(locList.body.total).toBe(1);
    expect(locList.body.data[0].id).toBe(state.localPostId);
  });

  // =========================================================================
  // 4. ANSWERS, AUTHORSHIP OWNERSHIP ("MY POSTS" / "MY ANSWERS"), UPVOTE & ACCEPT
  // =========================================================================

  it('4. Enforces My Posts/Answers ownership, prevents self-upvotes, restricts solution acceptance, awards activity points, and blocks answers on closed posts', async () => {
    // 1. Faculty and Student 2 post answers to Student 1's local question
    const ansFac = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/posts/${state.localPostId}/answers`)
        .send({
          body: 'Any acyclic shortest path has at most V-1 edges; if an edge relaxes on pass V, an ancestor cycle of negative total weight must exist.',
        }),
      facultyAToken
    );
    expect(ansFac.status).toBe(201);
    expect(ansFac.body.author_role).toBe('faculty');
    state.facAnswerId = ansFac.body.id;

    const ansStu2 = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/posts/${state.localPostId}/answers`)
        .send({
          body: 'Follow parent pointers V steps back from the relaxed vertex to extract a vertex guaranteed to lie inside the negative cycle.',
        }),
      student2AToken
    );
    expect(ansStu2.status).toBe(201);
    state.stu2AnswerId = ansStu2.body.id;

    // 2. Ownership checks: Student 2 cannot edit Student 1's post or Faculty's answer
    const unauthorizedPostEdit = await asA(
      request(app.getHttpServer())
        .put(`${BASE}/posts/${state.localPostId}`)
        .send({ title: 'Tampered Title' }),
      student2AToken
    );
    expect(unauthorizedPostEdit.status).toBe(403);
    expect(unauthorizedPostEdit.body.code).toBe('NOT_POST_AUTHOR');

    const unauthorizedAnsEdit = await asA(
      request(app.getHttpServer())
        .put(`${BASE}/answers/${state.facAnswerId}`)
        .send({ body: 'Tampered Answer' }),
      student2AToken
    );
    expect(unauthorizedAnsEdit.status).toBe(403);
    expect(unauthorizedAnsEdit.body.code).toBe('NOT_ANSWER_AUTHOR');

    // Student 1 CAN edit their own post ("View/ Edit My Posts")
    const okOwnEdit = await asA(
      request(app.getHttpServer())
        .put(`${BASE}/posts/${state.localPostId}`)
        .send({
          title: 'How do we prove Bellman-Ford detects negative weight cycles on pass V? (Updated)',
        }),
      student1AToken
    );
    expect(okOwnEdit.status).toBe(200);
    expect(okOwnEdit.body.title).toContain('(Updated)');

    // 3. Upvote rules: Faculty cannot upvote own answer, Student 1 can upvote Faculty's answer
    const selfUpvote = await asA(
      request(app.getHttpServer()).post(`${BASE}/answers/${state.facAnswerId}/upvote`),
      facultyAToken
    );
    expect(selfUpvote.status).toBe(400);
    expect(selfUpvote.body.code).toBe('CANNOT_UPVOTE_OWN_ANSWER');

    const okUpvote = await asA(
      request(app.getHttpServer()).post(`${BASE}/answers/${state.facAnswerId}/upvote`),
      student1AToken
    );
    expect(okUpvote.status).toBe(201);
    expect(okUpvote.body.upvotes).toBe(1);

    // 4. Accept answer rules: Student 2 (not question author, not faculty) cannot accept answer on Student 1's post
    const badAccept = await asA(
      request(app.getHttpServer()).post(`${BASE}/answers/${state.facAnswerId}/accept`),
      student2AToken
    );
    expect(badAccept.status).toBe(403);
    expect(badAccept.body.code).toBe('CANNOT_ACCEPT_ANSWER');

    // Student 1 (question author) accepts Faculty's answer -> awards activity_point to Faculty!
    const okAccept = await asA(
      request(app.getHttpServer()).post(`${BASE}/answers/${state.facAnswerId}/accept`),
      student1AToken
    );
    expect(okAccept.status).toBe(201);
    expect(okAccept.body.is_accepted).toBe(true);

    // Accepting Student 2's answer next unsets previous accepted answer so at most 1 is_accepted per post
    await asA(
      request(app.getHttpServer()).post(`${BASE}/answers/${state.stu2AnswerId}/accept`),
      facultyAToken
    ).expect(201);

    const detailCheck = await asA(
      request(app.getHttpServer()).get(`${BASE}/posts/${state.localPostId}`),
      student1AToken
    );
    const acceptedList = detailCheck.body.answers.filter((a: any) => a.is_accepted);
    expect(acceptedList.length).toBe(1);
    expect(acceptedList[0].id).toBe(state.stu2AnswerId);

    await withTenantTransaction(collegeAId, async ({ query }) => {
      const pts = await query(
        `SELECT points FROM activity_point WHERE person_id = $1 AND source = 'peer_answer'`,
        [Number(facultyPersonAId)]
      );
      expect(pts.rows.length).toBe(1);
      expect(pts.rows[0].points).toBe(10);
    });

    // 5. My Workspace endpoint returns own posts & own answers cleanly
    const stu1Ws = await asA(
      request(app.getHttpServer()).get(`${BASE}/my/workspace`),
      student1AToken
    );
    expect(stu1Ws.status).toBe(200);
    expect(stu1Ws.body.my_posts.length).toBe(1);

    const facWs = await asA(
      request(app.getHttpServer()).get(`${BASE}/my/workspace`),
      facultyAToken
    );
    expect(facWs.status).toBe(200);
    expect(facWs.body.my_posts.length).toBe(1);
    expect(facWs.body.my_answers.length).toBe(1);

    // 6. Closing/deactivating a post blocks new answers with 400 POST_INACTIVE
    await asA(
      request(app.getHttpServer())
        .post(`${BASE}/posts/${state.localPostId}/toggle-active`)
        .send({ is_active: false }),
      student1AToken
    ).expect(201);

    const closedAns = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/posts/${state.localPostId}/answers`)
        .send({ body: 'Late answer on closed post' }),
      student2AToken
    );
    expect(closedAns.status).toBe(400);
    expect(closedAns.body.code).toBe('POST_INACTIVE');

    // Reopen post
    await asA(
      request(app.getHttpServer())
        .post(`${BASE}/posts/${state.localPostId}/toggle-active`)
        .send({ is_active: true }),
      student1AToken
    ).expect(201);
  });

  // =========================================================================
  // 5. PEER TUTORING SESSIONS, WORKFLOW APPROVAL & ATTENDEE RATINGS
  // =========================================================================

  it('5. Manages student-led peer_session, blocks tutor self-attendance, approves via workflow engine, and awards activity_point', async () => {
    // Student 1 schedules a peer tutoring session
    const sessRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/sessions`).send({
        offering_id: offeringAId,
        topic: 'Peer Study Group: Dynamic Programming & Shortest Paths',
        held_at: '2026-12-20T11:00:00.000Z',
      }),
      student1AToken
    );
    expect(sessRes.status).toBe(201);
    expect(sessRes.body.tutor_student_id).toBe(student1AId);
    expect(sessRes.body.approved_by).toBeNull();
    expect(sessRes.body.workflow.status).toBe('pending');
    state.session1Id = sessRes.body.id;

    // Tutor cannot register as attendee of their own session
    const selfAttend = await asA(
      request(app.getHttpServer()).post(`${BASE}/attendees`).send({
        session_id: state.session1Id,
        student_id: student1AId,
        rating: 5,
      }),
      student1AToken
    );
    expect(selfAttend.status).toBe(400);
    expect(selfAttend.body.code).toBe('TUTOR_CANNOT_BE_ATTENDEE');

    // Student 2 attends and rates 5 stars
    const okAttend = await asA(
      request(app.getHttpServer()).post(`${BASE}/attendees`).send({
        session_id: state.session1Id,
        rating: 5,
      }),
      student2AToken
    );
    expect(okAttend.status).toBe(201);
    expect(okAttend.body.rating).toBe(5);

    // Student lacks peer_session.approve permission
    const stuApprove = await asA(
      request(app.getHttpServer()).post(`${BASE}/sessions/${state.session1Id}/approve`).send({}),
      student1AToken
    );
    expect(stuApprove.status).toBe(403);
    expect(stuApprove.body.code).toBe('PERMISSION_DENIED');

    // Faculty approves session via workflow -> sets approved_by & awards 20 activity_points to tutor
    const facApprove = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/sessions/${state.session1Id}/approve`)
        .send({ decision: 'approved', remark: 'Verified study group attendance and notes.' }),
      facultyAToken
    );
    expect(facApprove.status).toBe(201);
    expect(facApprove.body.approved_by).toBeTruthy();
    expect(facApprove.body.workflow.status).toBe('approved');

    await withTenantTransaction(collegeAId, async ({ query }) => {
      const pts = await query(
        `SELECT points FROM activity_point WHERE person_id = $1 AND source = 'peer_session'`,
        [Number(student1PersonAId)]
      );
      expect(pts.rows.length).toBe(1);
      expect(pts.rows[0].points).toBe(20);
    });
  });

  // =========================================================================
  // 6. CSV IMPORTS, ERROR CSV DOWNLOADS, FILTERED EXPORTS & WORKER PDF PRINT
  // =========================================================================

  it('6. Supports CSV templates, validation error CSVs, round-trip imports, filtered exports, editable document_template PDF in worker, and audit_log', async () => {
    // Templates
    await asA(request(app.getHttpServer()).get(`${BASE}/posts/import/template`)).expect(200);
    await asA(request(app.getHttpServer()).get(`${BASE}/answers/import/template`)).expect(200);
    await asA(request(app.getHttpServer()).get(`${BASE}/sessions/import/template`)).expect(200);
    await asA(request(app.getHttpServer()).get(`${BASE}/attendees/import/template`)).expect(200);

    // Import posts with 1 valid row and 1 invalid scope row
    const postCsv = [
      'title,body,scope,course_code,is_active',
      '"Imported NP-Completeness Reduction Question","How do we reduce 3-SAT to Vertex Cover?",global,CSE-301,true',
      '"Invalid Scope Question","Body text",invalid_scope,,true',
    ].join('\n');

    const pImp = await asA(
      request(app.getHttpServer()).post(`${BASE}/posts/import`).send({ csv: postCsv })
    );
    expect(pImp.status).toBe(201);
    expect(pImp.body.ok_rows).toBe(1);
    expect(pImp.body.error_rows).toBe(1);

    const errCsv = await asA(
      request(app.getHttpServer()).get(`${BASE}/import-jobs/${pImp.body.import_job_id}/errors`)
    );
    expect(errCsv.status).toBe(200);
    expect(errCsv.text).toContain("Must be 'local' or 'global'");

    // Import answers, sessions, and attendees round-trips
    const ansCsv = [
      'post_id,body,is_accepted,upvotes',
      `${state.globalPostId},"Imported reproducible benchmark checklist.",false,3`,
      '99999999,"Missing post row",false,0',
    ].join('\n');
    const aImp = await asA(
      request(app.getHttpServer()).post(`${BASE}/answers/import`).send({ csv: ansCsv })
    );
    expect(aImp.status).toBe(201);
    expect(aImp.body.ok_rows).toBe(1);
    expect(aImp.body.error_rows).toBe(1);

    const sessCsv = [
      'tutor_admission_no,topic,held_at,offering_id',
      `ADM-PA-01,"Imported Greedy Algorithms Revision Circle",2026-12-24T10:00:00Z,${offeringAId}`,
      'UNKNOWN-ADM,"Invalid Tutor",2026-12-24T10:00:00Z,',
    ].join('\n');
    const sImp = await asA(
      request(app.getHttpServer()).post(`${BASE}/sessions/import`).send({ csv: sessCsv })
    );
    expect(sImp.status).toBe(201);
    expect(sImp.body.ok_rows).toBe(1);
    expect(sImp.body.error_rows).toBe(1);

    // Filtered CSV export matches scope=global
    const globalCsvExp = await asA(
      request(app.getHttpServer()).get(`${BASE}/posts/export?scope=global`),
      facultyAToken
    );
    expect(globalCsvExp.status).toBe(200);
    expect(globalCsvExp.text).toContain('Imported NP-Completeness Reduction Question');
    expect(globalCsvExp.text).not.toContain('Bellman-Ford');

    // Editable document_template + worker PDF render
    const tmplList = await asA(request(app.getHttpServer()).get(`${BASE}/templates`));
    const tmplId = tmplList.body.data[0].id;

    await asA(
      request(app.getHttpServer())
        .post(`${BASE}/templates`)
        .send({
          id: tmplId,
          name: 'Custom Peer Learning Q&A Chronicle',
          body_html: '<div><h4>CUSTOM CHRONICLE BANNER</h4>{{content_html}}</div>',
          is_default: true,
        })
    ).expect(201);

    const printed = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/print`)
        .send({ print_type: 'question_thread', post_id: state.localPostId })
    );
    expect(printed.status).toBe(201);
    expect(printed.body.rendered_html).toContain('CUSTOM CHRONICLE BANNER');
    expect(printed.body.pdf_base64.startsWith('JVBERi0xLjQ')).toBe(true);

    const workerOut = await renderDocumentTemplateToPdf({
      institutionId: collegeAId,
      exportJobId: printed.body.export_job_id,
      templateId: printed.body.template_id,
      reportCode: 'peer_learning_thread',
      orientation: 'portrait',
      renderedHtml: printed.body.rendered_html,
    });
    expect(workerOut.status).toBe('done');
    expect(workerOut.pdfBase64.startsWith('JVBERi0xLjQ')).toBe(true);

    // Verify audit_log entries
    await withTenantTransaction(collegeAId, async ({ query }) => {
      const audits = await query(
        `SELECT entity, action FROM audit_log WHERE entity LIKE 'peer_learning.%'`
      );
      const tags = audits.rows.map((r: any) => `${r.entity}:${r.action}`);
      expect(tags).toContain('peer_learning.peer_post:CREATE');
      expect(tags).toContain('peer_learning.peer_answer:ACCEPT_ANSWER');
      expect(tags).toContain('peer_learning.peer_session:APPROVE');
      expect(tags).toContain('peer_learning.peer_session_attendee:UPSERT_ATTENDEE');
    });
  });

  // =========================================================================
  // 7. TWO-COLLEGE RLS ISOLATION ACROSS ALL 4 TABLES & ENDPOINTS
  // =========================================================================

  it('7. Strictly isolates peer_post, peer_answer, peer_session, and peer_session_attendee between College A and College B', async () => {
    await withTenantTransaction(collegeBId, async ({ query }) => {
      expect((await query(`SELECT id FROM peer_post`)).rows.length).toBe(0);
      expect((await query(`SELECT id FROM peer_answer`)).rows.length).toBe(0);
      expect((await query(`SELECT id FROM peer_session`)).rows.length).toBe(0);
      expect((await query(`SELECT session_id FROM peer_session_attendee`)).rows.length).toBe(0);

      const upd = await query(
        `UPDATE peer_post SET title = 'Cross-College Tamper' WHERE id = $1`,
        [Number(state.localPostId)]
      );
      expect(upd.rowCount).toBe(0);
    });

    const bOv = await asB(request(app.getHttpServer()).get(`${BASE}/overview`));
    expect(bOv.status).toBe(200);
    expect(bOv.body.kpis.total_posts).toBe(0);
    expect(bOv.body.kpis.global_posts).toBe(0);
    expect(bOv.body.kpis.total_answers).toBe(0);
    expect(bOv.body.kpis.total_sessions).toBe(0);

    await asB(request(app.getHttpServer()).get(`${BASE}/posts/${state.localPostId}`)).expect(404);
    await asB(request(app.getHttpServer()).get(`${BASE}/posts/${state.globalPostId}`)).expect(404);
    await asB(request(app.getHttpServer()).get(`${BASE}/answers/${state.facAnswerId}`)).expect(404);
    await asB(request(app.getHttpServer()).get(`${BASE}/sessions/${state.session1Id}`)).expect(404);
  });
});
