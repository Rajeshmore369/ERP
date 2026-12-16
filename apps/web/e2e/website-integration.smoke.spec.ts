import { test, expect } from '@playwright/test';

const STANDARD_10_PORTALS = [
  {
    kind: 'grievance_portal',
    feature_point: 'Grievance Redressal Portal Integration with Institute Website',
    default_title: 'Online Grievance Redressal Portal',
    description: 'Public stakeholder grievance submission and ticket status tracker.',
  },
  {
    kind: 'lms_login',
    feature_point: 'Institute Learning Management System Login',
    default_title: 'Institute Learning Management System (LMS) Login',
    description: 'Embeddable Campus ERP LMS sign-in launcher.',
  },
  {
    kind: 'alumni_portal',
    feature_point: 'Alumni Portal Integration with Institute Website',
    default_title: 'Official Alumni Network & Mentorship Portal',
    description: 'Public alumni mentorship directory and homecoming events.',
  },
  {
    kind: 'news_events',
    feature_point: 'Latest News & Events of Institute',
    default_title: 'Latest Campus News, Notices & Events',
    description: 'Live ticker and calendar feed of published public notices and events.',
  },
  {
    kind: 'feedback_analysis',
    feature_point: 'Teaching Learning Feedback and Analysis',
    default_title: 'Teaching-Learning Feedback & Stakeholder Analysis',
    description: 'NAAC/IQAC public summary of stakeholder feedback surveys.',
  },
  {
    kind: 'online_courses',
    feature_point: 'Institute Online Courses',
    default_title: 'Institute Public Online & Certificate Courses',
    description: 'Catalog of published public and global self-enrol online courses.',
  },
  {
    kind: 'faculty_profile',
    feature_point: 'Latest Faculty Profile',
    default_title: 'Department-Wise Faculty Directory & Research Profiles',
    description: 'Public academic directory of active teaching faculty and approved research.',
  },
  {
    kind: 'committee_meetings',
    feature_point: 'Committee & Meetings Management Integration with Institute Website',
    default_title: 'Statutory Committees & Published Meeting Schedules',
    description: 'Public statutory and academic committees with member roles and schedules.',
  },
  {
    kind: 'caste_discrimination_portal',
    feature_point: 'Caste Based Discrimination Portal Integration with Institute Website',
    default_title: 'SC/ST/OBC Caste-Based Discrimination Redressal Portal',
    description: 'UGC-mandated Equal Opportunity online complaint filing and tracking portal.',
  },
  {
    kind: 'library_opac',
    feature_point: 'Library OPAC (Open Public Access Catalog) Integration with Institute Website',
    default_title: 'Central Library OPAC — Online Public Access Catalog',
    description: 'Searchable public bibliographic catalog with real-time shelf availability.',
  },
];

