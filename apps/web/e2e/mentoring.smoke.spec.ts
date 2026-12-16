import { test, expect } from '@playwright/test';

async function attachMentoringMocks(page: any, collegeLabel: 'Autonomous' | 'Affiliated') {
  const tag = collegeLabel === 'Autonomous' ? 'DAIT' : 'DAASC';
  const deptCode = collegeLabel === 'Autonomous' ? 'CSE' : 'IT';

  await page.route('**/api/v1/me', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        userId: '1',
        displayName: `Dr. Ananya Rao (${collegeLabel})`,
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
            modules: [{ code: 'mentoring', name: 'Mentoring', path: '/mentoring' }],
          },
        ],
      }),
    });
  });

  const sampleQuestions = [
    {
      id: '10',
      body: 'Which subjects require extra doubt-clearing tutorials this month?',
      kind: 'text',
      options: null,
      is_active: true,
      meetings_count: 1,
      responses_count: 1,
    },
    {
      id: '11',
      body: 'How prepared do you feel for mid-semester assessments?',
      kind: 'choice',
      options: ['Well Prepared', 'On Track', 'Need Extra Practice'],
      is_active: true,
      meetings_count: 1,
      responses_count: 1,
    },
  ];

  const sampleMeeting = {
    id: '501',
    mentor_id: '7',
    mentor_code: 'FAC-01',
    mentor_name: 'Dr. Ananya Rao',
    department_code: deptCode,
    department_name: `Department of ${deptCode}`,
    term_id: '1',
    term_name: 'Semester 4',
    agenda: `${tag} Mid-Semester Progress & Attendance Review`,
    held_at: '2026-12-15T10:30:00.000Z',
    held_at_ddmmyyyy: '15/12/2026',
    held_at_ist: '15/12/2026, 16:00',
    remarks: 'Reviewed laboratory milestones and attendance above 85%.',
    meeting_link: 'https://meet.campus-erp.edu.in/mentoring-room',
    file_ids: ['901'],
    question_ids: ['10'],
    attachments: [
      {
        id: '901',
        file_name: 'mid_semester_action_plan.pdf',
        mime_type: 'application/pdf',
        size_bytes: '86016',
        download_url: '/files/mentoring/mid_semester_action_plan.pdf',
      },
    ],
    attachments_count: 1,
    participants_count: 2,
    attended_count: 1,
    absent_count: 1,
    questions_count: 1,
    participants: [
      {
        meeting_id: '501',
        student_id: '21',
        serial_no: 1,
        admission_no: `${tag}-001`,
        student_name: 'Dev Patel',
        attended: true,
        mentee_feedback: 'Clear weekly study schedule.',
      },
      {
        meeting_id: '501',
        student_id: '22',
        serial_no: 2,
        admission_no: `${tag}-002`,
        student_name: 'Sneha Kulkarni',
        attended: false,
        mentee_feedback: null,
      },
    ],
    questions: [sampleQuestions[0]],
    responses: [
      {
        meeting_id: '501',
        question_id: '10',
        student_id: '21',
        admission_no: `${tag}-001`,
        student_name: 'Dev Patel',
        question_body: sampleQuestions[0].body,
        response: 'Operating systems virtual memory paging.',
        mentor_reply: '1. Attend Thursday lab.\n2. Complete practice set 3.',
      },
    ],
  };

  const activeMentees = [
    {
      id: '301',
      mentor_id: '7',
      mentor_code: 'FAC-01',
      mentor_name: 'Dr. Ananya Rao',
      student_id: '21',
      serial_no: 1,
      admission_no: `${tag}-001`,
      student_name: 'Dev Patel',
      program_code: `BTECH-${deptCode}`,
      term_name: 'Semester 4',
      section_name: 'Section A',
      from_date: '2026-07-01',
      to_date: null,
      from_date_ddmmyyyy: '01/07/2026',
      to_date_ddmmyyyy: 'Ongoing',
      is_active: true,
      meetings_count: 2,
      attended_meetings_count: 2,
    },
  ];

  const inactiveMentees = [
    {
      id: '302',
      mentor_id: '7',
      mentor_code: 'FAC-01',
      mentor_name: 'Dr. Ananya Rao',
      student_id: '22',
      serial_no: 2,
      admission_no: `${tag}-002`,
      student_name: 'Sneha Kulkarni',
      program_code: `BTECH-${deptCode}`,
      term_name: 'Semester 4',
      section_name: 'Section A',
      from_date: '2025-07-01',
      to_date: '2026-05-31',
      from_date_ddmmyyyy: '01/07/2025',
      to_date_ddmmyyyy: '31/05/2026',
      is_active: false,
      meetings_count: 1,
      attended_meetings_count: 1,
    },
  ];

  await page.route('**/api/v1/mentoring/overview*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        actor: {
          user_id: '1',
          employee_id: '7',
          student_id: null,
          display_name: 'Dr. Ananya Rao',
          role_kind: 'admin',
          is_college_admin: true,
        },
        kpis: {
          active_mentors: 2,
          total_teaching_faculty: 4,
          active_mentees: 1,
          inactive_mentees: 1,
          unassigned_students: 0,
          total_meetings: 1,
          total_participations: 2,
          attended_participations: 1,
          attendance_rate_pct: '50.00',
          active_questions: 2,
          answered_responses: 1,
          mentor_replied_count: 1,
          rules_count: 1,
          guidelines_count: 1,
          pending_transfers: 1,
        },
        recent_meetings: [sampleMeeting],
        department_summary: [
          {
            department_id: '1',
            department_code: deptCode,
            department_name: `Department of ${deptCode}`,
            active_mentors: 2,
            active_mentees: 1,
            meetings_held: 1,
          },
        ],
        settings: {
          custom_header_html: '<header><h2>{{institute_name}}</h2></header>',
          custom_footer_html: '<footer>{{printed_date}}</footer>',
          show_mentor_signature: true,
          mentor_signature_label: 'Signature of Faculty Mentor',
          hod_signature_label: 'Head of Department',
          principal_signature_label: 'Principal',
          order_mentees_by_serial_no: true,
          show_inactive_mentees_on_dashboard: true,
          require_transfer_approval: true,
        },
        templates: [],
        lookups: {
          departments: [{ id: '1', code: deptCode, name: `Department of ${deptCode}` }],
          programs: [{ id: '1', department_id: '1', code: `BTECH-${deptCode}`, name: `B.Tech ${deptCode}` }],
          academic_years: [{ id: '1', label: '2026-27', is_current: true, starts_on: '2026-06-01', ends_on: '2027-05-31' }],
          terms: [{ id: '1', academic_year_id: '1', name: 'Semester 4', seq: 4, academic_year_label: '2026-27' }],
          sections: [{ id: '1', name: 'Section A', term_id: '1', term_name: 'Semester 4', program_id: '1', program_code: `BTECH-${deptCode}`, program_name: `B.Tech ${deptCode}` }],
          mentors: [{ id: '7', employee_code: 'FAC-01', name: 'Dr. Ananya Rao', department_name: `Department of ${deptCode}` }],
          students: [
            { id: '21', serial_no: 1, admission_no: `${tag}-001`, name: 'Dev Patel', section_name: 'Section A', current_mentor_id: '7', current_mentor_name: 'Dr. Ananya Rao' },
            { id: '22', serial_no: 2, admission_no: `${tag}-002`, name: 'Sneha Kulkarni', section_name: 'Section A', current_mentor_id: null, current_mentor_name: null },
          ],
          questions: sampleQuestions,
        },
      }),
    });
  });

  await page.route('**/api/v1/mentoring/meetings/501', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(sampleMeeting),
    });
  });

  await page.route('**/api/v1/mentoring/meetings*', async (route: any) => {
    if (route.request().url().includes('/meetings/501')) return route.fallback();
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [sampleMeeting],
        total: 1,
        page: 1,
        limit: 20,
        totalPages: 1,
      }),
    });
  });

  await page.route('**/api/v1/mentoring/questions*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: sampleQuestions,
        total: 2,
        page: 1,
        limit: 100,
        totalPages: 1,
      }),
    });
  });

  await page.route('**/api/v1/mentoring/mentors*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            mentor_id: '7',
            employee_code: 'FAC-01',
            designation: 'Associate Professor',
            staff_type: 'teaching',
            department_code: deptCode,
            department_name: `Department of ${deptCode}`,
            mentor_name: 'Dr. Ananya Rao',
            active_mentees_count: 1,
            inactive_mentees_count: 1,
            meetings_count: 1,
            pending_transfers_count: 1,
          },
        ],
        total: 1,
        page: 1,
        limit: 100,
        totalPages: 1,
      }),
    });
  });

  await page.route('**/api/v1/mentoring/assignments*', async (route: any) => {
    const isInactive = route.request().url().includes('status=inactive');
    const items = isInactive ? inactiveMentees : activeMentees;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: items,
        total: items.length,
        page: 1,
        limit: 100,
        totalPages: 1,
      }),
    });
  });

  await page.route('**/api/v1/mentoring/transfers*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '701',
            student_id: '22',
            serial_no: 2,
            admission_no: `${tag}-002`,
            student_name: 'Sneha Kulkarni',
            from_mentor_id: '8',
            from_mentor_name: 'Prof. Karthik Iyer',
            to_mentor_id: '7',
            to_mentor_name: 'Dr. Ananya Rao',
            status: 'requested',
            reason: 'Honours research specialisation alignment',
            requested_at: '2026-12-14T10:00:00Z',
            requested_at_ddmmyyyy: '14/12/2026',
          },
        ],
        total: 1,
        page: 1,
        limit: 100,
        totalPages: 1,
      }),
    });
  });

  await page.route('**/api/v1/mentoring/guidelines*', async (route: any) => {
    const isRule = route.request().url().includes('kind=rule');
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: isRule
          ? [
              {
                id: '801',
                kind: 'rule',
                title: `${tag} Minimum Two Mentoring Sessions Per Semester`,
                body: 'Mandatory twice per semester.',
                file_id: null,
              },
            ]
          : [
              {
                id: '802',
                kind: 'guideline',
                title: `${tag} Holistic 360-Degree Mentee Review Handbook`,
                body: 'Review attendance, exams, results, library, LMS, events, feedback, and fees.',
                file_id: '902',
                file_name: 'mentoring_handbook.pdf',
                download_url: '/files/mentoring/mentoring_handbook.pdf',
              },
            ],
        total: 1,
        page: 1,
        limit: 100,
        totalPages: 1,
      }),
    });
  });

  await page.route('**/api/v1/mentoring/reports/*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        report_code: 'meetings_report',
        title: 'Mentoring Meetings Report',
        semester_filtering_clarification:
          'Semester-wise filtering matches meetings tagged to the selected semester or involving mentees enrolled in that semester.',
        signature_provision: {
          show_mentor_signature: true,
          mentor_signature_label: 'Signature of Faculty Mentor',
          hod_signature_label: 'Head of Department',
          principal_signature_label: 'Principal',
        },
        rows: [
          {
            ...sampleMeeting,
            semester_name: 'Semester 4',
            attendance_summary: '1 Present / 1 Absent',
            mentee_attendance: [
              { student_id: '21', serial_no: 1, student_name: 'Dev Patel', attended: true, attendance_status: 'Present' },
              { student_id: '22', serial_no: 2, student_name: 'Sneha Kulkarni', attended: false, attendance_status: 'Absent' },
            ],
          },
        ],
      }),
    });
  });

  await page.route('**/api/v1/mentoring/my-mentees*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        actor: { displayName: 'Dr. Ananya Rao' },
        mentor: {
          mentor_id: '7',
          employee_code: 'FAC-01',
          mentor_name: 'Dr. Ananya Rao',
          department_name: `Department of ${deptCode}`,
        },
        counts: {
          active_mentees: 1,
          inactive_mentees: 1,
          meetings_conducted: 1,
        },
        active_mentees: activeMentees,
        inactive_mentees: inactiveMentees,
        meetings: [sampleMeeting],
        guidelines: [],
      }),
    });
  });

  await page.route('**/api/v1/mentoring/mentees/*/360', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        profile: {
          student_id: '21',
          serial_no: 1,
          admission_no: `${tag}-001`,
          full_name: 'Dev Patel',
          program_name: `B.Tech ${deptCode}`,
          program_code: `BTECH-${deptCode}`,
          term_name: 'Semester 4',
          section_name: 'Section A',
          email: 'dev.patel@campus.test',
          guardians: [{ name: 'Ramesh Patel', relation: 'Father', phone: '9876543210' }],
        },
        module_switches: {
          academic_planning: true,
          online_exam: true,
          result_analysis: true,
          assignments: true,
          library: false,
          lms: true,
          events: true,
          online_feedback: true,
          fees: true,
          admissions: true,
        },
        mentoring: {
          current_mentor: activeMentees[0],
          previous_mentors: inactiveMentees,
          all_mentor_assignments: [...activeMentees, ...inactiveMentees],
          transfer_history: [],
          meetings: [sampleMeeting],
          responses: sampleMeeting.responses,
          summary: {
            total_meetings: 1,
            attended_meetings: 1,
            responses_submitted: 1,
            previous_mentors_count: 1,
          },
        },
        interview_details: { module_code: 'admissions', enabled: true, data: { enquiries: [], evaluation_rounds: [] } },
        consent_declaration: {
          module_code: 'admissions',
          enabled: true,
          data: {
            declaration_acknowledged: true,
            declaration_statement: 'I hereby declare that all particulars furnished at admission are true.',
            supporting_documents: [],
          },
        },
        attendance: { module_code: 'academic_planning', enabled: true, data: { summary: { overall_percentage: '91.50', total_conducted: 42 } } },
        exam: { module_code: 'online_exam', enabled: true, data: { exams: [] } },
        results: { module_code: 'result_analysis', enabled: true, data: { summary: { overall_percentage: '84.00', learner_level: 'Advanced' }, exam_results: [] } },
        assignments: { module_code: 'assignments', enabled: true, data: { assignments: [] } },
        library: { module_code: 'library', enabled: false, code: 'MODULE_DISABLED', message: "Library module ('library') is switched off for this college.", data: null },
        lms: { module_code: 'lms', enabled: true, data: { summary: { enrolled_courses: 2, completed_courses: 1 }, courses: [] } },
        events: { module_code: 'events', enabled: true, data: { summary: { registered_events: 1, attended_events: 1 }, events: [] } },
        feedback: { module_code: 'online_feedback', enabled: true, data: { summary: { submitted_surveys_count: 2 }, submissions: [] } },
        fees: { module_code: 'fees', enabled: true, data: { summary: { total_invoiced: '65000.00', total_balance: '0.00' }, invoices: [] } },
      }),
    });
  });

  await page.route('**/api/v1/mentoring/student/portal*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        student: {
          id: '21',
          serial_no: 1,
          admission_no: `${tag}-001`,
          student_name: 'Dev Patel',
        },
        assigned_mentor: {
          id: '301',
          mentor_id: '7',
          mentor_code: 'FAC-01',
          mentor_name: 'Dr. Ananya Rao',
          designation: 'Associate Professor',
          department_name: `Department of ${deptCode}`,
          mentor_email: 'ananya.rao@campus.test',
          from_date_ddmmyyyy: '01/07/2026',
          to_date_ddmmyyyy: 'Ongoing',
          is_active: true,
        },
        assigned_mentors: [
          {
            id: '301',
            mentor_code: 'FAC-01',
            mentor_name: 'Dr. Ananya Rao',
            department_name: `Department of ${deptCode}`,
            from_date_ddmmyyyy: '01/07/2026',
            to_date_ddmmyyyy: 'Ongoing',
            is_active: true,
          },
        ],
        requested_mentors: [
          {
            id: '701',
            to_mentor_name: 'Prof. Karthik Iyer',
            status: 'requested',
            reason: 'Systems research project',
            requested_at_ddmmyyyy: '14/12/2026',
          },
        ],
        available_mentors: [
          { mentor_id: '8', employee_code: 'FAC-02', mentor_name: 'Prof. Karthik Iyer', department_name: `Department of ${deptCode}` },
        ],
        terms: [{ id: '1', name: 'Semester 4', seq: 4 }],
        meetings: [
          {
            ...sampleMeeting,
            attended: true,
            is_upcoming: false,
            questions_count: 1,
            answered_questions_count: 1,
            pending_questions_count: 0,
            questions: [
              {
                question_id: '10',
                body: sampleQuestions[0].body,
                kind: 'text',
                options: null,
                response: 'Operating systems virtual memory paging.',
                mentor_reply: '1. Attend Thursday lab.\n2. Complete practice set 3.',
              },
            ],
          },
        ],
        rules: [
          {
            id: '801',
            kind: 'rule',
            title: `${tag} Minimum Two Mentoring Sessions Per Semester`,
            body: 'Mandatory twice per semester.',
          },
        ],
        guidelines: [
          {
            id: '802',
            kind: 'guideline',
            title: `${tag} Holistic 360-Degree Mentee Review Handbook`,
            body: 'Review attendance, exams, results, library, LMS, events, feedback, and fees.',
          },
        ],
        kpis: {
          total_meetings: 1,
          attended_meetings: 1,
          attendance_pct: '100.00',
          total_questions: 1,
          answered_questions: 1,
          pending_questions: 0,
        },
      }),
    });
  });
}

