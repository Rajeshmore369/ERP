import { test, expect } from '@playwright/test';

function attachAccountingMocks(page: any, collegeLabel: string) {
  const tag = collegeLabel === 'Autonomous' ? 'DAIT' : 'DAASC';

  page.route('**/api/v1/me', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        userId: '1',
        displayName: `Chief Accounts Officer (${collegeLabel})`,
        roles: ['College admin'],
      }),
    });
  });

  page.route('**/api/v1/me/navigation', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        suites: [
          {
            suite: 'administration',
            label: 'Administration & Finance',
            modules: [
              { code: 'fees', name: 'Fees and online payment', path: '/fees' },
              { code: 'accounting', name: 'Accounting and purchasing', path: '/accounting' },
            ],
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/accounting/dashboard*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        kpis: {
          active_vendors: 2,
          total_vendors: 2,
          open_purchase_requests: 1,
          total_purchase_orders: 2,
          total_po_value: '247800.00',
          pending_approval_pos: 1,
          approved_pos: 1,
          total_estimated_expenses: '65000.00',
          total_expense_bills: '42500.00',
          journal_entries_count: 3,
          cash_in_total: '35000.00',
          cash_out_total: '4850.00',
          net_cash_balance: '30150.00',
        },
        recentPurchaseOrders: [
          {
            id: '1',
            po_no: `${tag}-PO-26-0001`,
            vendor_name: `${collegeLabel} Scientific Instruments Pvt Ltd`,
            ordered_on_ist: '10/08/2026',
            total: '148680.00',
            status: 'approved',
          },
          {
            id: '2',
            po_no: `${tag}-PO-26-0002`,
            vendor_name: `${collegeLabel} Campus Networking Traders`,
            ordered_on_ist: '13/08/2026',
            total: '99120.00',
            status: 'pending_approval',
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/accounting/settings*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        bankAccounts: [
          {
            id: '1',
            account_name: `${tag} Expenditure & Disbursement Account`,
            account_no: '309800990002',
            ifsc: 'SBIN0004321',
            branch: 'Knowledge Park Branch',
            bank_name: 'State Bank of India',
            purpose: ['accounting', 'fees'],
            is_active: true,
          },
        ],
        poSeries: [
          { id: '1', purpose: 'purchase_order', name: 'Official Purchase Order Series 2026', prefix: `${tag}-PO-26-`, next_number: 3, pad_to: 4, is_active: true },
        ],
        receiptSeries: [
          { id: '2', purpose: 'accounting_receipt', name: 'Cashbook Voucher Series 2026', prefix: `${tag}-CB-26-`, next_number: 3, pad_to: 4, is_active: true },
        ],
        poApprovers: [
          { id: '1', level: 1, approver_user_id: '2', approver_name: 'Dr. Suresh HOD', is_active: true },
          { id: '2', level: 2, approver_user_id: '1', approver_name: 'Dr. Kavitha Principal', is_active: true },
        ],
        vendorTypes: [
          { id: '1', list_code: 'vendor_type', code: 'scientific_lab', label: 'Laboratory & Scientific Instruments', is_active: true },
        ],
        billCategories: [
          { id: '2', list_code: 'bill_category', code: 'lab_calibration', label: 'Laboratory Calibration & Maintenance', is_active: true },
        ],
        cashOutCategories: [
          { id: '3', list_code: 'cash_out_category', code: 'petty_dispatch', label: 'Petty Cash & Official Dispatch', is_active: true },
        ],
        bankNames: [{ id: '4', list_code: 'bank_name', code: 'sbi', label: 'State Bank of India', is_active: true }],
        documentTemplates: [
          {
            id: '1',
            kind: 'purchase_order',
            name: 'Standard Institutional Purchase Order',
            orientation: 'portrait',
            body_html: '<div>{{po_no}} {{installment_payment_terms_html}}</div>',
            parameters: ['po_no', 'vendor_name', 'vendor_gstin', 'installment_payment_terms_html'],
            is_default: true,
          },
          {
            id: '2',
            kind: 'general_receipt',
            name: 'Official Cashbook Voucher & Receipt',
            orientation: 'landscape',
            body_html: '<div>{{receipt_no}} {{amount}}</div>',
            parameters: ['receipt_no', 'party', 'amount'],
            is_default: true,
          },
        ],
        ledgerAccounts: [
          { id: '1', code: '1001', name: 'Cash & Bank Operating Account', kind: 'asset' },
          { id: '2', code: '2001', name: 'Sundry Creditors / Accounts Payable', kind: 'liability' },
          { id: '3', code: '5001', name: 'Departmental Operating Expense', kind: 'expense' },
        ],
        departments: [{ id: '1', code: 'CSE', name: 'Computer Science & Engineering' }],
        employees: [{ id: '1', employee_code: 'EMP-001', full_name: 'Dr. Arvind Deshpande' }],
        staffUsers: [
          { id: '1', username: 'principal@college.edu', full_name: 'Dr. Kavitha Principal' },
          { id: '2', username: 'hod@college.edu', full_name: 'Dr. Suresh HOD' },
        ],
        roles: [{ id: '1', code: 'college_admin', name: 'College admin' }],
        items: [{ id: '1', name: 'Digital Storage Oscilloscope 100MHz', unit: 'nos' }],
      }),
    });
  });

  page.route('**/api/v1/accounting/vendors*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            name: `${collegeLabel} Scientific Instruments Pvt Ltd`,
            email: `sales@${tag.toLowerCase()}scientific.co.in`,
            phone: '+91 8041223344',
            gstin: '29AAACB4821L1Z4',
            pan: 'AAACB4821L',
            vendor_type_label: 'Laboratory & Scientific Instruments',
            is_supplier: true,
            is_manufacturer: true,
            is_active: true,
            po_count: 1,
          },
        ],
        total: 1,
      }),
    });
  });

  page.route('**/api/v1/accounting/purchase-requests*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            department_name: 'Computer Science & Engineering',
            requester_name: 'Dr. Arvind Deshpande',
            status: 'quoted',
            template_name: 'Standard Institutional Purchase Order',
            created_at_ist: '10/08/2026',
            line_count: 2,
            quotation_count: 2,
            notes: 'Semester laboratory upgrade requirement',
          },
        ],
        total: 1,
      }),
    });
  });

  page.route('**/api/v1/accounting/purchase-orders*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            po_no: `${tag}-PO-26-0001`,
            vendor_name: `${collegeLabel} Scientific Instruments Pvt Ltd`,
            ordered_on_ist: '10/08/2026',
            total: '148680.00',
            status: 'approved',
            current_approval_step: 2,
            required_approval_levels: [1, 2],
            payment_terms: [{ installment_no: 1, label: '40% Advance', percent: 40 }],
          },
        ],
        total: 1,
      }),
    });
  });

  page.route('**/api/v1/accounting/expenses*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            title: 'Annual Laboratory Instrument Calibration & Safety Audit',
            department_name: 'Computer Science & Engineering',
            estimated_amount: '65000.00',
            bills_subtotal: '42500.00',
            estimation_variance: '22500.00',
            bill_count: 1,
            status: 'approved',
            bills: [
              {
                id: '10',
                bill_no: 'BILL-CAL-2026-09',
                payee_name: `${collegeLabel} Scientific Instruments Pvt Ltd`,
                bill_date_ist: '11/08/2026',
                amount: '42500.00',
                journal_entry_id: '101',
                file_id: '55',
              },
            ],
          },
        ],
        estimation_summary: {
          total_estimated: '65000.00',
          total_bills_subtotal: '42500.00',
          net_variance: '22500.00',
        },
      }),
    });
  });

  page.route('**/api/v1/accounting/cashbook*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            receipt_no: `${tag}-CB-26-0001`,
            direction: 'in',
            entry_date_ist: '10/08/2026',
            department_name: 'Computer Science & Engineering',
            party: 'Administrative Imprest Cash Replenishment',
            amount: '35000.00',
            is_active: true,
          },
          {
            id: '2',
            receipt_no: `${tag}-CB-26-0002`,
            direction: 'out',
            entry_date_ist: '12/08/2026',
            department_name: 'Computer Science & Engineering',
            category_label: 'Petty Cash & Official Dispatch',
            party: 'India Post SpeedPost Parcel Counter',
            amount: '4850.00',
            is_active: true,
          },
        ],
        balance_summary: {
          total_cash_in: '35000.00',
          total_cash_out: '4850.00',
          net_balance: '30150.00',
        },
      }),
    });
  });

  page.route('**/api/v1/accounting/journal-entries*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '101',
            entry_date_ist: '11/08/2026',
            source_type: 'expense_bill',
            narration: 'Expense Bill BILL-CAL-2026-09 posted to ledger',
            total_debit: '42500.00',
            total_credit: '42500.00',
            is_balanced: true,
            lines: [
              { id: '1', account_code: '5001', account_name: 'Departmental Operating Expense', debit: '42500.00', credit: '0.00' },
              { id: '2', account_code: '2001', account_name: 'Sundry Creditors / Accounts Payable', debit: '0.00', credit: '42500.00' },
            ],
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/accounting/reports/catalog*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        reports: [
          { code: 'vendor_list', title: 'Vendor List Report', description: 'Complete register of active and inactive vendors.' },
          { code: 'purchase_request', title: 'Purchase Request Report', description: 'Department-wise purchase requisitions.' },
          { code: 'purchase_order', title: 'Purchase Order Report', description: 'Purchase orders and multi-level approval statuses.' },
          { code: 'expense_list', title: 'Expense List Report', description: 'Departmental expenses and bills subtotal.' },
          { code: 'cashbook_balance_summary', title: 'Cash-book Balance Summary Report', description: 'Cash In, Cash Out, and net cashbook balance.' },
        ],
        total: 5,
      }),
    });
  });

  page.route('**/api/v1/accounting/reports/*', async (route: any) => {
    if (route.request().url().includes('/catalog')) {
      return route.fallback();
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        report: { code: 'vendor_list', title: 'Vendor List Report' },
        columns: ['name', 'email', 'gstin', 'status'],
        rows: [
          {
            name: `${collegeLabel} Scientific Instruments Pvt Ltd`,
            email: `sales@${tag.toLowerCase()}scientific.co.in`,
            gstin: '29AAACB4821L1Z4',
            status: 'Active',
          },
        ],
        summary: { total_rows: 1 },
      }),
    });
  });
}

