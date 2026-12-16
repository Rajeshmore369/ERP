import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

// =========================================================================
// 1. REGISTERED STUDENTS, GUARDIANS & CUSTOM FIELDS DTOs
// =========================================================================

export class GuardianInputDto {
  @ApiProperty({ example: 'Ramesh' })
  @IsString()
  @IsNotEmpty()
  first_name!: string;

  @ApiPropertyOptional({ example: 'Deshmukh' })
  @IsOptional()
  @IsString()
  last_name?: string;

  @ApiProperty({ example: 'Father' })
  @IsString()
  @IsNotEmpty()
  relation!: string;

  @ApiPropertyOptional({ example: 'parent@example.edu' })
  @IsOptional()
  @IsString()
  email?: string;

  @ApiPropertyOptional({ example: '+919845001122' })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional({ example: 'Engineer' })
  @IsOptional()
  @IsString()
  occupation?: string;

  @ApiPropertyOptional({ example: '650000.00' })
  @IsOptional()
  @IsString()
  annual_income?: string;
}

export class RegisterStudentDto {
  @ApiProperty({ example: 'Aarav', maxLength: 250 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(250)
  first_name!: string;

  @ApiPropertyOptional({ example: "D'Souza-Patil", maxLength: 250 })
  @IsOptional()
  @IsString()
  @MaxLength(250)
  last_name?: string;

  @ApiPropertyOptional({ example: 'आरव देशमुख' })
  @IsOptional()
  @IsString()
  regional_name?: string;

  @ApiPropertyOptional({ example: 'male' })
  @IsOptional()
  @IsString()
  gender?: string;

  @ApiPropertyOptional({ example: '2008-05-14' })
  @IsOptional()
  @IsString()
  date_of_birth?: string;

  @ApiPropertyOptional({ example: 'aarav.student@demo.edu' })
  @IsOptional()
  @IsString()
  email?: string;

  @ApiPropertyOptional({ example: '+919845011223' })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional({ example: '12, Residency Road, Ashok Nagar', maxLength: 400 })
  @IsOptional()
  @IsString()
  @MaxLength(400)
  address_line?: string;

  @ApiPropertyOptional({ example: 'Bengaluru Urban' })
  @IsOptional()
  @IsString()
  district?: string;

  @ApiPropertyOptional({ example: 'Bengaluru' })
  @IsOptional()
  @IsString()
  city?: string;

  @ApiPropertyOptional({ example: 'Karnataka' })
  @IsOptional()
  @IsString()
  state?: string;

  @ApiPropertyOptional({ example: '560025' })
  @IsOptional()
  @IsString()
  pincode?: string;

  @ApiPropertyOptional({ example: 'A+' })
  @IsOptional()
  @IsString()
  blood_group?: string;

  @ApiPropertyOptional({ example: 'Indian' })
  @IsOptional()
  @IsString()
  nationality?: string;

  @ApiPropertyOptional({ example: 'Karnataka' })
  @IsOptional()
  @IsString()
  domicile_state?: string;

  @ApiPropertyOptional({ example: 'general' })
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_differently_abled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_lateral_entry?: boolean;

  @ApiPropertyOptional({ example: '2026-07-01' })
  @IsOptional()
  @IsString()
  admitted_on?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  program_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  academic_year_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  section_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  admission_series_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  grn_series_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  admission_no?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  grn_no?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  erp_id?: string;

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
  enrollment_no?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  roll_no?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  serial_no?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  admission_type_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  admission_batch_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  student_type_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  payment_category_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  religion_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  caste_category_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  custom_fields?: Record<string, any>;

  @ApiPropertyOptional({ type: () => GuardianInputDto })
  @IsOptional()
  guardian?: GuardianInputDto;

  @ApiPropertyOptional({ description: 'Override intake capacity when allow_override is true and user has override permission' })
  @IsOptional()
  @IsBoolean()
  override_intake?: boolean;
}

export class UpdateRegisteredStudentDto extends RegisterStudentDto {
  @ApiPropertyOptional({ enum: ['active', 'passed_out', 'dropped', 'rusticated', 'on_hold'] })
  @IsOptional()
  @IsString()
  status?: string;
}

export class CancelAdmissionDto {
  @ApiProperty({ example: 'Student withdrew admission before commencement of classes' })
  @IsString()
  @IsNotEmpty()
  reason!: string;
}

export class ToggleStudentAccessLockDto {
  @ApiProperty()
  @IsBoolean()
  locked!: boolean;

  @ApiProperty({ description: 'Mandatory remarks for locking/unlocking student access' })
  @IsString()
  @IsNotEmpty()
  remarks!: string;
}

export class ImportStudentsCsvDto {
  @ApiProperty({ description: 'CSV or Excel-exported TSV/CSV content' })
  @IsString()
  @IsNotEmpty()
  csvContent!: string;

  @ApiPropertyOptional({ enum: ['insert', 'update', 'upsert'], default: 'insert' })
  @IsOptional()
  @IsIn(['insert', 'update', 'upsert'])
  mode?: 'insert' | 'update' | 'upsert';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  program_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  academic_year_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  section_id?: string;
}

export class CreateAdmissionCustomFieldDto {
  @ApiPropertyOptional({ example: 'Personal' })
  @IsOptional()
  @IsString()
  section?: string;

  @ApiProperty({ example: 'mother_tongue' })
  @IsString()
  @IsNotEmpty()
  key!: string;

  @ApiProperty({ example: 'Mother Tongue' })
  @IsString()
  @IsNotEmpty()
  label!: string;

  @ApiProperty({ example: 'text' })
  @IsString()
  @IsNotEmpty()
  field_type!: string;

  @ApiPropertyOptional()
  @IsOptional()
  options?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_required?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  max_length?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  sort_order?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class ReorderCustomFieldsDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  orderedIds!: string[];
}

export class CreateGuardianDto extends GuardianInputDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  student_id!: string;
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
  @IsString()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  occupation?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  annual_income?: string;
}

// =========================================================================
// 2. GROUPS, BATCHES, SEMESTERS, SUBGROUPS & BULK OPERATIONS DTOs
// =========================================================================

export class CreateParentGroupProgramDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  department_id!: string;

