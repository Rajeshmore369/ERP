import { test, expect } from '@playwright/test';

async function attachRubricsMocks(page: any, collegeLabel: 'Autonomous' | 'Affiliated') {
  const tag = collegeLabel === 'Autonomous' ? 'DAIT' : 'DAASC';
  const deptCode = collegeLabel === 'Autonomous' ? 'CSE' : 'IT';

  await page.route('**/api/v1/me', async (route: any) => {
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
              { code: 'outcomes', name: 'Outcome-based education', path: '/outcomes' },
              { code: 'rubrics', name: 'Rubrics and projects', path: '/rubrics' },
            ],
          },
        ],
      }),
    });
  });

  const sampleRubric = {
    id: '1',
    code: `${tag}-RUB-01`,
    title: `${tag} Capstone Engineering Design, Implementation & Experimental Verification Rubric`,
    title_length: 84,
    applies_to: 'project',
    levels_count: 4,
    criteria_count: 2,
    pi_criteria_count: 1,
    custom_criteria_count: 1,
    max_level_score: '4.00',
    max_total_score: '8.00',
    linked_projects_count: 1,
    evaluations_count: 2,
    levels: [
      { id: '1', rubric_id: '1', name: 'Exemplary', score: '4.00', seq: 1 },
      { id: '2', rubric_id: '1', name: 'Proficient', score: '3.00', seq: 2 },
      { id: '3', rubric_id: '1', name: 'Developing', score: '2.00', seq: 3 },
      { id: '4', rubric_id: '1', name: 'Beginning', score: '1.00', seq: 4 },
    ],
    criteria: [
      {
        id: '101',
        rubric_id: '1',
        pi_id: '11',
        pi_code: '3.1.1',
        po_code: 'PO3',
        pi_statement: 'Formulate verifiable system architecture specifications.',
        category_type: 'performance_indicator',
        title: '[PO3 · PI 3.1.1] Formulate verifiable system architecture specifications.',
        scale: [
          { seq: 1, score: 4, label: 'Exemplary', desc: 'Complete formal specification and benchmark suite.' },
          { seq: 2, score: 3, label: 'Proficient', desc: 'Clear system architecture and test coverage.' },
          { seq: 3, score: 2, label: 'Developing', desc: 'Partial specification with gaps.' },
          { seq: 4, score: 1, label: 'Beginning', desc: 'Minimal architectural clarity.' },
        ],
      },
      {
        id: '102',
        rubric_id: '1',
        pi_id: null,
        category_type: 'custom',
        title: 'Oral Viva Defence & Team Documentation (Custom Category)',
        scale: [
          { seq: 1, score: 4, label: 'Exemplary', desc: 'Crisp live demo and deep analytical defence.' },
          { seq: 2, score: 3, label: 'Proficient', desc: 'Accurate responses across core modules.' },
          { seq: 3, score: 2, label: 'Developing', desc: 'Basic walkthrough.' },
          { seq: 4, score: 1, label: 'Beginning', desc: 'Incomplete presentation.' },
        ],
      },
    ],
  };

  const sampleProject = {
    id: '50',
    kind: 'project',
    title: `${tag} Multilingual Campus Knowledge Graph & Grievance Triage Platform`,
    offering_id: '10',
    course_code: `${deptCode}-701`,
    course_title: 'Major Capstone Project',
    department_code: deptCode,
    term_name: 'Semester 7',
    guide_id: '5',
    guide_name: 'Prof. Ananya Kulkarni',
    organisation: 'In-House Systems Lab',
    from_date: '2026-07-15',
    to_date: '2026-11-28',
    from_date_display: '15/07/2026',
    to_date_display: '28/11/2026',
    project_type_id: '1',
    project_type_label: 'Major / Capstone Project',
    rubric_weightage: { rubrics: [{ rubric_id: '1', weight_pct: 100 }] },
    total_weight_pct: '100.00',
    attached_rubrics_count: 1,
    attendees_count: 2,
    evaluated_students_count: 1,
    evaluation_status: 'partial',
    average_score_pct: '87.50',
    attached_rubrics: [{ ...sampleRubric, weight_pct: '100.00' }],
    attendees: [
      {
        work_id: '50',
        student_id: '201',
        admission_no: `${tag}-ADM-001`,
        roll_no: `${deptCode}-01`,
        student_name: 'Aarav Sharma',
        position_index: 1,
        prev_student_id: null,
        next_student_id: '202',
        assessor_name: 'Prof. Ananya Kulkarni',
        evaluation_status: 'evaluated',
        criteria_required: 2,
        criteria_evaluated: 2,
        raw_obtained_score: '7',
        raw_max_score: '8.00',
        weighted_percentage: '87.50',
        rubric_breakdowns: [
          {
            rubric_id: '1',
            rubric_code: sampleRubric.code,
            rubric_title: sampleRubric.title,
            weight_pct: '100.00',
            criteria_total: 2,
            criteria_evaluated: 2,
            obtained_score: '7',
            max_score: '8.00',
            percentage: '87.50',
            weighted_score: '87.50',
            criteria_scores: [
              { criterion_id: '101', title: sampleRubric.criteria[0].title, max_score: '4.00', score: 4 },
              { criterion_id: '102', title: sampleRubric.criteria[1].title, max_score: '4.00', score: 3 },
            ],
          },
        ],
      },
      {
        work_id: '50',
        student_id: '202',
        admission_no: `${tag}-ADM-002`,
        roll_no: `${deptCode}-02`,
        student_name: 'Diya Nair',
        position_index: 2,
        prev_student_id: '201',
        next_student_id: null,
        assessor_name: null,
        evaluation_status: 'pending',
        criteria_required: 2,
        criteria_evaluated: 0,
        raw_obtained_score: '0',
        raw_max_score: '8.00',
        weighted_percentage: '0.00',
        rubric_breakdowns: [
          {
            rubric_id: '1',
            rubric_code: sampleRubric.code,
            rubric_title: sampleRubric.title,
            weight_pct: '100.00',
            criteria_total: 2,
            criteria_evaluated: 0,
            obtained_score: '0',
            max_score: '8.00',
            percentage: '0.00',
            weighted_score: '0.00',
            criteria_scores: [
              { criterion_id: '101', title: sampleRubric.criteria[0].title, max_score: '4.00', score: null },
              { criterion_id: '102', title: sampleRubric.criteria[1].title, max_score: '4.00', score: null },
            ],
          },
        ],
      },
    ],
    dashboard_kpis: {
      attendees_count: 2,
      attached_rubrics_count: 1,
      total_weight_pct: '100.00',
      evaluated_students_count: 1,
      partial_students_count: 0,
      pending_students_count: 1,
      average_weighted_pct: '87.50',
    },
  };

  await page.route('**/api/v1/rubrics/overview*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        kpis: {
          total_rubrics: 3,
          project_rubrics_count: 1,
          seminar_rubrics_count: 1,
          internship_rubrics_count: 1,
          assignment_rubrics_count: 0,
          total_levels: 11,
          total_criteria: 6,
          pi_linked_criteria_count: 3,
          custom_criteria_count: 3,
          total_projects: 2,
          projects_kind_count: 1,
          seminars_kind_count: 0,
          internships_kind_count: 1,
          total_project_types: 10,
          total_attendees: 5,
          evaluated_attendees: 3,
          pending_attendees: 2,
          average_score_pct: '87.50',
        },
        projects_by_type: [
          { project_type_id: '1', code: 'capstone_major', label: 'Major / Capstone Project', is_active: true, projects_count: 1 },
          { project_type_id: '2', code: 'industrial_internship', label: 'Summer / Industrial Internship', is_active: true, projects_count: 1 },
        ],
        recent_evaluations: [
          {
            work_id: '50',
            project_title: sampleProject.title,
            student_id: '201',
            admission_no: `${tag}-ADM-001`,
            student_name: 'Aarav Sharma',
            criteria_evaluated: 2,
            score_pct: '87.50',
            assessor_name: 'Prof. Ananya Kulkarni',
          },
        ],
        lookups: {
          academic_years: [{ id: '1', label: '2026-27', is_current: true }],
          departments: [{ id: '1', code: deptCode, name: `Department of ${deptCode}` }],
          programs: [{ id: '1', department_id: '1', code: `BTECH-${deptCode}`, name: `B.Tech ${deptCode}` }],
          terms: [{ id: '1', name: 'Semester 7', seq: 7, academic_year_label: '2026-27' }],
          courses: [{ id: '1', code: `${deptCode}-701`, title: 'Major Capstone Project' }],
          offerings: [{ id: '10', course_code: `${deptCode}-701`, course_title: 'Major Capstone Project', term_name: 'Semester 7' }],
          faculty_guides: [{ id: '5', employee_code: 'FAC-01', full_name: 'Prof. Ananya Kulkarni' }],
          students: [
            { id: '201', admission_no: `${tag}-ADM-001`, full_name: 'Aarav Sharma' },
            { id: '202', admission_no: `${tag}-ADM-002`, full_name: 'Diya Nair' },
            { id: '203', admission_no: `${tag}-ADM-003`, full_name: 'Rohan Kulkarni' },
          ],
          performance_indicators: [
            {
              id: '11',
              po_id: '1',
              program_id: '1',
              program_code: `BTECH-${deptCode}`,
              po_code: 'PO3',
              competency_code: 'CL3.1',
              code: '3.1.1',
              statement: 'Formulate verifiable system architecture specifications.',
            },
          ],
          project_types: [
            { id: '1', code: 'capstone_major', label: 'Major / Capstone Project', is_active: true, sort_order: 1 },
            { id: '2', code: 'mini_project', label: 'Mini Project', is_active: true, sort_order: 2 },
            { id: '3', code: 'industrial_internship', label: 'Summer / Industrial Internship', is_active: true, sort_order: 3 },
          ],
          rubrics: [sampleRubric],
          templates: [
            {
              id: '1',
              name: 'Official Full-Content Rubric Assessment Matrix Template',
              orientation: 'landscape',
              is_default: true,
            },
          ],
        },
      }),
    });
  });

  await page.route('**/api/v1/rubrics/rubrics/1', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(sampleRubric),
    });
  });

  await page.route('**/api/v1/rubrics/rubrics*', async (route: any) => {
    if (route.request().url().includes('/rubrics/1')) {
      return route.fallback();
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ data: [sampleRubric], total: 1, page: 1, limit: 25, totalPages: 1 }),
    });
  });

  await page.route('**/api/v1/rubrics/projects/50', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(sampleProject),
    });
  });

  await page.route('**/api/v1/rubrics/projects*', async (route: any) => {
    if (route.request().url().includes('/projects/50')) {
      return route.fallback();
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ data: [sampleProject], total: 1, page: 1, limit: 25, totalPages: 1 }),
    });
  });

  await page.route('**/api/v1/rubrics/reports/project-list*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        summary: {
          total_projects: 1,
          total_attendees: 2,
          total_evaluated_students: 1,
          overall_average_weighted_pct: '87.50',
        },
        data: [
          {
            work_id: '50',
            kind: 'project',
            project_type_label: 'Major / Capstone Project',
            title: sampleProject.title,
            course_code: `${deptCode}-701`,
            guide_name: 'Prof. Ananya Kulkarni',
            organisation: 'In-House Systems Lab',
            from_date_display: '15/07/2026',
            to_date_display: '28/11/2026',
            attached_rubrics_summary: `${sampleRubric.code} (100.00%)`,
            attendees_summary: `Aarav Sharma (${tag}-ADM-001); Diya Nair (${tag}-ADM-002)`,
            attendees_count: 2,
            evaluated_students_count: 1,
            evaluation_status: 'partial',
            average_weighted_pct: '87.50',
          },
        ],
      }),
    });
  });

  await page.route('**/api/v1/rubrics/settings*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        general_settings: {
          max_rubric_title_chars: 500,
          enforce_weightage_100_pct: true,
          default_scale_levels: 4,
          full_content_print_no_truncate: true,
        },
        project_types: [
          { id: '1', code: 'capstone_major', label: 'Major / Capstone Project', is_active: true, projects_count: 1 },
          { id: '2', code: 'mini_project', label: 'Mini Project', is_active: true, projects_count: 0 },
        ],
        templates: [
          {
            id: '1',
            name: 'Official Full-Content Rubric Assessment Matrix Template',
            orientation: 'landscape',
            layout: { header_html: '<header>Header</header>', footer_html: '<footer>Footer</footer>' },
            body_html: '<div>{{content_html}}</div>',
            is_default: true,
          },
        ],
        preferences: {},
      }),
    });
  });

  await page.route('**/api/v1/rubrics/print', async (route: any) => {
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({
        template_id: '1',
        template_name: 'Official Full-Content Rubric Assessment Matrix Template',
        orientation: 'landscape',
        print_type: 'rubric_full',
        export_job_id: '77',
        rendered_html: `<div><h3>${sampleRubric.code} — ${sampleRubric.title}</h3><p>Complete formal specification and benchmark suite.</p></div>`,
        pdf_base64: Buffer.from('%PDF-1.4 mock', 'utf8').toString('base64'),
      }),
    });
  });
}

