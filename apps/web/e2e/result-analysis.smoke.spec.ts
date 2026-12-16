import { test, expect } from '@playwright/test';

async function attachResultAnalysisMocks(
  page: any,
  collegeLabel: 'Autonomous' | 'Affiliated',
  moduleEnabled = true
) {
  const tag = collegeLabel === 'Autonomous' ? 'DAIT' : 'DAASC';
  const deptCode = collegeLabel === 'Autonomous' ? 'CSE' : 'IT';
  const erp1 = `ERP-${deptCode}-001`;
  const erp2 = `ERP-${deptCode}-002`;
  const prn1 = `PRN2026${deptCode}001`;
  const prn2 = `PRN2026${deptCode}002`;

  await page.route('**/api/v1/me', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        userId: '1',
        displayName: `${tag} Academic Dean`,
        roles: ['College admin'],
      }),
    });
  });

  await page.route('**/api/v1/me/navigation', async (route: any) => {
    const modules = [
      { code: 'course_management', name: 'Courses', path: '/course-management' },
      { code: 'question_bank', name: 'Question bank', path: '/question-bank' },
      ...(moduleEnabled ? [{ code: 'result_analysis', name: 'Result analysis', path: '/result-analysis' }] : []),
    ];
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        suites: [
          {
            suite: 'academics',
            label: 'Academics & Learning',
            modules,
          },
        ],
      }),
    });
  });

  const sampleExam = {
    id: '201',
    term_id: '1',
    term_name: 'Semester 4',
    offering_id: '1',
    name: `${tag} Internal Unit Test 1 (Theory) — Trees & Shortest Paths`,
    category: 'internal',
    subject_kind: 'theory',
    scheme: 'regular',
    mode: 'offline',
    status: 'published',
    show_result_to_students: true,
    is_active: true,
    paper_id: '301',
    max_marks: '20.00',
    pass_marks: '8.00',
    duration_min: 60,
    course_id: '1',
    course_code: `${deptCode}-401`,
    course_title: `${tag} Design & Analysis of Algorithms`,
    question_count: 2,
    graded_count: 2,
    show_marks_without_decimal: true,
    instructions: 'Attempt all questions across Section A and Section B.',
    sections: [
      { id: 'sec_a', title: 'Section A — Objective' },
      { id: 'sec_b', title: 'Section B — Analytical' },
    ],
    attachments: [{ file_id: '701', file_name: 'ut1_marking_scheme_and_rubric.pdf' }],
    paper_sets: [{ id: '401', paper_id: '301', label: 'A' }],
    questions: [
      {
        set_id: '401',
        question_id: '501',
        seq: 1,
        qtype: 'mcq_single',
        body: 'Which data structure gives O(log n) extract-min in Dijkstra shortest path?',
        co_code: 'CO1',
        bloom_level: 2,
        difficulty: 2,
        marks: '5.00',
        marks_without_decimal: '5',
      },
      {
        set_id: '401',
        question_id: '502',
        seq: 2,
        qtype: 'descriptive',
        body: 'Trace shortest-path relaxations on the attached digraph figure.',
        co_code: 'CO2',
        bloom_level: 4,
        difficulty: 4,
        marks: '15.00',
        marks_without_decimal: '15',
        image_file_name: 'dijkstra_weighted_digraph_fig1.png',
        image_px: { width: 360, height: 180 },
      },
    ],
    activities: [
      { step: 'Exam Module Created', completed: true },
      { step: 'Question Paper Configured', completed: true },
      { step: 'Marks Entered', completed: true },
      { step: 'Result Published to Students', completed: true },
    ],
  };

  await page.route('**/api/v1/result-analysis/overview*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        kpis: {
          total_offerings: 1,
          total_exams: 2,
          published_exams: 2,
          total_result_sheets: 1,
          published_result_sheets: 1,
          pending_update_requests: 1,
          active_templates: 1,
          avg_co_attainment: '2.45',
          overall_pass_percentage: '100.00',
        },
        top_rank_holders: [
          {
            rank: 1,
            student_id: '1',
            student_name: `${tag} Aarav Sharma`,
            erp_id: erp1,
            prn: prn1,
            roll_no: '01',
            section_name: 'Division A',
            program_code: `BTECH-${deptCode}`,
            exams_appeared: 2,
            obtained_marks: '28.50',
            max_marks: '30.00',
            percentage: '95.00',
          },
          {
            rank: 2,
            student_id: '2',
            student_name: `${tag} Diya Nair`,
            erp_id: erp2,
            prn: prn2,
            roll_no: '02',
            section_name: 'Division A',
            program_code: `BTECH-${deptCode}`,
            exams_appeared: 2,
            obtained_marks: '25.00',
            max_marks: '30.00',
            percentage: '83.33',
          },
        ],
        group_list: [
          {
            section_id: '1',
            section_name: 'Division A',
            term_name: 'Semester 4',
            program_code: `BTECH-${deptCode}`,
            department_name: `Department of ${deptCode}`,
            student_count: 60,
            offerings_count: 1,
            exams_count: 2,
            published_result_sheets: 1,
          },
        ],
        course_list: [
          {
            offering_id: '1',
            course_id: '1',
            course_code: `${deptCode}-401`,
            course_title: `${tag} Design & Analysis of Algorithms`,
            course_kind: 'theory',
            credits: '4.0',
            term_name: 'Semester 4',
            section_name: 'Division A',
            faculty_names: 'Dr. Ananya Rao',
            exams_count: 2,
            published_exams_count: 2,
            published_sheets_count: 1,
            last_marks_update_at_ist: '14/12/2026, 18:00:00',
          },
        ],
        lookups: {
          departments: [{ id: '1', code: deptCode, name: `Department of ${deptCode}` }],
          programs: [{ id: '1', code: `BTECH-${deptCode}`, name: `B.Tech ${deptCode}` }],
          terms: [{ id: '1', name: 'Semester 4', academic_year_label: '2026-27' }],
          sections: [{ id: '1', name: 'Division A', term_name: 'Semester 4', program_code: `BTECH-${deptCode}` }],
          offerings: [
            {
              id: '1',
              course_id: '1',
              course_code: `${deptCode}-401`,
              course_title: `${tag} Design & Analysis of Algorithms`,
              term_name: 'Semester 4',
            },
          ],
          users: [{ id: '2', username: 'ananya@college.edu', full_name: 'Dr. Ananya Rao' }],
          templates: [
            {
              id: '1',
              name: 'Standard Semester CIE Result Analysis Template',
              is_active: true,
              modules: [{ id: 'ut1', name: 'Unit Test 1', max: 20, kind: 'theory', is_active: true }],
            },
          ],
          column_types: [{ id: '1', code: 'summation', label: 'Summation (Total)', is_active: true }],
          course_outcomes: [
            { id: '1', course_id: '1', code: 'CO1', statement: 'Analyze tree structures' },
            { id: '2', course_id: '1', code: 'CO2', statement: 'Prove shortest path optimality' },
          ],
        },
      }),
    });
  });

  await page.route('**/api/v1/result-analysis/exams?*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ data: [sampleExam], total: 1, page: 1, limit: 100, totalPages: 1 }),
    });
  });

  await page.route('**/api/v1/result-analysis/exams/201', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(sampleExam),
    });
  });

  await page.route('**/api/v1/result-analysis/exams/201/paper-quality*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        exam_id: '201',
        quality_index_label: 'Balanced OBE Higher-Order Paper',
        higher_order_thinking_pct: '75.00',
        bloom_distribution: [
          { level: 2, label: 'L2: Understand', question_count: 1, percentage: '25.00' },
          { level: 4, label: 'L4: Analyze', question_count: 1, percentage: '75.00' },
        ],
        co_coverage: [
          { co_code: 'CO1', marks: '5.00', percentage: '25.00' },
          { co_code: 'CO2', marks: '15.00', percentage: '75.00' },
        ],
        difficulty_balance: [
          { band: 'Moderate', percentage: '25.00' },
          { band: 'Hard / Analytical', percentage: '75.00' },
        ],
      }),
    });
  });

  await page.route('**/api/v1/result-analysis/exams/201/question-wise-analysis*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        exam: {
          id: '201',
          offering_id: '1',
          name: sampleExam.name,
          course_code: `${deptCode}-401`,
          term_name: 'Semester 4',
          max_marks: '20.00',
          score_out_of: '20.00',
          last_marks_update_at_ist: '14/12/2026, 18:00:00',
        },
        kpis: {
          total_students: 2,
          graded_count: 2,
          absent_count: 0,
          slow_learners_count: 1,
          advanced_learners_count: 1,
          target_threshold_pct: 60,
        },
        questions: [
          {
            question_id: '501',
            seq: 1,
            body: sampleExam.questions[0].body,
            max_marks: '5.00',
            co_code: 'CO1',
            bloom_level: 2,
            attempted_students: 2,
            students_above_target: 1,
            average_marks: '3.50',
            attainment_percentage: '50.00',
          },
          {
            question_id: '502',
            seq: 2,
            body: sampleExam.questions[1].body,
            max_marks: '15.00',
            co_code: 'CO2',
            bloom_level: 4,
            attempted_students: 2,
            students_above_target: 1,
            average_marks: '9.50',
            attainment_percentage: '50.00',
          },
        ],
        students: [
          {
            student_id: '1',
            student_name: `${tag} Aarav Sharma`,
            erp_id: erp1,
            prn: prn1,
            roll_no: '01',
            status: 'graded',
            question_scores: { '501': '5.00', '502': '14.00' },
            total_marks: '19.00',
            scaled_score: '19.00',
            percentage: '95.00',
            learner_level: 'Advanced Learner',
            learner_category: 'advanced',
          },
          {
            student_id: '2',
            student_name: `${tag} Rohan Slow`,
            erp_id: erp2,
            prn: prn2,
            roll_no: '02',
            status: 'graded',
            question_scores: { '501': '2.00', '502': '5.00' },
            total_marks: '7.00',
            scaled_score: '7.00',
            percentage: '35.00',
            learner_level: 'Slow Learner',
            learner_category: 'slow',
          },
        ],
        short_attainment_report: [
          {
            co_code: 'CO1',
            co_statement: 'Analyze tree structures',
            question_count: 1,
            total_co_marks: '5.00',
            evaluated_students: 2,
            students_meeting_target: 1,
            direct_attainment_pct: '50.00',
            co_final_attainment_pct: '56.00',
            attainment_level: 1,
          },
        ],
      }),
    });
  });

  const sampleSheet = {
    id: '801',
    offering_id: '1',
    template_id: '1',
    title: `${tag} Semester CIE Consolidated Overview`,
    course_code: `${deptCode}-401`,
    course_title: `${tag} Design & Analysis of Algorithms`,
    term_name: 'Semester 4',
    round_off: 0,
    score_out_of: '25.00',
    is_published: true,
    published_at_ist: '14/12/2026, 12:00:00',
    last_marks_update_at_ist: '14/12/2026, 18:00:00',
    exam_columns: [{ exam_id: '201', name: 'Unit Test 1 (Theory)', max_marks: '20.00', considered: true }],
    derived_columns: {
      summation: true,
      average: true,
      highest: true,
      second_highest: true,
      attendance: true,
      score_out_of: true,
    },
    students: [
      {
        student_id: '1',
        student_name: `${tag} Aarav Sharma`,
        erp_id: erp1,
        roll_no: '01',
        exam_scores: { '201': { display: '19' } },
        summation: '19',
        average: '19',
        highest: '19',
        second_highest: '19',
        attendance_pct: '94.00',
        score_out_of_value: '24',
      },
    ],
  };

  await page.route('**/api/v1/result-analysis/result-sheets*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ data: [sampleSheet], total: 1 }),
    });
  });

  await page.route('**/api/v1/result-analysis/result-sheets/801*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(sampleSheet),
    });
  });

  await page.route('**/api/v1/result-analysis/result-update-requests*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '901',
            result_sheet_id: '801',
            course_code: `${deptCode}-401`,
            result_sheet_title: sampleSheet.title,
            requested_by_name: 'Dr. Ananya Rao',
            reason: 'Incorporate approved medical re-test marks.',
            status: 'pending',
          },
        ],
        total: 1,
      }),
    });
  });

  await page.route('**/api/v1/result-analysis/outcomes*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        offering_id: '1',
        course_code: `${deptCode}-401`,
        po_columns: [
          { id: '1', code: 'PO1' },
          { id: '2', code: 'PO2' },
        ],
        co_po_attainment_matrix: [
          {
            co_id: '1',
            co_code: 'CO1',
            co_final_value: '2.45',
            co_final_pct: '81.67',
            po_cells: { PO1: { attainment: '2.45' }, PO2: { attainment: '1.63' } },
            average_po_attainment: '2.04',
          },
        ],
        average_po_attainment: { PO1: '2.45', PO2: '1.63' },
        overall_average_po_attainment: '2.04',
      }),
    });
  });

  await page.route('**/api/v1/result-analysis/exam-monitoring*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        templates: [
          {
            id: '1',
            name: 'Standard Semester CIE Result Analysis Template',
            is_active: true,
            assigned_users_count: 1,
            modules: [{ id: 'ut1', name: 'Unit Test 1 (Theory)', max: 20, kind: 'theory', is_active: true }],
          },
        ],
        monitoring_rows: [
          {
            offering_id: '1',
            course_code: `${deptCode}-401`,
            course_title: `${tag} Design & Analysis of Algorithms`,
            faculty_names: 'Dr. Ananya Rao',
            template_name: 'Standard Semester CIE Result Analysis Template',
            created_exams: 2,
            expected_modules_count: 2,
            marks_entered_exams: 2,
            completion_pct: 100,
          },
        ],
      }),
    });
  });

  await page.route('**/api/v1/result-analysis/settings', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        general_settings: { default_score_out_of: '25.00', default_round_off: 0 },
        document_templates: [{ id: '1', name: 'Generalized Question Paper Template', kind: 'question_paper' }],
        column_types: [{ id: '1', code: 'summation', label: 'Summation (Total)', is_active: true }],
        screen_preferences: [],
      }),
    });
  });

  await page.route('**/api/v1/result-analysis/reports*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        faculty_wise_report: [
          {
            employee_id: '1',
            faculty_name: 'Dr. Ananya Rao',
            department_code: deptCode,
            offerings_count: 1,
            exams_count: 2,
            evaluated_attempts: 60,
            pass_percentage: '95.00',
            average_score_pct: '78.50',
            avg_co_attainment: '2.45',
          },
        ],
        semester_wise_report: [
          {
            term_id: '1',
            term_name: 'Semester 4',
            academic_year_label: '2026-27',
            courses_count: 1,
            exams_count: 2,
            published_sheets_count: 1,
            pass_percentage: '95.00',
            distinction_or_advanced_count: 24,
            slow_learner_count: 3,
          },
        ],
        consolidated_group_report: {
          group: { section_id: '1', section_name: 'Division A', program_code: `BTECH-${deptCode}`, term_name: 'Semester 4' },
          courses: [{ offering_id: '1', course_code: `${deptCode}-401` }],
          students: [
            {
              rank: 1,
              student_id: '1',
              roll_no: '01',
              erp_id: erp1,
              student_name: `${tag} Aarav Sharma`,
              course_scores: { '1': { obtained: '19.00', max: '20.00' } },
              grand_obtained: '19.00',
              grand_max: '20.00',
              overall_percentage: '95.00',
              result_status: 'PASS',
            },
          ],
        },
      }),
    });
  });

  await page.route('**/api/v1/result-analysis/faculty/portal*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        faculty: { full_name: 'Dr. Ananya Rao' },
        courses: [
          {
            offering_id: '1',
            course_code: `${deptCode}-401`,
            course_title: `${tag} Design & Analysis of Algorithms`,
            term_name: 'Semester 4',
            exams_count: 2,
            published_sheets_count: 1,
          },
        ],
        exams: [sampleExam],
        result_sheets: [sampleSheet],
        templates: [],
      }),
    });
  });

  const studentPortalPayload = {
    student: {
      id: '1',
      full_name: `${tag} Aarav Sharma`,
      erp_id: erp1,
      prn: prn1,
      roll_no: '01',
    },
    summary: {
      published_exams_count: 1,
      published_sheets_count: 1,
      overall_percentage: '95.00',
      learner_level: 'Advanced Learner',
      grade: 'A',
    },
    exam_results: [
      {
        exam_id: '201',
        exam_name: sampleExam.name,
        course_code: `${deptCode}-401`,
        course_title: `${tag} Design & Analysis of Algorithms`,
        term_name: 'Semester 4',
        max_marks: '20.00',
        attempt_status: 'graded',
        total_marks: '19.00',
        percentage: '95.00',
        learner_level: 'Advanced Learner',
        grade: 'A',
        passed: true,
        question_breakdown: [
          { seq: 1, co_code: 'CO1', obtained_marks: '5.00', max_marks: '5.00' },
          { seq: 2, co_code: 'CO2', obtained_marks: '14.00', max_marks: '15.00' },
        ],
      },
    ],
    published_result_sheets: [
      {
        result_sheet_id: '801',
        title: sampleSheet.title,
        course_code: `${deptCode}-401`,
        score_out_of: '25.00',
        student_row: sampleSheet.students[0],
      },
    ],
    co_attainment_summary: [],
  };

  await page.route('**/api/v1/result-analysis/student/portal*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(studentPortalPayload),
    });
  });

  await page.route('**/api/v1/result-analysis/parent/portal*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        wards: [studentPortalPayload.student],
        selected_ward: studentPortalPayload.student,
        ...studentPortalPayload,
      }),
    });
  });
}