function attachWebsiteIntegrationMocks(page: any, collegeLabel: string) {
  const tag = collegeLabel === 'Autonomous' ? 'DAIT' : 'DAASC';
  const slug = collegeLabel === 'Autonomous' ? 'demo_auto' : 'demo_aff';
  const siteDomain = collegeLabel === 'Autonomous' ? 'www.dait.edu.in' : 'www.daasc.edu.in';

  page.route('**/api/v1/me', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        userId: '1',
        displayName: `Campus Webmaster (${collegeLabel})`,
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
            modules: [{ code: 'website_integration', name: 'Website integration', path: '/website-integration' }],
          },
        ],
      }),
    });
  });

  const widgets = STANDARD_10_PORTALS.map((p, idx) => {
    const token = `ww_${slug}_${p.kind}`;
    return {
      id: String(idx + 1),
      kind: p.kind,
      title: `${tag} ${p.default_title}`,
      public_token: token,
      config: { theme_color: '#1E3A5F', max_items: 12, allow_anonymous: true },
      is_active: true,
      public_url: `http://localhost:3000/public/widgets/${token}`,
      api_feed_url: `http://localhost:3000/api/v1/website-integration/public/widgets/${token}`,
      iframe_snippet: `<iframe src="http://localhost:3000/public/widgets/${token}" width="100%" height="560"></iframe>`,
      script_snippet: `<div data-campus-widget="${token}"></div>`,
    };
  });

  page.route('**/api/v1/website-integration/overview*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        kpis: {
          total_widgets: 10,
          active_widgets: 10,
          inactive_widgets: 0,
          allowed_domains_count: 3,
          allowed_ips_count: 0,
          published_notices_count: 4,
          approved_events_count: 2,
          public_online_courses_count: 2,
          public_committees_count: 2,
          opac_titles_count: 18,
          public_feedback_surveys_count: 1,
          active_faculty_count: 12,
        },
        integrationCatalog: STANDARD_10_PORTALS.map((p, idx) => ({
          ...p,
          provisioned: true,
          active: true,
          widget_id: String(idx + 1),
          public_token: `ww_${slug}_${p.kind}`,
          public_url: `http://localhost:3000/public/widgets/ww_${slug}_${p.kind}`,
        })),
        templates: [
          {
            id: '1',
            name: 'Official Website Integration & Embed Snippets Guide',
            orientation: 'portrait',
            body_html: '<div>{{allowed_domains_html}}{{widgets_table_html}}</div>',
            is_default: true,
          },
        ],
        departments: [{ id: '1', code: 'CSE', name: 'Computer Science & Engineering' }],
      }),
    });
  });

  page.route('**/api/v1/website-integration/widgets/*/preview*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        widget: widgets[3],
        institution: { code: slug, name: `${tag} Campus ERP Demo College`, institute_code: `AISHE-${tag}` },
        published_only: true,
        generated_at_ist: '13/08/2026, 10:00:00',
        data: {
          notices: [
            {
              id: '1',
              category: 'Academic',
              title: `${tag} Convocation & Annual Research Exhibition 2026`,
              body: 'Open invitation to students, parents, and alumni.',
              published_on_ist: '12/08/2026',
            },
          ],
          events: [
            {
              id: '1',
              category: 'Symposium',
              title: `${tag} National Innovation Conclave`,
              venue: 'Main Auditorium',
              department_name: 'Computer Science & Engineering',
              starts_at_ist: '20/08/2026, 09:30:00',
            },
          ],
        },
      }),
    });
  });

  page.route('**/api/v1/website-integration/widgets*', async (route: any) => {
    if (route.request().url().includes('/preview')) {
      return route.fallback();
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ data: widgets, total: widgets.length }),
    });
  });

  page.route('**/api/v1/website-integration/allowed-origins*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          { id: '1', institution_id: '1', integration: 'website_widget', kind: 'domain', value: siteDomain },
          { id: '2', institution_id: '1', integration: 'website_widget', kind: 'domain', value: `*.${siteDomain.replace(/^www\./, '')}` },
          { id: '3', institution_id: '1', integration: 'website_widget', kind: 'domain', value: 'localhost' },
        ],
        total: 3,
      }),
    });
  });

  page.route('**/api/v1/website-integration/public/widgets/*', async (route: any) => {
    const url = route.request().url();
    if (url.includes('ww_blocked_domain')) {
      return route.fulfill({
        status: 403,
        contentType: 'application/json',
        body: JSON.stringify({
          title: 'Widget Domain Not Allowed',
          code: 'WIDGET_DOMAIN_NOT_ALLOWED',
          message: "Domain 'untrusted.example.org' is not in this college's allowed website domains.",
        }),
      });
    }

    if (url.includes('library_opac')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          widget: {
            id: '10',
            kind: 'library_opac',
            title: `${tag} Central Library OPAC Catalog`,
            public_token: `ww_${slug}_library_opac`,
            config: { theme_color: '#23362F' },
          },
          institution: { code: slug, name: `${tag} Campus ERP College`, institute_code: `AISHE-${tag}` },
          published_only: true,
          data: {
            catalog: [
              {
                id: '1',
                title: 'Designing Data-Intensive Campus Systems',
                authors: 'R. Subramanian',
                isbn: '978-81-904500-1-8',
                publisher: 'Academic Press India',
                medium: 'book',
                shelves: ['Stack-A2-R4'],
                available_copies: 2,
                total_copies: 3,
              },
            ],
          },
        }),
      });
    }

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        widget: {
          id: '1',
          kind: 'grievance_portal',
          title: `${tag} Online Grievance Redressal Portal`,
          public_token: `ww_${slug}_grievance_portal`,
          config: { theme_color: '#1E3A5F', allow_anonymous: true },
        },
        institution: { code: slug, name: `${tag} Campus ERP College`, institute_code: `AISHE-${tag}` },
        published_only: true,
        data: {
          allow_anonymous: true,
          helpline_notice: 'Complaints are routed directly to the statutory redressal committee.',
          categories: [{ code: 'academic', label: 'Academic & Examination' }],
          public_redressal_committees: [{ id: '1', name: 'Statutory Grievance Redressal Cell' }],
          public_statistics: { resolved_grievances_count: 14 },
        },
      }),
    });
  });
}

