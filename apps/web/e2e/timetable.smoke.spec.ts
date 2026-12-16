import { test, expect } from '@playwright/test';

async function attachTimetableMocks(page: any, collegeLabel: 'Autonomous' | 'Affiliated') {
  const tag = collegeLabel === 'Autonomous' ? 'DAIT' : 'DAASC';
  const deptCode = collegeLabel === 'Autonomous' ? 'CSE' : 'IT';

  await page.route('**/api/v1/me', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        userId: '1',
        displayName: `Academic Planner (${collegeLabel})`,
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
              { code: 'timetable', name: 'Timetable and sessions', path: '/timetable' },
            ],
          },
        ],
      }),
    });
  });

  const sampleOffering = {
    id: '10',
    course_id: '1',
    course_code: `${deptCode}-101`,
    course_title: `${tag} Data Structures & Algorithms`,
    course_kind: 'theory',
    is_elective: false,
    department_id: '1',
    department_code: deptCode,
    term_id: '1',
    term_name: 'Semester 1',
    term_starts_on: '2026-07-01',
    term_ends_on: '2026-11-30',
    section_id: '1',
    section_name: 'Division A',
    program_id: '1',
    program_code: `BTECH-${deptCode}`,
    status: 'running',
    primary_employee_id: '1',
    primary_faculty_name: 'Dr. Aarav Sharma',
    batches: [{ id: '1', name: 'Batch A1' }],
  };

  const sampleSession = {
    id: '501',
    offering_id: '10',
    course_id: '1',
    course_code: `${deptCode}-101`,
    course_title: `${tag} Data Structures & Algorithms`,
    course_kind: 'theory',
    department_code: deptCode,
    term_name: 'Semester 1',
    section_name: 'Division A',
    employee_id: '1',
    employee_code: 'FAC-001',
    faculty_name: 'Dr. Aarav Sharma',
    owner_employee_id: '1',
    owner_faculty_name: 'Dr. Aarav Sharma',
    session_type: 'lecture',
    kind: 'lecture',
    held_on: '2026-08-17',
    held_on_ddmmyyyy: '17/08/2026',
    starts_at: '09:00',
    ends_at: '10:00',
    duration_minutes: 60,
    duration_hours: '1.00',
    room: 'LH-101',
    teaching_method: 'Interactive Lecture & Chalk-and-Talk',
    online_link: null,
    remarks: 'Master Theorem & Recurrence Relations',
    offering_batch_id: null,
    batch_name: null,
    status: 'scheduled',
    completed_at: null,
    completed_at_ist: null,
    cancelled_reason: null,
    topics: [{ topic_id: '100', title: 'Asymptotic Notations & Master Theorem', seq: 1 }],
    materials_count: 1,
    attendance_count: 42,
    materials: [
      {
        id: '900',
        session_id: '501',
        title: 'Unit 1 Lecture Handout (PDF)',
        file_id: '70',
        file_name: 'unit1_handout.pdf',
        url: 'https://campus-erp.edu.in/unit1.pdf',
        uploaded_at_ist: '17/08/2026, 08:30:00',
      },
    ],
  };

  const rulesCatalog = [
    { rule_code: 'restrict_add_session', label: 'Restrict Add Session Access', description: 'Restrict session addition', is_enabled: false },
    { rule_code: 'restrict_add_tutorial', label: 'Restrict Add tutorial access', description: 'Restrict tutorial addition', is_enabled: false },
    { rule_code: 'restrict_add_revision', label: 'Restrict Add revision session access', description: 'Restrict revision addition', is_enabled: false },
    { rule_code: 'block_all_session_edits', label: 'Block all add / edit access of all types of sessions', description: 'Block all session edits', is_enabled: false },
    { rule_code: 'block_session_update', label: 'Block session update access', description: 'Block session updates', is_enabled: false },
    { rule_code: 'block_learner_attendance', label: 'Block attendance to learner', description: 'Block learner attendance', is_enabled: false },
    { rule_code: 'lock_after_complete', label: "Restrict Access after 'Mark As Complete'", description: 'Lock after completion', is_enabled: true },
    { rule_code: 'restrict_overlap', label: 'Restrict session overlapping access', description: 'Reject overlapping sessions', is_enabled: true },
    { rule_code: 'restrict_multiple_faculty_edit', label: 'Restrict multiple faculties to edit session', description: 'Restrict co-faculty edit', is_enabled: true },
  ];

  await page.route('**/api/v1/timetable/overview*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        kpis: {
          total_slots: 4,
          total_sessions: 12,
          scheduled_sessions: 8,
          completed_sessions: 4,
          cancelled_sessions: 0,
          lecture_sessions: 8,
          tutorial_sessions: 2,
          revision_sessions: 2,
          practical_sessions: 0,
          sessions_with_topics: 6,
          total_study_materials: 3,
          pending_session_requests: 1,
          pending_transfer_requests: 1,
          total_scheduled_hours: '12.00',
          total_completed_hours: '4.00',
          enabled_rules_count: 3,
        },
        effective_rules: rulesCatalog,
        update_verification: {
          all_checks_healthy: true,
          confirmed_resolved: true,
          confirmed_by_name: 'Dr. Rajesh Kulkarni',
          confirmed_at_ist: '14/12/2026, 09:00:00',
          notes: 'Verified V3 timetable update',
          checks: [
            { code: 'SLOT_TIME_INTEGRITY', label: 'Weekly timetable slot time intervals valid', passed: true, detail: '0 invalid slot ranges' },
            { code: 'OVERLAP_SCAN', label: 'Faculty & classroom overlap scan', passed: true, detail: '0 conflicts' },
          ],
        },
        lookups: {
          academic_years: [{ id: '1', label: '2026-27', starts_on: '2026-06-01', ends_on: '2027-05-31', is_current: true }],
          terms: [{ id: '1', academic_year_id: '1', academic_year_label: '2026-27', name: 'Semester 1', seq: 1, starts_on: '2026-07-01', ends_on: '2026-11-30' }],
          departments: [{ id: '1', code: deptCode, name: `${tag} Department of ${deptCode}` }],
          programs: [{ id: '1', department_id: '1', department_code: deptCode, code: `BTECH-${deptCode}`, name: `B.Tech ${deptCode}`, level: 'ug' }],
          offerings: [sampleOffering],
          employees: [
            { id: '1', employee_code: 'FAC-001', designation: 'Professor', full_name: 'Dr. Aarav Sharma' },
            { id: '2', employee_code: 'FAC-002', designation: 'Associate Professor', full_name: 'Prof. Meera Krishnan' },
          ],
          teaching_methodologies: [
            { id: '1', code: 'CHALK_TALK', label: 'Interactive Lecture & Chalk-and-Talk', sort_order: 1, is_active: true },
            { id: '2', code: 'FLIPPED_CLASS', label: 'Flipped Classroom & Peer Instruction', sort_order: 2, is_active: true },
          ],
        },
        templates: [
          {
            id: '1',
            name: 'Official Semester Timetable, Teaching Hours & Academic Planning Register',
            orientation: 'landscape',
            body_html: '<div>{{summary_html}}{{table_html}}</div>',
            is_default: true,
          },
        ],
      }),
    });
  });

  await page.route('**/api/v1/timetable/calendar*', async (route: any) => {
    const url = new URL(route.request().url());
    const view = (url.searchParams.get('view') || 'week') as 'month' | 'week' | 'day';
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        view,
        anchor_date: '2026-08-17',
        anchor_date_ddmmyyyy: '17/08/2026',
        window_start: '2026-08-17',
        window_end: '2026-08-23',
        window_start_ddmmyyyy: '17/08/2026',
        window_end_ddmmyyyy: '23/08/2026',
        total_sessions: 1,
        sessions: [sampleSession],
        calendar_events: [],
        days: [
          {
            date: '2026-08-17',
            date_ddmmyyyy: '17/08/2026',
            weekday: 1,
            weekday_label: 'Monday',
            events: [],
            sessions: [sampleSession],
          },
        ],
      }),
    });
  });

  await page.route('**/api/v1/timetable/slots*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            offering_id: '10',
            course_code: sampleOffering.course_code,
            course_title: sampleOffering.course_title,
            section_name: 'Division A',
            weekday: 1,
            weekday_label: 'Monday',
            starts_at: '09:00',
            ends_at: '10:00',
            room: 'LH-101',
            employee_id: '1',
            employee_code: 'FAC-001',
            faculty_name: 'Dr. Aarav Sharma',
          },
        ],
        total: 1,
      }),
    });
  });

  await page.route('**/api/v1/timetable/sessions/*/available-topics*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        session_id: '501',
        course_id: '1',
        course_code: sampleOffering.course_code,
        course_title: sampleOffering.course_title,
        selected_topic_ids: ['100'],
        units: [
          {
            id: '10',
            seq: 1,
            title: 'Linear Data Structures & Complexity Analysis',
            topics: [
              { id: '100', seq: 1, title: 'Asymptotic Notations & Master Theorem', is_covered: true, selected: true },
            ],
          },
        ],
      }),
    });
  });

  await page.route('**/api/v1/timetable/sessions/*', async (route: any) => {
    if (route.request().url().includes('available-topics')) return route.fallback();
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(sampleSession),
    });
  });

  await page.route('**/api/v1/timetable/sessions*', async (route: any) => {
    if (/\/sessions\/\d+/.test(route.request().url())) return route.fallback();
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ data: [sampleSession], total: 1 }),
    });
  });

  await page.route('**/api/v1/timetable/courses/sessions-summary*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            offering_id: '10',
            course_id: '1',
            course_code: sampleOffering.course_code,
            course_title: sampleOffering.course_title,
            term_name: 'Semester 1',
            section_name: 'Division A',
            faculty_names: 'Dr. Aarav Sharma',
            weekly_slots_count: 4,
            total_sessions: 12,
            lecture_count: 8,
            tutorial_count: 2,
            revision_count: 2,
            practical_count: 0,
            completed_count: 4,
            scheduled_count: 8,
            topics_covered_count: 4,
            total_syllabus_topics: 6,
            materials_count: 3,
            scheduled_hours: '12.00',
            completed_hours: '4.00',
          },
        ],
        total: 1,
      }),
    });
  });

  await page.route('**/api/v1/timetable/reports/faculty-teaching-hours*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        summary: {
          faculty_evaluated: 1,
          total_sessions: 12,
          total_scheduled_hours: '12.00',
          total_completed_hours: '4.00',
        },
        faculty: [
          {
            employee_id: '1',
            employee_code: 'FAC-001',
            faculty_name: 'Dr. Aarav Sharma',
            designation: 'Professor',
            department_code: deptCode,
            courses_taught_count: 1,
            total_sessions: 12,
            completed_sessions: 4,
            lecture_hours: '8.00',
            tutorial_hours: '2.00',
            revision_hours: '2.00',
            practical_hours: '0.00',
            total_scheduled_hours: '12.00',
            total_completed_hours: '4.00',
            topics_covered_count: 4,
            materials_uploaded_count: 3,
          },
        ],
      }),
    });
  });

  await page.route('**/api/v1/timetable/rules*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        scope_program_id: null,
        catalog: rulesCatalog,
        data: [],
        total: rulesCatalog.length,
      }),
    });
  });

  await page.route('**/api/v1/timetable/session-requests*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '41',
            offering_id: '10',
            course_code: sampleOffering.course_code,
            course_title: sampleOffering.course_title,
            section_name: 'Division A',
            requested_by: '1',
            requested_by_name: 'Dr. Aarav Sharma',
            kind: 'revision_session',
            requested_date_ddmmyyyy: '24/08/2026',
            details: { held_on: '2026-08-24', starts_at: '15:00', ends_at: '16:00', room: 'LH-105', reason: 'Pre-midterm revision' },
            status: 'pending',
          },
        ],
        total: 1,
      }),
    });
  });

  await page.route('**/api/v1/timetable/transfer-requests*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '51',
            session_id: '501',
            offering_id: '10',
            course_code: sampleOffering.course_code,
            held_on_ddmmyyyy: '17/08/2026',
            starts_at: '09:00',
            ends_at: '10:00',
            from_faculty_name: 'Dr. Aarav Sharma',
            to_faculty_name: 'Prof. Meera Krishnan',
            reason: 'BoS curriculum meeting',
            status: 'pending',
          },
        ],
        total: 1,
      }),
    });
  });

  await page.route('**/api/v1/timetable/reports/enhanced-attendance*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        summary: {
          planned_sessions: 12,
          completed_sessions: 4,
          attendance_marked_sessions: 4,
          pending_attendance_sessions: 8,
          total_attendance_marks: 160,
          present_count: 144,
          absent_count: 12,
          leave_count: 4,
          excused_count: 0,
          overall_attendance_percentage: '90.00',
          learner_attendance_blocked: false,
        },
        offerings: [
          {
            offering_id: '10',
            course_code: sampleOffering.course_code,
            course_title: sampleOffering.course_title,
            section_name: 'Division A',
            faculty_names: 'Dr. Aarav Sharma',
            planned_sessions: 12,
            completed_sessions: 4,
            attendance_marked_sessions: 4,
            pending_attendance_sessions: 8,
            topics_covered_count: 4,
            present_count: 144,
            absent_count: 12,
            leave_count: 4,
            excused_count: 0,
            attendance_percentage: '90.00',
          },
        ],
        session_register: [],
      }),
    });
  });
}