const ACCOUNTING_ADMIN_TABS: Array<{ label: string; testId: string; expectedText: string }> = [
  { label: 'Dashboard', testId: 'accounting-dashboard-panel', expectedText: 'Recent Purchase Orders & Approval Queue' },
  { label: 'Vendor Management', testId: 'accounting-vendors-panel', expectedText: '29AAACB4821L1Z4' },
  { label: 'Purchase Request', testId: 'accounting-pr-panel', expectedText: 'Create Purchase Request (with PO Template Selection)' },
  { label: 'Purchase Order', testId: 'accounting-po-panel', expectedText: '148680.00' },
  { label: 'Expenses', testId: 'accounting-expenses-panel', expectedText: 'Expenses & Bills Subtotal (Posted to Ledger)' },
  { label: 'Cashbook', testId: 'accounting-cashbook-panel', expectedText: 'Administrative Imprest Cash Replenishment' },
  { label: 'Report', testId: 'accounting-reports-panel', expectedText: 'Export Report CSV' },
  { label: 'Account Setting', testId: 'accounting-settings-panel', expectedText: 'Expenditure & Disbursement Account' },
];

test.describe('Prompt 16: Accounting and Purchasing Playwright Smoke Suite', () => {
  test('1. Autonomous College — Opens all 8 main Admin Accounting screens and Account Setting sub-tabs', async ({
    page,
  }) => {
    await page.context().addCookies([
      { name: 'campus_session', value: 'demo-auto-session', domain: 'localhost', path: '/' },
    ]);
    attachAccountingMocks(page, 'Autonomous');

    await page.goto('/accounting');
    await expect(page.locator('h1')).toContainText('Accounting and purchasing');

    const nav = page.getByLabel('Accounting module sections');
    for (const tab of ACCOUNTING_ADMIN_TABS) {
      await nav.getByRole('button', { name: tab.label, exact: true }).click();
      await expect(page.getByTestId(tab.testId)).toBeVisible();
      await expect(page.getByText(tab.expectedText).first()).toBeVisible();
    }
  });

  test('2. Affiliated College & 360px Mobile Viewport — Opens all main Accounting screens cleanly', async ({
    page,
  }) => {
    await page.context().addCookies([
      { name: 'campus_session', value: 'demo-aff-session', domain: 'localhost', path: '/' },
    ]);
    attachAccountingMocks(page, 'Affiliated');

    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/accounting');
    await expect(page.locator('h1')).toContainText('Accounting and purchasing');
    await expect(page.getByText('DAASC-PO-26-0001').first()).toBeVisible();

    const nav = page.getByLabel('Accounting module sections');
    for (const tab of ACCOUNTING_ADMIN_TABS) {
      await nav.getByRole('button', { name: tab.label, exact: true }).click();
      await expect(page.getByTestId(tab.testId)).toBeVisible();
    }
  });
});
