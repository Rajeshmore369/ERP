import { test, expect } from '@playwright/test';

async function attachOnlineCoursesMocks(page: any, collegeLabel: 'Autonomous' | 'Affiliated') {
  const tag = collegeLabel === 'Autonomous' ? 'DAIT' : 'DAASC';
  const code = collegeLabel === 'Autonomous' ? 'demo-auto' : 'demo-aff';
  const instName =
    collegeLabel === 'Autonomous'
      ? 'Demo Autonomous Institute of Technology'
      : 'Demo Affiliated Arts & Science College';
  const slug = `${code}-python-data-engineering`;

  await page.route('**/api/v1/me', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        userId: '1',
        displayName: `Online Learning Coordinator (${collegeLabel})`,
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
              { code: 'lms', name: 'Learning management', path: '/lms' },
              { code: 'online_courses', name: 'Online courses (public)', path: '/online-courses' },
            ],
          },
        ],
      }),
    });
  });

  const sampleCourse = {
    id: '201',
    offering_id: null,
    title: `${tag} Applied Python & Data Engineering`,
    description: 'Hands-on public online certificate course for external learners.',
    owner_id: '7',
    owner_name: 'Prof. Meera Nair',
    department_name: 'Computer Science & Engineering',
    is_published: true,
    visibility: 'public',
    public_slug: slug,
    public_url: `/public/courses/${slug}`,
    qr_svg:
      '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="#FFFFFF"/><rect x="12" y="12" width="24" height="24" fill="#23362F"/></svg>',
    self_enrol: true,
    certificate_template_id: '1',
    certificate_template_name: 'Public Online Course Completion Certificate',
    config: { category: 'Data Science', level: 'Beginner', duration_hours: 24 },
    units_count: 2,
    contents_count: 2,
    external_learners_count: 3,
    completed_count: 1,
    certificates_count: 1,
    avg_rating: '5.00',
  };

  const sampleLearner = {
    id: '301',
    name: 'Rohan Deshmukh',
    email: `rohan.learner@${code}.example.in`,
    phone: '+919845098111',
    has_password: true,
    created_at: '2026-12-10T10:00:00.000Z',
    enrollments_count: 1,
    completed_count: 1,
    certificates_count: 1,
    total_points: 40,
    avg_progress_pct: '100.00',
  };

  const sampleEnrollment = {
    id: '401',
    lms_course_id: '201',
    external_learner_id: '301',
    learner_name: sampleLearner.name,
    learner_email: sampleLearner.email,
    course_title: sampleCourse.title,
    public_slug: slug,
    visibility: 'public',
    progress_pct: '100.00',
    points: 40,
    completed_at: '2026-12-14T12:00:00.000Z',
    certificate_file_id: '501',
  };

  const portalSettings = {
    allow_public_signup: true,
    require_phone_on_signup: false,
    auto_issue_certificate_on_completion: true,
    min_password_length: 8,
    catalogue_headline: `${tag} Open Online Courses & Public Certificate Programmes`,
    catalogue_subtitle: 'Self-paced academic and professional courses for external learners.',
  };

  await page.route('**/api/v1/online-courses/dashboard*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        institution: { id: '1', code, name: instName },
        public_catalogue_url: '/public/online-courses',
        kpis: {
          total_courses: 2,
          published_courses: 2,
          draft_courses: 0,
          self_enrol_courses: 2,
          global_courses: 1,
          certificate_courses: 2,
          total_external_learners: 3,
          learners_with_login: 3,
          new_learners_30d: 3,
          total_external_enrollments: 4,
          active_external_learners: 3,
          completed_enrollments: 1,
          in_progress_enrollments: 3,
          avg_progress_pct: '62.50',
          certificates_issued: 1,
          total_points_awarded: 60,
          avg_rating: '5.00',
        },
        portal_settings: portalSettings,
        featured_courses: [sampleCourse],
        recent_learners: [sampleLearner],
        recent_enrollments: [sampleEnrollment],
        templates: [
          {
            id: '1',
            kind: 'certificate',
            name: 'Public Online Course Completion Certificate',
            orientation: 'landscape',
            layout: { header_html: '<h1>{{institute_name}}</h1>', footer_html: '' },
            body_html: '<p>{{learner_name}} completed {{course_title}}</p>',
          },
        ],
        lookups: {
          employees: [{ id: '7', employee_code: 'EMP-01', name: 'Prof. Meera Nair', email: 'meera@college.edu' }],
          offerings: [],
          institute_courses: [],
          departments: [{ id: '1', code: 'CSE', name: 'Computer Science & Engineering' }],
          certificate_templates: [{ id: '1', name: 'Public Online Course Completion Certificate' }],
        },
      }),
    });
  });

  await page.route('**/api/v1/online-courses/courses*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [sampleCourse],
        total: 1,
        page: 1,
        limit: 20,
        totalPages: 1,
      }),
    });
  });

  await page.route('**/api/v1/online-courses/learners*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [sampleLearner],
        total: 1,
        page: 1,
        limit: 20,
        totalPages: 1,
      }),
    });
  });

  await page.route('**/api/v1/online-courses/enrollments*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [sampleEnrollment],
        total: 1,
        page: 1,
        limit: 25,
        totalPages: 1,
      }),
    });
  });

  await page.route('**/api/v1/online-courses/print', async (route: any) => {
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({
        certificate_no: 'OCC-00001',
        template_name: 'Public Online Course Completion Certificate',
        page_size: 'A4',
        orientation: 'landscape',
        export_job_id: '77',
        rendered_html: `<div><h2>Certificate OCC-00001</h2><p>Rohan Deshmukh completed ${sampleCourse.title}</p></div>`,
        pdf_base64: Buffer.from('%PDF-1.4 cert', 'utf8').toString('base64'),
      }),
    });
  });

  await page.route('**/api/v1/online-courses/public/login', async (route: any) => {
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({
        token: 'mock-learner-jwt',
        learner: {
          id: sampleLearner.id,
          name: sampleLearner.name,
          email: sampleLearner.email,
          phone: sampleLearner.phone,
        },
        summary: { enrollments_count: 1, completed_count: 1, total_points: 40 },
      }),
    });
  });

  await page.route('**/api/v1/online-courses/public/me', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        learner: {
          id: sampleLearner.id,
          name: sampleLearner.name,
          email: sampleLearner.email,
          phone: sampleLearner.phone,
        },
        enrollments: [
          {
            enrollment_id: '401',
            lms_course_id: '201',
            course_title: sampleCourse.title,
            public_slug: slug,
            instructor_name: 'Prof. Meera Nair',
            progress_pct: '100.00',
            points: 40,
            completed_at: '2026-12-14T12:00:00.000Z',
            certificate_file_id: '501',
          },
        ],
      }),
    });
  });

  await page.route('**/api/v1/online-courses/public/catalogue*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        institution: { id: '1', code, name: instName },
        portal_settings: portalSettings,
        data: [
          {
            ...sampleCourse,
            instructor_name: 'Prof. Meera Nair',
            lessons_count: 2,
            offers_certificate: true,
            is_enrolled: false,
          },
        ],
        total: 1,
        page: 1,
        limit: 25,
        totalPages: 1,
      }),
    });
  });

  await page.route(`**/api/v1/online-courses/public/courses/${slug}`, async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        institution: { id: '1', code, name: instName },
        portal_settings: portalSettings,
        ...sampleCourse,
        instructor_name: 'Prof. Meera Nair',
        learners_count: 3,
        offers_certificate: true,
        is_enrolled: false,
        syllabus_outline: [
          {
            id: '10',
            seq: 1,
            title: 'Module 1: Python Data Structures & Tabular Pipelines',
            lessons: [{ id: '20', seq: 1, kind: 'link', title: 'Clean Data Pipelines in Python' }],
          },
        ],
        reviews: [],
      }),
    });
  });
}

