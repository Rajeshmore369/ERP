import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsBoolean,
  IsArray,
  IsIn,
  IsNumber,
  IsObject,
  IsEmail,
} from 'class-validator';

export const STUDENT_STATUSES = ['active', 'passed_out', 'dropped', 'rusticated', 'on_hold'] as const;
export const SUBGROUP_KINDS = ['practical', 'tutorial', 'elective', 'other'] as const;
export const DIARY_KINDS = ['note', 'homework', 'remark', 'circular'] as const;
export const ENROLLMENT_STATUSES = ['active', 'detained', 'transferred', 'completed'] as const;
export const STUDENT_TEMPLATE_KINDS = [
  'student_report',
  'result_report',
  'email',
  'letter',
  'report_header_footer',
  'other',
] as const;
export const CUSTOM_FIELD_TYPES = [
  'text',
  'textarea',
  'number',
  'decimal',
  'date',
  'datetime',
  'select',
  'multiselect',
  'checkbox',
  'radio',
  'file',
  'email',
  'phone',
  'url',
] as const;

// =========================================================================
// 1. STUDENT DETAILS UPDATE, IMPORT & MESSAGING DTOs
// =========================================================================

export class UpdateStudentDetailsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  first_name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  last_name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  gender?: string;

  @ApiPropertyOptional({ description: 'YYYY-MM-DD' })
  @IsOptional()
  @IsString()
  date_of_birth?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  address?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  photo_file_id?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  admission_no?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  enrollment_no?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  erp_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  grn_no?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  prn?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  abc_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  roll_no?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  serial_no?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional({ enum: STUDENT_STATUSES })
  @IsOptional()
  @IsIn(STUDENT_STATUSES)
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_differently_abled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_lateral_entry?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  domicile_state?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  nationality?: string;

  @ApiPropertyOptional({ description: 'YYYY-MM-DD' })
  @IsOptional()
  @IsString()
  admitted_on?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_login_locked?: boolean;

  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  custom_fields?: Record<string, any>;

  @ApiPropertyOptional({ description: 'Optional section_id to place or update student_enrollment' })
  @IsOptional()
  @IsString()
  section_id?: string;
}

export class ImportStudentRowsDto {
  @ApiPropertyOptional({ description: 'Raw CSV string matching downloadable student import template' })
  @IsOptional()
  @IsString()
  csvContent?: string;

  @ApiPropertyOptional({ type: [Object], description: 'Parsed CSV row objects' })
  @IsOptional()
  @IsArray()
  rows?: Array<Record<string, any>>;

  @ApiPropertyOptional({ enum: ['insert', 'update', 'upsert'], default: 'upsert' })
  @IsOptional()
  @IsIn(['insert', 'update', 'upsert'])
  mode?: 'insert' | 'update' | 'upsert';
}

export class SendStudentLoginDto {
  @ApiProperty({ type: [String], description: 'Target student IDs' })
  @IsArray()
  student_ids!: string[];
}

export class SendParentLoginDto {
  @ApiProperty({ type: [String], description: 'Target student IDs whose parents/guardians receive login details' })
  @IsArray()
  student_ids!: string[];
}

export class SendStudentMailDto {
  @ApiProperty({ type: [String], description: 'Target student IDs' })
  @IsArray()
  student_ids!: string[];

  @ApiProperty({ enum: ['student', 'parent', 'both'], default: 'student' })
  @IsIn(['student', 'parent', 'both'])
  recipient_type!: 'student' | 'parent' | 'both';

  @ApiProperty()
  @IsString()
  subject!: string;

  @ApiProperty()
  @IsString()
  body!: string;

  @ApiPropertyOptional({ description: 'Optional message_template ID' })
  @IsOptional()
  @IsString()
  template_id?: string;
}

// =========================================================================
// 2. GUARDIAN DTOs (guardian + person)
// =========================================================================

export class CreateGuardianDto {
  @ApiProperty()
  @IsString()
  student_id!: string;

  @ApiProperty()
  @IsString()
  first_name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  last_name?: string;

  @ApiProperty({ example: 'father' })
  @IsString()
  relation!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  occupation?: string;

  @ApiPropertyOptional({ description: 'Exact NUMERIC(12,2) decimal string in INR, e.g. "650000.00"' })
  @IsOptional()
  @IsString()
  annual_income?: string;
}

export class UpdateGuardianDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  first_name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  last_name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  relation?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  occupation?: string;

  @ApiPropertyOptional({ description: 'Exact NUMERIC(12,2) decimal string in INR' })
  @IsOptional()
  @IsString()
  annual_income?: string | null;
}

// =========================================================================
// 3. STUDENT SUBGROUP & SUBGROUP MEMBER DTOs
// =========================================================================

