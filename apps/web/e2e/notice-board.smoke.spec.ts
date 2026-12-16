import { test, expect } from '@playwright/test';

function attachNoticeBoardMocks(page: any, collegeLabel: string) {
  page.route('**/api/v1/me', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        userId: '1',
        displayName: `Dr. Coordinator (${collegeLabel})`,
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
            suite: 'platform',
            label: 'Core & Setup',
            modules: [{ code: 'notice_board', name: 'Notice board', path: '/notice-board' }],
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/notice-board/overview', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        metrics: {
          total_notices: 4,
          published_notices: 3,
          pending_approval_notices: 1,
          declined_notices: 0,
          active_live_notices: 3,
          my_posted_notices: 2,
          total_recipient_deliveries: 24,
          total_reads: 18,
          overall_read_rate_pct: 75,
        },
        categoryBreakdown: [{ category_label: 'Academic & Curriculum', notice_count: 2 }],
        grantedCategories: [{ id: '1', label: 'Academic & Curriculum', requires_approval: false }],
        capabilities: { isAdmin: true, canPostInCount: 4, canApproveNotices: true },
      }),
    });
  });

  page.route('**/api/v1/notice-board/audience-options', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        postableCategories: [
          { id: '1', label: 'Academic & Curriculum', requires_approval: false },
          { id: '2', label: 'Examination & Assessment', requires_approval: true },
        ],
        departments: [{ id: '1', code: 'CSE', name: `Computer Science (${collegeLabel})` }],
        programs: [{ id: '1', code: 'BTECH-CSE', name: 'B.Tech CSE' }],
        sections: [{ id: '1', name: 'Division A', program_code: 'BTECH-CSE' }],
        subgroups: [{ id: '1', name: 'Batch A1 — Data Structures Lab' }],
        roles: [{ id: '1', code: 'faculty', name: 'Faculty Member' }],
        hostels: [{ id: '1', name: 'Kaveri Boys Hostel' }],
        routes: [{ id: '1', name: 'Route 01 — City Center Express' }],
        users: [{ id: '2', full_name: 'Prof. Nandini Kulkarni', username: 'fac1@demo.edu' }],
      }),
    });
  });

  page.route('**/api/v1/notice-board/notices/1/analytics', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        notice: { id: '1', title: `Revised Evening Shuttle & Hostel Gate Timings (${collegeLabel})` },
        summary: { totalRecipients: 10, readCount: 8, unreadCount: 2, readPercentage: 80 },
        breakdownBySource: [
          { source: 'hostel', total: 5, read: 4, readPercentage: 80 },
          { source: 'route', total: 5, read: 4, readPercentage: 80 },
        ],
        breakdownByRole: [{ role: 'student', total: 10, read: 8, readPercentage: 80 }],
        recipients: [
          {
            id: '1',
            user_id: '10',
            full_name: 'Aarav Deshmukh',
            recipient_role: 'student',
            scope: { source: 'hostel' },
            is_read: true,
            read_at_ist: '12/12/2026',
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/notice-board/notices/1/read', async (route: any) => {
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({
        id: '1',
        title: `Revised Evening Shuttle & Hostel Gate Timings (${collegeLabel})`,
        category_label: 'Transport & Campus Bus',
        published_at_ist: '12/12/2026',
        body: 'Route 01 evening bus departs at 17:45 IST during practical lab week.',
        status: 'published',
        is_read_by_me: true,
      }),
    });
  });

  page.route('**/api/v1/notice-board/notices*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            title: `Revised Evening Shuttle & Hostel Gate Timings (${collegeLabel})`,
            category_id: '1',
            category_label: 'Transport & Campus Bus',
            body: 'Route 01 evening bus departs at 17:45 IST during practical lab week.',
            status: 'published',
            published_at_ist: '12/12/2026',
            posted_by_name: 'Campus Transport Office',
            recipient_count: 10,
            read_count: 8,
            read_percentage: 80,
          },
          {
            id: '2',
            title: 'Provisional Practical Viva-Voce Panel Schedule',
            category_id: '2',
            category_label: 'Examination & Assessment',
            body: 'Awaiting approval before release to practical subgroups.',
            status: 'pending_approval',
            published_at_ist: null,
            posted_by_name: 'Prof. Nandini Kulkarni',
            recipient_count: 0,
            read_count: 0,
            read_percentage: 0,
          },
        ],
        total: 2,
        page: 1,
        limit: 50,
        totalPages: 1,
      }),
    });
  });

  page.route('**/api/v1/notice-board/my-notices*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        overview: { total_notices: 3, read_notices: 2, unread_notices: 1, is_parent_ward_feed: true },
        categories: [
          { id: '1', label: 'Academic & Curriculum' },
          { id: '4', label: 'Transport & Campus Bus' },
        ],
        data: [
          {
            id: '1',
            title: `Revised Evening Shuttle & Hostel Gate Timings (${collegeLabel})`,
            category_label: 'Transport & Campus Bus',
            body: 'Route 01 evening bus departs at 17:45 IST during practical lab week.',
            published_at_ist: '12/12/2026',
            is_read: false,
          },
        ],
        total: 1,
      }),
    });
  });

  page.route('**/api/v1/notice-board/categories*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          { id: '1', label: 'Academic & Curriculum', requires_approval: false, notice_count: 2, grant_count: 1 },
          { id: '2', label: 'Examination & Assessment', requires_approval: true, notice_count: 1, grant_count: 1 },
        ],
        total: 2,
      }),
    });
  });

  page.route('**/api/v1/notice-board/grant-access/overview', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        active_categories: 4,
        approval_required_categories: 1,
        granted_users_count: 2,
        active_approvers_count: 1,
      }),
    });
  });

  page.route('**/api/v1/notice-board/grants*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [{ id: '1', user_name: 'Prof. Nandini Kulkarni', category_label: 'Academic & Curriculum' }],
        total: 1,
      }),
    });
  });

  page.route('**/api/v1/notice-board/approvers*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [{ id: '1', approver_user_name: 'Dr. Principal', category_label: 'Examination & Assessment' }],
        total: 1,
      }),
    });
  });

  page.route('**/api/v1/notice-board/reports/department-count*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        rows: [
          {
            department_id: '1',
            department_code: 'CSE',
            department_name: `Computer Science (${collegeLabel})`,
            total_notices: 3,
            published_count: 2,
            pending_count: 1,
            recipient_deliveries: 20,
            read_count: 16,
            read_percentage: 80,
          },
        ],
        total: 1,
      }),
    });
  });

  page.route('**/api/v1/notice-board/reports/department-list*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        rows: [
          {
            department_id: '1',
            department_name: `Computer Science (${collegeLabel})`,
            notice_id: '1',
            title: `Revised Evening Shuttle & Hostel Gate Timings (${collegeLabel})`,
            category_label: 'Transport & Campus Bus',
            published_at_ist: '12/12/2026',
            read_count: 8,
            recipient_count: 10,
            read_percentage: 80,
          },
        ],
        total: 1,
      }),
    });
  });
}