for (const collegeType of ['Autonomous', 'Affiliated'] as const) {
  test.describe(`Prompt 32: Mentoring smoke suite (${collegeType} college)`, () => {
    test(`opens Admin Mentoring tabs (Dashboard, Meetings, Questions, Mentors, Rules, Guidelines, Reports, Setting) for ${collegeType} college`, async ({
      page,
    }) => {
      await attachMentoringMocks(page, collegeType);
      const tag = collegeType === 'Autonomous' ? 'DAIT' : 'DAASC';

      await page.goto('/mentoring');
      await expect(page.getByRole('heading', { name: 'Mentoring', exact: true })).toBeVisible();
      await expect(page.getByTestId('mentoring-dashboard-tab')).toContainText(
        `${tag} Mid-Semester Progress & Attendance Review`
      );

      // Meetings tab + View Meeting Details drawer
      await page.getByRole('tab', { name: 'Meetings' }).click();
      await expect(page.getByTestId('mentoring-meetings-tab')).toContainText(
        `${tag} Mid-Semester Progress & Attendance Review`
      );
      await page.getByRole('button', { name: 'View details' }).first().click();
      await expect(page.getByTestId('mentoring-meeting-details-drawer')).toContainText(
        'Join meeting link'
      );
      await page.getByRole('button', { name: 'Done' }).click();

      // Questions tab
      await page.getByRole('tab', { name: 'Questions' }).click();
      await expect(page.getByTestId('mentoring-questions-tab')).toContainText(
        'Which subjects require extra doubt-clearing tutorials'
      );

      // Mentors tab + Active Mentees + Transfer Mentees Requests
      await page.getByRole('tab', { name: 'Mentors' }).click();
      await expect(page.getByTestId('mentoring-mentors-tab')).toContainText('Dr. Ananya Rao');
      await page.getByRole('button', { name: 'Transfer Mentees Requests' }).click();
      await expect(page.getByTestId('mentoring-mentors-tab')).toContainText(
        'Honours research specialisation alignment'
      );

      // Rules & Guidelines tabs
      await page.getByRole('tab', { name: 'Rules' }).click();
      await expect(page.getByTestId('mentoring-rules-tab')).toContainText(
        `${tag} Minimum Two Mentoring Sessions`
      );

      await page.getByRole('tab', { name: 'Guidelines' }).click();
      await expect(page.getByTestId('mentoring-guidelines-tab')).toContainText(
        `${tag} Holistic 360-Degree Mentee Review Handbook`
      );

      // Reports tab
      await page.getByRole('tab', { name: 'Reports' }).click();
      await expect(page.getByTestId('mentoring-reports-tab')).toContainText(
        'Semester-wise Filtering Clarification'
      );
      await expect(page.getByTestId('mentoring-reports-tab')).toContainText(
        'Signature of Faculty Mentor'
      );

      // Setting tab
      await page.getByRole('tab', { name: 'Setting' }).click();
      await expect(page.getByTestId('mentoring-settings-tab')).toContainText(
        'Custom Header and Footer Configuration for Mentoring Reports'
      );
    });

    test(`opens Staff Self-Service My Mentees (360° view, Faculty App Questions, Email) for ${collegeType} college`, async ({
      page,
    }) => {
      await attachMentoringMocks(page, collegeType);
      const tag = collegeType === 'Autonomous' ? 'DAIT' : 'DAASC';

      await page.goto('/my-mentees');
      await expect(page.getByTestId('staff-my-mentees-page')).toBeVisible();
      await expect(page.getByText(`${tag}-001`).first()).toBeVisible();

      // Open 360° Mentee View Drawer and verify module switch handling
      await page.getByRole('button', { name: /Mentee's details \(360°\)/ }).first().click();
      await expect(page.getByTestId('mentee-360-view-drawer')).toContainText('Dev Patel');
      await page.getByRole('tab', { name: 'Attendance' }).click();
      await expect(page.getByTestId('mentee-360-view-drawer')).toContainText('91.50%');
      await page.getByRole('tab', { name: 'Library' }).click();
      await expect(page.getByTestId('module-disabled-library')).toContainText('MODULE_DISABLED');
      await page.getByRole('button', { name: 'Close' }).first().click();

      // Faculty App Mobile Meeting Questions tab
      await page.getByRole('tab', { name: /Faculty App: Meeting Questions/ }).click();
      await expect(page.getByTestId('faculty-app-meeting-questions-panel')).toContainText(
        `${tag} Mid-Semester Progress & Attendance Review`
      );
    });

    test(`opens Student Web Mentoring and 360px Mobile Student App for ${collegeType} college`, async ({
      page,
    }) => {
      await attachMentoringMocks(page, collegeType);
      const tag = collegeType === 'Autonomous' ? 'DAIT' : 'DAASC';

      // 1. Student Web (/student-mentoring)
      await page.goto('/student-mentoring');
      await expect(page.getByTestId('student-mentoring-web-page')).toContainText('Dr. Ananya Rao');
      await expect(page.getByRole('link', { name: 'Join meeting' }).first()).toBeVisible();
      await page.getByRole('tab', { name: 'View Questions' }).click();
      await expect(page.getByTestId('student-web-questions-tab')).toContainText(
        '1. Attend Thursday lab.'
      );

      // 2. 360px Mobile Student App (/student-app-mentoring)
      await page.setViewportSize({ width: 360, height: 780 });
      await page.goto('/student-app-mentoring');
      await expect(page.getByTestId('student-app-mentoring-page')).toBeVisible();
      await expect(page.getByTestId('student-app-meetings-section')).toContainText(
        `${tag} Mid-Semester Progress`
      );
      await page.getByRole('tab', { name: 'Mentors' }).click();
      await expect(page.getByTestId('student-app-mentors-section')).toContainText('Dr. Ananya Rao');
      await page.getByRole('button', { name: /Requested Mentors/ }).click();
      await expect(page.getByTestId('student-app-mentors-section')).toContainText(
        'Prof. Karthik Iyer'
      );
    });
  });
}
