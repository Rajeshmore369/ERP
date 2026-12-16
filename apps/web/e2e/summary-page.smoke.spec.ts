import { test, expect } from '@playwright/test';

test.describe('Summary Page - Playwright Smoke Tests', () => {
  test('1. Autonomous College - Summary Page renders overview, module filters, lectures, leave with alternate, collection report, vision & help', async ({
    page,
  }) => {
    await page.setExtraHTTPHeaders({
      'x-tenant-domain': 'demo-auto.localhost',
    });

    await page.route('**/api/v1/workspace/summary*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          overview: {
            institutionName: 'Demo Autonomous Institute of Technology',
            institutionType: 'autonomous_college',
            academicYearLabel: '2026-27',
            activeTermName: 'Semester 1',
            todayIst: '07/12/2026',
            signedInEmployeeId: '1',
            counts: {
              unreadNotifications: 2,
              profileCompletionPct: 86,
              activeNotices: 2,
              upcomingEvents: 2,
              todaysLectures: 1,
              staffOnLeaveToday: 1,
            },
          },
          visibleWidgets: {
            notifications: true,
            profileCompletion: true,
            leaderboard: true,
            weeklyCelebrations: true,
            notices: true,
            events: true,
            todaysLectures: true,
            employeesOnLeaveToday: true,
            visionAndMission: true,
            productDocumentation: true,
            contactUs: true,
            dailyCollectionReport: true,
          },
          availableModuleFilters: [
            { code: 'all', label: 'All Accessible Modules' },
            { code: 'notice_board', label: 'Notice Board' },
            { code: 'events', label: 'Events' },
            { code: 'fees', label: 'Fees & Daily Collection' },
          ],
          activeModuleFilter: 'all',
          widgets: {
            notifications: {
              unreadCount: 2,
              items: [
                {
                  id: '1',
                  module_code: 'workspace',
                  title: 'Welcome to Campus ERP Summary Page',
                  body: 'Your daily briefing is ready.',
                  sent_at: new Date().toISOString(),
                  is_read: false,
                },
              ],
            },
            profileCompletion: {
              person: {
                first_name: 'Aarav',
                last_name: 'Sharma',
                email: 'admin@demo-auto.edu',
                phone: '+91 9999900001',
              },
              completionPercentage: 86,
              missingFields: ['Residential address'],
            },
            recentUpdates: [
              {
                id: 'notice-1',
                module_code: 'notice_board',
                kind: 'Notice',
                title: 'Mid-Semester Internal Assessment Schedule Released',
                subtitle: 'Academic',
                occurred_at: new Date().toISOString(),
              },
            ],
            leaderboard: [
              {
                rank: 1,
                person_id: '5',
                full_name: 'Student 1',
                person_type: 'student',
                identifier_code: 'ADM-DEMO_AUTO-202601',
                total_points: 165,
                activities_count: 2,
              },
            ],
            weeklyCelebrations: {
              lookaheadDays: 7,
              employeeCelebrations: {
                birthdays: [
                  {
                    person_id: '2',
                    full_name: 'Faculty Member 1',
                    designation: 'Assistant Professor',
                    days_away: 0,
                    is_today: true,
                  },
                ],
                workAnniversaries: [],
                recognitions: [],
                totalCount: 1,
              },
              studentCelebrations: {
                birthdays: [],
                recognitions: [],
                totalCount: 0,
              },
            },
            notices: [
              {
                id: '1',
                category: 'Academic',
                title: 'Mid-Semester Internal Assessment Schedule Released',
                body: 'Internal continuous evaluation tests begin from the 18th.',
                published_at: new Date().toISOString(),
                status: 'published',
              },
            ],
            events: [
              {
                id: '1',
                category: 'workshop',
                title: 'Outcome-Based Education Workshop',
                venue: 'Main Seminar Hall',
                starts_at: new Date().toISOString(),
                ends_at: new Date().toISOString(),
                fee_amount: '0.00',
                status: 'planned',
              },
            ],
            todaysLectures: [
              {
                id: '1',
                course_code: 'CSE-101',
                course_title: 'Data Structures & Problem Solving',
                section_name: 'Division A',
                session_type: 'lecture',
                starts_at: '09:30:00',
                ends_at: '10:30:00',
                remarks: 'Trees and Balanced BSTs',
                status: 'scheduled',
              },
            ],
            employeesOnLeaveToday: [
              {
                id: '1',
                employee_name: 'Faculty Member 2',
                employee_code: 'EMP-DEMO_AUTO-102',
                designation: 'Assistant Professor',
                leave_type_code: 'CL',
                from_date: '2026-12-07',
                to_date: '2026-12-08',
                half_day: false,
                responsible_employee_id: '3',
                responsible_employee_name: 'Faculty Member 3',
                responsible_status: 'accepted',
              },
            ],
            visionAndMission: {
              institution_name: 'Demo Autonomous Institute of Technology',
              established_year: 1998,
              vision: 'To be a globally recognized center of academic excellence.',
              mission: 'Nurturing skilled professionals and ethical leaders.',
            },
            productDocumentation: [
              {
                id: 'doc-summary',
                module_code: 'workspace',
                title: 'Summary Page & Daily Campus Briefing',
                summary: 'Review notifications, lectures, and leave handovers.',
                link: '/workspace/summary',
              },
            ],
            contactUs: {
              institutionName: 'Demo Autonomous Institute of Technology',
              helpdeskEmail: 'admin@demo-auto.edu',
              helpdeskPhone: '+91 9876543210',
              supportHours: 'Monday to Saturday, 08:30 – 18:30 IST',
              recentTickets: [],
            },
            dailyCollectionReport: {
              reportDate: '2026-12-07',
              grossCollected: '61250.50',
              refundsTotal: '0.00',
              netCollected: '61250.50',
              receiptCount: 2,
              byMode: [
                { mode: 'upi', count: 1, total_amount: '42500.00' },
                { mode: 'netbanking', count: 1, total_amount: '18750.50' },
              ],
              receipts: [],
            },
          },
        }),
      });
    });

    await page.goto('/workspace/summary');

    await expect(page.locator('h1')).toContainText('Summary Page');
    await expect(page.getByTestId('summary-overview-section')).toContainText(
      'Demo Autonomous Institute of Technology'
    );
    await expect(page.getByTestId('summary-modules-filter')).toContainText('Notice Board');
    await expect(page.getByTestId('summary-todays-lectures-widget')).toContainText(
      'CSE-101: Data Structures & Problem Solving'
    );
    await expect(page.getByTestId('summary-employees-on-leave-widget')).toContainText(
      'Faculty Member 3'
    );
    await expect(page.getByTestId('summary-daily-collection-widget')).toContainText('61250.50');
    await expect(page.getByTestId('summary-vision-mission-widget')).toContainText(
      'To be a globally recognized center of academic excellence.'
    );
    await expect(page.getByTestId('summary-product-docs-widget')).toContainText(
      'Summary Page & Daily Campus Briefing'
    );
    await expect(page.getByTestId('summary-contact-us-widget')).toContainText(
      'Raise support request'
    );
  });

  test('2. Affiliated College - Summary Page and Update Profile Tab render cleanly', async ({
    page,
  }) => {
    await page.setExtraHTTPHeaders({
      'x-tenant-domain': 'demo-aff.localhost',
    });

    await page.route('**/api/v1/workspace/summary*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          overview: {
            institutionName: 'Demo Affiliated Arts & Science College',
            institutionType: 'affiliated_college',
            academicYearLabel: '2026-27',
            activeTermName: 'Semester 1',
            todayIst: '07/12/2026',
            counts: {
              unreadNotifications: 0,
              profileCompletionPct: 71,
              activeNotices: 0,
              upcomingEvents: 0,
              todaysLectures: 0,
              staffOnLeaveToday: 0,
            },
          },
          visibleWidgets: {
            notifications: true,
            profileCompletion: true,
            leaderboard: false,
            weeklyCelebrations: true,
            notices: true,
            events: false,
            todaysLectures: false,
            employeesOnLeaveToday: false,
            visionAndMission: true,
            productDocumentation: true,
            contactUs: true,
            dailyCollectionReport: false,
          },
          availableModuleFilters: [{ code: 'all', label: 'All Accessible Modules' }],
          activeModuleFilter: 'all',
          widgets: {
            notifications: { unreadCount: 0, items: [] },
            profileCompletion: {
              person: { first_name: 'Priya', last_name: 'Patel', email: 'admin@demo-aff.edu' },
              completionPercentage: 71,
              missingFields: ['Gender', 'Date of birth'],
            },
            recentUpdates: [],
            leaderboard: null,
            weeklyCelebrations: {
              lookaheadDays: 7,
              employeeCelebrations: { birthdays: [], workAnniversaries: [], recognitions: [] },
              studentCelebrations: { birthdays: [], recognitions: [] },
            },
            notices: [],
            events: null,
            todaysLectures: null,
            employeesOnLeaveToday: null,
            visionAndMission: {
              institution_name: 'Demo Affiliated Arts & Science College',
              established_year: 1998,
              vision: 'Value-based arts and science education.',
              mission: 'Holistic student empowerment.',
            },
            productDocumentation: [],
            contactUs: {
              helpdeskEmail: 'admin@demo-aff.edu',
              helpdeskPhone: '+91 9876543210',
              supportHours: '08:30 – 18:30 IST',
              recentTickets: [],
            },
            dailyCollectionReport: null,
          },
        }),
      });
    });

    await page.route('**/api/v1/workspace/my-profile', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          person: { first_name: 'Priya', last_name: 'Patel', email: 'admin@demo-aff.edu' },
          completionPercentage: 71,
          missingFields: ['Gender', 'Date of birth'],
        }),
      });
    });

    await page.goto('/workspace/summary');

    await expect(page.locator('h1')).toContainText('Summary Page');
    await expect(page.getByTestId('summary-overview-section')).toContainText(
      'Demo Affiliated Arts & Science College'
    );
    // Disabled/inaccessible widgets are hidden cleanly
    await expect(page.getByTestId('summary-daily-collection-widget')).toHaveCount(0);

    // Switch to Update Profile Tab
    await page.getByRole('tab', { name: /Update Profile \(71%\)/i }).click();
    await expect(page.getByTestId('update-profile-tab')).toContainText('71%');
    await expect(page.getByTestId('update-profile-tab')).toContainText('Gender');
  });
});
