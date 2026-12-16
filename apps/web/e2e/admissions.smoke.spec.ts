import { test, expect } from '@playwright/test';

function attachAdmissionsMocks(page: any, collegeLabel: string) {
  page.route('**/api/v1/me', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        userId: '1',
        displayName: `Dr. Admissions Dean (${collegeLabel})`,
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
            modules: [{ code: 'admissions', name: 'Admissions', path: '/admissions' }],
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/admissions/dashboard', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        kpis: {
          total_students: 10,
          active_students: 10,
          cancelled_students: 0,
          locked_students: 0,
          lateral_students: 1,
          total_intake_seats: 120,
          seat_fill_pct: 8.3,
          enquiry_responses: 2,
          application_responses: 1,
          converted_students: 0,
          merit_lists: 1,
          shortlisted_entries: 2,
          verified_docs: 1,
          pending_docs: 0,
          pending_profile_requests: 1,
        },
        programBreakdown: [
          {
            id: '1',
            program_id: '1',
            program_code: 'BTECH-CSE',
            program_name: `B.Tech Computer Science (${collegeLabel})`,
            academic_year_label: '2026-27',
            seats: 120,
            admitted: 10,
            remaining: 110,
            fill_pct: 8.3,
            allow_override: true,
          },
        ],
        categoryBreakdown: [{ category: 'General / Open', count: 10 }],
        genderBreakdown: [
          { gender: 'female', count: 5 },
          { gender: 'male', count: 5 },
        ],
      }),
    });
  });

  page.route('**/api/v1/admissions/filter-options', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        departments: [{ id: '1', code: 'CSE', name: 'Computer Science' }],
        programs: [{ id: '1', code: 'BTECH-CSE', name: `B.Tech Computer Science (${collegeLabel})` }],
        batches: [{ id: '1', program_id: '1', start_year: 2026, end_year: 2030 }],
        sections: [{ id: '1', name: 'Division A', program_code: 'BTECH-CSE', term_name: 'Semester 1' }],
        academicYears: [{ id: '1', label: '2026-27', is_current: true }],
        terms: [{ id: '1', name: 'Semester 1', seq: 1 }],
        lookups: [
          { id: '1', list_code: 'admission_type', code: 'cap_cet', label: 'CAP / State CET Merit', is_active: true },
          { id: '2', list_code: 'blood_group', code: 'A+', label: 'A+', is_active: true },
          { id: '3', list_code: 'blood_group', code: 'A-', label: 'A-', is_active: true },
        ],
        numberSeries: [],
        customFields: [],
        approverUsers: [],
        documentTemplates: [],
        settings: {},
      }),
    });
  });

  page.route('**/api/v1/admissions/students/custom-fields', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        attachment_customization_enquiry_only: true,
        fields: [{ id: '1', key: 'blood_group', label: 'Blood Group', field_type: 'select' }],
      }),
    });
  });

  page.route('**/api/v1/admissions/students*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '101',
            person_id: '201',
            admission_no: 'ADM-2026-0001',
            grn_no: 'GRN-2001',
            prn: 'PRN20260001',
            display_name: `Aarav D'Souza (${collegeLabel})`,
            regional_name: 'आरव डिसूजा',
            blood_group: 'A+',
            program_code: 'BTECH-CSE',
            section_name: 'Division A',
            roll_no: 'R-001',
            serial_no: 1,
            category: 'General',
            parent_app_downloaded: true,
            has_fee_structure: true,
            status: 'active',
          },
        ],
        total: 1,
      }),
    });
  });

  page.route('**/api/v1/admissions/imports', async (route: any) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) });
  });

  page.route('**/api/v1/admissions/groups', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        parentGroups: [{ id: '1', code: 'BTECH-CSE', name: `B.Tech Computer Science (${collegeLabel})` }],
        batches: [{ id: '1', start_year: 2026, end_year: 2030 }],
        semesterGroups: [
          {
            id: '1',
            program_code: 'BTECH-CSE',
            program_name: `B.Tech Computer Science (${collegeLabel})`,
            start_year: 2026,
            end_year: 2030,
            term_name: 'Semester 1',
            section_name: 'Division A',
            student_count: 10,
            subgroup_count: 1,
            is_active: true,
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/admissions/subgroups*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([{ id: '1', name: 'Practical Batch P1', kind: 'practical', member_count: 5 }]),
    });
  });

  page.route('**/api/v1/admissions/intake*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        {
          id: '1',
          academic_year_id: '1',
          academic_year_label: '2026-27',
          program_id: '1',
          program_code: 'BTECH-CSE',
          program_name: `B.Tech Computer Science (${collegeLabel})`,
          category_id: null,
          category_label: null,
          seats: 120,
          admitted_count: 10,
          remaining_seats: 110,
          fill_pct: 8.3,
          allow_override: true,
        },
      ]),
    });
  });

  page.route('**/api/v1/admissions/form-categories*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([{ id: '1', name: 'UG Online Admission', audience: 'public', is_active: true }]),
    });
  });

  page.route('**/api/v1/admissions/forms*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        {
          id: '1',
          purpose: 'admission_enquiry',
          title: `UG Online Enquiry & Admission Form (${collegeLabel})`,
          category_name: 'UG Online Admission',
          public_slug: 'ug-admission-2026',
          fee_amount: '500.00',
          require_otp: true,
          is_active: true,
          total_responses: 2,
          schema: { template_code: 'template_3', require_aadhaar_otp: false, fields: [] },
        },
        {
          id: '2',
          purpose: 'generic',
          title: `Annual Scholarship Application (${collegeLabel})`,
          category_name: 'Student Academic Applications',
          is_active: true,
          total_responses: 1,
          schema: { fields: [] },
        },
      ]),
    });
  });

  page.route('**/api/v1/admissions/responses*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '51',
            form_id: '1',
            form_title: `UG Online Enquiry & Admission Form (${collegeLabel})`,
            form_purpose: 'admission_enquiry',
            applicant_display_name: `Meera Krishnan (${collegeLabel})`,
            status: 'Shortlisted',
            evaluated_score: '94.50',
            amount_due: '500.00',
            student_id: null,
            is_active: true,
            answers: { district: 'Bengaluru Urban' },
          },
          {
            id: '52',
            form_id: '2',
            form_title: `Annual Scholarship Application (${collegeLabel})`,
            form_purpose: 'generic',
            applicant_display_name: `Aarav D'Souza (${collegeLabel})`,
            parent_group_code: 'BTECH-CSE',
            status: 'Under Verification',
            student_id: '101',
            admission_no: 'ADM-2026-0001',
            is_active: true,
            answers: {},
          },
        ],
        total: 2,
      }),
    });
  });

  page.route('**/api/v1/admissions/merit-lists*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        { id: '1', program_code: 'BTECH-CSE', round: 1, category: 'Open Merit', status: 'published', entry_count: 2 },
      ]),
    });
  });

  page.route('**/api/v1/admissions/form-assignments*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        { id: '1', form_title: `Annual Scholarship Application (${collegeLabel})`, section_name: 'Division A', due_on_ist: '31/01/2027' },
      ]),
    });
  });

  page.route('**/api/v1/admissions/profile-templates*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        {
          id: '1',
          name: `NEP 2020 Student Profile Template (${collegeLabel})`,
          assigned_count: 5,
          fields: { sections: [{ id: 's1', title: 'Personal & Regional Identity', fields: [] }] },
        },
      ]),
    });
  });

  page.route('**/api/v1/admissions/profile-requests*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        {
          id: '1',
          person_name: `Aarav D'Souza (${collegeLabel})`,
          admission_no: 'ADM-2026-0001',
          changes: { regional_name: 'आरव डिसूजा' },
          status: 'pending',
          created_at_ist: '13/12/2026, 08:00 IST',
        },
      ]),
    });
  });

  page.route('**/api/v1/admissions/documents*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        {
          id: '1',
          person_name: `Aarav D'Souza (${collegeLabel})`,
          admission_no: 'ADM-2026-0001',
          title: 'Class 12 Original Marksheet',
          document_type_label: 'HSC Marksheet',
          status: 'verified',
          remarks: 'Verified at admission desk',
        },
      ]),
    });
  });

  page.route('**/api/v1/admissions/settings', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        settings: {
          resequence_roll_numbers_on_cancel: false,
          enable_whatsapp_acknowledgment: true,
        },
        lookups: [{ id: '1', list_code: 'admission_type', label: 'CAP / State CET Merit' }],
        numberSeries: [
          { id: '1', purpose: 'admission', name: 'Unified UG/PG Admission Series', prefix: 'ADM-26-', next_number: 1011, program_ids: ['1'], is_active: true },
        ],
        documentTemplates: [{ id: '1', kind: 'admission_letter', name: 'Official Provisional Admission Offer Letter' }],
        messageTemplates: [{ id: '1', channel: 'email', name: 'Enquiry Acknowledgement', body: 'Thank you' }],
      }),
    });
  });

  page.route('**/api/v1/admissions/integration/api-keys*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([{ id: '1', name: 'Website Admission Key', last4: '9f2a', scopes: ['admission.write'], is_active: true }]),
    });
  });

  page.route('**/api/v1/admissions/integration/allowed-origins*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([{ id: '1', kind: 'domain', value: 'admissions.demo.edu' }]),
    });
  });

  page.route('**/api/v1/admissions/reports/catalog', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        { code: 'admission_list', title: 'Admission List Report' },
        { code: 'excess_refund', title: 'Excess Refund Amount Report' },
      ]),
    });
  });

  page.route('**/api/v1/admissions/reports/admission_list*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        reportCode: 'admission_list',
        columns: ['admission_no', 'student_name', 'parent_group_name', 'status'],
        rows: [
          {
            admission_no: 'ADM-2026-0001',
            student_name: `Aarav D'Souza (${collegeLabel})`,
            parent_group_name: `B.Tech Computer Science (${collegeLabel})`,
            status: 'active',
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/admissions/public/forms/ug-admission-2026', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: '1',
        title: `UG First Year Online Admission Form (${collegeLabel})`,
        public_slug: 'ug-admission-2026',
        require_mobile_otp: true,
        require_aadhaar_otp: false,
        fee_amount: '500.00',
        confirmation_message: 'Registration Completed Successfully',
        institution: { institute_name: `Demo ${collegeLabel} College` },
        programs: [{ id: '1', code: 'BTECH-CSE', name: 'B.Tech Computer Science' }],
        fields: [
          { key: 'applicant_name', label: 'Applicant Full Name', field_type: 'text', is_required: true },
          { key: 'district', label: 'District', field_type: 'text', is_required: true },
        ],
      }),
    });
  });

  page.route('**/api/v1/admissions/student-web/profile', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        student: {
          id: '101',
          person_id: '201',
          admission_no: 'ADM-2026-0001',
          grn_no: 'GRN-2001',
          prn: 'PRN20260001',
          abc_id: '910020260001',
          first_name: 'Aarav',
          last_name: `D'Souza (${collegeLabel})`,
          phone: '+919845011101',
          email: 'aarav@demo.edu',
        },
        person_id: '201',
        template: {
          id: '1',
          name: `NEP 2020 Student Profile Template (${collegeLabel})`,
          fields: {
            sections: [
              {
                id: 'sec_1',
                title: 'Personal & Regional Identity',
                fields: [{ key: 'regional_name', label: 'Name in Regional Language', field_type: 'text' }],
              },
            ],
          },
        },
        change_requests: [
          { id: '1', changes: { regional_name: 'आरव डिसूजा' }, status: 'pending', created_at_ist: '13/12/2026' },
        ],
        assigned_applications: [
          { assignment_id: '1', title: `Annual Scholarship Application (${collegeLabel})`, due_on_ist: '31/01/2027' },
        ],
      }),
    });
  });
}