  @ApiProperty({ example: 'BTECH-AI' })
  @IsString()
  @IsNotEmpty()
  code!: string;

  @ApiProperty({ example: 'B.Tech Artificial Intelligence & Data Science' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({ enum: ['ug', 'pg', 'diploma', 'phd', 'school', 'certificate'], default: 'ug' })
  @IsOptional()
  @IsString()
  level?: string;

  @ApiPropertyOptional({ example: 8 })
  @IsOptional()
  @IsInt()
  duration_terms?: number;

  @ApiPropertyOptional({ example: 60 })
  @IsOptional()
  @IsInt()
  sanctioned_intake?: number;
}

export class UpdateParentGroupProgramDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  duration_terms?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  sanctioned_intake?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class CreateBatchDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  program_id!: string;

  @ApiProperty({ example: 2026 })
  @IsInt()
  start_year!: number;

  @ApiProperty({ example: 2030 })
  @IsInt()
  end_year!: number;
}

export class UpdateBatchDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  start_year?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  end_year?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class CreateSemesterGroupDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  batch_id!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  academic_year_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  term_id?: string;

  @ApiPropertyOptional({ example: 'Semester 2' })
  @IsOptional()
  @IsString()
  term_name?: string;

  @ApiPropertyOptional({ example: 2 })
  @IsOptional()
  @IsInt()
  term_seq?: number;

  @ApiProperty({ example: 'Division A' })
  @IsString()
  @IsNotEmpty()
  section_name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  class_teacher_id?: string;
}

