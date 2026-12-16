import { test, expect } from '@playwright/test';

function attachAdmissionCrmMocks(page: any, collegeLabel: string) {
  page.route('**/api/v1/me', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        userId: '1',
        displayName: `Admissions Dean (${collegeLabel})`,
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
            suite: 'administration',
            label: 'Administration & Finance',
            modules: [{ code: 'admission_crm', name: 'Admission CRM', path: '/admission-crm' }],
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/admission-crm/dashboard*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        roleTier: 'admin',
        activeRoleView: 'admin',
        selectedAcademicYearIds: ['1'],
        kpis: {
          total_leads: 48,
          verified_leads: 36,
          verified_leads_pct: 75,
          duplicate_leads: 4,
          admitted_leads: 14,
          offered_leads: 20,
          applied_leads: 28,
          qualified_leads: 34,
          conversion_rate_pct: 29.17,
          avg_lead_score: 86.4,
          pending_raw_leads: 6,
          total_raw_leads: 18,
          active_publishers: 2,
          active_consultancies: 1,
          active_campaigns: 2,
          total_campaign_budget: '365000.00',
          active_sequences: 1,
          active_enrollments: 12,
          active_assignment_rules: 2,
          total_teams: 1,
          total_team_members: 2,
          total_activities: 42,
          total_calls: 19,
          active_workflows: 1,
          open_queries: 2,
          evaluation_rounds: 2,
          active_widgets: 1,
        },
        funnel: [
          { stage: 'lead', label: 'New Lead', colour: '#1E3A5F', count: 14, percentage: 29.17 },
          { stage: 'qualified', label: 'Counselled & Qualified', colour: '#E3A21A', count: 12, percentage: 25 },
          { stage: 'offered', label: 'Admission Offered', colour: '#7C3AED', count: 8, percentage: 16.67 },
          { stage: 'admitted', label: 'Admitted & Enrolled', colour: '#1F7A4D', count: 14, percentage: 29.17 },
        ],
        sourceBreakdown: [
          { source: 'College Website Enquiry', total: 24, admitted: 9, conversion_pct: 37.5 },
          { source: 'State CET Counselling', total: 24, admitted: 5, conversion_pct: 20.83 },
        ],
        featureEnhancementSummary: [
          {
            key: 'dedup_alerts',
            title: 'Duplicate Lead Identification & Owner Alerts',
            status: 'active',
            metric: '4 duplicates linked',
          },
        ],
        interactiveDrilldown: [
          {
            id: '101',
            applicant_name: `Pranav Kulkarni (${collegeLabel})`,
            phone: '+919845770101',
            country_code: '+91',
            program_code: 'BTECH-CSE',
            stage: 'offered',
            counsellor_name: 'Dr. Neha Rao',
            duplicate_of_id: null,
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/admission-crm/filter-options*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        roleTier: 'admin',
        academicYears: [
          { id: '1', label: '2026-27', is_current: true },
          { id: '2', label: '2025-26', is_current: false },
        ],
        programs: [{ id: '1', code: 'BTECH-CSE', name: 'B.Tech Computer Science', level: 'ug' }],
        leadSources: [{ id: '1', code: 'website', label: 'College Website Enquiry' }],
        counsellors: [{ user_id: '2', employee_id: '2', full_name: 'Dr. Neha Rao' }],
        messageTemplates: [{ id: '1', channel: 'whatsapp', name: 'CRM Welcome Brochure' }],
      }),
    });
  });

  page.route('**/api/v1/admission-crm/leads*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        roleTier: 'admin',
        data: [
          {
            id: '101',
            applicant_name: `Pranav Kulkarni (${collegeLabel})`,
            country_code: '+91',
            phone: '+919845770101',
            email: 'pranav@example.in',
            program_code: 'BTECH-CSE',
            lead_source_label: 'College Website Enquiry',
            stage: 'offered',
            status: 'interested',
            score: 91,
            is_verified: true,
            counsellor_name: 'Dr. Neha Rao',
            duplicate_of_id: null,
            activity_count: 3,
            followup_count: 1,
            created_at_ist: '13/12/2026, 10:30',
          },
          {
            id: '102',
            applicant_name: `Pranav R. Kulkarni (${collegeLabel})`,
            country_code: '+91',
            phone: '+919845770101',
            email: 'pranav@example.in',
            program_code: 'BTECH-CSE',
            source: 'facebook_webhook',
            stage: 'lead',
            status: 'new',
            score: 72,
            is_verified: false,
            counsellor_name: 'Dr. Neha Rao',
            duplicate_of_id: '101',
            activity_count: 0,
            followup_count: 0,
            created_at_ist: '13/12/2026, 11:00',
          },
        ],
        total: 2,
      }),
    });
  });

  page.route('**/api/v1/admission-crm/raw-leads*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '501',
            applicant_name: `Devika Menon (${collegeLabel})`,
            source: 'facebook_webhook',
            phone: '+919845770199',
            email: 'devika@example.in',
            status: 'new',
            received_at_ist: '13/12/2026, 09:45',
          },
        ],
        importJobs: [],
        total: 1,
      }),
    });
  });

  page.route('**/api/v1/admission-crm/sequences*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            name: `UG Prospective Applicant Nurture Drip (${collegeLabel})`,
            trigger_stage: 'lead',
            is_active: true,
            active_enrollments: 8,
            steps: [{ id: '1', seq: 1, delay_hours: 2, template_name: 'CRM Welcome Brochure', template_channel: 'whatsapp' }],
          },
        ],
        enrollments: [],
      }),
    });
  });

  page.route('**/api/v1/admission-crm/publishers*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        overview: {
          publisher_count: 1,
          total_leads: 20,
          verified_leads: 16,
          verified_leads_pct: 80,
          admitted_leads: 6,
          overall_conversion_pct: 30,
        },
        data: [
          {
            id: '1',
            name: `HigherEd India Admissions Portal (${collegeLabel})`,
            kind: 'publisher',
            tracking_code: 'PUB-PORTAL-2026',
            total_leads: 20,
            verified_leads: 16,
            verified_leads_pct: 80,
            admitted_leads: 6,
            conversion_pct: 30,
            cost_per_lead: '120.00',
            estimated_cpl_spend: '2400.00',
            estimated_commission_payable: '0.00',
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/admission-crm/consultancies*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        overview: {},
        data: [
          {
            id: '2',
            name: `VidyaSetu Academic Consultancy (${collegeLabel})`,
            kind: 'consultancy',
            tracking_code: 'CONS-VIDYASETU-2026',
            total_leads: 12,
            verified_leads_pct: 91.67,
            admitted_leads: 4,
            commission_pct: '6.50',
            estimated_commission_payable: '22100.00',
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/admission-crm/applications*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '301',
            applicant_name: `Pranav Kulkarni (${collegeLabel})`,
            form_title: 'UG Multi-Programme Admission Form 2026-27',
            program_code: 'BTECH-CSE',
            selected_program_ids: ['1', '2'],
            evaluated_score: 90,
            status: 'Shortlisted',
            offer_status: 'issued',
          },
        ],
        total: 1,
      }),
    });
  });

  page.route('**/api/v1/admission-crm/communication-hub*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        integrations: [{ id: '1', kind: 'email', provider: 'resend', secret_ref: 'secret://resend', is_active: true }],
        templates: [],
        messages: [
          {
            id: '1',
            channel: 'email',
            to_address: 'pranav@example.in',
            provider_ref: 'resend',
            status: 'sent',
            sent_at_ist: '13/12/2026, 10:45',
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/admission-crm/campaigns*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            name: `UG Engineering CET Digital Outreach (${collegeLabel})`,
            channel: 'social',
            budget: '225000.00',
            leads_count: 30,
            admitted_count: 9,
            effective_cpl: '7500.00',
            conversion_pct: 30,
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/admission-crm/calls*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        kpis: {
          total_calls: 19,
          answered_calls: 15,
          missed_calls: 4,
          inbound_calls: 7,
          outbound_calls: 12,
          avg_duration_sec: 215,
        },
        counsellorMetrics: [],
        data: [
          {
            id: '1',
            applicant_name: `Pranav Kulkarni (${collegeLabel})`,
            counsellor_name: 'Dr. Neha Rao',
            direction: 'outbound',
            status: 'answered',
            duration_sec: 240,
            started_at_ist: '13/12/2026, 10:15',
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/admission-crm/workflows*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            name: `Auto-Schedule 24h Welcome Call (${collegeLabel})`,
            trigger: 'lead_created',
            is_active: true,
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/admission-crm/queries*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            applicant_name: `Pranav Kulkarni (${collegeLabel})`,
            question: 'Can tuition fee be paid semester-wise?',
            answer: 'Yes, semester-wise payment is supported.',
            status: 'answered',
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/admission-crm/student-crm*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            enquiry_id: '103',
            applicant_name: `Shreya Deshpande (${collegeLabel})`,
            program_code: 'BTECH-CSE',
            stage: 'admitted',
            student_id: '55',
            admission_no: 'ADM-2026-0055',
            student_status: 'active',
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/admission-crm/fees-manager*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        kpis: {
          invoice_count: 10,
          total_invoiced: '850000.00',
          gross_collected: '620000.00',
          payment_count: 8,
          total_balance: '230000.00',
          pending_challans: 2,
          online_gateway_collected: '420000.00',
          paid_gateway_orders: 6,
          total_gateway_orders: 7,
        },
        invoices: [
          {
            id: '1',
            invoice_no: 'CHL-2026-0101',
            student_name: `Shreya Deshpande (${collegeLabel})`,
            total: '95000.00',
            balance: '25000.00',
            status: 'partially_paid',
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/admission-crm/reports*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        definitions: [
          {
            id: '1',
            code: 'crm_publisher_conversion_audit',
            name: `Publisher & Funnel Conversion Audit (${collegeLabel})`,
            definition: { data_source: 'publishers' },
          },
        ],
        runs: [],
      }),
    });
  });

  page.route('**/api/v1/admission-crm/offers*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            applicant_name: `Pranav Kulkarni (${collegeLabel})`,
            program_code: 'BTECH-CSE',
            identity_verified_at_ist: '13/12/2026, 11:20',
            valid_until_ist: '28/12/2026',
            status: 'issued',
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/admission-crm/evaluations*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        rounds: [{ id: '1', seq: 1, name: 'Entrance Aptitude Assessment', max_score: 100, weightage: 60 }],
        scores: [
          {
            round_id: '1',
            form_response_id: '301',
            applicant_name: `Pranav Kulkarni (${collegeLabel})`,
            round_seq: 1,
            round_name: 'Entrance Aptitude Assessment',
            score: 88,
            max_score: 100,
            weightage: 60,
            result: 'pass',
            aggregate_evaluated_score: 89.6,
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/admission-crm/settings/whatsapp*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        accounts: [{ id: '1', provider: 'whatsapp_business', secret_ref: 'secret://wa/prod' }],
        settings: { auto_welcome_on_new_lead: true, send_offer_letter_alert: true },
        analytics: {
          total_messages: 34,
          delivery_rate_pct: 97.06,
          crm_whatsapp_activities: 21,
          credits_used: 34,
        },
        templates: [],
      }),
    });
  });

  page.route('**/api/v1/admission-crm/settings', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        settings: {
          default_country_code: '+91',
          allow_multiple_programs_in_application: true,
          duplicate_owner_in_app_alert: true,
        },
        assignmentRules: [
          {
            id: '1',
            name: `B.Tech Priority Round-Robin (${collegeLabel})`,
            priority: 10,
            strategy: 'round_robin',
            is_default: false,
            lead_source_ids: ['1'],
            program_ids: ['1'],
            counsellor_user_ids: ['2'],
          },
          {
            id: '2',
            name: 'Default Campus Fallback Rule',
            priority: 100,
            strategy: 'load_balanced',
            is_default: true,
            lead_source_ids: [],
            program_ids: [],
            counsellor_user_ids: ['2'],
          },
        ],
        leadSources: [{ id: '1', label: 'College Website Enquiry' }],
        funnelStages: [],
        widgets: [
          {
            id: '1',
            title: `Homepage Admission Counselling Widget (${collegeLabel})`,
            public_token: 'crmw_demo_2026',
            is_active: true,
            embed_snippet: '<iframe src="http://localhost:3000/public/crm-widget/crmw_demo_2026"></iframe>',
          },
        ],
        rbacGrants: [],
      }),
    });
  });

  page.route('**/api/v1/admission-crm/team-lead-dashboard*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        roleTier: 'admin',
        teams: [{ id: '1', name: 'UG Engineering Counselling Pod' }],
        counsellorMonitoring: [
          {
            user_id: '2',
            counsellor_name: `Dr. Neha Rao (${collegeLabel})`,
            assigned_leads: 24,
            qualified_leads: 16,
            offered_leads: 10,
            admitted_leads: 8,
            call_activities: 19,
            whatsapp_activities: 14,
            total_activities: 42,
            conversion_pct: 33.33,
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/admission-crm/print-templates*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            id: '1',
            kind: 'admission_letter',
            name: 'Official Provisional Admission Offer Letter',
            body_html: '<div>Offer Letter</div>',
          },
        ],
      }),
    });
  });

  page.route('**/api/v1/admission-crm/public/widgets/crmw_demo_2026', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        widget: {
          id: '1',
          title: `Homepage Admission Counselling Widget (${collegeLabel})`,
          config: { button_label: 'Request Counselling Callback' },
        },
        institution: { name: `Demo ${collegeLabel} College` },
        programs: [{ id: '1', code: 'BTECH-CSE', name: 'B.Tech Computer Science' }],
      }),
    });
  });
}

