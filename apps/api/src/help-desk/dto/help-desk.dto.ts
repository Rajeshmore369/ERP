import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateSupportTicketDto {
  @ApiProperty({ example: 'library', description: 'Module code the coordinator is raising the ticket for' })
  module!: string;

  @ApiProperty({ example: 'Automatic scan-out job not closing late evening reading room visits' })
  subject!: string;

  @ApiProperty({ example: 'Students remaining past 20:00 IST are still shown as active inside central library.' })
  body!: string;

  @ApiPropertyOptional({ enum: ['issue', 'question', 'enhancement'], default: 'issue' })
  kind?: 'issue' | 'question' | 'enhancement';
}

export class UpdateSupportTicketDto {
  @ApiPropertyOptional()
  subject?: string;

  @ApiPropertyOptional()
  body?: string;

  @ApiPropertyOptional({ enum: ['issue', 'question', 'enhancement'] })
  kind?: 'issue' | 'question' | 'enhancement';

  @ApiPropertyOptional({ enum: ['open', 'in_progress', 'resolved', 'closed'] })
  status?: 'open' | 'in_progress' | 'resolved' | 'closed';
}

export class ImportSupportTicketsDto {
  @ApiPropertyOptional()
  csvContent?: string;

  @ApiPropertyOptional({ type: 'array', items: { type: 'object' } })
  rows?: Array<Record<string, any>>;
}

export class CreateModuleTrainingSessionDto {
  @ApiProperty({ example: 'student_details' })
  module_code!: string;

  @ApiProperty({ example: '2026-12-20T10:30:00.000Z' })
  scheduled_at!: string;

  @ApiPropertyOptional({ example: 'online', default: 'online' })
  mode?: string;

  @ApiPropertyOptional({ example: 'https://meet.campus-erp.in/demo-student-details' })
  meeting_link?: string;

  @ApiPropertyOptional({ type: [String] })
  attendee_user_ids?: Array<string | number>;
}

export class UpdateModuleTrainingSessionDto {
  @ApiPropertyOptional()
  module_code?: string;

  @ApiPropertyOptional()
  scheduled_at?: string;

  @ApiPropertyOptional()
  mode?: string;

  @ApiPropertyOptional()
  meeting_link?: string;

  @ApiPropertyOptional({ type: [String] })
  attendee_user_ids?: Array<string | number>;

  @ApiPropertyOptional({ enum: ['scheduled', 'done', 'cancelled'] })
  status?: 'scheduled' | 'done' | 'cancelled';
}

export class ImportModuleTrainingsDto {
  @ApiPropertyOptional()
  csvContent?: string;

  @ApiPropertyOptional({ type: 'array', items: { type: 'object' } })
  rows?: Array<Record<string, any>>;
}

export class UpsertHelpdeskCoordinatorDto {
  @ApiProperty({ example: '12', description: 'Employee ID to assign as module coordinator' })
  employee_id!: string | number;

  @ApiProperty({ type: [String], example: ['library', 'notice_board'] })
  modules!: string[];
}

export class ImportCoordinatorsDto {
  @ApiPropertyOptional()
  csvContent?: string;

  @ApiPropertyOptional({ type: 'array', items: { type: 'object' } })
  rows?: Array<Record<string, any>>;
}

export class CreateReferralDto {
  @ApiProperty({ example: 'Sahyadri Autonomous College of Engineering' })
  referred_name!: string;

  @ApiPropertyOptional({ example: 'Dr. Meenakshi Iyer' })
  contact_name?: string;

  @ApiPropertyOptional({ example: '+91-9845012345' })
  contact_phone?: string;

  @ApiPropertyOptional({ example: 'principal@sahyadri-edu.in' })
  contact_email?: string;

  @ApiPropertyOptional({ example: 0 })
  reward_points?: number;
}

export class UpdateReferralDto {
  @ApiPropertyOptional()
  referred_name?: string;

  @ApiPropertyOptional()
  contact_name?: string;

  @ApiPropertyOptional()
  contact_phone?: string;

  @ApiPropertyOptional()
  contact_email?: string;

  @ApiPropertyOptional({ enum: ['submitted', 'contacted', 'converted', 'rejected'] })
  status?: 'submitted' | 'contacted' | 'converted' | 'rejected';

  @ApiPropertyOptional()
  reward_points?: number;
}

export class ImportReferralsDto {
  @ApiPropertyOptional()
  csvContent?: string;

  @ApiPropertyOptional({ type: 'array', items: { type: 'object' } })
  rows?: Array<Record<string, any>>;
}

export class UpdateLibraryScanOutSettingDto {
  @ApiProperty({ example: true })
  enabled!: boolean;

  @ApiProperty({ example: '20:00', description: 'Daily automatic scan-out time in HH:mm (Asia/Kolkata)' })
  scan_out_time!: string;

  @ApiPropertyOptional({ example: 15 })
  grace_minutes?: number;

  @ApiPropertyOptional({ example: true })
  notify_members?: boolean;

  @ApiPropertyOptional({ example: '18:00' })
  weekend_scan_out_time?: string;

  @ApiPropertyOptional({ example: false })
  raise_support_ticket?: boolean;
}

export class UpdateModuleOnboardingDto {
  @ApiProperty({ enum: ['not_started', 'in_progress', 'ready_for_go_live', 'completed'] })
  stage!: 'not_started' | 'in_progress' | 'ready_for_go_live' | 'completed';

  @ApiPropertyOptional()
  data_migrated?: boolean;

  @ApiPropertyOptional()
  notes?: string;
}

export class UpdateHelpDeskTemplateDto {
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

export class PrintHelpDeskPdfDto {
  @ApiPropertyOptional({
    enum: ['logbook', 'single_ticket', 'training_schedule', 'certificate'],
    default: 'logbook',
  })
  report_code?: 'logbook' | 'single_ticket' | 'training_schedule' | 'certificate';

  @ApiPropertyOptional()
  template_id?: string;

  @ApiPropertyOptional()
  ticket_id?: string;

  @ApiPropertyOptional()
  training_session_id?: string;

  @ApiPropertyOptional()
  user_id?: string;

  @ApiPropertyOptional({ type: 'object', additionalProperties: true })
  filters?: Record<string, any>;
}
