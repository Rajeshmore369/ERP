import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsBoolean,
  IsNumber,
  IsArray,
  IsObject,
  IsIn,
  Min,
  Max,
  IsNotEmpty,
} from 'class-validator';

// ============================================================================
// 1. LEADS (admission_enquiry), FOLLOW-UPS (enquiry_followup), ACTIVITIES (crm_activity)
// ============================================================================

export class CreateCrmLeadDto {
  @ApiProperty({ example: 'Aarav Kulkarni' })
  @IsString()
  @IsNotEmpty()
  applicant_name!: string;

  @ApiPropertyOptional({ example: 'aarav.kulkarni@example.in' })
  @IsOptional()
  @IsString()
  email?: string;

  @ApiPropertyOptional({ example: '9845012345' })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional({ example: '+91' })
  @IsOptional()
  @IsString()
  country_code?: string;

  @ApiPropertyOptional({ example: 'website' })
  @IsOptional()
  @IsString()
  source?: string;

  @ApiPropertyOptional()
  @IsOptional()
  program_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  academic_year_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  campaign_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  publisher_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  lead_source_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  form_response_id?: string | number;

  @ApiPropertyOptional({ description: 'Optional employee.id override; omit to auto-assign via crm_assignment_rule' })
  @IsOptional()
  assigned_to?: string | number;

  @ApiPropertyOptional({ description: 'Optional counsellor app_user.id override' })
  @IsOptional()
  counsellor_user_id?: string | number;

  @ApiPropertyOptional({ enum: ['new', 'contacted', 'interested', 'approved', 'rejected', 'registered', 'lost'] })
  @IsOptional()
  @IsIn(['new', 'contacted', 'interested', 'approved', 'rejected', 'registered', 'lost'])
  status?: string;

  @ApiPropertyOptional({ enum: ['lead', 'qualified', 'applied', 'offered', 'admitted', 'dropped'] })
  @IsOptional()
  @IsIn(['lead', 'qualified', 'applied', 'offered', 'admitted', 'dropped'])
  stage?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  score?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_verified?: boolean;
}

export class UpdateCrmLeadDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  applicant_name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  country_code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  source?: string;

  @ApiPropertyOptional()
  @IsOptional()
  program_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  academic_year_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  campaign_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  publisher_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  lead_source_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  assigned_to?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  counsellor_user_id?: string | number | null;

  @ApiPropertyOptional({ enum: ['new', 'contacted', 'interested', 'approved', 'rejected', 'registered', 'lost'] })
  @IsOptional()
  @IsIn(['new', 'contacted', 'interested', 'approved', 'rejected', 'registered', 'lost'])
  status?: string;

  @ApiPropertyOptional({ enum: ['lead', 'qualified', 'applied', 'offered', 'admitted', 'dropped'] })
  @IsOptional()
  @IsIn(['lead', 'qualified', 'applied', 'offered', 'admitted', 'dropped'])
  stage?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  score?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_verified?: boolean;
}

export class ImportCrmLeadsDto {
  @ApiProperty({ description: 'CSV text content' })
  @IsString()
  @IsNotEmpty()
  csv!: string;

  @ApiPropertyOptional()
  @IsOptional()
  academic_year_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  program_id?: string | number;
}

export class CreateEnquiryFollowupDto {
  @ApiProperty()
  @IsNotEmpty()
  enquiry_id!: string | number;

  @ApiPropertyOptional({ enum: ['call', 'email', 'sms', 'visit', 'whatsapp'] })
  @IsOptional()
  @IsIn(['call', 'email', 'sms', 'visit', 'whatsapp'])
  channel?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  note?: string;

  @ApiPropertyOptional({ example: '2026-12-20' })
  @IsOptional()
  @IsString()
  next_on?: string;
}

export class UpdateEnquiryFollowupDto {
  @ApiPropertyOptional({ enum: ['call', 'email', 'sms', 'visit', 'whatsapp'] })
  @IsOptional()
  @IsIn(['call', 'email', 'sms', 'visit', 'whatsapp'])
  channel?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  note?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  next_on?: string | null;
}

