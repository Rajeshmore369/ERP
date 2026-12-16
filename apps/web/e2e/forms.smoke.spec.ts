import { test, expect } from '@playwright/test';

function attachFormsMocks(page: any, collegeLabel: string) {
  page.route('**/api/v1/me', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        userId: '1',
        displayName: `Forms Coordinator (${collegeLabel})`,
        roles: ['College admin'],
      }),
    });
  });

  page.route('**/api/v1/me/navigation', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        suites: [
          {
            suite: 'administration',
            label: 'Administration & Finance',
            modules: [{ code: 'forms', name: 'Forms', path: '/forms' }],
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/forms/overview', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        kpis: {
          total_categories: 2,
          active_categories: 2,
          public_forms: 1,
          learner_forms: 1,
          total_assignments: 1,
          total_responses: 2,
        },
        options: {
          sections: [
            {
              id: '1',
              name: 'Division A',
              program_code: 'BTECH-CSE',
              program_name: 'B.Tech Computer Science',
              term_name: 'Semester 1',
            },
          ],
          students: [
            {
              id: '101',
              admission_no: 'ADM-2026-0001',
              full_name: `Ananya Sharma (${collegeLabel})`,
            },
          ],
          academicYears: [{ id: '1', label: '2026-27', is_current: true }],
          printTemplates: [
            {
              id: '1',
              kind: 'other',
              name: `Campus ERP Forms Print Layout (${collegeLabel})`,
              orientation: 'portrait',
              is_default: true,
            },
          ],
          fieldTypes: ['text', 'textarea', 'select', 'number', 'decimal', 'email'],
          visibilityOperators: ['equals', 'not_equals', 'in', 'not_empty', 'greater_than'],
        },
      }),
    });
  });

  page.route('**/api/v1/forms/categories*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            name: `Public Stakeholder Surveys (${collegeLabel})`,
            audience: 'public',
            is_active: true,
            form_count: 1,
            response_count: 1,
          },
          {
            id: '2',
            name: `Learner Course Exit Surveys (${collegeLabel})`,
            audience: 'learner',
            is_active: true,
            form_count: 1,
            response_count: 1,
          },
        ],
        total: 2,
      }),
    });
  });

  page.route('**/api/v1/forms/definitions*', async (route: any) => {
    const url = route.request().url();
    const isLearner = url.includes('audience=students');
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: isLearner
          ? [
              {
                id: '20',
                title: `Semester Course Exit Evaluation (${collegeLabel})`,
                audience: 'students',
                category_id: '2',
                category_name: `Learner Course Exit Surveys (${collegeLabel})`,
                public_slug: null,
                public_url: null,
                qr_svg: null,
                requires_sign_in: true,
                status: 'open',
                is_active: true,
                section_count: 2,
                assignment_count: 1,
                response_count: 1,
                schema: {
                  version: 1,
                  sections: [
                    {
                      id: 'sec_1',
                      title: 'Teaching Feedback',
                      fields: [
                        {
                          key: 'rating',
                          label: 'Overall Rating',
                          field_type: 'select',
                          options: ['Excellent', 'Good'],
                          is_required: true,
                        },
                      ],
                    },
                  ],
                },
              },
            ]
          : [
              {
                id: '10',
                title: `Annual Alumni & Employer Feedback (${collegeLabel})`,
                audience: 'public',
                category_id: '1',
                category_name: `Public Stakeholder Surveys (${collegeLabel})`,
                public_slug: 'alumni-feedback-2026',
                public_url: 'http://localhost:3000/public/forms/alumni-feedback-2026',
                qr_svg:
                  '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><rect width="120" height="120" fill="#23362F"/></svg>',
                requires_sign_in: false,
                require_otp: false,
                status: 'open',
                is_active: true,
                section_count: 2,
                assignment_count: 0,
                response_count: 1,
                schema: {
                  version: 1,
                  sections: [
                    {
                      id: 'sec_1',
                      title: 'Stakeholder Details',
                      fields: [
                        { key: 'full_name', label: 'Full Name', field_type: 'text', is_required: true },
                      ],
                    },
                  ],
                },
              },
            ],
        total: 1,
      }),
    });
  });

  page.route('**/api/v1/forms/assignments*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '301',
            form_id: '20',
            form_title: `Semester Course Exit Evaluation (${collegeLabel})`,
            section_name: 'Division A',
            due_on_ist: '31/01/2027',
            assigned_at_ist: '13/12/2026, 10:30 IST',
          },
        ],
        total: 1,
      }),
    });
  });

  page.route('**/api/v1/forms/responses*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '401',
            form_id: '10',
            form_title: `Annual Alumni & Employer Feedback (${collegeLabel})`,
            form_audience: 'public',
            status: 'submitted',
            submitted_at_ist: '13/12/2026, 11:00 IST',
            answers: { full_name: 'Vikram Desai' },
          },
          {
            id: '402',
            form_id: '20',
            form_title: `Semester Course Exit Evaluation (${collegeLabel})`,
            form_audience: 'students',
            respondent_name: `Ananya Sharma (${collegeLabel})`,
            admission_no: 'ADM-2026-0001',
            status: 'approved',
            submitted_at_ist: '13/12/2026, 11:15 IST',
            answers: { rating: 'Excellent' },
          },
        ],
        total: 2,
      }),
    });
  });

  page.route('**/api/v1/forms/print-templates*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        {
          id: '1',
          name: `Campus ERP Forms Print Layout (${collegeLabel})`,
          orientation: 'portrait',
          body_html: '<div>{{content_html}}</div>',
          layout: {
            header_html: '<header><h2>{{institute_name}}</h2></header>',
            footer_html: '<footer>Campus ERP Forms</footer>',
          },
        },
      ]),
    });
  });

  page.route('**/api/v1/forms/public/alumni-feedback-2026', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: '10',
        title: `Annual Alumni & Employer Feedback (${collegeLabel})`,
        category_name: `Public Stakeholder Surveys (${collegeLabel})`,
        public_slug: 'alumni-feedback-2026',
        require_otp: false,
        confirmation_message: 'Thank you for your feedback!',
        institute_name: `Campus ERP ${collegeLabel} Demo College`,
        schema: {
          version: 1,
          description: 'Share your feedback with our IQAC cell.',
          sections: [
            {
              id: 'sec_1',
              title: 'Respondent Information',
              fields: [
                { key: 'full_name', label: 'Full Name', field_type: 'text', is_required: true },
                {
                  key: 'wants_followup',
                  label: 'Request Callback?',
                  field_type: 'select',
                  options: ['Yes', 'No'],
                  is_required: true,
                },
                {
                  key: 'callback_phone',
                  label: 'Callback Mobile Number',
                  field_type: 'phone',
                  is_required: true,
                  conditional_visibility: {
                    depends_on: 'wants_followup',
                    operator: 'equals',
                    value: 'Yes',
                  },
                },
              ],
            },
          ],
        },
      }),
    });
  });

  page.route('**/api/v1/forms/learner/my-forms', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        {
          id: '20',
          title: `Semester Course Exit Evaluation (${collegeLabel})`,
          audience: 'students',
          category_name: `Learner Course Exit Surveys (${collegeLabel})`,
          due_on_ist: '31/01/2027',
          my_response_id: null,
          schema: {
            version: 1,
            sections: [
              {
                id: 'sec_1',
                title: 'Course Delivery',
                fields: [
                  {
                    key: 'rating',
                    label: 'Overall Satisfaction',
                    field_type: 'select',
                    options: ['Excellent', 'Good', 'Needs Improvement'],
                    is_required: true,
                  },
                ],
              },
            ],
          },
        },
      ]),
    });
  });
}

