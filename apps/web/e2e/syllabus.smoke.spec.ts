import { test, expect } from '@playwright/test';

async function attachSyllabusMocks(
  page: any,
  collegeLabel: 'Autonomous' | 'Affiliated',
  options: { coVisible?: boolean; loVisible?: boolean } = {}
) {
  const tag = collegeLabel === 'Autonomous' ? 'DAIT' : 'DAASC';
  const deptCode = collegeLabel === 'Autonomous' ? 'CSE' : 'IT';
  const coVisible = options.coVisible ?? true;
  const loVisible = options.loVisible ?? true;

  await page.route('**/api/v1/me', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        userId: '1',
        displayName: `Academic Coordinator (${collegeLabel})`,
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
              { code: 'course_management', name: 'Courses', path: '/course-management' },
              { code: 'syllabus', name: 'Syllabus', path: '/syllabus' },
            ],
          },
        ],
      }),
    });
  });

  const sampleCourse = {
    id: '1',
    code: `${deptCode}-101`,
    title: `${tag} Data Structures & Problem Solving`,
    course_kind: 'theory',
    course_type: 'theory',
    credits: '4.0',
    is_elective: false,
    is_experiential: false,
    department_code: deptCode,
    department_name: `${tag} Department of ${deptCode}`,
  };

  const sampleUnits = [
    {
      id: '10',
      course_id: '1',
      seq: 1,
      title: 'Linear Data Structures & Complexity Analysis',
      planned_hours: '12.0',
      syllabus_type_id: '1',
      syllabus_type_label: 'Theory Lecture Unit',
      topics: [
        {
          id: '100',
          unit_id: '10',
          seq: 1,
          title: 'Asymptotic Notations & Recurrence Relations',
          parent_topic_id: null,
          instructor_employee_id: '1',
          instructor_code: 'FAC-001',
          instructor_name: 'Dr. Aarav Sharma',
          planned_hours: '4.0',
          is_covered: true,
          subtopics: [
            {
              id: '101',
              unit_id: '10',
              seq: 1,
              title: 'Master Theorem & Substitution Method Examples',
              parent_topic_id: '100',
              instructor_employee_id: '1',
              instructor_code: 'FAC-001',
              instructor_name: 'Dr. Aarav Sharma',
              planned_hours: '2.0',
              is_covered: true,
            },
          ],
        },
      ],
      learning_outcomes: [],
    },
  ];

  const sampleCos = [
    {
      id: '201',
      course_id: '1',
      code: 'CO1',
      statement: 'Analyze asymptotic time and space complexity of linear and recursive algorithms.',
      bloom_level: 4,
      target_pct: '65.00',
      seq: 1,
    },
    {
      id: '202',
      course_id: '1',
      code: 'CO2',
      statement: 'Design and implement balanced search trees and hash tables.',
      bloom_level: 6,
      target_pct: '60.00',
      seq: 2,
    },
  ];

  const sampleLos = [
    {
      id: '301',
      course_id: '1',
      unit_id: '10',
      unit_title: 'Linear Data Structures & Complexity Analysis',
      code: 'LO1.1',
      statement: 'Derive closed-form bounds for divide-and-conquer recurrences using Master Theorem.',
      bloom_level: 'Analyze (L4)',
      co_id: '201',
      co_code: 'CO1',
      seq: 1,
    },
  ];

  await page.route('**/api/v1/syllabus/overview*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        kpis: {
          courses_with_syllabus: 3,
          total_units: 4,
          total_topics: 8,
          total_subtopics: 5,
          topics_with_instructor: 12,
          covered_topics: 3,
          total_planned_hours: '48.0',
          total_course_outcomes: 6,
          total_learning_outcomes: 8,
          open_offerings_count: 5,
          closed_offerings_count: 1,
        },
        course_syllabus_summary: [],
        outcome_visibility: {
          show_co_to_students: coVisible,
          show_lo_to_students: loVisible,
          hidden_course_ids: [],
        },
        lookups: {
          departments: [{ id: '1', code: deptCode, name: `${tag} Department of ${deptCode}` }],
          courses: [sampleCourse],
          employees: [
            { id: '1', employee_code: 'FAC-001', designation: 'Professor', full_name: 'Dr. Aarav Sharma' },
            { id: '2', employee_code: 'FAC-002', designation: 'Assistant Professor', full_name: 'Prof. Meera Krishnan' },
          ],
          custom_syllabus_types: [{ id: '1', code: 'THEORY_UNIT', label: 'Theory Lecture Unit' }],
        },
        templates: [
          {
            id: '1',
            name: 'Official Course Syllabus, Topic Schedule & CO-LO Mapping Dossier',
            orientation: 'portrait',
            body_html: '<div>{{outcomes_html}}{{units_topics_html}}</div>',
            is_default: true,
          },
        ],
      }),
    });
  });

  await page.route('**/api/v1/syllabus/courses/*/tree*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        course: sampleCourse,
        edit_access_open: true,
        offerings: [
          {
            offering_id: '50',
            term_name: 'Semester 1',
            academic_year_label: '2026-27',
            section_name: 'Division A',
            status: 'running',
            is_open: true,
            changed_at_ist: '14/12/2026, 08:00:00',
          },
        ],
        units: sampleUnits,
        course_outcomes: sampleCos,
        learning_outcomes: sampleLos,
      }),
    });
  });

  await page.route('**/api/v1/syllabus/edit-access*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            offering_id: '50',
            course_id: '1',
            course_code: sampleCourse.code,
            course_title: sampleCourse.title,
            term_name: 'Semester 1',
            academic_year_label: '2026-27',
            section_name: 'Division A',
            is_open: true,
            changed_at_ist: '14/12/2026, 08:00:00',
          },
        ],
        total: 1,
      }),
    });
  });

  await page.route('**/api/v1/syllabus/student/courses/*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        course: sampleCourse,
        co_visible: coVisible,
        lo_visible: loVisible,
        units: sampleUnits,
        course_outcomes: coVisible ? sampleCos : [],
        learning_outcomes: loVisible ? sampleLos : [],
      }),
    });
  });

  await page.route('**/api/v1/syllabus/student/courses*', async (route: any) => {
    if (/\/student\/courses\/\d+/.test(route.request().url())) {
      return route.fallback();
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        outcome_visibility: { show_co_to_students: coVisible, show_lo_to_students: loVisible },
        courses: [{ ...sampleCourse, co_visible: coVisible, lo_visible: loVisible }],
      }),
    });
  });
}