for (const collegeType of ['Autonomous', 'Affiliated'] as const) {
  test.describe(`Prompt 30: Online courses (public) smoke suite (${collegeType} college)`, () => {
    test(`opens Admin Online Courses screens (Dashboard, Create Courses, Signup, Log in) and Public Catalogue & Course Landing Page for ${collegeType} college`, async ({
      page,
    }) => {
      await attachOnlineCoursesMocks(page, collegeType);
      const tag = collegeType === 'Autonomous' ? 'DAIT' : 'DAASC';
      const code = collegeType === 'Autonomous' ? 'demo-auto' : 'demo-aff';
      const slug = `${code}-python-data-engineering`;

      // 1. Admin Dashboard
      await page.goto('/online-courses');
      await expect(page.getByRole('heading', { name: 'Online courses (public)' })).toBeVisible();
      await expect(page.getByText(`${tag} Applied Python & Data Engineering`).first()).toBeVisible();
      await expect(page.getByText('Rohan Deshmukh').first()).toBeVisible();

      // 2. Create Courses tab + Create Course SideSheet + Certificate PDF Print
      await page.getByRole('tab', { name: 'Create Courses' }).click();
      await expect(
        page.getByRole('heading', { name: /Public & global online courses/i })
      ).toBeVisible();
      await page.getByRole('button', { name: 'Create online course' }).first().click();
      await expect(
        page.getByRole('dialog', { name: 'Create public online course' })
      ).toBeVisible();
      await page.getByRole('button', { name: 'Cancel' }).click();

      await page.getByRole('button', { name: 'Issue certificate PDF' }).first().click();
      await expect(page.getByRole('dialog', { name: 'Certificate OCC-00001' })).toBeVisible();
      await page.getByRole('button', { name: 'Close' }).click();

      // 3. Signup tab (Sign-up settings, registration form, external learners directory)
      await page.getByRole('tab', { name: 'Signup' }).click();
      await expect(
        page.getByRole('heading', { name: 'Public sign-up configuration' })
      ).toBeVisible();
      await expect(
        page.getByRole('heading', { name: /Registered external learners/i })
      ).toBeVisible();

      // 4. Log in tab (verify responsive at 360px phone width)
      await page.setViewportSize({ width: 360, height: 780 });
      await page.getByRole('tab', { name: 'Log in' }).click();
      await expect(
        page.getByRole('heading', { name: 'External learner log in' })
      ).toBeVisible();
      await page.getByLabel('Learner email *').fill(`rohan.learner@${code}.example.in`);
      await page.getByLabel('Password *').fill('Learner@123');
      await page.getByRole('button', { name: 'Log in as learner' }).click();
      await expect(page.getByText(`Signed in as external learner Rohan Deshmukh`)).toBeVisible();

      // 5. Standalone Public Course Catalogue & Course Slug Landing Page
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto('/public/online-courses');
      await expect(
        page.getByRole('heading', { name: new RegExp(`${tag} Open Online Courses`) })
      ).toBeVisible();
      await expect(page.getByText(`${tag} Applied Python & Data Engineering`)).toBeVisible();

      await page.goto(`/public/courses/${slug}`);
      await expect(
        page.getByRole('heading', { name: `${tag} Applied Python & Data Engineering` })
      ).toBeVisible();
      await expect(
        page.getByText('Module 1: Python Data Structures & Tabular Pipelines')
      ).toBeVisible();
    });
  });
}
