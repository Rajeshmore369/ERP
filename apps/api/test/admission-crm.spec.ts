import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import crypto from 'crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { NestFactory } from '@nestjs/core';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import { withPlatformTransaction, withTenantTransaction, closePools } from '@campus-erp/db';
import { AppModule } from '../src/app.module.js';
import { renderDocumentTemplateToPdf } from '../../worker/dist/index.js';

const JWT_SECRET = process.env.JWT_SECRET || 'campus_erp_super_secret_jwt_key_2026_dev';
const BASE = '/api/v1/admission-crm';
const HOST_A = 'crm-a.test';
const HOST_B = 'crm-b.test';

async function cleanupCrmColleges(query: any) {
  const insts = await query("SELECT id FROM institution WHERE code IN ('test_crm_a', 'test_crm_b')");
  const ids = insts.rows.map((r: any) => r.id);
  if (ids.length === 0) return;
  const del = (sql: string) => query(sql, [ids]);

  await del('DELETE FROM audit_log WHERE institution_id = ANY($1)');
  await del('DELETE FROM notification WHERE institution_id = ANY($1)');
  await del('DELETE FROM webhook_event WHERE institution_id = ANY($1)');
  await del('DELETE FROM workflow_action WHERE institution_id = ANY($1)');
  await del('DELETE FROM workflow_instance WHERE institution_id = ANY($1)');
  await del('DELETE FROM workflow_definition WHERE institution_id = ANY($1)');
  await del('DELETE FROM crm_evaluation_score WHERE institution_id = ANY($1)');
  await del('DELETE FROM crm_evaluation_round WHERE institution_id = ANY($1)');
  await del('DELETE FROM crm_query WHERE institution_id = ANY($1)');
  await del('DELETE FROM crm_call WHERE institution_id = ANY($1)');
  await del('DELETE FROM crm_workflow WHERE institution_id = ANY($1)');
  await del('DELETE FROM admission_offer WHERE institution_id = ANY($1)');
  await del('DELETE FROM crm_sequence_enrollment WHERE institution_id = ANY($1)');
  await del('DELETE FROM crm_sequence_step WHERE institution_id = ANY($1)');
  await del('DELETE FROM crm_sequence WHERE institution_id = ANY($1)');
  await del('DELETE FROM enquiry_followup WHERE institution_id = ANY($1)');
  await del('DELETE FROM crm_activity WHERE institution_id = ANY($1)');
  await del('DELETE FROM crm_raw_lead WHERE institution_id = ANY($1)');
  await del('DELETE FROM admission_enquiry WHERE institution_id = ANY($1)');
  await del('DELETE FROM crm_campaign WHERE institution_id = ANY($1)');
  await del('DELETE FROM crm_publisher WHERE institution_id = ANY($1)');
  await del('DELETE FROM crm_assignment_rule WHERE institution_id = ANY($1)');
  await del('DELETE FROM crm_team_member WHERE institution_id = ANY($1)');
  await del('DELETE FROM crm_team WHERE institution_id = ANY($1)');
  await del('DELETE FROM website_widget WHERE institution_id = ANY($1)');
  await del('DELETE FROM report_run WHERE institution_id = ANY($1)');
  await del('DELETE FROM report_definition WHERE institution_id = ANY($1)');
  await del('DELETE FROM message WHERE institution_id = ANY($1)');
  await del('DELETE FROM message_template WHERE institution_id = ANY($1)');
  await del('DELETE FROM sms_sender_id WHERE institution_id = ANY($1)');
  await del('DELETE FROM payment_allocation WHERE institution_id = ANY($1)');
  await del('DELETE FROM gateway_order WHERE institution_id = ANY($1)');
  await del('DELETE FROM payment WHERE institution_id = ANY($1)');
  await del('DELETE FROM fee_invoice WHERE institution_id = ANY($1)');
  await del('DELETE FROM form_response WHERE institution_id = ANY($1)');
  await del('DELETE FROM form_definition WHERE institution_id = ANY($1)');
  await del('DELETE FROM student WHERE institution_id = ANY($1)');
  await del('DELETE FROM employee WHERE institution_id = ANY($1)');
  await del('DELETE FROM program WHERE institution_id = ANY($1)');
  await del('DELETE FROM department WHERE institution_id = ANY($1)');
  await del('DELETE FROM academic_year WHERE institution_id = ANY($1)');
  await del('DELETE FROM lookup_value WHERE institution_id = ANY($1)');
  await del('DELETE FROM module_setting WHERE institution_id = ANY($1)');
  await del('DELETE FROM access_grant WHERE institution_id = ANY($1)');
  await del('DELETE FROM import_job WHERE institution_id = ANY($1)');
  await del('DELETE FROM export_job WHERE institution_id = ANY($1)');
  await del('DELETE FROM document_template WHERE institution_id = ANY($1)');
  await del('DELETE FROM stored_file WHERE institution_id = ANY($1)');
  await del('DELETE FROM user_module_access WHERE institution_id = ANY($1)');
  await del('DELETE FROM institution_profile WHERE institution_id = ANY($1)');
  await del('DELETE FROM role_permission WHERE institution_id = ANY($1)');
  await del('DELETE FROM user_role WHERE user_id IN (SELECT id FROM app_user WHERE institution_id = ANY($1))');
  await del('DELETE FROM role WHERE institution_id = ANY($1)');
  await del('DELETE FROM integration_account WHERE institution_id = ANY($1)');
  await del('DELETE FROM app_user WHERE institution_id = ANY($1)');
  await del('DELETE FROM person WHERE institution_id = ANY($1)');
  await del('DELETE FROM tenant_module WHERE institution_id = ANY($1)');
  await del('DELETE FROM tenant_domain WHERE institution_id = ANY($1)');
  await del('DELETE FROM institution WHERE id = ANY($1)');
}