test.describe('Prompt 19: Syllabus (syllabus) Playwright Smoke Suite', () => {
  test('1. Autonomous College — Opens Syllabus Admin Workspace (Units, Topics, Subtopics, Instructor Assignment, Import, CO/LO & CO Ordering, Edit Access), Faculty CO Ordering, and Student Web App CO/LO Visibility', async ({
    page,
  }) => {
    await page.context().addCookies([
      { name: 'campus_session', value: 'demo-auto-session', domain: 'localhost', path: '/' },
    ]);
    await attachSyllabusMocks(page, 'Autonomous', { coVisible: true, loVisible: true });

    await page.goto('/syllabus');
    await expect(page.locator('h1')).toContainText('Syllabus');
    await expect(page.getByTestId('syllabus-overview-topics-panel')).toBeVisible();
    await expect(page.getByText('Unit 1: Linear Data Structures & Complexity Analysis')).toBeVisible();
    await expect(page.getByText('Master Theorem & Substitution Method Examples')).toBeVisible();

    // Open Add Sub-topic side-sheet
    await page.getByRole('button', { name: '+ Add subtopic' }).first().click();
    await expect(page.getByText('Add Sub-topic')).toBeVisible();
    await page.getByRole('button', { name: 'Cancel' }).click();

    // Open Import Syllabus side-sheet
    await page.getByRole('button', { name: 'Import syllabus' }).click();
    await expect(page.getByText('Import Syllabus (CSV)')).toBeVisible();
    await page.getByRole('button', { name: 'Cancel' }).click();

    // Navigate to Course & Learning Outcomes (CO & LO) + CO Ordering tab
    const nav = page.getByLabel('Syllabus sections');
    await nav.getByRole('button', { name: 'Course & Learning Outcomes (CO & LO)' }).click();
    await expect(page.getByTestId('syllabus-outcomes-panel')).toBeVisible();
    await expect(
      page.getByText('Course Outcomes (CO) & Academic Planning CO Ordering (Faculty Access)')
    ).toBeVisible();
    await expect(page.getByText('LO1.1')).toBeVisible();

    // Navigate to Syllabus Edit Access & Student Visibility tab
    await nav.getByRole('button', { name: 'Syllabus Edit Access & Student Visibility' }).click();
    await expect(page.getByTestId('syllabus-access-visibility-panel')).toBeVisible();
    await expect(page.getByText('Toggle Syllabus Addition Access (`syllabus_edit_access`)')).toBeVisible();
    await expect(page.getByText('Student Web App – CO & LO Outcome Visibility')).toBeVisible();

    // Open Faculty Self-Service CO Ordering Screen
    await page.goto('/faculty-syllabus');
    await expect(page.getByTestId('faculty-syllabus-co-ordering-panel')).toBeVisible();
    await expect(page.getByText('Course Outcome (CO) Ordering (Faculty Access)')).toBeVisible();

    // Open Student Web App Syllabus Screen (CO & LO visible)
    await page.goto('/student-syllabus');
    await expect(page.getByTestId('student-syllabus-webapp-panel')).toBeVisible();
    await expect(page.getByTestId('student-co-section')).toBeVisible();
    await expect(page.getByTestId('student-lo-section')).toBeVisible();
  });

  test('2. Affiliated College & 360px Mobile Viewport — Opens Syllabus Admin and Student Web App with CO/LO Hidden Cleanly', async ({
    page,
  }) => {
    await page.context().addCookies([
      { name: 'campus_session', value: 'demo-aff-session', domain: 'localhost', path: '/' },
    ]);
    await attachSyllabusMocks(page, 'Affiliated', { coVisible: false, loVisible: false });

    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/syllabus');
    await expect(page.locator('h1')).toContainText('Syllabus');
    await expect(page.getByTestId('syllabus-overview-topics-panel')).toBeVisible();
    await expect(page.getByText('Unit 1: Linear Data Structures & Complexity Analysis')).toBeVisible();

    // Student Web App at 360px when CO & LO visibility are switched off: units/topics visible, CO/LO hidden!
    await page.goto('/student-syllabus');
    await expect(page.getByTestId('student-syllabus-webapp-panel')).toBeVisible();
    await expect(page.getByText('Asymptotic Notations & Recurrence Relations')).toBeVisible();
    await expect(page.getByTestId('student-co-section')).toHaveCount(0);
    await expect(page.getByTestId('student-lo-section')).toHaveCount(0);
  });
});
