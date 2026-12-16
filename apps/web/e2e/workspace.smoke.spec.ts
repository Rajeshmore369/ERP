import { test, expect } from '@playwright/test';

test.describe('Workspace - Playwright Smoke Tests', () => {
  test('1. Autonomous College - My Workspace main screen renders clickable announcements, bookmarks, and separate celebration widgets', async ({
    page,
  }) => {
    await page.setExtraHTTPHeaders({
      'x-tenant-domain': 'demo-auto.localhost',
    });

    await page.route('**/api/v1/workspace/dashboard', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          college: {
            id: '1',
            code: 'demo_auto',
            name: 'Demo Autonomous Institute of Technology',
            type: 'autonomous_college',
            short_name: 'DAIT',
          },
          settings: {
            bookmarkLimit: 25,
            showAnnouncements: true,
            showEmployeeCelebrations: true,
            showStudentCelebrations: true,
            showQuickLinks: true,
            celebrationLookaheadDays: 7,
          },
          announcements: [
            {
              id: '1',
              title: 'Academic Year 2026-27 NAAC & NIRF Readiness Toolkit Released',
              body: 'Updated IQAC templates and automated SSR exports are now available.',
              link: '/institute-settings',
              audience: ['admin', 'faculty'],
              starts_at: new Date().toISOString(),
              is_clickable: true,
            },
          ],
          bookmarks: [
            {
              id: '1',
              title: 'Institute Profile & Letterhead',
              target: '/institute-settings',
              sort_order: 1,
            },
          ],
          bookmarkMeta: {
            count: 1,
            limit: 25,
            remaining: 24,
          },
          employeeCelebrations: {
            birthdays: [
              {
                person_id: '2',
                full_name: 'Dr. Kavita Iyer',
                designation: 'Associate Professor',
                department_name: 'Computer Science & Engineering',
                days_away: 0,
                is_today: true,
              },
            ],
            workAnniversaries: [
              {
                person_id: '2',
                full_name: 'Dr. Kavita Iyer',
                designation: 'Associate Professor',
                department_name: 'Computer Science & Engineering',
                years_completed: 5,
                days_away: 0,
                is_today: true,
              },
            ],
            recognitions: [
              {
                id: '10',
                kind: 'award',
                full_name: 'Dr. Kavita Iyer',
                title: 'Best Research Mentor Award',
                body: 'Guided capstone research projects.',
              },
            ],
            totalCount: 3,
          },
          studentCelebrations: {
            birthdays: [
              {
                person_id: '5',
                full_name: 'Rohan Deshmukh',
                admission_no: 'ADM-DEMO_AUTO-202601',
                program_name: 'Bachelor of Technology in Computer Science',
                days_away: 0,
                is_today: true,
              },
            ],
            recognitions: [
              {
                id: '11',
                kind: 'appreciation',
                full_name: 'Rohan Deshmukh',
                admission_no: 'ADM-DEMO_AUTO-202601',
                title: 'Smart India Hackathon Finalist',
                body: 'National finalist in campus energy monitoring.',
              },
            ],
            totalCount: 2,
          },
          quickLinks: [
            {
              code: 'institute_settings',
              name: 'Institute settings',
              suite: 'platform',
              path: '/institute-settings',
              isBookmarked: true,
            },
            {
              code: 'access_management',
              name: 'Access management',
              suite: 'platform',
              path: '/access-management',
              isBookmarked: false,
            },
          ],
          notifications: {
            items: [
              {
                id: '1',
                title: 'Welcome to Campus ERP Workspace',
                body: 'Pin up to 25 bookmarks.',
                link: '/workspace',
                sent_at: new Date().toISOString(),
                is_read: false,
              },
            ],
            unreadCount: 1,
          },
          summary: {
            activeStudents: 10,
            totalStaff: 5,
            activeDepartments: 3,
            activePrograms: 3,
            pendingRecognitions: 1,
            currentAcademicYear: { id: '1', label: '2026-27' },
          },
        }),
      });
    });

    await page.goto('/workspace');

    await expect(page.locator('h1')).toContainText('My Workspace');
    await expect(
      page.getByRole('link', {
        name: /Academic Year 2026-27 NAAC & NIRF Readiness Toolkit Released/i,
      })
    ).toHaveAttribute('href', '/institute-settings');
    await expect(page.locator('text=1 / 25').first()).toBeVisible();

    const empWidget = page.getByTestId('employee-celebrations-widget');
    const studWidget = page.getByTestId('student-celebrations-widget');
    await expect(empWidget).toContainText('Employee Celebrations');
    await expect(empWidget).toContainText('Best Research Mentor Award');
    await expect(studWidget).toContainText('Student Celebrations');
    await expect(studWidget).toContainText('Smart India Hackathon Finalist');
  });

  test('2. Affiliated College - My Workspace screen renders cleanly', async ({ page }) => {
    await page.setExtraHTTPHeaders({
      'x-tenant-domain': 'demo-aff.localhost',
    });

    await page.route('**/api/v1/workspace/dashboard', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          college: {
            id: '2',
            code: 'demo_aff',
            name: 'Demo Affiliated Arts & Science College',
            type: 'affiliated_college',
            short_name: 'DAASC',
          },
          settings: {
            bookmarkLimit: 25,
            showAnnouncements: true,
            showEmployeeCelebrations: true,
            showStudentCelebrations: true,
            showQuickLinks: true,
            celebrationLookaheadDays: 7,
          },
          announcements: [],
          bookmarks: [],
          bookmarkMeta: { count: 0, limit: 25, remaining: 25 },
          employeeCelebrations: { birthdays: [], workAnniversaries: [], recognitions: [], totalCount: 0 },
          studentCelebrations: { birthdays: [], recognitions: [], totalCount: 0 },
          quickLinks: [],
          notifications: { items: [], unreadCount: 0 },
          summary: {
            activeStudents: 10,
            totalStaff: 5,
            activeDepartments: 2,
            activePrograms: 2,
            pendingRecognitions: 0,
            currentAcademicYear: { id: '2', label: '2026-27' },
          },
        }),
      });
    });

    await page.goto('/workspace');
    await expect(page.locator('h1')).toContainText('My Workspace');
    await expect(page.getByRole('tab', { name: /Bookmarks \(0\/25\)/i })).toBeVisible();
  });

  test('3. Security Testing - My Workspace compliance view renders', async ({ page }) => {
    await page.route('**/api/v1/workspace/security-testing/faculty-compliance', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          institutionId: '1',
          timestamp: new Date().toISOString(),
          overallStatus: 'COMPLIANT',
          checks: [
            {
              id: 'platform_announcement_immutability',
              title: 'Platform Announcement Read-Only Enforcement',
              description:
                'Colleges and faculty can view clickable platform announcements but cannot create, modify, or delete them.',
              status: 'PASS',
              details: 'Verified: INSERT, UPDATE, and DELETE are revoked from app_tenant.',
            },
            {
              id: 'faculty_workspace_privilege_boundary',
              title: 'Faculty Privilege Boundary on Workspace Administration',
              description:
                'Faculty roles cannot change college bookmark limits or approve/delete recognition posts.',
              status: 'PASS',
              details: 'Verified: Faculty accounts hold zero admin or settings permissions.',
            },
          ],
          roleMatrix: [{ code: 'college_admin', name: 'College admin', workspace_permission_count: 20 }],
        }),
      });
    });

    await page.goto('/workspace/security-testing');
    await expect(page.locator('h1')).toContainText('My Workspace – Security & Compliance Testing');
    await expect(page.locator('text=COMPLIANT').first()).toBeVisible();
    await expect(
      page.locator('text=Platform Announcement Read-Only Enforcement').first()
    ).toBeVisible();
  });
});
