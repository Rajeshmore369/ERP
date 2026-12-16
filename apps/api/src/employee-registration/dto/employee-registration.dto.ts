import {
  IsString,
  IsOptional,
  IsInt,
  IsBoolean,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsObject,
  IsEmail,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export const STAFF_TYPES = ['teaching', 'non_teaching', 'technical', 'supporting'] as const;
export type StaffType = (typeof STAFF_TYPES)[number];

// =========================================================================
// 1. EMPLOYEE DIRECTORY & REGISTRATION DTOs
// =========================================================================

export class CreateEmployeeDto {
  @ApiProperty({ example: 'Meera' })
  @IsString()
  @IsNotEmpty()
  first_name!: string;

  @ApiPropertyOptional({ example: 'Krishnamurthy' })
  @IsOptional()
  @IsString()
  last_name?: string;

  @ApiProperty({ example: 'meera.k@demo_auto.edu' })
  @IsEmail()
  email!: string;

  @ApiPropertyOptional({ example: '+91 9845012345' })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional({ example: 'female' })
  @IsOptional()
  @IsString()
  gender?: string;

  @ApiPropertyOptional({ example: '1988-04-12' })
  @IsOptional()
  @IsString()
  date_of_birth?: string;

  @ApiPropertyOptional({
    example: {
      line1: '18 Residency Road',
      district: 'Bengaluru Urban',
      taluka: 'Bengaluru North',
      city: 'Bengaluru',
      state: 'Karnataka',
      pincode: '560025',
    },
  })
  @IsOptional()
  @IsObject()
  address?: Record<string, any>;

  @ApiPropertyOptional({ description: 'Optional: auto-generated from number_series (employee_code) when omitted' })
  @IsOptional()
  @IsString()
  employee_code?: string;

  @ApiProperty({ enum: STAFF_TYPES, example: 'teaching' })
  @IsString()
  @IsIn(STAFF_TYPES)
  staff_type!: StaffType;

  @ApiPropertyOptional({ description: 'Academic department / branch (optional for non-teaching, technical, and supporting staff)' })
  @IsOptional()
  department_id?: number | string | null;

  @ApiProperty({ example: 'Assistant Professor' })
  @IsString()
  @IsNotEmpty()
  designation!: string;

  @ApiPropertyOptional()
  @IsOptional()
  designation_id?: number | string | null;

  @ApiPropertyOptional()
  @IsOptional()
  salutation_id?: number | string | null;

  @ApiPropertyOptional()
  @IsOptional()
  employee_role_id?: number | string | null;

  @ApiPropertyOptional()
  @IsOptional()
  appointment_type_id?: number | string | null;

  @ApiPropertyOptional({ enum: ['permanent', 'contract', 'visiting', 'adjunct'] })
  @IsOptional()
  @IsIn(['permanent', 'contract', 'visiting', 'adjunct'])
  employment_type?: string;

  @ApiPropertyOptional({ example: 'Assistant Professor' })
  @IsOptional()
  @IsString()
  cadre?: string;

  @ApiPropertyOptional({ example: '2026-06-01' })
  @IsOptional()
  @IsString()
  joined_on?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  left_on?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  reports_to_employee_id?: number | string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_key_person?: boolean;

  @ApiPropertyOptional({ example: 'meera.personal@gmail.com' })
  @IsOptional()
  @IsEmail()
  alt_otp_email?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  pf_number?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  bank_details?: Record<string, any>;

  @ApiPropertyOptional({ example: { specialization: 'Compiler Design', blood_group: 'O+' } })
  @IsOptional()
  @IsObject()
  custom_fields?: Record<string, any>;

  @ApiPropertyOptional({ description: 'Create app_user login in invited state (default true)' })
  @IsOptional()
  @IsBoolean()
  create_login?: boolean;
}

export class UpdateEmployeeDto {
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
  @IsEmail()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  gender?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  date_of_birth?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  address?: Record<string, any>;

  @ApiPropertyOptional({ enum: STAFF_TYPES })
  @IsOptional()
  @IsIn(STAFF_TYPES)
  staff_type?: StaffType;

  @ApiPropertyOptional()
  @IsOptional()
  department_id?: number | string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  designation?: string;

  @ApiPropertyOptional()
  @IsOptional()
  designation_id?: number | string | null;

  @ApiPropertyOptional()
  @IsOptional()
  salutation_id?: number | string | null;

  @ApiPropertyOptional()
  @IsOptional()
  employee_role_id?: number | string | null;

  @ApiPropertyOptional()
  @IsOptional()
  appointment_type_id?: number | string | null;

  @ApiPropertyOptional({ enum: ['permanent', 'contract', 'visiting', 'adjunct'] })
  @IsOptional()
  @IsIn(['permanent', 'contract', 'visiting', 'adjunct'])
  employment_type?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  cadre?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  joined_on?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  left_on?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  reports_to_employee_id?: number | string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_key_person?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  alt_otp_email?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  pf_number?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  bank_details?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  custom_fields?: Record<string, any>;
}

export class LockAccessDto {
  @ApiPropertyOptional({ example: 'Administrative compliance hold' })
  @IsOptional()
  @IsString()
  reason?: string;
}

export class BulkEmployeeIdsDto {
  @ApiProperty({ type: [Number], example: [1, 2] })
  @IsArray()
  employee_ids!: Array<number | string>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;
}

export class BulkUpdateAltEmailDto {
  @ApiProperty({ type: [Number] })
  @IsArray()
  employee_ids!: Array<number | string>;

  @ApiPropertyOptional({ example: 'otp.recovery@demo_auto.edu' })
  @IsOptional()
  @IsEmail()
  alt_otp_email?: string | null;
}

export class BulkUpdateDepartmentDto {
  @ApiProperty({ type: [Number] })
  @IsArray()
  employee_ids!: Array<number | string>;

  @ApiPropertyOptional()
  @IsOptional()
  department_id?: number | string | null;
}

export class BulkInstitutionActivityDto {
  @ApiProperty({ type: [Number] })
  @IsArray()
  employee_ids!: Array<number | string>;

  @ApiProperty()
  @IsNotEmpty()
  linked_institution_id!: number | string;

  @ApiPropertyOptional({ enum: ['link', 'transfer'], default: 'link' })
  @IsOptional()
  @IsIn(['link', 'transfer'])
  kind?: 'link' | 'transfer';

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_default_branch?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  effective_from?: string;
}

export class SetPasswordFromLinkDto {
  @ApiProperty({ description: 'One-time password setup token sent via Resend email link' })
  @IsString()
  @IsNotEmpty()
  token!: string;

  @ApiProperty({ example: 'Campus@2026Strong!' })
  @IsString()
  @IsNotEmpty()
  newPassword!: string;
}

export class OnlineFacultyRegistrationDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  registration_token!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  first_name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  last_name?: string;

  @ApiProperty()
  @IsEmail()
  email!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiProperty({ enum: STAFF_TYPES })
  @IsIn(STAFF_TYPES)
  staff_type!: StaffType;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  designation!: string;

  @ApiPropertyOptional()
  @IsOptional()
  department_id?: number | string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  address?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  custom_fields?: Record<string, any>;
}

