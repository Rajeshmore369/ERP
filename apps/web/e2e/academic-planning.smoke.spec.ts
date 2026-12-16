import { test, expect } from '@playwright/test';

async function attachAcademicPlanningMocks(page: any, collegeLabel: 'Autonomous' | 'Affiliated') {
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
              {
                code: 'academic_planning',
                name: 'Academic planning and attendance',
                path: '/academic-planning',
              },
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
    credits: '4.0',
    is_elective: false,
    is_experiential: false,
    department_id: '1',
    department_code: deptCode,
    term_id: '1',
    term_name: 'Semester 1',
    section_id: '1',
    section_name: 'Division A',
    program_id: '1',
    program_code: `BTECH-${deptCode}`,
    status: 'running',
    syllabus_edit_open: true,
    session_owner_name: 'Dr. Aarav Sharma',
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
    faculty_name: 'Dr. Aarav Sharma',
    owner_employee_id: '1',
    session_owner_name: 'Dr. Aarav Sharma',
    session_type: 'lecture',
    kind: 'lecture',
    held_on: '2026-08-18',
    held_on_ddmmyyyy: '18/08/2026',
    starts_at: '09:00',
    ends_at: '10:00',
    room: 'LH-101',
    teaching_method: 'Interactive Lecture & Chalk-and-Talk',
    virtual_provider: 'zoom',
    online_link: 'https://zoom.us/j/99000501',
    recording_url: 'https://recordings.campus-erp.edu.in/dsa-501.mp4',
    status: 'completed',
    is_beyond_syllabus: false,
    topics: [{ topic_id: '100', title: 'Asymptotic Complexity & Master Theorem', seq: 1 }],
    topics_and_units: [
      {
        unit_id: '1',
        unit_title: 'Unit 1: Asymptotic Analysis',
        topic_id: '100',
        topic_title: 'Asymptotic Complexity & Master Theorem',
      },
    ],
    mapped_course_outcomes: [{ id: '1', code: 'CO1', statement: 'Analyze asymptotic bounds.' }],
    mapped_learning_outcomes: [{ id: '1', code: 'LO1.1', statement: 'Apply Master Theorem.' }],
    materials: [{ id: '900', title: 'Unit 1 Handout (PDF)', url: 'https://campus-erp.edu.in/u1.pdf' }],
    attendance_status: 'L',
  };

  await page.route('**/api/v1/academic-planning/overview*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        kpis: {
          active_courses: 6,
          total_offerings: 6,
          total_sessions: 24,
          completed_sessions: 14,
          pending_transfers: 1,
          pending_student_leaves: 1,
          approved_student_leaves: 2,
          biometric_mapped_users: 42,
          active_notification_rules: 2,
          overall_attendance_pct: '88.50',
        },
        lookups: {
          academic_years: [{ id: '1', label: '2026-27', is_current: true }],
          terms: [{ id: '1', academic_year_id: '1', academic_year_label: '2026-27', name: 'Semester 1', seq: 1 }],
          departments: [{ id: '1', code: deptCode, name: `${tag} Department of ${deptCode}` }],
          programs: [{ id: '1', department_id: '1', code: `BTECH-${deptCode}`, name: `B.Tech ${deptCode}` }],
          offerings: [sampleOffering],
          employees: [
            { id: '1', person_id: '10', employee_code: 'FAC-001', full_name: 'Dr. Aarav Sharma' },
            { id: '2', person_id: '11', employee_code: 'FAC-002', full_name: 'Prof. Meera Krishnan' },
          ],
          students: [
            {
              id: '101',
              person_id: '201',
              admission_no: 'ADM-2026-001',
              roll_no: `${deptCode}-01`,
              erp_id: 'ERP-001',
              prn: 'PRN20260001',
              full_name: 'Deshmukh, Rohan Vikas',
            },
          ],
          leave_types: [{ id: '1', code: 'MEDICAL', label: 'Medical & Hospitalization Leave' }],
          teaching_methodologies: [{ id: '1', code: 'CHALK_TALK', label: 'Interactive Lecture & Chalk-and-Talk' }],
          syllabus_types: [{ id: '1', code: 'THEORY_UNIT', label: 'Theory Lecture Unit' }],
        },
      }),
    });
  });

  await page.route('**/api/v1/academic-planning/courses*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            offering_id: '10',
            course_id: '1',
            course_code: `${deptCode}-101`,
            course_title: `${tag} Data Structures & Algorithms`,
            course_kind: 'theory',
            credits: '4.0',
            is_elective: false,
            is_experiential: false,
            is_active: true,
            department_code: deptCode,
            term_name: 'Semester 1',
            section_name: 'Division A',
            session_owner_name: 'Dr. Aarav Sharma',
            session_owner_names: 'Dr. Aarav Sharma',
            syllabus_edit_open: true,
            enrolled_students: 45,
          },
        ],
        total: 1,
        page: 1,
        limit: 25,
      }),
    });
  });

  await page.route('**/api/v1/academic-planning/workload*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        workload: [
          {
            employee_id: '1',
            employee_code: 'FAC-001',
            faculty_name: 'Dr. Aarav Sharma',
            department_code: deptCode,
            assigned_courses_count: 2,
            lecture_sessions: 10,
            tutorial_sessions: 2,
            revision_sessions: 2,
            total_teaching_hours: '14.00',
          },
        ],
        assigned_courses: [
          {
            offering_id: '10',
            course_code: `${deptCode}-101`,
            course_title: `${tag} Data Structures & Algorithms`,
            term_name: 'Semester 1',
            section_name: 'Division A',
            assigned_faculty_name: 'Dr. Aarav Sharma',
            session_owner: 'Dr. Aarav Sharma',
          },
        ],
      }),
    });
  });

  await page.route('**/api/v1/academic-planning/offerings/*/dashboard*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        offering: sampleOffering,
        units: [
          {
            id: '1',
            course_id: '1',
            seq: 1,
            title: 'Unit 1: Asymptotic Complexity & Recurrences',
            planned_hours: '12.0',
            is_active: true,
            topics: [
              {
                id: '100',
                unit_id: '1',
                seq: 1,
                title: 'Asymptotic Complexity & Master Theorem',
                planned_hours: '4.0',
                teaching_method: 'Interactive Lecture',
                book_reference: 'CLRS 4th Ed.',
                is_beyond_syllabus: false,
                is_covered: true,
                is_active: true,
              },
            ],
          },
        ],
        course_outcomes: [
          {
            id: '1',
            course_id: '1',
            code: 'CO1',
            statement: 'Analyze asymptotic time and space complexity.',
            bloom_level: 4,
            target_pct: '70.00',
            is_active: true,
          },
        ],
        program_outcomes: [{ id: '1', code: 'PO1', kind: 'PO', statement: 'Engineering knowledge.' }],
        co_po_mappings: [
          {
            co_id: '1',
            co_code: 'CO1',
            po_id: '1',
            po_code: 'PO1',
            strength: 3,
            desired_strength: 3,
            justification: 'Direct algorithmic proof alignment.',
            is_published: true,
          },
        ],
        co_po_average_strength: '3.00',
        learning_outcomes: [
          {
            id: '1',
            course_id: '1',
            unit_id: '1',
            code: 'LO1.1',
            statement: 'Apply Master Theorem across divide-and-conquer recurrences.',
            bloom_level: 'Analyze (L4)',
            co_code: 'CO1',
            seq: 1,
            is_active: true,
          },
        ],
        course_objectives: [
          { id: '1', kind: 'course_objective', code: 'COBJ-1', statement: 'Build strong ADT foundations.', is_active: true },
        ],
        learning_objectives: [
          { id: '2', kind: 'learning_objective', code: 'LOBJ-1', statement: 'Verify recurrence bounds.', is_active: true },
        ],
        intellectual_skills: [
          { id: '3', kind: 'intellectual_skill', code: 'ISK-1', statement: 'Complexity trade-off evaluation.', is_active: true },
        ],
        motor_skills: [
          { id: '4', kind: 'motor_skill', code: 'MSK-1', statement: 'Live memory-profiler instrumentation.', is_active: true },
        ],
        students: [
          {
            student_id: '101',
            admission_no: 'ADM-2026-001',
            roll_no: `${deptCode}-01`,
            erp_id: 'ERP-001',
            prn: 'PRN20260001',
            structured_name: 'Deshmukh, Rohan Vikas',
            total_sessions: 10,
            present_count: 9,
            approved_leave_count: 1,
            absent_count: 0,
            attendance_pct: '90.00',
          },
        ],
      }),
    });
  });

  await page.route('**/api/v1/academic-planning/offerings/*/attendance-matrix*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        mode: 'ap',
        sessions: [{ id: '501', held_on: '2026-08-18', held_on_ddmmyyyy: '18/08/2026', session_type: 'lecture', is_blank: false }],
        students: [
          {
            student_id: '101',
            roll_no: `${deptCode}-01`,
            admission_no: 'ADM-2026-001',
            structured_name: 'Deshmukh, Rohan Vikas',
            present_count: 9,
            leave_count: 1,
            absent_count: 0,
            attendance_pct: '90.00',
            cells: [
              {
                session_id: '501',
                held_on: '2026-08-18',
                held_on_ddmmyyyy: '18/08/2026',
                ap_value: 'L',
                binary_value: 0,
              },
            ],
          },
        ],
        blank_sessions: [],
      }),
    });
  });

  await page.route('**/api/v1/academic-planning/sessions/*/attendance*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        session_id: '501',
        offering_id: '10',
        course_code: `${deptCode}-101`,
        course_title: `${tag} Data Structures & Algorithms`,
        held_on: '2026-08-18',
        held_on_ddmmyyyy: '18/08/2026',
        summary: { total_students: 1, present_count: 0, absent_count: 0, leave_count: 1, excused_count: 0, blank_count: 0 },
        students: [
          {
            student_id: '101',
            admission_no: 'ADM-2026-001',
            roll_no: `${deptCode}-01`,
            erp_id: 'ERP-001',
            prn: 'PRN20260001',
            structured_name: 'Deshmukh, Rohan Vikas',
            has_approved_leave: true,
            effective_status: 'L',
            binary_value: 0,
          },
        ],
      }),
    });
  });

  await page.route('**/api/v1/academic-planning/sessions*', async (route: any) => {
    if (route.request().url().includes('/attendance')) return route.fallback();
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ data: [sampleSession], total: 1, page: 1, limit: 25 }),
    });
  });

  await page.route('**/api/v1/academic-planning/polls*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            offering_id: '10',
            session_id: '501',
            question: 'Which recurrence case needs a tutorial walkthrough?',
            options: ['Master Theorem Case 2', 'Recursion-Tree Method'],
            total_votes: 18,
          },
        ],
        total: 1,
      }),
    });
  });

  await page.route('**/api/v1/academic-planning/transfer-requests*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            session_id: '501',
            course_code: `${deptCode}-101`,
            course_title: `${tag} Data Structures & Algorithms`,
            held_on_ddmmyyyy: '18/08/2026',
            starts_at: '09:00',
            ends_at: '10:00',
            from_faculty_name: 'Dr. Aarav Sharma',
            to_faculty_name: 'Prof. Meera Krishnan',
            reason: 'Board of Studies curriculum meeting',
            status: 'pending',
          },
        ],
        total: 1,
      }),
    });
  });

  await page.route('**/api/v1/academic-planning/calendar-events*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            title: `${tag} Mid-Semester Internal Assessment (CIA-1)`,
            kind: 'exam',
            department_code: deptCode,
            program_code: `BTECH-${deptCode}`,
            semester_no: 1,
            starts_on: '2026-09-14',
            ends_on: '2026-09-18',
            starts_on_ddmmyyyy: '14/09/2026',
            ends_on_ddmmyyyy: '18/09/2026',
            is_active: true,
            color_code: '#E3A21A',
          },
        ],
        total: 1,
      }),
    });
  });

  await page.route('**/api/v1/academic-planning/student-leaves*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            student_id: '101',
            student_name: 'Rohan Deshmukh',
            admission_no: 'ADM-2026-001',
            roll_no: `${deptCode}-01`,
            prn: 'PRN20260001',
            leave_type_label: 'Official Duty / Sports Representation',
            from_date: '2026-08-18',
            to_date: '2026-08-18',
            from_date_ddmmyyyy: '18/08/2026',
            to_date_ddmmyyyy: '18/08/2026',
            reason: 'Inter-University Coding Championship',
            status: 'approved',
            source: 'admin',
          },
        ],
        total: 1,
      }),
    });
  });

  await page.route('**/api/v1/academic-planning/biometric/student-course-report*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            offering_id: '10',
            course_code: `${deptCode}-101`,
            course_title: `${tag} Data Structures & Algorithms`,
            student_id: '101',
            student_name: 'Rohan Deshmukh',
            roll_no: `${deptCode}-01`,
            device_user_id: `STU-${deptCode}-2026A1`,
            biometric_punches_count: 9,
            present_sessions_count: 9,
          },
        ],
        total: 1,
      }),
    });
  });

  await page.route('**/api/v1/academic-planning/biometric*', async (route: any) => {
    if (route.request().url().includes('student-course-report')) return route.fallback();
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        devices: [{ id: '1', serial_no: `BIO-${tag}-LH101`, location_label: 'Lecture Hall LH-101', purpose: 'student' }],
        mappings: [
          {
            id: '1',
            person_id: '10',
            person_name: 'Dr. Aarav Sharma',
            device_serial_no: `BIO-${tag}-LH101`,
            device_user_id: `EMP-${deptCode}-01A`,
            context: 'academic',
          },
        ],
        recent_punches: [],
      }),
    });
  });

  await page.route('**/api/v1/academic-planning/reports/proposed-completion*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        by_session_type: [{ session_type: 'lecture', kind: 'lecture', proposed_count: 14, completed_count: 10, pending_count: 4, cancelled_count: 0, beyond_syllabus_sessions: 1 }],
        syllabus_completion: [{ course_id: '1', course_code: `${deptCode}-101`, course_title: `${tag} Data Structures & Algorithms`, total_topics: 8, covered_topics: 5, beyond_syllabus_topics: 1, completion_pct: '62.50' }],
        content_beyond_syllabus: [{ id: '199', course_code: `${deptCode}-101`, unit_title: 'Unit 1', topic_title: 'Cache-Oblivious B-Trees (Beyond Syllabus)', teaching_method: 'Research Seminar', book_reference: 'CLRS 4th Ed.', is_covered: true }],
        cancelled_sessions: [],
      }),
    });
  });

  await page.route('**/api/v1/academic-planning/reports/*', async (route: any) => {
    if (route.request().url().includes('proposed-completion')) return route.fallback();
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        report_key: 'master_attendance',
        remarks: 'Approved student leaves are recorded as Leave (L) and never treated as Absent (A).',
        rows: [
          {
            department_code: deptCode,
            program_code: `BTECH-${deptCode}`,
            course_code: `${deptCode}-101`,
            course_title: `${tag} Data Structures & Algorithms`,
            group_section_name: 'Division A',
            session_owner_name: 'Dr. Aarav Sharma',
            planned_sessions: 14,
            completed_sessions: 10,
            present_count: 410,
            leave_count: 12,
            absent_count: 28,
            attendance_pct: '91.11',
          },
        ],
      }),
    });
  });

  await page.route('**/api/v1/academic-planning/settings*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        general: {
          faculty_webapp_version: 'v2_and_v3',
          syllabus_selection_mode: 'automatic',
          student_name_format: 'last_first_middle',
          attendance_report_remarks: 'Minimum 75% cumulative attendance required.',
          count_approved_leave_as_attended: true,
          allow_faculty_calendar_overlap: true,
          biometric_session_config: { enabled: true, early_grace_minutes: 15, late_grace_minutes: 20 },
          sms_schedule_config: { enabled: true, cron: '0 18 * * 6', send_to_parent: true, send_to_student: true },
        },
        academic_rules: [
          { id: '1', rule_code: 'attendance_edit_window_hours', is_enabled: true, value: { hours: 48 } },
        ],
        lookups: [
          { id: '1', list_code: 'student_leave_type', code: 'MEDICAL', label: 'Medical & Hospitalization Leave', is_active: true },
        ],
        document_templates: [
          {
            id: '1',
            name: 'Official Academic Planning, OBE Matrix & Attendance Register',
            orientation: 'landscape',
            layout: { header_html: '<header>{{institute_name}}</header>', footer_html: '<footer>{{printed_timestamp}}</footer>' },
            is_default: true,
          },
        ],
        message_templates: [],
        notification_rules: [
          { id: '1', trigger: 'absent_today', threshold_pct: null, recipients: ['student', 'parent'], send_at: '17:30', is_active: true },
          { id: '2', trigger: 'below_threshold', threshold_pct: '75.00', recipients: ['student', 'parent'], send_at: '18:00', is_active: true },
        ],
      }),
    });
  });

  await page.route('**/api/v1/academic-planning/faculty/portal*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        faculty_webapp_version: 'v2_and_v3',
        assigned_courses: [
          {
            offering_id: '10',
            course_id: '1',
            course_code: `${deptCode}-101`,
            course_title: `${tag} Data Structures & Algorithms`,
            credits: '4.0',
            term_name: 'Semester 1',
            section_name: 'Division A',
            syllabus_edit_open: true,
            total_sessions: 14,
            completed_sessions: 10,
          },
        ],
        schedule: [sampleSession],
        yet_to_respond_transfers: [],
      }),
    });
  });

  await page.route('**/api/v1/academic-planning/student/portal*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        student_id: '101',
        outcome_visibility: { show_co_to_students: true, show_lo_to_students: true },
        summary: {
          total_marked_sessions: 10,
          present_sessions: 9,
          leave_sessions: 1,
          absent_sessions: 0,
          total_percentage: '90.00',
        },
        day_wise_calendar: [{ date: '2026-08-18', date_ddmmyyyy: '18/08/2026', present: 0, leave: 1, absent: 0 }],
        sessions_stream: [sampleSession],
        polls: [
          {
            id: '1',
            question: 'Which recurrence case needs a tutorial walkthrough?',
            options: ['Master Theorem Case 2', 'Recursion-Tree Method'],
          },
        ],
        leaves: [
          {
            id: '1',
            from_date_ddmmyyyy: '18/08/2026',
            to_date_ddmmyyyy: '18/08/2026',
            reason: 'Inter-University Coding Championship',
            status: 'approved',
          },
        ],
      }),
    });
  });

  await page.route('**/api/v1/academic-planning/parent/portal*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ward_student_id: '101',
        average_attendance_percentage: '90.00',
        attendance_summary: {
          total_marked_sessions: 10,
          present_sessions: 9,
          leave_sessions: 1,
          absent_sessions: 0,
          total_percentage: '90.00',
        },
        day_wise_calendar: [{ date: '2026-08-18', date_ddmmyyyy: '18/08/2026', present: 0, leave: 1, absent: 0 }],
        student_classes: [sampleSession],
      }),
    });
  });
}

