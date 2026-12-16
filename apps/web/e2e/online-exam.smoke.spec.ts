import { test, expect } from '@playwright/test';

async function attachOnlineExamMocks(
  page: any,
  collegeLabel: 'Autonomous' | 'Affiliated',
  moduleEnabled = true
) {
  const tag = collegeLabel === 'Autonomous' ? 'DAIT' : 'DAASC';
  const deptCode = collegeLabel === 'Autonomous' ? 'CSE' : 'IT';
  const erpId = `ERP-${deptCode}-001`;
  const prn = `PRN2026${deptCode}0001`;

  await page.route('**/api/v1/me', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        userId: '1',
        displayName: `Online Exam Coordinator (${collegeLabel})`,
        roles: ['College admin'],
      }),
    });
  });

  await page.route('**/api/v1/me/navigation', async (route: any) => {
    const modules = [
      { code: 'course_management', name: 'Courses', path: '/course-management' },
      { code: 'question_bank', name: 'Question bank', path: '/question-bank' },
      ...(moduleEnabled ? [{ code: 'online_exam', name: 'Online exams', path: '/online-exam' }] : []),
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
    id: '10',
    term_id: '1',
    term_name: 'Semester 1',
    academic_year_label: '2026-27',
    name: `${tag} Online Proctored Objective Quiz 1 — Heaps & Shortest Paths`,
    category: 'quiz',
    scheme: 'regular',
    mode: 'online',
    status: 'published',
    offering_id: '1',
    course_id: '1',
    course_code: `${deptCode}-101`,
    course_title: `${tag} Data Structures & Algorithms`,
    show_result_to_students: true,
    proctoring: true,
    requires_model_answer: true,
    paper_id: '100',
    duration_min: 30,
    max_marks: '10.00',
    pass_marks: '4.00',
    question_count: 5,
    allocated_marks: '10.00',
    sets_count: 2,
    assignments_count: 2,
    attempts_count: 3,
    completed_attempts_count: 3,
    proctor_events_count: 2,
    primary_paper: {
      id: '100',
      exam_id: '10',
      offering_id: '1',
      duration_min: 30,
      max_marks: '10.00',
      pass_marks: '4.00',
      settings: {
        shuffle_questions: true,
        shuffle_answers: true,
        instructions: 'Answer all objective questions. Objective answers are auto-scored upon submit.',
      },
    },
    paper_sets: [
      { id: '201', paper_id: '100', label: 'A', question_count: 5, allocated_marks: '10.00' },
      { id: '202', paper_id: '100', label: 'B', question_count: 5, allocated_marks: '10.00' },
    ],
  };

  await page.route('**/api/v1/online-exam/overview*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        kpis: {
          total_online_exams: 2,
          active_published_exams: 2,
          draft_exams: 0,
          proctored_exams: 1,
          remedial_or_assignment_exams: 1,
          total_assignments: 2,
          total_attempts: 3,
          completed_attempts: 3,
          in_progress_attempts: 0,
          passed_attempts: 2,
          total_proctor_events: 2,
          learner_rules_count: 1,
          pass_rate_pct: '66.67',
        },
        recent_exams: [sampleExam],
        bloom_master: [
          { id: '1', code: '1', level: 1, label: 'L1: Remember', sort_order: 1, is_active: true },
          { id: '2', code: '2', level: 2, label: 'L2: Understand', sort_order: 2, is_active: true },
          { id: '4', code: '4', level: 4, label: 'L4: Analyze', sort_order: 4, is_active: true },
        ],
        lookups: {
          departments: [{ id: '1', code: deptCode, name: `${tag} Department of ${deptCode}` }],
          terms: [{ id: '1', name: 'Semester 1', seq: 1, academic_year_label: '2026-27' }],
          courses: [{ id: '1', code: `${deptCode}-101`, title: `${tag} Data Structures & Algorithms` }],
          offerings: [
            {
              id: '1',
              course_id: '1',
              course_code: `${deptCode}-101`,
              course_title: `${tag} Data Structures & Algorithms`,
              term_id: '1',
              term_name: 'Semester 1',
            },
          ],
          sections: [{ id: '1', name: 'Division A', term_name: 'Semester 1', student_count: 45 }],
          students: [
            { id: '1', full_name: `${tag} Ananya Kulkarni`, erp_id: erpId, prn, roll_no: `${deptCode}-01` },
          ],
          course_outcomes: [{ id: '1', course_id: '1', code: 'CO1', statement: 'Analyze tree structures.' }],
          performance_indicators: [{ id: '1', code: '1.1.1', statement: 'Derive tight complexity bounds.' }],
          learner_level_rules: [],
        },
      }),
    });
  });

  await page.route('**/api/v1/online-exam/exams/10/details', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        exam: sampleExam,
        paper_blueprint: {
          paper: sampleExam.primary_paper,
          available_sets: sampleExam.paper_sets,
          question_count: 5,
          allocated_marks: '10.00',
          co_marks_breakdown: [{ co_code: 'CO1', marks: '10.00' }],
          bloom_marks_breakdown: [{ bloom_label: 'L4: Analyze', marks: '10.00' }],
          questions: [],
        },
        assignment_and_proctoring: {
          proctoring_enabled: true,
          student_summary: {
            total_assigned_students: 45,
            submitted_or_graded_count: 3,
            total_proctor_events: 2,
          },
          students_preview: [
            {
              student_id: '1',
              student_name: `${tag} Ananya Kulkarni`,
              erp_id: erpId,
              prn,
              attempt_status: 'graded',
              total_marks: '10.00',
              proctor_events_count: 2,
            },
          ],
        },
        result_and_learner_analysis: {
          kpis: {
            completed_attempts: 3,
            average_score: '6.00',
            average_percentage: '60.00',
            pass_percentage: '66.67',
            slow_learners_count: 1,
            average_learners_count: 1,
            advanced_learners_count: 1,
          },
          question_wise_analysis: [
            {
              question_id: '1',
              seq: 1,
              body: `${tag} Tight bottom-up binary heap construction complexity`,
              accuracy_pct: '100.00',
            },
          ],
          remedial_assignments: [{ assignment_id: '90', remedial_exam_name: 'Remedial Online Assignment' }],
        },
      }),
    });
  });

  await page.route('**/api/v1/online-exam/exams/10/assign-dashboard*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        exam_id: '10',
        exam_name: sampleExam.name,
        course_code: `${deptCode}-101`,
        course_title: sampleExam.course_title,
        term_name: 'Semester 1',
        proctoring_enabled: true,
        proctoring_policy_note: 'Proctoring events are logged for faculty review and never auto-fail a student.',
        proctoring_config: { snapshot_interval_sec: 120, warn_on_tab_switch: true, warn_on_fullscreen_exit: true },
        assignment_rules: [],
        student_summary: {
          total_assigned_students: 3,
          not_started_count: 0,
          in_progress_count: 0,
          submitted_or_graded_count: 3,
          absent_count: 0,
          proctor_flagged_students: 1,
          total_proctor_events: 2,
        },
        students: [
          {
            student_id: '1',
            student_name: `${tag} Ananya Kulkarni`,
            erp_id: erpId,
            prn,
            roll_no: `${deptCode}-01`,
            admission_no: 'ADM-001',
            section_name: 'Division A',
            attempt_status: 'graded',
            total_marks: '10.00',
            proctor_events_count: 2,
            tab_switches: 1,
            fullscreen_exits: 0,
            face_alerts: 0,
            snapshots: 1,
          },
        ],
      }),
    });
  });

  await page.route('**/api/v1/online-exam/exams/10', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(sampleExam),
    });
  });

  await page.route('**/api/v1/online-exam/exams?*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ data: [sampleExam], total: 1, page: 1, limit: 20, totalPages: 1 }),
    });
  });

  await page.route('**/api/v1/online-exam/paper-questions*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            set_id: '201',
            set_label: 'A',
            question_id: '1',
            seq: 1,
            marks: '2.00',
            qtype: 'mcq_single',
            body: `${tag} What is the tight bottom-up binary heap construction complexity?`,
            co_code: 'CO1',
            pi_code: '1.1.1',
            bloom_level: 4,
            bloom_label: 'L4: Analyze',
            shuffle_answers: true,
          },
        ],
        total: 1,
      }),
    });
  });

  await page.route('**/api/v1/online-exam/questions*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ data: [], total: 0 }),
    });
  });

  await page.route('**/api/v1/online-exam/exam-assignments*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '50',
            exam_id: '11',
            exam_name: `${tag} Remedial Online Assignment — Trees & Shortest Paths`,
            course_code: `${deptCode}-101`,
            student_id: '3',
            student_name: `${tag} Rohan Deshmukh`,
            erp_id: `ERP-${deptCode}-003`,
            prn: `PRN2026${deptCode}0003`,
            is_remedial: true,
            opens_at_ist: '14/12/2026, 09:00:00',
            closes_at_ist: '28/12/2026, 23:00:00',
          },
        ],
        total: 1,
      }),
    });
  });

  await page.route('**/api/v1/online-exam/proctor-events*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            attempt_id: '501',
            exam_name: sampleExam.name,
            student_name: `${tag} Ananya Kulkarni`,
            erp_id: erpId,
            prn,
            kind: 'tab_switch',
            attempt_status: 'graded',
            at_ist: '14/12/2026, 15:20:00',
          },
        ],
        total: 1,
      }),
    });
  });

  await page.route('**/api/v1/online-exam/result-analysis*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        exam: sampleExam,
        rule: {
          id: '1',
          module_code: 'online_exam',
          offering_id: '1',
          remedial_assignment: true,
          levels: [
            { name: 'slow', label: 'Slow Learner', min_pct: 0, max_pct: 40 },
            { name: 'average', label: 'Average Learner', min_pct: 40.01, max_pct: 74.99 },
            { name: 'advanced', label: 'Advanced Learner', min_pct: 75, max_pct: 100 },
          ],
        },
        kpis: {
          total_attempts: 3,
          completed_attempts: 3,
          average_score: '6.00',
          average_percentage: '60.00',
          pass_count: 2,
          fail_count: 1,
          pass_percentage: '66.67',
          slow_learners_count: 1,
          average_learners_count: 1,
          advanced_learners_count: 1,
        },
        student_performance: [
          {
            attempt_id: '501',
            student_id: '1',
            student_name: `${tag} Ananya Kulkarni`,
            erp_id: erpId,
            prn,
            set_label: 'A',
            obtained_marks: '10.00',
            max_marks: '10.00',
            percentage: '100.00',
            is_pass: true,
            result_label: 'Pass',
            learner_level: 'advanced',
            learner_level_label: 'Advanced Learner',
            proctor_events_count: 2,
          },
        ],
        question_wise_analysis: [
          {
            question_id: '1',
            seq: 1,
            qtype: 'mcq_single',
            body: `${tag} What is the tight bottom-up binary heap construction complexity?`,
            co_code: 'CO1',
            pi_code: '1.1.1',
            bloom_label: 'L4: Analyze',
            max_marks: '2.00',
            correct_count: 3,
            attempted_count: 3,
            unattempted_count: 0,
            accuracy_pct: '100.00',
            average_marks: '2.00',
            difficulty_insight: 'High Facility',
          },
        ],
        learner_groups: {
          slow: [
            {
              student_id: '3',
              student_name: `${tag} Rohan Deshmukh`,
              erp_id: `ERP-${deptCode}-003`,
              prn: `PRN2026${deptCode}0003`,
              percentage: '30.00',
            },
          ],
          average: [],
          advanced: [
            {
              student_id: '1',
              student_name: `${tag} Ananya Kulkarni`,
              erp_id: erpId,
              prn,
              percentage: '100.00',
            },
          ],
        },
        remedial_assignments: [],
      }),
    });
  });

  await page.route('**/api/v1/online-exam/settings', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        general_settings: { default_duration_min: 45 },
        bloom_master: [],
        templates: [
          {
            id: '1',
            name: 'Official Online Exam Question Paper & Result Analysis Dossier',
            orientation: 'portrait',
            is_default: true,
          },
        ],
        screen_preferences: [],
      }),
    });
  });

  // Student Web & Student App Mocks
  await page.route('**/api/v1/online-exam/student/portal*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        student: {
          id: '1',
          full_name: `${tag} Siddharth Nair`,
          erp_id: erpId,
          prn,
          roll_no: `${deptCode}-01`,
          admission_no: 'ADM-001',
          section_name: 'Division A',
        },
        overview: {
          total_assigned: 2,
          available_to_solve: 1,
          completed_count: 1,
          remedial_count: 1,
          average_percentage: '85.00',
        },
        semesters: [
          {
            term_id: '1',
            term_name: 'Semester 1',
            academic_year_label: '2026-27',
            courses: [
              {
                course_id: '1',
                course_code: `${deptCode}-101`,
                course_title: `${tag} Data Structures & Algorithms`,
                offering_id: '1',
                total_exams: 2,
                completed_exams: 1,
                pending_exams: 1,
              },
            ],
          },
        ],
        assessments: [
          {
            exam_id: '10',
            exam_name: sampleExam.name,
            course_id: '1',
            course_code: `${deptCode}-101`,
            term_id: '1',
            term_name: 'Semester 1',
            duration_min: 30,
            max_marks: '10.00',
            proctoring: true,
            is_remedial: false,
            can_solve: true,
            attempt_status: 'not_started',
            percentage: null,
          },
        ],
      }),
    });
  });

  await page.route('**/api/v1/online-exam/student/exams/10/start', async (route: any) => {
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({
        attempt_id: '701',
        exam_id: '10',
        exam_name: sampleExam.name,
        proctoring: true,
        duration_min: 30,
        max_marks: '10.00',
        questions: [
          {
            seq: 1,
            question_id: '1',
            qtype: 'mcq_single',
            body: `${tag} What is the tight bottom-up binary heap construction complexity?`,
            marks: '10.00',
            options: [
              { key: 'A', text: 'O(n)' },
              { key: 'B', text: 'O(n log n)' },
            ],
          },
        ],
      }),
    });
  });

  await page.route('**/api/v1/online-exam/student/attempts/701/submit', async (route: any) => {
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({
        attempt_id: '701',
        status: 'graded',
        auto_scored: true,
        total_marks: '10.00',
        max_marks: '10.00',
        percentage: '100.00',
      }),
    });
  });

  await page.route('**/api/v1/online-exam/student/exams/10', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        exam: {
          id: '10',
          name: sampleExam.name,
          course_code: `${deptCode}-101`,
          term_name: 'Semester 1',
          duration_min: 30,
          max_marks: '10.00',
          pass_marks: '4.00',
          instructions: 'Objective responses are auto-scored on submit.',
        },
        attempt: {
          id: '701',
          status: 'graded',
          total_marks: '10.00',
          percentage: '100.00',
        },
        review_questions: [
          {
            seq: 1,
            question_id: '1',
            body: `${tag} What is the tight bottom-up binary heap construction complexity?`,
            response: { answer: 'A' },
            awarded_marks: '10.00',
            max_marks: '10.00',
            explanation: 'Floyd bottom-up heapify runs in O(n) time.',
          },
        ],
      }),
    });
  });

  // Faculty App Mocks
  await page.route('**/api/v1/online-exam/faculty/portal*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        faculty: { full_name: `${tag} Dr. Kavita Menon`, designation: 'Professor' },
        summary: {
          total_online_exams: 2,
          live_or_published: 2,
          total_completed_attempts: 3,
          total_proctor_events: 2,
        },
        exams: [
          {
            id: '10',
            name: sampleExam.name,
            course_code: `${deptCode}-101`,
            status: 'published',
            question_count: 5,
            completed_attempts: 3,
            total_attempts: 3,
            proctor_events_count: 2,
          },
        ],
      }),
    });
  });

  await page.route('**/api/v1/online-exam/faculty/exams/10', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        exam: sampleExam,
        assignment_and_proctoring: {
          students_preview: [
            {
              student_id: '1',
              student_name: `${tag} Ananya Kulkarni`,
              erp_id: erpId,
              prn,
              attempt_status: 'graded',
              total_marks: '10.00',
              proctor_events_count: 2,
            },
          ],
        },
        result_and_learner_analysis: {
          kpis: {
            average_score: '6.00',
            average_percentage: '60.00',
            slow_learners_count: 1,
            advanced_learners_count: 1,
          },
          question_wise_analysis: [
            {
              question_id: '1',
              seq: 1,
              body: `${tag} Tight bottom-up binary heap construction complexity`,
              accuracy_pct: '100.00',
            },
          ],
        },
      }),
    });
  });
}

