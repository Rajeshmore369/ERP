export type WebsiteWidgetKind =
  | 'grievance_portal'
  | 'lms_login'
  | 'alumni_portal'
  | 'news_events'
  | 'feedback_analysis'
  | 'online_courses'
  | 'faculty_profile'
  | 'committee_meetings'
  | 'caste_discrimination_portal'
  | 'library_opac'
  | 'online_admission'
  | 'enquiry_form'
  | 'results'
  | 'notices'
  | 'crm_web_widget'
  | 'placement_openings';

export interface WebsiteWidgetRecord {
  id: string;
  institution_id?: string;
  kind: WebsiteWidgetKind;
  title: string;
  public_token: string;
  config: Record<string, any>;
  is_active: boolean;
  public_url: string;
  api_feed_url: string;
  iframe_snippet: string;
  script_snippet: string;
}

export interface WebsiteAllowedOriginRecord {
  id: string;
  institution_id: string;
  integration: string;
  kind: 'domain' | 'ip';
  value: string;
}

export interface WebsiteIntegrationBlueprintStatus {
  kind: WebsiteWidgetKind;
  feature_point: string;
  default_title: string;
  description: string;
  default_config: Record<string, any>;
  provisioned: boolean;
  active: boolean;
  widget_id: string | null;
  public_token: string | null;
  public_url: string | null;
}

export interface WebsiteIntegrationOverviewResponse {
  kpis: {
    total_widgets: number;
    active_widgets: number;
    inactive_widgets: number;
    allowed_domains_count: number;
    allowed_ips_count: number;
    published_notices_count: number;
    approved_events_count: number;
    public_online_courses_count: number;
    public_committees_count: number;
    opac_titles_count: number;
    public_feedback_surveys_count: number;
    active_faculty_count: number;
  };
  integrationCatalog: WebsiteIntegrationBlueprintStatus[];
  templates: Array<{ id: string; name: string; orientation?: string; body_html?: string; is_default?: boolean }>;
  departments: Array<{ id: string; code: string; name: string }>;
}

export interface PublicWebsiteWidgetFeedResponse {
  widget: {
    id: string;
    kind: WebsiteWidgetKind;
    title: string;
    public_token: string;
    config: Record<string, any>;
  };
  institution: {
    code: string;
    name: string;
    short_name: string | null;
    institute_code: string | null;
    website: string | null;
  };
  published_only: boolean;
  generated_at_ist: string | null;
  data: Record<string, any>;
  security?: {
    matched_domain: string | null;
    matched_origin: string;
    frame_ancestors_csp: string;
  };
}
