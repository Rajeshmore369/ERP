export type NoticeStatus = 'published' | 'pending_approval' | 'declined' | 'draft';

export interface NoticeAudienceConfig {
  all?: boolean;
  select_all_departments?: boolean;
  select_all_programs?: boolean;
  department_ids?: number[];
  program_ids?: number[];
  section_ids?: number[];
  subgroup_ids?: number[];
  role_ids?: number[];
  role_codes?: string[];
  hostel_ids?: number[];
  route_ids?: number[];
  user_ids?: number[];
  include_parents?: boolean;
}

export interface NoticeCategoryItem {
  id: string;
  list_code: 'notice_category';
  code?: string | null;
  label: string;
  sort_order: number;
  is_active: boolean;
  requires_approval: boolean;
  color?: string;
  description?: string;
  notice_count?: number;
  grant_count?: number;
}

export interface NoticeItem {
  id: string;
  category?: string | null;
  category_id?: string | null;
  category_label: string;
  category_requires_approval?: boolean;
  category_color?: string;
  title: string;
  body?: string | null;
  file_ids?: string[] | null;
  audience: NoticeAudienceConfig;
  published_at?: string | null;
  published_at_ist?: string | null;
  expires_at?: string | null;
  expires_at_ist?: string | null;
  posted_by?: string | null;
  posted_by_name?: string | null;
  status: NoticeStatus;
  recipient_count: number;
  read_count: number;
  read_percentage: number;
  is_read_by_me?: boolean;
  my_read_at_ist?: string | null;
}

export interface NoticeBoardOverviewResponse {
  metrics: {
    total_notices: number;
    published_notices: number;
    pending_approval_notices: number;
    declined_notices: number;
    active_live_notices: number;
    my_posted_notices: number;
    total_recipient_deliveries: number;
    total_reads: number;
    overall_read_rate_pct: number;
  };
  categoryBreakdown: Array<{
    category_label: string;
    notice_count: number;
    published_count: number;
    pending_count: number;
  }>;
  grantedCategories: NoticeCategoryItem[];
  capabilities: {
    isAdmin: boolean;
    canPostInCount: number;
    canApproveNotices: boolean;
  };
}

export interface NoticeAnalyticsResponse {
  notice: {
    id: string;
    title: string;
    category_label: string;
    status: NoticeStatus;
    published_at_ist?: string | null;
  };
  summary: {
    totalRecipients: number;
    readCount: number;
    unreadCount: number;
    readPercentage: number;
  };
  breakdownBySource: Array<{ source: string; total: number; read: number; readPercentage: number }>;
  breakdownByRole: Array<{ role: string; total: number; read: number; readPercentage: number }>;
  recipients: Array<{
    id: string;
    notice_id: string;
    user_id: string;
    full_name: string;
    username: string;
    recipient_role: string;
    scope: Record<string, any>;
    is_read: boolean;
    read_at_ist?: string | null;
  }>;
}