test.describe('Prompt 09: Notice Board (Admin, Student Web, Student/Faculty/Parent Apps) Smoke Tests', () => {
  test('1. Autonomous College — Admin Notice Board (Notices, View Toggle, Analytics, Post Composer, Grant Access & Reports) and Student Web', async ({
    page,
  }) => {
    await page.setExtraHTTPHeaders({ 'x-tenant-domain': 'demo-auto.localhost' });
    attachNoticeBoardMocks(page, 'Autonomous');

    await page.goto('/notice-board');
    await expect(page.locator('h1')).toContainText('Notice board');
    await expect(page.getByTestId('notices-cards-grid')).toContainText(
      'Revised Evening Shuttle & Hostel Gate Timings (Autonomous)'
    );

    // View Type Toggle -> Table List
    await page.getByRole('button', { name: 'Table list' }).click();
    await expect(page.getByTestId('notices-table-view')).toContainText('80%');

    // Read Analytics Drawer
    await page.getByRole('button', { name: 'Analytics' }).first().click();
    await expect(page.getByTestId('notice-analytics-drawer')).toContainText('80%');

    // Post Notice Composer (Select All Departments/Programs, Subgroups, Hostels & Transport Routes)
    await page.goto('/notice-board');
    await page.getByTestId('post-notice-primary-btn').click();
    await expect(page.getByTestId('post-notice-composer-form')).toContainText('Target audience selection');

    // Grant Access & Reports Tabs
    await page.goto('/notice-board');
    await page.getByRole('tab', { name: 'Grant Access & Categories' }).click();
    await expect(page.getByTestId('grant-access-section')).toContainText('Examination & Assessment');

    await page.getByRole('tab', { name: 'Reports' }).click();
    await expect(page.getByTestId('notice-reports-section')).toContainText('Computer Science (Autonomous)');

    // Student Web Notice Board
    await page.goto('/student-notices');
    await expect(page.locator('h1')).toContainText('Notice board');
    await expect(page.getByTestId('student-notices-cards')).toContainText(
      'Revised Evening Shuttle & Hostel Gate Timings (Autonomous)'
    );
    await page.getByRole('button', { name: /Read notice/i }).click();
    await expect(page.getByTestId('student-notice-view-sheet')).toContainText('Read receipt saved');
  });

  test('2. Affiliated College & 360px Phone-Friendly Student App, Faculty App, and Parent App Views', async ({
    page,
  }) => {
    await page.setExtraHTTPHeaders({ 'x-tenant-domain': 'demo-aff.localhost' });
    attachNoticeBoardMocks(page, 'Affiliated');

    await page.goto('/notice-board');
    await expect(page.getByTestId('notices-cards-grid')).toContainText(
      'Revised Evening Shuttle & Hostel Gate Timings (Affiliated)'
    );

    // 360px Mobile Viewport across Student App, Faculty App & Parent App
    await page.setViewportSize({ width: 360, height: 800 });

    await page.goto('/student-app-notices');
    await expect(page.locator('h1')).toContainText('Notice board (student app)');
    await page.getByTestId('student-app-notice-card-1').click();
    await expect(page.getByTestId('student-app-detail-sheet')).toContainText('Read receipt recorded');

    await page.goto('/faculty-notices');
    await expect(page.locator('h1')).toContainText('Notice board (faculty mobile)');
    await page.getByRole('tab', { name: 'Categories & access' }).click();
    await expect(page.getByTestId('faculty-categories-access-section')).toContainText('Examination & Assessment');

    await page.goto('/parent-notices');
    await expect(page.locator('h1')).toContainText('Notice board (parent app)');
    await page.getByTestId('parent-app-notice-card-1').click();
    await expect(page.getByTestId('parent-app-detail-sheet')).toContainText('Parent read receipt recorded');
  });
});
