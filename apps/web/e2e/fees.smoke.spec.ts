import { test, expect } from '@playwright/test';

function attachFeesMocks(page: any, collegeLabel: string) {
  page.route('**/api/v1/me', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        userId: '1',
        displayName: `Finance Bursar (${collegeLabel})`,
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
            modules: [{ code: 'fees', name: 'Fees and online payment', path: '/fees' }],
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/fees/dashboard*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        kpis: {
          total_invoices: 18,
          total_invoiced: '1485000.00',
          pending_balance: '312000.00',
          gross_collected: '1188000.00',
          total_refunded: '15000.00',
          net_collected: '1173000.00',
          active_receipt_count: 26,
          cancelled_receipt_count: 1,
          net_excess_wallet: '24500.00',
          total_concessions: '45000.00',
          scholarship_awards: 6,
          scholarship_sanctioned: '150000.00',
          scholarship_received: '110000.00',
          due_installments: 8,
          pending_challans: 2,
          pending_payment_requests: 1,
          pending_category_changes: 1,
          general_receipt_total: '18500.00',
          online_gateway_total: '640000.00',
        },
        facilityBreakdown: [
          { facility: 'academic', net_assigned: '1120000.00' },
          { facility: 'transport', net_assigned: '145000.00' },
          { facility: 'hostel', net_assigned: '220000.00' },
        ],
        modeBreakdown: [
          { mode: 'upi', receipt_count: 16, total_collected: '720000.00' },
          { mode: 'cash', receipt_count: 6, total_collected: '280000.00' },
          { mode: 'bank_transfer', receipt_count: 4, total_collected: '188000.00' },
        ],
      }),
    });
  });

  page.route('**/api/v1/fees/settings*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        generalConfig: {
          display_fees_in_student_account: true,
          enable_payment_gateway_in_student_account: true,
          display_general_receipt_in_student_account: true,
          enable_neft_dd_in_student_account: true,
          enable_student_modify_fee_amount: false,
          restrict_faculty_modify_receipt_no: true,
          restrict_faculty_modify_payment_date: true,
          display_excess_fee_in_student_account: true,
          enforce_sequential_installments: true,
        },
        headGroups: [
          { id: '1', kind: 'parent_head', name: 'Academic Core Fees', is_active: true, linked_heads_count: 2 },
        ],
        feeHeads: [
          {
            id: '1',
            name: 'Tuition Fee',
            head_type: 'fee',
            facility: 'academic',
            sort_order: 1,
            custom_tag: 'CORE_TUITION',
            parent_head_name: 'Academic Core Fees',
            is_active: true,
          },
          {
            id: '2',
            name: 'Late Instalment Fine',
            head_type: 'fine',
            facility: 'academic',
            sort_order: 2,
            custom_tag: 'LATE_FINE',
            is_active: true,
          },
        ],
        bankNames: [{ id: '1', label: 'State Bank of India', is_active: true }],
        paymentModes: [{ id: '1', label: 'Online Payment (Razorpay)', is_active: true }],
        receiptPurposes: [{ id: '1', label: 'Bonafide Certificate Fee', is_active: true }],
        studentTypes: [{ id: '1', label: 'Regular Full-Time', is_active: true }],
        bankAccounts: [
          {
            id: '1',
            account_name: `${collegeLabel} Principal Fee Account`,
            account_no: '309800112233',
            ifsc: 'SBIN0004321',
            is_active: true,
          },
        ],
        numberSeries: [
          { id: '1', purpose: 'fee_receipt', name: 'Academic Fee Receipt Series 2026', prefix: 'ACA-26-', next_number: 5, is_active: true },
        ],
        gatewayConfigs: {
          default_gateway: 'razorpay',
          payu_activation_url: 'https://onboarding.payu.in/merchant/campus-erp-activation',
          gateways: {
            razorpay: { enabled: true, is_default: true, label: 'Razorpay Checkout & Webhooks' },
            payu: { enabled: false, is_default: false, label: 'PayU Payment Gateway' },
            eazypay_icici: { enabled: false, is_default: false, label: 'Eazypay (ICICI Bank)' },
            orange: { enabled: false, is_default: false, label: 'Orange Payment Gateway' },
          },
        },
        emailRecipients: { send_to_students: true, send_to_employees: false },
        screenGrants: [],
        documentTemplates: [
          {
            id: '1',
            kind: 'fee_receipt',
            name: 'Standard V2 Academic & Facility Fee Receipt',
            is_default: true,
            body_html: '<div>Receipt {{receipt_no}}</div>',
          },
        ],
        academicYears: [{ id: '1', label: '2026-27', is_current: true }],
        programs: [{ id: '1', code: 'BTECH-CSE', name: 'B.Tech Computer Science' }],
        departments: [{ id: '1', code: 'CSE', name: 'Computer Science & Engineering' }],
        sections: [{ id: '1', name: 'Division A', program_code: 'BTECH-CSE', term_name: 'Semester 1' }],
        roles: [{ id: '1', code: 'college_admin', name: 'College admin' }],
      }),
    });
  });

  page.route('**/api/v1/fees/structures*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            name: `UG First Year Merit Structure (${collegeLabel})`,
            academic_year_id: '1',
            academic_year_label: '2026-27',
            program_code: 'BTECH-CSE',
            category: 'general',
            currency: 'INR',
            items_count: 2,
            subtotal: '85000.00',
            grand_total: '85000.00',
            assigned_students_count: 10,
            items: [{ id: '1', fee_head_name: 'Tuition Fee', amount: '85000.00' }],
          },
        ],
        total: 1,
      }),
    });
  });

  page.route('**/api/v1/fees/installments/notifications*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ messages: [], app_notifications: [] }),
    });
  });

  page.route('**/api/v1/fees/installments*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            student_id: '1',
            student_name: `Aarav Deshmukh (${collegeLabel})`,
            admission_no: 'ADM-2026-0001',
            facility: 'academic',
            seq: 1,
            fee_head_id: '1',
            fee_head_name: 'Tuition Fee',
            template_name: 'Two-Part Academic Plan',
            due_date_ist: '15/08/2026',
            amount: '42500.00',
            paid_amount: '0.00',
            balance: '42500.00',
            status: 'due',
          },
        ],
        total: 1,
      }),
    });
  });

  page.route('**/api/v1/fees/installment-templates*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            name: 'Two-Part Academic Plan',
            facility: 'academic',
            is_headwise: true,
            assigned_students_count: 5,
            lines: [],
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/fees/fine-rules*', async (route: any) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [] }) });
  });
  page.route('**/api/v1/fees/fines*', async (route: any) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [] }) });
  });

  page.route('**/api/v1/fees/challans*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            challan_no: 'CHL-26-0001',
            student_name: `Aarav Deshmukh (${collegeLabel})`,
            admission_no: 'ADM-2026-0001',
            amount: '20000.00',
            bank_txn_ref: 'SBI-NEFT-778899',
            status: 'verified',
            payment_receipt_no: 'ACA-26-0001',
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/fees/receipts*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            receipt_no: 'ACA-26-0001',
            receipt_datetime_ist: '12/08/2026, 10:30:00',
            student_name: `Aarav Deshmukh (${collegeLabel})`,
            admission_no: 'ADM-2026-0001',
            facility: 'academic',
            mode: 'upi',
            amount: '45000.00',
            is_cancelled: false,
            print_count: 2,
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/fees/general-receipts*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            receipt_no: 'GEN-26-0001',
            received_on_ist: '12/08/2026',
            payer_kind: 'employee',
            payer_name: 'Dr. Meera Krishnan',
            purpose_label: 'Bonafide Certificate Fee',
            amount: '500.00',
            is_active: true,
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/fees/online-transactions*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            provider_order_id: 'order_rzp_demo_001',
            provider_payment_id: 'pay_rzp_demo_001',
            student_name: `Aarav Deshmukh (${collegeLabel})`,
            admission_no: 'ADM-2026-0001',
            amount: '40000.00',
            status: 'paid',
            receipt_no: 'ACA-26-0002',
            checklist: {
              order_created: true,
              signature_verified: true,
              webhook_reconciled: true,
              receipt_generated: true,
            },
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/fees/payment-requests*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            student_name: `Ananya Iyer (${collegeLabel})`,
            admission_no: 'ADM-2026-0002',
            mode: 'neft',
            reference_no: 'UTR99001122',
            paid_on_ist: '13/08/2026',
            amount: '20000.00',
            status: 'submitted',
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/fees/opening-balances*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            student_name: `Aarav Deshmukh (${collegeLabel})`,
            admission_no: 'ADM-2026-0001',
            academic_year_label: '2026-27',
            kind: 'excess',
            amount: '2500.00',
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/fees/category-changes*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            student_name: `Ananya Iyer (${collegeLabel})`,
            admission_no: 'ADM-2026-0002',
            from_structure_name: 'General Merit Structure',
            from_category: 'general',
            to_structure_name: 'Scholarship Category Structure',
            to_category: 'scholarship',
            reason: 'State Scholarship Eligibility',
            applied_at: null,
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/fees/optional-fees*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            fee_head_name: 'Cloud & AI Industry Certification',
            facility: 'other',
            academic_year_label: '2026-27',
            amount: '3500.00',
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/fees/reports/catalog*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        reports: [
          {
            code: 'daily_collection',
            category: 'Daily Collection',
            title: 'Daily Collection Report (V2 & Tally Integration)',
            description: 'Receipt-wise daily collection.',
          },
        ],
        total: 33,
      }),
    });
  });

  page.route('**/api/v1/fees/reports/daily_collection*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        report: { title: 'Daily Collection Report (V2 & Tally Integration)' },
        columns: ['receipt_no', 'student_name', 'mode', 'amount'],
        rows: [{ receipt_no: 'ACA-26-0001', student_name: `Aarav Deshmukh (${collegeLabel})`, mode: 'upi', amount: '45000.00' }],
        total_rows: 1,
        summary: { total_net_collection: '45000.00' },
      }),
    });
  });

  page.route('**/api/v1/fees/student/dashboard*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        fees_hidden_by_config: false,
        acting_as: 'student',
        wards: [{ id: '1', full_name: `Aarav Deshmukh (${collegeLabel})`, admission_no: 'ADM-2026-0001' }],
        general_config: {
          display_fees_in_student_account: true,
          enable_payment_gateway_in_student_account: true,
          enable_neft_dd_in_student_account: true,
          display_excess_fee_in_student_account: true,
          allow_non_installment_student_payment: true,
        },
        academic_years: [{ id: '1', label: '2026-27', is_current: true }],
        student: { id: '1', full_name: `Aarav Deshmukh (${collegeLabel})`, admission_no: 'ADM-2026-0001' },
        totals: {
          total_assigned: '147000.00',
          total_concession: '5000.00',
          total_paid: '45000.00',
          total_balance: '97000.00',
          total_excess_wallet: '2500.00',
          pending_computed_fine: '0.00',
        },
        year_wise_summary: [
          { academic_year_id: '1', academic_year_label: '2026-27', total_amount: '142000.00', paid_amount: '45000.00', balance_amount: '97000.00' },
        ],
        facility_overview: [
          {
            facility: 'academic',
            payment_allowed: true,
            assigned_amount: '80000.00',
            paid_amount: '45000.00',
            balance_amount: '35000.00',
            installments: [
              {
                id: '1',
                seq: 1,
                facility: 'academic',
                fee_head_name: 'Tuition Fee',
                due_date_ist: '15/08/2026',
                amount: '35000.00',
                paid_amount: '0.00',
                balance: '35000.00',
                status: 'due',
              },
            ],
          },
          {
            facility: 'transport',
            payment_allowed: true,
            assigned_amount: '14000.00',
            paid_amount: '0.00',
            balance_amount: '14000.00',
            installments: [],
          },
          {
            facility: 'hostel',
            payment_allowed: true,
            assigned_amount: '48000.00',
            paid_amount: '0.00',
            balance_amount: '48000.00',
            installments: [],
          },
        ],
        headwise_installments: [
          {
            id: '1',
            seq: 1,
            facility: 'academic',
            fee_head_name: 'Tuition Fee',
            due_date_ist: '15/08/2026',
            balance: '35000.00',
            status: 'due',
          },
        ],
        invoices: [
          {
            id: '1',
            invoice_no: 'INV-2026-001',
            academic_year_label: '2026-27',
            balance: '35000.00',
            lines: [
              { id: '1', fee_head_name: 'Tuition Fee', facility: 'academic', net_payable: '80000.00', paid_amount: '45000.00', balance: '35000.00' },
            ],
          },
        ],
        receipts: [
          { id: '1', receipt_no: 'ACA-26-0001', receipt_date_ist: '12/08/2026', receipt_datetime_ist: '12/08/2026, 10:30:00', mode: 'upi', amount: '45000.00' },
        ],
        optional_fee_offers: [
          { id: '1', fee_head_name: 'Cloud & AI Industry Certification', facility: 'other', academic_year_label: '2026-27', amount: '3500.00' },
        ],
        transaction_logs: [
          { id: '1', provider_order_id: 'order_rzp_demo_001', created_at_ist: '12/08/2026, 10:28:00', amount: '45000.00', status: 'paid', receipt_no: 'ACA-26-0001' },
        ],
        payment_requests: [],
      }),
    });
  });
}