export class CreateCrmActivityDto {
  @ApiProperty()
  @IsNotEmpty()
  enquiry_id!: string | number;

  @ApiProperty({ enum: ['call_in', 'call_out', 'whatsapp', 'sms', 'email', 'visit', 'note'] })
  @IsIn(['call_in', 'call_out', 'whatsapp', 'sms', 'email', 'visit', 'note'])
  kind!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  duration_s?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  outcome?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  body?: string;

  @ApiPropertyOptional()
  @IsOptional()
  recording_file_id?: string | number;
}

export class UpdateCrmActivityDto {
  @ApiPropertyOptional({ enum: ['call_in', 'call_out', 'whatsapp', 'sms', 'email', 'visit', 'note'] })
  @IsOptional()
  @IsIn(['call_in', 'call_out', 'whatsapp', 'sms', 'email', 'visit', 'note'])
  kind?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  duration_s?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  outcome?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  body?: string;
}

// ============================================================================
// 2. RAW LEADS (crm_raw_lead) & FACEBOOK LEAD ADS WEBHOOK
// ============================================================================

export class CreateCrmRawLeadDto {
  @ApiProperty({ example: 'manual_entry' })
  @IsString()
  @IsNotEmpty()
  source!: string;

  @ApiPropertyOptional()
  @IsOptional()
  publisher_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  payload?: Record<string, any>;
}

export class UpdateCrmRawLeadDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  source?: string;

  @ApiPropertyOptional()
  @IsOptional()
  publisher_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  email?: string;

  @ApiPropertyOptional({ enum: ['new', 'duplicate', 'converted', 'discarded'] })
  @IsOptional()
  @IsIn(['new', 'duplicate', 'converted', 'discarded'])
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  payload?: Record<string, any>;
}

export class ImportCrmRawLeadsDto {
  @ApiProperty({ description: 'CSV text with applicant_name,phone,email,source,program_code,city' })
  @IsString()
  @IsNotEmpty()
  csv!: string;

  @ApiPropertyOptional()
  @IsOptional()
  publisher_id?: string | number;

  @ApiPropertyOptional({ enum: ['flag', 'skip', 'update_payload'], default: 'flag' })
  @IsOptional()
  @IsIn(['flag', 'skip', 'update_payload'])
  duplicate_handling?: 'flag' | 'skip' | 'update_payload';

  @ApiPropertyOptional({ default: 'import' })
  @IsOptional()
  @IsString()
  source?: string;
}

export class BulkConvertRawLeadsDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  raw_lead_ids!: Array<string | number>;

  @ApiPropertyOptional()
  @IsOptional()
  academic_year_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  program_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  lead_source_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  campaign_id?: string | number;

  @ApiPropertyOptional({ description: 'Allow converting duplicate raw leads as linked duplicate enquiries' })
  @IsOptional()
  @IsBoolean()
  include_duplicates?: boolean;
}

// ============================================================================
// 3. DRIP LEAD MARKETING (crm_sequence, crm_sequence_step, crm_sequence_enrollment)
// ============================================================================