const ALL_20_TABS: Array<{ tabName: string; testId: string; expectedText: string }> = [
  { tabName: 'Dashboard', testId: 'crm-dashboard-panel', expectedText: 'Multi-select academic year filter' },
  { tabName: 'Leads', testId: 'crm-leads-panel', expectedText: 'Duplicate lead notification' },
  { tabName: 'Raw Leads', testId: 'crm-raw-leads-panel', expectedText: 'Facebook Lead Auto-Sync via Webhook' },
  { tabName: 'Drip Lead Marketing', testId: 'crm-drip-panel', expectedText: 'Create automated drip sequence' },
  { tabName: 'Publishers', testId: 'crm-publishers-panel', expectedText: 'Verified leads percentage' },
  { tabName: 'Applications', testId: 'crm-applications-panel', expectedText: 'Capture CRM application' },
  { tabName: 'Communication Hub', testId: 'crm-comm-hub-panel', expectedText: 'Connected messaging providers' },
  { tabName: 'Ad Campaigns', testId: 'crm-campaigns-panel', expectedText: 'Effective CPL' },
  { tabName: 'IVR Dashboard', testId: 'crm-ivr-panel', expectedText: 'IVR Calling — Admission CRM Mobile App' },
  { tabName: 'Workflow', testId: 'crm-workflow-panel', expectedText: 'Workflow automation name' },
  { tabName: 'Query Manager', testId: 'crm-queries-panel', expectedText: 'Can tuition fee be paid semester-wise?' },
  { tabName: 'Student CRM', testId: 'crm-student-crm-panel', expectedText: 'ADM-2026-0055' },
  { tabName: 'Fees Manager', testId: 'crm-fees-manager-panel', expectedText: 'Verify challan' },
  { tabName: 'Report Builder', testId: 'crm-report-builder-panel', expectedText: 'Save report definition' },
  { tabName: 'Post Application', testId: 'crm-post-application-panel', expectedText: 'Issue admission offer' },
  { tabName: 'Evaluation', testId: 'crm-evaluation-panel', expectedText: 'Multi-Round Applicant Evaluation' },
  { tabName: 'Settings', testId: 'crm-settings-panel', expectedText: '1. Website Integration (Web Widget)' },
  {
    tabName: 'Settings - WhatsApp Integration',
    testId: 'crm-whatsapp-settings-panel',
    expectedText: 'WhatsApp Business Integration & Automation',
  },
  {
    tabName: 'Team Lead Dashboard',
    testId: 'crm-team-lead-panel',
    expectedText: 'Counsellor-wise lead & activity monitoring',
  },
  { tabName: 'Consultancy', testId: 'crm-consultancy-panel', expectedText: 'Print commission statement PDF' },
];

