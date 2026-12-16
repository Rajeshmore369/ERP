import { test, expect } from '@playwright/test';

function attachEmployeeRegistrationMocks(page: any, collegeLabel: string, codePrefix: string) {
  page.route('**/api/v1/me', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        userId: '1',
        displayName: `Dr. Principal (${collegeLabel})`,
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
            suite: 'platform',
            label: 'Core & Setup',
            modules: [{ code: 'employee_registration', name: 'Employee records', path: '/employee-registration' }],
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/employee-registration/dashboard', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        metrics: {
          total_employees: 5,
          active_employees: 5,
          relieved_employees: 0,
          teaching_count: 2,
          non_teaching_count: 1,
          technical_count: 1,
          supporting_count: 1,
          key_persons_count: 2,
          locked_accounts_count: 0,
          linked_institutes_count: 1,
        },
        departmentBreakdown: [
          {
            department_id: '1',
            department_code: 'CSE',
            department_name: 'Computer Science & Engineering',
            employee_count: 3,
            teaching_count: 2,
            non_academic_count: 1,
          },
        ],
        pendingQueues: {
          pendingForm16Requests: 1,
          pendingPolicyApprovals: 1,
          pendingRecruitmentRequests: 1,
          pendingBudgetRequests: 1,
        },
        recentEmployees: [],
        accessibleSections: {
          canManageEmployees: true,
          canConfigureSettings: true,
          canApprovePolicies: true,
          canApproveRecruitment: true,
          canApproveBudgets: true,
          canViewSelfService: true,
        },
      }),
    });
  });

  page.route('**/api/v1/employee-registration/organogram', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        totalActive: 2,
        keyPersonsCount: 2,
        roots: [
          {
            id: '1',
            employee_code: `${codePrefix}-0001`,
            full_name: `Dr. Aarav Sharma (${collegeLabel})`,
            designation: 'Principal & Professor',
            staff_type: 'teaching',
            department_name: 'Computer Science & Engineering',
            is_key_person: true,
            children: [
              {
                id: '2',
                employee_code: `${codePrefix}-0002`,
                full_name: 'Prof. Nandini Kulkarni',
                designation: 'Head of Department',
                staff_type: 'teaching',
                department_name: 'Computer Science & Engineering',
                is_key_person: true,
                children: [],
              },
            ],
          },
        ],
        flatNodes: [],
      }),
    });
  });

  page.route('**/api/v1/employee-registration/settings', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        designations: [{ id: '1', list_code: 'designation', label: 'Professor', meta: {} }],
        salutations: [{ id: '2', list_code: 'salutation', label: 'Dr.', meta: {} }],
        employeeRoles: [
          { id: '3', list_code: 'employee_role', label: 'Principal', meta: { is_key_person_role: true } },
        ],
        appointmentTypes: [{ id: '4', list_code: 'appointment_type', label: 'Regular', meta: {} }],
        departments: [{ id: '1', code: 'CSE', name: 'Computer Science & Engineering', active_employees_count: 3 }],
        customFields: [{ id: '1', key: 'specialization', label: 'Research Specialization', field_type: 'text' }],
        onboardingTemplates: [
          {
            id: '1',
            kind: 'onboarding',
            name: 'Standard Teaching Faculty On-Boarding Template',
            items: { is_active: true, section_count: 2 },
          },
        ],
        offboardingTemplates: [
          {
            id: '2',
            kind: 'offboarding',
            name: 'Standard Staff Relieving Off-Boarding Template',
            items: { is_active: true, section_count: 2 },
          },
        ],
        academicYears: [{ id: '1', code: '2026-27', label: '2026-27', is_current: true }],
      }),
    });
  });

  page.route('**/api/v1/employee-registration/sister-institutions', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([{ id: '2', code: 'demo_aff', name: 'Demo Affiliated Arts & Science College' }]),
    });
  });

  page.route('**/api/v1/employee-registration/online-registration/link', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        enabled: true,
        token: 'tok_demo_123',
        registrationUrl: 'http://demo-auto.localhost/online-faculty-registration?token=tok_demo_123',
      }),
    });
  });

  page.route('**/api/v1/employee-registration/employees*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            person_id: '1',
            employee_code: `${codePrefix}-0001`,
            first_name: 'Aarav',
            last_name: 'Sharma',
            full_name: 'Dr. Aarav Sharma',
            email: 'admin@demo.edu',
            staff_type: 'teaching',
            designation: 'Principal & Professor',
            department_name: 'Computer Science & Engineering',
            is_key_person: true,
            is_locked: false,
            address: { district: 'Bengaluru Urban', taluka: 'Bengaluru North', city: 'Bengaluru' },
          },
          {
            id: '2',
            person_id: '2',
            employee_code: `${codePrefix}-0002`,
            first_name: 'Suresh',
            last_name: 'Patil',
            full_name: 'Mr. Suresh Patil',
            email: 'suresh@demo.edu',
            staff_type: 'technical',
            designation: 'Laboratory Instructor',
            department_name: null,
            is_key_person: false,
            is_locked: false,
            address: { district: 'Mysuru', taluka: 'Mysuru', city: 'Saraswathipuram' },
          },
        ],
        total: 2,
        page: 1,
        limit: 20,
        totalPages: 1,
      }),
    });
  });

  page.route('**/api/v1/employee-registration/lifecycle-tasks*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            employee_name: 'Prof. Nandini Kulkarni',
            item_key: 'verify_degrees',
            checklist_kind: 'onboarding',
            checklist_name: 'Standard Teaching Faculty On-Boarding Template',
            is_done: true,
          },
        ],
        total: 1,
      }),
    });
  });

  page.route('**/api/v1/employee-registration/document-requests*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            employee_code: `${codePrefix}-0002`,
            employee_name: 'Prof. Nandini Kulkarni',
            doc_type: 'form16',
            financial_year: '2025-26',
            status: 'uploaded',
            file_name: 'Form16_2025_26.pdf',
          },
        ],
        total: 1,
      }),
    });
  });

  page.route('**/api/v1/employee-registration/hr-policies*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            title: 'Faculty Code of Academic Ethics & Research Integrity',
            version: 1,
            effective_from_ist: '01/06/2026',
            status: 'approved',
            acknowledgement_count: 3,
            total_active_employees: 5,
            acknowledged_by_me: true,
          },
        ],
        total: 1,
      }),
    });
  });

  page.route('**/api/v1/employee-registration/incident-reports*', async (route: any) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [], total: 0 }) });
  });
  page.route('**/api/v1/employee-registration/disciplinary-cases*', async (route: any) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [], total: 0 }) });
  });
  page.route('**/api/v1/employee-registration/health-checkups*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [{ id: '1', person_name: 'Prof. Nandini Kulkarni', checked_on_ist: '01/07/2026', fitness: 'fit', findings: 'Fit for academic duties' }],
        total: 1,
      }),
    });
  });

  page.route('**/api/v1/employee-registration/recruitment-requests*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            kind: 'staff_requisition',
            positions: 1,
            department_name: 'Computer Science & Engineering',
            qualification: 'Diploma / B.E. Electronics Lab Technician',
            status: 'approved',
          },
        ],
        total: 1,
      }),
    });
  });

  page.route('**/api/v1/employee-registration/budget-requests*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        totals: { total_requested: '450000.00', total_approved: '400000.00', total_utilised: '125000.00' },
        data: [
          {
            id: '1',
            title: 'GPU Compute Server & AI Lab Upgrade',
            head: 'equipment',
            amount_requested: '450000.00',
            amount_approved: '400000.00',
            amount_utilised: '125000.00',
            balance_available: '275000.00',
            department_name: 'Computer Science & Engineering',
            academic_year_code: '2026-27',
            status: 'partially_approved',
            created_at_ist: '07/12/2026',
          },
        ],
        total: 1,
      }),
    });
  });

  page.route('**/api/v1/employee-registration/reports/location*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        total: 1,
        filterOptions: {
          districts: ['Bengaluru Urban', 'Mysuru'],
          talukas: ['Bengaluru North', 'Mysuru'],
          cities: ['Bengaluru', 'Saraswathipuram'],
        },
        breakdown: {},
        rows: [
          {
            id: '1',
            employee_code: `${codePrefix}-0001`,
            full_name: 'Dr. Aarav Sharma',
            designation: 'Principal',
            district: 'Bengaluru Urban',
            taluka: 'Bengaluru North',
            city: 'Bengaluru',
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/employee-registration/reports/joined-relieved*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        summary: { joinedCount: 5, relievedCount: 0, activeRetainedCount: 5 },
        rows: [],
      }),
    });
  });

  page.route('**/api/v1/employee-registration/activity-logs*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '10',
            actor_name: 'Dr. Aarav Sharma',
            actor_category: 'employee',
            action: 'POST',
            entity: 'employee-registration.employees',
            at_ist: '07/12/2026',
          },
        ],
        total: 1,
      }),
    });
  });

  page.route('**/api/v1/employee-registration/templates/print', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: '1',
        name: 'Employee Activity Logs & Directory Report',
        layout: { header_html: '<header>Establishment & HR</header>' },
      }),
    });
  });

  page.route('**/api/v1/employee-registration/self-service/overview', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        employee: {
          employee_id: '2',
          employee_code: `${codePrefix}-0002`,
          full_name: `Prof. Nandini Kulkarni (${collegeLabel})`,
          designation: 'Head of Department',
          staff_type: 'teaching',
          department_name: 'Computer Science & Engineering',
          email: 'hod@demo.edu',
          joined_on_ist: '01/06/2022',
          address: { district: 'Bengaluru Urban', city: 'Jayanagar' },
        },
        documentRequests: [
          {
            id: '1',
            doc_type: 'form16',
            financial_year: '2025-26',
            status: 'uploaded',
            file_name: 'Form16_2025_26.pdf',
            created_at_ist: '07/12/2026',
          },
        ],
        uploadedDocuments: [
          {
            id: '1',
            title: 'Ph.D Degree Certificate',
            file_name: 'phd_certificate.pdf',
            status: 'verified',
            created_at_ist: '07/12/2026',
          },
        ],
        policies: [
          {
            id: '1',
            title: 'Faculty Code of Academic Ethics & Research Integrity',
            version: 1,
            effective_from_ist: '01/06/2026',
            is_acknowledged: true,
          },
        ],
        lifecycleTasks: [
          {
            id: '1',
            item_key: 'verify_degrees',
            checklist_name: 'Standard Teaching Faculty On-Boarding Template',
            is_done: true,
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/employee-registration/self-service/budget-requests', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        totals: { total_requested: '450000.00', total_approved: '400000.00', total_utilised: '125000.00' },
        data: [
          {
            id: '1',
            title: 'GPU Compute Server & AI Lab Upgrade',
            head: 'equipment',
            amount_requested: '450000.00',
            amount_approved: '400000.00',
            amount_utilised: '125000.00',
            balance_available: '275000.00',
            department_name: 'Computer Science & Engineering',
            academic_year_code: '2026-27',
            status: 'partially_approved',
            created_at_ist: '07/12/2026',
          },
        ],
        total: 1,
      }),
    });
  });
}

