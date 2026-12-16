import { test, expect } from '@playwright/test';

async function attachCourseFileMocks(page: any, collegeLabel: 'Autonomous' | 'Affiliated') {
  const tag = collegeLabel === 'Autonomous' ? 'DAIT' : 'DAASC';
  const deptCode = collegeLabel === 'Autonomous' ? 'CSE' : 'IT';

  await page.route('**/api/v1/me', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        userId: '1',
        displayName: `IQAC Coordinator (${collegeLabel})`,
        roles: ['College admin'],
      }),
    });
  });

  await page.route('**/api/v1/me/navigation', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        suites: [
          {
            suite: 'academics',
            label: 'Academics & Learning',
            modules: [
              { code: 'academic_planning', name: 'Academic planning and attendance', path: '/academic-planning' },
              { code: 'course_file', name: 'Course file', path: '/course-file' },
            ],
          },
        ],
      }),
    });
  });

  const reportCatalog = [
    {
      code: 'student_list',
      name: 'Student List Report (Toggle-Based Columns)',
      description: 'Enrolled student roster with toggle-based column control.',
      default_columns: ['roll_no', 'admission_no', 'student_name', 'mentor_name'],
    },
    {
      code: 'syllabus_coverage',
      name: 'Proposed & Completed Syllabus Coverage Report',
      description: 'Total sessions visibility for proposed and completed syllabus.',
      default_columns: ['unit_seq', 'unit_title', 'proposed_sessions', 'completed_sessions', 'completion_pct'],
    },
    {
      code: 'co_attainment',
      name: 'Course-wise CO Attainment Report (Alternative to Outcome Attainment)',
      description: 'Standalone course-wise CO attainment.',
      default_columns: ['co_code', 'direct_attainment', 'final_attainment', 'status'],
    },
    {
      code: 'mentoring_meetings',
      name: 'Faculty-Assigned Mentoring Meetings Report',
      description: 'Displays strictly faculty-assigned mentoring meetings.',
      default_columns: ['held_at', 'agenda', 'participants_count'],
    },
  ];

  const sampleTemplate = {
    id: '1',
    name: `${tag} Standard OBE Semester Course File Template`,
    is_active: true,
    items_count: 4,
    generated_reports_count: 3,
    required_uploads_count: 1,
    course_files_count: 1,
    items: [
      {
        id: '101',
        template_id: '1',
        seq: 1,
        title: 'Enrolled Student List Register',
        report_code: 'student_list',
        needs_upload: false,
        columns: {
          enabled_columns: ['roll_no', 'admission_no', 'student_name', 'mentor_name'],
          toggles: { roll_no: true, admission_no: true, student_name: true, mentor_name: true, phone: false },
        },
      },
      {
        id: '102',
        template_id: '1',
        seq: 2,
        title: 'Proposed & Completed Syllabus Coverage',
        report_code: 'syllabus_coverage',
        needs_upload: false,
        columns: {
          enabled_columns: ['unit_seq', 'unit_title', 'proposed_sessions', 'completed_sessions', 'completion_pct'],
        },
      },
      {
        id: '103',
        template_id: '1',
        seq: 3,
        title: 'Course-wise CO Attainment Report (Alternative to Outcome Attainment)',
        report_code: 'co_attainment',
        needs_upload: false,
        columns: {
          enabled_columns: ['co_code', 'direct_attainment', 'final_attainment', 'status'],
        },
      },
      {
        id: '104',
        template_id: '1',
        seq: 4,
        title: 'Signed Syllabus & Sample Graded Scripts (Upload)',
        report_code: null,
        needs_upload: true,
        columns: {},
      },
    ],
  };

  const sampleDossier = {
    id: '10',
    offering_id: '5',
    template_id: '1',
    in_charge_id: '7',
    status: 'verified',
    completed_on_display: '14/12/2026',
    certificate_file_id: '99',
    certificate_file_name: 'course_work_file_completion_certificate_CFCC-00001.pdf',
    template_name: sampleTemplate.name,
    course_code: `${deptCode}-501`,
    course_title: `${tag} Operating Systems & Kernel Internals`,
    department_code: deptCode,
    term_name: 'Semester 5',
    academic_year_label: '2026-27',
    in_charge_name: 'Prof. Kavita Deshmukh',
    in_charge_designation: 'Associate Professor',
    in_charge_display: {
      effective_employee_id: '7',
      display_mode: 'in_charge_with_designation',
      label: 'Course In-Charge',
      formatted_name: `Prof. Kavita Deshmukh, Associate Professor (FAC-01) — ${deptCode}`,
      formatted_header_line: `Course In-Charge: Prof. Kavita Deshmukh, Associate Professor (FAC-01) — ${deptCode}`,
      co_faculty_names: [],
    },
    terminology: {
      course_label: 'Course',
      in_charge_label: 'Course In-Charge',
      proposed_sessions_label: 'Proposed Sessions',
      completed_sessions_label: 'Completed Sessions',
      slow_learner_label: 'Slow Learners',
      advance_learner_label: 'Advanced Learners',
      completion_certificate_label: 'Course Work File Completion Certificate',
    },
    page_numbering_notice:
      'Continuous automatic cross-document page numbering is not feasible because Course File dossiers bundle dynamic HTML reports with externally uploaded multi-page PDF attachments; section-wise checklist indexing is generated instead.',
    total_items_count: 4,
    satisfied_items_count: 4,
    missing_items_count: 0,
    missing_items: [],
    ready_to_complete: true,
    completion_pct: '100.00',
    checklist_items: [
      {
        item_id: '101',
        seq: 1,
        title: 'Enrolled Student List Register',
        report_code: 'student_list',
        needs_upload: false,
        is_satisfied: true,
        satisfaction_mode: 'generated_report',
        columns: sampleTemplate.items[0].columns,
      },
      {
        item_id: '102',
        seq: 2,
        title: 'Proposed & Completed Syllabus Coverage',
        report_code: 'syllabus_coverage',
        needs_upload: false,
        is_satisfied: true,
        satisfaction_mode: 'generated_report',
        columns: sampleTemplate.items[1].columns,
      },
      {
        item_id: '103',
        seq: 3,
        title: 'Course-wise CO Attainment Report',
        report_code: 'co_attainment',
        needs_upload: false,
        is_satisfied: true,
        satisfaction_mode: 'generated_report',
        columns: sampleTemplate.items[2].columns,
      },
      {
        item_id: '104',
        seq: 4,
        title: 'Signed Syllabus & Sample Graded Scripts (Upload)',
        report_code: null,
        needs_upload: true,
        file_id: '55',
        file_name: 'signed_syllabus_and_sample_scripts.pdf',
        notes: 'Verified by HOD',
        is_satisfied: true,
        satisfaction_mode: 'uploaded_file',
        columns: {},
      },
    ],
  };

  await page.route('**/api/v1/course-file/overview*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        kpis: {
          total_course_files: 1,
          in_progress_count: 0,
          submitted_count: 0,
          verified_count: 1,
          certificates_issued_count: 1,
          active_templates_count: 1,
          total_templates_count: 1,
          total_template_items: 4,
          completion_rate_pct: '100.00',
        },
        general_settings: {
          in_charge_display_mode: 'in_charge_with_designation',
          show_in_charge_employee_code: true,
          show_in_charge_department: true,
          default_ap_parameter: 'A_P',
        },
        terminology: sampleDossier.terminology,
        page_numbering_notice: sampleDossier.page_numbering_notice,
        report_catalog: reportCatalog,
        lookups: {
          academic_years: [{ id: '1', label: '2026-27', is_current: true }],
          departments: [{ id: '1', code: deptCode, name: `Department of ${deptCode}` }],
          terms: [{ id: '1', name: 'Semester 5', seq: 5, academic_year_label: '2026-27' }],
          offerings: [
            {
              id: '5',
              course_code: `${deptCode}-501`,
              course_title: `${tag} Operating Systems & Kernel Internals`,
              term_name: 'Semester 5',
            },
          ],
          faculty: [{ id: '7', employee_code: 'FAC-01', full_name: 'Prof. Kavita Deshmukh' }],
          templates: [{ id: '1', name: sampleTemplate.name, is_active: true, items_count: 4 }],
          doc_templates: [],
        },
      }),
    });
  });

  await page.route('**/api/v1/course-file/files/10/items/*/report*', async (route: any) => {
    const url = route.request().url();
    if (url.includes('/items/102/')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          report_code: 'syllabus_coverage',
          title: 'Proposed Sessions & Completed Sessions Syllabus Report',
          in_charge: sampleDossier.in_charge_display,
          enabled_columns: ['unit_seq', 'unit_title', 'proposed_sessions', 'completed_sessions', 'completion_pct'],
          summary: {
            proposed_sessions_label: 'Proposed Sessions',
            completed_sessions_label: 'Completed Sessions',
            total_proposed_sessions: 36,
            total_completed_sessions: 35,
          },
          rows: [
            {
              unit_seq: 1,
              unit_title: 'Process Scheduling & Synchronization',
              proposed_sessions: 12,
              completed_sessions: 12,
              completion_pct: '100.00',
            },
          ],
        }),
      });
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        report_code: 'student_list',
        title: 'Course Student List Report',
        in_charge: sampleDossier.in_charge_display,
        enabled_columns: ['roll_no', 'admission_no', 'student_name', 'mentor_name'],
        rows: [
          {
            roll_no: `${deptCode}-01`,
            admission_no: `${tag}-ADM-001`,
            student_name: 'Aditi Rao',
            mentor_name: 'Prof. Kavita Deshmukh',
          },
        ],
      }),
    });
  });

  await page.route('**/api/v1/course-file/files/10', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(sampleDossier),
    });
  });

  await page.route('**/api/v1/course-file/files*', async (route: any) => {
    if (route.request().url().includes('/files/10')) return route.fallback();
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ data: [sampleDossier], total: 1, page: 1, limit: 50, totalPages: 1 }),
    });
  });

  await page.route('**/api/v1/course-file/templates/1', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(sampleTemplate),
    });
  });

  await page.route('**/api/v1/course-file/templates*', async (route: any) => {
    if (route.request().url().includes('/templates/1')) return route.fallback();
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ data: [sampleTemplate], total: 1 }),
    });
  });

  await page.route('**/api/v1/course-file/settings*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        general_settings: {
          in_charge_display_mode: 'in_charge_with_designation',
          show_in_charge_employee_code: true,
          show_in_charge_department: true,
          default_ap_parameter: 'A_P',
        },
        terminology: sampleDossier.terminology,
        page_numbering_notice: sampleDossier.page_numbering_notice,
        report_catalog: reportCatalog,
        doc_templates: [
          {
            id: '1',
            name: 'Course Work File Completion Certificate Template',
            kind: 'certificate',
            orientation: 'landscape',
            layout: { header_html: '<header>Cert</header>', footer_html: '<footer>Sign</footer>' },
            body_html: '<div>{{certificate_body_html}}</div>',
          },
        ],
        preferences: {},
      }),
    });
  });

  await page.route('**/api/v1/course-file/print', async (route: any) => {
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({
        certificate_no: 'CFCC-00001',
        certificate_file_name: 'course_work_file_completion_certificate_CFCC-00001.pdf',
        export_job_id: '88',
        rendered_html: `<div><h2>Course Work File Completion Certificate</h2><p>Certificate No: CFCC-00001 — ${tag} Operating Systems</p></div>`,
        pdf_base64: Buffer.from('%PDF-1.4 cert', 'utf8').toString('base64'),
      }),
    });
  });
}