export class ToggleGroupActiveDto {
  @ApiProperty()
  @IsBoolean()
  is_active!: boolean;
}

export class CreateSubgroupDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  section_id!: string;

  @ApiProperty({ example: 'Practical Batch P1' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({ enum: ['practical', 'tutorial', 'elective', 'other'], default: 'practical' })
  @IsOptional()
  @IsIn(['practical', 'tutorial', 'elective', 'other'])
  kind?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpdateSubgroupDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ enum: ['practical', 'tutorial', 'elective', 'other'] })
  @IsOptional()
  @IsIn(['practical', 'tutorial', 'elective', 'other'])
  kind?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class AssignSubgroupStudentsDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  student_ids!: string[];
}

export class BulkGroupStudentsActionDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  student_ids!: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  section_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  target_section_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  target_program_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  target_institution_code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  student_type_id?: string;

  @ApiPropertyOptional({ type: [String], description: 'Academic year IDs for multi-year student type update' })
  @IsOptional()
  @IsArray()
  academic_year_ids?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;
}

export class BulkPrnUpdateDto {
  @ApiProperty({ description: 'Array of { student_id, prn, enrollment_no? }' })
  @IsArray()
  updates!: Array<{ student_id: string; prn: string; enrollment_no?: string }>;
}

// =========================================================================
// 3. YEAR-WISE INTAKE DTOs
// =========================================================================

export class CreateIntakeCapacityDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  academic_year_id!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  program_id!: string;

  @ApiPropertyOptional({ description: 'NULL/omitted means overall programme seat limit; otherwise caste_category lookup_value ID' })
  @IsOptional()
  @IsString()
  category_id?: string;

  @ApiProperty({ example: 60 })
  @IsInt()
  @Min(0)
  seats!: number;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  allow_override?: boolean;
}

export class UpdateIntakeCapacityDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  seats?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allow_override?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category_id?: string | null;
}

// =========================================================================
// 4. ENQUIRY / ADMISSION FORMS, RESPONSES, OTP, MERIT LISTS & APPLICATIONS
// =========================================================================

export class CreateFormCategoryDto {
  @ApiProperty({ example: 'UG Admission Forms' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({ enum: ['public', 'learner', 'employee', 'any'], default: 'public' })
  @IsOptional()
  @IsIn(['public', 'learner', 'employee', 'any'])
  audience?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpdateFormCategoryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ enum: ['public', 'learner', 'employee', 'any'] })
  @IsOptional()
  @IsIn(['public', 'learner', 'employee', 'any'])
  audience?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class CreateAdmissionFormDto {
  @ApiProperty({ enum: ['admission_enquiry', 'generic'], default: 'admission_enquiry' })
  @IsIn(['admission_enquiry', 'generic'])
  purpose!: 'admission_enquiry' | 'generic';

  @ApiProperty({ example: 'UG First Year Admission Form 2026-27' })
  @IsString()
  @IsNotEmpty()
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category_id?: string;

  @ApiPropertyOptional({ enum: ['public', 'students', 'employees'], default: 'public' })
  @IsOptional()
  @IsIn(['public', 'students', 'employees'])
  audience?: string;

  @ApiPropertyOptional({ description: 'Form schema JSON with fields, template_code (template_1 | template_2 | template_3), require_aadhaar_otp' })
  @IsOptional()
  @IsObject()
  schema?: Record<string, any>;

  @ApiPropertyOptional({ description: 'Optional sample template identifier (template_1 | template_2 | template_3)' })
  @IsOptional()
  @IsString()
  template_code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  require_otp?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  require_aadhaar_otp?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  public_slug?: string;

  @ApiPropertyOptional({ enum: ['draft', 'open', 'closed'], default: 'open' })
  @IsOptional()
  @IsIn(['draft', 'open', 'closed'])
  status?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  program_ids?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  academic_year_id?: string;

  @ApiPropertyOptional({ example: '500.00' })
  @IsOptional()
  @IsString()
  fee_amount?: string;

  @ApiPropertyOptional({ example: 'Registration Completed Successfully' })
  @IsOptional()
  @IsString()
  confirmation_message?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  receipt_template_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  letter_template_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  header_template_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpdateAdmissionFormDto extends CreateAdmissionFormDto {}

export class BulkToggleFormFieldsDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  field_keys!: string[];

  @ApiProperty()
  @IsBoolean()
  is_active!: boolean;
}

export class CreateFormStatusDefDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  form_id!: string;

