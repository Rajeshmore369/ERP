import { test, expect } from '@playwright/test';

async function attachAssignmentsMocks(
  page: any,
  collegeLabel: 'Autonomous' | 'Affiliated',
  moduleEnabled = true
) {
  const tag = collegeLabel === 'Autonomous' ? 'DAIT' : 'DAASC';
  const deptCode = collegeLabel === 'Autonomous' ? 'CSE' : 'IT';
  const erpId1 = `ERP-${deptCode}-001`;
  const prn1 = `PRN2026${deptCode}0001`;
  const erpId2 = `ERP-${deptCode}-002`;
  const prn2 = `PRN2026${deptCode}0002`;

  await page.route('**/api/v1/me', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        userId: '1',
        displayName: `${tag} Academic Coordinator`,
        roles: ['College admin'],
      }),
    });
  });

  await page.route('**/api/v1/me/navigation', async (route: any) => {
    const modules = [
      { code: 'course_management', name: 'Courses', path: '/course-management' },
      { code: 'question_bank', name: 'Question bank', path: '/question-bank' },
      ...(moduleEnabled
        ? [{ code: 'assignments', name: 'Assignments and internal tests', path: '/assignments' }]
        : []),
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

  const fiveLevels = [
    { name: 'slow', label: 'Slow Learner', min_pct: 0, max_pct: 39.99, grade: 'D', needs_remedial: true },
    { name: 'developing', label: 'Developing Learner', min_pct: 40, max_pct: 59.99, grade: 'C', needs_remedial: false },
    { name: 'proficient', label: 'Proficient Learner', min_pct: 60, max_pct: 74.99, grade: 'B', needs_remedial: false },
    { name: 'advanced', label: 'Advanced Learner', min_pct: 75, max_pct: 89.99, grade: 'A', needs_remedial: false },
    { name: 'exemplary', label: 'Exemplary / Honours Learner', min_pct: 90, max_pct: 100, grade: 'O', needs_remedial: false },
  ];

  const sampleAssignments = [
    {
      id: '101',
      offering_id: '1',
      parent_id: null,
      parent_title: null,
      assignment_type: 'A',
      title: `${tag} Assignment 1 (Type A) — Balanced Search Trees Report`,
      instructions: 'Download brief PDF and upload your AVL rotation derivation.',
      file_id: '501',
      file_name: 'avl_rotations_brief.pdf',
      max_marks: '20.00',
      due_at: '2026-12-30T12:30:00Z',
      due_at_ist: '30/12/2026, 18:00:00',
      is_remedial: false,
      grading_closed: false,
      status: 'assigned',
      course_id: '1',
      course_code: `${deptCode}-201`,
      course_title: `${tag} Data Structures & Algorithms`,
      department_id: '1',
      department_code: deptCode,
      term_id: '1',
      term_name: 'Semester 3',
      section_id: '1',
      section_name: 'Division A',
      sub_assignments_count: 1,
      questions_count: 0,
      assigned_students_count: 2,
      submitted_count: 2,
      change_requested_count: 1,
      graded_count: 1,
    },
    {
      id: '102',
      offering_id: '1',
      parent_id: null,
      parent_title: null,
      assignment_type: 'B',
      title: `${tag} Internal Test 1 (Type B) — Recurrence Derivations`,
      instructions: 'Answer both structured descriptive derivations.',
      file_id: null,
      file_name: null,
      max_marks: '15.00',
      due_at: '2026-12-30T12:30:00Z',
      due_at_ist: '30/12/2026, 18:00:00',
      is_remedial: false,
      grading_closed: false,
      status: 'assigned',
      course_id: '1',
      course_code: `${deptCode}-201`,
      course_title: `${tag} Data Structures & Algorithms`,
      department_id: '1',
      department_code: deptCode,
      term_id: '1',
      term_name: 'Semester 3',
      section_id: '1',
      section_name: 'Division A',
      sub_assignments_count: 0,
      questions_count: 2,
      assigned_students_count: 2,
      submitted_count: 1,
      change_requested_count: 0,
      graded_count: 1,
    },
    {
      id: '103',
      offering_id: '1',
      parent_id: null,
      parent_title: null,
      assignment_type: 'C',
      title: `${tag} Internal Objective Quiz (Type C) — Graph Complexity`,
      instructions: 'Select exact objective answers.',
      file_id: null,
      file_name: null,
      max_marks: '10.00',
      due_at: '2026-12-30T12:30:00Z',
      due_at_ist: '30/12/2026, 18:00:00',
      is_remedial: false,
      grading_closed: false,
      status: 'assigned',
      course_id: '1',
      course_code: `${deptCode}-201`,
      course_title: `${tag} Data Structures & Algorithms`,
      department_id: '1',
      department_code: deptCode,
      term_id: '1',
      term_name: 'Semester 3',
      section_id: '1',
      section_name: 'Division A',
      sub_assignments_count: 0,
      questions_count: 2,
      assigned_students_count: 2,
      submitted_count: 2,
      change_requested_count: 0,
      graded_count: 0,
    },
  ];

  await page.route('**/api/v1/assignments/overview*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        kpis: {
          total_assignments: 4,
          type_a_count: 1,
          type_b_count: 1,
          type_c_count: 1,
          sub_assignments_count: 1,
          grading_closed_count: 0,
          remedial_count: 1,
          total_submissions: 6,
          assigned_pending_count: 1,
          submitted_awaiting_grading: 2,
          change_requested_count: 1,
          graded_count: 2,
          unassigned_count: 0,
        },
        subject_list: [
          {
            offering_id: '1',
            course_id: '1',
            course_code: `${deptCode}-201`,
            course_title: `${tag} Data Structures & Algorithms`,
            credits: '4.0',
            course_kind: 'theory',
            department_id: '1',
            department_code: deptCode,
            term_id: '1',
            term_name: 'Semester 3',
            academic_year_label: '2026-27',
            section_id: '1',
            section_name: 'Division A',
            main_assignments_count: 3,
            type_a_count: 1,
            type_b_count: 1,
            type_c_count: 1,
            sub_assignments_count: 1,
            received_submissions: 5,
            graded_submissions: 2,
          },
        ],
        lookups: {
          departments: [{ id: '1', code: deptCode, name: `${tag} Department of ${deptCode}` }],
          terms: [{ id: '1', name: 'Semester 3', seq: 3, academic_year_label: '2026-27' }],
          courses: [{ id: '1', code: `${deptCode}-201`, title: `${tag} Data Structures & Algorithms` }],
          offerings: [
            {
              id: '1',
              course_id: '1',
              course_code: `${deptCode}-201`,
              course_title: `${tag} Data Structures & Algorithms`,
              term_id: '1',
              term_name: 'Semester 3',
            },
          ],
          sections: [{ id: '1', name: 'Division A', term_name: 'Semester 3', student_count: 60 }],
          students: [
            { id: '1', full_name: `${tag} Aarav Sharma`, erp_id: erpId1, prn: prn1, roll_no: `${deptCode}-01` },
            { id: '2', full_name: `${tag} Diya Nair`, erp_id: erpId2, prn: prn2, roll_no: `${deptCode}-02` },
          ],
          questions: [],
          learner_level_rules: [
            {
              id: '1',
              module_code: 'assignments',
              offering_id: '1',
              levels: fiveLevels,
              remedial_assignment: true,
            },
          ],
        },
      }),
    });
  });

  await page.route('**/api/v1/assignments/course-file*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        assignments: sampleAssignments,
        submitted_evidence: [
          {
            submission_id: '901',
            assignment_id: '101',
            assignment_title: sampleAssignments[0].title,
            assignment_type: 'A',
            max_marks: '20.00',
            course_code: `${deptCode}-201`,
            student_id: '2',
            student_name: `${tag} Diya Nair`,
            erp_id: erpId2,
            prn: prn2,
            submitted_file_names: ['diya_avl_rotations.pdf'],
            status: 'graded',
            marks: '18.50',
            grade: 'O',
            learner_level: 'Exemplary / Honours Learner',
            feedback: 'Crisp AVL balance factor proofs.',
          },
        ],
      }),
    });
  });

  await page.route('**/api/v1/assignments/reports*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        by_type_summary: [
          { assignment_type: 'A', main_assignments: 1, sub_assignments: 1, average_marks: '18.50' },
          { assignment_type: 'B', main_assignments: 1, sub_assignments: 0, average_marks: '13.00' },
          { assignment_type: 'C', main_assignments: 1, sub_assignments: 0, average_marks: '9.00' },
        ],
        assignment_sets_report: [
          {
            parent_id: '101',
            parent_title: sampleAssignments[0].title,
            parent_type: 'A',
            course_code: `${deptCode}-201`,
            sub_sets_count: 1,
            sub_assigned_students: 2,
            sub_graded_students: 1,
            sub_average_marks: '8.50',
          },
        ],
        learner_level_distribution: [
          { learner_level: 'Exemplary / Honours Learner', grade: 'O', student_count: 1 },
        ],
      }),
    });
  });

  await page.route('**/api/v1/assignments/settings', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        general_settings: {
          default_max_marks: '20.00',
          show_remarks_on_mobile_app: true,
        },
        templates: [{ id: '1', name: 'Official Assignment Dossier', is_default: true }],
        screen_preferences: [],
      }),
    });
  });

  await page.route('**/api/v1/assignments/assignments?*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: sampleAssignments,
        total: 3,
        page: 1,
        limit: 20,
        totalPages: 1,
      }),
    });
  });

  for (const asgn of sampleAssignments) {
    await page.route(`**/api/v1/assignments/assignments/${asgn.id}`, async (route: any) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ...asgn,
          sub_assignments:
            asgn.id === '101'
              ? [{ id: '104', parent_id: '101', title: 'Set B Remedial Worksheet', max_marks: '10.00' }]
              : [],
          questions:
            asgn.assignment_type === 'B'
              ? [{ question_id: '301', seq: 1, qtype: 'descriptive', marks: '15.00', body: 'Derive Master Theorem case 2.' }]
              : asgn.assignment_type === 'C'
              ? [
                  {
                    question_id: '401',
                    seq: 1,
                    qtype: 'mcq_single',
                    marks: '10.00',
                    body: 'Worst-case complexity of Kruskal MST:',
                    options: [
                      { key: 'A', text: 'O(E log E)' },
                      { key: 'B', text: 'O(V^3)' },
                    ],
                  },
                ]
              : [],
          submission_counts: {
            total_rows: 2,
            assigned: 0,
            submitted: 1,
            change_requested: asgn.assignment_type === 'A' ? 1 : 0,
            graded: 1,
            unassigned: 0,
          },
          learner_level_rule: {
            id: '1',
            module_code: 'assignments',
            levels: fiveLevels,
            remedial_assignment: true,
          },
        }),
      });
    });
  }

  await page.route('**/api/v1/assignments/submissions?*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '901',
            assignment_id: '103',
            assignment_title: sampleAssignments[2].title,
            assignment_type: 'C',
            max_marks: '10.00',
            grading_closed: false,
            course_code: `${deptCode}-201`,
            student_id: '1',
            student_name: `${tag} Aarav Sharma`,
            erp_id: erpId1,
            prn: prn1,
            roll_no: `${deptCode}-01`,
            status: 'submitted',
            marks: null,
            grade: null,
            learner_level: null,
            feedback: null,
            prev_submission_id: null,
            next_submission_id: '902',
          },
          {
            id: '902',
            assignment_id: '103',
            assignment_title: sampleAssignments[2].title,
            assignment_type: 'C',
            max_marks: '10.00',
            grading_closed: false,
            course_code: `${deptCode}-201`,
            student_id: '2',
            student_name: `${tag} Diya Nair`,
            erp_id: erpId2,
            prn: prn2,
            roll_no: `${deptCode}-02`,
            status: 'submitted',
            marks: null,
            grade: null,
            learner_level: null,
            feedback: null,
            prev_submission_id: '901',
            next_submission_id: null,
          },
        ],
        total: 2,
        page: 1,
        limit: 150,
        totalPages: 1,
      }),
    });
  });

  await page.route('**/api/v1/assignments/submissions/901', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: '901',
        assignment_id: '103',
        assignment_title: sampleAssignments[2].title,
        assignment_type: 'C',
        max_marks: '10.00',
        grading_closed: false,
        student_id: '1',
        student_name: `${tag} Aarav Sharma`,
        erp_id: erpId1,
        prn: prn1,
        status: 'submitted',
        marks: null,
        auto_suggested_total_marks: '10.00',
        question_breakdown: [
          {
            seq: 1,
            question_id: '401',
            max_marks: '10.00',
            qtype: 'mcq_single',
            body: 'Worst-case complexity of Kruskal MST:',
            student_answer: 'A',
            auto_suggested_marks: '10.00',
          },
        ],
        prev_submission_id: null,
        next_submission_id: '902',
        position_index: 1,
        total_siblings: 2,
      }),
    });
  });

  // Student Web & Student App Mocks
  await page.route('**/api/v1/assignments/student/portal*', async (route: any) => {
    const portalItems = [
      {
        assignment_id: '101',
        assignment_type: 'A',
        title: sampleAssignments[0].title,
        course_code: `${deptCode}-201`,
        term_name: 'Semester 3',
        max_marks: '20.00',
        due_at_ist: '30/12/2026, 18:00:00',
        reference_file_name: 'avl_rotations_brief.pdf',
        submission_status: 'change_requested',
        marks: null,
        grade: null,
        learner_level: null,
        can_submit: true,
        has_remarks: true,
        remarks_text: 'Please re-upload page 2 with explicit LR double-rotation balance factors.',
      },
      {
        assignment_id: '102',
        assignment_type: 'B',
        title: sampleAssignments[1].title,
        course_code: `${deptCode}-201`,
        term_name: 'Semester 3',
        max_marks: '15.00',
        due_at_ist: '30/12/2026, 18:00:00',
        submission_status: 'graded',
        marks: '13.50',
        grade: 'O',
        learner_level: 'Exemplary / Honours Learner',
        can_submit: false,
        has_remarks: true,
        remarks_text: 'Rigorous Master Theorem proof and clean asymptotic notation.',
      },
      {
        assignment_id: '103',
        assignment_type: 'C',
        title: sampleAssignments[2].title,
        course_code: `${deptCode}-201`,
        term_name: 'Semester 3',
        max_marks: '10.00',
        due_at_ist: '30/12/2026, 18:00:00',
        submission_status: 'assigned',
        marks: null,
        can_submit: true,
        has_remarks: false,
        remarks_text: null,
      },
    ];
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        student: {
          id: '1',
          full_name: `${tag} Aarav Sharma`,
          erp_id: erpId1,
          prn: prn1,
        },
        overview: {
          total_assignments: 3,
          type_a_count: 1,
          type_b_count: 1,
          type_c_count: 1,
          pending_to_submit: 1,
          change_requested_count: 1,
          submitted_count: 0,
          graded_count: 1,
          with_remarks_count: 2,
        },
        assignments: portalItems,
        type_a_assignments: [portalItems[0]],
        type_b_assignments: [portalItems[1]],
        type_c_assignments: [portalItems[2]],
      }),
    });
  });

  await page.route('**/api/v1/assignments/student/assignments/101/submit', async (route: any) => {
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({ id: '905', status: 'submitted' }),
    });
  });

  await page.route('**/api/v1/assignments/student/assignments/101', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        student: { id: '1', full_name: `${tag} Aarav Sharma`, erp_id: erpId1 },
        assignment: sampleAssignments[0],
        questions: [],
        submission: {
          id: '905',
          status: 'change_requested',
          remarks_text: 'Please re-upload page 2 with explicit LR double-rotation balance factors.',
        },
        can_submit: true,
      }),
    });
  });
}

