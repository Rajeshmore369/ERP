import { test, expect } from '@playwright/test';

async function attachQuestionBankMocks(page: any, collegeLabel: 'Autonomous' | 'Affiliated') {
  const tag = collegeLabel === 'Autonomous' ? 'DAIT' : 'DAASC';
  const deptCode = collegeLabel === 'Autonomous' ? 'CSE' : 'IT';
  const host = collegeLabel === 'Autonomous' ? 'demo-auto.localhost' : 'demo-aff.localhost';

  await page.route('**/api/v1/me', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        userId: '1',
        displayName: `Question Bank Coordinator (${collegeLabel})`,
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
              { code: 'question_bank', name: 'Question bank', path: '/question-bank' },
            ],
          },
        ],
      }),
    });
  });

  await page.route('**/api/v1/question-bank/overview*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        kpis: {
          total_questions: 6,
          active_questions: 6,
          inactive_questions: 0,
          co_tagged_questions: 6,
          pi_tagged_questions: 5,
          bloom_tagged_questions: 6,
          published_locked_questions: 5,
          total_paper_sets: 3,
          published_paper_sets: 2,
          draft_paper_sets: 1,
          total_paper_questions: 13,
        },
        bloom_distribution: [
          { bloom_level: 2, label: 'L2: Understand', count: 2 },
          { bloom_level: 4, label: 'L4: Analyze', count: 3 },
          { bloom_level: 5, label: 'L5: Evaluate', count: 1 },
        ],
        qtype_distribution: [
          { qtype: 'mcq_single', count: 3 },
          { qtype: 'descriptive', count: 3 },
        ],
        recent_questions: [
          {
            id: '1',
            course_id: '1',
            course_code: `${deptCode}-101`,
            course_title: `${tag} Data Structures & Algorithms`,
            qtype: 'mcq_single',
            bloom_level: 4,
            default_marks: '2.00',
            difficulty: 2,
            is_active: true,
            body_preview: `${tag} Floyd bottom-up binary heap construction complexity`,
            co_code: 'CO1',
            pi_code: '1.1.1',
          },
        ],
        lookups: {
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
          courses: [
            {
              id: '1',
              department_id: '1',
              department_code: deptCode,
              code: `${deptCode}-101`,
              title: `${tag} Data Structures & Algorithms`,
              course_kind: 'theory',
              credits: '4.0',
              is_active: true,
            },
          ],
          terms: [{ id: '1', name: 'Semester 1', seq: 1, academic_year_label: '2026-27' }],
          offerings: [
            {
              id: '10',
              course_id: '1',
              course_code: `${deptCode}-101`,
              course_title: `${tag} Data Structures & Algorithms`,
              term_id: '1',
              term_name: 'Semester 1',
              academic_year_label: '2026-27',
              section_name: 'Division A',
              status: 'running',
            },
          ],
          syllabus_units: [{ id: '1', course_id: '1', course_code: `${deptCode}-101`, seq: 1, title: 'Unit 1' }],
          course_outcomes: [
            {
              id: '1',
              course_id: '1',
              course_code: `${deptCode}-101`,
              code: 'CO1',
              statement: 'Analyze asymptotic bounds.',
              bloom_level: 4,
            },
          ],
          performance_indicators: [
            {
              id: '1',
              po_id: '1',
              po_code: 'PO1',
              program_id: '1',
              code: '1.1.1',
              statement: 'Derive tight complexity bounds.',
            },
          ],
          exam_papers: [
            {
              id: '1',
              exam_id: '1',
              exam_name: `${tag} Mid-Semester Internal Assessment 1 (CIA-1)`,
              exam_category: 'internal',
              exam_mode: 'offline',
              exam_status: 'published',
              offering_id: '10',
              course_id: '1',
              course_code: `${deptCode}-101`,
              course_title: `${tag} Data Structures & Algorithms`,
              term_name: 'Semester 1',
              duration_min: 90,
              max_marks: '20.00',
              pass_marks: '8.00',
              sets_count: 2,
            },
          ],
          employees: [{ id: '1', employee_code: `EMP-${tag}-01`, designation: 'Professor', full_name: 'Dr. Kavita Menon' }],
          templates: [
            {
              id: '1',
              name: 'Official Examination Question Paper & OBE Blueprint',
              orientation: 'portrait',
              is_default: true,
            },
          ],
        },
      }),
    });
  });

  await page.route('**/api/v1/question-bank/questions*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            course_id: '1',
            course_code: `${deptCode}-101`,
            course_title: `${tag} Data Structures & Algorithms`,
            unit_id: '1',
            unit_seq: 1,
            co_id: '1',
            co_code: 'CO1',
            pi_id: '1',
            pi_code: '1.1.1',
            bloom_level: 4,
            bloom_label: 'L4: Analyze',
            qtype: 'mcq_single',
            body: `${tag} What is the tight time complexity of building a binary min-heap bottom-up?`,
            options: [
              { key: 'A', text: 'O(n)' },
              { key: 'B', text: 'O(n log n)' },
            ],
            answer_key: { correct: 'A' },
            default_marks: '2.00',
            difficulty: 2,
            is_active: true,
            paper_sets_count: 2,
            published_papers_count: 2,
            is_locked_by_published_paper: true,
          },
        ],
        total: 1,
        page: 1,
        limit: 20,
        totalPages: 1,
      }),
    });
  });

  await page.route('**/api/v1/question-bank/paper-sets/1', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: '1',
        paper_id: '1',
        label: 'A',
        exam_name: `${tag} Mid-Semester Internal Assessment 1 (CIA-1)`,
        exam_status: 'published',
        is_published: true,
        course_code: `${deptCode}-101`,
        term_name: 'Semester 1',
        max_marks: '20.00',
        allocated_marks: '20.00',
        question_count: 1,
        co_marks_breakdown: [{ co_code: 'CO1', marks: '20.00' }],
        bloom_marks_breakdown: [{ bloom_label: 'L4: Analyze', marks: '20.00' }],
        questions: [
          {
            set_id: '1',
            question_id: '1',
            seq: 1,
            marks: '20.00',
            qtype: 'mcq_single',
            body: `${tag} What is the tight time complexity of building a binary min-heap bottom-up?`,
            co_code: 'CO1',
            bloom_label: 'L4: Analyze',
            pi_code: '1.1.1',
          },
        ],
      }),
    });
  });

  await page.route('**/api/v1/question-bank/paper-sets?*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            paper_id: '1',
            label: 'A',
            exam_name: `${tag} Mid-Semester Internal Assessment 1 (CIA-1)`,
            exam_category: 'internal',
            exam_mode: 'offline',
            exam_status: 'published',
            is_published: true,
            course_code: `${deptCode}-101`,
            term_name: 'Semester 1',
            duration_min: 90,
            max_marks: '20.00',
            allocated_marks: '20.00',
            question_count: 1,
          },
        ],
        total: 1,
      }),
    });
  });

  await page.route('**/api/v1/question-bank/paper-questions*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ data: [], total: 0 }),
    });
  });

  await page.route('**/api/v1/question-bank/institute-login-url', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        institution: {
          code: collegeLabel === 'Autonomous' ? 'demo_auto' : 'demo_aff',
          name: `${tag} Campus ERP Demo College`,
          type: collegeLabel === 'Autonomous' ? 'autonomous_college' : 'affiliated_college',
          short_name: tag,
          institute_code: `AISHE-${tag}`,
          website: null,
        },
        domains: [{ hostname: host, is_primary: true }],
        primary_hostname: host,
        urls: {
          institute_login_url: `http://${host}/login`,
          question_bank_portal_url: `http://${host}/question-bank`,
          forgot_password_portal_url: `http://${host}/question-bank?tab=forgot_password`,
        },
        mobile_institution_code: collegeLabel === 'Autonomous' ? 'demo_auto' : 'demo_aff',
        portal_settings: {
          login_banner_title: `${tag} Question Bank & Paper Setter Portal`,
          login_instructions: 'Sign in through your official college domain URL.',
          paper_setter_notice: 'Tag every question with CO, PI, and Bloom Level.',
          support_email: `examcell@${host}`,
          support_phone: '+91-80-26540100',
          show_mobile_institution_code: true,
        },
        updated_at_ist: '14/12/2026, 17:00:00',
        bank_summary: {
          total_questions: 6,
          active_questions: 6,
          courses_covered: 1,
          total_paper_sets: 3,
          published_paper_sets: 2,
          total_paper_questions: 13,
        },
        course_readiness: [
          {
            course_id: '1',
            course_code: `${deptCode}-101`,
            course_title: `${tag} Data Structures & Algorithms`,
            department_code: deptCode,
            active_questions: 6,
            paper_sets_count: 3,
            paper_questions_count: 13,
          },
        ],
      }),
    });
  });

  await page.route('**/api/v1/question-bank/forgot-password', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        policy: {
          otp_expiry_minutes: 15,
          max_attempts: 5,
          channels: ['email', 'sms'],
          revoke_active_sessions_on_reset: true,
          notify_admin_on_paper_setter_reset: true,
        },
        policy_updated_at_ist: '14/12/2026, 17:00:00',
        paper_setters: [
          {
            user_id: '2',
            username: `faculty1@${host}`,
            status: 'active',
            full_name: `${tag} Dr. Kavita Menon`,
            email: `faculty1@${host}`,
            phone: '9845012345',
            employee_id: '1',
            employee_code: `EMP-${tag}-01`,
            designation: 'Professor',
            department_code: deptCode,
            questions_authored: 6,
            paper_sets_contributed: 3,
            paper_questions_contributed: 13,
            last_login_at_ist: '14/12/2026, 16:30:00',
          },
        ],
        recent_challenges: [],
      }),
    });
  });

  await page.route('**/api/v1/question-bank/settings', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        general_settings: {
          default_marks: '2.00',
          require_co_tag: false,
          require_bloom_level: false,
          default_image_width_px: 360,
          default_image_height_px: 220,
        },
        templates: [
          {
            id: '1',
            name: 'Official Examination Question Paper & OBE Blueprint',
            orientation: 'portrait',
            layout: {},
            body_html: '<div>{{blueprint_html}}{{questions_html}}</div>',
            is_default: true,
          },
        ],
        screen_preferences: [],
      }),
    });
  });
}

