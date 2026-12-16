import { test, expect } from '@playwright/test';

function attachSmsPanelMocks(page: any, collegeLabel: string) {
  page.route('**/api/v1/me', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        userId: '1',
        displayName: `Dr. Communications Admin (${collegeLabel})`,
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
            suite: 'engagement',
            label: 'Student & Campus Life',
            modules: [{ code: 'sms_panel', name: 'SMS, email and WhatsApp', path: '/sms-panel' }],
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/sms-panel/dashboard', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        integrations: [
          {
            id: '1',
            kind: 'sms',
            provider: 'twilio',
            public_config: { dlt_region: 'IN' },
            secret_ref_masked: 'vault://camp•••',
            is_active: true,
          },
          {
            id: '2',
            kind: 'email',
            provider: 'resend',
            public_config: { from_domain: 'campus-erp.in' },
            secret_ref_masked: 'vault://camp•••',
            is_active: true,
          },
        ],
        kpis: {
          total_senders: 2,
          approved_senders: 1,
          pending_senders: 1,
          rejected_senders: 0,
          total_templates: 4,
          approved_sms_templates: 2,
          email_templates: 1,
          whatsapp_templates: 1,
          total_messages: 3,
          queued_messages: 0,
          sent_messages: 0,
          delivered_messages: 2,
          failed_messages: 1,
          delivery_rate_pct: 66.67,
          total_credits_used: 3,
          registered_users_count: 1,
        },
        channelBreakdown: [
          { channel: 'sms', total: 2, delivered: 1, failed: 1, credits_used: 2 },
          { channel: 'email', total: 1, delivered: 1, failed: 0, credits_used: 1 },
        ],
        recentMessages: [
          {
            id: '501',
            channel: 'sms',
            to_address: '+919845011101',
            body: `Fee installment due reminder (${collegeLabel})`,
            status: 'delivered',
            provider_ref: 'twilio',
            sent_at_ist: '12/12/2026, 18:00 IST',
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/sms-panel/users/options', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        users: [{ id: '2', full_name: `Prof. Priya (${collegeLabel})`, username: 'priya@demo.edu' }],
        roles: [{ id: '1', code: 'faculty', name: 'Faculty Member' }],
        departments: [{ id: '1', code: 'CSE', name: 'Computer Science' }],
        sections: [{ id: '1', name: 'Division A', program_code: 'BTECH-CSE' }],
      }),
    });
  });

  page.route('**/api/v1/sms-panel/users*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '11',
            user_id: '2',
            user_name: `Prof. Priya (${collegeLabel})`,
            username: 'priya@demo.edu',
            channels: ['sms', 'email', 'whatsapp'],
            daily_limit: 500,
            granted_at_ist: '12/12/2026',
          },
        ],
        total: 1,
      }),
    });
  });

  page.route('**/api/v1/sms-panel/senders*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '21',
            sender_id: 'CMPERP',
            dlt_entity_id: '1201159000008811223',
            account_provider: 'twilio',
            template_count: 2,
            status: 'approved',
          },
        ],
        total: 1,
      }),
    });
  });

  page.route('**/api/v1/sms-panel/templates*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '31',
            channel: 'sms',
            name: `Semester Fee Due Reminder (${collegeLabel})`,
            body: 'Dear {{student_name}}, your semester fee installment is due on {{due_date}}. - Campus ERP',
            dlt_template_id: '1207161000007744110',
            sender_id: '21',
            sender_header: 'CMPERP',
            is_approved: true,
          },
        ],
        total: 1,
      }),
    });
  });

  page.route('**/api/v1/sms-panel/delivery-reports*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '501',
            channel: 'sms',
            to_address: '+919845011101',
            body: `Dear Aarav, your semester fee installment is due on 31/12/2026 (${collegeLabel}).`,
            status: 'delivered',
            provider_ref: 'twilio',
            provider_message_id: 'SMseed0001',
            credits_used: 1,
            sent_at_ist: '12/12/2026, 18:00 IST',
            delivered_at_ist: '12/12/2026, 18:00 IST',
            error: null,
          },
        ],
        total: 1,
      }),
    });
  });

  page.route('**/api/v1/sms-panel/settings', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        integrations: [
          { id: '1', kind: 'sms', provider: 'twilio', is_active: true },
          { id: '2', kind: 'email', provider: 'resend', is_active: true },
        ],
        settings: {
          dlt_principal_entity_id: '1201159000008811223',
          daily_sms_cap: 15000,
          credit_low_threshold: 500,
          unicode_sms_enabled: true,
          enable_whatsapp_fallback: true,
          default_reply_to_email: 'admin@demo.campus-erp.in',
        },
        webhooks: {
          twilio_status_callback_path: '/api/v1/sms-panel/webhooks/twilio-status',
          resend_webhook_path: '/api/v1/sms-panel/webhooks/resend',
        },
      }),
    });
  });

  page.route('**/api/v1/sms-panel/print-templates', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [{ id: '1', kind: 'other', name: 'Official SMS Delivery Audit Register' }],
      }),
    });
  });
}

