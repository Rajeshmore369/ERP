import { test, expect } from '@playwright/test';

async function attachAutonomousCollegeMocks(page: any) {
  await page.route('**/api/v1/me', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        userId: '1',
        displayName: 'Dr. Vikram COE (Demo Autonomous)',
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
            modules: [{ code: 'autonomous_exam', name: 'Exam office (autonomous)', path: '/autonomous-exam' }],
          },
        ],
      }),
    });
  });

  await page.route('**/api/v1/autonomous-exam/overview*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        kpis: {
          active_sessions: 1,
          total_assessments: 2,
          autonomous_exams: 3,
          eligible_hall_tickets: 58,
          blocked_hall_tickets: 2,
          total_booklets: 60,
          evaluated_booklets: 58,
          published_results: 1,
          pending_revaluations: 1,
          pending_transcripts: 1,
          malpractice_cases: 0,
          detention_records: 1,
        },
        assessments: [
          {
            id: '101',
            title: 'B.Tech Semester 1 End-Semester Assessment (Nov-Dec 2026)',
            status: 'in_progress',
            semester_no: 1,
            exam_session_title: 'Nov-Dec 2026 Regular End-Semester Examination',
            hall_ticket_fee_restriction: true,
          },
        ],
        exam_setter_evaluator_matrix: [
          {
            exam_id: '201',
            course_code: 'CS101',
            course_title: 'Data Structures & Algorithms',
            exam_name: 'CS101 End-Semester Autonomous Theory Exam',
            paper_setter_name: 'Dr. Ananya Rao',
            evaluator_names: 'Dr. Raghavendra Kulkarni (External)',
            booklets_count: 60,
          },
        ],
        recent_activity_logs: [],
        lookups: {
          exam_sessions: [{ id: '1', title: 'Nov-Dec 2026 Regular End-Semester Examination', is_active: true }],
          assessment_types: [{ id: '1', name: 'End-Semester Regular Theory', is_external: true }],
          programs: [{ id: '1', code: 'BTECH-CSE', name: 'B.Tech Computer Science' }],
          terms: [{ id: '1', name: 'Semester 1', seq: 1 }],
          offerings: [{ id: '1', course_code: 'CS101', course_title: 'Data Structures & Algorithms' }],
          moderators: [{ id: '1', full_name: 'Dr. Raghavendra Kulkarni', is_external: true }],
          exam_halls: [{ id: '1', name: 'COE Exam Hall 101', rows_count: 6, cols_count: 5, capacity: 30 }],
        },
      }),
    });
  });

  await page.route('**/api/v1/autonomous-exam/settings', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        general_settings: {
          grace_marks_enabled: true,
          allow_evaluated_sheet_download: true,
          allow_evaluated_sheet_print: false,
          delegate_barcode_generation: true,
          prn_dob_public_result_auth: true,
        },
        exam_sessions: [
          {
            id: '1',
            title: 'Nov-Dec 2026 Regular End-Semester Examination',
            academic_year_label: '2026-27',
            month_year: '2026-12-01',
            is_active: true,
          },
        ],
        assessment_types: [{ id: '1', name: 'End-Semester Regular Theory', is_external: true, is_active: true }],
        lookups: [
          { id: '1', list_code: 'result_type', code: 'regular_sem', label: 'Regular Semester Result' },
          { id: '2', list_code: 'grade_card_remark', code: 'distinction', label: 'First Class with Distinction' },
        ],
        buildings: [{ id: '1', name: 'Main Academic Block', floors: 4 }],
        exam_halls: [{ id: '1', name: 'COE Exam Hall 101', building_name: 'Main Academic Block', rows_count: 6, cols_count: 5, capacity: 30 }],
        exam_fee_heads: [{ id: '1', kind: 'exam', name: 'Regular Exam Fee', amount: '1500.00', per: 'form' }],
        grace_mark_rules: [{ id: '1', grace_type: 'passing', rule: { max_per_course: 5, max_per_term: 10 } }],
        passing_rules: [{ id: '1', title: 'First Year CBCS Passing Ordinance', year_no: 1 }],
        grade_patterns: [{ id: '1', name: 'CBCS 10-Point Absolute Grading Pattern', kind: 'absolute', bands: [] }],
        grade_penalties: [{ id: '1', name: 'Backlog Cap B+', config: { max_grade: 'B+' } }],
        result_templates: [{ id: '1', name: 'Standard Autonomous CIE+ESE Template', columns: [{ name: 'Total', operation: 'sum' }] }],
        moderation_criteria: [{ id: '1', name: 'VTU 15% Difference Trigger', config: { diff_pct_threshold: 15 } }],
        course_exam_settings: [
          {
            id: '1',
            course_code: 'CS101',
            course_title: 'Data Structures & Algorithms',
            assessment_type_name: 'End-Semester Regular Theory',
            applicable_credits: '4.0',
            consider_for_sgpa: true,
            exclude_credit_based_sgpa: false,
            regular_fee: '350.00',
            backlog_fee: '500.00',
          },
        ],
        question_paper_patterns: [{ id: '1', name: 'Autonomous 60-Mark Pattern', total_marks: '60.00' }],
        document_templates: [{ id: '1', kind: 'hall_ticket', name: 'COE Official Hall Ticket Template', page_size: 'A4' }],
        access_grants: [{ id: '1', screen: 'autonomous_exam.moderator_suggestion', user_name: 'Dr. Ananya Rao' }],
        approvers: [{ id: '1', subject_type: 'exam_result', level: 1, approver_name: 'Dr. Vikram COE' }],
        reference_data: {
          academic_years: [{ id: '1', label: '2026-27' }],
          programs: [{ id: '1', code: 'BTECH-CSE', name: 'B.Tech CSE' }],
          courses: [{ id: '1', code: 'CS101', title: 'Data Structures & Algorithms' }],
          employees: [{ id: '1', user_id: '1', employee_code: 'FAC-01', full_name: 'Dr. Ananya Rao' }],
          roles: [{ id: '1', code: 'coe', name: 'Controller of Examination' }],
        },
      }),
    });
  });

  await page.route('**/api/v1/autonomous-exam/assessments*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '101',
            title: 'B.Tech Semester 1 End-Semester Assessment (Nov-Dec 2026)',
            exam_session_title: 'Nov-Dec 2026 Regular End-Semester Examination',
            semester_no: 1,
            hall_ticket_fee_restriction: true,
            marks_entry_until_ddmmyyyy: '15/01/2027',
            answer_sheet_view_until_ddmmyyyy: '30/01/2027',
          },
        ],
        total: 1,
      }),
    });
  });

  await page.route('**/api/v1/autonomous-exam/exams*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '201',
            name: 'CS101 End-Semester Autonomous Theory Exam',
            course_code: 'CS101',
            course_title: 'Data Structures & Algorithms',
            sets_count: 2,
            registered_students_count: 60,
            barcodes_count: 60,
            status: 'marking',
          },
        ],
        total: 1,
      }),
    });
  });

  await page.route('**/api/v1/autonomous-exam/hall-tickets*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '301',
            prn: 'DAITPRN001',
            student_name: 'Aarav Deshmukh',
            exam_name: 'CS101 End-Semester Autonomous Theory Exam',
            semester_no: 1,
            eligible: true,
            block_reason: null,
          },
          {
            id: '302',
            prn: 'DAITPRN002',
            student_name: 'Riya Kulkarni',
            exam_name: 'CS101 End-Semester Autonomous Theory Exam',
            semester_no: 1,
            eligible: false,
            block_reason: 'Unpaid fees balance INR 12000.00',
          },
        ],
        total: 2,
      }),
    });
  });

  await page.route('**/api/v1/autonomous-exam/seating*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            attempt_id: '401',
            building_name: 'Main Academic Block',
            hall_name: 'COE Exam Hall 101',
            seat_number: 'R1-C1',
            prn: 'DAITPRN001',
            student_name: 'Aarav Deshmukh',
            course_code: 'CS101',
            exam_name: 'CS101 End-Semester Autonomous Theory Exam',
          },
        ],
        total: 1,
      }),
    });
  });

  await page.route('**/api/v1/autonomous-exam/packets*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '501',
            packet_no: 'PKT-CS101-01',
            course_code: 'CS101',
            sheet_count: 30,
            moderator_name: 'Dr. Raghavendra Kulkarni',
            is_locked: true,
          },
        ],
        total: 1,
      }),
    });
  });

  await page.route('**/api/v1/autonomous-exam/moderator/booklets*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            booklet_id: '601',
            barcode: 'BC-DAIT-26-0001',
            dummy_no: 'DMY-DAIT-9001',
            packet_no: 'PKT-CS101-01',
            course_code: 'CS101',
            max_marks: '60.00',
            evaluated_marks: '52.00',
            status: 'moderated',
            annotations: { pages: 16, l1_marks: 51, l2_marks: 52 },
          },
        ],
        total: 1,
      }),
    });
  });

  await page.route('**/api/v1/autonomous-exam/moderators*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '701',
            full_name: 'Dr. Raghavendra Kulkarni',
            is_external: true,
            organisation: 'State Technological University',
            email: 'raghavendra@vtu.edu.in',
          },
        ],
        total: 1,
      }),
    });
  });

  await page.route('**/api/v1/autonomous-exam/moderator-suggestions*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ data: [], total: 0 }),
    });
  });

  await page.route('**/api/v1/autonomous-exam/exam-forms*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '801',
            title: 'Nov-Dec 2026 Odd Semester Regular & Backlog Exam Form',
            exam_session_title: 'Nov-Dec 2026 Regular End-Semester Examination',
            semester_type: 'odd',
            applications_count: 58,
            pending_applications_count: 2,
          },
        ],
        total: 1,
      }),
    });
  });

  await page.route('**/api/v1/autonomous-exam/results*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '901',
            title: 'B.Tech Semester 1 Regular Result — Nov-Dec 2026',
            exam_session_title: 'Nov-Dec 2026 Regular End-Semester Examination',
            status: 'published',
            pass_count: 56,
            backlog_count: 4,
            website_slug: 'dait-nov-dec-2026-sem1',
          },
        ],
        total: 1,
      }),
    });
  });

  await page.route('**/api/v1/autonomous-exam/revaluations*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1001',
            student_name: 'Riya Kulkarni',
            prn: 'DAITPRN002',
            course_code: 'CS101',
            exam_name: 'CS101 End-Sem Theory',
            kind: 'revaluation',
            old_marks: '44.00',
            revised_marks: '48.00',
            re_evaluator_name: 'Dr. Raghavendra Kulkarni',
            status: 'reviewed',
          },
        ],
        total: 1,
      }),
    });
  });

  await page.route('**/api/v1/autonomous-exam/ledgers*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [{ id: '1101', title: 'B.Tech CSE 2026-27 Semester 1 Master Tabulation Ledger' }],
        total: 1,
      }),
    });
  });

  await page.route('**/api/v1/autonomous-exam/grade-cards*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        structures: [{ id: '1201', config: { title: 'CBCS Semester Grade Card' } }],
        issues: [
          {
            id: '1202',
            serial_no: 'GC-DAIT-26-05001',
            prn: 'DAITPRN001',
            student_name: 'Aarav Deshmukh',
            result_title: 'B.Tech Semester 1 Regular Result',
            issued_on_ddmmyyyy: '15/12/2026',
          },
        ],
      }),
    });
  });

  await page.route('**/api/v1/autonomous-exam/transcripts*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1301',
            student_name: 'Aarav Deshmukh',
            prn: 'DAITPRN001',
            kind: 'transcript',
            copies: 2,
            status: 'approved',
          },
        ],
        total: 1,
      }),
    });
  });

  await page.route('**/api/v1/autonomous-exam/public/results/dait-nov-dec-2026-sem1', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: '901',
        title: 'B.Tech Semester 1 Regular Result — Nov-Dec 2026',
        exam_session_title: 'Nov-Dec 2026 Regular End-Semester Examination',
        institution_name: 'Demo Autonomous Institute of Technology',
        published_at_ddmmyyyy: '13/12/2026',
      }),
    });
  });

  await page.route('**/api/v1/autonomous-exam/public/results/dait-nov-dec-2026-sem1/lookup', async (route: any) => {
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({
        result_title: 'B.Tech Semester 1 Regular Result — Nov-Dec 2026',
        published_at_ddmmyyyy: '13/12/2026',
        student: {
          student_name: 'Aarav Deshmukh',
          prn: 'DAITPRN001',
          admission_no: 'ADM-DAIT-0001',
        },
        courses: [
          {
            course_code: 'CS101',
            course_title: 'Data Structures & Algorithms',
            credits: '4.0',
            internal_marks: '36.00',
            external_marks: '52.00',
            total_marks: '88.00',
            grace_marks: '0.00',
            grade: 'A+',
            result: 'pass',
          },
        ],
        summary: { sgpa: '9.00', cgpa: '9.00', credits_earned: '4.0' },
      }),
    });
  });

  await page.route('**/api/v1/autonomous-exam/student/dashboard*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        student: {
          id: '1',
          admission_no: 'ADM-DAIT-0001',
          prn: 'DAITPRN001',
          student_name: 'Aarav Deshmukh',
        },
        assessments: [],
        exam_forms: [
          {
            id: '801',
            title: 'Nov-Dec 2026 Odd Semester Regular & Backlog Exam Form',
            semester_type: 'odd',
            application_id: '851',
            application_status: 'approved',
          },
        ],
        hall_tickets: [
          {
            id: '301',
            exam_id: '201',
            course_code: 'CS101',
            exam_name: 'CS101 End-Semester Autonomous Theory Exam',
            hall_name: 'COE Exam Hall 101',
            seat_row: 1,
            seat_col: 1,
            eligible: true,
          },
        ],
        published_results: [
          {
            id: '951',
            result_title: 'B.Tech Semester 1 Regular Result — Nov-Dec 2026',
            sgpa: '9.00',
            cgpa: '9.00',
            credits_earned: '22.0',
          },
        ],
        course_results: [
          {
            id: '961',
            course_code: 'CS101',
            course_title: 'Data Structures & Algorithms',
            total_marks: '88.00',
            grace_marks: '0.00',
            grade: 'A+',
            result: 'pass',
          },
        ],
        grade_cards: [{ id: '1202', serial_no: 'GC-DAIT-26-05001' }],
        revaluation_requests: [],
        transcript_requests: [{ id: '1301', kind: 'transcript', copies: 2, status: 'approved' }],
        detention_records: [],
        malpractice_cases: [],
      }),
    });
  });
}