  @ApiProperty({ example: 'Document Verified' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({ example: '#1F7A4D' })
  @IsOptional()
  @IsString()
  colour?: string;

  @ApiPropertyOptional({ example: 2 })
  @IsOptional()
  @IsInt()
  seq?: number;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  approver_user_ids?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allows_edit?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_final?: boolean;
}

export class UpdateFormStatusDefDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  colour?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  seq?: number;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  approver_user_ids?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allows_edit?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_final?: boolean;
}

export class SendPublicOtpDto {
  @ApiProperty({ enum: ['enquiry_form', 'aadhaar_kyc'] })
  @IsIn(['enquiry_form', 'aadhaar_kyc'])
  purpose!: 'enquiry_form' | 'aadhaar_kyc';

  @ApiProperty({ example: '+919845012345' })
  @IsString()
  @IsNotEmpty()
  target!: string;
}

export class VerifyPublicOtpDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  challenge_id!: string;

  @ApiProperty({ example: '123456' })
  @IsString()
  @IsNotEmpty()
  code!: string;
}

export class SubmitPublicFormDto {
  @ApiProperty()
  @IsObject()
  answers!: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  mobile_otp_challenge_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  aadhaar_otp_challenge_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  gateway_order_id?: string;
}

export class VerifyRazorpayPaymentDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  provider_order_id!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  provider_payment_id!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  signature!: string;
}

export class CreateFormResponseDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  form_id!: string;

  @ApiProperty()
  @IsObject()
  answers!: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  student_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  amount_due?: string;
}

export class UpdateFormResponseDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  answers?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  amount_due?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  transaction_ref?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  payment_status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remark?: string;
}

export class RegisterResponseAsStudentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  program_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  academic_year_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  section_id?: string;

  @ApiPropertyOptional({ description: 'Student Admission Type Selection During Online Response Registration' })
  @IsOptional()
  @IsString()
  admission_type_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  admission_batch_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  student_type_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  payment_category_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  caste_category_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  religion_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  admission_series_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  grn_series_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  override_intake?: boolean;
}

export class SendResponseMailDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  template_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  subject?: string;

  @ApiProperty({ example: 'Dear Applicant, your document verification is scheduled.' })
  @IsString()
  @IsNotEmpty()
  body!: string;

  @ApiPropertyOptional({ enum: ['email', 'whatsapp', 'sms'], default: 'email' })
  @IsOptional()
  @IsIn(['email', 'whatsapp', 'sms'])
  channel?: 'email' | 'whatsapp' | 'sms';
}

export class CreateMeritListDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  program_id!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  academic_year_id!: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  round?: number;

  @ApiPropertyOptional({ example: 'Open Merit' })
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  rule?: Record<string, any>;

  @ApiPropertyOptional({ enum: ['draft', 'published', 'closed'], default: 'draft' })
  @IsOptional()
  @IsIn(['draft', 'published', 'closed'])
  status?: string;
}

export class UpdateMeritListDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  round?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  rule?: Record<string, any>;

  @ApiPropertyOptional({ enum: ['draft', 'published', 'closed'] })
  @IsOptional()
  @IsIn(['draft', 'published', 'closed'])
  status?: string;
}