test.describe('Prompt 17: Website Integration Playwright Smoke Suite', () => {
  test('1. Autonomous College — Opens Integration Links (all 11 feature points), Allowed Domains, Live Preview, and Public OPAC / Domain-Blocked Embeds', async ({
    page,
  }) => {
    await page.context().addCookies([
      { name: 'campus_session', value: 'demo-auto-session', domain: 'localhost', path: '/' },
    ]);
    attachWebsiteIntegrationMocks(page, 'Autonomous');

    await page.goto('/website-integration');
    await expect(page.locator('h1')).toContainText('Website integration');
    await expect(page.getByTestId('website-integration-links-panel')).toBeVisible();
    await expect(page.getByText('Website Integration Overview')).toBeVisible();

    // Verify every single one of the 10 standard campus website portals is visible on Integration Links
    for (const p of STANDARD_10_PORTALS) {
      await expect(page.getByText(p.feature_point).first()).toBeVisible();
    }

    const nav = page.getByLabel('Website integration sections');
    await nav.getByRole('button', { name: 'Allowed Website Domains & IPs' }).click();
    await expect(page.getByTestId('website-allowed-origins-panel')).toBeVisible();
    await expect(page.getByText('www.dait.edu.in')).toBeVisible();

    await nav.getByRole('button', { name: 'Live Widget Preview & Print Template' }).click();
    await expect(page.getByTestId('website-preview-template-panel')).toBeVisible();
    await expect(page.getByText('DAIT Convocation & Annual Research Exhibition 2026')).toBeVisible();

    // Open Public Library OPAC embed widget on allowed domain
    await page.goto('/public/widgets/ww_demo_auto_library_opac');
    await expect(page.getByTestId('widget-renderer-library_opac')).toBeVisible();
    await expect(page.getByText('Designing Data-Intensive Campus Systems')).toBeVisible();

    // Open Public Widget from unwhitelisted domain -> renders clean WIDGET_DOMAIN_NOT_ALLOWED block
    await page.goto('/public/widgets/ww_blocked_domain');
    await expect(page.getByTestId('public-widget-blocked')).toBeVisible();
    await expect(page.getByText('WIDGET_DOMAIN_NOT_ALLOWED')).toBeVisible();
  });

  test('2. Affiliated College & 360px Mobile Viewport — Opens Website Integration Admin and Public Grievance Widget cleanly', async ({
    page,
  }) => {
    await page.context().addCookies([
      { name: 'campus_session', value: 'demo-aff-session', domain: 'localhost', path: '/' },
    ]);
    attachWebsiteIntegrationMocks(page, 'Affiliated');

    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/website-integration');
    await expect(page.locator('h1')).toContainText('Website integration');
    await expect(page.getByTestId('website-integration-links-panel')).toBeVisible();

    await page.goto('/public/widgets/ww_demo_aff_grievance_portal');
    await expect(page.getByTestId('widget-renderer-grievance_portal')).toBeVisible();
    await expect(page.getByText('DAASC Online Grievance Redressal Portal')).toBeVisible();
  });
});
