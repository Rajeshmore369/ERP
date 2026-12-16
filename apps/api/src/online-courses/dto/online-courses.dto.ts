import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Max,
  Min,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export const ONLINE_COURSE_VISIBILITIES = ['public', 'global'] as const;
export type OnlineCourseVisibility = (typeof ONLINE_COURSE_VISIBILITIES)[number];

export class OnlineCourseStarterLessonDto {
  @ApiProperty({ example: 'Introduction to Prompt Engineering & LLM Safety' })
  @IsString()
  @IsNotEmpty()
  title!: string;

  @ApiPropertyOptional({ enum: ['video', 'audio', 'file', 'url'], default: 'url' })
  @IsOptional()
  @IsString()
  kind?: string;

  @ApiPropertyOptional({ example: 'https://campus-erp.edu.in/open-learning/intro-llm' })
  @IsOptional()
  @IsString()
  url?: string;
}

export class OnlineCourseStarterUnitDto {
  @ApiProperty({ example: 'Module 1: Foundations & Core Concepts' })
  @IsString()
  @IsNotEmpty()
  title!: string;

  @ApiPropertyOptional({ type: [OnlineCourseStarterLessonDto] })
  @IsOptional()
  @IsArray()
  lessons?: OnlineCourseStarterLessonDto[];
}

export class UpsertOnlineCourseDto {
  @ApiProperty({ example: 'Applied AI & Data Analytics for Public Learners' })
  @IsString()
  @IsNotEmpty()
  title!: string;

  @ApiPropertyOptional({ example: 'Self-paced public certificate course open to external learners.' })
  @IsOptional()
  @IsString()
  description?: string | null;

  @ApiPropertyOptional({ description: 'Optional course_offering ID when linked to an academic offering' })
  @IsOptional()
  offering_id?: string | number | null;

  @ApiPropertyOptional({ description: 'Course instructor / owner employee ID' })
  @IsOptional()
  owner_id?: string | number | null;

  @ApiPropertyOptional({ enum: ONLINE_COURSE_VISIBILITIES, default: 'public' })
  @IsOptional()
  @IsIn([...ONLINE_COURSE_VISIBILITIES])
  visibility?: OnlineCourseVisibility;

  @ApiPropertyOptional({ example: 'applied-ai-data-analytics' })
  @IsOptional()
  @IsString()
  public_slug?: string | null;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  self_enrol?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  is_published?: boolean;

  @ApiPropertyOptional({ description: 'Editable document_template ID for completion certificates' })
  @IsOptional()
  certificate_template_id?: string | number | null;

  @ApiPropertyOptional({ description: 'Optional existing institute LMS course ID to promote to public/global' })
  @IsOptional()
  promote_from_course_id?: string | number | null;

  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  config?: Record<string, any>;

  @ApiPropertyOptional({ type: [OnlineCourseStarterUnitDto] })
  @IsOptional()
  @IsArray()
  starter_units?: OnlineCourseStarterUnitDto[];
}

export class PublishOnlineCourseDto {
  @ApiProperty({ example: true })
  @IsBoolean()
  is_published!: boolean;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  self_enrol?: boolean;

  @ApiPropertyOptional({ enum: ONLINE_COURSE_VISIBILITIES })
  @IsOptional()
  @IsIn([...ONLINE_COURSE_VISIBILITIES])
  visibility?: OnlineCourseVisibility;
}

export class UpsertExternalLearnerDto {
  @ApiProperty({ example: 'Rohan Deshmukh' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty({ example: 'rohan.deshmukh@example.in' })
  @IsEmail()
  email!: string;

  @ApiPropertyOptional({ example: '+919845098765' })
  @IsOptional()
  @IsString()
  phone?: string | null;

  @ApiPropertyOptional({ example: 'Learner@2026' })
  @IsOptional()
  @IsString()
  password?: string;

  @ApiPropertyOptional({ description: 'Optional public/global course ID to immediately enrol the learner into' })
  @IsOptional()
  lms_course_id?: string | number | null;
}

export class ResetExternalLearnerPasswordDto {
  @ApiProperty({ example: 'NewPass@2026' })
  @IsString()
  @MinLength(8)
  new_password!: string;
}

export class CreateExternalEnrollmentDto {
  @ApiProperty()
  @IsNotEmpty()
  lms_course_id!: string | number;

  @ApiProperty()
  @IsNotEmpty()
  external_learner_id!: string | number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  progress_pct?: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  points?: number;
}

export class UpdateExternalEnrollmentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  progress_pct?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  points?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  mark_completed?: boolean;
}

export class OnlineCoursesImportCsvDto {
  @ApiProperty({ description: 'Raw CSV content with header row' })
  @IsString()
  @IsNotEmpty()
  csv!: string;

