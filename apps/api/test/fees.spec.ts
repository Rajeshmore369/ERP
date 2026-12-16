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
const BASE = '/api/v1/fees';
const HOST_A = 'fees-a.test';
const HOST_B = 'fees-b.test';
const WEBHOOK_SECRET = 'razorpay_webhook_secret_2026';

async function cleanupFeesColleges(query: any) {
  const insts = await query("SELECT id FROM institution WHERE code IN ('test_fees_a', 'test_fees_b')");
  const ids = insts.rows.map((r: any) => r.id);
  if (ids.length === 0) return;
  const del = (sql: string) => query(sql, [ids]);

  await del('DELETE FROM audit_log WHERE institution_id = ANY($1)');
  await del('DELETE FROM notification WHERE institution_id = ANY($1)');
  await del('DELETE FROM message WHERE institution_id = ANY($1)');
  await del('DELETE FROM webhook_event WHERE institution_id = ANY($1)');
  await del('DELETE FROM payment_request WHERE institution_id = ANY($1)');
  await del('DELETE FROM opening_balance WHERE institution_id = ANY($1)');
  await del('DELETE FROM optional_fee_offer WHERE institution_id = ANY($1)');
  await del('DELETE FROM fee_category_change WHERE institution_id = ANY($1)');
  await del('DELETE FROM workflow_action WHERE institution_id = ANY($1)');
  await del('DELETE FROM workflow_instance WHERE institution_id = ANY($1)');
  await del('DELETE FROM workflow_definition WHERE institution_id = ANY($1)');
  await del('DELETE FROM general_receipt WHERE institution_id = ANY($1)');
  await del('DELETE FROM student_fine WHERE institution_id = ANY($1)');
  await del('DELETE FROM challan WHERE institution_id = ANY($1)');
  await del('DELETE FROM cash_denomination WHERE institution_id = ANY($1)');
  await del('DELETE FROM fine_rule WHERE institution_id = ANY($1)');
  await del('DELETE FROM student_installment WHERE institution_id = ANY($1)');
  await del('DELETE FROM installment_template_line WHERE institution_id = ANY($1)');
  await del('DELETE FROM installment_template WHERE institution_id = ANY($1)');
  await del('DELETE FROM student_wallet_entry WHERE institution_id = ANY($1)');
  await del('DELETE FROM scholarship_award WHERE institution_id = ANY($1)');
  await del('DELETE FROM concession WHERE institution_id = ANY($1)');
  await del('DELETE FROM payment_allocation WHERE institution_id = ANY($1)');
  await del('DELETE FROM gateway_order WHERE institution_id = ANY($1)');
  await del('DELETE FROM payment WHERE institution_id = ANY($1)');
  await del('DELETE FROM fee_invoice_line WHERE institution_id = ANY($1)');
  await del('DELETE FROM fee_invoice WHERE institution_id = ANY($1)');
  await del('DELETE FROM fee_structure_item WHERE institution_id = ANY($1)');
  await del('DELETE FROM fee_structure WHERE institution_id = ANY($1)');
  await del('DELETE FROM fee_head WHERE institution_id = ANY($1)');
  await del('DELETE FROM fee_head_group WHERE institution_id = ANY($1)');
  await del('DELETE FROM bank_account WHERE institution_id = ANY($1)');
  await del('DELETE FROM number_series WHERE institution_id = ANY($1)');
  await del('DELETE FROM guardian WHERE institution_id = ANY($1)');
  await del('DELETE FROM student_enrollment WHERE institution_id = ANY($1)');
  await del('DELETE FROM section WHERE institution_id = ANY($1)');
  await del('DELETE FROM term WHERE institution_id = ANY($1)');
  await del('DELETE FROM batch WHERE institution_id = ANY($1)');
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

describe('Prompt 15: Fees and Online Payment (fees) Module Suite', () => {
  let app: INestApplication;

  let collegeAId: string;
  let collegeBId: string;
  let ay1AId: string;
  let ay2AId: string;
  let progAId: string;
  let secAId: string;

  let student1AId: string;
  let student2AId: string;
  let student3AId: string;

  let adminAToken: string;
  let accountantToken: string;
  let viewerToken: string;
  let student1Token: string;
  let parent1Token: string;
  let restrictedToken: string;
  let adminBToken: string;

  const createdA: Record<string, string> = {};

  const asA = (req: request.Test, token = adminAToken) =>
    req.set('Host', HOST_A).set('Authorization', `Bearer ${token}`);
  const asB = (req: request.Test, token = adminBToken) =>
    req.set('Host', HOST_B).set('Authorization', `Bearer ${token}`);

  beforeAll(async () => {
    const pwHash = await bcrypt.hash('Password@123', 10);
    let adminAUserId = '';
    let adminAPersonId = '';
    let accountantUserId = '';
    let accountantPersonId = '';
    let viewerUserId = '';
    let student1UserId = '';
    let student1PersonId = '';
    let parent1UserId = '';
    let parent1PersonId = '';
    let restrictedUserId = '';
    let adminBUserId = '';

    await withPlatformTransaction(async ({ query }) => {
      await cleanupFeesColleges(query);

      // ----------------- COLLEGE A (starts with fees OFF by default) -----------------
      const instA = await query(
        `INSERT INTO institution (code, name, type, status)
         VALUES ('test_fees_a', 'Fees Test Autonomous College A', 'autonomous_college', 'active')
         RETURNING id`
      );
      collegeAId = String(instA.rows[0].id);

      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeAId,
        HOST_A,
      ]);

      const ay1 = await query(
        `INSERT INTO academic_year (institution_id, label, starts_on, ends_on, is_current)
         VALUES ($1, '2026-27', '2026-06-01', '2027-05-31', true) RETURNING id`,
        [collegeAId]
      );
      ay1AId = String(ay1.rows[0].id);

      const ay2 = await query(
        `INSERT INTO academic_year (institution_id, label, starts_on, ends_on, is_current)
         VALUES ($1, '2027-28', '2027-06-01', '2028-05-31', false) RETURNING id`,
        [collegeAId]
      );
      ay2AId = String(ay2.rows[0].id);

      const deptA = await query(
        `INSERT INTO department (institution_id, code, name, kind)
         VALUES ($1, 'CSE', 'Computer Science & Engineering', 'academic') RETURNING id`,
        [collegeAId]
      );
      const progA = await query(
        `INSERT INTO program (institution_id, department_id, code, name, level, duration_terms, sanctioned_intake, is_active)
         VALUES ($1, $2, 'BTECH-CSE', 'B.Tech Computer Science', 'ug', 8, 120, true) RETURNING id`,
        [collegeAId, deptA.rows[0].id]
      );
      progAId = String(progA.rows[0].id);

      const batchA = await query(
        `INSERT INTO batch (institution_id, program_id, start_year, end_year)
         VALUES ($1, $2, 2026, 2030) RETURNING id`,
        [collegeAId, progAId]
      );
      const termA = await query(
        `INSERT INTO term (institution_id, academic_year_id, name, seq, starts_on, ends_on)
         VALUES ($1, $2, 'Semester 1', 1, '2026-07-01', '2026-12-15') RETURNING id`,
        [collegeAId, ay1AId]
      );
      const secA = await query(
        `INSERT INTO section (institution_id, batch_id, term_id, name)
         VALUES ($1, $2, $3, 'Section A') RETURNING id`,
        [collegeAId, batchA.rows[0].id, termA.rows[0].id]
      );
      secAId = String(secA.rows[0].id);

      await query(
        `INSERT INTO integration_account (institution_id, kind, provider, public_config, secret_ref, is_active)
         VALUES ($1, 'payment', 'razorpay', '{"key_id":"rzp_test_fees_a"}'::jsonb, $2, true)`,
        [collegeAId, WEBHOOK_SECRET]
      );

      const createStaff = async (first: string, last: string, email: string) => {
        const p = await query(
          `INSERT INTO person (institution_id, first_name, last_name, email, phone)
           VALUES ($1, $2, $3, $4, '+919800110099') RETURNING id`,
          [collegeAId, first, last, email]
        );
        const u = await query(
          `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
           VALUES ($1, $2, $3, $4, 'active') RETURNING id`,
          [collegeAId, p.rows[0].id, email, pwHash]
        );
        return { personId: String(p.rows[0].id), userId: String(u.rows[0].id) };
      };

      const adm = await createStaff('Admin', 'Dean', 'admin@fees-a.test');
      adminAUserId = adm.userId;
      adminAPersonId = adm.personId;

      const acc = await createStaff('Meera', 'Accountant', 'accountant@fees-a.test');
      accountantUserId = acc.userId;
      accountantPersonId = acc.personId;

      const vwr = await createStaff('Rohan', 'Auditor', 'auditor@fees-a.test');
      viewerUserId = vwr.userId;

      const rst = await createStaff('Kiran', 'Library', 'restricted@fees-a.test');
      restrictedUserId = rst.userId;

      // Students & Parent in College A
      const createStudent = async (idx: number, first: string, last: string) => {
        const p = await query(
          `INSERT INTO person (institution_id, first_name, last_name, email, phone, date_of_birth)
           VALUES ($1, $2, $3, $4, $5, '2007-05-14') RETURNING id`,
          [collegeAId, first, last, `stu${idx}@fees-a.test`, `+91970011000${idx}`]
        );
        const s = await query(
          `INSERT INTO student (institution_id, person_id, admission_no, erp_id, grn_no, prn, status)
           VALUES ($1, $2, $3, $4, $5, $6, 'active') RETURNING id`,
          [
            collegeAId,
            p.rows[0].id,
            `FA-ADM-00${idx}`,
            `FA-ERP-00${idx}`,
            `FA-GRN-00${idx}`,
            `FA-PRN-00${idx}`,
          ]
        );
        await query(
          `INSERT INTO student_enrollment (institution_id, student_id, section_id, status)
           VALUES ($1, $2, $3, 'active')`,
          [collegeAId, s.rows[0].id, secAId]
        );
        const u = await query(
          `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
           VALUES ($1, $2, $3, $4, 'active') RETURNING id`,
          [collegeAId, p.rows[0].id, `stu${idx}@fees-a.test`, pwHash]
        );
        return {
          studentId: String(s.rows[0].id),
          personId: String(p.rows[0].id),
          userId: String(u.rows[0].id),
        };
      };

      const st1 = await createStudent(1, 'Aarav', 'Deshmukh');
      student1AId = st1.studentId;
      student1PersonId = st1.personId;
      student1UserId = st1.userId;

      const st2 = await createStudent(2, 'Ananya', 'Iyer');
      student2AId = st2.studentId;

      const st3 = await createStudent(3, 'Siddharth', 'Nair');
      student3AId = st3.studentId;

      const parP = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email, phone)
         VALUES ($1, 'Rajesh', 'Deshmukh', 'parent1@fees-a.test', '+919600110001') RETURNING id`,
        [collegeAId]
      );
      parent1PersonId = String(parP.rows[0].id);
      await query(
        `INSERT INTO guardian (institution_id, person_id, student_id, relation)
         VALUES ($1, $2, $3, 'father')`,
        [collegeAId, parent1PersonId, student1AId]
      );
      const parU = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'parent1@fees-a.test', $3, 'active') RETURNING id`,
        [collegeAId, parent1PersonId, pwHash]
      );
      parent1UserId = String(parU.rows[0].id);

      // ----------------- COLLEGE B (for Two-College RLS Isolation) -----------------
      const instB = await query(
        `INSERT INTO institution (code, name, type, status)
         VALUES ('test_fees_b', 'Fees Test Affiliated College B', 'affiliated_college', 'active')
         RETURNING id`
      );
      collegeBId = String(instB.rows[0].id);

      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeBId,
        HOST_B,
      ]);
      await query(`INSERT INTO tenant_module (institution_id, module_code, enabled) VALUES ($1, 'fees', true)`, [
        collegeBId,
      ]);

      const admBP = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Admin', 'CollegeB', 'admin@fees-b.test') RETURNING id`,
        [collegeBId]
      );
      const admBU = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin@fees-b.test', $3, 'active') RETURNING id`,
        [collegeBId, admBP.rows[0].id, pwHash]
      );
      adminBUserId = String(admBU.rows[0].id);
    });

    const allFeePerms = [
      'fees.fee_head.view',
      'fees.fee_head.create',
      'fees.fee_head.update',
      'fees.fee_head.delete',
      'fees.fee_head_group.view',
      'fees.fee_head_group.create',
      'fees.fee_head_group.update',
      'fees.fee_head_group.delete',
      'fees.fee_structure.view',
      'fees.fee_structure.create',
      'fees.fee_structure.update',
      'fees.fee_structure.delete',
      'fees.fee_structure.export',
      'fees.fee_structure_item.update',
      'fees.fee_invoice.view',
      'fees.fee_invoice.create',
      'fees.fee_invoice.update',
      'fees.fee_invoice.delete',
      'fees.fee_invoice.export',
      'fees.payment.view',
      'fees.payment.create',
      'fees.payment.update',
      'fees.payment.delete',
      'fees.payment.export',
      'fees.concession.view',
      'fees.concession.create',
      'fees.concession.delete',
      'fees.scholarship_award.view',
      'fees.scholarship_award.create',
      'fees.scholarship_award.update',
      'fees.student_installment.view',
      'fees.student_installment.create',
      'fees.student_installment.update',
      'fees.student_installment.delete',
      'fees.student_installment.export',
      'fees.bank_account.view',
      'fees.bank_account.create',
      'fees.bank_account.update',
      'fees.bank_account.delete',
      'fees.installment_template.view',
      'fees.installment_template.create',
      'fees.installment_template.update',
      'fees.installment_template.delete',
      'fees.fine_rule.view',
      'fees.fine_rule.create',
      'fees.fine_rule.update',
      'fees.fine_rule.delete',
      'fees.challan.view',
      'fees.challan.create',
      'fees.challan.update',
      'fees.challan.export',
      'fees.student_fine.view',
      'fees.student_fine.create',
      'fees.student_fine.update',
      'fees.general_receipt.view',
      'fees.general_receipt.create',
      'fees.general_receipt.update',
      'fees.general_receipt.delete',
      'fees.general_receipt.export',
      'fees.fee_category_change.view',
      'fees.fee_category_change.create',
      'fees.fee_category_change.approve',
      'fees.optional_fee_offer.view',
      'fees.optional_fee_offer.create',
      'fees.optional_fee_offer.delete',
      'fees.opening_balance.view',
      'fees.opening_balance.create',
      'fees.opening_balance.export',
      'fees.payment_request.view',
      'fees.payment_request.create',
      'fees.payment_request.approve',
      'fees.payment_request.export',
      'fees.settings.configure',
      'fees.settings.approve',
    ];

    adminAToken = jwt.sign(
      {
        userId: adminAUserId,
        personId: adminAPersonId,
        institutionId: collegeAId,
        username: 'admin@fees-a.test',
        roles: ['College admin'],
        permissions: allFeePerms,
      },
      JWT_SECRET
    );

    accountantToken = jwt.sign(
      {
        userId: accountantUserId,
        personId: accountantPersonId,
        institutionId: collegeAId,
        username: 'accountant@fees-a.test',
        roles: ['Fee Accountant'],
        permissions: [
          'fees.fee_invoice.view',
          'fees.payment.view',
          'fees.payment.create',
          'fees.challan.view',
          'fees.challan.create',
          'fees.challan.update',
          'fees.general_receipt.view',
          'fees.general_receipt.create',
        ],
      },
      JWT_SECRET
    );

    viewerToken = jwt.sign(
      {
        userId: viewerUserId,
        institutionId: collegeAId,
        username: 'auditor@fees-a.test',
        roles: ['Fee Auditor'],
        permissions: ['fees.fee_invoice.view', 'fees.fee_head.view', 'fees.payment.view', 'fees.fee_structure.view'],
      },
      JWT_SECRET
    );

    student1Token = jwt.sign(
      {
        userId: student1UserId,
        personId: student1PersonId,
        institutionId: collegeAId,
        username: 'stu1@fees-a.test',
        roles: ['Student'],
        permissions: [
          'fees.fee_invoice.view',
          'fees.payment.view',
          'fees.payment_request.create',
          'fees.optional_fee_offer.view',
          'fees.student_installment.view',
        ],
      },
      JWT_SECRET
    );

    parent1Token = jwt.sign(
      {
        userId: parent1UserId,
        personId: parent1PersonId,
        institutionId: collegeAId,
        username: 'parent1@fees-a.test',
        roles: ['Parent'],
        permissions: [
          'fees.fee_invoice.view',
          'fees.payment.view',
          'fees.payment_request.create',
          'fees.optional_fee_offer.view',
          'fees.student_installment.view',
        ],
      },
      JWT_SECRET
    );

    restrictedToken = jwt.sign(
      {
        userId: restrictedUserId,
        institutionId: collegeAId,
        username: 'restricted@fees-a.test',
        roles: ['Library Staff'],
        permissions: ['library.book.view'],
      },
      JWT_SECRET
    );

    adminBToken = jwt.sign(
      {
        userId: adminBUserId,
        institutionId: collegeBId,
        username: 'admin@fees-b.test',
        roles: ['College admin'],
        permissions: allFeePerms,
      },
      JWT_SECRET
    );

    app = await NestFactory.create(AppModule, { logger: false });
    app.setGlobalPrefix('api/v1');
    app.use(cookieParser());
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  }, 60000);

  afterAll(async () => {
    if (app) await app.close();
    await withPlatformTransaction(async ({ query }) => {
      await cleanupFeesColleges(query);
    });
    await closePools();
  });

  // =========================================================================
  // 1. MODULE SWITCH & ROLE PERMISSIONS MATRIX
  // =========================================================================

  it('hides fees from navigation and returns 403 MODULE_DISABLED when module is off, then activates cleanly', async () => {
    const navOff = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    expect(navOff.status).toBe(200);
    const codesOff = (navOff.body.suites || []).flatMap((s: any) => s.modules.map((m: any) => m.code));
    expect(codesOff).not.toContain('fees');

    const blocked = await asA(request(app.getHttpServer()).get(`${BASE}/dashboard`));
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe('MODULE_DISABLED');

    await withPlatformTransaction(async ({ query }) => {
      await query(`INSERT INTO tenant_module (institution_id, module_code, enabled) VALUES ($1, 'fees', true)`, [
        collegeAId,
      ]);
    });

    const navOn = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    expect(navOn.status).toBe(200);
    const codesOn = (navOn.body.suites || []).flatMap((s: any) => s.modules.map((m: any) => m.code));
    expect(codesOn).toContain('fees');

    const dashOn = await asA(request(app.getHttpServer()).get(`${BASE}/dashboard`));
    expect(dashOn.status).toBe(200);
  });

  it('enforces role permissions across Admin, Accountant, Read-Only Viewer, Student/Parent, and Restricted Staff', async () => {
    // Restricted user without fees.* permissions gets 403
    const deniedRestricted = await asA(request(app.getHttpServer()).get(`${BASE}/dashboard`), restrictedToken);
    expect(deniedRestricted.status).toBe(403);

    // Read-only viewer can view dashboard & heads, but cannot create heads or structures
    const okViewer = await asA(request(app.getHttpServer()).get(`${BASE}/dashboard`), viewerToken);
    expect(okViewer.status).toBe(200);

    const deniedViewerWrite = await asA(
      request(app.getHttpServer()).post(`${BASE}/heads`).send({ name: 'Unauthorized Head' }),
      viewerToken
    );
    expect(deniedViewerWrite.status).toBe(403);

    // Student cannot configure settings or create fee structures
    const deniedStudentAdmin = await asA(
      request(app.getHttpServer()).put(`${BASE}/settings/general-config`).send({ enable_student_modify_fee_amount: true }),
      student1Token
    );
    expect(deniedStudentAdmin.status).toBe(403);
  });

  // =========================================================================
  // 2. SETTINGS V2: HEAD GROUPS, PRIORITY HEADS, BANKS, SERIES, TEMPLATES
  // =========================================================================

  it('creates parent heads, head groups, priority fee/fine/scholarship heads, bank accounts, and facility receipt series', async () => {
    const phRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/head-groups`)
        .send({ kind: 'parent_head', name: 'Core Academic Fees' })
    );
    expect(phRes.status).toBe(201);
    createdA.parentHeadId = phRes.body.id;

    const hgRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/head-groups`)
        .send({ kind: 'head_group', name: 'Semester Tuition Group' })
    );
    expect(hgRes.status).toBe(201);
    createdA.headGroupId = hgRes.body.id;

    const bankLookup = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/settings/lookups`)
        .send({ list_code: 'bank_name', label: 'State Bank of India' })
    );
    expect(bankLookup.status).toBe(201);

    const purpLookup = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/settings/lookups`)
        .send({ list_code: 'receipt_purpose', label: 'Bonafide Certificate Fee' })
    );
    expect(purpLookup.status).toBe(201);
    createdA.purposeId = purpLookup.body.id;

    const bankAcc = await asA(
      request(app.getHttpServer()).post(`${BASE}/bank-accounts`).send({
        bank_name_id: bankLookup.body.id,
        account_name: 'College A Fee Collection Account',
        account_no: '309899887766',
        ifsc: 'SBIN0001234',
        branch: 'Main Campus',
      })
    );
    expect(bankAcc.status).toBe(201);
    createdA.bankAccountId = bankAcc.body.id;

    // Priority 1: Tuition Fee (sort_order = 1)
    const h1 = await asA(
      request(app.getHttpServer()).post(`${BASE}/heads`).send({
        name: 'Tuition Fee',
        head_type: 'fee',
        facility: 'academic',
        parent_head_id: createdA.parentHeadId,
        head_group_id: createdA.headGroupId,
        bank_account_id: createdA.bankAccountId,
        sort_order: 1,
        custom_tag: 'TUITION_P1',
      })
    );
    expect(h1.status).toBe(201);
    createdA.tuitionHeadId = h1.body.id;

    // Priority 2: Development Fee (sort_order = 2)
    const h2 = await asA(
      request(app.getHttpServer()).post(`${BASE}/heads`).send({
        name: 'Development Fee',
        head_type: 'fee',
        facility: 'academic',
        parent_head_id: createdA.parentHeadId,
        sort_order: 2,
        custom_tag: 'DEV_P2',
      })
    );
    expect(h2.status).toBe(201);
    createdA.devHeadId = h2.body.id;

    // Transport Fee Head (facility = transport, sort_order = 3)
    const h3 = await asA(
      request(app.getHttpServer()).post(`${BASE}/heads`).send({
        name: 'Bus Transport Fee',
        head_type: 'fee',
        facility: 'transport',
        sort_order: 3,
      })
    );
    expect(h3.status).toBe(201);
    createdA.transportHeadId = h3.body.id;

    // Fine Head
    const hFine = await asA(
      request(app.getHttpServer()).post(`${BASE}/heads`).send({
        name: 'Late Instalment Fine',
        head_type: 'fine',
        facility: 'academic',
        sort_order: 4,
      })
    );
    expect(hFine.status).toBe(201);
    createdA.fineHeadId = hFine.body.id;

    // Scholarship Head
    const hSch = await asA(
      request(app.getHttpServer()).post(`${BASE}/heads`).send({
        name: 'Government Post-Matric Scholarship',
        head_type: 'scholarship',
        facility: 'academic',
        custom_tag: 'government',
        sort_order: 5,
      })
    );
    expect(hSch.status).toBe(201);
    createdA.scholarshipHeadId = hSch.body.id;

    // Separate receipt series for Academic and Transport facilities + Challan
    const sAcad = await asA(
      request(app.getHttpServer()).post(`${BASE}/settings/series`).send({
        purpose: 'fee_receipt',
        name: 'Academic Receipt Series',
        prefix: 'FA-ACA-',
        pad_to: 4,
        next_number: 1,
        facility_bind: 'academic',
      })
    );
    expect(sAcad.status).toBe(201);
    createdA.acadSeriesId = sAcad.body.id;

    const sTrn = await asA(
      request(app.getHttpServer()).post(`${BASE}/settings/series`).send({
        purpose: 'fee_receipt',
        name: 'Transport Receipt Series',
        prefix: 'FA-TRN-',
        pad_to: 4,
        next_number: 1,
        facility_bind: 'transport',
      })
    );
    expect(sTrn.status).toBe(201);
    createdA.trnSeriesId = sTrn.body.id;

    const sChl = await asA(
      request(app.getHttpServer()).post(`${BASE}/settings/series`).send({
        purpose: 'challan',
        name: 'Bank Challan Series',
        prefix: 'FA-CHL-',
        pad_to: 4,
        next_number: 1,
        facility_bind: 'challan',
      })
    );
    expect(sChl.status).toBe(201);

    // Screen access grant
    const grantRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/settings/screen-grants`).send({
        user_id: adminAToken ? undefined : '1',
        screen: 'fees.quick_collect',
        user_id_fallback: undefined,
      })
    );
    expect(grantRes.status).toBe(400); // verifies validation requires user_id or role_id

    const settBundle = await asA(request(app.getHttpServer()).get(`${BASE}/settings`));
    expect(settBundle.status).toBe(200);
    const phItem = settBundle.body.headGroups.find((g: any) => g.id === createdA.parentHeadId);
    expect(phItem.linked_heads_count).toBe(2);
  });

  // =========================================================================
  // 3. BUSINESS RULE 1: NUMERIC(12,2) INR DECIMAL PRECISION (NEVER FLOATS)
  // =========================================================================

  it('Business Rule 1: enforces exact NUMERIC(12,2) decimal arithmetic and rejects >2 decimals or negative amounts', async () => {
    const badPrecision = await asA(
      request(app.getHttpServer()).post(`${BASE}/structures`).send({
        academic_year_id: ay1AId,
        program_id: progAId,
        name: 'Invalid Float Structure',
        items: [{ fee_head_id: createdA.tuitionHeadId, amount: '12500.555' }],
      })
    );
    expect(badPrecision.status).toBe(422);
    expect(badPrecision.body.code).toBe('INVALID_DECIMAL_MONEY');

    const badNegative = await asA(
      request(app.getHttpServer()).post(`${BASE}/structures`).send({
        academic_year_id: ay1AId,
        program_id: progAId,
        name: 'Negative Structure',
        items: [{ fee_head_id: createdA.tuitionHeadId, amount: '-100.00' }],
      })
    );
    expect(badNegative.status).toBe(422);
    expect(badNegative.body.code).toBe('NEGATIVE_AMOUNT_INVALID');

    // Exact decimal addition without IEEE-754 drift (0.10 + 0.20 == 0.30)
    const exactStruct = await asA(
      request(app.getHttpServer()).post(`${BASE}/structures`).send({
        academic_year_id: ay1AId,
        program_id: progAId,
        name: 'Precision Check Structure',
        category: 'general',
        items: [
          { fee_head_id: createdA.tuitionHeadId, amount: '10000.10' },
          { fee_head_id: createdA.devHeadId, amount: '20000.20' },
        ],
      })
    );
    expect(exactStruct.status).toBe(201);
    expect(exactStruct.body.subtotal).toBe('30000.30');
    expect(exactStruct.body.grand_total).toBe('30000.30');

    // Yearly 10% increase clone
    const incRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/structures/${exactStruct.body.id}/yearly-increase`)
        .send({ target_academic_year_id: ay2AId, increase_pct: '10.00' })
    );
    expect(incRes.status).toBe(201);
    expect(incRes.body.grand_total).toBe('33000.33');
  });

  // =========================================================================
  // 4. BUSINESS RULE 2 & 3: HEAD PRIORITY ALLOCATION, EXCESS WALLET & RECEIPT SERIES
  // =========================================================================

  it('Business Rule 2: allocates partial payment strictly in head priority order and routes over-payment to student_wallet_entry', async () => {
    const mainStruct = await asA(
      request(app.getHttpServer()).post(`${BASE}/structures`).send({
        academic_year_id: ay1AId,
        program_id: progAId,
        name: 'B.Tech General Merit 2026-27',
        category: 'general',
        items: [
          { fee_head_id: createdA.tuitionHeadId, amount: '30000.00' }, // Priority 1
          { fee_head_id: createdA.devHeadId, amount: '20000.00' }, // Priority 2
        ],
      })
    );
    expect(mainStruct.status).toBe(201);
    createdA.generalStructureId = mainStruct.body.id;

    const assignRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/structures/${createdA.generalStructureId}/assign`)
        .send({ student_id: student1AId })
    );
    expect(assignRes.status).toBe(201);
    expect(assignRes.body.assigned_count).toBe(1);
    createdA.student1InvoiceId = assignRes.body.invoice_ids[0];

    // Partial payment of 35,000.00 -> 30,000.00 clears Tuition (P1) and 5,000.00 goes to Development (P2)
    const pay1 = await asA(
      request(app.getHttpServer()).post(`${BASE}/collect`).send({
        student_id: student1AId,
        invoice_id: createdA.student1InvoiceId,
        amount: '35000.00',
        mode: 'cash',
        facility: 'academic',
        denominations: [{ face_value: '500.00', count: 70 }],
      })
    );
    expect(pay1.status).toBe(201);
    expect(pay1.body.payment.receipt_no).toBe('FA-ACA-0001');
    expect(pay1.body.head_allocations).toEqual([
      expect.objectContaining({ fee_head_id: createdA.tuitionHeadId, allocated_amount: '30000.00' }),
      expect.objectContaining({ fee_head_id: createdA.devHeadId, allocated_amount: '5000.00' }),
    ]);
    expect(pay1.body.excess_to_wallet).toBe('0.00');
    createdA.payment1Id = pay1.body.payment.id;

    // Verify per-line balances on Quick Collect Student Fee Dashboard
    const profAfterPartial = await asA(
      request(app.getHttpServer()).get(`${BASE}/quick-collect/students/${student1AId}`)
    );
    expect(profAfterPartial.status).toBe(200);
    const invLines = profAfterPartial.body.invoices[0].lines;
    expect(invLines[0].fee_head_name).toBe('Tuition Fee');
    expect(invLines[0].balance).toBe('0.00');
    expect(invLines[1].fee_head_name).toBe('Development Fee');
    expect(invLines[1].balance).toBe('15000.00');

    // Over-payment of 20,000.00 against remaining 15,000.00 -> settles invoice and credits 5,000.00 excess to wallet!
    const pay2 = await asA(
      request(app.getHttpServer()).post(`${BASE}/collect`).send({
        student_id: student1AId,
        invoice_id: createdA.student1InvoiceId,
        amount: '20000.00',
        mode: 'upi',
        facility: 'academic',
        instrument_no: 'UTR-OVERPAY-20000',
      })
    );
    expect(pay2.status).toBe(201);
    expect(pay2.body.payment.receipt_no).toBe('FA-ACA-0002');
    expect(pay2.body.excess_to_wallet).toBe('5000.00');
    createdA.payment2Id = pay2.body.payment.id;

    const profAfterOverpay = await asA(
      request(app.getHttpServer()).get(`${BASE}/quick-collect/students/${student1AId}`)
    );
    expect(profAfterOverpay.body.totals.total_balance).toBe('0.00');
    expect(profAfterOverpay.body.totals.total_excess_wallet).toBe('5000.00');

    // Refund 1,000.00 from excess wallet
    const refundRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/refund`).send({
        student_id: student1AId,
        refund_of_id: createdA.payment2Id,
        amount: '1000.00',
        mode: 'bank_transfer',
      })
    );
    expect(refundRes.status).toBe(201);

    const profAfterRefund = await asA(
      request(app.getHttpServer()).get(`${BASE}/quick-collect/students/${student1AId}`)
    );
    expect(profAfterRefund.body.totals.total_excess_wallet).toBe('4000.00');
  });

  it('Business Rule 3: uses facility-specific receipt series, restricts staff overrides, and keeps receipt number when cancelled', async () => {
    // Non-admin accountant is blocked from overriding receipt_no or receipt_date by General Configuration
    const staffOverrideNo = await asA(
      request(app.getHttpServer()).post(`${BASE}/collect`).send({
        student_id: student2AId,
        amount: '1000.00',
        mode: 'cash',
        facility: 'transport',
        receipt_no: 'MANUAL-9999',
      }),
      accountantToken
    );
    expect(staffOverrideNo.status).toBe(403);
    expect(staffOverrideNo.body.code).toBe('RECEIPT_NO_MODIFICATION_RESTRICTED');

    // Transport collection uses FA-TRN- series
    const trnPay = await asA(
      request(app.getHttpServer()).post(`${BASE}/collect`).send({
        student_id: student2AId,
        amount: '6000.00',
        mode: 'upi',
        facility: 'transport',
      }),
      accountantToken
    );
    expect(trnPay.status).toBe(201);
    expect(trnPay.body.payment.receipt_no).toBe('FA-TRN-0001');

    // Cancel FA-TRN-0001 -> keeps receipt_no on cancelled record, and next transport receipt gets FA-TRN-0002
    const cancelRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/receipts/${trnPay.body.payment.id}/cancel`)
        .send({ cancel_reason: 'Duplicate UPI entry' })
    );
    expect(cancelRes.status).toBe(201);
    expect(cancelRes.body.is_cancelled).toBe(true);
    expect(cancelRes.body.receipt_no).toBe('FA-TRN-0001');

    const trnPay2 = await asA(
      request(app.getHttpServer()).post(`${BASE}/collect`).send({
        student_id: student2AId,
        amount: '6000.00',
        mode: 'upi',
        facility: 'transport',
      }),
      accountantToken
    );
    expect(trnPay2.status).toBe(201);
    expect(trnPay2.body.payment.receipt_no).toBe('FA-TRN-0002');
  });

  // =========================================================================
  // 5. BUSINESS RULE 4: RAZORPAY ORDER, SIGNATURE CHECK & IDEMPOTENT WEBHOOK
  // =========================================================================

  it('Business Rule 4: creates Razorpay order, verifies return signature without premature settlement, and settles idempotently on webhook', async () => {
    // Assign structure to Student 2
    const asg2 = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/structures/${createdA.generalStructureId}/assign`)
        .send({ student_id: student2AId })
    );
    expect(asg2.status).toBe(201);
    const inv2Id = asg2.body.invoice_ids[0];
    createdA.student2InvoiceId = inv2Id;

    const orderRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/online-orders`).send({
        student_id: student2AId,
        invoice_id: inv2Id,
        amount: '25000.00',
        facility: 'academic',
      })
    );
    expect(orderRes.status).toBe(201);
    const providerOrderId = orderRes.body.checkout.order_id;
    const gatewayOrderId = orderRes.body.gateway_order.id;
    createdA.gatewayOrderId = gatewayOrderId;

    // Tampered return signature is rejected
    const badRet = await asA(
      request(app.getHttpServer()).post(`${BASE}/online-orders/verify-return`).send({
        razorpay_order_id: providerOrderId,
        razorpay_payment_id: 'pay_test_991122',
        razorpay_signature: 'deadbeef0000',
      })
    );
    expect(badRet.status).toBe(400);
    expect(badRet.body.code).toBe('INVALID_RAZORPAY_SIGNATURE');

    // Valid return signature marks signature_verified=true and status='attempted', NOT paid yet!
    const validReturnSig = crypto
      .createHmac('sha256', WEBHOOK_SECRET)
      .update(`${providerOrderId}|pay_test_991122`)
      .digest('hex');

    const okRet = await asA(
      request(app.getHttpServer()).post(`${BASE}/online-orders/verify-return`).send({
        razorpay_order_id: providerOrderId,
        razorpay_payment_id: 'pay_test_991122',
        razorpay_signature: validReturnSig,
      })
    );
    expect(okRet.status).toBe(201);
    expect(okRet.body.awaiting_webhook_settlement).toBe(true);
    expect(okRet.body.gateway_order.status).toBe('attempted');
    expect(okRet.body.gateway_order.payment_id).toBeNull();

    // Invoice balance is still untouched (50,000.00) before webhook arrives!
    const preWebhookProf = await asA(
      request(app.getHttpServer()).get(`${BASE}/quick-collect/students/${student2AId}`)
    );
    const preInv = preWebhookProf.body.invoices.find((i: any) => i.id === inv2Id);
    expect(preInv.balance).toBe('50000.00');

    // Signed Razorpay Webhook arrives -> settles order, creates payment, reduces invoice balance!
    const webhookPayload = {
      event_id: 'evt_rzp_fees_a_001',
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_test_991122',
            order_id: providerOrderId,
            method: 'upi',
            amount: 2500000,
          },
        },
      },
    };
    const webhookSig = crypto
      .createHmac('sha256', WEBHOOK_SECRET)
      .update(JSON.stringify(webhookPayload))
      .digest('hex');

    const wh1 = await request(app.getHttpServer())
      .post(`${BASE}/webhooks/razorpay`)
      .set('Host', HOST_A)
      .set('x-razorpay-signature', webhookSig)
      .send(webhookPayload);
    expect(wh1.status).toBe(201);
    expect(wh1.body.idempotent).toBe(false);
    expect(wh1.body.payment.amount).toBe('25000.00');

    // Duplicate replay of exact same webhook event_id is idempotent (no second payment created!)
    const wh2 = await request(app.getHttpServer())
      .post(`${BASE}/webhooks/razorpay`)
      .set('Host', HOST_A)
      .set('x-razorpay-signature', webhookSig)
      .send(webhookPayload);
    expect(wh2.status).toBe(201);
    expect(wh2.body.idempotent).toBe(true);
    expect(wh2.body.already_processed).toBe(true);

    const postWebhookProf = await asA(
      request(app.getHttpServer()).get(`${BASE}/quick-collect/students/${student2AId}`)
    );
    const postInv = postWebhookProf.body.invoices.find((i: any) => i.id === inv2Id);
    expect(postInv.balance).toBe('25000.00');
  });

  // =========================================================================
  // 6. BUSINESS RULE 5 & 6: FINE COMPUTATION AT COLLECTION & CATEGORY MIGRATION
  // =========================================================================

  it('Business Rule 5: computes overdue fine from fine_rule at collection time and stores student_fine', async () => {
    // Assign structure to Student 3 (50,000.00)
    const asg3 = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/structures/${createdA.generalStructureId}/assign`)
        .send({ student_id: student3AId })
    );
    expect(asg3.status).toBe(201);
    createdA.student3InvoiceId = asg3.body.invoice_ids[0];

    // Create Instalment Template + Overdue Instalment (10 days overdue: due 2026-08-01, collected on 2026-08-11)
    const tmplRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/installment-templates`).send({
        academic_year_id: ay1AId,
        name: 'Overdue Fine Test Plan',
        facility: 'academic',
        is_headwise: true,
        lines: [
          { seq: 1, due_date: '2026-08-01', amount: '25000.00', fee_head_id: createdA.tuitionHeadId },
          { seq: 2, due_date: '2026-12-01', amount: '25000.00', fee_head_id: createdA.devHeadId },
        ],
      })
    );
    expect(tmplRes.status).toBe(201);
    createdA.installmentTemplateId = tmplRes.body.id;

    // Per-day fine rule: INR 50.00/day -> 10 days late = INR 500.00
    const ruleRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/fine-rules`).send({
        fine_head_id: createdA.fineHeadId,
        template_id: createdA.installmentTemplateId,
        kind: 'per_day',
        config: { per_day_amount: '50.00', grace_days: 0, max_amount: '2000.00' },
      })
    );
    expect(ruleRes.status).toBe(201);
    createdA.fineRuleId = ruleRes.body.id;

    const assignInst = await asA(
      request(app.getHttpServer()).post(`${BASE}/installments/assign`).send({
        student_ids: [student3AId],
        invoice_id: createdA.student3InvoiceId,
        template_id: createdA.installmentTemplateId,
        mode: 'template',
      })
    );
    expect(assignInst.status).toBe(201);

    const instList = await asA(
      request(app.getHttpServer()).get(`${BASE}/installments?student_id=${student3AId}`)
    );
    expect(instList.body.data.length).toBe(2);
    const firstInstId = instList.body.data[0].id;
    createdA.student3Inst1Id = firstInstId;

    // Collect on 2026-08-11 (10 days overdue -> INR 500.00 fine persisted to student_fine!)
    const collectLate = await asA(
      request(app.getHttpServer()).post(`${BASE}/collect`).send({
        student_id: student3AId,
        invoice_id: createdA.student3InvoiceId,
        installment_id: firstInstId,
        amount: '25500.00',
        mode: 'upi',
        facility: 'academic',
        receipt_date: '2026-08-11',
      })
    );
    expect(collectLate.status).toBe(201);
    expect(collectLate.body.fines_assessed.length).toBe(1);
    expect(collectLate.body.fines_assessed[0].amount).toBe('500.00');
    createdA.studentFineId = collectLate.body.fines_assessed[0].id;

    const finesList = await asA(
      request(app.getHttpServer()).get(`${BASE}/fines?student_id=${student3AId}`)
    );
    expect(finesList.status).toBe(200);
    expect(finesList.body.data.some((f: any) => f.amount === '500.00')).toBe(true);
  });

  it('Business Rule 6: migrates assigned fee heads through fee_category_change and routes excess if already paid > new total', async () => {
    // Create Scholarship Category Structure (Total = 32,000.00: Tuition 20,000 + Dev 12,000)
    const schStruct = await asA(
      request(app.getHttpServer()).post(`${BASE}/structures`).send({
        academic_year_id: ay1AId,
        program_id: progAId,
        name: 'B.Tech Scholarship Category 2026-27',
        category: 'scholarship',
        items: [
          { fee_head_id: createdA.tuitionHeadId, amount: '20000.00' },
          { fee_head_id: createdA.devHeadId, amount: '12000.00' },
        ],
      })
    );
    expect(schStruct.status).toBe(201);
    createdA.scholarshipStructureId = schStruct.body.id;

    // Student 2 already paid 25,000.00 on 50,000.00 General Structure -> migrating to 32,000.00 leaves exact 7,000.00 balance!
    const reqChange = await asA(
      request(app.getHttpServer()).post(`${BASE}/category-changes`).send({
        student_id: student2AId,
        from_structure_id: createdA.generalStructureId,
        to_structure_id: createdA.scholarshipStructureId,
        reason: 'State Merit Scholarship Approved',
      })
    );
    expect(reqChange.status).toBe(201);
    createdA.categoryChangeId = reqChange.body.id;

    const migRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/category-changes/${createdA.categoryChangeId}/migrate`)
        .send({ remark: 'Migrated to scholarship fee heads' })
    );
    expect(migRes.status).toBe(201);
    expect(migRes.body.migrated_heads_count).toBe(2);
    expect(migRes.body.new_total).toBe('32000.00');
    expect(migRes.body.new_balance).toBe('7000.00');
  });

  // =========================================================================
  // 7. BUSINESS RULE 7: STUDENT & PARENT PORTAL CONFIGURATION ENFORCEMENT
  // =========================================================================

  it('Business Rule 7: enforces General Configuration allowed facilities, sequential instalments, custom amount lock, and NEFT/DD instalment rule for Students & Parents', async () => {
    // Assign 2 academic instalments to Student 1 for sequential & NEFT testing
    const instAssign1 = await asA(
      request(app.getHttpServer()).post(`${BASE}/installments/assign`).send({
        student_ids: [student1AId],
        facility: 'academic',
        mode: 'amount',
        schedule: [
          { seq: 1, due_date: '2026-09-10', amount: '10000.00' },
          { seq: 2, due_date: '2026-12-10', amount: '10000.00' },
        ],
      })
    );
    expect(instAssign1.status).toBe(201);

    // Student & Parent both load /student/dashboard cleanly
    const stuDash = await asA(request(app.getHttpServer()).get(`${BASE}/student/dashboard`), student1Token);
    expect(stuDash.status).toBe(200);
    expect(stuDash.body.acting_as).toBe('student');

    const parDash = await asA(request(app.getHttpServer()).get(`${BASE}/student/dashboard`), parent1Token);
    expect(parDash.status).toBe(200);
    expect(parDash.body.acting_as).toBe('parent');
    expect(parDash.body.student.id).toBe(student1AId);

    const acadInsts = stuDash.body.facility_overview.find((f: any) => f.facility === 'academic').installments;
    const inst1 = acadInsts[0];
    const inst2 = acadInsts[1];

    // 1) Restrict allowed_student_facilities to ['academic'] only -> paying 'transport' is blocked (403)
    await asA(
      request(app.getHttpServer())
        .put(`${BASE}/settings/general-config`)
        .send({
          allowed_student_facilities: ['academic'],
          enable_student_modify_fee_amount: false,
          enforce_sequential_installments: true,
        })
    );

    const disallowedFac = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/student/online-orders`)
        .send({ facility: 'transport', amount: '5000.00' }),
      student1Token
    );
    expect(disallowedFac.status).toBe(403);
    expect(disallowedFac.body.code).toBe('FACILITY_NOT_ALLOWED_FOR_STUDENT');

    // 2) Sequential instalment enforcement -> paying Instalment #2 while #1 is due is blocked (422)
    const outOfOrder = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/student/online-orders`)
        .send({ installment_id: inst2.id }),
      student1Token
    );
    expect(outOfOrder.status).toBe(422);
    expect(outOfOrder.body.code).toBe('SEQUENTIAL_INSTALLMENT_REQUIRED');

    // 3) Modifying instalment payable amount when enable_student_modify_fee_amount=false is blocked (403)
    const modifiedAmt = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/student/online-orders`)
        .send({ installment_id: inst1.id, amount: '4500.00' }),
      student1Token
    );
    expect(modifiedAmt.status).toBe(403);
    expect(modifiedAmt.body.code).toBe('STUDENT_MODIFY_AMOUNT_DISABLED');

    // 4) Valid online order for Instalment #1 succeeds!
    const okStudentOrder = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/student/online-orders`)
        .send({ installment_id: inst1.id }),
      student1Token
    );
    expect(okStudentOrder.status).toBe(201);
    expect(okStudentOrder.body.gateway_order.amount).toBe('10000.00');

    // 5) NEFT/DD in Student Account requires installment_id (422 without it, 201 with it)
    const neftNoInst = await asA(
      request(app.getHttpServer()).post(`${BASE}/student/payment-requests`).send({
        amount: '10000.00',
        mode: 'neft',
        reference_no: 'UTR-NO-INST',
        paid_on: '2026-09-01',
      }),
      student1Token
    );
    expect(neftNoInst.status).toBe(422);
    expect(neftNoInst.body.code).toBe('NEFT_DD_INSTALLMENT_REQUIRED');

    const neftWithInst = await asA(
      request(app.getHttpServer()).post(`${BASE}/student/payment-requests`).send({
        installment_id: inst1.id,
        amount: '10000.00',
        mode: 'neft',
        reference_no: 'UTR-STU1-998877',
        paid_on: '2026-09-01',
      }),
      parent1Token
    );
    expect(neftWithInst.status).toBe(201);
    createdA.paymentRequestId = neftWithInst.body.id;

    // Admin verifies payment request -> generates official fee receipt!
    const verifyPr = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/payment-requests/${createdA.paymentRequestId}/decide`)
        .send({ decision: 'verified' })
    );
    expect(verifyPr.status).toBe(201);
    expect(verifyPr.body.payment.receipt_no).toContain('FA-ACA-');

    // 6) Optional Fee Offer subscription & online order
    const optOffer = await asA(
      request(app.getHttpServer()).post(`${BASE}/optional-fees`).send({
        academic_year_id: ay1AId,
        fee_head_id: createdA.devHeadId,
        amount: '2500.00',
      })
    );
    expect(optOffer.status).toBe(201);
    createdA.optionalOfferId = optOffer.body.id;

    const payOpt = await asA(
      request(app.getHttpServer()).post(`${BASE}/student/optional-fees/${createdA.optionalOfferId}/pay`).send({}),
      student1Token
    );
    expect(payOpt.status).toBe(201);
    expect(payOpt.body.gateway_order.amount).toBe('2500.00');
  });

  // =========================================================================
  // 8. IMPORTS, EXPORTS, GENERAL RECEIPTS, REPORTS & WORKER PDF RENDERING
  // =========================================================================

  it('completes CSV template downloads, validation error reporting, round-trip imports (structures, challans with Transaction ID, receipts, opening balances), and filtered exports', async () => {
    // 1) Fee Structure Import (1 valid row + 1 invalid amount row)
    const structTpl = await asA(request(app.getHttpServer()).get(`${BASE}/structures/import/template`));
    expect(structTpl.status).toBe(200);
    expect(structTpl.text).toContain('structure_name');

    const structImp = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/structures/import`)
        .send({
          csv: [
            'structure_name,academic_year_label,program_code,category,currency,fee_head_name,amount,due_on,installment_no',
            'Imported Lateral Entry Structure,2026-27,BTECH-CSE,general,INR,Tuition Fee,42000.00,2026-09-15,1',
            'Bad Structure,2026-27,BTECH-CSE,general,INR,Tuition Fee,NOT_A_NUMBER,2026-09-15,1',
          ].join('\n'),
        })
    );
    expect(structImp.status).toBe(201);
    expect(structImp.body.ok_rows).toBe(1);
    expect(structImp.body.error_rows).toBe(1);
    expect(structImp.body.error_csv).toContain('Invalid positive NUMERIC(12,2)');

    // 2) Challan Import (verifying V2 fix: bank_txn_ref / Transaction ID reflected on challan and payment!)
    const chlTpl = await asA(request(app.getHttpServer()).get(`${BASE}/challans/import/template`));
    expect(chlTpl.status).toBe(200);

    const chlImp = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/challans/import`)
        .send({
          csv: [
            'admission_no,challan_no,amount,bank_txn_ref,paid_on,status',
            'FA-ADM-002,FA-CHL-0099,5000.00,SBI-TXN-REFLECTED-777,2026-08-20,verified',
            'UNKNOWN-STU,FA-CHL-0100,5000.00,SBI-TXN-888,2026-08-20,generated',
          ].join('\n'),
        })
    );
    expect(chlImp.status).toBe(201);
    expect(chlImp.body.ok_rows).toBe(1);
    expect(chlImp.body.error_rows).toBe(1);
    createdA.challanId = chlImp.body.imported_challan_ids[0];

    const chlExp = await asA(request(app.getHttpServer()).get(`${BASE}/challans/export?status=verified`));
    expect(chlExp.status).toBe(200);
    expect(chlExp.body.csv).toContain('SBI-TXN-REFLECTED-777');

    // 3) Fee Receipt Import & Export
    const rcptTpl = await asA(request(app.getHttpServer()).get(`${BASE}/receipts/import/template`));
    expect(rcptTpl.status).toBe(200);

    const rcptImp = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/receipts/import`)
        .send({
          csv: [
            'admission_no,amount,mode,facility,receipt_date,instrument_no,instrument_date',
            'FA-ADM-003,4000.00,upi,academic,2026-08-22,UTR-IMP-4000,2026-08-22',
          ].join('\n'),
        })
    );
    expect(rcptImp.status).toBe(201);
    expect(rcptImp.body.ok_rows).toBe(1);

    // 4) Opening Balance Import & Export
    const obTpl = await asA(request(app.getHttpServer()).get(`${BASE}/opening-balances/import/template`));
    expect(obTpl.status).toBe(200);

    const obImp = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/opening-balances/import`)
        .send({
          csv: [
            'admission_no,academic_year_label,kind,amount',
            'FA-ADM-003,2026-27,due,6500.00',
            'FA-ADM-002,2026-27,excess,1500.00',
          ].join('\n'),
        })
    );
    expect(obImp.status).toBe(201);
    expect(obImp.body.ok_rows).toBe(2);
    createdA.openingBalanceId = obImp.body.opening_balance_ids[0];

    const obExp = await asA(request(app.getHttpServer()).get(`${BASE}/opening-balances/export?kind=due`));
    expect(obExp.status).toBe(200);
    expect(obExp.body.csv).toContain('6500.00');
    expect(obExp.body.csv).not.toContain('1500.00');

    // 5) Concessions, Scholarships, General Receipts (Student/Employee/External + Inactive) & Reports Catalog
    const concRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/concessions`).send({
        student_id: student3AId,
        academic_year_id: ay1AId,
        source: 'institution',
        scheme_name: 'Sports Quota Waiver',
        fee_head_id: createdA.devHeadId,
        amount: '3000.00',
      })
    );
    expect(concRes.status).toBe(201);
    createdA.concessionId = concRes.body.id;

    const schRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/scholarships`).send({
        student_id: student1AId,
        scholarship_head_id: createdA.scholarshipHeadId,
        academic_year_id: ay1AId,
        sanctioned_amount: '20000.00',
        received_amount: '15000.00',
        status: 'sanctioned',
      })
    );
    expect(schRes.status).toBe(201);
    createdA.scholarshipAwardId = schRes.body.id;

    const genRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/general-receipts`).send({
        payer_kind: 'employee',
        payer_name: 'Dr. Vikram Joshi',
        purpose_id: createdA.purposeId,
        amount: '750.00',
        received_on: '2026-08-25',
      })
    );
    expect(genRes.status).toBe(201);
    expect(genRes.body.received_on_ist).toBe('25/08/2026');
    createdA.generalReceiptId = genRes.body.id;

    const catRes = await asA(request(app.getHttpServer()).get(`${BASE}/reports/catalog`));
    expect(catRes.status).toBe(200);
    expect(catRes.body.total).toBeGreaterThanOrEqual(30);

    const dailyRep = await asA(request(app.getHttpServer()).get(`${BASE}/reports/daily_collection`));
    expect(dailyRep.status).toBe(200);
    // Default display_cancelled_receipts_default=false hides cancelled FA-TRN-0001
    expect(dailyRep.body.rows.some((r: any) => r.receipt_no === 'FA-TRN-0001')).toBe(false);

    const headRep = await asA(request(app.getHttpServer()).get(`${BASE}/reports/headwise_daily_collection`));
    expect(headRep.status).toBe(200);
    expect(headRep.body.columns).toContain('installment_fine');
  });

  it('renders editable document_template designs to PDF via worker and increments payment.print_count', async () => {
    const customTmpl = await asA(
      request(app.getHttpServer()).post(`${BASE}/settings/document-templates`).send({
        kind: 'fee_receipt',
        name: 'College A Custom V2 Receipt Design',
        sub_kind: 'student',
        body_html:
          '<div><h1>{{institute_name}}</h1><p>Receipt: {{receipt_no}} | DOB: {{dob}} | SchBal: {{scholarship_balance}} | Words: {{amount_in_words}}</p>{{head_distribution_html}}</div>',
        custom_css: 'h1 { color: #1E3A5F; }',
        is_default: true,
      })
    );
    expect(customTmpl.status).toBe(201);

    const printRes = await asA(
      request(app.getHttpServer()).post(`${BASE}/print`).send({
        print_kind: 'fee_receipt',
        payment_id: createdA.payment1Id,
        copy_for: 'student',
      })
    );
    expect(printRes.status).toBe(201);
    expect(printRes.body.rendered_html).toContain('FA-ACA-0001');
    expect(printRes.body.rendered_html).toContain('14/05/2007'); // DOB in DD/MM/YYYY
    expect(printRes.body.rendered_html).toContain('Rupees Thirty Five Thousand Only'); // No paisa in words!

    // Worker renders valid %PDF-1.4 document and marks export_job done
    const workerPdf = await renderDocumentTemplateToPdf({
      institutionId: collegeAId,
      exportJobId: printRes.body.export_job_id,
      templateId: printRes.body.template_id,
      orientation: printRes.body.orientation,
      renderedHtml: printRes.body.rendered_html,
    });
    expect(workerPdf.status).toBe('done');
    expect(Buffer.from(workerPdf.pdfBase64, 'base64').toString('utf8').startsWith('%PDF-1.4')).toBe(true);

    // Verify print_count incremented on receipt
    const rcptCheck = await asA(request(app.getHttpServer()).get(`${BASE}/receipts/${createdA.payment1Id}`));
    expect(rcptCheck.body.print_count).toBeGreaterThanOrEqual(1);
  });

  // =========================================================================
  // 9. TWO-COLLEGE RLS ISOLATION ACROSS ALL 24 TABLES & ENDPOINTS + AUDIT LOG
  // =========================================================================

  it('proves strict Two-College RLS isolation across all 24 module-owned tables and endpoints, and verifies audit_log writes', async () => {
    const ownedTables = [
      'fee_head',
      'fee_head_group',
      'fee_structure',
      'fee_structure_item',
      'fee_invoice',
      'fee_invoice_line',
      'payment',
      'payment_allocation',
      'concession',
      'scholarship_award',
      'student_installment',
      'student_wallet_entry',
      'bank_account',
      'installment_template',
      'installment_template_line',
      'fine_rule',
      'cash_denomination',
      'challan',
      'student_fine',
      'general_receipt',
      'fee_category_change',
      'optional_fee_offer',
      'opening_balance',
      'payment_request',
    ];

    // 1. Confirm College A has data in EVERY ONE of the 24 module-owned tables
    await withTenantTransaction(collegeAId, async ({ query }) => {
      for (const tbl of ownedTables) {
        const res = await query(`SELECT COUNT(*)::int AS cnt FROM ${tbl}`);
        expect(res.rows[0].cnt, `Expected College A to have rows in ${tbl}`).toBeGreaterThan(0);
      }

      const auditRes = await query(`SELECT COUNT(*)::int AS cnt FROM audit_log`);
      expect(auditRes.rows[0].cnt).toBeGreaterThan(10);
    });

    // 2. Confirm College B sees ZERO rows across ALL 24 module-owned tables under RLS
    await withTenantTransaction(collegeBId, async ({ query }) => {
      for (const tbl of ownedTables) {
        const res = await query(`SELECT COUNT(*)::int AS cnt FROM ${tbl}`);
        expect(res.rows[0].cnt, `Expected College B to see 0 rows in ${tbl}`).toBe(0);
      }
    });

    // 3. Confirm College B cannot read, mutate, cancel, or print any College A resource via REST API
    const listEndpoints = [
      '/head-groups',
      '/heads',
      '/bank-accounts',
      '/structures',
      '/quick-collect/students',
      '/concessions',
      '/scholarships',
      '/receipts',
      '/challans',
      '/installment-templates',
      '/installments',
      '/fine-rules',
      '/fines',
      '/general-receipts',
      '/online-transactions',
      '/payment-requests',
      '/opening-balances',
      '/optional-fees',
      '/category-changes',
    ];
    for (const ep of listEndpoints) {
      const resB = await asB(request(app.getHttpServer()).get(`${BASE}${ep}`));
      expect(resB.status).toBe(200);
      expect(resB.body.data.length, `Expected College B GET ${ep} to return 0 items`).toBe(0);
    }

    const crossGetStruct = await asB(
      request(app.getHttpServer()).get(`${BASE}/structures/${createdA.generalStructureId}`)
    );
    expect(crossGetStruct.status).toBe(404);

    const crossGetReceipt = await asB(
      request(app.getHttpServer()).get(`${BASE}/receipts/${createdA.payment1Id}`)
    );
    expect(crossGetReceipt.status).toBe(404);

    const crossCancelReceipt = await asB(
      request(app.getHttpServer())
        .post(`${BASE}/receipts/${createdA.payment2Id}/cancel`)
        .send({ cancel_reason: 'Cross-tenant attack' })
    );
    expect(crossCancelReceipt.status).toBe(404);

    const crossVerifyChallan = await asB(
      request(app.getHttpServer()).post(`${BASE}/challans/${createdA.challanId}/verify`).send({})
    );
    expect(crossVerifyChallan.status).toBe(404);
  });
});
