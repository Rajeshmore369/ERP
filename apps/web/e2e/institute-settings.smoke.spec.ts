import { test, expect } from '@playwright/test';

test.describe('Institute Settings - Playwright Smoke Tests', () => {
  test('1. Autonomous College - Settings Dashboard renders with summary header and all tabs', async ({
    page,
  }) => {
    // Set Host header for autonomous college
    await page.setExtraHTTPHeaders({
      Host: 'demo-auto.localhost',
      'x-tenant-domain': 'demo-auto.localhost',
    });

    // Mock API profile response for smoke test rendering
    await page.route('**/api/v1/institute-settings/summary-header', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          institute: {
            id: '1',
            code: 'demo_auto',
            name: 'Demo Autonomous Institute of Technology',
            type: 'autonomous_college',
            status: 'active',
            short_name: 'DAIT',
            institute_code: 'AISHE-C-10294',
          },
          counts: {
            activeDepartments: 2,
            inactiveDepartments: 1,
            totalDepartments: 3,
            activePrograms: 2,
            inactivePrograms: 1,
            totalPrograms: 3,
            totalBuildings: 3,
          },
          academicYear: {
            id: '1',
            label: '2026-27',
            starts_on: '2026-06-01',
            ends_on: '2027-05-31',
            active_term: 'Semester 1',
          },
          quickActions: [
            { label: 'Edit Profile', key: 'edit_profile', enabled: true },
            { label: 'Add Department', key: 'add_department', enabled: true },
            { label: 'Add Program', key: 'add_program', enabled: true },
            { label: 'Add Building', key: 'add_building', enabled: true },
            { label: 'Security & Compliance', key: 'security_testing', enabled: true },
          ],
        }),
      });
    });

    await page.route('**/api/v1/institute-settings/profile', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: '1',
          name: 'Demo Autonomous Institute of Technology',
          short_name: 'DAIT',
          institute_code: 'AISHE-C-10294',
          vision: 'To be a globally recognized center of academic excellence.',
          mission: 'Nurturing skilled professionals and ethical leaders.',
          phone: '+91 9876543210',
          email: 'admin@demo-auto.edu',
          website: 'https://demo-auto.edu',
          established_year: 1998,
          address: {
            line1: 'Campus Road, Knowledge Park',
            city: 'Bengaluru',
            state: 'Karnataka',
            pincode: '560001',
            country: 'India',
          },
          status: 'active',
          type: 'autonomous_college',
        }),
      });
    });

    await page.goto('/institute-settings');

    // Verify main page title and purpose
    await expect(page.locator('h1')).toContainText('Institute Settings');

    // Verify Summary Header elements
    await expect(page.locator('text=Demo Autonomous Institute of Technology').first()).toBeVisible();
    await expect(page.locator('text=AISHE-C-10294').first()).toBeVisible();
    await expect(page.locator('text=DAIT').first()).toBeVisible();

    // Verify Tabs
    await expect(page.locator('button:has-text("Institute Profile")')).toBeVisible();
    await expect(page.locator('button:has-text("Departments")')).toBeVisible();
    await expect(page.locator('button:has-text("Programs")')).toBeVisible();
    await expect(page.locator('button:has-text("Campus Buildings")')).toBeVisible();
    await expect(page.locator('button:has-text("Academic Years & Terms")')).toBeVisible();
    await expect(page.locator('button:has-text("Access Management (MBBS)")')).toBeVisible();
    await expect(page.locator('button:has-text("Letterhead & Report Headers")')).toBeVisible();
  });

  test('2. Affiliated College - Settings Dashboard renders college-specific details', async ({
    page,
  }) => {
    await page.setExtraHTTPHeaders({
      Host: 'demo-aff.localhost',
      'x-tenant-domain': 'demo-aff.localhost',
    });

    await page.route('**/api/v1/institute-settings/summary-header', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          institute: {
            id: '2',
            code: 'demo_aff',
            name: 'Demo Affiliated Arts & Science College',
            type: 'affiliated_college',
            status: 'active',
            short_name: 'DAASC',
            institute_code: 'AISHE-C-20481',
          },
          counts: {
            activeDepartments: 2,
            inactiveDepartments: 0,
            totalDepartments: 2,
            activePrograms: 2,
            inactivePrograms: 0,
            totalPrograms: 2,
            totalBuildings: 2,
          },
          quickActions: [],
        }),
      });
    });

    await page.route('**/api/v1/institute-settings/profile', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: '2',
          name: 'Demo Affiliated Arts & Science College',
          short_name: 'DAASC',
          institute_code: 'AISHE-C-20481',
          status: 'active',
          type: 'affiliated_college',
        }),
      });
    });

    await page.goto('/institute-settings');

    await expect(page.locator('h1')).toContainText('Institute Settings');
    await expect(page.locator('text=Demo Affiliated Arts & Science College').first()).toBeVisible();
    await expect(page.locator('text=AISHE-C-20481').first()).toBeVisible();
  });

  test('3. Security Testing Page - Renders compliance verdict and audit checks', async ({
    page,
  }) => {
    await page.route('**/api/v1/institute-settings/security-testing/faculty-compliance', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          institutionId: '1',
          timestamp: new Date().toISOString(),
          overallStatus: 'COMPLIANT',
          checks: [
            {
              id: 'faculty_role_privilege_separation',
              title: 'Faculty Privilege Separation',
              description: 'Faculty roles cannot modify college profile or institution configuration.',
              status: 'PASS',
              details: 'Verified: All faculty accounts are strictly isolated.',
            },
            {
              id: 'department_program_scope_isolation',
              title: 'Department & Program Scope Isolation (MBBS/Faculty)',
              description: 'Departmental faculty access is strictly bound to assigned departments/programs.',
              status: 'PASS',
              details: 'Active departmental scoped roles: 2 faculty assigned.',
            },
            {
              id: 'database_rls_tenancy_enforcement',
              title: 'Row-Level Security (RLS) College Isolation',
              description: 'Tenant tables are protected by PostgreSQL RLS with app.institution_id session variable.',
              status: 'PASS',
              details: 'Verified: Row-level security is active on all core tables.',
            },
          ],
        }),
      });
    });

    await page.goto('/institute-settings/security-testing');

    await expect(page.locator('h1')).toContainText('Security & Compliance Testing');
    await expect(page.locator('text=COMPLIANT').first()).toBeVisible();
    await expect(page.locator('text=Faculty Privilege Separation').first()).toBeVisible();
  });
});