test.describe('Prompt 07: Employee Records (Admin & Staff Self-Service) Smoke Tests', () => {
  test('1. Autonomous College — Admin Employee Records opens dashboard, organogram, directory, settings, governance, requisitions & reports', async ({
    page,
  }) => {
    await page.setExtraHTTPHeaders({ 'x-tenant-domain': 'demo-auto.localhost' });
    attachEmployeeRegistrationMocks(page, 'Autonomous', 'EMP-DAIT');

    await page.goto('/employee-registration');
    await expect(page.locator('h1')).toContainText('Employee Records');
    await expect(page.getByTestId('employee-organogram-card')).toContainText('Dr. Aarav Sharma (Autonomous)');

    await page.getByRole('tab', { name: 'Employees & Activity' }).click();
    await expect(page.getByTestId('employee-directory-section')).toContainText('Online Faculty Registration Link');
    await expect(page.getByTestId('employee-directory-section')).toContainText('Mr. Suresh Patil');

    await page.getByRole('tab', { name: 'On/Off-Boarding & Form 16' }).click();
    await expect(page.getByTestId('employee-lifecycle-form16-section')).toContainText('Form16_2025_26.pdf');

    await page.getByRole('tab', { name: 'Settings & Templates' }).click();
    await expect(page.getByTestId('employee-settings-section')).toContainText('On-Boarding & Off-Boarding Templates');

    await page.getByRole('tab', { name: 'Policies, Complaints & Health' }).click();
    await expect(page.getByTestId('employee-governance-section')).toContainText(
      'Faculty Code of Academic Ethics & Research Integrity'
    );

    await page.getByRole('tab', { name: 'Recruitment & Budgets' }).click();
    await expect(page.getByTestId('employee-requisitions-budgets-section')).toContainText(
      'GPU Compute Server & AI Lab Upgrade'
    );

    await page.getByRole('tab', { name: 'Reports & Activity Logs' }).click();
    await expect(page.getByTestId('employee-reports-logs-section')).toContainText(
      'Registered Employee Location Report'
    );
  });

  test('2. Affiliated College — Admin Employee Records renders cleanly', async ({ page }) => {
    await page.setExtraHTTPHeaders({ 'x-tenant-domain': 'demo-aff.localhost' });
    attachEmployeeRegistrationMocks(page, 'Affiliated', 'EMP-DAASC');

    await page.goto('/employee-registration');
    await expect(page.locator('h1')).toContainText('Employee Records');
    await expect(page.getByTestId('employee-organogram-card')).toContainText('Dr. Aarav Sharma (Affiliated)');
  });

  test('3. Staff Self-Service Web — Employee Self-Service Portal & Budget Requests user views work for Autonomous & Affiliated colleges (including 360px mobile width)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });

    // Autonomous College Staff ESS & Budget Requests
    await page.setExtraHTTPHeaders({ 'x-tenant-domain': 'demo-auto.localhost' });
    attachEmployeeRegistrationMocks(page, 'Autonomous', 'EMP-DAIT');

    await page.goto('/employee-self-service');
    await expect(page.locator('h1')).toContainText('Employee Self-Service Portal');
    await expect(page.getByTestId('ess-employee-profile-card')).toContainText('Prof. Nandini Kulkarni (Autonomous)');
    await expect(page.getByTestId('ess-form16-card')).toContainText('FORM16');

    await page.goto('/budget-requests');
    await expect(page.locator('h1')).toContainText('Budget Requests');
    await expect(page.getByTestId('staff-budget-totals')).toContainText('₹450000.00');

    // Affiliated College Staff ESS
    await page.setExtraHTTPHeaders({ 'x-tenant-domain': 'demo-aff.localhost' });
    attachEmployeeRegistrationMocks(page, 'Affiliated', 'EMP-DAASC');
    await page.goto('/employee-self-service');
    await expect(page.getByTestId('ess-employee-profile-card')).toContainText('Prof. Nandini Kulkarni (Affiliated)');
  });
});
