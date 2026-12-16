export interface SmsSenderIdItem {
  id: string;
  integration_account_id: string | null;
  sender_id: string;
  dlt_entity_id: string | null;
  status: 'pending' | 'approved' | 'rejected';
  account_provider?: string | null;
  template_count?: number;
}

export interface SmsMessageTemplateItem {
  id: string;
  channel: 'sms' | 'email' | 'whatsapp';
  name: string;
  body: string;
  dlt_template_id: string | null;
  is_approved: boolean;
  sender_id: string | null;
  sender_header?: string | null;
  sender_dlt_entity_id?: string | null;
  sender_status?: string | null;
}

export interface SmsDeliveryReportItem {
  id: string;
  template_id: string | null;
  template_name?: string | null;
  dlt_template_id?: string | null;
  channel: 'sms' | 'email' | 'whatsapp' | string;
  to_person_id: string | null;
  recipient_name?: string | null;
  to_address: string;
  body: string;
  status: 'queued' | 'sent' | 'delivered' | 'failed';
  provider_ref: string | null;
  credits_used: number | null;
  sent_at: string | null;
  sent_at_ist: string | null;
  account_id: string | null;
  provider_message_id: string | null;
  delivered_at: string | null;
  delivered_at_ist: string | null;
  error: string | null;
}

export interface SmsRegisteredUserItem {
  id: string;
  user_id: string | null;
  role_id: string | null;
  username?: string | null;
  user_name?: string | null;
  role_name?: string | null;
  channels: string[];
  daily_limit: number;
  can_view: boolean;
  can_add: boolean;
  granted_at_ist?: string | null;
}

export interface SmsPanelDashboardResponse {
  integrations: Array<{
    id: string;
    kind: 'sms' | 'email' | 'whatsapp';
    provider: string;
    public_config: Record<string, any>;
    secret_ref_masked: string;
    is_active: boolean;
    is_platform_default: boolean;
  }>;
  kpis: {
    total_senders: number;
    approved_senders: number;
    pending_senders: number;
    rejected_senders: number;
    total_templates: number;
    approved_sms_templates: number;
    email_templates: number;
    whatsapp_templates: number;
    total_messages: number;
    queued_messages: number;
    sent_messages: number;
    delivered_messages: number;
    failed_messages: number;
    delivery_rate_pct: number;
    total_credits_used: number;
    registered_users_count: number;
  };
  channelBreakdown: Array<{
    channel: string;
    total: number;
    delivered: number;
    failed: number;
    credits_used: number;
  }>;
  recentMessages: SmsDeliveryReportItem[];
}