for (const collegeType of ['Autonomous', 'Affiliated'] as const) {
  test.describe(`Prompt 28: Course file smoke suite (${collegeType} college)`, () => {
    test(`opens Module Overview, Course File Workspace (In-Charge header, Page Numbering notice, Total Sessions report, Completion Certificate), and Template Management for ${collegeType} college`, async ({
      page,
    }) => {
      await attachCourseFileMocks(page, collegeType);
      const deptCode = collegeType === 'Autonomous' ? 'CSE' : 'IT';

      await page.goto('/course-file');
      await expect(page.getByRole('heading', { name: 'Course file' })).toBeVisible();
      await expect(page.getByTestId('course-file-overview-tab')).toBeVisible();
      await expect(page.getByText(`${deptCode}-501`).first()).toBeVisible();

      // Open Course File Checklist & Reports Workspace
      await page.getByRole('button', { name: 'Open course file' }).first().click();
      const workspace = page.getByTestId('course-file-workspace');
      await expect(workspace).toBeVisible();
      await expect(page.getByTestId('course-in-charge-header')).toContainText(
        'Course In-Charge: Prof. Kavita Deshmukh'
      );
      await expect(page.getByTestId('page-numbering-notice')).toContainText('page numbering');
      await expect(page.getByTestId('live-generated-report')).toContainText('Aditi Rao');

      // Switch checklist section to Proposed & Completed Syllabus Coverage (Total Sessions visibility)
      await workspace.getByText('Section 2').click();
      await expect(page.getByTestId('live-generated-report')).toContainText(
        'Proposed Sessions: 36'
      );
      await expect(page.getByTestId('live-generated-report')).toContainText(
        'Completed Sessions: 35'
      );

      // Print Completion Certificate PDF
      await workspace.getByRole('button', { name: 'Print completion certificate' }).click();
      await expect(page.getByTestId('course-file-printed-preview')).toContainText(
        'Course Work File Completion Certificate'
      );
      await page.getByRole('button', { name: 'Close preview' }).click();

      // Switch to Template Management & Settings tab (including 360px mobile check)
      await page.setViewportSize({ width: 360, height: 780 });
      await page.getByRole('tab', { name: /Template management & settings/i }).click();
      const tmplTab = page.getByTestId('template-management-tab');
      await expect(tmplTab).toBeVisible();
      await expect(page.getByTestId('student-list-column-toggles')).toBeVisible();
      await expect(
        tmplTab.getByText('Course-wise CO Attainment (Alternative)')
      ).toBeVisible();
      await expect(
        tmplTab.getByText('Course In-Charge display settings & report terminology update')
      ).toBeVisible();
    });
  });
}
