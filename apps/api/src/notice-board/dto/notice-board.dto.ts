import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsBoolean,
  IsArray,
  IsIn,
  IsNumber,
  IsObject,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export const NOTICE_STATUSES = ['published', 'pending_approval', 'declined', 'draft'] as const;

// =========================================================================
// 1. AUDIENCE & NOTICE DTOs (notice)
// =========================================================================

export class NoticeAudienceDto {
  @ApiPropertyOptional({ description: 'Send to every active user in the institution' })
  @IsOptional()
  @IsBoolean()
  all?: boolean;

  @ApiPropertyOptional({ description: 'Select All Option for Institute Departments' })
  @IsOptional()
  @IsBoolean()
  select_all_departments?: boolean;

  @ApiPropertyOptional({ description: 'Select All Option for Academic Programs' })
  @IsOptional()
  @IsBoolean()
  select_all_programs?: boolean;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  department_ids?: Array<string | number>;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  program_ids?: Array<string | number>;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  section_ids?: Array<string | number>;

  @ApiPropertyOptional({
    type: [String],
    description: 'Subgroup-Based Notice Assignment for Practical Batches',
  })
  @IsOptional()
  @IsArray()
  subgroup_ids?: Array<string | number>;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  role_ids?: Array<string | number>;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  role_codes?: string[];

  @ApiPropertyOptional({
    type: [String],
    description: 'Hostel Recipient Selection Enhancement (hostel IDs)',
  })
  @IsOptional()
  @IsArray()
  hostel_ids?: Array<string | number>;

  @ApiPropertyOptional({
    type: [String],
    description: 'Transport Route Recipient Selection Enhancement (route IDs)',
  })
  @IsOptional()
  @IsArray()
  route_ids?: Array<string | number>;

  @ApiPropertyOptional({ type: [String], description: 'Direct individual assignee app_user IDs' })
  @IsOptional()
  @IsArray()
  user_ids?: Array<string | number>;

  @ApiPropertyOptional({
    default: true,
    description: 'Include linked parent/guardian users of matched students',
  })
  @IsOptional()
  @IsBoolean()
  include_parents?: boolean;
}

export class CreateNoticeDto {
  @ApiPropertyOptional({ description: 'lookup_value ID from notice_category list' })
  @IsOptional()
  @IsString()
  category_id?: string;

  @ApiPropertyOptional({ description: 'Category label (auto-filled from category_id if omitted)' })
  @IsOptional()
  @IsString()
  category?: string;

  @ApiProperty()
  @IsString()
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  body?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  file_ids?: string[];

  @ApiPropertyOptional({ type: NoticeAudienceDto })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => NoticeAudienceDto)
  audience?: NoticeAudienceDto;

  @ApiPropertyOptional({ description: 'ISO timestamp or YYYY-MM-DD expiry date' })
  @IsOptional()
  @IsString()
  expires_at?: string | null;

  @ApiPropertyOptional({ default: true, description: 'Dispatch push & in-app notifications when published' })
  @IsOptional()
  @IsBoolean()
  send_push?: boolean;

  @ApiPropertyOptional({ default: true, description: 'Dispatch Resend email digest when published' })
  @IsOptional()
  @IsBoolean()
  send_email_digest?: boolean;
}

export class UpdateNoticeDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  body?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  file_ids?: string[];

  @ApiPropertyOptional({ type: NoticeAudienceDto })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => NoticeAudienceDto)
  audience?: NoticeAudienceDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  expires_at?: string | null;
}

export class NoticeApprovalDecisionDto {
  @ApiProperty({ enum: ['approved', 'declined'] })
  @IsIn(['approved', 'declined'])
  decision!: 'approved' | 'declined';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remark?: string;
}

export class AddNoticeAssigneesDto {
  @ApiProperty({ type: [String], description: 'User IDs to add as recipients' })
  @IsArray()
  user_ids!: string[];

  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  scope?: Record<string, any>;
}