export class CreateCrmSequenceDto {
  @ApiProperty({ example: 'UG Engineering Welcome Drip' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty({ example: 'lead' })
  @IsString()
  @IsNotEmpty()
  trigger_stage!: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpdateCrmSequenceDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  trigger_stage?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class CreateCrmSequenceStepDto {
  @ApiProperty()
  @IsNotEmpty()
  sequence_id!: string | number;

  @ApiProperty({ example: 1 })
  @IsNumber()
  @Min(1)
  seq!: number;

  @ApiProperty({ example: 24 })
  @IsNumber()
  @Min(0)
  delay_hours!: number;

  @ApiProperty()
  @IsNotEmpty()
  template_id!: string | number;
}

export class UpdateCrmSequenceStepDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  seq?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  delay_hours?: number;

  @ApiPropertyOptional()
  @IsOptional()
  template_id?: string | number;
}

export class EnrollCrmSequenceDto {
  @ApiProperty()
  @IsNotEmpty()
  sequence_id!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  enquiry_id?: string | number;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  enquiry_ids?: Array<string | number>;
}

// ============================================================================
// 4. PUBLISHERS & CONSULTANCY (crm_publisher) & AD CAMPAIGNS (crm_campaign)
// ============================================================================

export class CreateCrmPublisherDto {
  @ApiProperty({ example: 'Shiksha Education Portal' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({ enum: ['publisher', 'consultancy', 'agent', 'ad_network'], default: 'publisher' })
  @IsOptional()
  @IsIn(['publisher', 'consultancy', 'agent', 'ad_network'])
  kind?: string;

  @ApiPropertyOptional({ example: 'PUB-SHIKSHA-2026' })
  @IsOptional()
  @IsString()
  tracking_code?: string;

  @ApiPropertyOptional({ example: '125.00' })
  @IsOptional()
  cost_per_lead?: string | number;

  @ApiPropertyOptional({ example: '5.50' })
  @IsOptional()
  commission_pct?: string | number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpdateCrmPublisherDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ enum: ['publisher', 'consultancy', 'agent', 'ad_network'] })
  @IsOptional()
  @IsIn(['publisher', 'consultancy', 'agent', 'ad_network'])
  kind?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  tracking_code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  cost_per_lead?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  commission_pct?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class CreateCrmCampaignDto {
  @ApiProperty({ example: 'CET 2026 Digital Outreach' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty({ enum: ['web_form', 'publisher', 'fair', 'referral', 'social', 'walk_in', 'phone'] })
  @IsIn(['web_form', 'publisher', 'fair', 'referral', 'social', 'walk_in', 'phone'])
  channel!: string;

  @ApiPropertyOptional()
  @IsOptional()
  academic_year_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  publisher_name?: string;

  @ApiPropertyOptional({ example: '250000.00' })
  @IsOptional()
  budget?: string | number;

  @ApiPropertyOptional({ example: '2026-04-01' })
  @IsOptional()
  @IsString()
  starts_on?: string;

  @ApiPropertyOptional({ example: '2026-08-31' })
  @IsOptional()
  @IsString()
  ends_on?: string;
}

export class UpdateCrmCampaignDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ enum: ['web_form', 'publisher', 'fair', 'referral', 'social', 'walk_in', 'phone'] })
  @IsOptional()
  @IsIn(['web_form', 'publisher', 'fair', 'referral', 'social', 'walk_in', 'phone'])
  channel?: string;

  @ApiPropertyOptional()
  @IsOptional()
  academic_year_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  publisher_name?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  budget?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  starts_on?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  ends_on?: string | null;
}

// ============================================================================
// 5. COMMUNICATION HUB, IVR CALLS (crm_call), WORKFLOWS (crm_workflow), QUERIES (crm_query)
// ============================================================================

export class DispatchCrmCommunicationDto {
  @ApiProperty({ enum: ['email', 'sms', 'whatsapp'] })
  @IsIn(['email', 'sms', 'whatsapp'])
  channel!: 'email' | 'sms' | 'whatsapp';

  @ApiPropertyOptional()
  @IsOptional()
  template_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  sender_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  subject?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  body?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  enquiry_ids?: Array<string | number>;

  @ApiPropertyOptional({ description: 'Send to all visible leads in stage' })
  @IsOptional()
  @IsString()
  target_stage?: string;

  @ApiPropertyOptional()
  @IsOptional()
  target_program_id?: string | number;
}

export class CreateCrmCallDto {
  @ApiPropertyOptional()
  @IsOptional()
  enquiry_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  counsellor_user_id?: string | number;

  @ApiProperty({ enum: ['inbound', 'outbound'] })
  @IsIn(['inbound', 'outbound'])
  direction!: 'inbound' | 'outbound';

  @ApiProperty({ enum: ['answered', 'missed', 'busy', 'failed'] })
  @IsIn(['answered', 'missed', 'busy', 'failed'])
  status!: 'answered' | 'missed' | 'busy' | 'failed';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  provider_call_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  duration_sec?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  recording_url?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  started_at?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  note?: string;
}

export class UpdateCrmCallDto {
  @ApiPropertyOptional({ enum: ['answered', 'missed', 'busy', 'failed'] })
  @IsOptional()
  @IsIn(['answered', 'missed', 'busy', 'failed'])
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  duration_sec?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  recording_url?: string;
}

export class InitiateIvrCallDto {
  @ApiProperty()
  @IsNotEmpty()
  enquiry_id!: string | number;

  @ApiPropertyOptional({ default: 'mobile_app' })
  @IsOptional()
  @IsString()
  dialer_source?: string;

  @ApiPropertyOptional({ enum: ['answered', 'missed', 'busy', 'failed'], default: 'answered' })
  @IsOptional()
  @IsIn(['answered', 'missed', 'busy', 'failed'])
  simulated_outcome?: 'answered' | 'missed' | 'busy' | 'failed';

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  duration_sec?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  note?: string;
}

export class CreateCrmWorkflowDto {
  @ApiProperty({ example: 'Auto-qualify High Score CET Leads' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty({ enum: ['lead_created', 'stage_changed', 'status_changed', 'no_activity_days', 'form_submitted'] })
  @IsIn(['lead_created', 'stage_changed', 'status_changed', 'no_activity_days', 'form_submitted'])
  trigger!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  conditions?: Record<string, any>;

  @ApiProperty()
  @IsNotEmpty()
  actions!: any;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpdateCrmWorkflowDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ enum: ['lead_created', 'stage_changed', 'status_changed', 'no_activity_days', 'form_submitted'] })
  @IsOptional()
  @IsIn(['lead_created', 'stage_changed', 'status_changed', 'no_activity_days', 'form_submitted'])
  trigger?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  conditions?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  actions?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class CreateCrmQueryDto {
  @ApiProperty()
  @IsNotEmpty()
  enquiry_id!: string | number;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  question!: string;
}

export class UpdateCrmQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  question?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  answer?: string;

  @ApiPropertyOptional({ enum: ['open', 'answered', 'closed'] })
  @IsOptional()
  @IsIn(['open', 'answered', 'closed'])
  status?: string;
}

export class AnswerCrmQueryDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  answer!: string;

  @ApiPropertyOptional({ enum: ['answered', 'closed'], default: 'answered' })
  @IsOptional()
  @IsIn(['answered', 'closed'])
  status?: 'answered' | 'closed';
}

// ============================================================================
// 6. APPLICATIONS, POST APPLICATION OFFERS (admission_offer), EVALUATION, STUDENT CRM, FEES, REPORTS
// ============================================================================

export class CreateCrmApplicationDto {
  @ApiPropertyOptional()
  @IsOptional()
  form_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  enquiry_id?: string | number;