test.describe('Prompt 26: Result analysis Smoke Suite', () => {
  test.setTimeout(60000);

  test('opens all 6 Admin Web tabs, Top 3 Rank Holders, Paper Quality Report, Unpublish Requests, Average PO Matrix, Eye Inspector & Reports for Autonomous College', async ({
    page,
  }) => {
    await attachResultAnalysisMocks(page, 'Autonomous');

    await page.goto('/result-analysis');
    await expect(page.getByRole('heading', { name: 'Result analysis', exact: true })).toBeVisible();

    // 1. Overview, Top 3 Rank Holders, Group List & Course List
    const topRanks = page.getByTestId('ra-top-rank-holders');
    await expect(topRanks).toContainText('DAIT Aarav Sharma');
    await expect(topRanks).toContainText('95.00%');

    // Full-screen toggle
    await page.getByRole('button', { name: 'Full screen view' }).click();
    await expect(page.getByRole('button', { name: 'Exit full screen' })).toBeVisible();
    await page.getByRole('button', { name: 'Exit full screen' }).click();

    // 2. Exam Modules & Question Paper Builder + Paper Quality Report + Custom Image Pixel Dimensions
    await page.getByRole('tab', { name: 'Exam modules & question paper' }).click();
    const qpPanel = page.getByTestId('ra-question-paper-builder');
    await expect(qpPanel).toContainText('360px × 180px');
    await page.getByRole('button', { name: 'View paper quality report' }).click();
    await expect(page.getByTestId('ra-paper-quality-report')).toContainText('Balanced OBE Higher-Order Paper');

    // 3. Question-wise Analysis, Student Performance & CO Final Attainment %
    await page.getByRole('tab', { name: 'Question-wise & performance' }).click();
    await expect(page.getByTestId('ra-question-wise-panel')).toContainText('DAIT Aarav Sharma');
    await page.getByRole('button', { name: 'Short & detailed CO attainment' }).click();
    await expect(page.getByTestId('ra-co-attainment-panel')).toContainText('56.00%');

    // 4. Result Sheets, Result Update Request (For Unpublish) & Average PO Attainment Calculation
    await page.getByRole('tab', { name: 'Result sheets & outcomes' }).click();
    await expect(page.getByTestId('ra-unpublish-requests-panel')).toContainText('Incorporate approved medical re-test marks.');
    await expect(page.getByTestId('ra-outcome-matrix-panel')).toContainText('Average PO Attainment Calculation');
    await expect(page.getByTestId('ra-outcome-matrix-panel')).toContainText('2.04');

    // 5. Exam Monitoring, Settings & Eye Icon Template Inspector
    await page.getByRole('tab', { name: 'Exam monitoring & settings' }).click();
    const monPanel = page.getByTestId('ra-monitoring-settings-panel');
    await expect(monPanel).toContainText('Standard Semester CIE Result Analysis Template');
    await page.getByRole('button', { name: /View template Standard Semester CIE/ }).click();
    await expect(page.getByRole('dialog')).toContainText('Configured modules in template');
    await page.keyboard.press('Escape');

    // 6. Reports (Faculty-wise, Semester-wise, Consolidated Group-wise)
    await page.getByRole('tab', { name: 'Reports' }).click();
    const repPanel = page.getByTestId('ra-reports-panel');
    await expect(repPanel).toContainText('Dr. Ananya Rao');
    await expect(repPanel).toContainText('Consolidated result analysis group-wise report');
  });

  test('verifies Faculty Portal, Student Web, 360px Student App, and 360px Parent App for Affiliated College', async ({
    page,
  }) => {
    await attachResultAnalysisMocks(page, 'Affiliated');

    // 1. Faculty Exam Management Portal
    await page.goto('/faculty-result-analysis');
    const facPanel = page.getByTestId('faculty-result-analysis-panel');
    await expect(facPanel).toContainText('DAASC Design & Analysis of Algorithms');
    await page.getByRole('button', { name: 'Expand' }).click();
    await expect(page.getByRole('button', { name: 'Collapse view' })).toBeVisible();

    // 2. Student Web Results
    await page.goto('/student-results');
    const stuWeb = page.getByTestId('student-results-web-panel');
    await expect(stuWeb).toContainText('DAASC Aarav Sharma');
    await expect(stuWeb).toContainText('95.00%');

    // 3. 360px Mobile Student App & Parent App
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/student-app-result-analysis');
    await expect(page.getByTestId('student-app-result-analysis-panel')).toContainText('Advanced Learner');

    await page.goto('/parent-result-analysis');
    await expect(page.getByTestId('parent-app-result-analysis-panel')).toContainText('Ward Overall Internal Performance');
  });

  test('hides Result Analysis navigation entries cleanly when module is switched off', async ({ page }) => {
    await attachResultAnalysisMocks(page, 'Autonomous', false);
    await page.goto('/question-bank');
    await expect(page.getByRole('link', { name: 'Result analysis' })).toHaveCount(0);
  });
});