export class CreateSubgroupDto {
  @ApiProperty()
  @IsString()
  section_id!: string;

  @ApiProperty()
  @IsString()
  name!: string;

  @ApiPropertyOptional({ enum: SUBGROUP_KINDS, default: 'practical' })
  @IsOptional()
  @IsIn(SUBGROUP_KINDS)
  kind?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @ApiPropertyOptional({ type: [String], description: 'Initial student IDs to add as subgroup members' })
  @IsOptional()
  @IsArray()
  student_ids?: string[];
}

export class UpdateSubgroupDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  section_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ enum: SUBGROUP_KINDS })
  @IsOptional()
  @IsIn(SUBGROUP_KINDS)
  kind?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @ApiPropertyOptional({ type: [String], description: 'Replace subgroup member student IDs when provided' })
  @IsOptional()
  @IsArray()
  student_ids?: string[];
}

export class ToggleSubgroupActiveDto {
  @ApiProperty()
  @IsBoolean()
  is_active!: boolean;
}

export class AssignSubgroupMembersDto {
  @ApiProperty()
  @IsString()
  subgroup_id!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  student_id?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  student_ids?: string[];
}

export class UpdateSubgroupMemberDto {
  @ApiProperty({ description: 'Target subgroup_id to transfer the student into' })
  @IsString()
  new_subgroup_id!: string;
}

// =========================================================================
// 4. STUDENT DIARY ENTRY DTOs (student_diary_entry)
// =========================================================================

export class CreateDiaryEntryDto {
  @ApiPropertyOptional({ description: 'Individual student ID (optional if section-wide)' })
  @IsOptional()
  @IsString()
  student_id?: string | null;

  @ApiPropertyOptional({ description: 'Section ID (optional if individual student entry)' })
  @IsOptional()
  @IsString()
  section_id?: string | null;

  @ApiPropertyOptional({ description: 'YYYY-MM-DD (defaults to today)' })
  @IsOptional()
  @IsString()
  entry_date?: string;

  @ApiPropertyOptional({ enum: DIARY_KINDS, default: 'note' })
  @IsOptional()
  @IsIn(DIARY_KINDS)
  kind?: string;

  @ApiProperty()
  @IsString()
  body!: string;

  @ApiPropertyOptional({ type: [String], description: 'Attached stored_file IDs' })
  @IsOptional()
  @IsArray()
  file_ids?: string[];
}

export class UpdateDiaryEntryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  entry_date?: string;

  @ApiPropertyOptional({ enum: DIARY_KINDS })
  @IsOptional()
  @IsIn(DIARY_KINDS)
  kind?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  body?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  file_ids?: string[];
}

// =========================================================================
// 5. STUDENT ENROLLMENT DTOs (student_enrollment)
// =========================================================================

export class CreateStudentEnrollmentDto {
  @ApiProperty()
  @IsString()
  student_id!: string;

  @ApiProperty()
  @IsString()
  section_id!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  roll_no?: string;

  @ApiPropertyOptional({ enum: ENROLLMENT_STATUSES, default: 'active' })
  @IsOptional()
  @IsIn(ENROLLMENT_STATUSES)
  status?: string;
}

export class UpdateStudentEnrollmentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  section_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  roll_no?: string;

  @ApiPropertyOptional({ enum: ENROLLMENT_STATUSES })
  @IsOptional()
  @IsIn(ENROLLMENT_STATUSES)
  status?: string;
}

// =========================================================================
// 6. CUSTOMIZE COLUMNS (user_screen_preference — Global & Program-Wise)
// =========================================================================

export class UpsertColumnPreferenceDto {
  @ApiPropertyOptional({
    description: 'Program ID for program-wise column layout; omit or "all" for global All Students column layout',
  })
  @IsOptional()
  @IsString()
  program_id?: string;

  @ApiProperty({ type: [String], description: 'Ordered visible column keys' })
  @IsArray()
  columns!: string[];

  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  filters?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  page_size?: number;
}

// =========================================================================
// 7. TEMPLATES, REPORT PARAMETERS, PDF PRINT & CUSTOM FIELDS DTOs
// =========================================================================

export class CreateStudentTemplateDto {
  @ApiProperty()
  @IsString()
  name!: string;

  @ApiPropertyOptional({ enum: STUDENT_TEMPLATE_KINDS, default: 'student_report' })
  @IsOptional()
  @IsIn(STUDENT_TEMPLATE_KINDS)
  kind?: string;

  @ApiPropertyOptional({ default: 'A4' })
  @IsOptional()
  @IsString()
  page_size?: string;

  @ApiPropertyOptional({ enum: ['portrait', 'landscape'], default: 'portrait' })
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

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  parameters?: string[];

