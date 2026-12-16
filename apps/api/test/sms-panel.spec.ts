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
const BASE = '/api/v1/sms-panel';
const HOST_A = 'smspanel-a.test';
const HOST_B = 'smspanel-b.test';

async function cleanupSmsPanelColleges(query: any) {
  const insts = await query("SELECT id FROM institution WHERE code IN ('test_sms_a', 'test_sms_b')");
  const ids = insts.rows.map((r: any) => r.id);
  if (ids.length === 0) return;
  const del = (sql: string) => query(sql, [ids]);

  await del('DELETE FROM audit_log WHERE institution_id = ANY($1)');
  await del('DELETE FROM webhook_event WHERE institution_id = ANY($1)');
  await del('DELETE FROM message WHERE institution_id = ANY($1)');
  await del('DELETE FROM message_template WHERE institution_id = ANY($1)');
  await del('DELETE FROM sms_sender_id WHERE institution_id = ANY($1)');
  await del('DELETE FROM integration_account WHERE institution_id = ANY($1)');
  await del('DELETE FROM access_grant WHERE institution_id = ANY($1)');
  await del('DELETE FROM user_module_access WHERE institution_id = ANY($1)');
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

describe('Prompt 11: SMS, Email and WhatsApp (sms_panel) Module Suite', () => {
  let app: INestApplication;

  let collegeAId: string;
  let collegeBId: string;

  let staffSenderUserId: string;
  let viewerOnlyUserId: string;

  let adminAToken: string;
  let staffSenderToken: string;
  let viewerOnlyToken: string;
  let restrictedToken: string;
  let adminBToken: string;
  let platformOperatorToken: string;

  let twilioAccountAId: string;
  let resendAccountAId: string;

  const createdA: Record<string, string> = {};

  const asA = (req: request.Test, token = adminAToken) =>
    req.set('Host', HOST_A).set('Authorization', `Bearer ${token}`);
  const asB = (req: request.Test, token = adminBToken) =>
    req.set('Host', HOST_B).set('Authorization', `Bearer ${token}`);

  beforeAll(async () => {
    const pwHash = await bcrypt.hash('Password@123', 10);
    let adminAUserId = '';
    let restrictedUserId = '';
    let adminBUserId = '';

    await withPlatformTransaction(async ({ query }) => {
      await cleanupSmsPanelColleges(query);

      const permEntries = [
        ['sms_panel.sms_sender_id', 'view'],
        ['sms_panel.sms_sender_id', 'create'],
        ['sms_panel.sms_sender_id', 'update'],
        ['sms_panel.sms_sender_id', 'delete'],
        ['sms_panel.sms_sender_id', 'export'],
        ['sms_panel.sms_sender_id', 'import'],
        ['sms_panel.settings', 'configure'],
        ['sms_panel.settings', 'approve'],
      ];
      for (const [mod, act] of permEntries) {
        await query(
          `INSERT INTO permission (module, action, code)
           VALUES ($1, $2, $3)
           ON CONFLICT (module, action) DO UPDATE SET code = EXCLUDED.code`,
          [mod, act, `${mod}.${act}`]
        );
      }

      // Ensure sms_panel exists in module_catalog as non-core (is_core = false)
      await query(
        `INSERT INTO module_catalog (code, name, suite, requires, institution_types, is_core)
         VALUES ('sms_panel', 'SMS, email and WhatsApp', 'engagement', '{}', NULL, false)
         ON CONFLICT (code) DO NOTHING`
      );

      // ----------------- COLLEGE A (starts with sms_panel OFF by default!) -----------------
      const aRes = await query(
        `INSERT INTO institution (code, name, type, affiliation, status)
         VALUES ('test_sms_a', 'SMS Panel Test College A', 'autonomous_college', 'State Univ', 'active')
         RETURNING id`
      );
      collegeAId = aRes.rows[0].id.toString();
      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeAId,
        HOST_A,
      ]);
      await query(
        `INSERT INTO institution_profile (institution_id, short_name, institute_code) VALUES ($1, 'SMSA', 'AISHE-SMS-A')`,
        [collegeAId]
      );
      await query(
        `INSERT INTO department (institution_id, code, name, kind) VALUES ($1, 'CSE', 'Computer Science', 'academic')`,
        [collegeAId]
      );

      // Admin A
      const pAdmin = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email, phone)
         VALUES ($1, 'Admin', 'SMS-A', 'admin@sms-a.test', '+919800000001') RETURNING id`,
        [collegeAId]
      );
      const uAdmin = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin@sms-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pAdmin.rows[0].id, pwHash]
      );
      adminAUserId = uAdmin.rows[0].id.toString();

      // Staff Sender User (has view/export permissions; must be registered in access_grant before sending)
      const pStaff = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email, phone)
         VALUES ($1, 'Priya', 'Dispatcher', 'dispatcher@sms-a.test', '+919800000002') RETURNING id`,
        [collegeAId]
      );
      const uStaff = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'dispatcher@sms-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pStaff.rows[0].id, pwHash]
      );
      staffSenderUserId = uStaff.rows[0].id.toString();

      // Viewer-only User (only sms_panel.sms_sender_id.view)
      const pViewer = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Auditor', 'ReadOnly', 'viewer@sms-a.test') RETURNING id`,
        [collegeAId]
      );
      const uViewer = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'viewer@sms-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pViewer.rows[0].id, pwHash]
      );
      viewerOnlyUserId = uViewer.rows[0].id.toString();

      // Restricted User (no sms_panel permissions)
      const pRest = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Guest', 'NoSmsPerm', 'guest@sms-a.test') RETURNING id`,
        [collegeAId]
      );
      const uRest = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'guest@sms-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pRest.rows[0].id, pwHash]
      );
      restrictedUserId = uRest.rows[0].id.toString();

      // ----------------- COLLEGE B -----------------
      const bRes = await query(
        `INSERT INTO institution (code, name, type, affiliation, status)
         VALUES ('test_sms_b', 'SMS Panel Test College B', 'affiliated_college', 'Central Univ', 'active')
         RETURNING id`
      );
      collegeBId = bRes.rows[0].id.toString();
      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeBId,
        HOST_B,
      ]);
      await query(
        `INSERT INTO institution_profile (institution_id, short_name, institute_code) VALUES ($1, 'SMSB', 'AISHE-SMS-B')`,
        [collegeBId]
      );
      // Enable sms_panel on College B so RLS isolation tests run against an active College B
      await query(`INSERT INTO tenant_module (institution_id, module_code, enabled) VALUES ($1, 'sms_panel', true)`, [
        collegeBId,
      ]);

      const pAdminB = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Admin', 'SMS-B', 'admin@sms-b.test') RETURNING id`,
        [collegeBId]
      );
      const uAdminB = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin@sms-b.test', $3, 'active') RETURNING id`,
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
    staffSenderToken = signToken({
      userId: staffSenderUserId,
      institutionId: collegeAId,
      roles: ['Faculty Member'],
      permissions: ['sms_panel.sms_sender_id.view', 'sms_panel.sms_sender_id.export'],
    });
    viewerOnlyToken = signToken({
      userId: viewerOnlyUserId,
      institutionId: collegeAId,
      roles: ['Staff'],
      permissions: ['sms_panel.sms_sender_id.view'],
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
      await cleanupSmsPanelColleges(query);
    });
    await closePools();
  });

  // =========================================================================
  // 1. MODULE SWITCH TEST: OFF BY DEFAULT -> HIDDEN IN NAV & 403 MODULE_DISABLED; SWITCH ON -> ACTIVE
  // =========================================================================

  it('1. Hides sms_panel from navigation and returns 403 MODULE_DISABLED on every endpoint when switched off, and activates cleanly when switched on', async () => {
    // College A starts with sms_panel OFF (not enabled in tenant_module)
    const navOff = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    expect(navOff.status).toBe(200);
    const navCodesOff = navOff.body.suites.flatMap((s: any) => s.modules.map((m: any) => m.code));
    expect(navCodesOff).not.toContain('sms_panel');

    // Every sms_panel endpoint returns 403 MODULE_DISABLED when off (even for College Admin and @Public webhooks!)
    for (const ep of ['/dashboard', '/senders', '/templates', '/delivery-reports', '/settings']) {
      const res = await asA(request(app.getHttpServer()).get(`${BASE}${ep}`));
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('MODULE_DISABLED');
    }
    const whOff = await request(app.getHttpServer())
      .post(`${BASE}/webhooks/twilio-status`)
      .set('Host', HOST_A)
      .send({ MessageSid: 'SM_off', MessageStatus: 'delivered' });
    expect(whOff.status).toBe(403);
    expect(whOff.body.code).toBe('MODULE_DISABLED');

    // Platform operator switches ON sms_panel for College A and provisions Twilio + Resend + WhatsApp integration_account rows
    const swOn = await request(app.getHttpServer())
      .post(`/api/v1/platform/colleges/${collegeAId}/modules`)
      .set('Authorization', `Bearer ${platformOperatorToken}`)
      .send({ moduleCode: 'sms_panel', enabled: true });
    expect(swOn.status).toBe(201);

    const twAcc = await request(app.getHttpServer())
      .post(`/api/v1/platform/colleges/${collegeAId}/integrations`)
      .set('Authorization', `Bearer ${platformOperatorToken}`)
      .send({
        kind: 'sms',
        provider: 'twilio',
        public_config: { messaging_service_sid: 'MG_test_sms_a' },
        secret_ref: 'vault://campus-erp/test_sms_a/twilio',
      });
    expect(twAcc.status).toBe(201);
    twilioAccountAId = String(twAcc.body.id);

    const reAcc = await request(app.getHttpServer())
      .post(`/api/v1/platform/colleges/${collegeAId}/integrations`)
      .set('Authorization', `Bearer ${platformOperatorToken}`)
      .send({
        kind: 'email',
        provider: 'resend',
        public_config: { from_domain: 'sms-a.campus-erp.in' },
        secret_ref: 'vault://campus-erp/test_sms_a/resend',
      });
    expect(reAcc.status).toBe(201);
    resendAccountAId = String(reAcc.body.id);

    await request(app.getHttpServer())
      .post(`/api/v1/platform/colleges/${collegeAId}/integrations`)
      .set('Authorization', `Bearer ${platformOperatorToken}`)
      .send({
        kind: 'whatsapp',
        provider: 'twilio_whatsapp',
        public_config: { business_number: '+918011223344' },
        secret_ref: 'vault://campus-erp/test_sms_a/whatsapp',
      });

    // Navigation now includes sms_panel -> /sms-panel
    const navOn = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    expect(navOn.status).toBe(200);
    const navCodesOn = navOn.body.suites.flatMap((s: any) => s.modules.map((m: any) => m.code));
    expect(navCodesOn).toContain('sms_panel');
  });

  // =========================================================================
  // 2. GRANULAR ROLE PERMISSIONS & USER REGISTRATION (access_grant)
  // =========================================================================

  it('2. Enforces granular role permissions and User Registration (access_grant) for staff dispatchers', async () => {
    // Restricted user has no access to sms_panel -> 403
    const deniedDash = await asA(request(app.getHttpServer()).get(`${BASE}/dashboard`), restrictedToken);
    expect(deniedDash.status).toBe(403);

    // Viewer-only user can read dashboard & senders, but gets 403 on createSender or updateSettings
    const okView = await asA(request(app.getHttpServer()).get(`${BASE}/dashboard`), viewerOnlyToken);
    expect(okView.status).toBe(200);
    expect(okView.body.integrations.length).toBe(3);

    const deniedCreateSender = await asA(request(app.getHttpServer()).post(`${BASE}/senders`), viewerOnlyToken).send({
      sender_id: 'NOAUTH',
      status: 'pending',
    });
    expect(deniedCreateSender.status).toBe(403);

    const deniedConfigure = await asA(request(app.getHttpServer()).put(`${BASE}/settings`), viewerOnlyToken).send({
      daily_sms_cap: 999,
    });
    expect(deniedConfigure.status).toBe(403);

    // Before User Registration, staffSenderToken gets 403 SMS_USER_NOT_REGISTERED when trying POST /send
    const unregSend = await asA(request(app.getHttpServer()).post(`${BASE}/send`), staffSenderToken).send({
      channel: 'email',
      to_addresses: ['student@sms-a.test'],
      subject: 'Should Fail Before User Registration',
      body: 'Not registered yet',
    });
    expect(unregSend.status).toBe(403);
    expect(unregSend.body.code).toBe('SMS_USER_NOT_REGISTERED');

    // Admin registers staffSenderUserId on User Registration screen -> access_grant created
    const regRes = await asA(request(app.getHttpServer()).post(`${BASE}/users`)).send({
      user_id: staffSenderUserId,
      channels: ['sms', 'email', 'whatsapp'],
      daily_limit: 500,
    });
    expect(regRes.status).toBe(201);
    createdA.userGrantId = String(regRes.body.id);

    const listReg = await asA(request(app.getHttpServer()).get(`${BASE}/users`));
    expect(listReg.status).toBe(200);
    expect(listReg.body.total).toBe(1);
  });

  // =========================================================================
  // 3. BUSINESS RULE 1: SMS REQUIRES APPROVED INDIA DLT TEMPLATE & SENDER ID
  // =========================================================================

  it('3. Business Rule 1: SMS can only be sent with an approved DLT template and approved DLT sender ID', async () => {
    // Register 1 pending Sender ID and 1 approved DLT Sender ID
    const pendSender = await asA(request(app.getHttpServer()).post(`${BASE}/senders`)).send({
      sender_id: 'CMPPND',
      dlt_entity_id: '1201159000001111111',
      status: 'pending',
    });
    expect(pendSender.status).toBe(201);
    createdA.pendingSenderId = String(pendSender.body.id);

    const appSender = await asA(request(app.getHttpServer()).post(`${BASE}/senders`)).send({
      sender_id: 'CMPERP',
      dlt_entity_id: '1201159000001111111',
      status: 'approved',
    });
    expect(appSender.status).toBe(201);
    createdA.approvedSenderId = String(appSender.body.id);

    // Create 1 unapproved SMS template and 1 DLT-approved SMS template
    const draftTmpl = await asA(request(app.getHttpServer()).post(`${BASE}/templates`)).send({
      channel: 'sms',
      name: 'Unapproved Draft SMS',
      body: 'Hello {{student_name}}, draft text.',
      is_approved: false,
    });
    expect(draftTmpl.status).toBe(201);
    createdA.unapprovedSmsTemplateId = String(draftTmpl.body.id);

    const appTmpl = await asA(request(app.getHttpServer()).post(`${BASE}/templates`)).send({
      channel: 'sms',
      name: 'Fee Reminder (DLT Approved)',
      body: 'Dear {{student_name}}, fee installment is due on {{due_date}}. - Campus ERP',
      dlt_template_id: '1207161000009988776',
      is_approved: true,
      sender_id: createdA.approvedSenderId,
    });
    expect(appTmpl.status).toBe(201);
    createdA.approvedSmsTemplateId = String(appTmpl.body.id);

    // 3a. Free-text SMS without template_id -> 422 DLT_TEMPLATE_REQUIRED
    const noTmpl = await asA(request(app.getHttpServer()).post(`${BASE}/send`), staffSenderToken).send({
      channel: 'sms',
      sender_id: createdA.approvedSenderId,
      to_addresses: ['+919845000001'],
      body: 'Ad-hoc free text SMS',
    });
    expect(noTmpl.status).toBe(422);
    expect(noTmpl.body.code).toBe('DLT_TEMPLATE_REQUIRED');

    // 3b. SMS with unapproved template -> 422 DLT_TEMPLATE_NOT_APPROVED
    const unappTmplSend = await asA(request(app.getHttpServer()).post(`${BASE}/send`), staffSenderToken).send({
      channel: 'sms',
      sender_id: createdA.approvedSenderId,
      template_id: createdA.unapprovedSmsTemplateId,
      to_addresses: ['+919845000001'],
    });
    expect(unappTmplSend.status).toBe(422);
    expect(unappTmplSend.body.code).toBe('DLT_TEMPLATE_NOT_APPROVED');

    // 3c. SMS with pending (unapproved) Sender ID -> 422 DLT_SENDER_NOT_APPROVED
    const pendSenderSend = await asA(request(app.getHttpServer()).post(`${BASE}/send`), staffSenderToken).send({
      channel: 'sms',
      sender_id: createdA.pendingSenderId,
      template_id: createdA.approvedSmsTemplateId,
      to_addresses: ['+919845000001'],
    });
    expect(pendSenderSend.status).toBe(422);
    expect(pendSenderSend.body.code).toBe('DLT_SENDER_NOT_APPROVED');

    // 3d. SMS with BOTH approved DLT template AND approved DLT Sender ID -> 201 Created!
    const validSms = await asA(request(app.getHttpServer()).post(`${BASE}/send`), staffSenderToken).send({
      channel: 'sms',
      sender_id: createdA.approvedSenderId,
      template_id: createdA.approvedSmsTemplateId,
      to_addresses: ['+919845000101', '+919845000102'],
      variables: { student_name: 'Aarav', due_date: '31/12/2026' },
    });
    expect(validSms.status).toBe(201);
    expect(validSms.body.provider).toBe('twilio');
    expect(validSms.body.sentCount).toBe(2);
    expect(validSms.body.messages[0].body).toContain('Dear Aarav, fee installment is due on 31/12/2026.');
    expect(String(validSms.body.messages[0].account_id)).toBe(twilioAccountAId);
    expect(String(validSms.body.messages[0].provider_message_id)).toMatch(/^SM[0-9a-f]+$/);

    createdA.smsMsg1Id = String(validSms.body.messages[0].id);
    createdA.smsMsg1Sid = String(validSms.body.messages[0].provider_message_id);
    createdA.smsMsg2Id = String(validSms.body.messages[1].id);
    createdA.smsMsg2Sid = String(validSms.body.messages[1].provider_message_id);
  });

  // =========================================================================
  // 4. BUSINESS RULES 2 & 3: TWILIO SMS CALLBACKS, RESEND EMAILS & WEBHOOKS
  // =========================================================================

  it('4. Business Rules 2 & 3: Email always goes through Resend and SMS through Twilio; callbacks update delivered_at and error', async () => {
    // 4a. Reject cross-provider attempts
    const badSmsProv = await asA(request(app.getHttpServer()).post(`${BASE}/send`)).send({
      channel: 'sms',
      requested_provider: 'resend',
      sender_id: createdA.approvedSenderId,
      template_id: createdA.approvedSmsTemplateId,
      to_addresses: ['+919845000103'],
    });
    expect(badSmsProv.status).toBe(422);
    expect(badSmsProv.body.code).toBe('INVALID_CHANNEL_PROVIDER');

    const badEmailProv = await asA(request(app.getHttpServer()).post(`${BASE}/send`)).send({
      channel: 'email',
      requested_provider: 'twilio',
      to_addresses: ['student@sms-a.test'],
      body: 'Wrong provider attempt',
    });
    expect(badEmailProv.status).toBe(422);
    expect(badEmailProv.body.code).toBe('INVALID_CHANNEL_PROVIDER');

    // 4b. Send 2 Emails -> always routed through Resend and recorded in message table
    const emailSend = await asA(request(app.getHttpServer()).post(`${BASE}/send`), staffSenderToken).send({
      channel: 'email',
      subject: 'Semester Exam Hall Ticket Published',
      body: 'Dear Student, download your hall ticket from Campus ERP.',
      to_addresses: ['stud1@sms-a.test', 'bounce@sms-a.test'],
    });
    expect(emailSend.status).toBe(201);
    expect(emailSend.body.provider).toBe('resend');
    expect(emailSend.body.sentCount).toBe(2);
    expect(String(emailSend.body.messages[0].account_id)).toBe(resendAccountAId);
    expect(String(emailSend.body.messages[0].provider_message_id)).toMatch(/^re_[0-9a-f]+$/);

    const email1Id = String(emailSend.body.messages[0].id);
    const email1ProviderId = String(emailSend.body.messages[0].provider_message_id);
    const email2Id = String(emailSend.body.messages[1].id);
    const email2ProviderId = String(emailSend.body.messages[1].provider_message_id);

    // 4c. Twilio Status Callback: msg1 -> delivered (sets delivered_at), msg2 -> failed (sets error) + idempotent replay
    const twDeliv = await request(app.getHttpServer())
      .post(`${BASE}/webhooks/twilio-status`)
      .set('Host', HOST_A)
      .send({
        MessageSid: createdA.smsMsg1Sid,
        MessageStatus: 'delivered',
      });
    expect(twDeliv.status).toBe(201);
    expect(twDeliv.body.processed).toBe(true);

    const twReplay = await request(app.getHttpServer())
      .post(`${BASE}/webhooks/twilio-status`)
      .set('Host', HOST_A)
      .send({
        MessageSid: createdA.smsMsg1Sid,
        MessageStatus: 'delivered',
      });
    expect(twReplay.status).toBe(201);
    expect(twReplay.body.duplicate).toBe(true);

    const twFail = await request(app.getHttpServer())
      .post(`${BASE}/webhooks/twilio-status`)
      .set('Host', HOST_A)
      .send({
        MessageSid: createdA.smsMsg2Sid,
        MessageStatus: 'undelivered',
        ErrorCode: '30005',
        ErrorMessage: 'Unknown destination handset',
      });
    expect(twFail.status).toBe(201);

    const checkMsg1 = await asA(request(app.getHttpServer()).get(`${BASE}/delivery-reports/${createdA.smsMsg1Id}`));
    expect(checkMsg1.status).toBe(200);
    expect(checkMsg1.body.status).toBe('delivered');
    expect(checkMsg1.body.delivered_at).toBeTruthy();
    expect(checkMsg1.body.error).toBeNull();

    const checkMsg2 = await asA(request(app.getHttpServer()).get(`${BASE}/delivery-reports/${createdA.smsMsg2Id}`));
    expect(checkMsg2.status).toBe(200);
    expect(checkMsg2.body.status).toBe('failed');
    expect(checkMsg2.body.error).toBe('Unknown destination handset');

    // 4d. Resend Email Webhooks: email1 -> email.delivered, email2 -> email.bounced
    const reDeliv = await request(app.getHttpServer())
      .post(`${BASE}/webhooks/resend`)
      .set('Host', HOST_A)
      .send({
        type: 'email.delivered',
        data: { email_id: email1ProviderId },
      });
    expect(reDeliv.status).toBe(201);

    const reBounce = await request(app.getHttpServer())
      .post(`${BASE}/webhooks/resend`)
      .set('Host', HOST_A)
      .send({
        type: 'email.bounced',
        data: { email_id: email2ProviderId, bounce: { message: 'Mailbox does not exist' } },
      });
    expect(reBounce.status).toBe(201);

    const checkEmail1 = await asA(request(app.getHttpServer()).get(`${BASE}/delivery-reports/${email1Id}`));
    expect(checkEmail1.body.status).toBe('delivered');
    expect(checkEmail1.body.delivered_at).toBeTruthy();

    const checkEmail2 = await asA(request(app.getHttpServer()).get(`${BASE}/delivery-reports/${email2Id}`));
    expect(checkEmail2.body.status).toBe('failed');
    expect(checkEmail2.body.error).toBe('Mailbox does not exist');

    // 4e. Approved WhatsApp Template & Send
    const waTmpl = await asA(request(app.getHttpServer()).post(`${BASE}/templates`)).send({
      channel: 'whatsapp',
      name: 'Practical Exam WhatsApp Alert',
      body: 'Hi {{student_name}}, check your practical exam schedule on Campus ERP.',
      is_approved: true,
    });
    expect(waTmpl.status).toBe(201);

    const waSend = await asA(request(app.getHttpServer()).post(`${BASE}/send`), staffSenderToken).send({
      channel: 'whatsapp',
      template_id: waTmpl.body.id,
      to_addresses: ['+919845000201'],
      variables: { student_name: 'Ananya' },
    });
    expect(waSend.status).toBe(201);
    expect(waSend.body.sentCount).toBe(1);
  });

  // =========================================================================
  // 5. IMPORTS, FILTERED EXPORTS, SETTINGS, EDITABLE TEMPLATE & WORKER PDF
  // =========================================================================

  it('5. Supports CSV import templates, validation errors, round-trips, filtered exports, SMS settings & worker PDF rendering', async () => {
    const senderTmplCsv = await asA(request(app.getHttpServer()).get(`${BASE}/senders/import/template`));
    expect(senderTmplCsv.status).toBe(200);
    expect(senderTmplCsv.text).toContain('sender_id,dlt_entity_id,status');

    const senderImp = await asA(request(app.getHttpServer()).post(`${BASE}/senders/import`)).send({
      csvContent: [
        'sender_id,dlt_entity_id,status',
        'CMPFEE,1201159000001111111,approved',
        'BAD!HDR,1201159000001111111,approved',
        ',1201159000001111111,pending',
      ].join('\n'),
    });
    expect(senderImp.status).toBe(201);
    expect(senderImp.body.totalRows).toBe(3);
    expect(senderImp.body.okRows).toBe(1);
    expect(senderImp.body.errorRows).toBe(2);

    const errCsv = await asA(request(app.getHttpServer()).get(`${BASE}/imports/${senderImp.body.jobId}/errors`));
    expect(errCsv.status).toBe(200);
    expect(errCsv.text).toContain('sender_id is required');

    const expSenders = await asA(request(app.getHttpServer()).get(`${BASE}/senders/export?status=approved`));
    expect(expSenders.status).toBe(200);
    expect(expSenders.body.rowCount).toBe(2);
    expect(expSenders.body.csv).toContain('CMPFEE');

    // Filtered Delivery Reports CSV export (status=failed -> 2 rows: 1 SMS + 1 Email)
    const expFailed = await asA(
      request(app.getHttpServer()).get(`${BASE}/delivery-reports/export?status=failed`),
      staffSenderToken
    );
    expect(expFailed.status).toBe(200);
    expect(expFailed.body.rowCount).toBe(2);
    expect(expFailed.body.csv).toContain('Unknown destination handset');
    expect(expFailed.body.csv).toContain('Mailbox does not exist');

    // Edit & Delete SMS Template + Save SMS Settings
    const updTmpl = await asA(
      request(app.getHttpServer()).put(`${BASE}/templates/${createdA.unapprovedSmsTemplateId}`)
    ).send({
      name: 'Updated Convocation SMS (Approved)',
      dlt_template_id: '1207161000005555555',
      is_approved: true,
    });
    expect(updTmpl.status).toBe(200);
    expect(updTmpl.body.is_approved).toBe(true);

    const delTmpl = await asA(
      request(app.getHttpServer()).delete(`${BASE}/templates/${createdA.unapprovedSmsTemplateId}`)
    );
    expect(delTmpl.status).toBe(200);

    const saveSet = await asA(request(app.getHttpServer()).put(`${BASE}/settings`)).send({
      dlt_principal_entity_id: '1201159000001111111',
      daily_sms_cap: 25000,
      enable_whatsapp_fallback: true,
    });
    expect(saveSet.status).toBe(200);
    expect(saveSet.body.settings.daily_sms_cap).toBe(25000);

    // Editable document_template + Worker PDF render
    const prTmpls = await asA(request(app.getHttpServer()).get(`${BASE}/print-templates`));
    expect(prTmpls.status).toBe(200);
    const prTmpl = prTmpls.body.data[0];

    await asA(request(app.getHttpServer()).put(`${BASE}/print-templates/${prTmpl.id}`)).send({
      name: 'Verified DLT Delivery Audit Register v2',
      header_html: '<header><h1>{{institute_name}} — Verified Messaging Register</h1></header>',
    });

    const pdfJob = await asA(request(app.getHttpServer()).post(`${BASE}/print`)).send({
      report_code: 'delivery_report',
    });
    expect(pdfJob.status).toBe(201);
    expect(pdfJob.body.renderedHtml).toContain('Verified Messaging Register');
    expect(Buffer.from(pdfJob.body.pdfBase64, 'base64').toString('utf8')).toContain('%PDF-1.4');

    const workerPdf = await renderDocumentTemplateToPdf({
      institutionId: collegeAId,
      exportJobId: pdfJob.body.jobId,
      templateId: String(prTmpl.id),
      renderedHtml: pdfJob.body.renderedHtml,
    });
    expect(workerPdf.status).toBe('done');
  });

  // =========================================================================
  // 6. TWO-COLLEGE RLS ISOLATION & AUDIT LOG VERIFICATION
  // =========================================================================

  it('6. Enforces strict two-college RLS isolation across sms_sender_id, message_template, message, access_grant & settings, and writes audit_log', async () => {
    const bDash = await asB(request(app.getHttpServer()).get(`${BASE}/dashboard`));
    expect(bDash.status).toBe(200);
    expect(bDash.body.kpis.total_senders).toBe(0);
    expect(bDash.body.kpis.total_templates).toBe(0);
    expect(bDash.body.kpis.total_messages).toBe(0);

    const bSenderA = await asB(request(app.getHttpServer()).get(`${BASE}/senders/${createdA.approvedSenderId}`));
    expect(bSenderA.status).toBe(404);

    const bTmplA = await asB(request(app.getHttpServer()).get(`${BASE}/templates/${createdA.approvedSmsTemplateId}`));
    expect(bTmplA.status).toBe(404);

    const bReportA = await asB(request(app.getHttpServer()).get(`${BASE}/delivery-reports/${createdA.smsMsg1Id}`));
    expect(bReportA.status).toBe(404);

    const bUsers = await asB(request(app.getHttpServer()).get(`${BASE}/users`));
    expect(bUsers.body.total).toBe(0);

    // Cross-tenant Twilio webhook sent to College B's host cannot alter College A's message!
    const crossWh = await request(app.getHttpServer())
      .post(`${BASE}/webhooks/twilio-status`)
      .set('Host', HOST_B)
      .send({
        EventId: 'cross_tenant_attempt_1',
        MessageSid: createdA.smsMsg1Sid,
        MessageStatus: 'failed',
        ErrorMessage: 'Cross-tenant spoof attempt',
      });
    expect(crossWh.status).toBe(201);
    expect(crossWh.body.matchedMessage).toBeNull();

    const verifyStillDelivered = await asA(
      request(app.getHttpServer()).get(`${BASE}/delivery-reports/${createdA.smsMsg1Id}`)
    );
    expect(verifyStillDelivered.body.status).toBe('delivered');

    // Cross-tenant JWT rejected
    const crossJwt = await request(app.getHttpServer())
      .get(`${BASE}/dashboard`)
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