for (const collegeType of ['Autonomous', 'Affiliated'] as const) {
  test.describe(`Prompt 27: Rubrics and projects smoke suite (${collegeType} college)`, () => {
    test(`opens Rubrics Overview, Rubric Builder (500-char limit & PI picker & full print), Project Details Dashboard, and Project List Report for ${collegeType} college`, async ({
      page,
    }) => {
      await attachRubricsMocks(page, collegeType);
      const tag = collegeType === 'Autonomous' ? 'DAIT' : 'DAASC';

      await page.goto('/rubrics');
      await expect(page.getByRole('heading', { name: 'Rubrics and projects' })).toBeVisible();
      await expect(page.getByTestId('rubrics-overview-tab')).toBeVisible();
      await expect(page.getByText('Major / Capstone Project').first()).toBeVisible();

      // Switch to Rubrics Management tab & verify 500-character counter in Add Rubric SideSheet
      await page.getByRole('tab', { name: /Rubrics \(/i }).click();
      await expect(page.getByTestId('rubrics-management-tab')).toBeVisible();
      await expect(page.getByText(`${tag}-RUB-01`)).toBeVisible();

      await page.getByRole('button', { name: 'Add rubric' }).first().click();
      await expect(page.getByTestId('sheet-rubric-title-counter')).toContainText('0 / 500 characters');
      await page.getByLabel('Rubric title').fill('Sample Rubric Title Checking Live Counter');
      await expect(page.getByTestId('sheet-rubric-title-counter')).toContainText('41 / 500 characters');
      await page.getByRole('button', { name: 'Cancel' }).click();

      // Open Rubric Builder: inspect Select from Performance Indicator & Full Content Print Preview
      await page.getByRole('button', { name: 'Manage levels & criteria' }).click();
      await expect(page.getByTestId('builder-title-char-count')).toContainText('/ 500 characters');

      await page.getByRole('button', { name: 'Select from performance indicator' }).click();
      await expect(page.getByTestId('pi-picker-panel')).toBeVisible();
      await expect(page.getByTestId('pi-picker-panel').getByText('PI 3.1.1')).toBeVisible();

      await page.getByRole('button', { name: 'Preview full print output' }).click();
      await expect(page.getByTestId('full-content-print-preview')).toBeVisible();

      await page.getByRole('button', { name: 'Print full rubric PDF' }).click();
      await expect(page.getByTestId('printed-html-preview')).toContainText(
        'Complete formal specification and benchmark suite.'
      );
      await page.getByRole('button', { name: 'Close preview' }).click();

      // Switch to Projects tab & open Project Details Dashboard across all sub-tabs
      await page.getByRole('tab', { name: /Projects \(/i }).click();
      await expect(page.getByTestId('projects-overview-tab')).toBeVisible();
      await page.getByRole('button', { name: 'Evaluate students' }).first().click();

      const projDash = page.getByTestId('project-details-dashboard');
      await expect(projDash).toBeVisible();
      await expect(page.getByTestId('evaluate-student-performance-panel')).toBeVisible();
      await expect(projDash.getByText('Download performance template')).toBeVisible();

      await projDash.getByRole('button', { name: 'Basic details' }).click();
      await expect(projDash.getByLabel('Project / work title')).toBeVisible();

      await projDash.getByRole('button', { name: /Manage attendees/i }).click();
      await expect(projDash.getByText('Add students to project')).toBeVisible();

      await projDash.getByRole('button', { name: /Manage rubric/i }).click();
      await expect(projDash.getByText('Attach evaluation rubrics to this project')).toBeVisible();

      await projDash.getByRole('button', { name: 'Edit type & weightage' }).click();
      await expect(
        projDash.getByText('Rubric weightage distribution (must total 100%)')
      ).toBeVisible();

      // Switch to Project List Report tab
      await page.getByRole('tab', { name: 'Project list report' }).click();
      await expect(page.getByTestId('project-list-report-tab')).toBeVisible();
      await expect(
        page.getByTestId('project-list-report-tab').getByText('15/07/2026 to 28/11/2026')
      ).toBeVisible();

      // Switch to Settings & Project Types tab and verify 360px mobile responsiveness
      await page.setViewportSize({ width: 360, height: 780 });
      await page.getByRole('tab', { name: 'Settings & project types' }).click();
      await expect(page.getByTestId('rubrics-settings-tab')).toBeVisible();
      await expect(
        page.getByText('Project type options (shared lookup list: project_type)')
      ).toBeVisible();
    });
  });
}