export class ImportCsvRowsDto {
  @ApiPropertyOptional({ enum: ['insert', 'update', 'upsert'], default: 'insert' })
  @IsOptional()
  @IsIn(['insert', 'update', 'upsert'])
  mode?: 'insert' | 'update' | 'upsert';

  @ApiPropertyOptional({ description: 'Raw CSV content string' })
  @IsOptional()
  @IsString()
  csvContent?: string;

  @ApiPropertyOptional({ description: 'Parsed array of row objects' })
  @IsOptional()
  @IsArray()
  rows?: Array<Record<string, any>>;
}

// =========================================================================
// 2. EMPLOYEE INSTITUTION LINKS
// =========================================================================

export class CreateInstitutionLinkDto {
  @ApiProperty()
  @IsNotEmpty()
  employee_id!: number | string;

  @ApiProperty()
  @IsNotEmpty()
  linked_institution_id!: number | string;

  @ApiPropertyOptional({ enum: ['link', 'transfer'], default: 'link' })
  @IsOptional()
  @IsIn(['link', 'transfer'])
  kind?: 'link' | 'transfer';

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_default_branch?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  effective_from?: string;
}

export class UpdateInstitutionLinkDto {
  @ApiPropertyOptional({ enum: ['link', 'transfer'] })
  @IsOptional()
  @IsIn(['link', 'transfer'])
  kind?: 'link' | 'transfer';

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_default_branch?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  effective_from?: string;
}

// =========================================================================
// 3. SETTINGS: LOOKUPS, DEPARTMENTS, CUSTOM FIELDS, LIFECYCLE CHECKLISTS
// =========================================================================