test.describe('Prompt 21: Academic planning and attendance Smoke Suite', () => {
  test('opens Admin (all 6 tabs), Faculty, Student & Parent screens for Autonomous College', async ({ page }) => {
    await attachAcademicPlanningMocks(page, 'Autonomous');

    // 1. Admin Web (/academic-planning) — all 6 workspace tabs
    await page.goto('/academic-planning');
    await expect(page.getByRole('heading', { name: 'Academic planning and attendance' })).toBeVisible();

    const tab1 = page.getByTestId('ap-planning-dashboard-panel');
    await expect(tab1).toBeVisible();
    await expect(tab1).toContainText('DAIT Data Structures & Algorithms');
    await expect(tab1).toContainText('Dr. Aarav Sharma');

    await page.getByRole('button', { name: 'Course Dashboard (OBE & Skills)' }).click();
    const tab2 = page.getByTestId('ap-course-dashboard-panel');
    await expect(tab2).toBeVisible();
    await expect(tab2).toContainText('Unit 1: Asymptotic Complexity & Recurrences');

    await page.getByRole('button', { name: 'Sessions, Attendance & Transfers' }).click();
    const tab3 = page.getByTestId('ap-sessions-attendance-panel');
    await expect(tab3).toBeVisible();
    await expect(tab3).toContainText('18/08/2026');

    await page.getByRole('button', { name: 'Calendars, Leaves & Biometric' }).click();
    const tab4 = page.getByTestId('ap-calendar-leaves-biometric-panel');
    await expect(tab4).toBeVisible();
    await expect(tab4).toContainText('DAIT Mid-Semester Internal Assessment (CIA-1)');
    await expect(tab4).toContainText('STU-CSE-2026A1');

    await page.getByRole('button', { name: 'Reports Hub (V3)' }).click();
    const tab5 = page.getByTestId('ap-reports-v3-panel');
    await expect(tab5).toBeVisible();
    await expect(tab5).toContainText('Cache-Oblivious B-Trees (Beyond Syllabus)');

    await page.getByRole('button', { name: 'Settings & Auto Alerts (V3)' }).click();
    const tab6 = page.getByTestId('ap-settings-v3-panel');
    await expect(tab6).toBeVisible();
    await expect(tab6).toContainText('absent_today');

    // 2. Staff Self-Service & Faculty App Web (/faculty-academic-planning)
    await page.goto('/faculty-academic-planning');
    const facPanel = page.getByTestId('faculty-academic-planning-panel');
    await expect(facPanel).toBeVisible();
    await expect(facPanel).toContainText('DAIT Data Structures & Algorithms');

    // 3. Student Web & Student App (/student-academic-planning)
    await page.goto('/student-academic-planning');
    const stuPanel = page.getByTestId('student-academic-planning-panel');
    await expect(stuPanel).toBeVisible();
    await expect(page.getByTestId('student-total-attendance-pct')).toContainText('90.00%');
    await expect(stuPanel).toContainText('CO1');
    await expect(stuPanel).toContainText('LO1.1');

    // 4. Parent App Web (/parent-academic-planning)
    await page.goto('/parent-academic-planning');
    const parPanel = page.getByTestId('parent-academic-planning-panel');
    await expect(parPanel).toBeVisible();
    await expect(page.getByTestId('parent-average-attendance-pct')).toContainText('90.00%');
  });

  test('renders responsive 360px screens across Admin, Faculty, Student & Parent for Affiliated College', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await attachAcademicPlanningMocks(page, 'Affiliated');

    await page.goto('/academic-planning');
    await expect(page.getByTestId('ap-planning-dashboard-panel')).toContainText('DAASC Data Structures & Algorithms');

    await page.goto('/faculty-academic-planning');
    await expect(page.getByTestId('faculty-academic-planning-panel')).toContainText('IT-101');

    await page.goto('/student-academic-planning');
    await expect(page.getByTestId('student-academic-planning-panel')).toContainText('18/08/2026');

    await page.goto('/parent-academic-planning');
    await expect(page.getByTestId('parent-academic-planning-panel')).toContainText('Leave (L)');
  });
});
