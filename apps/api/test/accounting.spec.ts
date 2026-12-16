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
const BASE = '/api/v1/accounting';
const HOST_A = 'accounting-a.test';
const HOST_B = 'accounting-b.test';

async function cleanupAccountingColleges(query: any) {
  const insts = await query("SELECT id FROM institution WHERE code IN ('test_acct_a', 'test_acct_b')");
  const ids = insts.rows.map((r: any) => r.id);
  if (ids.length === 0) return;
  const del = (sql: string) => query(sql, [ids]);

  await del('DELETE FROM audit_log WHERE institution_id = ANY($1)');
  await del('DELETE FROM notification WHERE institution_id = ANY($1)');
  await del('DELETE FROM message WHERE institution_id = ANY($1)');
  await del('DELETE FROM vendor_payment WHERE institution_id = ANY($1)');
  await del('DELETE FROM vendor_bill WHERE institution_id = ANY($1)');
  await del('DELETE FROM expense_bill WHERE institution_id = ANY($1)');
  await del('DELETE FROM expense WHERE institution_id = ANY($1)');
  await del('DELETE FROM cashbook_entry WHERE institution_id = ANY($1)');
  await del('DELETE FROM purchase_order_line WHERE institution_id = ANY($1)');
  await del('DELETE FROM purchase_order WHERE institution_id = ANY($1)');
  await del('DELETE FROM workflow_action WHERE institution_id = ANY($1)');
  await del('DELETE FROM workflow_instance WHERE institution_id = ANY($1)');
  await del('DELETE FROM workflow_definition WHERE institution_id = ANY($1)');
  await del('DELETE FROM quotation WHERE institution_id = ANY($1)');
  await del('DELETE FROM purchase_request_line WHERE institution_id = ANY($1)');
  await del('DELETE FROM purchase_request WHERE institution_id = ANY($1)');
  await del('DELETE FROM item WHERE institution_id = ANY($1)');
  await del('DELETE FROM vendor WHERE institution_id = ANY($1)');
  await del('DELETE FROM journal_line WHERE institution_id = ANY($1)');
  await del('DELETE FROM journal_entry WHERE institution_id = ANY($1)');
  await del('DELETE FROM bank_account WHERE institution_id = ANY($1)');
  await del('DELETE FROM ledger_account WHERE institution_id = ANY($1)');
  await del('DELETE FROM approver_assignment WHERE institution_id = ANY($1)');
  await del('DELETE FROM number_series WHERE institution_id = ANY($1)');
  await del('DELETE FROM import_job WHERE institution_id = ANY($1)');
  await del('DELETE FROM export_job WHERE institution_id = ANY($1)');
  await del('DELETE FROM document_template WHERE institution_id = ANY($1)');
  await del('DELETE FROM stored_file WHERE institution_id = ANY($1)');
  await del('DELETE FROM lookup_value WHERE institution_id = ANY($1)');
  await del('DELETE FROM module_setting WHERE institution_id = ANY($1)');
  await del('DELETE FROM access_grant WHERE institution_id = ANY($1)');
  await del('DELETE FROM employee WHERE institution_id = ANY($1)');
  await del('DELETE FROM department WHERE institution_id = ANY($1)');
  await del('DELETE FROM academic_year WHERE institution_id = ANY($1)');
  await del('DELETE FROM user_module_access WHERE institution_id = ANY($1)');
  await del('DELETE FROM role_permission WHERE institution_id = ANY($1)');
  await del('DELETE FROM user_role WHERE user_id IN (SELECT id FROM app_user WHERE institution_id = ANY($1))');
  await del('DELETE FROM role WHERE institution_id = ANY($1)');
  await del('DELETE FROM app_user WHERE institution_id = ANY($1)');
  await del('DELETE FROM person WHERE institution_id = ANY($1)');
  await del('DELETE FROM tenant_module WHERE institution_id = ANY($1)');
  await del('DELETE FROM tenant_domain WHERE institution_id = ANY($1)');
  await del('DELETE FROM institution WHERE id = ANY($1)');
}