  @ApiProperty({ example: 'Ananya Rao' })
  @IsString()
  @IsNotEmpty()
  applicant_name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional({ type: [String], description: 'Multi-program preferences when enabled in CRM Settings' })
  @IsOptional()
  @IsArray()
  program_ids?: Array<string | number>;

  @ApiPropertyOptional()
  @IsOptional()
  program_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  answers?: Record<string, any>;
}

export class UpdateCrmApplicationDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  program_ids?: Array<string | number>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  answers?: Record<string, any>;
}

export class CreateAdmissionOfferDto {
  @ApiProperty()
  @IsNotEmpty()
  enquiry_id!: string | number;

  @ApiProperty()
  @IsNotEmpty()
  program_id!: string | number;

  @ApiPropertyOptional({ example: '2026-07-31' })
  @IsOptional()
  @IsString()
  valid_until?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  identity_verified?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  require_workflow_approval?: boolean;
}

export class UpdateAdmissionOfferDto {
  @ApiPropertyOptional()
  @IsOptional()
  program_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  valid_until?: string | null;

  @ApiPropertyOptional({ enum: ['issued', 'accepted', 'expired', 'withdrawn'] })
  @IsOptional()
  @IsIn(['issued', 'accepted', 'expired', 'withdrawn'])
  status?: string;
}