const ADMIN_TABS: Array<{ label: string; expectedText: string }> = [
  { label: 'Dashboard', expectedText: 'Fees & Online Payment Overview' },
  { label: 'Quick Collect', expectedText: 'Quick Collect — Search Student' },
  { label: 'Fee Structure', expectedText: 'Add & Import Fee Structures' },
  { label: 'Fees Instalment', expectedText: 'Instalment Fine Rules & Date-Range Fine' },
  { label: 'Headwise Instalment', expectedText: 'Head-wise Instalment Templates & Bulk Assignment' },
  { label: 'Challan', expectedText: 'Bank Fee Challans & Bulk Sheet Import' },
  { label: 'Fee Receipt', expectedText: 'Bulk Print (Student Copy)' },
  { label: 'General Receipt', expectedText: 'General Receipts (Student, Employee & External)' },
  { label: 'Online Transaction Logs', expectedText: 'Reconciliation Checklist' },
  { label: 'Payment Request', expectedText: 'NEFT / RTGS / DD / Cheque Payment Requests' },
  { label: 'Opening Balance', expectedText: 'Student Opening Balance (Due & Excess)' },
  { label: 'Payment Category Change', expectedText: 'Migrate Assigned Fee Heads' },
  { label: 'Reports', expectedText: 'Customize Columns:' },
  { label: 'Settings', expectedText: 'Manage Fee, Fine, Concession & Scholarship Heads' },
];

