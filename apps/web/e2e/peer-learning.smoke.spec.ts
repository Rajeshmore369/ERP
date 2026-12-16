import { test, expect } from '@playwright/test';

async function attachPeerLearningMocks(page: any, collegeLabel: 'Autonomous' | 'Affiliated') {
  const tag = collegeLabel === 'Autonomous' ? 'DAIT' : 'DAASC';
  const deptCode = collegeLabel === 'Autonomous' ? 'CSE' : 'IT';

  await page.route('**/api/v1/me', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        userId: '1',
        displayName: `Prof. Meera Nair (${collegeLabel})`,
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
              { code: 'peer_learning', name: 'Peer learning', path: '/peer-learning' },
            ],
          },
        ],
      }),
    });
  });

  const globalPost = {
    id: '101',
    author_user_id: '1',
    author_name: 'Prof. Meera Nair',
    author_role: 'faculty',
    scope: 'global',
    course_id: '1',
    course_code: `${deptCode}-301`,
    course_title: 'Design & Analysis of Algorithms',
    title: `${tag} Reproducible Algorithm Benchmarks Across Capstones`,
    body: 'Share dataset checksum conventions and deterministic RNG practices.',
    file_ids: [],
    attachments: [],
    is_active: true,
    created_at: '2026-12-14T10:00:00.000Z',
    answers_count: 1,
    has_accepted_answer: true,
    total_upvotes: 4,
    is_mine: true,
    can_accept_answers: true,
    answers: [
      {
        id: '201',
        post_id: '101',
        author_user_id: '2',
        author_name: 'Riya Sharma',
        author_role: 'student',
        body: 'Pin SHA-256 dataset digests in a manifest JSON and export run metrics to CSV.',
        is_accepted: true,
        upvotes: 4,
        created_at: '2026-12-14T11:00:00.000Z',
        is_mine: false,
      },
    ],
  };

  const localPost = {
    id: '102',
    author_user_id: '2',
    author_name: 'Riya Sharma',
    author_role: 'student',
    scope: 'local',
    course_id: '1',
    course_code: `${deptCode}-301`,
    course_title: 'Design & Analysis of Algorithms',
    title: `${tag} Potential Method Proof for O(1) Dynamic Array Doubling`,
    body: 'Could someone verify Phi(D) = 2n - capacity right after resize?',
    file_ids: ['501'],
    attachments: [
      {
        id: '501',
        file_name: 'amortized_analysis_proof_notes.pdf',
        mime_type: 'application/pdf',
        size_bytes: '98304',
      },
    ],
    is_active: true,
    created_at: '2026-12-15T09:00:00.000Z',
    answers_count: 1,
    has_accepted_answer: true,
    total_upvotes: 6,
    is_mine: false,
    can_accept_answers: true,
    answers: [
      {
        id: '202',
        post_id: '102',
        author_user_id: '1',
        author_name: 'Prof. Meera Nair',
        author_role: 'faculty',
        body: 'After doubling to 2m and inserting element m+1, potential drops by m-2 so amortized cost is 3 = O(1).',
        is_accepted: true,
        upvotes: 6,
        created_at: '2026-12-15T09:30:00.000Z',
        post_title: `${tag} Potential Method Proof for O(1) Dynamic Array Doubling`,
        is_mine: true,
      },
    ],
  };

  const helpPayload = {
    module_code: 'peer_learning',
    faculty_app_help: {
      headline: 'Peer Learning Guide — Faculty App',
      summary: 'Moderate local & global questions, accept verified solutions, and approve peer tutoring.',
      sections: [
        {
          title: '1. Post Local & Global Questions',
          body: 'Start course-linked local prompts or global academic discussions.',
        },
      ],
    },
    student_app_help: {
      headline: 'Peer Learning Guide — Student App',
      summary: 'Ask course or global questions, answer peers, and lead study circles.',
      sections: [
        {
          title: '1. Ask Clear Course or Global Questions',
          body: 'Choose Local or Global scope and attach study sketches.',
        },
      ],
    },
    settings: {
      allow_global_posts: true,
      allow_student_file_attachments: true,
      accepted_answer_points: 10,
      approved_session_points: 20,
    },
  };

  await page.route('**/api/v1/peer-learning/overview*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        actor: {
          user_id: '1',
          employee_id: '7',
          student_id: null,
          display_name: 'Prof. Meera Nair',
          role_kind: 'admin',
          is_college_admin: true,
        },
        kpis: {
          total_posts: 2,
          active_posts: 2,
          local_posts: 1,
          global_posts: 1,
          answered_posts: 2,
          unanswered_posts: 0,
          resolved_posts: 2,
          total_answers: 2,
          accepted_answers: 2,
          total_upvotes: 10,
          total_sessions: 1,
          approved_sessions: 1,
          pending_sessions: 0,
          total_attendees: 1,
          avg_session_rating: '5.00',
        },
        my_summary: {
          my_posts_count: 1,
          my_answers_count: 1,
          my_accepted_answers_count: 1,
          my_tutoring_sessions_count: 0,
        },
        settings: helpPayload.settings,
        templates: [
          {
            id: '1',
            name: 'Peer Learning Q&A Digest & Tutoring Report Template',
            orientation: 'portrait',
            layout: { header_html: '<h2>{{institute_name}}</h2>', footer_html: '' },
            body_html: '<div>{{content_html}}</div>',
          },
        ],
        top_contributors: [],
        lookups: {
          courses: [{ id: '1', code: `${deptCode}-301`, title: 'Design & Analysis of Algorithms' }],
          offerings: [{ id: '1', course_code: `${deptCode}-301`, course_title: 'Design & Analysis of Algorithms' }],
          students: [
            { id: '11', admission_no: `${tag}-001`, name: 'Riya Sharma' },
            { id: '12', admission_no: `${tag}-002`, name: 'Aarav Desai' },
          ],
          employees: [{ id: '7', employee_code: 'FAC-01', name: 'Prof. Meera Nair' }],
          departments: [{ id: '1', code: deptCode, name: `Department of ${deptCode}` }],
        },
      }),
    });
  });

  await page.route('**/api/v1/peer-learning/help*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(helpPayload),
    });
  });

  await page.route('**/api/v1/peer-learning/sessions*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '301',
            offering_id: '1',
            tutor_student_id: '11',
            tutor_name: 'Riya Sharma',
            tutor_admission_no: `${tag}-001`,
            course_code: `${deptCode}-301`,
            course_title: 'Design & Analysis of Algorithms',
            topic: `${tag} Peer Study Circle: Amortized Complexity`,
            held_at: '2026-12-14T10:00:00.000Z',
            approved_by: '7',
            approved_by_name: 'Prof. Meera Nair',
            attendees_count: 1,
            avg_rating: '5.00',
          },
        ],
        total: 1,
        page: 1,
        limit: 25,
        totalPages: 1,
      }),
    });
  });

  await page.route('**/api/v1/peer-learning/posts/101', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(globalPost),
    });
  });

  await page.route('**/api/v1/peer-learning/posts/102', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(localPost),
    });
  });

  await page.route('**/api/v1/peer-learning/posts*', async (route: any) => {
    const url = route.request().url();
    if (url.includes('/posts/101') || url.includes('/posts/102')) return route.fallback();
    const isLocal = url.includes('scope=local');
    const items = isLocal ? [localPost] : [globalPost];
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: items,
        total: items.length,
        page: 1,
        limit: 20,
        totalPages: 1,
      }),
    });
  });

  await page.route('**/api/v1/peer-learning/my/workspace*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        actor: {
          user_id: '1',
          display_name: 'Prof. Meera Nair',
          role_kind: 'faculty',
          is_college_admin: false,
        },
        kpis: { global_posts: 1, local_posts: 1 },
        my_summary: {
          my_posts_count: 1,
          my_answers_count: 1,
          my_accepted_answers_count: 1,
          my_tutoring_sessions_count: 0,
        },
        my_posts: [globalPost],
        my_answers: localPost.answers,
        sessions: [],
        lookups: {
          courses: [{ id: '1', code: `${deptCode}-301`, title: 'Design & Analysis of Algorithms' }],
        },
        help: helpPayload,
      }),
    });
  });
}