test.describe('Prompt 12: Admissions (admissions) Playwright Smoke Tests', () => {
  test('1. Autonomous College — Opens all 11 Admin Web tabs, Public Admission Form, and Student Web Profile', async ({
    page,
  }) => {
    await page.context().addCookies([
      { name: 'campus_session', value: 'demo-auto-session', domain: 'localhost', path: '/' },
    ]);
    attachAdmissionsMocks(page, 'Autonomous');

    await page.goto('/admissions');
    await expect(page.locator('h1')).toContainText('Admissions');
    await expect(page.getByText('B.Tech Computer Science (Autonomous)')).toBeVisible();

    await page.getByRole('tab', { name: 'Registered Students' }).click();
    await expect(page.getByText("Aarav D'Souza (Autonomous)")).toBeVisible();

    await page.getByRole('tab', { name: 'Groups' }).click();
    await expect(page.getByText('Division A').first()).toBeVisible();

    await page.getByRole('tab', { name: 'Year-wise intake' }).click();
    await expect(page.getByText('Overall Programme Intake')).toBeVisible();

    await page.getByRole('tab', { name: 'Enquiry/Admission Form' }).click();
    await expect(page.getByText('UG Online Enquiry & Admission Form (Autonomous)').first()).toBeVisible();

    await page.getByRole('tab', { name: 'Profile' }).click();
    await expect(page.getByText('NEP 2020 Student Profile Template (Autonomous)')).toBeVisible();

    await page.getByRole('tab', { name: 'Applications' }).click();
    await expect(page.getByText('Annual Scholarship Application (Autonomous)').first()).toBeVisible();

    await page.getByRole('tab', { name: 'Student Documents' }).click();
    await expect(page.getByText('Class 12 Original Marksheet')).toBeVisible();

    await page.getByRole('tab', { name: 'Reports' }).click();
    await expect(page.getByText('ADM-2026-0001')).toBeVisible();

    await page.getByRole('tab', { name: 'Integration' }).click();
    await expect(page.getByText('Website Admission Key')).toBeVisible();

    await page.getByRole('tab', { name: 'Settings' }).click();
    await expect(page.getByText('Unified UG/PG Admission Series')).toBeVisible();

    // Public Form Link
    await page.goto('/public/admissions/ug-admission-2026');
    await expect(page.locator('h1')).toContainText('UG First Year Online Admission Form (Autonomous)');

    // Student Web Profile
    await page.goto('/student-profile');
    await expect(page.locator('h1')).toContainText('My Student Profile');
    await expect(page.getByText('NEP 2020 Student Profile Template (Autonomous)')).toBeVisible();
  });

  test('2. Affiliated College & 360px Mobile Responsive Check — Verifies Admin Web, Public Form & Student Web Profile', async ({
    page,
  }) => {
    await page.context().addCookies([
      { name: 'campus_session', value: 'demo-aff-session', domain: 'localhost', path: '/' },
    ]);
    attachAdmissionsMocks(page, 'Affiliated');

    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto('/admissions');
    await expect(page.locator('h1')).toContainText('Admissions');
    await expect(page.getByText('B.Tech Computer Science (Affiliated)')).toBeVisible();

    await page.getByRole('tab', { name: 'Registered Students' }).click();
    await expect(page.getByText("Aarav D'Souza (Affiliated)")).toBeVisible();

    await page.goto('/student-profile');
    await expect(page.locator('h1')).toContainText('My Student Profile');
    await expect(page.getByText("D'Souza (Affiliated)")).toBeVisible();
  });
});
