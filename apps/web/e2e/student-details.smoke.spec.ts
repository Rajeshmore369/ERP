import { test, expect } from '@playwright/test';

function attachStudentDetailsMocks(page: any, collegeLabel: string, admPrefix: string) {
  const avatarDataUrl =
    'data:image/svg+xml;utf8,' +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="#23362F"/><text x="100" y="110" text-anchor="middle" fill="#FFFFFF" font-size="36">AD</text></svg>`
    );

  page.route('**/api/v1/me', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        userId: '1',
        displayName: `Dr. Faculty (${collegeLabel})`,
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
            modules: [{ code: 'student_details', name: 'Student details', path: '/student-details' }],
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/student-details/overview', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        scope: {
          mode: 'all',
          isAdmin: true,
          isFaculty: false,
          hasWiderGrant: true,
          scopeLabel: `My Taught & Mentored Sections (${collegeLabel})`,
          allowedSectionCount: 2,
          mentoredStudentCount: 4,
          policy: {
            allowProfileEdit: true,
            allowDocumentDownload: true,
            lockDefaultersLogin: false,
            allowParentAccess: true,
            maskSensitiveFields: false,
            showFeeInformationToFaculty: true,
          },
        },
        metrics: {
          total_students: 10,
          active_students: 10,
          male_count: 5,
          female_count: 5,
          other_gender_count: 0,
          differently_abled_count: 0,
          lateral_entry_count: 0,
          locked_logins_count: 1,
          active_subgroups_count: 2,
          diary_entries_count: 2,
          communications_count: 4,
        },
        categoryBreakdown: [{ category: 'GENERAL', student_count: 7 }],
        departmentBreakdown: [
          {
            department_id: '1',
            department_code: 'CSE',
            department_name: `Computer Science (${collegeLabel})`,
            program_count: 2,
            section_count: 2,
            student_count: 10,
            active_subgroup_count: 2,
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/student-details/faculty-app/overview', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        scope: { mode: 'faculty_scoped', scopeLabel: 'My Taught & Mentored Sections Only' },
        metrics: {
          total_students: 7,
          active_students: 7,
          active_subgroups_count: 2,
          diary_entries_count: 2,
        },
        sections: [{ id: '1', name: 'Division A', program_code: 'BTECH-CSE' }],
        subgroups: [{ id: '1', name: 'Batch A1 — Data Structures Lab' }],
        programs: [{ id: '1', code: 'BTECH-CSE', name: 'B.Tech Computer Science' }],
      }),
    });
  });

  page.route('**/api/v1/student-details/departments', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        scopeLabel: 'Taught & Mentored Sections',
        departments: [
          {
            department_id: '1',
            department_code: 'CSE',
            department_name: `Computer Science (${collegeLabel})`,
            program_count: 2,
            section_count: 2,
            student_count: 10,
            active_subgroup_count: 2,
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/student-details/filter-options', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        departments: [{ id: '1', code: 'CSE', name: `Computer Science (${collegeLabel})` }],
        programs: [{ id: '1', code: 'BTECH-CSE', name: 'B.Tech Computer Science' }],
        sections: [{ id: '1', name: 'Division A', program_code: 'BTECH-CSE' }],
        subgroups: [{ id: '1', name: 'Batch A1 — Data Structures Lab', section_name: 'Division A' }],
        customFields: [{ id: '1', key: 'scholar_type', label: 'Scholar Type', field_type: 'select' }],
      }),
    });
  });

  page.route('**/api/v1/student-details/column-preferences*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        screen: 'student_details.all_students',
        program_id: null,
        columns: [
          'photo',
          'admission_no',
          'roll_no',
          'full_name',
          'department_name',
          'program_name',
          'section_name',
          'subgroups',
          'category',
          'phone',
          'fee_balance',
          'latest_cgpa',
          'status',
        ],
        availableColumns: [
          { key: 'photo', label: 'Photo' },
          { key: 'admission_no', label: 'Admission No' },
          { key: 'roll_no', label: 'Roll No' },
          { key: 'full_name', label: 'Student Name' },
          { key: 'fee_balance', label: 'Fee Pending (INR)' },
          { key: 'latest_cgpa', label: 'Latest CGPA' },
        ],
      }),
    });
  });

  page.route('**/api/v1/student-details/students/1/photo', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        student_id: '1',
        full_name: `Aarav Deshmukh (${collegeLabel})`,
        admission_no: `${admPrefix}-001`,
        roll_no: 'A-101',
        section_name: 'Division A',
        program_name: 'B.Tech Computer Science',
        enlarged_url: avatarDataUrl,
      }),
    });
  });

  page.route('**/api/v1/student-details/students/1', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: '1',
        full_name: `Aarav Deshmukh (${collegeLabel})`,
        admission_no: `${admPrefix}-001`,
        roll_no: 'A-101',
        erp_id: 'ERP-2026-001',
        prn: 'PRN20260001',
        abc_id: '910020260001',
        email: 'aarav@demo.edu',
        phone: '+91 9845001101',
        photo: { file_name: 'aarav_portrait.png', enlarged_url: avatarDataUrl },
        fee_summary: {
          visible: true,
          total_invoiced: '95000.00',
          total_paid: '70000.00',
          pending_balance: '25000.00',
          fee_status: 'partially_paid',
        },
        assessment_results: {
          term_results: [{ id: '1', term_name: 'Semester 1', sgpa: '9.25', cgpa: '9.25', credits_earned: '22.0' }],
          course_results: [
            {
              id: '1',
              course_code: 'CS101',
              course_title: 'Data Structures',
              internal_marks: '38.00',
              external_marks: '54.00',
              total_marks: '92.00',
              grade: 'O',
            },
          ],
        },
        guardians: [
          {
            id: '1',
            full_name: 'Rajesh Deshmukh',
            relation: 'father',
            email: 'rajesh@parent.edu',
            phone: '+91 9845001102',
            annual_income: '850000.00',
          },
        ],
        enrollments: [{ id: '1', program_code: 'BTECH-CSE', program_name: 'B.Tech Computer Science', section_name: 'Division A', roll_no: 'A-101' }],
        subgroups: [{ id: '1', name: 'Batch A1 — Data Structures Lab', kind: 'practical', is_active: true }],
      }),
    });
  });

  page.route('**/api/v1/student-details/students*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        scope: { mode: 'all', scopeLabel: 'My Taught & Mentored Sections' },
        data: [
          {
            id: '1',
            first_name: 'Aarav',
            last_name: 'Deshmukh',
            full_name: `Aarav Deshmukh (${collegeLabel})`,
            admission_no: `${admPrefix}-001`,
            roll_no: 'A-101',
            department_name: `Computer Science (${collegeLabel})`,
            program_name: 'B.Tech Computer Science',
            section_name: 'Division A',
            category: 'general',
            phone: '+91 9845001101',
            status: 'active',
            is_login_locked: false,
            photo_preview_url: avatarDataUrl,
            subgroups: [{ id: '1', name: 'Batch A1 — Data Structures Lab', kind: 'practical', is_active: true }],
            fee_summary: {
              visible: true,
              total_invoiced: '95000.00',
              total_paid: '70000.00',
              pending_balance: '25000.00',
              fee_status: 'partially_paid',
            },
            latest_sgpa: '9.25',
            latest_cgpa: '9.25',
          },
        ],
        total: 1,
        page: 1,
        limit: 20,
        totalPages: 1,
      }),
    });
  });

  page.route('**/api/v1/student-details/subgroups*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            section_id: '1',
            name: 'Batch A1 — Data Structures Lab',
            kind: 'practical',
            is_active: true,
            section_name: 'Division A',
            program_name: 'B.Tech Computer Science',
            member_count: 4,
          },
        ],
        total: 1,
      }),
    });
  });

  page.route('**/api/v1/student-details/diary-entries*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        viewerRoleMode: 'all',
        data: [
          {
            id: '1',
            kind: 'homework',
            entry_date_ist: '08/12/2026',
            body: 'Complete Binary Search Tree lab journal before Friday practical batch.',
            section_name: 'Division A',
            author_name: 'Prof. Nandini Kulkarni',
            is_acknowledged: false,
          },
        ],
        total: 1,
      }),
    });
  });

  page.route('**/api/v1/student-details/communications/bulk-print', async (route: any) => {
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({
        jobId: '42',
        fileId: '99',
        status: 'done',
        format: 'pdf',
        templateId: '3',
        templateName: 'Communication History Bulk Print Register',
        printedCount: 1,
        renderedHtml: '<div><h3>Email Communication History Register</h3><p>Printed 1 record</p></div>',
        pdfBase64: Buffer.from('%PDF-1.4 mock', 'utf8').toString('base64'),
        byteLength: 512,
      }),
    });
  });

  page.route('**/api/v1/student-details/communications*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            sent_at_ist: '08/12/2026',
            channel: 'email',
            recipient_name: 'Rajesh Deshmukh',
            recipient_kind: 'parent',
            to_address: 'parent1@demo.edu',
            student_name: `Aarav Deshmukh (${collegeLabel})`,
            admission_no: `${admPrefix}-001`,
            subject: `${collegeLabel} — Monthly Mentor Diary & Semester 1 Progress Update`,
            body: 'Semester 1 internal evaluation results are published.',
            status: 'delivered',
          },
        ],
        total: 1,
        page: 1,
        limit: 25,
        totalPages: 1,
      }),
    });
  });

  page.route('**/api/v1/student-details/templates*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            module_code: 'student_details',
            kind: 'student_report',
            name: 'Comprehensive Student Profile Details Report',
            page_size: 'A4',
            orientation: 'portrait',
            is_default: true,
            is_active: true,
            report_parameters: {
              include_photo: true,
              include_guardian_details: true,
              include_fee_summary: true,
              include_assessment_results: true,
              include_subgroup_batches: true,
              include_diary_remarks: true,
              include_custom_fields: true,
              include_communication_log: false,
            },
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/student-details/custom-fields*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [{ id: '1', key: 'scholar_type', label: 'Scholar Type', field_type: 'select' }],
      }),
    });
  });

  page.route('**/api/v1/student-details/access-control*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        policy: {
          allowProfileEdit: true,
          allowDocumentDownload: true,
          lockDefaultersLogin: false,
          allowParentAccess: true,
          maskSensitiveFields: false,
          showFeeInformationToFaculty: true,
        },
        grants: [],
        staffUsers: [{ user_id: '2', full_name: 'Prof. Nandini Kulkarni', employee_code: 'FAC-01', designation: 'HOD' }],
        roles: [],
      }),
    });
  });
}

test.describe('Prompt 08: Student Details (Admin, Staff Self-Service & Faculty App) Smoke Tests', () => {
  test('1. Autonomous College — Admin Email Communication History (with Bulk Print), All Students, Department Students & Settings', async ({
    page,
  }) => {
    await page.setExtraHTTPHeaders({ 'x-tenant-domain': 'demo-auto.localhost' });
    attachStudentDetailsMocks(page, 'Autonomous', 'ADM-DAIT');

    // 1. Admin Web: Email Communication History & Bulk Print
    await page.goto('/student-details');
    await expect(page.locator('h1')).toContainText('Student details');
    await expect(page.getByTestId('admin-comm-history-section')).toContainText(
      'Autonomous — Monthly Mentor Diary & Semester 1 Progress Update'
    );
    await page.getByTestId('bulk-print-comm-btn').click();
    await expect(page.locator('text=Worker PDF Rendered')).toBeVisible();

    // 2. Staff Web: All Students (Overview, Security Banner, Fee Visibility, Enlarged Photo, Student Diary)
    await page.goto('/all-students');
    await expect(page.locator('h1')).toContainText('All students');
    await expect(page.getByTestId('faculty-security-compliance-banner')).toContainText(
      'My Taught & Mentored Sections (Autonomous)'
    );
    await expect(page.getByTestId('fee-cell-1')).toContainText('₹25000.00 due');

    // Enlarged Student Photo View
    await page.getByTestId('enlarge-photo-btn-1').click();
    await expect(page.getByTestId('enlarged-student-photo-modal')).toContainText('Aarav Deshmukh (Autonomous)');
    await page.getByRole('button', { name: 'Close' }).click();

    // Student Diary tab
    await page.getByRole('tab', { name: /Student diary/i }).click();
    await expect(page.getByTestId('student-diary-section')).toContainText(
      'Complete Binary Search Tree lab journal'
    );

    // 3. Staff Web: Department-wise Student Details, Subgroups & Assessment Results in Profile
    await page.goto('/department-students');
    await expect(page.locator('h1')).toContainText('Department-wise student details');
    await expect(page.getByTestId('department-cards-grid')).toContainText('Computer Science (Autonomous)');
    await page.getByRole('button', { name: 'Profile & results' }).click();
    await expect(page.getByTestId('dept-student-assessment-profile')).toContainText('SGPA: 9.25');
    await expect(page.getByTestId('dept-student-assessment-profile')).toContainText('Data Structures');

    await page.goto('/department-students');
    await page.getByRole('tab', { name: /Subgroup \/ practical batch details/i }).click();
    await expect(page.getByTestId('dept-subgroups-section')).toContainText('Batch A1 — Data Structures Lab');

    // 4. Staff Web: Settings (Templates & Profile Details Report Parameter Enhancement)
    await page.goto('/student-details-settings');
    await expect(page.locator('h1')).toContainText('Student details — template & report settings');
    await expect(page.getByTestId('student-templates-section')).toContainText(
      'Comprehensive Student Profile Details Report'
    );
  });

  test('2. Affiliated College & 360px Phone-Friendly Faculty App View', async ({ page }) => {
    await page.setExtraHTTPHeaders({ 'x-tenant-domain': 'demo-aff.localhost' });
    attachStudentDetailsMocks(page, 'Affiliated', 'ADM-DAASC');

    // Affiliated College Admin & Department views
    await page.goto('/student-details');
    await expect(page.getByTestId('admin-comm-history-section')).toContainText('Aarav Deshmukh (Affiliated)');

    await page.goto('/department-students');
    await expect(page.getByTestId('department-cards-grid')).toContainText('Computer Science (Affiliated)');

    // 360px Mobile Viewport — Faculty App Student Details View
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/faculty-students');
    await expect(page.locator('h1')).toContainText('Student details (faculty mobile)');
    await expect(page.getByTestId('faculty-app-overview-cards')).toContainText('7');
    await page.getByTestId('faculty-app-student-card-1').click();
    await expect(page.getByTestId('faculty-app-profile-sheet')).toContainText('SGPA 9.25');
  });
});
