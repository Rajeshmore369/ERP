import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateSmsSenderIdDto {
  @ApiProperty({ example: 'CMPERP', description: '6-character TRAI DLT header / Sender ID' })
  sender_id!: string;

  @ApiPropertyOptional({ example: '1201159000001234567' })
  dlt_entity_id?: string;

  @ApiPropertyOptional({ description: 'Optional integration_account ID for Twilio SMS' })
  integration_account_id?: string | number;

  @ApiPropertyOptional({ enum: ['pending', 'approved', 'rejected'], default: 'pending' })
  status?: 'pending' | 'approved' | 'rejected';
}

export class UpdateSmsSenderIdDto {
  @ApiPropertyOptional()
  sender_id?: string;

  @ApiPropertyOptional()
  dlt_entity_id?: string;

  @ApiPropertyOptional()
  integration_account_id?: string | number | null;

  @ApiPropertyOptional({ enum: ['pending', 'approved', 'rejected'] })
  status?: 'pending' | 'approved' | 'rejected';
}

export class ImportSmsSendersDto {
  @ApiPropertyOptional()
  csvContent?: string;

  @ApiPropertyOptional({ type: 'array', items: { type: 'object', additionalProperties: true } })
  rows?: Array<Record<string, any>>;
}

export class CreateMessageTemplateDto {
  @ApiProperty({ enum: ['sms', 'email', 'whatsapp'], default: 'sms' })
  channel!: 'sms' | 'email' | 'whatsapp';

  @ApiProperty({ example: 'Fee Due Reminder (DLT Approved)' })
  name!: string;

  @ApiProperty({
    example: 'Dear {{student_name}}, your semester fee balance of Rs. {{amount}} is due on {{due_date}}. - Campus ERP',
  })
  body!: string;

  @ApiPropertyOptional({ example: '1207161000009876543', description: 'TRAI DLT Template ID (required for approved SMS)' })
  dlt_template_id?: string;

  @ApiPropertyOptional({ default: false })
  is_approved?: boolean;

  @ApiPropertyOptional({ description: 'Linked sms_sender_id.id for SMS templates' })
  sender_id?: string | number;
}

export class UpdateMessageTemplateDto {
  @ApiPropertyOptional({ enum: ['sms', 'email', 'whatsapp'] })
  channel?: 'sms' | 'email' | 'whatsapp';

  @ApiPropertyOptional()
  name?: string;

  @ApiPropertyOptional()
  body?: string;

  @ApiPropertyOptional()
  dlt_template_id?: string | null;

  @ApiPropertyOptional()
  is_approved?: boolean;

  @ApiPropertyOptional()
  sender_id?: string | number | null;
}

export class ImportMessageTemplatesDto {
  @ApiPropertyOptional()
  csvContent?: string;

  @ApiPropertyOptional({ type: 'array', items: { type: 'object', additionalProperties: true } })
  rows?: Array<Record<string, any>>;
}

export class RegisterSmsUserDto {
  @ApiPropertyOptional()
  user_id?: string | number;

  @ApiPropertyOptional()
  role_id?: string | number;

  @ApiPropertyOptional({ type: [String], example: ['sms', 'email', 'whatsapp'] })
  channels?: string[];

  @ApiPropertyOptional({ example: 500 })
  daily_limit?: number;

  @ApiPropertyOptional({ default: true })
  can_view?: boolean;

  @ApiPropertyOptional({ default: true })
  can_add?: boolean;

  @ApiPropertyOptional({ default: false })
  can_edit?: boolean;

  @ApiPropertyOptional({ default: false })
  can_delete?: boolean;
}

export class SendMessageRecipientInputDto {
  @ApiProperty({ example: '+919845012345' })
  to_address!: string;

  @ApiPropertyOptional()
  to_person_id?: string | number;

  @ApiPropertyOptional({ type: 'object', additionalProperties: true })
  variables?: Record<string, string>;
}