test.describe('Prompt 25: Assignments and internal tests Smoke Suite', () => {
  test('opens all 6 Admin Web tabs, Course File inspector, Sub-assignment Sets, and Type-C Save & Prev/Next grading for Autonomous College', async ({
    page,
  }) => {
    await attachAssignmentsMocks(page, 'Autonomous');

    await page.goto('/assignments');
    await expect(page.getByRole('heading', { name: 'Assignments and internal tests', exact: true })).toBeVisible();

    // 1. Subject List & Overview
    const subjectPanel = page.getByTestId('assignments-subject-list-panel');
    await expect(subjectPanel).toBeVisible();
    await expect(subjectPanel).toContainText('DAIT Data Structures & Algorithms');

    // 2. Dashboard & Course File Inspector
    await page.getByRole('tab', { name: 'Assignment dashboard & Course File' }).click();
    const dashPanel = page.getByTestId('assignments-dashboard-panel');
    await expect(dashPanel).toBeVisible();
    await page.getByRole('button', { name: 'View Submitted via Course File' }).click();
    const cfPanel = page.getByTestId('course-file-submissions-panel');
    await expect(cfPanel).toBeVisible();
    await expect(cfPanel).toContainText('Exemplary / Honours Learner');
    await expect(cfPanel).toContainText('diya_avl_rotations.pdf');

    // 3. Assignment Sets (Sub-assignments)
    await page.getByRole('tab', { name: 'Assignment sets (sub-assignments)' }).click();
    const setsPanel = page.getByTestId('assignments-sets-panel');
    await expect(setsPanel).toBeVisible();
    await expect(setsPanel).toContainText('Add Sub-Assignment (Assignment Set Variant)');

    // 4. Type A, Type B, and Type C Workspaces + Save & Next Grading Drawer
    await page.getByRole('tab', { name: 'Type A (file upload)' }).click();
    await expect(page.getByTestId('assignments-type-a-panel')).toContainText('avl_rotations_brief.pdf');

    await page.getByRole('tab', { name: 'Type B (descriptive)' }).click();
    await expect(page.getByTestId('assignments-type-b-panel')).toBeVisible();

    await page.getByRole('tab', { name: 'Type C (objective)' }).click();
    const typeCPanel = page.getByTestId('assignments-type-c-panel');
    await expect(typeCPanel).toBeVisible();
    await typeCPanel.getByRole('button', { name: 'Grade (Prev/Next)' }).first().click();
    await expect(page.getByRole('button', { name: 'Save & Next' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Save & Previous' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Request change (reopen)' })).toBeVisible();
  });

  test('verifies Student Web resubmit on Request Change and 360px Student App Faculty Remarks Visibility for Affiliated College', async ({
    page,
  }) => {
    await attachAssignmentsMocks(page, 'Affiliated');

    // 1. Student Web: Overview + Revise & Resubmit on Change Request
    await page.goto('/student-assignments');
    const stuWeb = page.getByTestId('student-assignments-panel');
    await expect(stuWeb).toContainText('DAASC Assignment 1 (Type A)');
    await expect(stuWeb).toContainText('explicit LR double-rotation balance factors');

    await page.getByRole('button', { name: 'Revise & resubmit' }).click();
    await page.getByRole('button', { name: 'Submit assignment' }).click();
    await expect(page.getByRole('status')).toContainText('Submitted');

    // 2. 360px Mobile Student App: Type A/B/C & Prominent Faculty Remarks Banner
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/student-app-assignments');
    const mobApp = page.getByTestId('student-app-assignments-panel');
    await expect(mobApp).toBeVisible();
    await expect(page.getByTestId('mobile-remarks-banner').first()).toContainText(
      'explicit LR double-rotation balance factors'
    );

    await page.getByRole('button', { name: 'Faculty Remarks (2)' }).click();
    await expect(page.getByTestId('mobile-remarks-banner')).toHaveCount(2);
  });

  test('hides Assignments navigation links cleanly when module is switched off', async ({ page }) => {
    await attachAssignmentsMocks(page, 'Autonomous', false);
    await page.goto('/question-bank');
    await expect(page.getByRole('link', { name: 'Assignments and internal tests' })).toHaveCount(0);
  });
});
