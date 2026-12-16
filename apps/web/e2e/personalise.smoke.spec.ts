import { test, expect } from '@playwright/test';

test.describe('Personalise - Playwright Smoke Tests', () => {
  test('1. Autonomous College - Personalise New User Profile Interface renders photo, contact, DOB, password & digital signature tabs', async ({
    page,
  }) => {
    await page.setExtraHTTPHeaders({
      'x-tenant-domain': 'demo-auto.localhost',
    });

    await page.route('**/api/v1/personalise/me', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          user: {
            id: '1',
            username: 'admin@demo-auto.edu',
            status: 'active',
            mfa_enabled: false,
          },
          person: {
            id: '1',
            first_name: 'Aarav',
            last_name: 'Sharma',
            gender: 'male',
            date_of_birth: '1978-08-15',
            dob_formatted: '15/08/1978',
            email: 'admin@demo-auto.edu',
            phone: '+91 9999900001',
            address: { line1: 'Knowledge Park', city: 'Bengaluru', state: 'Karnataka', pincode: '560001' },
            photo_file_id: '10',
            extra: {},
          },
          preferences: {
            user_id: '1',
            photo_file_id: '10',
            photo_file_name: 'principal_portrait.png',
            signature_file_id: '11',
            signature_file_name: 'principal_digital_signature.png',
            signature_storage_key: 'tenants/1/signatures/principal_sig.png',
            language: 'en',
            theme: 'system',
            notify_email: true,
            notify_push: true,
          },
          roleContext: {
            isStudent: false,
            isEmployee: true,
            employee_code: 'EMP-DEMO_AUTO-001',
            designation: 'Principal & Professor',
            department_name: 'Computer Science & Engineering',
            canSignOfficialDocuments: true,
          },
          completion: {
            percentage: 100,
            missingFields: [],
          },
        }),
      });
    });

    await page.route('**/api/v1/personalise/templates/signed-document*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          template: {
            id: '1',
            name: 'Signed Bonafide & Conduct Certificate',
            kind: 'certificate',
            body_html: '<div>{{signer_signature}}</div>',
          },
          issuedDate: '07/12/2026',
          signer: {
            name: 'Aarav Sharma',
            designation: 'Principal & Professor',
            signature_file_id: '11',
            signature_file_name: 'principal_digital_signature.png',
          },
          renderedHtml: '<div>[Digital Signature: principal_digital_signature.png (#11)]</div>',
        }),
      });
    });

    await page.goto('/personalise');

    await expect(page.locator('h1')).toContainText('Personalise');
    await expect(page.getByTestId('personalise-profile-hero')).toContainText('Aarav Sharma');
    await expect(page.getByTestId('personalise-profile-hero')).toContainText('Digital Signature Ready');
    await expect(page.getByTestId('personalise-contact-card')).toBeVisible();
    await expect(page.getByTestId('personalise-dob-card')).toBeVisible();

    // Switch to Change Password tab
    await page.getByRole('tab', { name: 'Change Password' }).click();
    await expect(page.getByTestId('personalise-password-card')).toContainText(
      'Update password & sign out other sessions'
    );

    // Switch to Digital Signature & Signed Documents tab
    await page.getByRole('tab', { name: 'Digital Signature & Signed Documents' }).click();
    await expect(page.getByTestId('personalise-signature-card')).toContainText(
      'principal_digital_signature.png'
    );
  });

  test('2. Affiliated College - Personalise screen renders cleanly', async ({ page }) => {
    await page.setExtraHTTPHeaders({
      'x-tenant-domain': 'demo-aff.localhost',
    });

    await page.route('**/api/v1/personalise/me', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          user: { id: '2', username: 'admin@demo-aff.edu', status: 'active', mfa_enabled: false },
          person: {
            id: '2',
            first_name: 'Priya',
            last_name: 'Patel',
            date_of_birth: '1982-04-12',
            dob_formatted: '12/04/1982',
            email: 'admin@demo-aff.edu',
            phone: '+91 9999900001',
            address: {},
            extra: {},
          },
          preferences: {
            user_id: '2',
            language: 'en',
            theme: 'light',
            notify_email: true,
            notify_push: true,
          },
          roleContext: {
            isStudent: false,
            isEmployee: true,
            designation: 'Principal & Professor',
            canSignOfficialDocuments: true,
          },
          completion: { percentage: 67, missingFields: ['Profile picture', 'Digital signature'] },
        }),
      });
    });

    await page.goto('/personalise');
    await expect(page.locator('h1')).toContainText('Personalise');
    await expect(page.getByTestId('personalise-profile-hero')).toContainText('Priya Patel');
    await expect(page.getByTestId('personalise-profile-hero')).toContainText('12/04/1982');
  });

  test('3. Security Testing - Personalise Student & Faculty compliance view renders', async ({
    page,
  }) => {
    await page.route('**/api/v1/personalise/security-testing/compliance', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          institutionId: '1',
          timestamp: new Date().toISOString(),
          overallStatus: 'COMPLIANT',
          checks: [
            {
              id: 'student_side_profile_and_signature_compliance',
              title: 'Student Side – Profile Isolation & Digital Signature Restriction',
              description:
                'Students cannot upload institutional digital signatures or sign official certificates.',
              status: 'PASS',
              details: 'Verified: Student accounts hold zero institutional signature files.',
            },
            {
              id: 'faculty_side_privilege_boundary',
              title: 'Faculty Side – Self-Service Privilege & Cross-User Isolation',
              description:
                'Faculty members cannot export or delete other users’ preferences.',
              status: 'PASS',
              details: 'Verified: Faculty accounts have zero configure or export permissions.',
            },
          ],
          roleMatrix: [{ code: 'college_admin', name: 'College admin', personalise_permission_count: 8 }],
        }),
      });
    });

    await page.goto('/personalise/security-testing');
    await expect(page.locator('h1')).toContainText(
      'Personalise – Student & Faculty Security & Compliance Testing'
    );
    await expect(page.locator('text=COMPLIANT').first()).toBeVisible();
    await expect(
      page.locator('text=Student Side – Profile Isolation & Digital Signature Restriction').first()
    ).toBeVisible();
    await expect(
      page.locator('text=Faculty Side – Self-Service Privilege & Cross-User Isolation').first()
    ).toBeVisible();
  });
});