test.describe('Prompt 11: SMS, Email and WhatsApp (sms_panel) Smoke Tests', () => {
  test('1. Autonomous College — Opens SMS Dashboard, User Registration, Sender ID, SMS Templates, Send SMS, Delivery Reports & SMS Settings', async ({
    page,
  }) => {
    await page.context().addCookies([
      { name: 'campus_session', value: 'demo-auto-session', domain: 'localhost', path: '/' },
    ]);
    attachSmsPanelMocks(page, 'Autonomous');

    await page.goto('/sms-panel');
    await expect(page.locator('h1')).toContainText('SMS, email and WhatsApp');
    await expect(page.getByTestId('kpi-approved-senders')).toContainText('1');
    await expect(page.getByTestId('kpi-total-messages')).toContainText('3');

    await page.getByTestId('tab-users').click();
    await expect(page.getByTestId('registered-users-table')).toContainText('Prof. Priya (Autonomous)');

    await page.getByTestId('tab-senders').click();
    await expect(page.getByTestId('senders-table')).toContainText('CMPERP');
    await expect(page.getByTestId('senders-table')).toContainText('1201159000008811223');

    await page.getByTestId('tab-templates').click();
    await expect(page.getByTestId('templates-table')).toContainText('Semester Fee Due Reminder (Autonomous)');

    await page.getByTestId('tab-send').click();
    await expect(page.getByTestId('send-sms-panel')).toContainText('Twilio SMS (DLT Enforced)');

    await page.getByTestId('tab-reports').click();
    await expect(page.getByTestId('delivery-reports-table')).toContainText('SMseed0001');

    await page.getByTestId('tab-settings').click();
    await expect(page.getByTestId('sms-settings-panel')).toContainText(
      '/api/v1/sms-panel/webhooks/twilio-status'
    );
  });

  test('2. Affiliated College & 360px Responsive Mobile Check — Verifies all main SMS, Email and WhatsApp screens', async ({
    page,
  }) => {
    await page.context().addCookies([
      { name: 'campus_session', value: 'demo-aff-session', domain: 'localhost', path: '/' },
    ]);
    attachSmsPanelMocks(page, 'Affiliated');

    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto('/sms-panel');
    await expect(page.locator('h1')).toContainText('SMS, email and WhatsApp');

    await page.getByTestId('tab-users').click();
    await expect(page.getByTestId('registered-users-table')).toContainText('Prof. Priya (Affiliated)');

    await page.getByTestId('tab-templates').click();
    await expect(page.getByTestId('templates-table')).toContainText('Semester Fee Due Reminder (Affiliated)');

    await page.getByTestId('tab-reports').click();
    await expect(page.getByTestId('delivery-reports-table')).toContainText('+919845011101');
  });
});