test.describe('Prompt 13: Forms Module Playwright Smoke Suite', () => {
  test('1. Autonomous College — Opens Public Form, Learner Form, Category Management, Live Public Form & Signed-In Learner Forms', async ({
    page,
  }) => {
    await page.context().addCookies([
      { name: 'campus_session', value: 'demo-auto-session', domain: 'localhost', path: '/' },
    ]);
    attachFormsMocks(page, 'Autonomous');

    await page.goto('/forms');
    await expect(page.locator('h1')).toContainText('Forms');
    await expect(
      page.getByText('Annual Alumni & Employer Feedback (Autonomous)').first()
    ).toBeVisible();

    // Open QR & public link modal
    await page.getByRole('button', { name: 'QR & public link' }).click();
    await expect(page.getByRole('dialog', { name: 'Public form link and QR code' })).toBeVisible();
    await page.getByRole('button', { name: 'Done' }).click();

    // Switch to Learner Form tab
    await page.getByRole('tab', { name: 'Learner Form' }).click();
    await expect(
      page.getByText('Semester Course Exit Evaluation (Autonomous)').first()
    ).toBeVisible();
    await expect(page.getByText('Sign-in required').first()).toBeVisible();

    // Switch to Category Management tab
    await page.getByRole('tab', { name: 'Category Management' }).click();
    await expect(page.getByText('Public Stakeholder Surveys (Autonomous)')).toBeVisible();
    await expect(page.getByText('Learner Course Exit Surveys (Autonomous)')).toBeVisible();

    // Live Public Form URL + live conditional visibility evaluation
    await page.goto('/public/forms/alumni-feedback-2026');
    await expect(page.locator('h1')).toContainText(
      'Annual Alumni & Employer Feedback (Autonomous)'
    );
    await expect(page.getByLabel(/Callback Mobile Number/)).toHaveCount(0);
    await page.getByLabel(/Request Callback\?/).selectOption('Yes');
    await expect(page.getByLabel(/Callback Mobile Number/)).toBeVisible();

    // Signed-in Learner Forms page
    await page.goto('/learner-forms');
    await expect(page.locator('h1')).toContainText('Learner Forms');
    await expect(
      page.getByText('Semester Course Exit Evaluation (Autonomous)').first()
    ).toBeVisible();
  });

  test('2. Affiliated College & 360px Mobile Responsive Check — Verifies Admin Tabs, Public Form & Learner Forms', async ({
    page,
  }) => {
    await page.context().addCookies([
      { name: 'campus_session', value: 'demo-aff-session', domain: 'localhost', path: '/' },
    ]);
    attachFormsMocks(page, 'Affiliated');

    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto('/forms');
    await expect(page.locator('h1')).toContainText('Forms');
    await expect(
      page.getByText('Annual Alumni & Employer Feedback (Affiliated)').first()
    ).toBeVisible();

    await page.getByRole('tab', { name: 'Learner Form' }).click();
    await expect(
      page.getByText('Semester Course Exit Evaluation (Affiliated)').first()
    ).toBeVisible();

    await page.getByRole('tab', { name: 'Category Management' }).click();
    await expect(page.getByText('Public Stakeholder Surveys (Affiliated)')).toBeVisible();

    await page.goto('/learner-forms');
    await expect(page.locator('h1')).toContainText('Learner Forms');
    await expect(
      page.getByText('Semester Course Exit Evaluation (Affiliated)').first()
    ).toBeVisible();
  });
});