export class DecideAdmissionOfferDto {
  @ApiProperty({ enum: ['accepted', 'withdrawn', 'expired', 'approved', 'rejected'] })
  @IsIn(['accepted', 'withdrawn', 'expired', 'approved', 'rejected'])
  decision!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remark?: string;
}

export class CreateCrmEvaluationRoundDto {
  @ApiPropertyOptional()
  @IsOptional()
  program_id?: string | number;

  @ApiProperty({ example: 1 })
  @IsNumber()
  @Min(1)
  seq!: number;

  @ApiProperty({ example: 'Personal Interview' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({ example: 100 })
  @IsOptional()
  @IsNumber()
  max_score?: number;

  @ApiPropertyOptional({ example: 40 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  weightage?: number;
}

export class UpdateCrmEvaluationRoundDto {
  @ApiPropertyOptional()
  @IsOptional()
  program_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  seq?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  max_score?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  weightage?: number;
}

export class UpsertCrmEvaluationScoreDto {
  @ApiProperty()
  @IsNotEmpty()
  round_id!: string | number;

  @ApiProperty()
  @IsNotEmpty()
  form_response_id!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  score?: number;

  @ApiPropertyOptional({ enum: ['pending', 'pass', 'fail', 'absent'] })
  @IsOptional()
  @IsIn(['pending', 'pass', 'fail', 'absent'])
  result?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remarks?: string;
}

export class ConvertLeadToStudentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  admission_no?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  student_id?: string | number;
}

export class VerifyCrmChallanDto {
  @ApiPropertyOptional({ enum: ['bank_transfer', 'dd', 'cheque', 'cash'], default: 'bank_transfer' })
  @IsOptional()
  @IsIn(['bank_transfer', 'dd', 'cheque', 'cash'])
  mode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  instrument_no?: string;

  @ApiPropertyOptional()
  @IsOptional()
  amount?: string | number;
}

export class CreateCrmReportDefinitionDto {
  @ApiProperty({ example: 'counsellor_conversion_summary' })
  @IsString()
  @IsNotEmpty()
  code!: string;

  @ApiProperty({ example: 'Counsellor & Publisher Conversion Summary' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({ default: 'custom' })
  @IsOptional()
  @IsString()
  framework?: string;

  @ApiProperty()
  @IsObject()
  definition!: Record<string, any>;
}

export class UpdateCrmReportDefinitionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  definition?: Record<string, any>;
}

export class RunCrmReportDto {
  @ApiPropertyOptional()
  @IsOptional()
  academic_year_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  parameters?: Record<string, any>;
}

// ============================================================================
// 7. TEAMS (crm_team, crm_team_member), ASSIGNMENT RULES (crm_assignment_rule), SETTINGS & WIDGETS
// ============================================================================

export class CreateCrmTeamDto {
  @ApiProperty({ example: 'UG Engineering Counselling Pod' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  lead_user_id?: string | number;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  member_user_ids?: Array<string | number>;
}

export class UpdateCrmTeamDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  lead_user_id?: string | number | null;
}

export class AddCrmTeamMemberDto {
  @ApiProperty()
  @IsNotEmpty()
  team_id!: string | number;

  @ApiProperty()
  @IsNotEmpty()
  user_id!: string | number;
}

export class CreateCrmAssignmentRuleDto {
  @ApiProperty({ example: 'B.Tech Website & CET Leads Rule' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  lead_source_ids?: Array<string | number>;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  program_ids?: Array<string | number>;

  @ApiProperty({ type: [String] })
  @IsArray()
  counsellor_user_ids!: Array<string | number>;

  @ApiPropertyOptional({ enum: ['round_robin', 'load_balanced', 'fixed'], default: 'round_robin' })
  @IsOptional()
  @IsIn(['round_robin', 'load_balanced', 'fixed'])
  strategy?: 'round_robin' | 'load_balanced' | 'fixed';

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  is_default?: boolean;

  @ApiPropertyOptional({ default: 100 })
  @IsOptional()
  @IsNumber()
  priority?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpdateCrmAssignmentRuleDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  lead_source_ids?: Array<string | number>;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  program_ids?: Array<string | number>;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  counsellor_user_ids?: Array<string | number>;

  @ApiPropertyOptional({ enum: ['round_robin', 'load_balanced', 'fixed'] })
  @IsOptional()
  @IsIn(['round_robin', 'load_balanced', 'fixed'])
  strategy?: 'round_robin' | 'load_balanced' | 'fixed';

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_default?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  priority?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpsertCrmLookupValueDto {
  @ApiProperty({ enum: ['lead_source', 'crm_funnel_stage'] })
  @IsIn(['lead_source', 'crm_funnel_stage'])
  list_code!: 'lead_source' | 'crm_funnel_stage';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  code?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  label!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  sort_order?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  meta?: Record<string, any>;
}

export class CreateCrmWebsiteWidgetDto {
  @ApiProperty({ example: 'Main Website Admission Enquiry Widget' })
  @IsString()
  @IsNotEmpty()
  title!: string;

  @ApiPropertyOptional({ enum: ['crm_web_widget', 'enquiry_form'], default: 'crm_web_widget' })
  @IsOptional()
  @IsIn(['crm_web_widget', 'enquiry_form'])
  kind?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  config?: Record<string, any>;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpdateCrmWebsiteWidgetDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  config?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class SubmitCrmWidgetLeadDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  applicant_name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  country_code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  program_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  city?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  utm_source?: string;
}

export class UpdateCrmModuleSettingsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  default_country_code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allow_multiple_programs_in_application?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  max_programs_per_application?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  duplicate_owner_in_app_alert?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  meta_verify_token?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  meta_app_secret_ref?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  facebook_auto_convert_to_lead?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  ivr_enabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  ivr_helpline_number?: string;
}

export class UpsertCrmRbacGrantDto {
  @ApiPropertyOptional()
  @IsOptional()
  user_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  role_id?: string | number;

  @ApiProperty({ example: 'admission_crm.leads' })
  @IsString()
  @IsNotEmpty()
  screen!: string;

  @ApiPropertyOptional({ enum: ['counsellor', 'team_lead', 'admin'], default: 'counsellor' })
  @IsOptional()
  @IsIn(['counsellor', 'team_lead', 'admin'])
  role_level?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  can_view?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  can_add?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  can_edit?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  can_delete?: boolean;
}

export class UpdateCrmWhatsAppSettingsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  auto_welcome_on_new_lead?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  send_offer_letter_alert?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  followup_reminder_whatsapp?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  welcome_template_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  business_display_number?: string;
}

export class UpsertCrmWhatsAppTemplateDto {
  @ApiPropertyOptional()
  @IsOptional()
  id?: string | number;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  body!: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_approved?: boolean;
}

export class UpdateCrmPrintTemplateDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ enum: ['portrait', 'landscape'] })
  @IsOptional()
  @IsIn(['portrait', 'landscape'])
  orientation?: 'portrait' | 'landscape';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  body_html?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  header_html?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  footer_html?: string;
}

export class PrintCrmDocumentDto {
  @ApiPropertyOptional({ enum: ['leads_register', 'offer_letter', 'consultancy_statement', 'report_run'], default: 'leads_register' })
  @IsOptional()
  @IsIn(['leads_register', 'offer_letter', 'consultancy_statement', 'report_run'])
  report_code?: 'leads_register' | 'offer_letter' | 'consultancy_statement' | 'report_run';

  @ApiPropertyOptional()
  @IsOptional()
  template_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  offer_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  report_run_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  filters?: Record<string, any>;
}