export class UpsertLookupSettingDto {
  @ApiProperty({ enum: ['designation', 'salutation', 'employee_role', 'appointment_type'] })
  @IsIn(['designation', 'salutation', 'employee_role', 'appointment_type'])
  list_code!: string;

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
  @IsInt()
  sort_order?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_key_person_role?: boolean;
}

export class SetKeyPersonRoleDto {
  @ApiProperty()
  @IsBoolean()
  is_key_person_role!: boolean;
}

export class UpsertDepartmentSettingDto {
  @ApiProperty({ example: 'MECH' })
  @IsString()
  @IsNotEmpty()
  code!: string;

  @ApiProperty({ example: 'Mechanical Engineering' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({ enum: ['academic', 'administrative'], default: 'academic' })
  @IsOptional()
  @IsIn(['academic', 'administrative'])
  kind?: string;

  @ApiPropertyOptional()
  @IsOptional()
  head_employee_id?: number | string | null;
}

export class UpsertCustomFieldDefDto {
  @ApiProperty({ example: 'Academic' })
  @IsString()
  @IsNotEmpty()
  section!: string;

  @ApiProperty({ example: 'orcid_id' })
  @IsString()
  @IsNotEmpty()
  key!: string;

  @ApiProperty({ example: 'ORCID Research Identifier' })
  @IsString()
  @IsNotEmpty()
  label!: string;

  @ApiProperty({ enum: ['text', 'textarea', 'number', 'decimal', 'date', 'select', 'multiselect', 'checkbox', 'radio', 'file', 'email', 'phone', 'url'], default: 'text' })
  @IsIn(['text', 'textarea', 'number', 'decimal', 'date', 'select', 'multiselect', 'checkbox', 'radio', 'file', 'email', 'phone', 'url'])
  field_type!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  options?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_required?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  sort_order?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class CreateLifecycleChecklistDto {
  @ApiProperty({ enum: ['onboarding', 'offboarding'] })
  @IsIn(['onboarding', 'offboarding'])
  kind!: 'onboarding' | 'offboarding';

  @ApiProperty({ example: 'Teaching Faculty On-Boarding Checklist' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({ description: 'Step 1: Configure Role' })
  @IsOptional()
  @IsString()
  role_code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  role_label?: string;

  @ApiPropertyOptional({ description: 'Number of sections in template' })
  @IsOptional()
  @IsInt()
  @Min(1)
  section_count?: number;

  @ApiPropertyOptional({ description: 'Step 2: Configure Sections and ordered items' })
  @IsOptional()
  @IsArray()
  sections?: Array<{
    title: string;
    steps: Array<{ key: string; label: string; owner_role?: string }>;
  }>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  header_html?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  footer_html?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @ApiPropertyOptional({ description: 'Direct JSONB items payload if caller sends raw items' })
  @IsOptional()
  items?: any;
}

export class UpdateLifecycleChecklistDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  role_code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  role_label?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  section_count?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  sections?: Array<{
    title: string;
    steps: Array<{ key: string; label: string; owner_role?: string }>;
  }>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  header_html?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  footer_html?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  items?: any;
}

// =========================================================================
// 4. LIFECYCLE TASKS, DOCUMENT REQUESTS (FORM 16), INCIDENTS, HEALTH, POLICIES
// =========================================================================

export class CreateLifecycleTaskDto {
  @ApiProperty()
  @IsNotEmpty()
  employee_id!: number | string;

  @ApiProperty()
  @IsNotEmpty()
  checklist_id!: number | string;

  @ApiPropertyOptional({ description: 'Specific item_key, or omit when assigning all checklist steps' })
  @IsOptional()
  @IsString()
  item_key?: string;

  @ApiPropertyOptional()
  @IsOptional()
  owner_user_id?: number | string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  done?: boolean;
}

export class UpdateLifecycleTaskDto {
  @ApiPropertyOptional()
  @IsOptional()
  owner_user_id?: number | string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  done?: boolean;
}

export class CreateDocumentRequestDto {
  @ApiPropertyOptional({ description: 'Optional for self-service (defaults to signed-in employee)' })
  @IsOptional()
  employee_id?: number | string;

  @ApiProperty({ example: 'form16', description: 'form16, salary_certificate, experience, noc' })
  @IsString()
  @IsNotEmpty()
  doc_type!: string;

  @ApiPropertyOptional({ example: '2025-26' })
  @IsOptional()
  @IsString()
  financial_year?: string;
}

export class UploadDocumentRequestFileDto {
  @ApiProperty({ example: 'Form16_FY2025_26_EMP0200.pdf' })
  @IsString()
  @IsNotEmpty()
  file_name!: string;

  @ApiPropertyOptional({ example: 'application/pdf' })
  @IsOptional()
  @IsString()
  mime_type?: string;

  @ApiPropertyOptional({ example: 184320 })
  @IsOptional()
  @IsInt()
  size_bytes?: number;

  @ApiPropertyOptional({ enum: ['uploaded', 'rejected'] })
  @IsOptional()
  @IsIn(['uploaded', 'rejected'])
  status?: 'uploaded' | 'rejected';
}

export class UploadPersonDocumentDto {
  @ApiProperty({ example: 'Ph.D Degree Certificate' })
  @IsString()
  @IsNotEmpty()
  title!: string;

  @ApiProperty({ example: 'phd_certificate.pdf' })
  @IsString()
  @IsNotEmpty()
  file_name!: string;

  @ApiPropertyOptional({ example: 'application/pdf' })
  @IsOptional()
  @IsString()
  mime_type?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  size_bytes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  document_type_id?: number | string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remarks?: string;
}

export class CreateIncidentReportDto {
  @ApiProperty()
  @IsNotEmpty()
  against_employee_id!: number | string;

  @ApiProperty({ example: '2026-07-10' })
  @IsString()
  @IsNotEmpty()
  occurred_on!: string;

  @ApiProperty({ example: 'code_of_conduct' })
  @IsString()
  @IsNotEmpty()
  category!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  description!: string;

  @ApiPropertyOptional({ enum: ['open', 'investigating', 'action_taken', 'closed'] })
  @IsOptional()
  @IsIn(['open', 'investigating', 'action_taken', 'closed'])
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  action_taken?: string;
}

export class UpdateIncidentReportDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: ['open', 'investigating', 'action_taken', 'closed'] })
  @IsOptional()
  @IsIn(['open', 'investigating', 'action_taken', 'closed'])
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  action_taken?: string;
}

export class CreateDisciplinaryCaseDto {
  @ApiProperty()
  @IsNotEmpty()
  subject_person_id!: number | string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  summary!: string;