  @ApiPropertyOptional({ enum: ['insert', 'upsert'], default: 'upsert' })
  @IsOptional()
  @IsIn(['insert', 'upsert'])
  mode?: 'insert' | 'upsert';
}

export class UpdateOnlineCoursesSettingsDto {
  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  allow_public_signup?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  require_phone_on_signup?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  auto_issue_certificate_on_completion?: boolean;

  @ApiPropertyOptional({ default: 8 })
  @IsOptional()
  @IsInt()
  @Min(6)
  @Max(32)
  min_password_length?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  catalogue_headline?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  catalogue_subtitle?: string;
}

export class UpsertOnlineCoursesTemplateDto {
  @ApiPropertyOptional()
  @IsOptional()
  id?: string | number;

  @ApiProperty({ enum: ['certificate', 'other'] })
  @IsIn(['certificate', 'other'])
  kind!: 'certificate' | 'other';

  @ApiProperty({ example: 'Public Online Course Completion Certificate' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({ default: 'A4' })
  @IsOptional()
  @IsString()
  page_size?: string;

  @ApiPropertyOptional({ enum: ['portrait', 'landscape'], default: 'landscape' })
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

export class PrintOnlineCoursesDto {
  @ApiProperty({ enum: ['certificate', 'catalogue', 'course_poster'] })
  @IsIn(['certificate', 'catalogue', 'course_poster'])
  print_type!: 'certificate' | 'catalogue' | 'course_poster';

  @ApiPropertyOptional()
  @IsOptional()
  template_id?: string | number;

  @ApiPropertyOptional({ description: 'Required when print_type = certificate' })
  @IsOptional()
  enrollment_id?: string | number;

  @ApiPropertyOptional({ description: 'Optional course ID when print_type = course_poster or catalogue' })
  @IsOptional()
  lms_course_id?: string | number;
}

// ----------------- PUBLIC LEARNER PORTAL DTOs -----------------

export class PublicLearnerSignupDto {
  @ApiProperty({ example: 'Kavya Subramanian' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty({ example: 'kavya.learner@example.in' })
  @IsEmail()
  email!: string;

  @ApiPropertyOptional({ example: '+919820112233' })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiProperty({ example: 'SecurePass@123' })
  @IsString()
  @IsNotEmpty()
  password!: string;

  @ApiPropertyOptional({ description: 'Optional public_slug to auto-enrol upon sign-up' })
  @IsOptional()
  @IsString()
  course_slug?: string;
}

export class PublicLearnerLoginDto {
  @ApiProperty({ example: 'kavya.learner@example.in' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'SecurePass@123' })
  @IsString()
  @IsNotEmpty()
  password!: string;
}

export class PublicUpdateLearnerProfileDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  current_password?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  new_password?: string;
}

export class PublicRecordCourseProgressDto {
  @ApiPropertyOptional({ description: 'Specific lms_content ID completed by the external learner' })
  @IsOptional()
  content_id?: string | number;

  @ApiPropertyOptional({ description: 'Optional quiz score when content is a quiz/test' })
  @IsOptional()
  @IsNumber()
  score?: number;

  @ApiPropertyOptional({ description: 'Complete the course directly when all lessons are viewed or standalone' })
  @IsOptional()
  @IsBoolean()
  mark_completed?: boolean;
}

export class PublicRateOnlineCourseDto {
  @ApiProperty({ minimum: 1, maximum: 5, example: 5 })
  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;

  @ApiPropertyOptional({ example: 'Practical curriculum with clear self-paced modules.' })
  @IsOptional()
  @IsString()
  comment?: string;
}