test.describe('Prompt 23: Question bank Smoke Suite', () => {
  test('opens all 6 Question bank tabs for Autonomous College', async ({ page }) => {
    await attachQuestionBankMocks(page, 'Autonomous');

    await page.goto('/question-bank');
    await expect(page.getByRole('heading', { name: 'Question bank', exact: true })).toBeVisible();

    const overviewPanel = page.getByTestId('question-bank-overview-panel');
    await expect(overviewPanel).toBeVisible();
    await expect(overviewPanel).toContainText('DAIT Floyd bottom-up binary heap construction complexity');

    await page.getByRole('button', { name: 'Questions repository' }).click();
    const questionsPanel = page.getByTestId('question-bank-questions-panel');
    await expect(questionsPanel).toBeVisible();
    await expect(questionsPanel).toContainText('Published lock (2)');
    await expect(questionsPanel).toContainText('PI 1.1.1');

    await page.getByRole('button', { name: 'Paper sets & blueprint' }).click();
    const setsPanel = page.getByTestId('question-bank-paper-sets-panel');
    await expect(setsPanel).toBeVisible();
    await expect(setsPanel).toContainText('DAIT Mid-Semester Internal Assessment 1 (CIA-1)');
    await expect(setsPanel).toContainText('CO1: 20.00M');

    await page.getByRole('button', { name: 'Institute login URL' }).click();
    const loginUrlPanel = page.getByTestId('question-bank-login-url-panel');
    await expect(loginUrlPanel).toBeVisible();
    await expect(loginUrlPanel).toContainText('http://demo-auto.localhost/login');
    await expect(loginUrlPanel).toContainText('http://demo-auto.localhost/question-bank');

    await page.getByRole('button', { name: 'Forgot password' }).click();
    const forgotPanel = page.getByTestId('question-bank-forgot-password-panel');
    await expect(forgotPanel).toBeVisible();
    await expect(forgotPanel).toContainText('DAIT Dr. Kavita Menon');
    await expect(forgotPanel).toContainText('Send recovery OTP');

    await page.getByRole('button', { name: 'Settings & print templates' }).click();
    const settingsPanel = page.getByTestId('question-bank-settings-panel');
    await expect(settingsPanel).toBeVisible();
    await expect(settingsPanel).toContainText('Official Examination Question Paper & OBE Blueprint');
  });

  test('renders responsive 360px Question bank workspace for Affiliated College', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await attachQuestionBankMocks(page, 'Affiliated');

    await page.goto('/question-bank');
    await expect(page.getByTestId('question-bank-overview-panel')).toContainText(
      'DAASC Floyd bottom-up binary heap construction complexity'
    );

    await page.getByRole('button', { name: 'Institute login URL' }).click();
    await expect(page.getByTestId('question-bank-login-url-panel')).toContainText('http://demo-aff.localhost/login');

    await page.getByRole('button', { name: 'Forgot password' }).click();
    await expect(page.getByTestId('question-bank-forgot-password-panel')).toContainText('DAASC Dr. Kavita Menon');
  });
});
