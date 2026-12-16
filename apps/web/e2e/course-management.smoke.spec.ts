import { test, expect } from '@playwright/test';

function attachCourseManagementMocks(page: any, collegeLabel: 'Autonomous' | 'Affiliated') {
  const tag = collegeLabel === 'Autonomous' ? 'DAIT' : 'DAASC';
  const deptCode = collegeLabel === 'Autonomous' ? 'CSE' : 'IT';
  const progCode = collegeLabel === 'Autonomous' ? 'BTECH-CSE' : 'BSC-IT';
  const progName =
    collegeLabel === 'Autonomous'
      ? 'Bachelor of Technology in Computer Science'
      : 'Bachelor of Science in Information Technology';

  page.route('**/api/v1/me', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        userId: '1',
        displayName: `Academic Dean (${collegeLabel})`,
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
            suite: 'academics',
            label: 'Academics & Learning',
            modules: [{ code: 'course_management', name: 'Courses', path: '/course-management' }],
          },
        ],
      }),
    });
  });

  const offerings = [
    {
      id: '101',
      course_id: '1',
      course_code: `${deptCode}-201`,
      course_title: 'Database Management Systems',
      course_kind: 'theory',
      course_type: 'theory',
      credits: '3.5',
      is_elective: false,
      is_experiential: false,
      department_id: '1',
      department_code: deptCode,
      department_name: `${tag} Department of ${deptCode}`,
      term_id: '1',
      term_name: 'Semester 1',
      term_seq: 1,
      academic_year_id: '2',
      academic_year_label: '2026-27',
      section_id: '1',
      section_name: 'Division A',
      status: 'running',
      faculty: [
        {
          employee_id: '1',
          employee_code: 'FAC-001',
          full_name: 'Dr. Aarav Sharma',
          role: 'primary',
          from_date: '2026-06-01',
          to_date: null,
        },
      ],
      batches: [],
      registered_students_count: 42,
    },
    {
      id: '102',
      course_id: '2',
      course_code: `${deptCode}-301E`,
      course_title: `${tag} Cloud Native Systems & Field Project`,
      course_kind: 'theory',
      course_type: 'elective',
      credits: '3.0',
      is_elective: true,
      is_experiential: true,
      department_id: '1',
      department_code: deptCode,
      department_name: `${tag} Department of ${deptCode}`,
      term_id: '1',
      term_name: 'Semester 1',
      term_seq: 1,
      academic_year_id: '2',
      academic_year_label: '2026-27',
      section_id: '1',
      section_name: 'Division A',
      status: 'running',
      faculty: [
        {
          employee_id: '1',
          employee_code: 'FAC-001',
          full_name: 'Dr. Aarav Sharma',
          role: 'primary',
          from_date: '2026-06-01',
          to_date: null,
        },
      ],
      batches: [],
      registered_students_count: 18,
    },
    {
      id: '103',
      course_id: '3',
      course_code: `${deptCode}-303EL`,
      course_title: `${tag} Cloud & AI Elective Practical Lab`,
      course_kind: 'practical',
      course_type: 'practical',
      credits: '1.5',
      is_elective: true,
      is_experiential: true,
      department_id: '1',
      department_code: deptCode,
      department_name: `${tag} Department of ${deptCode}`,
      term_id: '1',
      term_name: 'Semester 1',
      term_seq: 1,
      academic_year_id: '2',
      academic_year_label: '2026-27',
      section_id: '1',
      section_name: 'Division A',
      status: 'running',
      faculty: [
        {
          employee_id: '2',
          employee_code: 'FAC-002',
          full_name: 'Prof. Meera Krishnan',
          role: 'lab',
          from_date: '2026-06-01',
          to_date: null,
        },
      ],
      batches: [
        {
          id: '501',
          name: 'Elective Lab Batch P1',
          employee_id: '2',
          faculty_name: 'Prof. Meera Krishnan',
          member_count: 12,
        },
      ],
      registered_students_count: 18,
    },
  ];

  page.route('**/api/v1/course-management/overview*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        kpis: {
          total_courses: 6,
          active_courses: 6,
          theory_regular_courses: 2,
          theory_elective_courses: 2,
          practical_regular_courses: 1,
          practical_elective_courses: 1,
          experiential_courses: 4,
          total_offerings: 6,
          offerings_with_faculty: 6,
          offerings_without_faculty: 0,
          elective_groups_count: 1,
          practical_batches_count: 2,
          student_registrations_count: 36,
          skills_count: 3,
        },
        semester_group_breakdown: [],
        lookups: {
          academic_years: [
            { id: '2', label: '2026-27', starts_on: '2026-06-01', ends_on: '2027-05-31', is_current: true },
            { id: '1', label: '2025-26', starts_on: '2025-06-01', ends_on: '2026-05-31', is_current: false },
          ],
          terms: [
            { id: '1', academic_year_id: '2', academic_year_label: '2026-27', name: 'Semester 1', seq: 1 },
            { id: '2', academic_year_id: '1', academic_year_label: '2025-26', name: 'Semester 1', seq: 1 },
          ],
          departments: [{ id: '1', code: deptCode, name: `${tag} Department of ${deptCode}`, kind: 'academic' }],
          programs: [
            {
              id: '1',
              department_id: '1',
              department_code: deptCode,
              code: progCode,
              name: progName,
              level: 'ug',
              duration_terms: 8,
            },
          ],
          sections: [
            {
              id: '1',
              name: 'Division A',
              term_id: '1',
              term_name: 'Semester 1',
              academic_year_id: '2',
              program_id: '1',
              program_code: progCode,
            },
          ],
          employees: [
            { id: '1', employee_code: 'FAC-001', designation: 'Professor', full_name: 'Dr. Aarav Sharma' },
            { id: '2', employee_code: 'FAC-002', designation: 'Assistant Professor', full_name: 'Prof. Meera Krishnan' },
          ],
          students: [
            { id: '1', admission_no: `${tag}-ADM-01`, roll_no: '01', full_name: 'Rohan Kulkarni' },
            { id: '2', admission_no: `${tag}-ADM-02`, roll_no: '02', full_name: 'Ananya Deshmukh' },
          ],
          custom_course_types: [
            { id: '1', code: 'PCC', label: 'Professional Core Course' },
            { id: '2', code: 'PEC', label: 'Professional Elective Course' },
          ],
          skills: [{ id: '1', name: 'Cloud Native Architecture', category: 'technical' }],
        },
        templates: [
          {
            id: '1',
            name: 'Official Academic Course Planning, CBCS & Experiential Learning Report',
            orientation: 'portrait',
            body_html: '<div>{{summary_kpis_html}}{{report_table_html}}</div>',
            is_default: true,
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/course-management/offerings*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ data: offerings, total: offerings.length }),
    });
  });

  page.route('**/api/v1/course-management/courses*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: offerings.map((o) => ({
          id: o.course_id,
          department_id: o.department_id,
          department_code: o.department_code,
          code: o.course_code,
          title: o.course_title,
          course_kind: o.course_kind,
          course_type: o.course_type,
          credits: o.credits,
          is_elective: o.is_elective,
          is_experiential: o.is_experiential,
          is_active: true,
        })),
        total: offerings.length,
      }),
    });
  });

  page.route('**/api/v1/course-management/course-registrations*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '901',
            offering_id: '102',
            student_id: '1',
            attempt_type: 'regular',
            admission_no: `${tag}-ADM-01`,
            roll_no: '01',
            student_name: 'Rohan Kulkarni',
            course_code: `${deptCode}-301E`,
          },
        ],
        total: 1,
      }),
    });
  });

  page.route('**/api/v1/course-management/course-groups*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            name: 'Semester 1 Professional Elective Basket A',
            term_name: 'Semester 1',
            section_name: 'Division A',
            min_select: 1,
            max_select: 1,
            courses: [{ course_id: '2', code: `${deptCode}-301E`, title: 'Cloud Systems', credits: '3.0' }],
          },
        ],
        total: 1,
      }),
    });
  });

  page.route('**/api/v1/course-management/offering-batches*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '501',
            offering_id: '103',
            name: 'Elective Lab Batch P1',
            employee_id: '2',
            faculty_name: 'Prof. Meera Krishnan',
            member_count: 1,
          },
        ],
        total: 1,
      }),
    });
  });

  page.route('**/api/v1/course-management/offering-batch-members*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            batch_id: '501',
            batch_name: 'Elective Lab Batch P1',
            student_id: '1',
            admission_no: `${tag}-ADM-01`,
            roll_no: '01',
            student_name: 'Rohan Kulkarni',
          },
        ],
        total: 1,
      }),
    });
  });

  page.route('**/api/v1/course-management/offering-faculty*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            offering_id: '101',
            employee_id: '1',
            employee_code: 'FAC-001',
            faculty_name: 'Dr. Aarav Sharma',
            role: 'primary',
            from_date: '2026-06-01',
            from_date_ist: '01/06/2026',
            course_code: `${deptCode}-201`,
            course_title: 'Database Management Systems',
            course_kind: 'theory',
            is_elective: false,
            term_name: 'Semester 1',
            section_name: 'Division A',
          },
        ],
        total: 1,
      }),
    });
  });

  page.route('**/api/v1/course-management/reports/experiential-learning*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        summary: {
          academic_years_evaluated: 2,
          total_distinct_courses: 6,
          experiential_courses_count: 4,
          catalog_percentage: '66.67',
          average_percentage: '66.67',
        },
        year_wise: [
          {
            academic_year_id: '2',
            academic_year_label: '2026-27',
            total_courses: 6,
            experiential_courses: 4,
            percentage: '66.67',
          },
        ],
        courses: [
          {
            id: '2',
            code: `${deptCode}-301E`,
            title: `${tag} Cloud Native Systems & Field Project`,
            department_code: deptCode,
            programme_codes: progCode,
            course_kind: 'theory',
            credits: '3.0',
            is_elective: true,
            is_experiential: true,
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/course-management/reports/cbcs-implementation*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        summary: {
          total_programmes: 2,
          cbcs_implemented_programmes: 2,
          non_cbcs_programmes: 0,
          cbcs_percentage: '100.00',
        },
        programmes: [
          {
            program_id: '1',
            program_code: progCode,
            program_name: progName,
            department_code: deptCode,
            curriculum_courses_count: 6,
            total_curriculum_credits: '16.5',
            elective_courses_count: 3,
            elective_groups_count: 1,
            elective_registrations_count: 18,
            cbcs_implemented: true,
          },
        ],
      }),
    });
  });
}

