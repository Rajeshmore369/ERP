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
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const QUESTION_TYPES = [
  'mcq_single',
  'mcq_multi',
  'true_false',
  'one_word',
  'numeric',
  'descriptive',
  'file_upload',
] as const;

export type QuestionTypeOption = (typeof QUESTION_TYPES)[number];

export const EXAM_CATEGORIES = ['internal', 'end_term', 'quiz', 'assignment', 'practical'] as const;
export const EXAM_MODES = ['online', 'offline'] as const;
export const EXAM_STATUSES = ['draft', 'scheduled', 'live', 'marking', 'locked', 'published'] as const;
export const QB_PRINT_TYPES = ['paper_set', 'question_register', 'login_access_sheet'] as const;

export class UpsertQuestionDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  course_id!: string | number;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  unit_id?: string | number | null;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  co_id?: string | number | null;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  pi_id?: string | number | null;

  @ApiPropertyOptional({ example: 4, description: 'Bloom taxonomy level (1 = Remember .. 6 = Create)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(6)
  bloom_level?: number | null;

  @ApiProperty({ enum: QUESTION_TYPES, example: 'mcq_single' })
  @IsIn(QUESTION_TYPES)
  qtype!: QuestionTypeOption;

  @ApiProperty({
    example: 'What is the tight asymptotic time complexity of building a binary min-heap from an unsorted array of n elements?',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(8000)
  body!: string;

  @ApiPropertyOptional({
    example: [
      { key: 'A', text: 'O(n)' },
      { key: 'B', text: 'O(n log n)' },
      { key: 'C', text: 'O(log n)' },
      { key: 'D', text: 'O(n^2)' },
    ],
  })
  @IsOptional()
  options?: any;

  @ApiPropertyOptional({ example: { correct: 'A' } })
  @IsOptional()
  answer_key?: any;

  @ApiPropertyOptional({ example: '2.00', default: '1.00' })
  @IsOptional()
  default_marks?: number | string;

  @ApiPropertyOptional({ example: 2, description: 'Difficulty rating (1 = Easy, 2 = Medium, 3 = Hard)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  difficulty?: number | null;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  created_by?: string | number | null;

  @ApiPropertyOptional({
    example: 'Bottom-up Floyd heapify runs in linear O(n) time by summing heights across levels.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(8000)
  explanation?: string | null;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  image_file_id?: string | number | null;

  @ApiPropertyOptional({ example: { width: 360, height: 220 } })
  @IsOptional()
  @IsObject()
  image_px?: { width?: number; height?: number } | null;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UploadQuestionImageDto {
  @ApiProperty({ example: 'avl_rotation_diagram.png' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  file_name!: string;

  @ApiPropertyOptional({ example: 'image/png' })
  @IsOptional()
  @IsString()
  mime_type?: string;

  @ApiPropertyOptional({ example: 48200 })
  @IsOptional()
  @IsNumber()
  size_bytes?: number;

  @ApiPropertyOptional({ example: 360 })
  @IsOptional()
  @IsInt()
  @Min(24)
  @Max(2400)
  width_px?: number;

  @ApiPropertyOptional({ example: 220 })
  @IsOptional()
  @IsInt()
  @Min(24)
  @Max(2400)
  height_px?: number;
}

export class BulkQuestionStatusDto {
  @ApiProperty({ type: [String], example: ['1', '2'] })
  @IsArray()
  ids!: Array<string | number>;

  @ApiProperty({ example: false })
  @IsBoolean()
  is_active!: boolean;
}

export class CreateExamPaperContainerDto {
  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  term_id?: string | number;

  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  offering_id!: string | number;

  @ApiProperty({ example: 'Mid-Semester Internal Assessment 1 (CIA-1)' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(250)
  exam_name!: string;

  @ApiPropertyOptional({ enum: EXAM_CATEGORIES, default: 'internal' })
  @IsOptional()
  @IsIn(EXAM_CATEGORIES)
  category?: (typeof EXAM_CATEGORIES)[number];

  @ApiPropertyOptional({ enum: EXAM_MODES, default: 'offline' })
  @IsOptional()
  @IsIn(EXAM_MODES)
  mode?: (typeof EXAM_MODES)[number];

  @ApiPropertyOptional({ enum: EXAM_STATUSES, default: 'draft' })
  @IsOptional()
  @IsIn(EXAM_STATUSES)
  status?: (typeof EXAM_STATUSES)[number];

  @ApiPropertyOptional({ example: 90 })
  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(600)
  duration_min?: number;

  @ApiProperty({ example: '30.00' })
  @IsNotEmpty()
  max_marks!: number | string;

  @ApiPropertyOptional({ example: '12.00' })
  @IsOptional()
  pass_marks?: number | string | null;
}

export class UpsertPaperSetDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  paper_id!: string | number;

  @ApiProperty({ example: 'A' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  label!: string;

  @ApiPropertyOptional({
    example: '1',
    description: 'Optional existing paper_set id whose questions should be copied into this new set',
  })
  @IsOptional()
  source_set_id?: string | number | null;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  shuffle_from_source?: boolean;
}

export class UpsertPaperQuestionDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  set_id!: string | number;

  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  question_id!: string | number;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(500)
  seq?: number;

  @ApiPropertyOptional({ example: '5.00' })
  @IsOptional()
  marks?: number | string;
}

export class UpdatePaperQuestionItemDto {
  @ApiPropertyOptional({ example: 2 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(500)
  seq?: number;

  @ApiPropertyOptional({ example: '5.00' })
  @IsOptional()
  marks?: number | string;
}

export class QuestionBankImportCsvDto {
  @ApiProperty({ description: 'Raw CSV content with header row' })
  @IsString()
  @IsNotEmpty()
  csv!: string;

  @ApiPropertyOptional({ enum: ['insert', 'upsert'], default: 'insert' })
  @IsOptional()
  @IsIn(['insert', 'upsert'])
  mode?: 'insert' | 'upsert';
}

export class UpdateInstituteLoginUrlSettingsDto {
  @ApiPropertyOptional({ example: 'Faculty Question Bank & Paper Setter Sign-In' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  login_banner_title?: string;

  @ApiPropertyOptional({
    example: 'Sign in with your institutional email or employee ID over the official college domain.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  login_instructions?: string;

  @ApiPropertyOptional({
    example: 'Ensure every question carries Course Outcome (CO) and Bloom Taxonomy level tags before paper submission.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  paper_setter_notice?: string;

  @ApiPropertyOptional({ example: 'examcell@college.edu.in' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  support_email?: string;

  @ApiPropertyOptional({ example: '+91-80-22445566' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  support_phone?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  show_mobile_institution_code?: boolean;
}

export class UpdateForgotPasswordPolicyDto {
  @ApiPropertyOptional({ example: 15 })
  @IsOptional()
  @IsInt()
  @Min(3)
  @Max(120)
  otp_expiry_minutes?: number;

  @ApiPropertyOptional({ example: 5 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  max_attempts?: number;

  @ApiPropertyOptional({ type: [String], example: ['email', 'sms'] })
  @IsOptional()
  @IsArray()
  channels?: string[];

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  revoke_active_sessions_on_reset?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  notify_admin_on_paper_setter_reset?: boolean;
}

export class InitiateForgotPasswordDto {
  @ApiProperty({ example: 'faculty1@demo-auto.localhost' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  identifier!: string;

  @ApiPropertyOptional({ enum: ['email', 'sms'], default: 'email' })
  @IsOptional()
  @IsIn(['email', 'sms'])
  channel?: 'email' | 'sms';
}

export class ResetForgotPasswordDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  challenge_id!: string | number;

  @ApiProperty({ example: 'faculty1@demo-auto.localhost' })
  @IsString()
  @IsNotEmpty()
  identifier!: string;

  @ApiProperty({ example: '482910' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(12)
  otp!: string;

  @ApiProperty({ example: 'NewSecurePass@2026' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  new_password!: string;
}

export class UpdateQuestionBankSettingsDto {
  @ApiPropertyOptional({ example: '2.00' })
  @IsOptional()
  default_marks?: number | string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  require_co_tag?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  require_bloom_level?: boolean;

  @ApiPropertyOptional({ example: 360 })
  @IsOptional()
  @IsInt()
  @Min(40)
  @Max(1600)
  default_image_width_px?: number;

  @ApiPropertyOptional({ example: 220 })
  @IsOptional()
  @IsInt()
  @Min(40)
  @Max(1600)
  default_image_height_px?: number;

  @ApiPropertyOptional({
    example: { '1': 'Easy', '2': 'Moderate', '3': 'Challenging' },
  })
  @IsOptional()
  @IsObject()
  difficulty_labels?: Record<string, string>;
}

export class SaveQuestionBankScreenPreferenceDto {
  @ApiProperty({ example: 'question_bank.questions' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  screen!: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  columns?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  filters?: Record<string, any>;

  @ApiPropertyOptional({ example: 20 })
  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(250)
  page_size?: number;
}

export class UpsertQuestionBankTemplateDto {
  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  id?: string | number;

  @ApiProperty({ example: 'Official University Question Paper & OBE Blueprint Layout' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name!: string;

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

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_default?: boolean;
}

export class QuestionBankPrintDto {
  @ApiPropertyOptional({ enum: QB_PRINT_TYPES, default: 'paper_set' })
  @IsOptional()
  @IsIn(QB_PRINT_TYPES)
  print_type?: (typeof QB_PRINT_TYPES)[number];

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  set_id?: string | number;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  course_id?: string | number;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  department_id?: string | number;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  include_answer_key?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  include_obe_tags?: boolean;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  template_id?: string | number;
}