for (const collegeType of ['Autonomous', 'Affiliated'] as const) {
  test.describe(`Prompt 31: Peer learning smoke suite (${collegeType} college)`, () => {
    test(`opens Admin Peer Learning tabs (Peer Post, New Posts, Global Questions, Local Questions, Help) for ${collegeType} college`, async ({
      page,
    }) => {
      await attachPeerLearningMocks(page, collegeType);
      const tag = collegeType === 'Autonomous' ? 'DAIT' : 'DAASC';

      // 1. Admin Web: Peer Post (Module Overview, Global & Local Feeds, Question Details, Tutoring)
      await page.goto('/peer-learning');
      await expect(page.getByRole('heading', { name: 'Peer learning' })).toBeVisible();
      await expect(page.getByTestId('peer-post-overview-tab')).toContainText(
        `${tag} Reproducible Algorithm Benchmarks`
      );
      await expect(page.getByTestId('peer-post-overview-tab')).toContainText(
        `${tag} Peer Study Circle: Amortized Complexity`
      );

      // Open Question Details & Answers Drawer
      await page.getByRole('button', { name: 'View details & answer' }).first().click();
      await expect(page.getByTestId('peer-question-details-drawer')).toContainText(
        'Accepted solution'
      );
      await page.getByRole('button', { name: 'Close' }).click();

      // 2. New Posts tab (Post Questions Faculty App & Student App)
      await page.getByRole('tab', { name: 'New Posts' }).click();
      await expect(page.getByTestId('peer-new-posts-tab')).toContainText(
        'Post Question (Faculty App)'
      );
      await page.getByRole('button', { name: 'Post Question (Student App)' }).click();
      await expect(page.getByTestId('peer-new-posts-tab')).toContainText('(Student App)');

      // 3. Global Questions tab
      await page.getByRole('tab', { name: 'Global Questions' }).click();
      await expect(page.getByTestId('peer-global-questions-section')).toContainText(
        `${tag} Reproducible Algorithm Benchmarks`
      );

      // 4. Local Questions tab
      await page.getByRole('tab', { name: 'Local Questions' }).click();
      await expect(page.getByTestId('peer-local-questions-section')).toContainText(
        `${tag} Potential Method Proof`
      );

      // 5. Help tab (Faculty App Help & Student App Help)
      await page.getByRole('tab', { name: 'Help' }).click();
      await expect(page.getByTestId('peer-learning-help-panel')).toContainText(
        'Peer Learning Guide — Faculty App'
      );
      await page.getByRole('button', { name: 'Student App Help' }).click();
      await expect(page.getByTestId('peer-learning-help-panel')).toContainText(
        'Peer Learning Guide — Student App'
      );
    });

    test(`opens Staff Self-Service My Posts and 360px Mobile Student App Peer Learning for ${collegeType} college`, async ({
      page,
    }) => {
      await attachPeerLearningMocks(page, collegeType);
      const tag = collegeType === 'Autonomous' ? 'DAIT' : 'DAASC';

      // 1. Staff Self-Service Web: My Posts (/my-peer-posts)
      await page.goto('/my-peer-posts');
      await expect(page.getByTestId('staff-my-peer-posts-page')).toBeVisible();
      await expect(
        page.getByText(`${tag} Reproducible Algorithm Benchmarks`).first()
      ).toBeVisible();
      await page.getByRole('tab', { name: 'My Answers' }).click();
      await expect(page.getByText('Accepted solution').first()).toBeVisible();

      // 2. Student Web / 360px Mobile Student App: Peer Learning (/student-peer-learning)
      await page.setViewportSize({ width: 360, height: 780 });
      await page.goto('/student-peer-learning');
      await expect(page.getByTestId('student-peer-learning-page')).toBeVisible();
      await expect(
        page.getByText(`${tag} Reproducible Algorithm Benchmarks`).first()
      ).toBeVisible();
      await page.getByRole('tab', { name: 'Help' }).click();
      await expect(page.getByTestId('student-peer-help-section')).toContainText(
        'Peer Learning Guide — Student App'
      );
    });
  });
}
