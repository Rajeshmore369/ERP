import { test, expect } from '@playwright/test';

function attachHelpDeskMocks(page: any, collegeLabel: string) {
  page.route('**/api/v1/me', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        userId: '1',
        displayName: `Dr. Help Desk Co-ordinator (${collegeLabel})`,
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
            modules: [{ code: 'help_desk', name: 'Help desk', path: '/help-desk' }],
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/help-desk/dashboard', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        moduleOverview: {
          enabledModulesCount: 9,
          enabledModules: [
            { code: 'library', name: 'Library', suite: 'administration', is_core: false },
            { code: 'student_details', name: 'Student details', suite: 'platform', is_core: true },
            { code: 'notice_board', name: 'Notice board', suite: 'platform', is_core: true },
          ],
          myCoordinatorProfile: {
            isCoordinator: true,
            employeeId: '10',
            employeeCode: 'EMP-010',
            modules: ['library', 'notice_board'],
          },
          libraryAutoScanOut: {
            enabled: true,
            scan_out_time: '20:00',
            grace_minutes: 15,
            notify_members: true,
            weekend_scan_out_time: '18:00',
          },
        },
        kpis: {
          total_tickets: 3,
          open_tickets: 1,
          in_progress_tickets: 1,
          resolved_tickets: 1,
          closed_tickets: 0,
          my_raised_tickets: 2,
          total_trainings: 2,
          scheduled_trainings: 1,
          completed_trainings: 1,
          cancelled_trainings: 0,
          coordinators_count: 2,
          covered_modules_count: 4,
          total_referrals: 2,
          converted_referrals: 1,
          total_reward_points: 550,
        },
        ticketsByKind: [{ kind: 'enhancement', count: 2 }],
        ticketsByStatus: [{ status: 'open', count: 1 }],
        moduleBreakdown: [
          {
            module_code: 'library',
            module_name: 'Library',
            suite: 'administration',
            ticket_count: 1,
            open_ticket_count: 1,
            training_count: 1,
            has_coordinator: true,
          },
        ],
        recentUpdates: [
          {
            item_type: 'ticket',
            id: '101',
            module_code: 'library',
            module_name: 'Library',
            title: `Configure Library Evening Scan-Out (${collegeLabel})`,
            subtitle: 'ENHANCEMENT • Raised by Prof. Kiran',
            status: 'open',
            timestamp: '2026-12-12T10:00:00Z',
            timestamp_ist: '12/12/2026, 15:30 IST',
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/help-desk/recent-updates*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            item_type: 'ticket',
            id: '101',
            module_code: 'library',
            module_name: 'Library',
            title: `Configure Library Evening Scan-Out (${collegeLabel})`,
            subtitle: 'ENHANCEMENT • Raised by Prof. Kiran',
            status: 'open',
            timestamp: '2026-12-12T10:00:00Z',
            timestamp_ist: '12/12/2026, 15:30 IST',
          },
        ],
        total: 1,
      }),
    });
  });

  page.route('**/api/v1/help-desk/coordinators/options', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        employees: [
          { employee_id: '10', employee_code: 'EMP-010', full_name: `Prof. Kiran (${collegeLabel})` },
        ],
        modules: [
          { code: 'library', name: 'Library' },
          { code: 'student_details', name: 'Student details' },
          { code: 'notice_board', name: 'Notice board' },
        ],
        users: [{ id: '1', full_name: 'Prof. Kiran', username: 'kiran@demo.edu' }],
      }),
    });
  });

  page.route('**/api/v1/help-desk/coordinators*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            employee_id: '10',
            employee_code: 'EMP-010',
            employee_name: `Prof. Kiran (${collegeLabel})`,
            designation: 'Chief Librarian',
            department_name: 'Central Library',
            modules: ['library', 'notice_board'],
            open_tickets: 1,
            total_tickets: 2,
          },
        ],
        total: 1,
      }),
    });
  });

  page.route('**/api/v1/help-desk/settings/library-scan-out', async (route: any) => {
    if (route.request().method() === 'PUT') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          setting: { enabled: true, scan_out_time: '20:30', grace_minutes: 15, weekend_scan_out_time: '18:00' },
          ticket: null,
        }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        enabled: true,
        scan_out_time: '20:00',
        grace_minutes: 15,
        notify_members: true,
        weekend_scan_out_time: '18:00',
      }),
    });
  });

  page.route('**/api/v1/help-desk/tickets*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '101',
            module: 'library',
            module_name: 'Library',
            kind: 'enhancement',
            subject: `Configure Library Evening Scan-Out (${collegeLabel})`,
            body: 'Verify automatic 20:00 IST scan-out for central library visitors.',
            status: 'open',
            raised_by_name: 'Prof. Kiran',
            coordinator_name: `Prof. Kiran (${collegeLabel})`,
            created_at_ist: '12/12/2026',
            created_datetime_ist: '12/12/2026, 15:30 IST',
            resolved_at_ist: null,
          },
        ],
        total: 1,
        page: 1,
        totalPages: 1,
      }),
    });
  });

  page.route('**/api/v1/help-desk/trainings*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '201',
            module_code: 'notice_board',
            module_name: 'Notice board',
            scheduled_at: '2027-01-15T10:30:00.000Z',
            scheduled_at_ist: '15/01/2027',
            scheduled_datetime_ist: '15/01/2027, 16:00 IST',
            mode: 'online',
            meeting_link: 'https://meet.campus-erp.in/notice-demo',
            attendee_count: 4,
            status: 'scheduled',
            requested_by_name: 'Prof. Kiran',
          },
        ],
        total: 1,
        page: 1,
        totalPages: 1,
      }),
    });
  });

  page.route('**/api/v1/help-desk/referrals*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        summary: { total_referrals: 2, converted_count: 1, total_reward_points: 550 },
        data: [
          {
            id: '301',
            referred_name: `Malnad Autonomous Engineering College (${collegeLabel} Ref)`,
            contact_name: 'Dr. Raghavendra Rao',
            contact_phone: '+91 9845123400',
            contact_email: 'principal@malnad.edu.in',
            status: 'converted',
            reward_points: 500,
            created_at_ist: '10/12/2026',
          },
        ],
        total: 1,
      }),
    });
  });

  page.route('**/api/v1/help-desk/onboarding*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        summary: { total_enabled_modules: 3, completed_modules: 2, overall_progress_pct: 88 },
        rows: [
          {
            module_code: 'library',
            module_name: 'Library',
            has_coordinator: true,
            completed_trainings: 1,
            scheduled_trainings: 0,
            open_blocker_tickets: 0,
            readiness_score: 100,
            stage: 'completed',
            data_migrated: true,
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/help-desk/certifications*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        summary: { total_certificates_issued: 1, certified_staff_count: 1 },
        data: [
          {
            certificate_no: 'CERT-HD-201-1',
            training_session_id: '201',
            user_id: '1',
            participant_name: `Prof. Kiran (${collegeLabel})`,
            module_name: 'Student details',
            is_module_coordinator: true,
            completed_at_ist: '05/12/2026',
          },
        ],
        total: 1,
      }),
    });
  });

  page.route('**/api/v1/help-desk/templates*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          { id: '1', kind: 'other', name: 'Official Help Desk Logbook' },
          { id: '2', kind: 'certificate', name: 'Module Proficiency Certificate' },
        ],
      }),
    });
  });
}

