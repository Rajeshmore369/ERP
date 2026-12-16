export interface SupportTicketItem {
  id: string;
  raised_by: string;
  module: string | null;
  module_name: string;
  subject: string;
  body: string;
  kind: 'issue' | 'question' | 'enhancement' | null;
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  coordinator_id: string | null;
  coordinator_name?: string;
  coordinator_employee_code?: string;
  raised_by_name?: string;
  created_at: string;
  created_at_ist: string | null;
  created_datetime_ist?: string | null;
  resolved_at: string | null;
  resolved_at_ist: string | null;
  resolved_datetime_ist?: string | null;
  turnaround_hours?: number | null;
}

export interface ModuleTrainingSessionItem {
  id: string;
  module_code: string;
  module_name: string;
  scheduled_at: string;
  scheduled_at_ist: string | null;
  scheduled_datetime_ist: string | null;
  mode: string;
  meeting_link: string | null;
  attendee_user_ids: string[] | null;
  attendee_count: number;
  status: 'scheduled' | 'done' | 'cancelled';
  requested_by: string | null;
  requested_by_name?: string;
}

export interface HelpdeskCoordinatorItem {
  employee_id: string;
  employee_code: string;
  employee_name: string;
  designation?: string | null;
  department_name?: string | null;
  email?: string | null;
  phone?: string | null;
  user_id?: string | null;
  modules: string[];
  open_tickets?: number;
  total_tickets?: number;
}

export interface ReferralItem {
  id: string;
  referrer_user_id: string;
  referrer_name?: string;
  referred_name: string;
  contact_name: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  status: 'submitted' | 'contacted' | 'converted' | 'rejected';
  reward_points: number;
  created_at: string;
  created_at_ist: string | null;
}

export interface LibraryAutoScanOutSetting {
  enabled: boolean;
  scan_out_time: string;
  grace_minutes: number;
  notify_members: boolean;
  weekend_scan_out_time: string;
  updated_at_ist?: string | null;
}

export interface HelpDeskDashboardResponse {
  moduleOverview: {
    enabledModulesCount: number;
    enabledModules: Array<{ code: string; name: string; suite: string; is_core: boolean }>;
    myCoordinatorProfile: {
      isCoordinator: boolean;
      employeeId: string | null;
      employeeCode: string | null;
      modules: string[];
    };
    libraryAutoScanOut: LibraryAutoScanOutSetting;
  };
  kpis: {
    total_tickets: number;
    open_tickets: number;
    in_progress_tickets: number;
    resolved_tickets: number;
    closed_tickets: number;
    my_raised_tickets: number;
    total_trainings: number;
    scheduled_trainings: number;
    completed_trainings: number;
    cancelled_trainings: number;
    coordinators_count: number;
    covered_modules_count: number;
    total_referrals: number;
    converted_referrals: number;
    total_reward_points: number;
  };
  ticketsByKind: Array<{ kind: string; count: number }>;
  ticketsByStatus: Array<{ status: string; count: number }>;
  moduleBreakdown: Array<{
    module_code: string;
    module_name: string;
    suite: string;
    ticket_count: number;
    open_ticket_count: number;
    training_count: number;
    has_coordinator: boolean;
  }>;
  recentUpdates: Array<{
    item_type: 'ticket' | 'demo';
    id: string;
    module_code: string;
    module_name: string;
    title: string;
    subtitle: string;
    status: string;
    timestamp: string;
    timestamp_ist: string | null;
  }>;
}