  @ApiPropertyOptional()
  @IsOptional()
  committee_id?: number | string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  outcome?: string;

  @ApiPropertyOptional({ enum: ['open', 'hearing', 'closed'] })
  @IsOptional()
  @IsIn(['open', 'hearing', 'closed'])
  status?: string;
}

export class UpdateDisciplinaryCaseDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  summary?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  outcome?: string;

  @ApiPropertyOptional({ enum: ['open', 'hearing', 'closed'] })
  @IsOptional()
  @IsIn(['open', 'hearing', 'closed'])
  status?: string;
}

export class CreateHealthCheckupDto {
  @ApiProperty()
  @IsNotEmpty()
  person_id!: number | string;

  @ApiProperty({ example: '2026-07-01' })
  @IsString()
  @IsNotEmpty()
  checked_on!: string;

  @ApiProperty({ example: 'annual_medical' })
  @IsString()
  @IsNotEmpty()
  kind!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  findings?: string;

  @ApiPropertyOptional({ enum: ['fit', 'fit_with_restrictions', 'unfit'] })
  @IsOptional()
  @IsIn(['fit', 'fit_with_restrictions', 'unfit'])
  fitness?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  next_due_on?: string;
}

export class UpdateHealthCheckupDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  checked_on?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  kind?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  findings?: string;

  @ApiPropertyOptional({ enum: ['fit', 'fit_with_restrictions', 'unfit'] })
  @IsOptional()
  @IsIn(['fit', 'fit_with_restrictions', 'unfit'])
  fitness?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  next_due_on?: string;
}

export class CreateHrPolicyDto {
  @ApiProperty({ example: 'Faculty Research Consultancy Policy' })
  @IsString()
  @IsNotEmpty()
  title!: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  version?: number;

  @ApiProperty({ example: '2026-08-01' })
  @IsString()
  @IsNotEmpty()
  effective_from!: string;

  @ApiPropertyOptional({ enum: ['draft', 'pending_approval', 'approved', 'rejected', 'inactive'] })
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  file_name?: string;
}

export class UpdateHrPolicyDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  version?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  effective_from?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;
}