test.describe('Prompt 24: Online exams Smoke Suite', () => {
  test('opens all 6 Admin Web Online exams tabs and verifies ERP ID, PRN, proctoring & remedial analysis for Autonomous College', async ({
    page,
  }) => {
    await attachOnlineExamMocks(page, 'Autonomous');

    await page.goto('/online-exam');
    await expect(page.getByRole('heading', { name: 'Online exams', exact: true })).toBeVisible();

    const listPanel = page.getByTestId('online-exam-list-panel');
    await expect(listPanel).toBeVisible();
    await expect(listPanel).toContainText('DAIT Online Proctored Objective Quiz 1');

    await page.getByRole('button', { name: 'Exam questions & sets' }).click();
    const qPanel = page.getByTestId('online-exam-questions-panel');
    await expect(qPanel).toBeVisible();
    await expect(qPanel).toContainText('+ Single correct question');
    await expect(qPanel).toContainText('+ Multiple correct question');
    await expect(qPanel).toContainText('+ True / False question');
    await expect(qPanel).toContainText('+ One word question');

    await page.getByRole('button', { name: 'Assign exam & proctoring' }).click();
    const assignPanel = page.getByTestId('online-exam-assign-panel');
    await expect(assignPanel).toBeVisible();
    await expect(assignPanel).toContainText('ERP-CSE-001');
    await expect(assignPanel).toContainText('PRN2026CSE0001');
    await expect(assignPanel).toContainText('never auto-fail a student');

    await page.getByRole('button', { name: 'Result analysis' }).click();
    const resultsPanel = page.getByTestId('online-exam-results-panel');
    await expect(resultsPanel).toBeVisible();
    await expect(resultsPanel).toContainText('Advanced Learner');
    await expect(resultsPanel).toContainText('DAIT Rohan Deshmukh');

    await page.getByRole('button', { name: 'Assignments & remedial' }).click();
    const asgnPanel = page.getByTestId('online-exam-assignments-panel');
    await expect(asgnPanel).toBeVisible();
    await expect(asgnPanel).toContainText('Assignment-based remedial learning');

    await page.getByRole('button', { name: 'Edit details & dossier' }).click();
    await expect(page.getByTestId('online-exam-edit-details-section')).toBeVisible();
    await expect(page.getByTestId('online-exam-dossier-section')).toContainText('CO1: 10.00M');
  });

  test('solves an Online Exam on Student Web and opens 360px Student App & Faculty App screens for Affiliated College', async ({
    page,
  }) => {
    await attachOnlineExamMocks(page, 'Affiliated');

    // 1. Student Web Solve Exam flow
    await page.goto('/student-online-exam');
    const stuPanel = page.getByTestId('student-online-exam-panel');
    await expect(stuPanel).toContainText('DAASC Siddharth Nair');
    await page.getByRole('button', { name: 'Solve exam' }).click();
    await expect(page.getByTestId('student-solve-exam-runner')).toBeVisible();
    await page.getByText('A. O(n)').click();
    await page.getByRole('button', { name: 'Submit online exam' }).click();
    await expect(page.getByTestId('student-exam-details-card')).toContainText('10.00 / 10.00 (100.00%)');

    // 2. 360px Mobile Student App (Semesters & Courses)
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/student-app-online-exam');
    const appPanel = page.getByTestId('student-app-online-exam-panel');
    await expect(appPanel).toContainText('Semester 1 (2026-27)');
    await expect(appPanel).toContainText('IT-101');

    // 3. 360px Mobile Faculty App Enhancement
    await page.goto('/faculty-online-exam');
    const facPanel = page.getByTestId('faculty-online-exam-panel');
    await expect(facPanel).toContainText('DAASC Dr. Kavita Menon');
    await expect(page.getByTestId('faculty-mobile-exam-details')).toContainText('ERP-IT-001');
    await expect(page.getByTestId('faculty-mobile-exam-details')).toContainText('PRN2026IT0001');
  });

  test('hides Online exams navigation links cleanly when module is switched off', async ({ page }) => {
    await attachOnlineExamMocks(page, 'Autonomous', false);
    await page.goto('/question-bank');
    await expect(page.getByRole('link', { name: 'Online exams' })).toHaveCount(0);
  });
});