test.describe('Prompt 14: Admission CRM Playwright Smoke Suite', () => {
  test('1. Autonomous College — Opens all 20 Admission CRM screens and public Web Widget', async ({ page }) => {
    await page.context().addCookies([
      { name: 'campus_session', value: 'demo-auto-session', domain: 'localhost', path: '/' },
    ]);
    attachAdmissionCrmMocks(page, 'Autonomous');

    await page.goto('/admission-crm');
    await expect(page.locator('h1')).toContainText('Admission CRM');

    for (const item of ALL_20_TABS) {
      await page.getByRole('tab', { name: item.tabName, exact: true }).click();
      await expect(page.getByTestId(item.testId)).toBeVisible();
      await expect(page.getByTestId(item.testId)).toContainText(item.expectedText);
    }

    // Verify public embeddable Website Integration CRM Web Widget page
    await page.goto('/public/crm-widget/crmw_demo_2026');
    await expect(page.locator('h1')).toContainText('Homepage Admission Counselling Widget (Autonomous)');
    await expect(page.getByRole('button', { name: 'Request Counselling Callback' })).toBeVisible();
  });

  test('2. Affiliated College & 360px Mobile Viewport — Opens Admission CRM main screens cleanly', async ({ page }) => {
    await page.context().addCookies([
      { name: 'campus_session', value: 'demo-aff-session', domain: 'localhost', path: '/' },
    ]);
    attachAdmissionCrmMocks(page, 'Affiliated');

    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto('/admission-crm');
    await expect(page.locator('h1')).toContainText('Admission CRM');
    await expect(page.getByText('Pranav Kulkarni (Affiliated)').first()).toBeVisible();

    for (const item of ALL_20_TABS) {
      await page.getByRole('tab', { name: item.tabName, exact: true }).click();
      await expect(page.getByTestId(item.testId)).toBeVisible();
    }
  });
});