export class WorkflowDecisionDto {
  @ApiProperty({ enum: ['approved', 'rejected', 'partially_approved'] })
  @IsIn(['approved', 'rejected', 'partially_approved'])
  decision!: 'approved' | 'rejected' | 'partially_approved';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remark?: string;

  @ApiPropertyOptional({ description: 'Exact decimal string for approved budget amount (e.g. "350000.00")' })
  @IsOptional()
  @IsString()
  amount_approved?: string;
}

// =========================================================================
// 5. RECRUITMENT REQUESTS & STAFF REQUISITIONS, BUDGET REQUESTS, TEMPLATES
// =========================================================================

export class CreateRecruitmentRequestDto {
  @ApiPropertyOptional({ enum: ['recruitment', 'staff_requisition'], default: 'recruitment' })
  @IsOptional()
  @IsIn(['recruitment', 'staff_requisition'])
  kind?: 'recruitment' | 'staff_requisition';

  @ApiPropertyOptional()
  @IsOptional()
  department_id?: number | string | null;

  @ApiPropertyOptional()
  @IsOptional()
  designation_id?: number | string | null;

  @ApiProperty({ example: 2 })
  @IsInt()
  @Min(1)
  positions!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  qualification?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  justification?: string;

  @ApiPropertyOptional({ example: '2026-09-01' })
  @IsOptional()
  @IsString()
  needed_by?: string;

  @ApiPropertyOptional({ enum: ['draft', 'submitted'] })
  @IsOptional()
  @IsIn(['draft', 'submitted'])
  status?: 'draft' | 'submitted';
}

export class UpdateRecruitmentRequestDto {
  @ApiPropertyOptional({ enum: ['recruitment', 'staff_requisition'] })
  @IsOptional()
  @IsIn(['recruitment', 'staff_requisition'])
  kind?: 'recruitment' | 'staff_requisition';

  @ApiPropertyOptional()
  @IsOptional()
  department_id?: number | string | null;

  @ApiPropertyOptional()
  @IsOptional()
  designation_id?: number | string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  positions?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  qualification?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  justification?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  needed_by?: string;

  @ApiPropertyOptional({ enum: ['draft', 'submitted', 'approved', 'rejected', 'filled'] })
  @IsOptional()
  @IsIn(['draft', 'submitted', 'approved', 'rejected', 'filled'])
  status?: string;
}

export class CreateBudgetRequestDto {
  @ApiPropertyOptional({ description: 'Defaults to active academic year if omitted' })
  @IsOptional()
  academic_year_id?: number | string;

  @ApiPropertyOptional()
  @IsOptional()
  department_id?: number | string | null;

  @ApiProperty({ example: 'Robotics & Mechatronics Lab Kit Procurement' })
  @IsString()
  @IsNotEmpty()
  title!: string;

  @ApiProperty({ example: 'equipment' })
  @IsString()
  @IsNotEmpty()
  head!: string;

  @ApiProperty({ example: '250000.00', description: 'Exact NUMERIC(14,2) decimal string in INR' })
  @IsString()
  @IsNotEmpty()
  amount_requested!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  purpose?: string;

  @ApiPropertyOptional({ enum: ['draft', 'submitted'], default: 'submitted' })
  @IsOptional()
  @IsIn(['draft', 'submitted'])
  status?: 'draft' | 'submitted';
}

export class UpdateBudgetRequestDto {
  @ApiPropertyOptional()
  @IsOptional()
  department_id?: number | string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  head?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  amount_requested?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  amount_utilised?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  purpose?: string;

  @ApiPropertyOptional({ enum: ['draft', 'submitted', 'approved', 'partially_approved', 'rejected'] })
  @IsOptional()
  @IsIn(['draft', 'submitted', 'approved', 'partially_approved', 'rejected'])
  status?: string;
}

export class UpdateEmployeePrintTemplateDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ enum: ['A4', 'A5', 'Letter'] })
  @IsOptional()
  @IsString()
  page_size?: string;

  @ApiPropertyOptional({ enum: ['portrait', 'landscape'] })
  @IsOptional()
  @IsString()
  orientation?: string;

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

export class RenderEmployeePdfDto {
  @ApiPropertyOptional({ enum: ['activity_logs', 'registered_employees', 'joined_relieved', 'location_report'] })
  @IsOptional()
  @IsString()
  report_code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  filters?: Record<string, any>;
}
