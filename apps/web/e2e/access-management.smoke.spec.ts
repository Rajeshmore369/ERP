import { test, expect } from '@playwright/test';

test.describe('Access Management - Playwright Smoke Tests', () => {
  test('1. Autonomous College - Access Management main screen and tabs render', async ({ page }) => {
    await page.setExtraHTTPHeaders({
      'x-tenant-domain': 'demo-auto.localhost',
    });

    await page.route('**/api/v1/access-management/modules', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { code: 'institute_settings', name: 'Institute settings', suite: 'platform', enabled: true },
          { code: 'notice_board', name: 'Notice board', suite: 'platform', enabled: true },
        ]),
      });
    });

    await page.route('**/api/v1/access-management/users', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { id: '2', username: 'faculty1@demo_auto.edu', first_name: 'Faculty', last_name: 'Member 1' },
        ]),
      });
    });

    await page.route('**/api/v1/access-management/module-access*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          data: [
            {
              institution_id: '1',
              user_id: '2',
              module_code: 'notice_board',
              module_name: 'Notice board',
              username: 'faculty1@demo_auto.edu',
              user_full_name: 'Faculty Member 1',
              module_enabled: true,
              granted_at: new Date().toISOString(),
            },
          ],
          total: 1,
        }),
      });
    });

    await page.goto('/access-management');

    await expect(page.locator('h1')).toContainText('Access Management');
    await expect(page.getByRole('button', { name: 'Module Access', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Lock / Unlock Access', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Secret Key Generation', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Module & User Access Report', exact: true })).toBeVisible();
    await expect(page.locator('text=Faculty Member 1').first()).toBeVisible();
  });

  test('2. Affiliated College - Access Management screen renders', async ({ page }) => {
    await page.setExtraHTTPHeaders({
      'x-tenant-domain': 'demo-aff.localhost',
    });

    await page.route('**/api/v1/access-management/modules', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    });
    await page.route('**/api/v1/access-management/users', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    });
    await page.route('**/api/v1/access-management/module-access*', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [], total: 0 }) });
    });

    await page.goto('/access-management');
    await expect(page.locator('h1')).toContainText('Access Management');
  });

  test('3. Security Testing - Access Management compliance view renders', async ({ page }) => {
    await page.route('**/api/v1/access-management/security-testing/faculty-compliance', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          institutionId: '1',
          timestamp: new Date().toISOString(),
          overallStatus: 'COMPLIANT',
          checks: [
            {
              id: 'faculty_privilege_boundary',
              title: 'Faculty Privilege Boundary',
              description: 'Faculty roles cannot grant module access, lock users, or generate API secret keys.',
              status: 'PASS',
              details: 'Verified: Faculty accounts have zero write/admin permissions on access_management.',
            },
          ],
          roleMatrix: [{ code: 'college_admin', name: 'College admin', permission_count: 47 }],
        }),
      });
    });

    await page.goto('/access-management/security-testing');
    await expect(page.locator('h1')).toContainText('Access Management – Security & Compliance Testing');
    await expect(page.locator('text=COMPLIANT').first()).toBeVisible();
    await expect(page.locator('text=Faculty Privilege Boundary').first()).toBeVisible();
  });
});
