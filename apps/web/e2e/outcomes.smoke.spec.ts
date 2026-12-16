import { test, expect } from '@playwright/test';

async function attachOutcomesMocks(page: any, collegeLabel: 'Autonomous' | 'Affiliated') {
  const tag = collegeLabel === 'Autonomous' ? 'DAIT' : 'DAASC';
  const deptCode = collegeLabel === 'Autonomous' ? 'CSE' : 'IT';

  await page.route('**/api/v1/me', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        userId: '1',
        displayName: `OBE Coordinator (${collegeLabel})`,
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
              { code: 'outcomes', name: 'Outcome-based education', path: '/outcomes' },
            ],
          },
        ],
      }),
    });
  });

  await page.route('**/api/v1/outcomes/overview*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        kpis: {
          total_pos: 12,
          total_psos: 2,
          total_peos: 3,
          total_missions: 3,
          total_competencies: 6,
          total_performance_indicators: 14,
          total_course_outcomes: 18,
          total_co_po_mappings: 42,
          total_peo_mission_mappings: 6,
          avg_co_attainment: '2.60',
          avg_po_attainment: '2.45',
        },
        recent_attainment: [
          {
            id: '1',
            offering_id: '10',
            course_code: `${deptCode}-101`,
            course_title: `${tag} Design & Analysis of Algorithms`,
            outcome_type: 'CO',
            outcome_code: 'CO1',
            method: 'final',
            value: '2.60',
            attainment_level: 3,
            computed_at_ist: '14/12/2026, 16:00:00',
          },
        ],
        lookups: {
          academic_years: [{ id: '1', label: '2026-27', is_current: true }],
          departments: [{ id: '1', code: deptCode, name: `${tag} Department of ${deptCode}` }],
          programs: [
            {
              id: '1',
              department_id: '1',
              department_code: deptCode,
              code: `BTECH-${deptCode}`,
              name: `B.Tech ${deptCode}`,
              level: 'ug',
            },
          ],
          batches: [{ id: '1', program_id: '1', program_code: `BTECH-${deptCode}`, start_year: 2026, end_year: 2030 }],
          courses: [
            {
              id: '1',
              department_id: '1',
              department_code: deptCode,
              code: `${deptCode}-101`,
              title: `${tag} Design & Analysis of Algorithms`,
              credits: '4.0',
            },
          ],
          offerings: [
            {
              id: '10',
              course_id: '1',
              course_code: `${deptCode}-101`,
              course_title: `${tag} Design & Analysis of Algorithms`,
              department_code: deptCode,
              term_name: 'Semester 1',
              academic_year_label: '2026-27',
              section_name: 'Division A',
              batch_id: '1',
              status: 'running',
            },
          ],
          syllabus_units: [{ id: '1', course_id: '1', course_code: `${deptCode}-101`, seq: 1, title: 'Unit 1' }],
          templates: [
            {
              id: '1',
              name: 'Official NBA / NAAC Outcome-Based Education Attainment Register',
              orientation: 'landscape',
              is_default: true,
            },
          ],
        },
      }),
    });
  });

  await page.route('**/api/v1/outcomes/program-outcomes*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            program_id: '1',
            program_code: `BTECH-${deptCode}`,
            department_code: deptCode,
            code: 'PO1',
            kind: 'PO',
            statement: `${tag} Engineering knowledge and algorithmic foundations.`,
            is_active: true,
            competencies: [
              {
                id: '1',
                po_id: '1',
                code: 'CL1.1',
                statement: 'Mathematical and recurrence modelling competence.',
                performance_indicators: [
                  {
                    id: '1',
                    po_id: '1',
                    competency_id: '1',
                    code: '1.1.1',
                    statement: 'Derive tight bounds using Master Theorem.',
                  },
                ],
              },
            ],
            performance_indicators: [],
          },
        ],
        total: 1,
        po_vs_pso_guide: {
          PO: 'Program Outcomes (PO1–PO12) represent broad graduate attributes.',
          PSO: 'Program Specific Outcomes (PSO1–PSO4) represent specialized discipline competencies.',
        },
      }),
    });
  });

  await page.route('**/api/v1/outcomes/peos*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            program_id: '1',
            program_code: `BTECH-${deptCode}`,
            department_code: deptCode,
            code: 'PEO1',
            statement: `${tag} Excel in software architecture and systems research.`,
            is_active: true,
          },
        ],
        total: 1,
      }),
    });
  });

  await page.route('**/api/v1/outcomes/missions*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            department_id: '1',
            department_code: deptCode,
            kind: 'mission',
            code: 'M1',
            statement: `${tag} Impart rigorous theoretical and experiential computing education.`,
            is_active: true,
          },
        ],
        total: 1,
      }),
    });
  });

  await page.route('**/api/v1/outcomes/peo-mission-maps*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            peo_id: '1',
            peo_code: 'PEO1',
            program_code: `BTECH-${deptCode}`,
            mission_id: '1',
            mission_code: 'M1',
            department_code: deptCode,
            strength: 3,
            justification: 'Direct alignment between technical leadership PEO and foundational mission.',
          },
        ],
        total: 1,
      }),
    });
  });

  await page.route('**/api/v1/outcomes/course-outcomes*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            course_id: '1',
            course_code: `${deptCode}-101`,
            code: 'CO1',
            statement: 'Analyze asymptotic bounds.',
            bloom_level: 4,
            target_pct: '60.00',
            is_active: true,
          },
        ],
        total: 1,
      }),
    });
  });

  await page.route('**/api/v1/outcomes/co-po-maps*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            co_id: '1',
            co_code: 'CO1',
            course_code: `${deptCode}-101`,
            po_id: '1',
            po_code: 'PO1',
            strength: 3,
            desired_strength: 3,
            justification: 'Formal complexity proof alignment.',
            is_published: true,
          },
        ],
        total: 1,
      }),
    });
  });

  await page.route('**/api/v1/outcomes/attainment*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            offering_id: '10',
            course_code: `${deptCode}-101`,
            outcome_type: 'CO',
            outcome_code: 'CO1',
            method: 'final',
            value: '2.60',
            attainment_level: 3,
            pct_students: '78.00',
          },
        ],
        total: 1,
      }),
    });
  });

  await page.route('**/api/v1/outcomes/reports/*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        report_key: 'combined_direct_indirect',
        category: 'Outcome',
        rows: [
          {
            course_code: `${deptCode}-101`,
            course_title: `${tag} Design & Analysis of Algorithms`,
            outcome_type: 'CO',
            outcome_code: 'CO1',
            direct_value: '3.00',
            indirect_value: '1.00',
            combined_final_value: '2.60',
          },
        ],
      }),
    });
  });

  await page.route('**/api/v1/outcomes/settings*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        settings: [
          {
            id: '1',
            program_code: `BTECH-${deptCode}`,
            academic_year_label: '2026-27',
            kind: 'attainment_range',
            config: { levels: [{ level: 3, min: 70 }, { level: 2, min: 60 }, { level: 1, min: 50 }] },
          },
          {
            id: '2',
            program_code: `BTECH-${deptCode}`,
            academic_year_label: '2026-27',
            kind: 'direct_indirect_weightage',
            config: { direct: 80, indirect: 20 },
          },
        ],
        attainment_rules: [],
        total: 2,
      }),
    });
  });
}