test.describe('Prompt 15: Fees and Online Payment Playwright Smoke Suite', () => {
  test('1. Autonomous College — Opens all 14 unified Admin Fees tabs and Student Web Fees portal', async ({ page }) => {
    await page.context().addCookies([
      { name: 'campus_session', value: 'demo-auto-session', domain: 'localhost', path: '/' },
    ]);
    attachFeesMocks(page, 'Autonomous');

    await page.goto('/fees');
    await expect(page.locator('h1')).toContainText('Fees and online payment');

    const nav = page.getByLabel('Fees module sections');
    for (const tab of ADMIN_TABS) {
      await nav.getByRole('button', { name: tab.label, exact: true }).click();
      await expect(page.getByText(tab.expectedText).first()).toBeVisible();
    }

    // Verify Student Web Fees portal (/student-fees)
    await page.goto('/student-fees');
    await expect(page.locator('h1')).toContainText('Student Fees & Online Payment');
    await expect(page.getByText('Pending Fees Overview by Academic Year')).toBeVisible();

    const studentNav = page.getByLabel('Student fee sections');
    await studentNav.getByRole('button', { name: 'Head-wise Instalments' }).click();
    await expect(page.getByText('Head-wise Instalment Payment & Fine Preview')).toBeVisible();

    await studentNav.getByRole('button', { name: 'Optional Fees' }).click();
    await expect(page.getByText('Cloud & AI Industry Certification')).toBeVisible();

    await studentNav.getByRole('button', { name: 'Receipts' }).click();
    await expect(page.getByText('ACA-26-0001')).toBeVisible();

    await studentNav.getByRole('button', { name: 'Transaction History' }).click();
    await expect(page.getByText('order_rzp_demo_001')).toBeVisible();

    await studentNav.getByRole('button', { name: 'Fees Statement' }).click();
    await expect(page.getByRole('button', { name: 'Print Fees Statement PDF' })).toBeVisible();
  });

  test('2. Affiliated College & 360px Mobile Viewport — Opens Admin Fees and Student & Parent App Fees cleanly', async ({
    page,
  }) => {
    await page.context().addCookies([
      { name: 'campus_session', value: 'demo-aff-session', domain: 'localhost', path: '/' },
    ]);
    attachFeesMocks(page, 'Affiliated');

    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/fees');
    await expect(page.locator('h1')).toContainText('Fees and online payment');

    // Open 360px phone-friendly Student & Parent Mobile App Fees view
    await page.goto('/student-app-fees');
    await expect(page.getByText('Campus ERP Student App')).toBeVisible();
    await expect(page.getByText('Aarav Deshmukh (Affiliated)')).toBeVisible();
    await expect(page.getByText('academic Fees')).toBeVisible();
    await expect(page.getByText('transport Fees')).toBeVisible();
    await expect(page.getByText('hostel Fees')).toBeVisible();

    // Switch to Parent App view
    await page.getByRole('button', { name: 'Parent', exact: true }).click();
    await expect(page.getByText('Campus ERP Parent App (Android & iOS)')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Download Statement' })).toBeVisible();
  });
});