export class AddMeritListEntryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  enquiry_id?: string;

  @ApiPropertyOptional({ description: 'Form response ID; automatically resolves or creates admission_enquiry link' })
  @IsOptional()
  @IsString()
  form_response_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  rank?: number;

  @ApiProperty({ example: 92.5 })
  @IsNumber()
  score!: number;

  @ApiPropertyOptional({ enum: ['pending', 'offered', 'accepted', 'declined', 'waitlisted'], default: 'pending' })
  @IsOptional()
  @IsIn(['pending', 'offered', 'accepted', 'declined', 'waitlisted'])
  decision?: string;
}

export class UpdateMeritListEntryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  rank?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  score?: number;

  @ApiPropertyOptional({ enum: ['pending', 'offered', 'accepted', 'declined', 'waitlisted'] })
  @IsOptional()
  @IsIn(['pending', 'offered', 'accepted', 'declined', 'waitlisted'])
  decision?: string;
}

export class CreateFormAssignmentDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  form_id!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  student_id?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  student_ids?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  section_id?: string;

  @ApiPropertyOptional({ example: '2027-01-15' })
  @IsOptional()
  @IsString()
  due_on?: string;
}

// =========================================================================
// 5. PROFILE TEMPLATES, CHANGE REQUESTS & DOCUMENTS DTOs
// =========================================================================

export class CreateProfileTemplateDto {
  @ApiProperty({ example: 'UG Engineering Student Profile' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({ enum: ['student', 'employee'], default: 'student' })
  @IsOptional()
  @IsIn(['student', 'employee'])
  applies_to?: 'student' | 'employee';

  @ApiProperty({ description: 'Sections and fields JSON structure' })
  @IsObject()
  fields!: Record<string, any>;
}

export class UpdateProfileTemplateDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  fields?: Record<string, any>;
}

export class AssignProfileTemplateDto {
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  student_ids?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  section_id?: string;
}

export class CreateProfileChangeRequestDto {
  @ApiPropertyOptional({ description: 'Optional person_id for admin creation; omitted on Student Web (resolved from current user)' })
  @IsOptional()
  @IsString()
  person_id?: string;

  @ApiProperty()
  @IsObject()
  changes!: Record<string, any>;
}

export class ReviewProfileChangeRequestDto {
  @ApiProperty({ enum: ['approved', 'rejected'] })
  @IsIn(['approved', 'rejected'])
  decision!: 'approved' | 'rejected';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remark?: string;
}

export class CreatePersonDocumentDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  person_id!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  document_type_id?: string;

  @ApiProperty({ example: 'Class 12 Original Marksheet' })
  @IsString()
  @IsNotEmpty()
  title!: string;

  @ApiPropertyOptional({ example: 'hsc_marksheet.pdf' })
  @IsOptional()
  @IsString()
  file_name?: string;

  @ApiPropertyOptional({ example: 'application/pdf' })
  @IsOptional()
  @IsString()
  mime_type?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  content_base64?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  form_response_id?: string;

  @ApiPropertyOptional({ enum: ['requested', 'uploaded', 'verified', 'rejected'], default: 'uploaded' })
  @IsOptional()
  @IsIn(['requested', 'uploaded', 'verified', 'rejected'])
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remarks?: string;
}

export class VerifyPersonDocumentDto {
  @ApiProperty({ enum: ['verified', 'rejected', 'requested', 'uploaded'] })
  @IsIn(['verified', 'rejected', 'requested', 'uploaded'])
  status!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remarks?: string;
}

export class UploadStudentPhotoDto {
  @ApiProperty({ enum: ['upload', 'webcam', 'bulk_url'], default: 'upload' })
  @IsIn(['upload', 'webcam', 'bulk_url'])
  method!: string;

  @ApiProperty({ example: 'student_passport_photo.jpg' })
  @IsString()
  @IsNotEmpty()
  file_name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  mime_type?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  data_url?: string;
}

// =========================================================================
// 6. SETTINGS, TEMPLATES, SERIES, INTEGRATION & REPORTS DTOs
// =========================================================================

