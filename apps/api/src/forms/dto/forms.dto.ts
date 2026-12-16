import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
} from 'class-validator';

// =========================================================================
// 1. CATEGORY MANAGEMENT DTOs (form_category)
// =========================================================================

export class CreateFormsCategoryDto {
  @ApiProperty({ example: 'Public Campus Event Surveys' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({ enum: ['public', 'learner', 'employee', 'any'], default: 'public' })
  @IsOptional()
  @IsIn(['public', 'learner', 'employee', 'any'])
  audience?: 'public' | 'learner' | 'employee' | 'any';

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpdateFormsCategoryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ enum: ['public', 'learner', 'employee', 'any'] })
  @IsOptional()
  @IsIn(['public', 'learner', 'employee', 'any'])
  audience?: 'public' | 'learner' | 'employee' | 'any';

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class ImportFormsCsvDto {
  @ApiProperty({ description: 'CSV content including header row' })
  @IsString()
  @IsNotEmpty()
  csvContent!: string;
}

// =========================================================================
// 2. PUBLIC & LEARNER FORM DEFINITION DTOs (form_definition)
// =========================================================================

export class CreateFormBuilderDefinitionDto {
  @ApiProperty({ example: 'Annual Campus Infrastructure Feedback Form' })
  @IsString()
  @IsNotEmpty()
  title!: string;

  @ApiProperty({
    enum: ['public', 'students', 'employees'],
    description: "'public' creates a Public Form with slug & QR code; 'students' creates a Learner Form requiring sign-in",
  })
  @IsIn(['public', 'students', 'employees'])
  audience!: 'public' | 'students' | 'employees';

  @ApiPropertyOptional({
    enum: ['generic', 'event_registration', 'certificate_request', 'admission_enquiry'],
    default: 'generic',
  })
  @IsOptional()
  @IsIn(['generic', 'event_registration', 'certificate_request', 'admission_enquiry'])
  purpose?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category_id?: string;

  @ApiProperty({
    description: 'Structured JSON schema with sections, field types, validation rules, and conditional visibility',
  })
  @IsObject()
  schema!: Record<string, any>;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  require_otp?: boolean;

  @ApiPropertyOptional({ description: 'Custom URL slug for public forms; ignored/cleared for learner forms' })
  @IsOptional()
  @IsString()
  public_slug?: string;

  @ApiPropertyOptional({ enum: ['draft', 'open', 'closed'], default: 'open' })
  @IsOptional()
  @IsIn(['draft', 'open', 'closed'])
  status?: 'draft' | 'open' | 'closed';

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  program_ids?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  academic_year_id?: string;

  @ApiPropertyOptional({ example: '0.00' })
  @IsOptional()
  @IsString()
  fee_amount?: string;

  @ApiPropertyOptional({ example: 'Thank you! Your response has been recorded.' })
  @IsOptional()
  @IsString()
  confirmation_message?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  header_template_id?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpdateFormBuilderDefinitionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional({ enum: ['public', 'students', 'employees'] })
  @IsOptional()
  @IsIn(['public', 'students', 'employees'])
  audience?: 'public' | 'students' | 'employees';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category_id?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  schema?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  require_otp?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  public_slug?: string;

  @ApiPropertyOptional({ enum: ['draft', 'open', 'closed'] })
  @IsOptional()
  @IsIn(['draft', 'open', 'closed'])
  status?: 'draft' | 'open' | 'closed';

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  program_ids?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  academic_year_id?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  fee_amount?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  confirmation_message?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  header_template_id?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

// =========================================================================
// 3. FORM ASSIGNMENTS DTOs (form_assignment — Learner Forms)
// =========================================================================

export class CreateLearnerFormAssignmentDto {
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

  @ApiPropertyOptional({ example: '2027-01-31' })
  @IsOptional()
  @IsString()
  due_on?: string;
}

export class UpdateLearnerFormAssignmentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  student_id?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  section_id?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  due_on?: string | null;
}

// =========================================================================
// 4. FORM SUBMISSION, OTP & REVIEW DTOs (form_response)
// =========================================================================

export class SendFormOtpDto {
  @ApiProperty({ example: '+919845012345' })
  @IsString()
  @IsNotEmpty()
  target!: string;
}

export class VerifyFormOtpDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  challenge_id!: string;

  @ApiProperty({ example: '123456' })
  @IsString()
  @IsNotEmpty()
  code!: string;
}

export class SubmitFormResponseDto {
  @ApiProperty()
  @IsObject()
  answers!: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  otp_challenge_id?: string;
}

export class ReviewFormResponseDto {
  @ApiProperty({ enum: ['approved', 'rejected', 'submitted'] })
  @IsIn(['approved', 'rejected', 'submitted'])
  status!: 'approved' | 'rejected' | 'submitted';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remark?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

// =========================================================================
// 5. EDITABLE PRINT TEMPLATES DTOs (document_template)
// =========================================================================

export class UpdateFormsPrintTemplateDto {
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