test.describe('Prompt 10: Help Desk (Admin Web & 360px Faculty App) Smoke Tests', () => {
  test('1. Autonomous College — Admin Help Desk across Dashboard, Service Requests, Library Scan-Out, Trainings, Co-ordinators, Logbook, Earn Rewards, Onboarding & Certification', async ({
    page,
  }) => {
    await page.context().addCookies([
      { name: 'campus_session', value: 'demo-auto-session', domain: 'localhost', path: '/' },
    ]);
    attachHelpDeskMocks(page, 'Autonomous');

    await page.goto('/help-desk');
    await expect(page.locator('h1')).toContainText('Help desk');
    await expect(page.getByTestId('kpi-active-tickets')).toContainText('2');
    await expect(page.getByTestId('kpi-reward-points')).toContainText('550 pts');

    // Service Request (Query) + Library Automatic Scan-Out Time Configuration
    await page.getByTestId('tab-service-requests').click();
    await expect(page.getByTestId('library-auto-scanout-card')).toContainText(
      'Library module — Automatic scan-out time configuration'
    );
    await expect(page.getByTestId('service-requests-table')).toContainText(
      'Configure Library Evening Scan-Out (Autonomous)'
    );
    await page.getByTestId('view-ticket-101').click();
    await expect(page.getByTestId('ticket-detail-drawer')).toContainText(
      'Verify automatic 20:00 IST scan-out for central library visitors.'
    );

    // Module Training, Co-ordinators, Logbook, Earn Rewards, Onboarding & Certification
    await page.keyboard.press('Escape');
    await page.getByTestId('tab-training').click();
    await expect(page.getByTestId('trainings-table')).toContainText('Notice board');

    await page.getByTestId('tab-coordinators').click();
    await expect(page.getByTestId('coordinators-table')).toContainText('Prof. Kiran (Autonomous)');

    await page.getByTestId('tab-logbook').click();
    await expect(page.getByTestId('logbook-table')).toContainText(
      'Configure Library Evening Scan-Out (Autonomous)'
    );

    await page.getByTestId('tab-rewards').click();
    await expect(page.getByTestId('earn-rewards-panel')).toContainText('Educate others and earn rewards!');
    await expect(page.getByTestId('referrals-table')).toContainText(
      'Malnad Autonomous Engineering College (Autonomous Ref)'
    );

    await page.getByTestId('tab-onboarding').click();
    await expect(page.getByTestId('onboarding-table')).toContainText('100%');

    await page.getByTestId('tab-certification').click();
    await expect(page.getByTestId('certifications-table')).toContainText('CERT-HD-201-1');
  });

  test('2. Affiliated College — Admin Help Desk & 360px Phone-Friendly Faculty App (Updates, Tickets & Demos)', async ({
    page,
  }) => {
    await page.context().addCookies([
      { name: 'campus_session', value: 'demo-aff-session', domain: 'localhost', path: '/' },
    ]);
    attachHelpDeskMocks(page, 'Affiliated');

    await page.goto('/help-desk');
    await expect(page.locator('h1')).toContainText('Help desk');
    await page.getByTestId('tab-coordinators').click();
    await expect(page.getByTestId('coordinators-table')).toContainText('Prof. Kiran (Affiliated)');

    // Resize to 360px phone viewport and verify Faculty App Help Desk
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto('/faculty-help-desk');
    await expect(page.getByTestId('faculty-helpdesk-app')).toContainText('Support & Module Demos');
    await expect(page.getByTestId('faculty-kpi-open')).toContainText('2');

    // Filter Recent Updates
    await page.getByTestId('filter-updates-tickets').click();
    await expect(page.getByTestId('faculty-updates-section')).toContainText(
      'Configure Library Evening Scan-Out (Affiliated)'
    );

    // Filter All Tickets & View Ticket Details
    await page.getByTestId('faculty-tab-tickets').click();
    await page.getByTestId('faculty-ticket-card-101').click();
    await expect(page.getByTestId('faculty-ticket-detail')).toContainText(
      'Verify automatic 20:00 IST scan-out for central library visitors.'
    );

    // Filter All Demo & View Demo Details
    await page.keyboard.press('Escape');
    await page.getByTestId('faculty-tab-demos').click();
    await page.getByTestId('faculty-demo-card-201').click();
    await expect(page.getByTestId('faculty-demo-detail')).toContainText(
      'https://meet.campus-erp.in/notice-demo'
    );
  });
});