test.describe('Prompt 20: Timetable and sessions (timetable) Playwright Smoke Suite', () => {
  test('1. Autonomous College — Opens Manage Sessions, Calendar (Month/Week/Day), V3 Topic & Material Side Sheets, Course-wise & Teaching Hours, Session Rules, and Request Approval Panel', async ({
    page,
  }) => {
    await page.context().addCookies([
      { name: 'campus_session', value: 'demo-auto-session', domain: 'localhost', path: '/' },
    ]);
    await attachTimetableMocks(page, 'Autonomous');

    await page.goto('/timetable');
    await expect(page.locator('h1')).toContainText('Timetable and sessions');
    await expect(page.getByTestId('timetable-manage-sessions-panel')).toBeVisible();
    await expect(page.getByTestId('timetable-update-verification-card')).toBeVisible();
    await expect(page.getByTestId('timetable-semester-calendar')).toBeVisible();

    // Switch Calendar View across Month / Week / Day
    const viewGroup = page.getByRole('group', { name: 'Calendar view mode' });
    await viewGroup.getByRole('button', { name: 'month' }).click();
    await expect(page.getByText('Semester Session Calendar View (MONTH)')).toBeVisible();
    await viewGroup.getByRole('button', { name: 'day' }).click();
    await expect(page.getByText('Semester Session Calendar View (DAY)')).toBeVisible();

    // Open V3 Faculty Topic Selection side-sheet
    await page.getByRole('button', { name: /Select topics/i }).first().click();
    await expect(page.getByText('Faculty Topic Selection for Admin-Created Sessions – V3')).toBeVisible();
    await page.getByRole('button', { name: 'Cancel' }).click();

    // Open V3 Study Material Attachment side-sheet
    await page.getByRole('button', { name: /Study material/i }).first().click();
    await expect(page.getByText('Study Material Attachment in Assigned Courses – V3')).toBeVisible();
    await page.getByRole('button', { name: 'Close' }).click();

    // Open Custom-Timing Session Import side-sheet
    await page.getByRole('button', { name: 'Import sessions' }).click();
    await expect(
      page.getByText('Import Sessions (Alternative to Predefined Period Timings)')
    ).toBeVisible();
    await page.getByRole('button', { name: 'Cancel' }).click();

    // Navigate to Tab 2: Course-wise Sessions & Teaching Hours
    const nav = page.getByLabel('Timetable sections');
    await nav.getByRole('button', { name: 'Course-wise Sessions & Teaching Hours' }).click();
    await expect(page.getByTestId('timetable-courses-hours-panel')).toBeVisible();
    await expect(page.getByText('Consolidated Faculty Teaching Hours Report (Admin View)')).toBeVisible();

    // Navigate to Tab 3: Session Rules & Methodologies
    await nav.getByRole('button', { name: 'Session Rules & Methodologies' }).click();
    await expect(page.getByTestId('timetable-session-rules-panel')).toBeVisible();
    await expect(page.getByText('Restrict session overlapping access')).toBeVisible();
    await expect(page.getByText('Add / Modify Teaching Methodology')).toBeVisible();

    // Navigate to Tab 4: Session Requests & Enhanced Attendance
    await nav.getByRole('button', { name: 'Session Requests & Enhanced Attendance' }).click();
    await expect(page.getByTestId('timetable-requests-attendance-panel')).toBeVisible();
    await expect(page.getByText('View / Session Request Approval Panel')).toBeVisible();
    await expect(page.getByText('Enhanced Attendance Report – Academic Planning')).toBeVisible();
  });

  test('2. Affiliated College & 360px Mobile Viewport — Opens Timetable Admin Workspace and All Sub-module Views Cleanly', async ({
    page,
  }) => {
    await page.context().addCookies([
      { name: 'campus_session', value: 'demo-aff-session', domain: 'localhost', path: '/' },
    ]);
    await attachTimetableMocks(page, 'Affiliated');

    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/timetable');
    await expect(page.locator('h1')).toContainText('Timetable and sessions');
    await expect(page.getByTestId('timetable-manage-sessions-panel')).toBeVisible();
    await expect(
      page.getByTestId('timetable-manage-sessions-panel').getByText('DAASC Data Structures & Algorithms').first()
    ).toBeVisible();

    const nav = page.getByLabel('Timetable sections');
    await nav.getByRole('button', { name: 'Session Rules & Methodologies' }).click();
    await expect(page.getByTestId('timetable-session-rules-panel')).toBeVisible();
  });
});