export class EditNoticeAssigneesDto {
  @ApiPropertyOptional({ type: [String], description: 'Complete replacement list of direct user IDs' })
  @IsOptional()
  @IsArray()
  user_ids?: string[];

  @ApiPropertyOptional({ type: NoticeAudienceDto })
  @IsOptional()
  @IsObject()
  audience?: NoticeAudienceDto;
}

export class ImportNoticeRowsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  csvContent?: string;

  @ApiPropertyOptional({ type: [Object] })
  @IsOptional()
  @IsArray()
  rows?: Array<Record<string, any>>;
}

// =========================================================================
// 2. NOTICE RECIPIENT DTOs (notice_recipient)
// =========================================================================

export class CreateNoticeRecipientDto {
  @ApiProperty()
  @IsString()
  notice_id!: string;

  @ApiProperty()
  @IsString()
  user_id!: string;

  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  scope?: Record<string, any>;
}

export class UpdateNoticeRecipientDto {
  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  scope?: Record<string, any>;

  @ApiPropertyOptional({ description: 'Mark as read or unread' })
  @IsOptional()
  @IsBoolean()
  mark_read?: boolean;
}

// =========================================================================
// 3. GRANT ACCESS: CATEGORIES, POSTING GRANTS & APPROVER ASSIGNMENTS DTOs
// =========================================================================

export class CreateNoticeCategoryDto {
  @ApiProperty()
  @IsString()
  label!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  code?: string;

  @ApiPropertyOptional({ default: false, description: 'Whether notices in this category require approval before publishing' })
  @IsOptional()
  @IsBoolean()
  requires_approval?: boolean;

  @ApiPropertyOptional({ default: '#1E3A5F' })
  @IsOptional()
  @IsString()
  color?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  sort_order?: number;
}

export class UpdateNoticeCategoryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  label?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  requires_approval?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  color?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  sort_order?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class AssignNoticeCategoryAccessDto {
  @ApiPropertyOptional({ description: 'Category lookup_value ID, or "*" for all categories' })
  @IsOptional()
  @IsString()
  category_id?: string;

  @ApiPropertyOptional({ description: 'User ID receiving category rights' })
  @IsOptional()
  @IsString()
  user_id?: string;

  @ApiPropertyOptional({ description: 'Role ID receiving category rights' })
  @IsOptional()
  @IsString()
  role_id?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  can_view?: boolean;

  @ApiPropertyOptional({ default: true, description: 'Permission to post notices in this category' })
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

  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  scope?: Record<string, any>;
}

export class AssignNoticeApproverDto {
  @ApiPropertyOptional({ description: 'Optional category_id to scope approval authority; omit for all categories' })
  @IsOptional()
  @IsString()
  category_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  approver_user_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  approver_role_id?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @IsNumber()
  level?: number;
}

// =========================================================================
// 4. TEMPLATES, WORKER PDF PRINT & RESEND EMAIL DIGEST DTOs
// =========================================================================

export class UpdateNoticeTemplateDto {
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
  header_html?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  body_html?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  footer_html?: string;
}

export class PrintNoticesPdfDto {
  @ApiPropertyOptional({
    enum: ['single_notice', 'notices_list', 'department_count', 'department_list'],
    default: 'notices_list',
  })
  @IsOptional()
  @IsIn(['single_notice', 'notices_list', 'department_count', 'department_list'])
  report_code?: 'single_notice' | 'notices_list' | 'department_count' | 'department_list';

  @ApiPropertyOptional({ description: 'Notice ID when report_code = single_notice' })
  @IsOptional()
  @IsString()
  notice_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  template_id?: string;

  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  filters?: Record<string, any>;
}

export class SendNoticeDigestDto {
  @ApiPropertyOptional({ type: [String], description: 'Notice IDs to include in Resend email digest; defaults to recent published notices' })
  @IsOptional()
  @IsArray()
  notice_ids?: string[];

  @ApiPropertyOptional({ description: 'Optional template_id override (kind = email)' })
  @IsOptional()
  @IsString()
  template_id?: string;
}