export class UpsertAdmissionLookupDto {
  @ApiProperty({
    enum: [
      'admission_type',
      'admission_batch',
      'admission_status',
      'caste_category',
      'payment_category',
      'religion',
      'student_type',
      'document_type',
      'blood_group',
      'nationality',
    ],
  })
  @IsString()
  @IsNotEmpty()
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
  @IsString()
  parent_id?: string | null;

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
  @IsObject()
  meta?: Record<string, any>;
}

export class UpsertAdmissionSeriesDto {
  @ApiProperty({ enum: ['admission', 'grn', 'student_erp_id', 'other'], default: 'admission' })
  @IsIn(['admission', 'grn', 'student_erp_id', 'other'])
  purpose!: string;

  @ApiProperty({ example: 'UG/PG Combined Admission Series 2026' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({ example: 'ADM-26-' })
  @IsOptional()
  @IsString()
  prefix?: string;

  @ApiPropertyOptional({ example: '' })
  @IsOptional()
  @IsString()
  suffix?: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  next_number?: number;

  @ApiPropertyOptional({ example: 4 })
  @IsOptional()
  @IsInt()
  @Min(0)
  pad_to?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  academic_year_id?: string | null;

  @ApiPropertyOptional({ type: [String], description: 'Single admission series can serve multiple programs' })
  @IsOptional()
  @IsArray()
  program_ids?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpsertAdmissionDocumentTemplateDto {
  @ApiProperty({
    enum: ['admission_letter', 'admission_receipt', 'report_header_footer', 'student_report', 'email', 'other'],
  })
  @IsString()
  @IsNotEmpty()
  kind!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({ example: 'A4' })
  @IsOptional()
  @IsString()
  page_size?: string;

  @ApiPropertyOptional({ enum: ['portrait', 'landscape'], default: 'portrait' })
  @IsOptional()
  @IsIn(['portrait', 'landscape'])
  orientation?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  body_html?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  layout?: Record<string, any>;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  parameters?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_default?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpsertAdmissionMessageTemplateDto {
  @ApiProperty({ enum: ['email', 'sms', 'whatsapp', 'push'] })
  @IsIn(['email', 'sms', 'whatsapp', 'push'])
  channel!: string;

  @ApiProperty({ maxLength: 250, description: 'Email template title character limit increased up to 250 characters' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(250)
  name!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  body!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  dlt_template_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sender_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_approved?: boolean;
}

export class UpdateAdmissionsSettingsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  online_confirmation_message?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  enable_email_acknowledgment?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  enable_whatsapp_acknowledgment?: boolean;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  automated_faculty_alert_emails?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  require_mobile_otp_default?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  enable_aadhaar_otp_kyc?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  resequence_roll_numbers_on_cancel?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  attachment_customization_enquiry_only?: boolean;

  @ApiPropertyOptional({ enum: ['first_last', 'last_first'] })
  @IsOptional()
  @IsString()
  student_name_display_format?: string;
}

export class CreateAdmissionApiKeyDto {
  @ApiProperty({ example: 'College Website Admission Lead Sync' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({ type: [String], example: ['admission.write', 'admission.read'] })
  @IsOptional()
  @IsArray()
  scopes?: string[];
}

export class CreateAdmissionAllowedOriginDto {
  @ApiProperty({ enum: ['domain', 'ip'] })
  @IsIn(['domain', 'ip'])
  kind!: 'domain' | 'ip';

  @ApiProperty({ example: 'admissions.college.edu.in' })
  @IsString()
  @IsNotEmpty()
  value!: string;

  @ApiPropertyOptional({ default: 'admission_api' })
  @IsOptional()
  @IsString()
  integration?: string;
}

export class ExternalAdmissionLeadDto {
  @ApiProperty({ example: 'Kavya Nair' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(250)
  applicant_name!: string;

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
  program_code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  district?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  state?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  answers?: Record<string, any>;
}