test.describe('Prompt 18: Courses (course_management) Playwright Smoke Suite', () => {
  test('1. Autonomous College — Opens Courses Overview, Side Sheets, Electives & Practical Batches, Bulk Faculty Import, and CBCS / Experiential Reports', async ({
    page,
  }) => {
    await page.context().addCookies([
      { name: 'campus_session', value: 'demo-auto-session', domain: 'localhost', path: '/' },
    ]);
    attachCourseManagementMocks(page, 'Autonomous');

    await page.goto('/course-management');
    await expect(page.locator('h1')).toContainText('Courses');
    await expect(page.getByTestId('courses-overview-panel')).toBeVisible();
    await expect(page.getByText('DAIT Cloud Native Systems & Field Project')).toBeVisible();
    await expect(page.getByText('1.5')).toBeVisible();

    // Verify Add Practical Subject / Course side-sheet opens and closes cleanly
    await page.getByRole('button', { name: '+ Add practical course' }).click();
    await expect(page.getByText('Add Practical Subject / Course')).toBeVisible();
    await page.getByRole('button', { name: 'Cancel' }).click();

    // Verify Get Subjects / Courses from Previous Academic Year side-sheet opens cleanly
    await page.getByRole('button', { name: 'Get from previous year' }).click();
    await expect(page.getByText('Get Subjects / Courses from Previous Academic Year')).toBeVisible();
    await page.getByRole('button', { name: 'Cancel' }).click();

    // Navigate to Electives & Practical Batches tab
    const nav = page.getByLabel('Courses sections');
    await nav.getByRole('button', { name: 'Electives & Practical Batches' }).click();
    await expect(page.getByTestId('courses-electives-batches-panel')).toBeVisible();
    await expect(page.getByText('Theory Elective Course Students (View & Add Students)')).toBeVisible();
    await expect(page.getByText('Elective Practical Course Batches & Batch Students')).toBeVisible();
    await expect(page.getByRole('button', { name: /Elective Lab Batch P1/ })).toBeVisible();

    // Navigate to Faculty Assignment & Bulk Import tab
    await nav.getByRole('button', { name: 'Faculty Assignment & Bulk Import' }).click();
    await expect(page.getByTestId('courses-faculty-import-panel')).toBeVisible();
    await expect(
      page.getByText('Bulk Faculty Import for Subject Assignment (Academic Planning V2 & V3)')
    ).toBeVisible();

    // Navigate to CBCS & Experiential Reports tab
    await nav.getByRole('button', { name: 'CBCS & Experiential Reports' }).click();
    await expect(page.getByTestId('courses-reports-panel')).toBeVisible();
    await expect(
      page.getByText(
        'Average Percentage of Courses that include Experiential Learning through Project work / Field work / Internship Report'
      )
    ).toBeVisible();
    await expect(
      page.getByText(
        'Percentage of Programmes in which Choice Based Credit System(CBCS) / Elective Course System Implemented Report'
      )
    ).toBeVisible();
    await expect(page.getByText('66.67%').first()).toBeVisible();
    await expect(page.getByText('100.00%')).toBeVisible();
  });

  test('2. Affiliated College & 360px Mobile Viewport — Opens Courses Admin Workspace and CBCS / Experiential Reports cleanly', async ({
    page,
  }) => {
    await page.context().addCookies([
      { name: 'campus_session', value: 'demo-aff-session', domain: 'localhost', path: '/' },
    ]);
    attachCourseManagementMocks(page, 'Affiliated');

    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/course-management');
    await expect(page.locator('h1')).toContainText('Courses');
    await expect(page.getByTestId('courses-overview-panel')).toBeVisible();
    await expect(page.getByText('DAASC Cloud & AI Elective Practical Lab')).toBeVisible();

    const nav = page.getByLabel('Courses sections');
    await nav.getByRole('button', { name: 'CBCS & Experiential Reports' }).click();
    await expect(page.getByTestId('courses-reports-panel')).toBeVisible();
    await expect(page.getByText('Bachelor of Science in Information Technology')).toBeVisible();
  });
});
