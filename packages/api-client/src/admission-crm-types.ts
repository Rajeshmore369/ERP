export type CrmLeadStage = 'lead' | 'qualified' | 'applied' | 'offered' | 'admitted' | 'dropped';
export type CrmLeadStatus = 'new' | 'contacted' | 'interested' | 'approved' | 'rejected' | 'registered' | 'lost';

export interface AdmissionCrmDashboardResponse {
  roleTier: 'admin' | 'team_lead' | 'counsellor';
  activeRoleView: 'admin' | 'team_lead' | 'counsellor';
  selectedAcademicYearIds: string[];
  kpis: {
    total_leads: number;
    verified_leads: number;
    verified_leads_pct: number;
    duplicate_leads: number;
    admitted_leads: number;
    offered_leads: number;
    applied_leads: number;
    qualified_leads: number;
    conversion_rate_pct: number;
    avg_lead_score: number;
    pending_raw_leads: number;
    total_raw_leads: number;
    active_publishers: number;
    active_consultancies: number;
    active_campaigns: number;
    total_campaign_budget: string;
    active_sequences: number;
    active_enrollments: number;
    active_assignment_rules: number;
    total_teams: number;
    total_team_members: number;
    total_activities: number;
    total_calls: number;
    active_workflows: number;
    open_queries: number;
    evaluation_rounds: number;
    active_widgets: number;
  };
  funnel: Array<{
    stage: string;
    label: string;
    colour: string;
    count: number;
    percentage: number;
  }>;
  sourceBreakdown: Array<{
    source: string;
    total: number;
    admitted: number;
    conversion_pct: number;
  }>;
  featureEnhancementSummary: Array<{
    key: string;
    title: string;
    status: string;
    metric: string;
  }>;
  interactiveDrilldown: CrmLeadItem[];
}

export interface CrmLeadItem {
  id: string;
  applicant_name: string;
  email?: string | null;
  phone?: string | null;
  country_code?: string | null;
  source?: string | null;
  status: CrmLeadStatus;
  stage: CrmLeadStage;
  score?: number | null;
  is_verified: boolean;
  program_id?: string | null;
  program_code?: string | null;
  program_name?: string | null;
  academic_year_id?: string | null;
  academic_year_label?: string | null;
  assigned_to?: string | null;
  counsellor_user_id?: string | null;
  counsellor_name?: string | null;
  publisher_id?: string | null;
  publisher_name?: string | null;
  campaign_id?: string | null;
  campaign_name?: string | null;
  lead_source_id?: string | null;
  lead_source_label?: string | null;
  duplicate_of_id?: string | null;
  duplicate_of_name?: string | null;
  student_id?: string | null;
  form_response_id?: string | null;
  activity_count?: number;
  followup_count?: number;
  next_followup_on_ist?: string | null;
  created_at_ist?: string | null;
}

export interface CrmRawLeadItem {
  id: string;
  applicant_name: string;
  source: string;
  publisher_id?: string | null;
  publisher_name?: string | null;
  phone?: string | null;
  email?: string | null;
  status: 'new' | 'duplicate' | 'converted' | 'discarded';
  duplicate_of_enquiry_id?: string | null;
  duplicate_enquiry_name?: string | null;
  converted_enquiry_id?: string | null;
  converted_enquiry_name?: string | null;
  import_job_id?: string | null;
  payload: Record<string, any>;
  received_at_ist?: string | null;
}

export interface CrmPublisherItem {
  id: string;
  name: string;
  kind: 'publisher' | 'consultancy' | 'agent' | 'ad_network';
  tracking_code?: string | null;
  cost_per_lead?: string | null;
  commission_pct?: string | null;
  is_active: boolean;
  total_leads: number;
  verified_leads: number;
  verified_leads_pct: number;
  duplicate_leads: number;
  admitted_leads: number;
  conversion_pct: number;
  estimated_cpl_spend: string;
  estimated_commission_payable: string;
  effective_cost_per_admission: string;
}

export interface CrmSequenceItem {
  id: string;
  name: string;
  trigger_stage: string;
  is_active: boolean;
  step_count: number;
  active_enrollments: number;
  total_enrollments: number;
  steps: Array<{
    id: string;
    sequence_id: string;
    seq: number;
    delay_hours: number;
    template_id: string;
    template_name?: string | null;
    template_channel?: string | null;
  }>;
}

export interface CrmCampaignItem {
  id: string;
  name: string;
  channel: string;
  academic_year_id?: string | null;
  academic_year_label?: string | null;
  publisher_name?: string | null;
  budget?: string | null;
  starts_on_ist?: string | null;
  ends_on_ist?: string | null;
  leads_count: number;
  admitted_count: number;
  effective_cpl: string;
  conversion_pct: number;
}

export interface CrmAssignmentRuleItem {
  id: string;
  name: string;
  lead_source_ids: string[];
  program_ids: string[];
  counsellor_user_ids: string[];
  strategy: 'round_robin' | 'load_balanced' | 'fixed';
  is_default: boolean;
  priority: number;
  is_active: boolean;
}

export interface CrmOfferItem {
  id: string;
  enquiry_id: string;
  applicant_name: string;
  program_id: string;
  program_code: string;
  program_name: string;
  status: 'issued' | 'accepted' | 'expired' | 'withdrawn';
  valid_until_ist?: string | null;
  issued_at_ist?: string | null;
  identity_verified_at_ist?: string | null;
  letter_file_id?: string | null;
  workflow_instance_id?: string | null;
  workflow_status?: string | null;
}

export interface CrmCallItem {
  id: string;
  enquiry_id?: string | null;
  applicant_name?: string | null;
  phone?: string | null;
  counsellor_user_id?: string | null;
  counsellor_name?: string | null;
  direction: 'inbound' | 'outbound';
  status: 'answered' | 'missed' | 'busy' | 'failed';
  duration_sec?: number | null;
  provider_call_id?: string | null;
  recording_url?: string | null;
  started_at_ist?: string | null;
}