  @ApiPropertyOptional({
    type: Object,
    description:
      'Profile Details Report Parameter Enhancement toggles (include_photo, include_guardian_details, include_fee_summary, include_assessment_results, include_subgroup_batches, include_diary_remarks, include_custom_fields, include_communication_log)',
  })
  @IsOptional()
  @IsObject()
  report_parameters?: Record<string, boolean>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_default?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpdateStudentTemplateDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ enum: STUDENT_TEMPLATE_KINDS })
  @IsOptional()
  @IsIn(STUDENT_TEMPLATE_KINDS)
  kind?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  page_size?: string;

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

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  parameters?: string[];

  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  report_parameters?: Record<string, boolean>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_default?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class GenerateStudentReportDto {
  @ApiPropertyOptional({ description: 'Single student_id for detailed profile report, or omit for batch/list report' })
  @IsOptional()
  @IsString()
  student_id?: string;

  @ApiPropertyOptional({ type: [String], description: 'Multiple student IDs to include in report' })
  @IsOptional()
  @IsArray()
  student_ids?: string[];

  @ApiPropertyOptional({ description: 'Specific document_template ID; uses default student_report template if omitted' })
  @IsOptional()
  @IsString()
  template_id?: string;

  @ApiPropertyOptional({ type: Object, description: 'Active list filters when generating department/section report' })
  @IsOptional()
  @IsObject()
  filters?: Record<string, any>;

  @ApiPropertyOptional({
    type: Object,
    description: 'Runtime parameter overrides for Profile Details Report Parameter Enhancement',
  })
  @IsOptional()
  @IsObject()
  report_parameters?: Record<string, boolean>;
}

export class GenerateProgressReportDto {
  @ApiProperty({ description: 'Student ID for academic progress report' })
  @IsString()
  student_id!: string;

  @ApiPropertyOptional({ description: 'Specific document_template ID; uses default result_report template if omitted' })
  @IsOptional()
  @IsString()
  template_id?: string;

  @ApiPropertyOptional({ description: 'Optional term_id filter' })
  @IsOptional()
  @IsString()
  term_id?: string;
}

export class BulkPrintCommunicationsDto {
  @ApiPropertyOptional({ type: [String], description: 'Selected message IDs to bulk print' })
  @IsOptional()
  @IsArray()
  message_ids?: string[];

  @ApiPropertyOptional({ description: 'Specific document_template ID for communication history print' })
  @IsOptional()
  @IsString()
  template_id?: string;

  @ApiPropertyOptional({ type: Object, description: 'Filters if printing all matching communications' })
  @IsOptional()
  @IsObject()
  filters?: Record<string, any>;
}

export class CreateStudentCustomFieldDto {
  @ApiPropertyOptional({ default: 'Academic' })
  @IsOptional()
  @IsString()
  section?: string;

  @ApiProperty()
  @IsString()
  key!: string;

  @ApiProperty()
  @IsString()
  label!: string;

  @ApiProperty({ enum: CUSTOM_FIELD_TYPES })
  @IsIn(CUSTOM_FIELD_TYPES)
  field_type!: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  options?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_required?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  max_length?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  sort_order?: number;
}

export class UpdateStudentCustomFieldDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  section?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  label?: string;

  @ApiPropertyOptional({ enum: CUSTOM_FIELD_TYPES })
  @IsOptional()
  @IsIn(CUSTOM_FIELD_TYPES)
  field_type?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  options?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_required?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  max_length?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  sort_order?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

// =========================================================================
// 8. ACCESS CONTROL & COMPLIANCE ENHANCEMENT DTOs (access_grant + policy)
// =========================================================================

export class UpdateStudentDetailsPolicyDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allowProfileEdit?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allowDocumentDownload?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  lockDefaultersLogin?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allowParentAccess?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  maskSensitiveFields?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showFeeInformationToFaculty?: boolean;
}

export class CreateStudentDetailsAccessGrantDto {
  @ApiPropertyOptional({ description: 'User ID receiving wider Student Details access' })
  @IsOptional()
  @IsString()
  user_id?: string;

  @ApiPropertyOptional({ description: 'Role ID receiving wider Student Details access' })
  @IsOptional()
  @IsString()
  role_id?: string;

  @ApiPropertyOptional({ default: 'student_details.all_sections' })
  @IsOptional()
  @IsString()
  screen?: string;

  @ApiPropertyOptional({
    type: Object,
    description: 'Scope JSONB: e.g. { "all": true } or { "department_ids": ["1"], "section_ids": ["2"] }',
  })
  @IsOptional()
  @IsObject()
  scope?: Record<string, any>;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  can_view?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  can_add?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  can_edit?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  can_delete?: boolean;
}