export class SendPanelMessageDto {
  @ApiProperty({ enum: ['sms', 'email', 'whatsapp'], default: 'sms' })
  channel!: 'sms' | 'email' | 'whatsapp';

  @ApiPropertyOptional({ description: 'message_template.id (mandatory and must be DLT-approved for SMS)' })
  template_id?: string | number;

  @ApiPropertyOptional({ description: 'sms_sender_id.id (mandatory and must be DLT-approved for SMS)' })
  sender_id?: string | number;

  @ApiPropertyOptional({ type: [SendMessageRecipientInputDto] })
  recipients?: SendMessageRecipientInputDto[];

  @ApiPropertyOptional({ type: [String], description: 'Convenience list of phone numbers or email addresses' })
  to_addresses?: string[];

  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: true,
    description: 'Optional bulk audience selector: { department_ids, section_ids, target_group }',
  })
  audience?: {
    department_ids?: Array<string | number>;
    section_ids?: Array<string | number>;
    target_group?: 'students' | 'staff' | 'all';
  };

  @ApiPropertyOptional({ description: 'Email subject (for email channel)' })
  subject?: string;

  @ApiPropertyOptional({ description: 'Custom body (allowed only for email when no template_id is selected)' })
  body?: string;

  @ApiPropertyOptional({ type: 'object', additionalProperties: true })
  variables?: Record<string, string>;

  @ApiPropertyOptional({
    description: 'Optional explicit provider assertion — SMS strictly requires twilio; Email strictly requires resend',
  })
  requested_provider?: string;
}

export class UpdateSmsPanelSettingsDto {
  @ApiPropertyOptional()
  default_sender_id?: string | null;

  @ApiPropertyOptional()
  dlt_principal_entity_id?: string;

  @ApiPropertyOptional()
  daily_sms_cap?: number;

  @ApiPropertyOptional()
  credit_low_threshold?: number;

  @ApiPropertyOptional()
  unicode_sms_enabled?: boolean;

  @ApiPropertyOptional()
  enable_whatsapp_fallback?: boolean;

  @ApiPropertyOptional()
  default_reply_to_email?: string;
}

export class TwilioStatusCallbackDto {
  @ApiPropertyOptional({ example: 'SM1234567890abcdef1234567890abcdef' })
  MessageSid?: string;

  @ApiPropertyOptional()
  SmsSid?: string;

  @ApiPropertyOptional({ example: 'delivered' })
  MessageStatus?: string;

  @ApiPropertyOptional()
  SmsStatus?: string;

  @ApiPropertyOptional({ example: '30005' })
  ErrorCode?: string;

  @ApiPropertyOptional({ example: 'Unknown destination handset' })
  ErrorMessage?: string;

  @ApiPropertyOptional()
  EventId?: string;
}

export class ResendWebhookDto {
  @ApiProperty({ example: 'email.delivered' })
  type!: string;

  @ApiPropertyOptional()
  event_id?: string;

  @ApiPropertyOptional({ type: 'object', additionalProperties: true })
  data?: {
    email_id?: string;
    to?: string[] | string;
    bounce?: { message?: string };
    error?: string;
  };
}

export class UpdateSmsPrintTemplateDto {
  @ApiPropertyOptional()
  name?: string;

  @ApiPropertyOptional({ enum: ['portrait', 'landscape'] })
  orientation?: 'portrait' | 'landscape';

  @ApiPropertyOptional()
  header_html?: string;

  @ApiPropertyOptional()
  body_html?: string;

  @ApiPropertyOptional()
  footer_html?: string;
}

export class PrintSmsReportPdfDto {
  @ApiPropertyOptional({ enum: ['delivery_report', 'senders_register'], default: 'delivery_report' })
  report_code?: 'delivery_report' | 'senders_register';

  @ApiPropertyOptional()
  template_id?: string;

  @ApiPropertyOptional({ type: 'object', additionalProperties: true })
  filters?: Record<string, any>;
}