test.describe('Prompt 22: Outcome-based education Smoke Suite', () => {
  test('opens all 6 Outcome-based education tabs for Autonomous College', async ({ page }) => {
    await attachOutcomesMocks(page, 'Autonomous');

    await page.goto('/outcomes');
    await expect(page.getByRole('heading', { name: 'Outcome-based education' })).toBeVisible();

    const tab1 = page.getByTestId('outcomes-dashboard-panel');
    await expect(tab1).toBeVisible();
    await expect(tab1).toContainText('Difference Between PO and PSO');
    await expect(tab1).toContainText('2.60');

    await page.getByRole('button', { name: 'PO / PSO, Competencies & PIs' }).click();
    const tab2 = page.getByTestId('outcomes-po-pso-panel');
    await expect(tab2).toBeVisible();
    await expect(tab2).toContainText('CL1.1');
    await expect(tab2).toContainText('PI 1.1.1');

    await page.getByRole('button', { name: 'PEO & Department Mission' }).click();
    const tab3 = page.getByTestId('outcomes-peo-mission-panel');
    await expect(tab3).toBeVisible();
    await expect(tab3).toContainText('DAIT Excel in software architecture and systems research.');
    await expect(tab3).toContainText('Direct alignment between technical leadership PEO');

    await page.getByRole('button', { name: 'Outcome Attainment & CO-PO' }).click();
    const tab4 = page.getByTestId('outcomes-attainment-panel');
    await expect(tab4).toBeVisible();
    await expect(tab4).toContainText('CO: CO1');

    await page.getByRole('button', { name: 'Reports Section (13 Reports)' }).click();
    const tab5 = page.getByTestId('outcomes-reports-panel');
    await expect(tab5).toBeVisible();
    await expect(tab5).toContainText('DAIT Design & Analysis of Algorithms');

    await page.getByRole('button', { name: 'Settings & Attainment Ranges' }).click();
    const tab6 = page.getByTestId('outcomes-settings-panel');
    await expect(tab6).toBeVisible();
    await expect(tab6).toContainText('direct_indirect_weightage');
  });

  test('renders responsive 360px Outcomes workspace for Affiliated College', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await attachOutcomesMocks(page, 'Affiliated');

    await page.goto('/outcomes');
    await expect(page.getByTestId('outcomes-dashboard-panel')).toContainText('DAASC Design & Analysis of Algorithms');

    await page.getByRole('button', { name: 'PO / PSO, Competencies & PIs' }).click();
    await expect(page.getByTestId('outcomes-po-pso-panel')).toContainText('BTECH-IT · PO1');

    await page.getByRole('button', { name: 'Settings & Attainment Ranges' }).click();
    await expect(page.getByTestId('outcomes-settings-panel')).toContainText('attainment_range');
  });
});