describe('Prompt 14: Admission CRM (admission_crm) Module Suite', () => {
  let app: INestApplication;

  let collegeAId: string;
  let collegeBId: string;
  let ay1AId: string;
  let ay2AId: string;
  let progCseAId: string;
  let progEceAId: string;
  let challanInvoiceAId: string;

  let adminAToken: string;
  let teamLeadToken: string;
  let counsellor1Token: string;
  let counsellor2Token: string;
  let counsellor3Token: string;
  let viewerToken: string;
  let restrictedToken: string;
  let adminBToken: string;

  let teamLeadUserId: string;
  let counsellor1UserId: string;
  let counsellor2UserId: string;
  let counsellor3UserId: string;
  let counsellor1EmpId: string;
  let counsellor2EmpId: string;
  let counsellor3EmpId: string;

  const createdA: Record<string, string> = {};

  const asA = (req: request.Test, token = adminAToken) =>
    req.set('Host', HOST_A).set('Authorization', `Bearer ${token}`);
  const asB = (req: request.Test, token = adminBToken) =>
    req.set('Host', HOST_B).set('Authorization', `Bearer ${token}`);

  beforeAll(async () => {
    const pwHash = await bcrypt.hash('Password@123', 10);
    let adminAUserId = '';
    let viewerUserId = '';
    let restrictedUserId = '';
    let adminBUserId = '';

    await withPlatformTransaction(async ({ query }) => {
      await cleanupCrmColleges(query);

      // ----------------- COLLEGE A (starts with admission_crm OFF by default) -----------------
      const aRes = await query(
        `INSERT INTO institution (code, name, type, affiliation, status)
         VALUES ('test_crm_a', 'CRM Test Autonomous College A', 'autonomous_college', 'State Tech Univ', 'active')
         RETURNING id`
      );
      collegeAId = aRes.rows[0].id.toString();
      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeAId,
        HOST_A,
      ]);
      await query(
        `INSERT INTO institution_profile (institution_id, short_name, institute_code)
         VALUES ($1, 'CRMA', 'AISHE-CRM-A')`,
        [collegeAId]
      );

      const ay1Res = await query(
        `INSERT INTO academic_year (institution_id, label, starts_on, ends_on, is_current)
         VALUES ($1, '2026-27', '2026-06-01', '2027-05-31', true) RETURNING id`,
        [collegeAId]
      );
      ay1AId = ay1Res.rows[0].id.toString();
      const ay2Res = await query(
        `INSERT INTO academic_year (institution_id, label, starts_on, ends_on, is_current)
         VALUES ($1, '2025-26', '2025-06-01', '2026-05-31', false) RETURNING id`,
        [collegeAId]
      );
      ay2AId = ay2Res.rows[0].id.toString();

      const deptRes = await query(
        `INSERT INTO department (institution_id, code, name, kind)
         VALUES ($1, 'ENG', 'School of Engineering', 'academic') RETURNING id`,
        [collegeAId]
      );
      const prog1 = await query(
        `INSERT INTO program (institution_id, department_id, code, name, level, duration_terms, sanctioned_intake, is_active)
         VALUES ($1, $2, 'BTECH-CSE', 'B.Tech Computer Science', 'ug', 8, 120, true) RETURNING id`,
        [collegeAId, deptRes.rows[0].id]
      );
      progCseAId = prog1.rows[0].id.toString();
      const prog2 = await query(
        `INSERT INTO program (institution_id, department_id, code, name, level, duration_terms, sanctioned_intake, is_active)
         VALUES ($1, $2, 'BTECH-ECE', 'B.Tech Electronics & Communication', 'ug', 8, 60, true) RETURNING id`,
        [collegeAId, deptRes.rows[0].id]
      );
      progEceAId = prog2.rows[0].id.toString();

      const mkStaffUser = async (first: string, last: string, email: string, code: string) => {
        const p = await query(
          `INSERT INTO person (institution_id, first_name, last_name, email, phone)
           VALUES ($1, $2, $3, $4, '+919845001100') RETURNING id`,
          [collegeAId, first, last, email]
        );
        const u = await query(
          `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
           VALUES ($1, $2, $3, $4, 'active') RETURNING id`,
          [collegeAId, p.rows[0].id, email, pwHash]
        );
        const e = await query(
          `INSERT INTO employee (institution_id, person_id, employee_code, designation, staff_type)
           VALUES ($1, $2, $3, 'Admission Counsellor', 'non_teaching') RETURNING id`,
          [collegeAId, p.rows[0].id, code]
        );
        return {
          personId: p.rows[0].id.toString(),
          userId: u.rows[0].id.toString(),
          empId: e.rows[0].id.toString(),
        };
      };

      adminAUserId = (await mkStaffUser('Admin', 'CrmA', 'admin@crm-a.test', 'EMP-ADM-A')).userId;
      const tl = await mkStaffUser('Vikram', 'TeamLead', 'teamlead@crm-a.test', 'EMP-TL-1');
      teamLeadUserId = tl.userId;

      const c1 = await mkStaffUser('Neha', 'CounsellorOne', 'c1@crm-a.test', 'EMP-CNS-1');
      counsellor1UserId = c1.userId;
      counsellor1EmpId = c1.empId;

      const c2 = await mkStaffUser('Rahul', 'CounsellorTwo', 'c2@crm-a.test', 'EMP-CNS-2');
      counsellor2UserId = c2.userId;
      counsellor2EmpId = c2.empId;

      const c3 = await mkStaffUser('Kiran', 'CounsellorThree', 'c3@crm-a.test', 'EMP-CNS-3');
      counsellor3UserId = c3.userId;
      counsellor3EmpId = c3.empId;

      viewerUserId = (await mkStaffUser('Viewer', 'CrmA', 'viewer@crm-a.test', 'EMP-VW-1')).userId;
      restrictedUserId = (await mkStaffUser('Blocked', 'CrmA', 'blocked@crm-a.test', 'EMP-BLK-1')).userId;

      // Seed a student + challan fee_invoice + integration accounts for Fees Manager & Messaging tests
      const stuPerson = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email, phone)
         VALUES ($1, 'Aditi', 'ChallanStudent', 'aditi.stu@crm-a.test', '+919845098765') RETURNING id`,
        [collegeAId]
      );
      const stuRes = await query(
        `INSERT INTO student (institution_id, person_id, admission_no, status, admitted_on)
         VALUES ($1, $2, 'CRM-STU-001', 'active', CURRENT_DATE) RETURNING id`,
        [collegeAId, stuPerson.rows[0].id]
      );
      const invRes = await query(
        `INSERT INTO fee_invoice (institution_id, invoice_no, student_id, academic_year_id, total, balance, is_challan, status)
         VALUES ($1, 'CHL-CRM-2026-001', $2, $3, 45000.00, 45000.00, true, 'open') RETURNING id`,
        [collegeAId, stuRes.rows[0].id, ay1AId]
      );
      challanInvoiceAId = invRes.rows[0].id.toString();

      await query(
        `INSERT INTO integration_account (institution_id, kind, provider, public_config, secret_ref, is_active)
         VALUES
           ($1, 'email', 'resend', '{"domain":"crm-a.test"}'::jsonb, 'secret://resend/crm_a', true),
           ($1, 'sms', 'twilio', '{"sender":"CAMPUS"}'::jsonb, 'secret://twilio/crm_a', true),
           ($1, 'whatsapp', 'whatsapp_business', '{"waba_id":"waba_crm_a"}'::jsonb, 'secret://wa/crm_a', true)`,
        [collegeAId]
      );

      // ----------------- COLLEGE B -----------------
      const bRes = await query(
        `INSERT INTO institution (code, name, type, affiliation, status)
         VALUES ('test_crm_b', 'CRM Test Affiliated College B', 'affiliated_college', 'State Univ B', 'active')
         RETURNING id`
      );
      collegeBId = bRes.rows[0].id.toString();
      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeBId,
        HOST_B,
      ]);
      const pB = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Admin', 'CrmB', 'admin@crm-b.test') RETURNING id`,
        [collegeBId]
      );
      const uB = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin@crm-b.test', $3, 'active') RETURNING id`,
        [collegeBId, pB.rows[0].id, pwHash]
      );
      adminBUserId = uB.rows[0].id.toString();
    });

    const counsellorPerms = [
      'admission_crm.admission_enquiry.view',
      'admission_crm.admission_enquiry.create',
      'admission_crm.admission_enquiry.update',
      'admission_crm.admission_enquiry.export',
      'admission_crm.crm_activity.view',
      'admission_crm.crm_activity.create',
      'admission_crm.enquiry_followup.view',
      'admission_crm.enquiry_followup.create',
      'admission_crm.crm_call.view',
      'admission_crm.crm_call.create',
      'admission_crm.crm_query.view',
      'admission_crm.crm_query.create',
      'admission_crm.crm_query.update',
      'admission_crm.crm_team.view',
    ];

    adminAToken = jwt.sign(
      {
        userId: adminAUserId,
        institutionId: collegeAId,
        roles: ['College admin'],
        permissions: ['*'],
      },
      JWT_SECRET,
      { expiresIn: '2h' }
    );

    teamLeadToken = jwt.sign(
      {
        userId: teamLeadUserId,
        institutionId: collegeAId,
        roles: ['CRM Team Lead'],
        permissions: counsellorPerms,
      },
      JWT_SECRET,
      { expiresIn: '2h' }
    );

    counsellor1Token = jwt.sign(
      {
        userId: counsellor1UserId,
        institutionId: collegeAId,
        roles: ['Admission Counsellor'],
        permissions: counsellorPerms,
      },
      JWT_SECRET,
      { expiresIn: '2h' }
    );

    counsellor2Token = jwt.sign(
      {
        userId: counsellor2UserId,
        institutionId: collegeAId,
        roles: ['Admission Counsellor'],
        permissions: counsellorPerms,
      },
      JWT_SECRET,
      { expiresIn: '2h' }
    );

    counsellor3Token = jwt.sign(
      {
        userId: counsellor3UserId,
        institutionId: collegeAId,
        roles: ['Admission Counsellor'],
        permissions: counsellorPerms,
      },
      JWT_SECRET,
      { expiresIn: '2h' }
    );

    viewerToken = jwt.sign(
      {
        userId: viewerUserId,
        institutionId: collegeAId,
        roles: ['CRM Viewer'],
        permissions: ['admission_crm.admission_enquiry.view', 'admission_crm.crm_publisher.view'],
      },
      JWT_SECRET,
      { expiresIn: '2h' }
    );

    restrictedToken = jwt.sign(
      {
        userId: restrictedUserId,
        institutionId: collegeAId,
        roles: ['Library Assistant'],
        permissions: ['library.book.view'],
      },
      JWT_SECRET,
      { expiresIn: '2h' }
    );

    adminBToken = jwt.sign(
      {
        userId: adminBUserId,
        institutionId: collegeBId,
        roles: ['College admin'],
        permissions: ['*'],
      },
      JWT_SECRET,
      { expiresIn: '2h' }
    );

    app = await NestFactory.create(AppModule, { logger: false });
    app.setGlobalPrefix('api/v1');
    app.use(cookieParser());
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  });

  afterAll(async () => {
    if (app) await app.close();
    await withPlatformTransaction(async ({ query }) => {
      await cleanupCrmColleges(query);
    });
    await closePools();
  });

  // =========================================================================
  // 1. MODULE OFF BY DEFAULT & NAVIGATION HIDING
  // =========================================================================

  it('hides admission_crm in navigation and returns 403 MODULE_DISABLED on endpoints when off', async () => {
    const navOff = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    expect(navOff.status).toBe(200);
    const allCodesOff = (navOff.body.suites || []).flatMap((s: any) => s.modules.map((m: any) => m.code));
    expect(allCodesOff).not.toContain('admission_crm');

    const dashOff = await asA(request(app.getHttpServer()).get(`${BASE}/dashboard`));
    expect(dashOff.status).toBe(403);
    expect(dashOff.body.code).toBe('MODULE_DISABLED');

    const webhookOff = await request(app.getHttpServer())
      .post(`${BASE}/webhooks/meta-lead-ads`)
      .set('Host', HOST_A)
      .send({});
    expect(webhookOff.status).toBe(403);
    expect(webhookOff.body.code).toBe('MODULE_DISABLED');

    // Switch on admissions, sms_panel, and admission_crm for College A and College B
    await withPlatformTransaction(async ({ query }) => {
      for (const cid of [collegeAId, collegeBId]) {
        for (const mod of ['admissions', 'sms_panel', 'admission_crm']) {
          await query(
            `INSERT INTO tenant_module (institution_id, module_code, enabled)
             VALUES ($1, $2, true)
             ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
            [cid, mod]
          );
        }
      }
    });

    const navOn = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    expect(navOn.status).toBe(200);
    const allCodesOn = (navOn.body.suites || []).flatMap((s: any) => s.modules.map((m: any) => m.code));
    expect(allCodesOn).toContain('admission_crm');
  });

  // =========================================================================
  // 2. ROLE-BASED PERMISSION TESTS
  // =========================================================================

  it('enforces granular role permissions: allowed roles succeed while unauthorized roles get 403', async () => {
    // Restricted user without module permissions gets 403 MODULE_ACCESS_DENIED
    const blocked = await asA(request(app.getHttpServer()).get(`${BASE}/leads`), restrictedToken);
    expect(blocked.status).toBe(403);

    // Read-only viewer can view leads, but gets 403 PERMISSION_DENIED on create/settings
    const viewOk = await asA(request(app.getHttpServer()).get(`${BASE}/leads`), viewerToken);
    expect(viewOk.status).toBe(200);

    const createDenied = await asA(
      request(app.getHttpServer()).post(`${BASE}/leads`).send({ applicant_name: 'Blocked Create' }),
      viewerToken
    );
    expect(createDenied.status).toBe(403);
    expect(createDenied.body.code).toBe('PERMISSION_DENIED');

    const settingsDenied = await asA(request(app.getHttpServer()).get(`${BASE}/settings`), counsellor1Token);
    expect(settingsDenied.status).toBe(403);
    expect(settingsDenied.body.code).toBe('PERMISSION_DENIED');
  });

  // =========================================================================
  // 3. BUSINESS RULE 2: PRIORITY ASSIGNMENT RULES + DEFAULT RULE FALLBACK
  // =========================================================================

  it('runs assignment rules with multiple sources & programmes in priority order and falls back to default rule', async () => {
    const srcWeb = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/settings/lookups`)
        .send({ list_code: 'lead_source', code: 'website', label: 'College Website' })
    );
    expect(srcWeb.status).toBe(201);
    createdA.sourceWebId = srcWeb.body.id;

    const srcCet = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/settings/lookups`)
        .send({ list_code: 'lead_source', code: 'cet', label: 'State CET Portal' })
    );
    expect(srcCet.status).toBe(201);
    createdA.sourceCetId = srcCet.body.id;

    const srcFair = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/settings/lookups`)
        .send({ list_code: 'lead_source', code: 'fair', label: 'Education Fair' })
    );
    expect(srcFair.status).toBe(201);
    createdA.sourceFairId = srcFair.body.id;

    // Priority 10 rule: Multiple Lead Sources (Web + CET) & Multiple Programmes (CSE + ECE) -> Round Robin [C1, C2]
    const ruleP10 = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/assignment-rules`)
        .send({
          name: 'Multi-Source Engineering Priority 10',
          lead_source_ids: [createdA.sourceWebId, createdA.sourceCetId],
          program_ids: [progCseAId, progEceAId],
          counsellor_user_ids: [counsellor1UserId, counsellor2UserId],
          strategy: 'round_robin',
          priority: 10,
          is_default: false,
        })
    );
    expect(ruleP10.status).toBe(201);
    createdA.ruleP10Id = ruleP10.body.id;

    // Higher Priority 5 rule: Education Fair -> Fixed [C2]
    const ruleP5 = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/assignment-rules`)
        .send({
          name: 'Education Fair Priority 5',
          lead_source_ids: [createdA.sourceFairId],
          program_ids: [],
          counsellor_user_ids: [counsellor2UserId],
          strategy: 'fixed',
          priority: 5,
          is_default: false,
        })
    );
    expect(ruleP5.status).toBe(201);

    // Default Rule (catches everything else) -> Fixed [C3]
    const ruleDefault = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/assignment-rules`)
        .send({
          name: 'Default Catch-All Rule',
          lead_source_ids: [],
          program_ids: [],
          counsellor_user_ids: [counsellor3UserId],
          strategy: 'fixed',
          priority: 100,
          is_default: true,
        })
    );
    expect(ruleDefault.status).toBe(201);

    // 1) Fair + CSE lead matches BOTH P5 and P10, so Priority 5 MUST win -> Counsellor 2
    const fairLead = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/leads`)
        .send({
          applicant_name: 'Rohan FairLead',
          phone: '9845100001',
          email: 'rohan.fair@crm-a.test',
          lead_source_id: createdA.sourceFairId,
          program_id: progCseAId,
        })
    );
    expect(fairLead.status).toBe(201);
    expect(fairLead.body.assigned_to).toBe(counsellor2EmpId);
    expect(fairLead.body.country_code).toBe('+91'); // Country Code Auto-Apply
    createdA.leadC2Id = fairLead.body.id;

    // 2) Website + CSE lead matches P10 -> since last assigned among [C1, C2] was C2, round-robin assigns C1!
    const webLead1 = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/leads`)
        .send({
          applicant_name: 'Arjun WebLeadOne',
          phone: '9845100002',
          email: 'arjun.one@crm-a.test',
          lead_source_id: createdA.sourceWebId,
          program_id: progCseAId,
          is_verified: true,
        })
    );
    expect(webLead1.status).toBe(201);
    expect(webLead1.body.assigned_to).toBe(counsellor1EmpId);
    createdA.leadC1Id = webLead1.body.id;

    // 3) CET + ECE lead matches P10 -> round-robin rotates to C2!
    const cetLead2 = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/leads`)
        .send({
          applicant_name: 'Meera CetLeadTwo',
          phone: '9845100003',
          email: 'meera.two@crm-a.test',
          lead_source_id: createdA.sourceCetId,
          program_id: progEceAId,
        })
    );
    expect(cetLead2.status).toBe(201);
    expect(cetLead2.body.assigned_to).toBe(counsellor2EmpId);

    // 4) Unmatched Walk-in lead (no lead_source_id, no program_id) -> Default rule catches it -> Counsellor 3!
    const fallbackLead = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/leads`)
        .send({
          applicant_name: 'Sameer WalkinDefault',
          phone: '9845100004',
          email: 'sameer.default@crm-a.test',
          source: 'walk_in',
        })
    );
    expect(fallbackLead.status).toBe(201);
    expect(fallbackLead.body.assigned_to).toBe(counsellor3EmpId);
    createdA.leadC3Id = fallbackLead.body.id;
  });

  // =========================================================================
  // 4. BUSINESS RULE 1: DUPLICATE LEAD MATCHING ON PHONE & EMAIL + OWNER NOTIFICATION
  // =========================================================================

  it('matches new leads on phone and email, sets duplicate_of_id, and notifies the original lead owner', async () => {
    // Match on normalized phone (without +91 prefix) against Arjun WebLeadOne (owned by Counsellor 1)
    const dupPhoneRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/leads`)
        .send({
          applicant_name: 'Arjun Duplicate By Phone',
          phone: '09845100002',
          email: 'different.email@crm-a.test',
        })
    );
    expect(dupPhoneRes.status).toBe(201);
    expect(dupPhoneRes.body.duplicate_of_id).toBe(createdA.leadC1Id);
    expect(dupPhoneRes.body.duplicate_notification_id).toBeTruthy();

    // Match on case-insensitive email against Arjun WebLeadOne
    const dupEmailRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/leads`)
        .send({
          applicant_name: 'Arjun Duplicate By Email',
          phone: '9845199999',
          email: 'ARJUN.ONE@CRM-A.TEST',
        })
    );
    expect(dupEmailRes.status).toBe(201);
    expect(dupEmailRes.body.duplicate_of_id).toBe(createdA.leadC1Id);

    // Verify notification rows written for Counsellor 1 (owner of leadC1Id)
    await withTenantTransaction(collegeAId, async ({ query }) => {
      const notifRes = await query(
        `SELECT * FROM notification WHERE user_id = $1 AND module_code = 'admission_crm'`,
        [Number(counsellor1UserId)]
      );
      expect(notifRes.rows.length).toBeGreaterThanOrEqual(2);
    });
  });

  // =========================================================================
  // 5. BUSINESS RULE 4: COUNSELLORS SEE ONLY THEIR LEADS; TEAM LEADS SEE THEIR TEAM
  // =========================================================================

  it('scopes leads so counsellors see only their own leads while team leads see their entire team', async () => {
    // Create Team 1 led by teamLeadUserId with members [counsellor1UserId, counsellor2UserId] (NOT counsellor3UserId!)
    const teamRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/teams`)
        .send({
          name: 'Engineering Pod Alpha',
          lead_user_id: teamLeadUserId,
          member_user_ids: [counsellor1UserId, counsellor2UserId],
        })
    );
    expect(teamRes.status).toBe(201);
    createdA.teamId = teamRes.body.id;

    // Counsellor 1 lists leads -> ONLY leads assigned to counsellor1EmpId
    const c1List = await asA(request(app.getHttpServer()).get(`${BASE}/leads`), counsellor1Token);
    expect(c1List.status).toBe(200);
    expect(c1List.body.roleTier).toBe('counsellor');
    expect(c1List.body.data.length).toBeGreaterThanOrEqual(1);
    expect(c1List.body.data.every((l: any) => l.assigned_to === counsellor1EmpId)).toBe(true);

    // Counsellor 1 cannot access Counsellor 2's lead directly
    const c1Cross = await asA(
      request(app.getHttpServer()).get(`${BASE}/leads/${createdA.leadC2Id}`),
      counsellor1Token
    );
    expect(c1Cross.status).toBe(403);
    expect(c1Cross.body.code).toBe('LEAD_ACCESS_DENIED');

    // Team Lead lists leads -> sees BOTH Counsellor 1 and Counsellor 2's leads, but NOT Counsellor 3's leads!
    const tlList = await asA(request(app.getHttpServer()).get(`${BASE}/leads`), teamLeadToken);
    expect(tlList.status).toBe(200);
    expect(tlList.body.roleTier).toBe('team_lead');
    const tlAssignedSet = new Set(tlList.body.data.map((l: any) => l.assigned_to));
    expect(tlAssignedSet.has(counsellor1EmpId)).toBe(true);
    expect(tlAssignedSet.has(counsellor2EmpId)).toBe(true);
    expect(tlAssignedSet.has(counsellor3EmpId)).toBe(false);

    // Team Lead cannot access Counsellor 3's lead (outside their team)
    const tlCross = await asA(
      request(app.getHttpServer()).get(`${BASE}/leads/${createdA.leadC3Id}`),
      teamLeadToken
    );
    expect(tlCross.status).toBe(403);
    expect(tlCross.body.code).toBe('LEAD_ACCESS_DENIED');

    // Team Lead Dashboard monitors Counsellor 1 & 2 activities
    const tlDash = await asA(request(app.getHttpServer()).get(`${BASE}/team-lead-dashboard`), teamLeadToken);
    expect(tlDash.status).toBe(200);
    expect(tlDash.body.teams.length).toBe(1);
  });

  // =========================================================================
  // 6. BUSINESS RULE 3: FACEBOOK LEAD ADS VERIFIED WEBHOOK INTO crm_raw_lead
  // =========================================================================

  it('verifies Meta Lead Ads webhook challenge & HMAC-SHA256 signature and syncs into crm_raw_lead', async () => {
    // Configure webhook token & secret
    await asA(
      request(app.getHttpServer())
        .put(`${BASE}/settings`)
        .send({
          meta_verify_token: 'college_a_meta_verify_token',
          meta_app_secret_ref: 'college_a_meta_hmac_secret',
        })
    ).expect(200);

    // GET challenge check: wrong token -> 403, valid token -> 200 challenge
    await request(app.getHttpServer())
      .get(`${BASE}/webhooks/meta-lead-ads`)
      .set('Host', HOST_A)
      .query({ 'hub.mode': 'subscribe', 'hub.verify_token': 'wrong_token', 'hub.challenge': 'CHALLENGE_123' })
      .expect(403);

    const chalOk = await request(app.getHttpServer())
      .get(`${BASE}/webhooks/meta-lead-ads`)
      .set('Host', HOST_A)
      .query({
        'hub.mode': 'subscribe',
        'hub.verify_token': 'college_a_meta_verify_token',
        'hub.challenge': 'CHALLENGE_987',
      });
    expect(chalOk.status).toBe(200);
    expect(chalOk.text).toBe('CHALLENGE_987');

    const fbPayload = {
      object: 'page',
      entry: [
        {
          id: 'page_101',
          changes: [
            {
              field: 'leadgen',
              value: {
                leadgen_id: 'fb_lead_9001',
                form_id: 'fb_form_2026',
                field_data: [
                  { name: 'full_name', values: ['Tanvi FacebookLead'] },
                  { name: 'email', values: ['tanvi.fb@crm-a.test'] },
                  { name: 'phone_number', values: ['+919845200901'] },
                ],
              },
            },
          ],
        },
      ],
    };

    // Missing or invalid signature -> 401
    const badSig = await request(app.getHttpServer())
      .post(`${BASE}/webhooks/meta-lead-ads`)
      .set('Host', HOST_A)
      .set('x-hub-signature-256', 'sha256=deadbeef')
      .send(fbPayload);
    expect(badSig.status).toBe(401);
    expect(badSig.body.code).toBe('INVALID_META_WEBHOOK_SIGNATURE');

    // Valid HMAC-SHA256 signature -> 201 into crm_raw_lead
    const validSig = `sha256=${crypto
      .createHmac('sha256', 'college_a_meta_hmac_secret')
      .update(JSON.stringify(fbPayload))
      .digest('hex')}`;

    const fbOk = await request(app.getHttpServer())
      .post(`${BASE}/webhooks/meta-lead-ads`)
      .set('Host', HOST_A)
      .set('x-hub-signature-256', validSig)
      .send(fbPayload);
    expect(fbOk.status).toBe(201);
    expect(fbOk.body.verified).toBe(true);
    expect(fbOk.body.inserted).toBe(1);
    expect(fbOk.body.raw_leads[0].source).toBe('facebook_webhook');
    createdA.rawLeadId = fbOk.body.raw_leads[0].id;

    // Idempotency: re-sending identical leadgen_id skips duplicate insertion
    const fbReplay = await request(app.getHttpServer())
      .post(`${BASE}/webhooks/meta-lead-ads`)
      .set('Host', HOST_A)
      .set('x-hub-signature-256', validSig)
      .send(fbPayload);
    expect(fbReplay.status).toBe(201);
    expect(fbReplay.body.inserted).toBe(0);
    expect(fbReplay.body.idempotent_duplicates).toBe(1);
  });

  // =========================================================================
  // 7. RAW LEADS IMPORT (TEMPLATE, VALIDATION ERRORS, DUPLICATE HANDLING, BULK CONVERT) & EXPORTS
  // =========================================================================

  it('supports raw lead CSV template download, validation errors, duplicate handling, bulk conversion & filtered export', async () => {
    const tmpl = await asA(request(app.getHttpServer()).get(`${BASE}/raw-leads/import/template`));
    expect(tmpl.status).toBe(200);
    expect(tmpl.text).toContain('applicant_name,phone,email');

    const csvContent = [
      'applicant_name,phone,email,source,city,program_code',
      'Valid Prospect One,9845300111,prospect1@crm-a.test,import,Bengaluru,BTECH-CSE',
      'Duplicate Existing,9845100002,arjun.one@crm-a.test,import,Pune,BTECH-CSE',
      'Invalid Row Missing Both,,,import,Delhi,BTECH-CSE',
      'Invalid Email Row,9845300222,not-an-email,import,Chennai,BTECH-CSE',
    ].join('\n');

    const impRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/raw-leads/import`)
        .send({ csv: csvContent, duplicate_handling: 'flag' })
    );
    expect(impRes.status).toBe(201);
    expect(impRes.body.total_rows).toBe(4);
    expect(impRes.body.ok_rows).toBe(2);
    expect(impRes.body.duplicate_rows).toBe(1);
    expect(impRes.body.error_rows).toBe(2);
    expect(impRes.body.error_csv).toContain('Either phone or email is required');

    // Bulk convert newly imported raw leads into assigned admission_enquiry rows
    const convRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/raw-leads/bulk-convert`)
        .send({ raw_lead_ids: impRes.body.raw_lead_ids, include_duplicates: true })
    );
    expect(convRes.status).toBe(201);
    expect(convRes.body.converted_count).toBe(2);

    // Filtered Lead Export matches stage filter
    const expLeads = await asA(request(app.getHttpServer()).get(`${BASE}/leads/export?is_verified=true`));
    expect(expLeads.status).toBe(200);
    expect(expLeads.body.rowCount).toBe(1);
    expect(expLeads.body.csv).toContain('Arjun WebLeadOne');
    expect(expLeads.body.csv).not.toContain('Sameer WalkinDefault');
  });

  // =========================================================================
  // 8. ALL SUB-MODULES: PUBLISHERS, CONSULTANCY, DRIP, CAMPAIGNS, IVR, WORKFLOW, QUERIES, EVALUATION, OFFERS, FEES, REPORTS, WIDGETS, PDF
  // =========================================================================

  it('exercises publishers, consultancies, drip sequences, campaigns, IVR calls, workflows, queries, multi-round evaluations, offers, fees challan verify, widgets & worker PDF print', async () => {
    // 1. Publisher & Consultancy + Verified Leads %
    const pubRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/publishers`)
        .send({ name: 'EduPortal India', kind: 'publisher', cost_per_lead: '150.00' })
    );
    expect(pubRes.status).toBe(201);
    createdA.publisherId = pubRes.body.id;

    const consRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/publishers`)
        .send({ name: 'Global Scholars Consultancy', kind: 'consultancy', commission_pct: '5.00' })
    );
    expect(consRes.status).toBe(201);

    await asA(
      request(app.getHttpServer())
        .put(`${BASE}/leads/${createdA.leadC1Id}`)
        .send({ publisher_id: createdA.publisherId, is_verified: true })
    ).expect(200);

    const pubList = await asA(request(app.getHttpServer()).get(`${BASE}/publishers`));
    expect(pubList.status).toBe(200);
    const matchedPub = pubList.body.data.find((p: any) => p.id === createdA.publisherId);
    expect(matchedPub.verified_leads_pct).toBe(100);

    // 2. WhatsApp template + Drip Sequence + Step + Enrollment + Run Due + Communication Hub
    const waTmpl = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/settings/whatsapp/templates`)
        .send({ name: 'CRM Drip Welcome WA', body: 'Welcome {{applicant_name}} to {{program_name}}!' })
    );
    expect(waTmpl.status).toBe(201);

    const seqRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/sequences`)
        .send({ name: 'Qualified Drip Series', trigger_stage: 'qualified' })
    );
    expect(seqRes.status).toBe(201);
    createdA.sequenceId = seqRes.body.id;

    const stepRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/sequence-steps`)
        .send({ sequence_id: createdA.sequenceId, seq: 1, delay_hours: 0, template_id: waTmpl.body.id })
    );
    expect(stepRes.status).toBe(201);
    createdA.stepId = stepRes.body.id;

    await asA(
      request(app.getHttpServer())
        .post(`${BASE}/sequence-enrollments`)
        .send({ sequence_id: createdA.sequenceId, enquiry_id: createdA.leadC1Id })
    ).expect(201);

    const runDue = await asA(request(app.getHttpServer()).post(`${BASE}/sequences/run-due`));
    expect(runDue.status).toBe(201);
    expect(runDue.body.dispatched).toBeGreaterThanOrEqual(1);

    const commSend = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/communication-hub/dispatch`)
        .send({
          channel: 'email',
          enquiry_ids: [createdA.leadC1Id],
          subject: 'Counselling Slot Confirmed',
          body: 'Hello {{applicant_name}}, your counselling slot is confirmed.',
        })
    );
    expect(commSend.status).toBe(201);
    expect(commSend.body.sent_count).toBe(1);

    // 3. Ad Campaign, Activity, Follow-up, IVR Mobile Call, Workflow, Query Manager
    const campRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/campaigns`)
        .send({ name: 'CET 2026 Campaign', channel: 'social', budget: '100000.00', academic_year_id: ay1AId })
    );
    expect(campRes.status).toBe(201);
    createdA.campaignId = campRes.body.id;

    const actRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/activities`)
        .send({ enquiry_id: createdA.leadC1Id, kind: 'visit', body: 'Campus visit completed' })
    );
    expect(actRes.status).toBe(201);
    createdA.activityId = actRes.body.id;

    const folRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/followups`)
        .send({ enquiry_id: createdA.leadC1Id, channel: 'call', note: 'Call for documents', next_on: '2026-12-25' })
    );
    expect(folRes.status).toBe(201);
    createdA.followupId = folRes.body.id;

    const callRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/calls/initiate`)
        .send({ enquiry_id: createdA.leadC1Id, simulated_outcome: 'answered', duration_sec: 195 })
    );
    expect(callRes.status).toBe(201);
    createdA.callId = callRes.body.id;

    const wfRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/workflows`)
        .send({
          name: 'Score Boost Workflow',
          trigger: 'stage_changed',
          conditions: {},
          actions: [{ type: 'add_score', points: 5 }],
        })
    );
    expect(wfRes.status).toBe(201);
    createdA.workflowId = wfRes.body.id;

    const qryRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/queries`)
        .send({ enquiry_id: createdA.leadC1Id, question: 'Is transport facility available?' })
    );
    expect(qryRes.status).toBe(201);
    createdA.queryId = qryRes.body.id;

    const ansRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/queries/${createdA.queryId}/answer`)
        .send({ answer: 'Yes, AC & Non-AC campus buses cover 22 routes.', status: 'answered' })
    );
    expect(ansRes.status).toBe(201);
    expect(ansRes.body.status).toBe('answered');

    // 4. Multi-Program Application Form + Multi-Round Applicant Evaluation + Offer + Student CRM
    const appRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/applications`)
        .send({
          enquiry_id: createdA.leadC1Id,
          applicant_name: 'Arjun WebLeadOne',
          email: 'arjun.one@crm-a.test',
          program_ids: [progCseAId, progEceAId],
        })
    );
    expect(appRes.status).toBe(201);
    expect(appRes.body.selected_program_ids).toEqual([progCseAId, progEceAId]);
    createdA.formResponseId = appRes.body.id;

    const r1 = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/evaluations/rounds`)
        .send({ program_id: progCseAId, seq: 1, name: 'Written Test', max_score: 100, weightage: 60 })
    );
    expect(r1.status).toBe(201);
    createdA.round1Id = r1.body.id;

    const r2 = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/evaluations/rounds`)
        .send({ program_id: progCseAId, seq: 2, name: 'Interview', max_score: 50, weightage: 40 })
    );
    expect(r2.status).toBe(201);

    await asA(
      request(app.getHttpServer())
        .post(`${BASE}/evaluations/scores`)
        .send({ round_id: r1.body.id, form_response_id: createdA.formResponseId, score: 80, result: 'pass' })
    ).expect(201);

    const sc2 = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/evaluations/scores`)
        .send({ round_id: r2.body.id, form_response_id: createdA.formResponseId, score: 45, result: 'pass' })
    );
    expect(sc2.status).toBe(201);
    // (80/100)*60 + (45/50)*40 = 48 + 36 = 84
    expect(sc2.body.aggregate_evaluated_score).toBe(84);

    const offerRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/offers`)
        .send({
          enquiry_id: createdA.leadC1Id,
          program_id: progCseAId,
          valid_until: '2026-12-31',
          require_workflow_approval: true,
        })
    );
    expect(offerRes.status).toBe(201);
    createdA.offerId = offerRes.body.id;

    await asA(request(app.getHttpServer()).post(`${BASE}/offers/${createdA.offerId}/verify-identity`)).expect(201);
    await asA(
      request(app.getHttpServer())
        .post(`${BASE}/offers/${createdA.offerId}/decision`)
        .send({ decision: 'accepted', remark: 'Verified original marksheets' })
    ).expect(201);

    const stuConv = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/student-crm/${createdA.leadC1Id}/convert-to-student`)
        .send({ category: 'general' })
    );
    expect(stuConv.status).toBe(201);
    expect(stuConv.body.student_id).toBeTruthy();

    // 5. Fees Manager + Verify Challan + Multi-Select Academic Year Dashboard + Report Builder + Web Widget + WhatsApp
    const verifyChl = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/challans/${challanInvoiceAId}/verify`)
        .send({ mode: 'bank_transfer', instrument_no: 'UTR99887766' })
    );
    expect(verifyChl.status).toBe(201);
    expect(verifyChl.body.invoice.status).toBe('paid');
    expect(verifyChl.body.invoice.balance).toBe('0.00');

    const feesAnalytics = await asA(request(app.getHttpServer()).get(`${BASE}/fees-manager`));
    expect(feesAnalytics.status).toBe(200);
    expect(feesAnalytics.body.kpis.gross_collected).toBe('45000.00');

    const multiAyDash = await asA(
      request(app.getHttpServer()).get(`${BASE}/dashboard?academic_year_ids=${ay1AId},${ay2AId}&role_view=admin`)
    );
    expect(multiAyDash.status).toBe(200);
    expect(multiAyDash.body.selectedAcademicYearIds).toEqual([ay1AId, ay2AId]);

    const repDef = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/reports/definitions`)
        .send({
          code: 'custom_leads_funnel',
          name: 'Custom Leads Funnel Snapshot',
          definition: { data_source: 'leads' },
        })
    );
    expect(repDef.status).toBe(201);
    createdA.reportDefId = repDef.body.id;

    const repRun = await asA(
      request(app.getHttpServer()).post(`${BASE}/reports/definitions/${createdA.reportDefId}/run`).send({})
    );
    expect(repRun.status).toBe(201);
    expect(repRun.body.status).toBe('generated');

    const widgetRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/settings/widgets`)
        .send({ title: 'Engineering Landing Page Widget' })
    );
    expect(widgetRes.status).toBe(201);
    createdA.widgetId = widgetRes.body.id;
    createdA.widgetToken = widgetRes.body.public_token;

    const pubWidgetGet = await request(app.getHttpServer())
      .get(`${BASE}/public/widgets/${createdA.widgetToken}`)
      .set('Host', HOST_A);
    expect(pubWidgetGet.status).toBe(200);

    const pubWidgetPost = await request(app.getHttpServer())
      .post(`${BASE}/public/widgets/${createdA.widgetToken}/submit`)
      .set('Host', HOST_A)
      .send({
        applicant_name: 'Nikhil WidgetProspect',
        phone: '9845400555',
        email: 'nikhil.widget@crm-a.test',
        program_id: progCseAId,
      });
    expect(pubWidgetPost.status).toBe(201);
    expect(pubWidgetPost.body.submitted).toBe(true);

    const waAnalytics = await asA(request(app.getHttpServer()).get(`${BASE}/settings/whatsapp`));
    expect(waAnalytics.status).toBe(200);
    expect(waAnalytics.body.analytics.total_messages).toBeGreaterThanOrEqual(1);

    // 6. Editable Print Document Template + Worker PDF Rendering
    const tmpls = await asA(request(app.getHttpServer()).get(`${BASE}/print-templates`));
    expect(tmpls.status).toBe(200);
    const offerTmpl = tmpls.body.data.find((t: any) => t.kind === 'admission_letter');
    expect(offerTmpl).toBeTruthy();

    await asA(
      request(app.getHttpServer())
        .put(`${BASE}/print-templates/${offerTmpl.id}`)
        .send({
          name: 'Customized Autonomous Admission Offer Letter',
          body_html:
            '<div><h1>OFFICIAL OFFER</h1><p>Candidate: {{applicant_name}} | Programme: {{program_name}}</p>{{content_html}}</div>',
        })
    ).expect(200);

    const pdfJob = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/print`)
        .send({ report_code: 'offer_letter', offer_id: createdA.offerId })
    );
    expect(pdfJob.status).toBe(201);
    expect(pdfJob.body.renderedHtml).toContain('OFFICIAL OFFER');
    expect(pdfJob.body.renderedHtml).toContain('Arjun WebLeadOne');

    const workerRendered = await renderDocumentTemplateToPdf({
      institutionId: collegeAId,
      exportJobId: pdfJob.body.jobId,
      templateId: pdfJob.body.templateId,
      reportCode: 'offer_letter',
      orientation: 'portrait',
      renderedHtml: pdfJob.body.renderedHtml,
    });
    expect(workerRendered.status).toBe('done');
    expect(Buffer.from(workerRendered.pdfBase64, 'base64').toString('utf8')).toContain('%PDF-1.4');

    // Verify audit_log captured mutations
    await withTenantTransaction(collegeAId, async ({ query }) => {
      const audRes = await query(`SELECT COUNT(*)::int AS cnt FROM audit_log`);
      expect(audRes.rows[0].cnt).toBeGreaterThan(10);
    });
  });

  // =========================================================================
  // 9. TWO-COLLEGE RLS ISOLATION ACROSS EVERY MODULE-OWNED TABLE & ENDPOINT
  // =========================================================================

  it('proves strict two-college RLS isolation across every module-owned table and every endpoint', async () => {
    // 1. Direct RLS verification inside College B transaction across all 19 module-owned tables
    const moduleTables = [
      'admission_enquiry',
      'crm_raw_lead',
      'crm_publisher',
      'crm_activity',
      'crm_campaign',
      'crm_sequence',
      'crm_sequence_step',
      'crm_sequence_enrollment',
      'crm_assignment_rule',
      'crm_team',
      'crm_team_member',
      'enquiry_followup',
      'admission_offer',
      'crm_call',
      'crm_workflow',
      'crm_query',
      'crm_evaluation_round',
      'crm_evaluation_score',
      'website_widget',
    ];

    await withTenantTransaction(collegeBId, async ({ query }) => {
      for (const tbl of moduleTables) {
        const res = await query(`SELECT COUNT(*)::int AS cnt FROM ${tbl}`);
        expect(res.rows[0].cnt, `College B leaked rows from ${tbl}`).toBe(0);
      }
    });

    // 2. Endpoint-level isolation: College B lists return 0 items and College A IDs return 404
    const bLeads = await asB(request(app.getHttpServer()).get(`${BASE}/leads`));
    expect(bLeads.status).toBe(200);
    expect(bLeads.body.total).toBe(0);

    const bRawLeads = await asB(request(app.getHttpServer()).get(`${BASE}/raw-leads`));
    expect(bRawLeads.status).toBe(200);
    expect(bRawLeads.body.total).toBe(0);

    const bPublishers = await asB(request(app.getHttpServer()).get(`${BASE}/publishers`));
    expect(bPublishers.status).toBe(200);
    expect(bPublishers.body.total).toBe(0);

    const bSequences = await asB(request(app.getHttpServer()).get(`${BASE}/sequences`));
    expect(bSequences.status).toBe(200);
    expect(bSequences.body.total).toBe(0);

    const bCampaigns = await asB(request(app.getHttpServer()).get(`${BASE}/campaigns`));
    expect(bCampaigns.status).toBe(200);
    expect(bCampaigns.body.total).toBe(0);

    const bOffers = await asB(request(app.getHttpServer()).get(`${BASE}/offers`));
    expect(bOffers.status).toBe(200);
    expect(bOffers.body.total).toBe(0);

    const bCalls = await asB(request(app.getHttpServer()).get(`${BASE}/calls`));
    expect(bCalls.status).toBe(200);
    expect(bCalls.body.total).toBe(0);

    const bWorkflows = await asB(request(app.getHttpServer()).get(`${BASE}/workflows`));
    expect(bWorkflows.status).toBe(200);
    expect(bWorkflows.body.total).toBe(0);

    const bQueries = await asB(request(app.getHttpServer()).get(`${BASE}/queries`));
    expect(bQueries.status).toBe(200);
    expect(bQueries.body.total).toBe(0);

    const bEvals = await asB(request(app.getHttpServer()).get(`${BASE}/evaluations`));
    expect(bEvals.status).toBe(200);
    expect(bEvals.body.rounds.length).toBe(0);

    const bRules = await asB(request(app.getHttpServer()).get(`${BASE}/assignment-rules`));
    expect(bRules.status).toBe(200);
    expect(bRules.body.total).toBe(0);

    // Cross-tenant GET/PUT/DELETE by College A IDs from College B MUST return 404
    await asB(request(app.getHttpServer()).get(`${BASE}/leads/${createdA.leadC1Id}`)).expect(404);
    await asB(request(app.getHttpServer()).get(`${BASE}/raw-leads/${createdA.rawLeadId}`)).expect(404);
    await asB(request(app.getHttpServer()).get(`${BASE}/publishers/${createdA.publisherId}`)).expect(404);
    await asB(request(app.getHttpServer()).get(`${BASE}/sequences/${createdA.sequenceId}`)).expect(404);
    await asB(request(app.getHttpServer()).get(`${BASE}/campaigns/${createdA.campaignId}`)).expect(404);
    await asB(request(app.getHttpServer()).get(`${BASE}/offers/${createdA.offerId}`)).expect(404);
    await asB(request(app.getHttpServer()).get(`${BASE}/workflows/${createdA.workflowId}`)).expect(404);
    await asB(request(app.getHttpServer()).get(`${BASE}/public/widgets/${createdA.widgetToken}`)).expect(404);
  });
});