describe('Prompt 16: Accounting and Purchasing (accounting) Module Suite', () => {
  let app: INestApplication;

  let collegeAId: string;
  let collegeBId: string;
  let ayAId: string;
  let deptAId: string;
  let dept2AId: string;
  let empAId: string;
  let empBId: string;
  let approver1UserId: string;
  let approver2UserId: string;

  let adminAToken: string;
  let procurementToken: string;
  let approver1Token: string;
  let approver2Token: string;
  let auditorToken: string;
  let restrictedToken: string;
  let adminBToken: string;

  const createdA: Record<string, string> = {};
  const createdB: Record<string, string> = {};

  const asA = (req: request.Test, token = adminAToken) =>
    req.set('Host', HOST_A).set('Authorization', `Bearer ${token}`);
  const asB = (req: request.Test, token = adminBToken) =>
    req.set('Host', HOST_B).set('Authorization', `Bearer ${token}`);

  beforeAll(async () => {
    const pwHash = await bcrypt.hash('Password@123', 10);
    let adminAUserId = '';
    let procurementUserId = '';
    let auditorUserId = '';
    let restrictedUserId = '';
    let adminBUserId = '';

    await withPlatformTransaction(async ({ query }) => {
      await cleanupAccountingColleges(query);

      // ----------------- COLLEGE A (starts with accounting OFF by default) -----------------
      const instA = await query(
        `INSERT INTO institution (code, name, type, status)
         VALUES ('test_acct_a', 'Accounting Test Autonomous College A', 'autonomous_college', 'active')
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
      ayAId = String(ayA.rows[0].id);

      const d1 = await query(
        `INSERT INTO department (institution_id, code, name, kind)
         VALUES ($1, 'ECE', 'Electronics & Communication Engineering', 'academic') RETURNING id`,
        [collegeAId]
      );
      deptAId = String(d1.rows[0].id);

      const d2 = await query(
        `INSERT INTO department (institution_id, code, name, kind)
         VALUES ($1, 'CIVIL', 'Civil Infrastructure & Maintenance', 'academic') RETURNING id`,
        [collegeAId]
      );
      dept2AId = String(d2.rows[0].id);

      // Admin A + Employee record
      const pAdminA = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email, phone)
         VALUES ($1, 'Arvind', 'Deshpande', 'admin@accounting-a.test', '+91 9845001101') RETURNING id`,
        [collegeAId]
      );
      const uAdminA = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin@accounting-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pAdminA.rows[0].id, pwHash]
      );
      adminAUserId = String(uAdminA.rows[0].id);

      const eAdminA = await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type, joined_on)
         VALUES ($1, $2, 'EMP-ACCT-A01', $3, 'Professor', 'teaching', '2020-06-01') RETURNING id`,
        [collegeAId, pAdminA.rows[0].id, deptAId]
      );
      empAId = String(eAdminA.rows[0].id);

      const rAdminA = await query(
        `INSERT INTO role (institution_id, code, name) VALUES ($1, 'college_admin', 'College admin') RETURNING id`,
        [collegeAId]
      );
      await query(`INSERT INTO user_role (institution_id, user_id, role_id, scope_type) VALUES ($1, $2, $3, 'institution')`, [
        collegeAId,
        adminAUserId,
        rAdminA.rows[0].id,
      ]);
      await query(
        `INSERT INTO role_permission (institution_id, role_id, permission_id)
         SELECT $1, $2, id FROM permission WHERE code LIKE 'accounting.%'`,
        [collegeAId, rAdminA.rows[0].id]
      );

      // Procurement Officer (operational access without settings.configure or purchase_order.approve)
      const pProc = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Neha', 'PurchaseOfficer', 'proc@accounting-a.test') RETURNING id`,
        [collegeAId]
      );
      const uProc = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'proc@accounting-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pProc.rows[0].id, pwHash]
      );
      procurementUserId = String(uProc.rows[0].id);
      await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type, joined_on)
         VALUES ($1, $2, 'EMP-ACCT-A02', $3, 'Purchase Officer', 'non_teaching', '2021-07-01')`,
        [collegeAId, pProc.rows[0].id, deptAId]
      );
      const rProc = await query(
        `INSERT INTO role (institution_id, code, name) VALUES ($1, 'procurement_officer', 'Procurement Officer') RETURNING id`,
        [collegeAId]
      );
      await query(`INSERT INTO user_role (institution_id, user_id, role_id, scope_type) VALUES ($1, $2, $3, 'institution')`, [
        collegeAId,
        procurementUserId,
        rProc.rows[0].id,
      ]);
      await query(
        `INSERT INTO role_permission (institution_id, role_id, permission_id)
         SELECT $1, $2, id FROM permission
         WHERE code LIKE 'accounting.%'
           AND code NOT IN ('accounting.settings.configure', 'accounting.settings.approve', 'accounting.purchase_order.approve')`,
        [collegeAId, rProc.rows[0].id]
      );

      // Level 1 PO Approver (HOD)
      const pApp1 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Suresh', 'HodLevel1', 'hod1@accounting-a.test') RETURNING id`,
        [collegeAId]
      );
      const uApp1 = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'hod1@accounting-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pApp1.rows[0].id, pwHash]
      );
      approver1UserId = String(uApp1.rows[0].id);
      const rApp1 = await query(
        `INSERT INTO role (institution_id, code, name) VALUES ($1, 'po_approver_l1', 'PO Approver L1') RETURNING id`,
        [collegeAId]
      );
      await query(`INSERT INTO user_role (institution_id, user_id, role_id, scope_type) VALUES ($1, $2, $3, 'institution')`, [
        collegeAId,
        approver1UserId,
        rApp1.rows[0].id,
      ]);
      await query(
        `INSERT INTO role_permission (institution_id, role_id, permission_id)
         SELECT $1, $2, id FROM permission
         WHERE code IN ('accounting.purchase_order.view', 'accounting.purchase_order.approve', 'accounting.vendor.view')`,
        [collegeAId, rApp1.rows[0].id]
      );

      // Level 2 PO Approver (Principal)
      const pApp2 = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Kavitha', 'PrincipalLevel2', 'principal2@accounting-a.test') RETURNING id`,
        [collegeAId]
      );
      const uApp2 = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'principal2@accounting-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pApp2.rows[0].id, pwHash]
      );
      approver2UserId = String(uApp2.rows[0].id);
      const rApp2 = await query(
        `INSERT INTO role (institution_id, code, name) VALUES ($1, 'po_approver_l2', 'PO Approver L2') RETURNING id`,
        [collegeAId]
      );
      await query(`INSERT INTO user_role (institution_id, user_id, role_id, scope_type) VALUES ($1, $2, $3, 'institution')`, [
        collegeAId,
        approver2UserId,
        rApp2.rows[0].id,
      ]);
      await query(
        `INSERT INTO role_permission (institution_id, role_id, permission_id)
         SELECT $1, $2, id FROM permission
         WHERE code IN ('accounting.purchase_order.view', 'accounting.purchase_order.approve', 'accounting.vendor.view')`,
        [collegeAId, rApp2.rows[0].id]
      );

      // Read-Only Auditor
      const pAud = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Vikram', 'Auditor', 'auditor@accounting-a.test') RETURNING id`,
        [collegeAId]
      );
      const uAud = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'auditor@accounting-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pAud.rows[0].id, pwHash]
      );
      auditorUserId = String(uAud.rows[0].id);
      const rAud = await query(
        `INSERT INTO role (institution_id, code, name) VALUES ($1, 'accounts_auditor', 'Accounts Auditor') RETURNING id`,
        [collegeAId]
      );
      await query(`INSERT INTO user_role (institution_id, user_id, role_id, scope_type) VALUES ($1, $2, $3, 'institution')`, [
        collegeAId,
        auditorUserId,
        rAud.rows[0].id,
      ]);
      await query(
        `INSERT INTO role_permission (institution_id, role_id, permission_id)
         SELECT $1, $2, id FROM permission WHERE code LIKE 'accounting.%.view'`,
        [collegeAId, rAud.rows[0].id]
      );

      // Restricted User (no accounting permissions)
      const pRest = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Rohan', 'LibraryClerk', 'restricted@accounting-a.test') RETURNING id`,
        [collegeAId]
      );
      const uRest = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'restricted@accounting-a.test', $3, 'active') RETURNING id`,
        [collegeAId, pRest.rows[0].id, pwHash]
      );
      restrictedUserId = String(uRest.rows[0].id);
      const rRest = await query(
        `INSERT INTO role (institution_id, code, name) VALUES ($1, 'no_acct_role', 'No Accounting Role') RETURNING id`,
        [collegeAId]
      );
      await query(`INSERT INTO user_role (institution_id, user_id, role_id, scope_type) VALUES ($1, $2, $3, 'institution')`, [
        collegeAId,
        restrictedUserId,
        rRest.rows[0].id,
      ]);

      // Seed a Fees Bank Account in College A so we can test "Update with Fees Bank Account Details"
      const sbiA = await query(
        `INSERT INTO lookup_value (institution_id, list_code, code, label, sort_order, is_active)
         VALUES ($1, 'bank_name', 'sbi', 'State Bank of India', 1, true) RETURNING id`,
        [collegeAId]
      );
      createdA.bankNameId = String(sbiA.rows[0].id);
      const feesBankA = await query(
        `INSERT INTO bank_account (institution_id, bank_name_id, account_name, account_no, ifsc, branch, purpose, is_active)
         VALUES ($1, $2, 'College A Fees Collection Account', '309911002233', 'SBIN0001122', 'Main Campus Branch', ARRAY['fees'], true)
         RETURNING id`,
        [collegeAId, sbiA.rows[0].id]
      );
      createdA.feesBankId = String(feesBankA.rows[0].id);

      // ----------------- COLLEGE B (Affiliated college with accounting ON) -----------------
      const instB = await query(
        `INSERT INTO institution (code, name, type, status)
         VALUES ('test_acct_b', 'Accounting Test Affiliated College B', 'affiliated_college', 'active')
         RETURNING id`
      );
      collegeBId = String(instB.rows[0].id);

      await query(`INSERT INTO tenant_domain (institution_id, hostname, is_primary) VALUES ($1, $2, true)`, [
        collegeBId,
        HOST_B,
      ]);
      await query(`INSERT INTO tenant_module (institution_id, module_code, enabled) VALUES ($1, 'accounting', true)`, [
        collegeBId,
      ]);

      const deptB = await query(
        `INSERT INTO department (institution_id, code, name, kind)
         VALUES ($1, 'IT', 'Information Technology', 'academic') RETURNING id`,
        [collegeBId]
      );
      createdB.deptId = String(deptB.rows[0].id);

      const pAdminB = await query(
        `INSERT INTO person (institution_id, first_name, last_name, email)
         VALUES ($1, 'Meenakshi', 'AdminB', 'admin@accounting-b.test') RETURNING id`,
        [collegeBId]
      );
      const uAdminB = await query(
        `INSERT INTO app_user (institution_id, person_id, username, password_hash, status)
         VALUES ($1, $2, 'admin@accounting-b.test', $3, 'active') RETURNING id`,
        [collegeBId, pAdminB.rows[0].id, pwHash]
      );
      adminBUserId = String(uAdminB.rows[0].id);

      const eAdminB = await query(
        `INSERT INTO employee (institution_id, person_id, employee_code, department_id, designation, staff_type, joined_on)
         VALUES ($1, $2, 'EMP-ACCT-B01', $3, 'Associate Professor', 'teaching', '2020-06-01') RETURNING id`,
        [collegeBId, pAdminB.rows[0].id, deptB.rows[0].id]
      );
      empBId = String(eAdminB.rows[0].id);

      const rAdminB = await query(
        `INSERT INTO role (institution_id, code, name) VALUES ($1, 'college_admin', 'College admin') RETURNING id`,
        [collegeBId]
      );
      await query(`INSERT INTO user_role (institution_id, user_id, role_id, scope_type) VALUES ($1, $2, $3, 'institution')`, [
        collegeBId,
        adminBUserId,
        rAdminB.rows[0].id,
      ]);
      await query(
        `INSERT INTO role_permission (institution_id, role_id, permission_id)
         SELECT $1, $2, id FROM permission WHERE code LIKE 'accounting.%'`,
        [collegeBId, rAdminB.rows[0].id]
      );
    });

    const sign = (userId: string, institutionId: string, roles: string[], permissions: string[]) =>
      jwt.sign({ userId, sub: userId, institutionId, roles, permissions }, JWT_SECRET, { expiresIn: '2h' });

    const allAcctPerms = await withPlatformTransaction(async ({ query }) => {
      const r = await query(`SELECT code FROM permission WHERE code LIKE 'accounting.%'`);
      return r.rows.map((x: any) => x.code as string);
    });

    adminAToken = sign(adminAUserId, collegeAId, ['College admin'], allAcctPerms);
    procurementToken = sign(
      procurementUserId,
      collegeAId,
      ['Procurement Officer'],
      allAcctPerms.filter(
        (c) =>
          !['accounting.settings.configure', 'accounting.settings.approve', 'accounting.purchase_order.approve'].includes(
            c
          )
      )
    );
    approver1Token = sign(approver1UserId, collegeAId, ['PO Approver L1'], [
      'accounting.purchase_order.view',
      'accounting.purchase_order.approve',
      'accounting.vendor.view',
    ]);
    approver2Token = sign(approver2UserId, collegeAId, ['PO Approver L2'], [
      'accounting.purchase_order.view',
      'accounting.purchase_order.approve',
      'accounting.vendor.view',
    ]);
    auditorToken = sign(
      auditorUserId,
      collegeAId,
      ['Accounts Auditor'],
      allAcctPerms.filter((c) => c.endsWith('.view'))
    );
    restrictedToken = sign(restrictedUserId, collegeAId, ['No Accounting Role'], ['workspace.notice.view']);
    adminBToken = sign(adminBUserId, collegeBId, ['College admin'], allAcctPerms);

    app = await NestFactory.create(AppModule, { logger: false });
    app.setGlobalPrefix('api/v1');
    app.use(cookieParser());
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  });

  afterAll(async () => {
    if (app) await app.close();
    await withPlatformTransaction(async ({ query }) => {
      await cleanupAccountingColleges(query);
    });
    await closePools();
  });

  // =========================================================================
  // 1. MODULE SWITCH & NAVIGATION HIDING
  // =========================================================================

  it('returns 403 MODULE_DISABLED and hides accounting in navigation when module is off by default', async () => {
    const dashOff = await asA(request(app.getHttpServer()).get(`${BASE}/dashboard`));
    expect(dashOff.status).toBe(403);
    expect(dashOff.body.code).toBe('MODULE_DISABLED');

    const vendorsOff = await asA(request(app.getHttpServer()).get(`${BASE}/vendors`));
    expect(vendorsOff.status).toBe(403);
    expect(vendorsOff.body.code).toBe('MODULE_DISABLED');

    const navOff = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    expect(navOff.status).toBe(200);
    const flatOff = (navOff.body.suites || []).flatMap((s: any) => s.modules.map((m: any) => m.code));
    expect(flatOff).not.toContain('accounting');

    // Switch accounting ON for College A
    await withPlatformTransaction(async ({ query }) => {
      await query(
        `INSERT INTO tenant_module (institution_id, module_code, enabled)
         VALUES ($1, 'accounting', true)
         ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true`,
        [collegeAId]
      );
    });

    const navOn = await asA(request(app.getHttpServer()).get('/api/v1/me/navigation'));
    expect(navOn.status).toBe(200);
    const acctNav = (navOn.body.suites || [])
      .flatMap((s: any) => s.modules)
      .find((m: any) => m.code === 'accounting');
    expect(acctNav).toBeDefined();
    expect(acctNav.path).toBe('/accounting');

    const dashOn = await asA(request(app.getHttpServer()).get(`${BASE}/dashboard`));
    expect(dashOn.status).toBe(200);
  });

  // =========================================================================
  // 2. ROLE-BASED PERMISSION MATRIX
  // =========================================================================

  it('enforces role-based permissions across Admin, Procurement Officer, Auditor and Restricted roles', async () => {
    const restrictedRes = await asA(request(app.getHttpServer()).get(`${BASE}/dashboard`), restrictedToken);
    expect(restrictedRes.status).toBe(403);

    const restrictedVendors = await asA(request(app.getHttpServer()).get(`${BASE}/vendors`), restrictedToken);
    expect(restrictedVendors.status).toBe(403);

    const auditorRead = await asA(request(app.getHttpServer()).get(`${BASE}/vendors`), auditorToken);
    expect(auditorRead.status).toBe(200);

    const auditorWrite = await asA(
      request(app.getHttpServer()).post(`${BASE}/vendors`).send({ name: 'Blocked Vendor' }),
      auditorToken
    );
    expect(auditorWrite.status).toBe(403);

    const procSettingsWrite = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/settings/lookups`)
        .send({ list_code: 'vendor_type', label: 'Unauthorized Lookup' }),
      procurementToken
    );
    expect(procSettingsWrite.status).toBe(403);
  });

  // =========================================================================
  // 3. ACCOUNT SETTING & SETTING (LOOKUPS, BANKS, SERIES, APPROVERS, TEMPLATES)
  // =========================================================================

  it('configures vendor types, bill categories, cash-out categories, bank sync, series, multi-level PO approvers and PO templates', async () => {
    // Vendor Type, Bill Category, Cash-Out Category
    const vtRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/settings/lookups`)
        .send({ list_code: 'vendor_type', code: 'lab_equip', label: 'Scientific & Lab Equipment', is_active: true })
    );
    expect(vtRes.status).toBe(201);
    createdA.vendorTypeId = vtRes.body.id;

    const vtEdit = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/settings/lookups`)
        .send({
          id: createdA.vendorTypeId,
          list_code: 'vendor_type',
          code: 'lab_equip',
          label: 'Scientific & Laboratory Equipment',
          is_active: true,
        })
    );
    expect(vtEdit.status).toBe(201);
    expect(vtEdit.body.label).toBe('Scientific & Laboratory Equipment');

    const bcRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/settings/lookups`)
        .send({ list_code: 'bill_category', code: 'lab_consumables', label: 'Laboratory Consumables', is_active: true })
    );
    expect(bcRes.status).toBe(201);
    createdA.billCategoryId = bcRes.body.id;

    const cocRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/settings/lookups`)
        .send({ list_code: 'cash_out_category', code: 'courier_postage', label: 'Courier & Postage', is_active: true })
    );
    expect(cocRes.status).toBe(201);
    createdA.cashOutCategoryId = cocRes.body.id;

    const cocExport = await asA(request(app.getHttpServer()).get(`${BASE}/settings/cash-out-categories/export`));
    expect(cocExport.status).toBe(200);
    expect(cocExport.body.csv).toContain('Courier & Postage');

    // Ledger Accounts
    const laExp = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/ledger-accounts`)
        .send({ code: '5110', name: 'ECE Lab Precision Consumables Expense', kind: 'expense' })
    );
    expect(laExp.status).toBe(201);
    createdA.customExpenseLedgerId = laExp.body.id;

    // Bank Accounts: Add, Edit, Sync from Fees, and Bulk Delete
    const bankAdd = await asA(
      request(app.getHttpServer()).post(`${BASE}/settings/bank-accounts`).send({
        bank_name_id: createdA.bankNameId,
        account_name: 'College A Procurement Disbursement Account',
        account_no: '309988776655',
        ifsc: 'SBIN0001122',
        branch: 'Main Campus Branch',
        is_active: true,
      })
    );
    expect(bankAdd.status).toBe(201);
    createdA.acctBankId = bankAdd.body.id;

    const bankTemp = await asA(
      request(app.getHttpServer()).post(`${BASE}/settings/bank-accounts`).send({
        bank_name_id: createdA.bankNameId,
        account_name: 'Temporary Imprest Account',
        account_no: '309900009999',
        ifsc: 'SBIN0001122',
        branch: 'Annex Branch',
        is_active: true,
      })
    );
    expect(bankTemp.status).toBe(201);

    const syncFees = await asA(request(app.getHttpServer()).post(`${BASE}/settings/bank-accounts/sync-from-fees`));
    expect(syncFees.status).toBe(201);
    expect(syncFees.body.synced_count).toBeGreaterThanOrEqual(1);

    const banksList = await asA(request(app.getHttpServer()).get(`${BASE}/settings/bank-accounts`));
    expect(banksList.status).toBe(200);
    expect(banksList.body.data.some((b: any) => b.account_no === '309911002233')).toBe(true);

    const bulkDelBanks = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/settings/bank-accounts/bulk-delete`)
        .send({ ids: [bankTemp.body.id] })
    );
    expect(bulkDelBanks.status).toBe(201);

    // Purchase Order Series & Accounting Receipt Series
    const poSeries = await asA(
      request(app.getHttpServer()).post(`${BASE}/settings/series`).send({
        purpose: 'purchase_order',
        name: 'Test College A PO Series 2026',
        prefix: 'TSTA-PO-26-',
        suffix: '',
        next_number: 1,
        pad_to: 4,
        academic_year_id: ayAId,
        is_active: true,
      })
    );
    expect(poSeries.status).toBe(201);
    createdA.poSeriesId = poSeries.body.id;

    const cbSeries = await asA(
      request(app.getHttpServer()).post(`${BASE}/settings/series`).send({
        purpose: 'accounting_receipt',
        name: 'Test College A Cashbook Series 2026',
        prefix: 'TSTA-CB-26-',
        suffix: '',
        next_number: 1,
        pad_to: 4,
        academic_year_id: ayAId,
        is_active: true,
      })
    );
    expect(cbSeries.status).toBe(201);
    createdA.cbSeriesId = cbSeries.body.id;

    const rcptSeriesExport = await asA(request(app.getHttpServer()).get(`${BASE}/settings/receipt-series/export`));
    expect(rcptSeriesExport.status).toBe(200);
    expect(rcptSeriesExport.body.csv).toContain('TSTA-CB-26-');

    // Multi-Level PO Approvers (Level 1 = approver1UserId, Level 2 = approver2UserId)
    const appL1 = await asA(
      request(app.getHttpServer()).post(`${BASE}/settings/po-approvers`).send({
        level: 1,
        approver_user_id: approver1UserId,
        is_active: true,
      })
    );
    expect(appL1.status).toBe(201);
    createdA.poApproverL1Id = appL1.body.id;

    const appL2 = await asA(
      request(app.getHttpServer()).post(`${BASE}/settings/po-approvers`).send({
        level: 2,
        approver_user_id: approver2UserId,
        is_active: true,
      })
    );
    expect(appL2.status).toBe(201);
    createdA.poApproverL2Id = appL2.body.id;

    // Editable Purchase Order Template with Installment Payment Terms & New PO Parameters
    const poTmpl = await asA(
      request(app.getHttpServer()).post(`${BASE}/settings/templates`).send({
        kind: 'purchase_order',
        name: 'College A Custom PO Template with Instalments',
        orientation: 'portrait',
        header_html: '<h1>{{institute_name}} ({{institute_code}})</h1>',
        body_html:
          '<div><p>PO: {{po_no}} | Ref: {{request_no}}</p><p>Vendor: {{vendor_name}} | GSTIN: {{vendor_gstin}} | PAN: {{vendor_pan}}</p>{{lines_table_html}}<div class="payment-terms">{{installment_payment_terms_html}}</div><div class="approvals">{{approval_chain_html}}</div><p>Total: INR {{grand_total}}</p></div>',
        footer_html: '<footer>Printed at {{printed_timestamp}}</footer>',
        is_default: true,
      })
    );
    expect(poTmpl.status).toBe(201);
    createdA.poTemplateId = poTmpl.body.id;

    const cbTmpl = await asA(
      request(app.getHttpServer()).post(`${BASE}/settings/templates`).send({
        kind: 'general_receipt',
        name: 'College A Cashbook Voucher Design',
        orientation: 'landscape',
        body_html:
          '<div><h3>{{receipt_no}} ({{direction_label}})</h3><p>Party: {{party}} | Dept: {{department_name}} | Amount: INR {{amount}}</p></div>',
        is_default: true,
      })
    );
    expect(cbTmpl.status).toBe(201);
    createdA.cbTemplateId = cbTmpl.body.id;

    const settingsBundle = await asA(request(app.getHttpServer()).get(`${BASE}/settings`));
    expect(settingsBundle.status).toBe(200);
    expect(settingsBundle.body.poApprovers.length).toBe(2);
  });

  // =========================================================================
  // 4. BUSINESS RULE 1: VENDOR EMAIL UNIQUE PER COLLEGE + VENDOR MANAGEMENT
  // =========================================================================

  it('enforces Business Rule 1 (unique vendor email per college) while allowing the same email in another college, plus search/filter/export/bulk-delete', async () => {
    const v1 = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/vendors`)
        .send({
          name: 'Quantum Precision Instruments Pvt Ltd',
          gstin: '29AABCQ1122K1Z5',
          pan: 'AABCQ1122K',
          email: 'sales@quantumprecision.in',
          phone: '+91 8044112233',
          vendor_type_id: createdA.vendorTypeId,
          is_supplier: true,
          is_manufacturer: true,
          contact: { contact_person: 'Anand Murthy', city: 'Bengaluru' },
          bank_details: { bank_name: 'SBI', account_no: '40991122334', ifsc: 'SBIN0001122' },
        }),
      procurementToken
    );
    expect(v1.status).toBe(201);
    createdA.vendor1Id = v1.body.id;

    // Duplicate email in College A (case-insensitive) MUST fail with 409 DUPLICATE_VENDOR_EMAIL
    const dupInCollegeA = await asA(
      request(app.getHttpServer()).post(`${BASE}/vendors`).send({
        name: 'Quantum Duplicate Clone Entity',
        email: 'SALES@QuantumPrecision.in',
        phone: '+91 8044999999',
      }),
      procurementToken
    );
    expect(dupInCollegeA.status).toBe(409);
    expect(dupInCollegeA.body.code).toBe('DUPLICATE_VENDOR_EMAIL');

    // Create second vendor in College A
    const v2 = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/vendors`)
        .send({
          name: 'Metro Lab Supplies & Traders',
          gstin: '29AABCM9988P1Z2',
          pan: 'AABCM9988P',
          email: 'orders@metrolabsupplies.in',
          phone: '+91 8044556677',
          vendor_type_id: createdA.vendorTypeId,
          is_supplier: true,
          is_manufacturer: false,
          contact: { contact_person: 'Deepak Hegde', city: 'Mysuru' },
        }),
      procurementToken
    );
    expect(v2.status).toBe(201);
    createdA.vendor2Id = v2.body.id;

    // Updating v2 to v1's email within College A MUST ALSO fail with 409 DUPLICATE_VENDOR_EMAIL
    const dupOnUpdate = await asA(
      request(app.getHttpServer())
        .put(`${BASE}/vendors/${createdA.vendor2Id}`)
        .send({ email: 'sales@quantumprecision.in' }),
      procurementToken
    );
    expect(dupOnUpdate.status).toBe(409);
    expect(dupOnUpdate.body.code).toBe('DUPLICATE_VENDOR_EMAIL');

    // Creating a vendor with the SAME email 'sales@quantumprecision.in' in College B MUST SUCCEED!
    const sameEmailInCollegeB = await asB(
      request(app.getHttpServer()).post(`${BASE}/vendors`).send({
        name: 'Quantum Precision Instruments (College B Vendor)',
        gstin: '29AABCQ1122K1Z5',
        email: 'sales@quantumprecision.in',
        phone: '+91 8044112233',
      })
    );
    expect(sameEmailInCollegeB.status).toBe(201);
    createdB.vendorId = sameEmailInCollegeB.body.id;

    // Enhanced Vendor Search (search by contact_person, PAN, GSTIN) & Filters
    const searchByContact = await asA(
      request(app.getHttpServer()).get(`${BASE}/vendors?search=Anand%20Murthy`),
      procurementToken
    );
    expect(searchByContact.status).toBe(200);
    expect(searchByContact.body.data.length).toBe(1);
    expect(searchByContact.body.data[0].id).toBe(createdA.vendor1Id);

    const filterMfg = await asA(
      request(app.getHttpServer()).get(`${BASE}/vendors?is_manufacturer=true`),
      procurementToken
    );
    expect(filterMfg.status).toBe(200);
    expect(filterMfg.body.data.every((v: any) => v.is_manufacturer === true)).toBe(true);

    // Export Vendors matching on-screen filter
    const exportMfg = await asA(
      request(app.getHttpServer()).get(`${BASE}/vendors/export?is_manufacturer=true`),
      procurementToken
    );
    expect(exportMfg.status).toBe(200);
    expect(exportMfg.body.csv).toContain('Quantum Precision Instruments Pvt Ltd');
    expect(exportMfg.body.csv).not.toContain('Metro Lab Supplies & Traders');

    // Create 2 disposable vendors & bulk delete them
    const tmpV1 = await asA(
      request(app.getHttpServer()).post(`${BASE}/vendors`).send({ name: 'Temp Vendor One', email: 'tmp1@acct-a.test' })
    );
    const tmpV2 = await asA(
      request(app.getHttpServer()).post(`${BASE}/vendors`).send({ name: 'Temp Vendor Two', email: 'tmp2@acct-a.test' })
    );
    const bulkDel = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/vendors/bulk-delete`)
        .send({ ids: [tmpV1.body.id, tmpV2.body.id] })
    );
    expect(bulkDel.status).toBe(201);
    expect(bulkDel.body.deleted).toBe(2);
  });

  // =========================================================================
  // 5. BUSINESS RULE 2: PO NEEDS EVERY APPROVAL LEVEL BEFORE IT CAN BE SENT
  // =========================================================================

  it('enforces Business Rule 2 (multi-level PO approval required before sending) across PR -> Quotations -> Comparison -> PO -> L1 -> L2 -> Send & Rejection', async () => {
    // 1. Add Catalogue Items
    const item1 = await asA(
      request(app.getHttpServer()).post(`${BASE}/items`).send({
        name: 'RF Vector Signal Analyzer 6GHz',
        category: 'ECE Lab Equipment',
        unit: 'nos',
        is_asset: true,
      }),
      procurementToken
    );
    expect(item1.status).toBe(201);
    createdA.item1Id = item1.body.id;

    const item2 = await asA(
      request(app.getHttpServer()).post(`${BASE}/items`).send({
        name: 'Low-Loss Coaxial RF Test Cable Kit',
        category: 'ECE Consumables',
        unit: 'sets',
        is_asset: false,
      }),
      procurementToken
    );
    expect(item2.status).toBe(201);
    createdA.item2Id = item2.body.id;

    // 2. Create Purchase Request with PO Template selection
    const pr = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/purchase-requests`)
        .send({
          requested_by: empAId,
          department_id: deptAId,
          template_id: createdA.poTemplateId,
          notes: 'Urgent RF Communications Lab modernization equipment',
          lines: [
            { item_id: createdA.item1Id, qty: '2' },
            { item_id: createdA.item2Id, qty: '4' },
          ],
        }),
      procurementToken
    );
    expect(pr.status).toBe(201);
    expect(pr.body.template_id).toBe(createdA.poTemplateId);
    createdA.prId = pr.body.id;

    // 3. Share Requirement with Vendors
    const shareRes = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/purchase-requests/${createdA.prId}/share-vendors`)
        .send({
          vendor_ids: [createdA.vendor1Id, createdA.vendor2Id],
          message_note: 'Please submit GST-inclusive quotation within 5 working days.',
        }),
      procurementToken
    );
    expect(shareRes.status).toBe(201);
    expect(shareRes.body.shared_vendors_count).toBe(2);

    const prExport = await asA(
      request(app.getHttpServer()).get(`${BASE}/purchase-requests/export?department_id=${deptAId}`),
      procurementToken
    );
    expect(prExport.status).toBe(200);
    expect(prExport.body.csv).toContain('Electronics & Communication Engineering');

    // 4. Add Competing Quotations & Compare Quotations (exact decimal math)
    // Vendor 1 (L1): (2 * 60000 * 1.18 = 141600.00) + (4 * 3500 * 1.18 = 16520.00) = 158120.00
    const q1 = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/quotations`)
        .send({
          request_id: createdA.prId,
          vendor_id: createdA.vendor1Id,
          received_on: '2026-08-10',
          lines: [
            { item_id: createdA.item1Id, qty: '2', unit_price: '60000.00', tax_pct: '18' },
            { item_id: createdA.item2Id, qty: '4', unit_price: '3500.00', tax_pct: '18' },
          ],
        }),
      procurementToken
    );
    expect(q1.status).toBe(201);
    expect(q1.body.total).toBe('158120.00');
    createdA.quotation1Id = q1.body.id;

    // Vendor 2 (L2): (2 * 64500 * 1.18 = 152220.00) + (4 * 3800 * 1.18 = 17936.00) = 170156.00
    const q2 = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/quotations`)
        .send({
          request_id: createdA.prId,
          vendor_id: createdA.vendor2Id,
          received_on: '2026-08-11',
          lines: [
            { item_id: createdA.item1Id, qty: '2', unit_price: '64500.00', tax_pct: '18' },
            { item_id: createdA.item2Id, qty: '4', unit_price: '3800.00', tax_pct: '18' },
          ],
        }),
      procurementToken
    );
    expect(q2.status).toBe(201);
    expect(q2.body.total).toBe('170156.00');

    const cmp = await asA(
      request(app.getHttpServer()).get(`${BASE}/purchase-requests/${createdA.prId}/compare-quotations`),
      procurementToken
    );
    expect(cmp.status).toBe(200);
    expect(cmp.body.recommended_l1_quotation_id).toBe(createdA.quotation1Id);
    expect(cmp.body.quotations[0].rank).toBe('L1');
    expect(cmp.body.quotations[0].is_lowest_l1).toBe(true);
    expect(cmp.body.quotations[1].rank).toBe('L2');

    // 5. Generate PO from L1 Quotation with Installment Payment Terms
    const po = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/purchase-orders`)
        .send({
          vendor_id: createdA.vendor1Id,
          request_id: createdA.prId,
          quotation_id: createdA.quotation1Id,
          series_id: createdA.poSeriesId,
          ordered_on: '2026-08-12',
          payment_terms: [
            { installment_no: 1, label: '30% Advance on PO Issue', percent: 30 },
            { installment_no: 2, label: '70% Post Lab Commissioning', percent: 70 },
          ],
        }),
      procurementToken
    );
    expect(po.status).toBe(201);
    expect(po.body.po_no).toBe('TSTA-PO-26-0001');
    expect(po.body.status).toBe('pending_approval');
    expect(po.body.total).toBe('158120.00');
    expect(po.body.required_approval_levels).toEqual([1, 2]);
    createdA.po1Id = po.body.id;

    // 6. Attempt to send PO BEFORE any approval -> MUST fail with 409 PO_APPROVAL_INCOMPLETE
    const sendBeforeAny = await asA(
      request(app.getHttpServer()).post(`${BASE}/purchase-orders/${createdA.po1Id}/send`),
      procurementToken
    );
    expect(sendBeforeAny.status).toBe(409);
    expect(sendBeforeAny.body.code).toBe('PO_APPROVAL_INCOMPLETE');

    // 7. Level 2 Approver tries to jump ahead and approve Level 1 -> MUST fail with 403 NOT_ASSIGNED_PO_APPROVER
    const wrongLevelActor = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/purchase-orders/${createdA.po1Id}/decide`)
        .send({ decision: 'approved', remark: 'Trying to skip Level 1' }),
      approver2Token
    );
    expect(wrongLevelActor.status).toBe(403);
    expect(wrongLevelActor.body.code).toBe('NOT_ASSIGNED_PO_APPROVER');

    // 8. Level 1 Approver approves Level 1 -> PO stays pending_approval awaiting Level 2!
    const approveL1 = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/purchase-orders/${createdA.po1Id}/decide`)
        .send({ decision: 'approved', remark: 'HOD Level 1 technical clearance approved' }),
      approver1Token
    );
    expect(approveL1.status).toBe(201);
    expect(approveL1.body.decided_level).toBe(1);
    expect(approveL1.body.next_level).toBe(2);
    expect(approveL1.body.status).toBe('pending_approval');
    expect(approveL1.body.fully_approved).toBe(false);

    // 9. Attempt to send PO after ONLY Level 1 approval -> MUST STILL fail with 409 PO_APPROVAL_INCOMPLETE!
    const sendAfterL1Only = await asA(
      request(app.getHttpServer()).post(`${BASE}/purchase-orders/${createdA.po1Id}/send`),
      procurementToken
    );
    expect(sendAfterL1Only.status).toBe(409);
    expect(sendAfterL1Only.body.code).toBe('PO_APPROVAL_INCOMPLETE');

    // 10. Level 2 Approver approves Level 2 -> PO becomes approved & fully_approved!
    const approveL2 = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/purchase-orders/${createdA.po1Id}/decide`)
        .send({ decision: 'approved', remark: 'Principal Level 2 financial sanction granted' }),
      approver2Token
    );
    expect(approveL2.status).toBe(201);
    expect(approveL2.body.decided_level).toBe(2);
    expect(approveL2.body.status).toBe('approved');
    expect(approveL2.body.fully_approved).toBe(true);

    // 11. Sending PO NOW succeeds!
    const sendAfterAllLevels = await asA(
      request(app.getHttpServer()).post(`${BASE}/purchase-orders/${createdA.po1Id}/send`),
      procurementToken
    );
    expect(sendAfterAllLevels.status).toBe(201);
    expect(sendAfterAllLevels.body.sent).toBe(true);
    expect(sendAfterAllLevels.body.sent_at).toBeTruthy();

    // 12. Rejection flow: Generate a second PO and reject at Level 1 -> status becomes cancelled and cannot be sent
    const po2 = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/purchase-orders`)
        .send({
          vendor_id: createdA.vendor2Id,
          series_id: createdA.poSeriesId,
          ordered_on: '2026-08-13',
          lines: [{ item_id: createdA.item2Id, qty: '2', unit_price: '3800.00', tax_pct: '18' }],
        }),
      procurementToken
    );
    expect(po2.status).toBe(201);
    expect(po2.body.po_no).toBe('TSTA-PO-26-0002');

    const rejectPo2 = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/purchase-orders/${po2.body.id}/decide`)
        .send({ decision: 'rejected', remark: 'Exceeds quarterly consumable allocation' }),
      approver1Token
    );
    expect(rejectPo2.status).toBe(201);
    expect(rejectPo2.body.status).toBe('cancelled');

    const sendRejected = await asA(
      request(app.getHttpServer()).post(`${BASE}/purchase-orders/${po2.body.id}/send`),
      procurementToken
    );
    expect(sendRejected.status).toBe(409);
    expect(sendRejected.body.code).toBe('PO_APPROVAL_INCOMPLETE');

    const poExport = await asA(
      request(app.getHttpServer()).get(`${BASE}/purchase-orders/export?status=approved`),
      procurementToken
    );
    expect(poExport.status).toBe(200);
    expect(poExport.body.csv).toContain('TSTA-PO-26-0001');
    expect(poExport.body.csv).not.toContain('TSTA-PO-26-0002');
  });

  // =========================================================================
  // 6. BUSINESS RULE 3: EXPENSES & BILLS POST BALANCED JOURNAL ENTRIES TO LEDGER
  // =========================================================================

  it('enforces Business Rule 3 (expenses, bills, bulk CSV bill imports, vendor bills & vendor payments post balanced double-entry journal entries)', async () => {
    // 1. Create an approved Expense -> posts balanced provision journal entry
    const exp1 = await asA(
      request(app.getHttpServer()).post(`${BASE}/expenses`).send({
        department_id: deptAId,
        title: 'ECE VLSI Workshop & Equipment Servicing',
        estimated_amount: '55000.00',
        status: 'approved',
      }),
      procurementToken
    );
    expect(exp1.status).toBe(201);
    expect(exp1.body.journal_entry_id).toBeTruthy();
    createdA.expense1Id = exp1.body.id;

    // 2. Add Bill with Payee Details & Attachment to Expense -> posts balanced expense_bill journal entry
    const bill1 = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/expenses/${createdA.expense1Id}/bills`)
        .send({
          bill_category_id: createdA.billCategoryId,
          payee_name: 'Quantum Precision Instruments Pvt Ltd',
          payee_vendor_id: createdA.vendor1Id,
          bill_no: 'INV-QPI-2026-401',
          bill_date: '2026-08-14',
          amount: '18750.50',
          attachment_name: 'qpi_bill_401.pdf',
          expense_account_id: createdA.customExpenseLedgerId,
        }),
      procurementToken
    );
    expect(bill1.status).toBe(201);
    expect(bill1.body.journal_entry_id).toBeTruthy();
    expect(bill1.body.file_id).toBeTruthy();
    createdA.expenseBill1Id = bill1.body.id;

    // Open Bill Attachment
    const attRes = await asA(
      request(app.getHttpServer()).get(`${BASE}/expense-bills/${createdA.expenseBill1Id}/attachment`),
      procurementToken
    );
    expect(attRes.status).toBe(200);
    expect(attRes.body.file_name).toBe('qpi_bill_401.pdf');

    // Verify Expense Subtotal vs Estimation Variance
    const expList = await asA(request(app.getHttpServer()).get(`${BASE}/expenses`), procurementToken);
    expect(expList.status).toBe(200);
    const matchedExp = expList.body.data.find((e: any) => e.id === createdA.expense1Id);
    expect(matchedExp.bills_subtotal).toBe('18750.50');
    expect(matchedExp.estimation_variance).toBe('36249.50');

    // 3. Bulk CSV Import for Expense Bills: template download, validation error CSV, and successful round-trip
    const tmplDl = await asA(
      request(app.getHttpServer()).get(`${BASE}/expense-bills/import/template`),
      procurementToken
    );
    expect(tmplDl.status).toBe(200);
    expect(tmplDl.text).toContain('expense_title,bill_category,payee_name,bill_no,bill_date,amount');

    const badImport = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/expense-bills/import`)
        .send({
          csv: [
            'expense_title,bill_category,payee_name,bill_no,bill_date,amount',
            'ECE VLSI Workshop & Equipment Servicing,Laboratory Consumables,,INV-BAD-01,2026-08-15,1200.00',
            'ECE VLSI Workshop & Equipment Servicing,Laboratory Consumables,Valid Payee,INV-BAD-02,15-08-2026,-50.00',
          ].join('\n'),
        }),
      procurementToken
    );
    expect(badImport.status).toBe(201);
    expect(badImport.body.error_rows).toBe(2);
    expect(badImport.body.ok_rows).toBe(0);
    expect(badImport.body.error_csv).toContain('Missing payee_name');

    const goodImport = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/expense-bills/import`)
        .send({
          csv: [
            'expense_title,bill_category,payee_name,bill_no,bill_date,amount',
            'ECE VLSI Workshop & Equipment Servicing,Laboratory Consumables,Metro Lab Supplies & Traders,INV-IMP-101,2026-08-15,6249.50',
            'ECE VLSI Workshop & Equipment Servicing,Laboratory Consumables,National Calibration Labs,INV-IMP-102,2026-08-16,10000.00',
          ].join('\n'),
        }),
      procurementToken
    );
    expect(goodImport.status).toBe(201);
    expect(goodImport.body.ok_rows).toBe(2);
    expect(goodImport.body.error_rows).toBe(0);
    expect(goodImport.body.created_bill_ids.length).toBe(2);

    // 4. Vendor Bill & Vendor Payments -> post balanced journal entries and transition status unpaid -> partially_paid -> paid
    const vb = await asA(
      request(app.getHttpServer()).post(`${BASE}/vendor-bills`).send({
        vendor_id: createdA.vendor1Id,
        po_id: createdA.po1Id,
        bill_no: 'VINV-QPI-2026-9001',
        bill_date: '2026-08-16',
        amount: '158120.00',
        expense_account_id: createdA.customExpenseLedgerId,
      }),
      procurementToken
    );
    expect(vb.status).toBe(201);
    expect(vb.body.status).toBe('unpaid');
    expect(vb.body.journal_entry_id).toBeTruthy();
    createdA.vendorBillId = vb.body.id;

    const vp1 = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/vendor-bills/${createdA.vendorBillId}/payments`)
        .send({
          amount: '47436.00',
          mode: 'neft',
          paid_on: '2026-08-17',
          reference: 'UTR-TSTA-30PCT',
        }),
      procurementToken
    );
    expect(vp1.status).toBe(201);
    expect(vp1.body.bill_status).toBe('partially_paid');
    expect(vp1.body.journal_entry_id).toBeTruthy();

    const vp2 = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/vendor-bills/${createdA.vendorBillId}/payments`)
        .send({
          amount: '110684.00',
          mode: 'rtgs',
          paid_on: '2026-08-18',
          reference: 'UTR-TSTA-70PCT',
        }),
      procurementToken
    );
    expect(vp2.status).toBe(201);
    expect(vp2.body.bill_status).toBe('paid');

    // 5. Verify EVERY Journal Entry in the Ledger is strictly balanced (SUM(debit) === SUM(credit))
    const jeRes = await asA(request(app.getHttpServer()).get(`${BASE}/journal-entries`));
    expect(jeRes.status).toBe(200);
    expect(jeRes.body.data.length).toBeGreaterThanOrEqual(7); // 1 expense + 3 expense_bills + 1 vendor_bill + 2 vendor_payments
    for (const je of jeRes.body.data) {
      expect(je.is_balanced).toBe(true);
      expect(je.total_debit).toBe(je.total_credit);
      expect(je.lines.length).toBe(2);
    }

    // Export Expenses & Bulk Delete disposable expense
    const expExport = await asA(request(app.getHttpServer()).get(`${BASE}/expenses/export`), procurementToken);
    expect(expExport.status).toBe(200);
    expect(expExport.body.csv).toContain('ECE VLSI Workshop & Equipment Servicing');

    const tmpExp = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/expenses`)
        .send({ department_id: dept2AId, title: 'Disposable Draft Expense', estimated_amount: '5000.00' })
    );
    const bulkDelExp = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/expenses/bulk-delete`)
        .send({ ids: [tmpExp.body.id] })
    );
    expect(bulkDelExp.status).toBe(201);
  });

  // =========================================================================
  // 7. CASHBOOK, ALL 5 REPORTS & WORKER DOCUMENT_TEMPLATE PDF RENDERING
  // =========================================================================

  it('supports Cashbook (in/out, date sort, date-range & department filters, search, inactivation), all 5 Reports, and worker PDF rendering', async () => {
    const cbIn = await asA(
      request(app.getHttpServer()).post(`${BASE}/cashbook`).send({
        direction: 'in',
        entry_date: '2026-08-15',
        department_id: deptAId,
        series_id: createdA.cbSeriesId,
        party: 'Administrative Petty Cash Float Drawal',
        amount: '30000.00',
        remarks: 'August imprest replenishment',
      }),
      procurementToken
    );
    expect(cbIn.status).toBe(201);
    expect(cbIn.body.receipt_no).toBe('TSTA-CB-26-0001');
    createdA.cbInId = cbIn.body.id;

    const cbOut1 = await asA(
      request(app.getHttpServer()).post(`${BASE}/cashbook`).send({
        direction: 'out',
        entry_date: '2026-08-17',
        department_id: deptAId,
        category_id: createdA.cashOutCategoryId,
        series_id: createdA.cbSeriesId,
        party: 'BlueDart Academic Courier Dispatch',
        amount: '4250.75',
        remarks: 'Patent & examination parcel dispatch',
        attachment_name: 'bluedart_slip.pdf',
      }),
      procurementToken
    );
    expect(cbOut1.status).toBe(201);
    expect(cbOut1.body.receipt_no).toBe('TSTA-CB-26-0002');
    createdA.cbOut1Id = cbOut1.body.id;

    const cbOut2 = await asA(
      request(app.getHttpServer()).post(`${BASE}/cashbook`).send({
        direction: 'out',
        entry_date: '2026-08-18',
        department_id: dept2AId,
        category_id: createdA.cashOutCategoryId,
        series_id: createdA.cbSeriesId,
        party: 'Duplicate Entry To Be Inactivated',
        amount: '1800.00',
      }),
      procurementToken
    );
    expect(cbOut2.status).toBe(201);

    // Edit Cash Out 1 remarks
    const cbEdit = await asA(
      request(app.getHttpServer())
        .put(`${BASE}/cashbook/${createdA.cbOut1Id}`)
        .send({ remarks: 'Verified patent & university exam parcel dispatch' }),
      procurementToken
    );
    expect(cbEdit.status).toBe(200);

    // Inactivate duplicate cashbook entry
    const cbInact = await asA(
      request(app.getHttpServer())
        .post(`${BASE}/cashbook/${cbOut2.body.id}/inactivate`)
        .send({ inactivated_reason: 'Duplicate voucher punched in error' }),
      procurementToken
    );
    expect(cbInact.status).toBe(201);
    expect(cbInact.body.is_active).toBe(false);

    // List Cashbook sorted ascending by date & verify active balance summary excludes inactivated row!
    // Active In: 30000.00 - Active Out: 4250.75 = Net: 25749.25
    const cbList = await asA(
      request(app.getHttpServer()).get(
        `${BASE}/cashbook?from_date=2026-08-01&to_date=2026-08-31&department_id=${deptAId}&sort_dir=asc`
      ),
      procurementToken
    );
    expect(cbList.status).toBe(200);
    expect(cbList.body.balance_summary.total_cash_in).toBe('30000.00');
    expect(cbList.body.balance_summary.total_cash_out).toBe('4250.75');
    expect(cbList.body.balance_summary.net_balance).toBe('25749.25');
    expect(cbList.body.data[0].id).toBe(createdA.cbInId);

    // Search & Export Cashbook matching filters
    const cbExport = await asA(
      request(app.getHttpServer()).get(`${BASE}/cashbook/export?search=BlueDart`),
      procurementToken
    );
    expect(cbExport.status).toBe(200);
    expect(cbExport.body.csv).toContain('BlueDart Academic Courier Dispatch');
    expect(cbExport.body.csv).not.toContain('Administrative Petty Cash Float Drawal');

    // Run & Export all 5 Accounting Reports
    const catalog = await asA(request(app.getHttpServer()).get(`${BASE}/reports/catalog`));
    expect(catalog.status).toBe(200);
    expect(catalog.body.reports.length).toBe(5);

    const reportCodes = [
      'vendor_list',
      'purchase_request',
      'purchase_order',
      'expense_list',
      'cashbook_balance_summary',
    ];
    for (const code of reportCodes) {
      const rep = await asA(request(app.getHttpServer()).get(`${BASE}/reports/${code}`));
      expect(rep.status).toBe(200);
      expect(rep.body.rows.length).toBeGreaterThanOrEqual(1);

      const repCsv = await asA(request(app.getHttpServer()).get(`${BASE}/reports/${code}/export`));
      expect(repCsv.status).toBe(200);
      expect(repCsv.body.csv.length).toBeGreaterThan(10);
    }

    // Editable document_template Prints + Worker PDF Rendering
    const poPrint = await asA(
      request(app.getHttpServer()).post(`${BASE}/print`).send({
        print_kind: 'purchase_order',
        po_id: createdA.po1Id,
      })
    );
    expect(poPrint.status).toBe(201);
    expect(poPrint.body.rendered_html).toContain('TSTA-PO-26-0001');
    expect(poPrint.body.rendered_html).toContain('30% Advance on PO Issue');
    expect(poPrint.body.rendered_html).toContain('70% Post Lab Commissioning');
    expect(Buffer.from(poPrint.body.pdf_base64, 'base64').subarray(0, 5).toString('ascii')).toBe('%PDF-');

    // Render PO HTML directly through @campus-erp/worker headless Chromium / fallback PDF engine
    const workerPdf = await renderDocumentTemplateToPdf({
      institutionId: collegeAId,
      exportJobId: poPrint.body.export_job_id,
      templateId: poPrint.body.template_id,
      orientation: poPrint.body.orientation,
      renderedHtml: poPrint.body.rendered_html,
    });
    expect(workerPdf.status).toBe('done');
    expect(Buffer.from(workerPdf.pdfBase64, 'base64').toString('utf8').startsWith('%PDF-1.4')).toBe(true);

    for (const pk of [
      { print_kind: 'cashbook_receipt', cashbook_id: createdA.cbOut1Id },
      { print_kind: 'cashbook_register' },
      { print_kind: 'receipt_series_list' },
      { print_kind: 'cash_out_categories' },
      { print_kind: 'accounting_report', report_code: 'cashbook_balance_summary' },
    ]) {
      const pRes = await asA(request(app.getHttpServer()).post(`${BASE}/print`).send(pk));
      expect(pRes.status).toBe(201);
      expect(Buffer.from(pRes.body.pdf_base64, 'base64').subarray(0, 5).toString('ascii')).toBe('%PDF-');
    }
  });

  // =========================================================================
  // 8. TWO-COLLEGE RLS ISOLATION ACROSS ALL 15 TABLES & EVERY ENDPOINT + AUDIT LOG
  // =========================================================================

  it('proves strict two-college RLS isolation across all 15 module-owned tables and every endpoint, and verifies audit_log entries', async () => {
    // Seed a complete set of entities in College B via College B's API endpoints
    const itemB = await asB(
      request(app.getHttpServer()).post(`${BASE}/items`).send({ name: 'College B Server Rack', unit: 'nos' })
    );
    expect(itemB.status).toBe(201);

    const prB = await asB(
      request(app.getHttpServer())
        .post(`${BASE}/purchase-requests`)
        .send({
          requested_by: empBId,
          department_id: createdB.deptId,
          lines: [{ item_id: itemB.body.id, qty: '1' }],
        })
    );
    expect(prB.status).toBe(201);

    const quotB = await asB(
      request(app.getHttpServer())
        .post(`${BASE}/quotations`)
        .send({
          request_id: prB.body.id,
          vendor_id: createdB.vendorId,
          lines: [{ item_id: itemB.body.id, qty: '1', unit_price: '50000.00', tax_pct: '18' }],
        })
    );
    expect(quotB.status).toBe(201);

    const poSeriesB = await asB(
      request(app.getHttpServer()).post(`${BASE}/settings/series`).send({
        purpose: 'purchase_order',
        name: 'College B PO Series',
        prefix: 'TSTB-PO-26-',
        next_number: 1,
        pad_to: 4,
      })
    );
    expect(poSeriesB.status).toBe(201);

    const poB = await asB(
      request(app.getHttpServer()).post(`${BASE}/purchase-orders`).send({
        vendor_id: createdB.vendorId,
        request_id: prB.body.id,
        quotation_id: quotB.body.id,
        series_id: poSeriesB.body.id,
        ordered_on: '2026-08-18',
      })
    );
    expect(poB.status).toBe(201);

    const expB = await asB(
      request(app.getHttpServer())
        .post(`${BASE}/expenses`)
        .send({ title: 'College B Seminar Expense', estimated_amount: '12000.00', status: 'approved' })
    );
    expect(expB.status).toBe(201);

    const ebB = await asB(
      request(app.getHttpServer())
        .post(`${BASE}/expenses/${expB.body.id}/bills`)
        .send({ payee_name: 'College B Caterers', bill_date: '2026-08-18', amount: '8500.00' })
    );
    expect(ebB.status).toBe(201);

    const vbB = await asB(
      request(app.getHttpServer())
        .post(`${BASE}/vendor-bills`)
        .send({ vendor_id: createdB.vendorId, po_id: poB.body.id, bill_no: 'B-INV-01', bill_date: '2026-08-18', amount: '59000.00' })
    );
    expect(vbB.status).toBe(201);

    const vpB = await asB(
      request(app.getHttpServer())
        .post(`${BASE}/vendor-bills/${vbB.body.id}/payments`)
        .send({ amount: '20000.00', mode: 'neft', paid_on: '2026-08-18' })
    );
    expect(vpB.status).toBe(201);

    const cbB = await asB(
      request(app.getHttpServer())
        .post(`${BASE}/cashbook`)
        .send({ direction: 'in', entry_date: '2026-08-18', party: 'College B Imprest', amount: '15000.00' })
    );
    expect(cbB.status).toBe(201);

    const bankB = await asB(
      request(app.getHttpServer()).post(`${BASE}/settings/bank-accounts`).send({
        account_name: 'College B Disbursement Bank',
        account_no: '888877776666',
        ifsc: 'HDFC0000123',
      })
    );
    expect(bankB.status).toBe(201);

    // 1. Database-level RLS isolation check across all 15 module-owned tables
    const moduleOwnedTables = [
      'vendor',
      'purchase_request',
      'purchase_request_line',
      'quotation',
      'purchase_order',
      'purchase_order_line',
      'expense',
      'expense_bill',
      'cashbook_entry',
      'ledger_account',
      'journal_entry',
      'journal_line',
      'vendor_bill',
      'vendor_payment',
      'bank_account',
    ];

    for (const tbl of moduleOwnedTables) {
      const rowsInA = await withTenantTransaction(collegeAId, async ({ query }) => {
        const r = await query(`SELECT institution_id::text AS inst_id FROM ${tbl}`);
        return r.rows;
      });
      expect(rowsInA.length, `Expected College A rows in ${tbl}`).toBeGreaterThan(0);
      expect(rowsInA.every((r: any) => r.inst_id === collegeAId)).toBe(true);

      const rowsInB = await withTenantTransaction(collegeBId, async ({ query }) => {
        const r = await query(`SELECT institution_id::text AS inst_id FROM ${tbl}`);
        return r.rows;
      });
      expect(rowsInB.length, `Expected College B rows in ${tbl}`).toBeGreaterThan(0);
      expect(rowsInB.every((r: any) => r.inst_id === collegeBId)).toBe(true);
    }

    // 2. Endpoint-level cross-tenant isolation: College B cannot access or mutate any College A resource
    const crossGetVendor = await asB(request(app.getHttpServer()).get(`${BASE}/vendors/${createdA.vendor1Id}`));
    expect(crossGetVendor.status).toBe(404);

    const crossUpdateVendor = await asB(
      request(app.getHttpServer()).put(`${BASE}/vendors/${createdA.vendor1Id}`).send({ name: 'Tampered' })
    );
    expect(crossUpdateVendor.status).toBe(404);

    const crossGetPr = await asB(request(app.getHttpServer()).get(`${BASE}/purchase-requests/${createdA.prId}`));
    expect(crossGetPr.status).toBe(404);

    const crossGetPo = await asB(request(app.getHttpServer()).get(`${BASE}/purchase-orders/${createdA.po1Id}`));
    expect(crossGetPo.status).toBe(404);

    const crossDecidePo = await asB(
      request(app.getHttpServer())
        .post(`${BASE}/purchase-orders/${createdA.po1Id}/decide`)
        .send({ decision: 'approved' })
    );
    expect(crossDecidePo.status).toBe(404);

    const crossSendPo = await asB(request(app.getHttpServer()).post(`${BASE}/purchase-orders/${createdA.po1Id}/send`));
    expect(crossSendPo.status).toBe(404);

    const crossGetExp = await asB(request(app.getHttpServer()).get(`${BASE}/expenses/${createdA.expense1Id}`));
    expect(crossGetExp.status).toBe(404);

    const crossInactCb = await asB(
      request(app.getHttpServer())
        .post(`${BASE}/cashbook/${createdA.cbInId}/inactivate`)
        .send({ inactivated_reason: 'Cross-tenant attempt' })
    );
    expect(crossInactCb.status).toBe(404);

    const listPosInB = await asB(request(app.getHttpServer()).get(`${BASE}/purchase-orders`));
    expect(listPosInB.status).toBe(200);
    expect(listPosInB.body.data.some((p: any) => p.po_no === 'TSTA-PO-26-0001')).toBe(false);

    // 3. Verify audit_log captured College A accounting writes
    const auditRows = await withPlatformTransaction(async ({ query }) => {
      const r = await query(
        `SELECT COUNT(*)::int AS cnt FROM audit_log WHERE institution_id = $1`,
        [collegeAId]
      );
      return r.rows[0].cnt;
    });
    expect(auditRows).toBeGreaterThan(15);
  });
});