async function attachAffiliatedCollegeMocks(page: any) {
  await page.route('**/api/v1/me', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        userId: '2',
        displayName: 'Prof. Priya Patel (Demo Affiliated)',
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
            modules: [{ code: 'course_management', name: 'Courses', path: '/course-management' }],
          },
        ],
      }),
    });
  });

  await page.route('**/api/v1/autonomous-exam/**', async (route: any) => {
    await route.fulfill({
      status: 403,
      contentType: 'application/json',
      body: JSON.stringify({
        title: 'Module Disabled',
        code: 'MODULE_DISABLED',
        message: "Module 'autonomous_exam' is not available for institution type 'affiliated_college'",
      }),
    });
  });
}

test.describe('Prompt 33: Exam office (autonomous) smoke suite', () => {
  test('opens all Admin Exam Office tabs, Blind DVS drawer, Public PRN+DOB Result page, and 360px Student Dashboard for Demo Autonomous College', async ({
    page,
  }) => {
    await attachAutonomousCollegeMocks(page);

    // 1. Admin Web (/autonomous-exam)
    await page.goto('/autonomous-exam');
    await expect(page.getByRole('heading', { name: 'Exam office (autonomous)', exact: true })).toBeVisible();
    await expect(page.getByTestId('autonomous-exam-dashboard-tab')).toContainText(
      'CS101 End-Semester Autonomous Theory Exam'
    );

    await page.getByRole('tab', { name: 'Assessments & Exams' }).click();
    await expect(page.getByTestId('autonomous-exam-assessments-tab')).toContainText(
      'B.Tech Semester 1 End-Semester Assessment'
    );

    await page.getByRole('tab', { name: 'Hall Tickets & Seating' }).click();
    await expect(page.getByTestId('autonomous-exam-seating-tab')).toContainText('Unpaid fees balance INR 12000.00');
    await expect(page.getByTestId('autonomous-exam-seating-tab')).toContainText('COE Exam Hall 101');

    await page.getByRole('tab', { name: 'Barcodes, Packets & Blind DVS' }).click();
    await expect(page.getByTestId('autonomous-exam-dvs-tab')).toContainText('BC-DAIT-26-0001');
    await expect(page.getByTestId('autonomous-exam-dvs-tab')).toContainText('DMY-DAIT-9001');
    await page.getByRole('button', { name: 'Open DVS preview' }).first().click();
    await expect(page.getByTestId('blind-dvs-preview-drawer')).toContainText('Page 1 of 16');
    await page.getByRole('button', { name: 'Close' }).first().click();

    await page.getByRole('tab', { name: 'Exam Forms & Transcripts' }).click();
    await expect(page.getByTestId('autonomous-exam-forms-transcripts-tab')).toContainText(
      'Nov-Dec 2026 Odd Semester Regular & Backlog Exam Form'
    );

    await page.getByRole('tab', { name: 'Results & Re-Evaluation' }).click();
    await expect(page.getByTestId('autonomous-exam-results-tab')).toContainText(
      'B.Tech Semester 1 Regular Result — Nov-Dec 2026'
    );

    await page.getByRole('tab', { name: 'Ledgers, Grade Cards & Reports' }).click();
    await expect(page.getByTestId('autonomous-exam-ledgers-gradecards-tab')).toContainText('GC-DAIT-26-05001');

    await page.getByRole('tab', { name: 'Settings (24)' }).click();
    await expect(page.getByTestId('autonomous-exam-settings-tab')).toContainText(
      'Controller of Examinations Master Switches'
    );

    // 2. Public Result Website (/public/results/dait-nov-dec-2026-sem1)
    await page.goto('/public/results/dait-nov-dec-2026-sem1');
    await expect(page.getByTestId('public-autonomous-result-page')).toContainText(
      'Demo Autonomous Institute of Technology'
    );
    await page.getByPlaceholder('e.g. PRN000001').fill('DAITPRN001');
    await page.getByPlaceholder('15/05/2006').fill('15/05/2006');
    await page.getByRole('button', { name: 'View result' }).click();
    await expect(page.getByTestId('public-result-statement')).toContainText('SGPA: 9.00');

    // 3. Student Web (/student-autonomous-exam) at 360px phone viewport
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto('/student-autonomous-exam');
    await expect(page.getByTestId('student-autonomous-exam-page')).toContainText('Aarav Deshmukh');
    await expect(page.getByTestId('student-autonomous-exam-page')).toContainText('GC-DAIT-26-05001');
  });

  test('hides navigation and shows 403 MODULE_DISABLED on Admin and Student screens for Demo Affiliated College', async ({
    page,
  }) => {
    await attachAffiliatedCollegeMocks(page);

    await page.goto('/autonomous-exam');
    await expect(page.getByTestId('autonomous-exam-module-disabled')).toContainText('MODULE_DISABLED');
    await expect(page.getByRole('navigation').first()).not.toContainText('Exam office (autonomous)');

    await page.goto('/student-autonomous-exam');
    await expect(page.getByTestId('student-autonomous-exam-disabled')).toContainText('MODULE_DISABLED');
  });
});
