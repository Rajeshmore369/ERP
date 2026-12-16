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
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export const LMS_VISIBILITIES = ['institute', 'public', 'global'] as const;
export type LmsVisibility = (typeof LMS_VISIBILITIES)[number];

export const LMS_CONTENT_KINDS = [
  'audio',
  'video',
  'document',
  'file',
  'link',
  'url',
  'quiz',
  'test',
  'assignment',
  'live_class',
] as const;
export type LmsContentKind = (typeof LMS_CONTENT_KINDS)[number];

export const LMS_APPROVAL_STATUSES = [
  'draft',
  'in_progress',
  'pending',
  'approved',
  'change_requested',
] as const;
export type LmsApprovalStatus = (typeof LMS_APPROVAL_STATUSES)[number];

export const LMS_REPORT_CODES = [
  'academic_year_course_count',
  'individual_instructor_course',
  'public_global_courses',
  'collaboration_institute_faculty',
  'collaboration_other_faculty',
  'collaboration_institute_summary',
  'class_wise_student_completion',
  'student_learning_list',
  'instructor_learning_count',
  'instructor_learning_list',
  'course_discussion_count',
  'course_discussion_list',
  'individual_course_discussion',
  'addon_certificate_programs',
  'global_courses_my_learners',
  'learners_by_course_id',
] as const;
export type LmsReportCode = (typeof LMS_REPORT_CODES)[number];

export class LmsUpsertCourseDto {
  @ApiProperty({ description: 'Course title' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  title!: string;

  @ApiPropertyOptional({ description: 'Course description' })
  @IsOptional()
  @IsString()
  description?: string | null;

  @ApiPropertyOptional({ description: 'Linked academic course_offering id (optional for standalone training)' })
  @IsOptional()
  offering_id?: string | number | null;

  @ApiPropertyOptional({ description: 'Course owner employee id (defaults to current employee)' })
  @IsOptional()
  owner_id?: string | number | null;

  @ApiPropertyOptional({ enum: LMS_VISIBILITIES, default: 'institute' })
  @IsOptional()
  @IsIn(LMS_VISIBILITIES)
  visibility?: LmsVisibility;

  @ApiPropertyOptional({ description: 'URL slug for public/global courses' })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  public_slug?: string | null;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  self_enrol?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  is_published?: boolean;

  @ApiPropertyOptional({ description: 'Certificate document_template id' })
  @IsOptional()
  certificate_template_id?: string | number | null;

  @ApiPropertyOptional({ description: 'Course configuration JSONB' })
  @IsOptional()
  @IsObject()
  config?: Record<string, any>;

  @ApiPropertyOptional({
    description: 'Link Course to Multiple Syllabus Units during course creation/update',
    type: [String],
  })
  @IsOptional()
  @IsArray()
  syllabus_unit_ids?: Array<string | number>;
}

export class LmsUpdateCourseConfigDto {
  @ApiPropertyOptional({ enum: LMS_VISIBILITIES })
  @IsOptional()
  @IsIn(LMS_VISIBILITIES)
  visibility?: LmsVisibility;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  self_enrol?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_published?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  certificate_template_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  public_slug?: string | null;

  @ApiPropertyOptional({ description: 'Sequential unlock restriction control' })
  @IsOptional()
  @IsBoolean()
  sequential_unlock?: boolean;

  @ApiPropertyOptional({ description: 'Disable file/PDF download for student security' })
  @IsOptional()
  @IsBoolean()
  disable_download?: boolean;

  @ApiPropertyOptional({ description: 'Dynamic student identity watermark overlay' })
  @IsOptional()
  @IsBoolean()
  watermark_enabled?: boolean;

  @ApiPropertyOptional({ description: 'Minimum media watch/view percentage (0-100)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  min_watch_pct?: number;

  @ApiPropertyOptional({ description: 'Maximum test attempts allowed (default 3)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  max_attempts?: number;

  @ApiPropertyOptional({ description: 'Passing percentage threshold (default 40)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  pass_pct?: number;

  @ApiPropertyOptional({ description: 'Tag as Add-on / Certificate Program' })
  @IsOptional()
  @IsBoolean()
  is_addon_certificate_program?: boolean;

  @ApiPropertyOptional({ description: 'Tag as Campus ERP Platform Product Training course' })
  @IsOptional()
  @IsBoolean()
  is_platform_product_training?: boolean;

  @ApiPropertyOptional({ description: 'Badge code awarded upon 100% completion' })
  @IsOptional()
  @IsString()
  completion_badge_code?: string;
}

export class LmsLinkCourseSyllabusUnitsDto {
  @ApiProperty({ description: 'Multiple syllabus_unit ids to link to course units', type: [String] })
  @IsArray()
  syllabus_unit_ids!: Array<string | number>;

  @ApiPropertyOptional({ description: 'Target lms_module_id (if omitted, creates or matches units automatically)' })
  @IsOptional()
  lms_module_id?: string | number | null;
}

export class LmsUpsertModuleDto {
  @ApiProperty()
  @IsNotEmpty()
  lms_course_id!: string | number;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(250)
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  seq?: number;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  syllabus_unit_ids?: Array<string | number>;
}

export class LmsReorderItemsDto {
  @ApiProperty({ description: 'Ordered array of item IDs defining new 1..N sequence', type: [String] })
  @IsArray()
  ordered_ids!: Array<string | number>;
}

export class LmsTestQuestionInputDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  body!: string;

  @ApiPropertyOptional({
    enum: ['mcq_single', 'mcq_multi', 'true_false', 'one_word', 'numeric', 'descriptive'],
    default: 'mcq_single',
  })
  @IsOptional()
  @IsString()
  qtype?: string;

  @ApiPropertyOptional()
  @IsOptional()
  options?: any;

  @ApiPropertyOptional()
  @IsOptional()
  answer_key?: any;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @IsNumber()
  @Min(0.25)
  marks?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(6)
  bloom_level?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  explanation?: string;
}

export class LmsTestConfigInputDto {
  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @IsInt()
  @Min(1)
  duration_min?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  max_marks?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  pass_marks?: number;

  @ApiPropertyOptional({ type: [LmsTestQuestionInputDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => LmsTestQuestionInputDto)
  questions?: LmsTestQuestionInputDto[];
}

export class LmsUpsertContentDto {
  @ApiProperty()
  @IsNotEmpty()
  module_id!: string | number;

  @ApiProperty({ enum: LMS_CONTENT_KINDS })
  @IsIn(LMS_CONTENT_KINDS)
  kind!: LmsContentKind;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  seq?: number;

  @ApiPropertyOptional()
  @IsOptional()
  file_id?: string | number | null;

  @ApiPropertyOptional({ description: 'Uploaded file name for format & size limit enforcement' })
  @IsOptional()
  @IsString()
  file_name?: string;

  @ApiPropertyOptional({ description: 'MIME type of uploaded file' })
  @IsOptional()
  @IsString()
  mime_type?: string;

  @ApiPropertyOptional({ description: 'Size in bytes of uploaded file' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  size_bytes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  url?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  exam_paper_id?: string | number | null;

  @ApiPropertyOptional({ enum: LMS_APPROVAL_STATUSES })
  @IsOptional()
  @IsIn(LMS_APPROVAL_STATUSES)
  approval_status?: LmsApprovalStatus;

  @ApiPropertyOptional({ type: LmsTestConfigInputDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => LmsTestConfigInputDto)
  test_config?: LmsTestConfigInputDto;
}

export class LmsReviewContentDto {
  @ApiProperty({ enum: ['approved', 'change_requested'] })
  @IsIn(['approved', 'change_requested'])
  decision!: 'approved' | 'change_requested';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remarks?: string;
}

export class LmsAssignLearnersDto {
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  person_ids?: Array<string | number>;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  student_ids?: Array<string | number>;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  employee_ids?: Array<string | number>;

  @ApiPropertyOptional()
  @IsOptional()
  section_id?: string | number;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  self_enrolled?: boolean;
}

export class LmsEnrollGlobalLearnerDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  email!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;
}

export class LmsRestoreLearnerDto {
  @ApiProperty()
  @IsNotEmpty()
  person_id!: string | number;
}

export class LmsBulkUnassignLearnersDto {
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  enrollment_ids?: Array<string | number>;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  person_ids?: Array<string | number>;
}

export class LmsUnassignPreviousBatchDto {
  @ApiPropertyOptional({ description: 'Keep students in this current term_id; unassign students from older terms' })
  @IsOptional()
  keep_term_id?: string | number;

  @ApiPropertyOptional({ description: 'Keep students in this current section_id; unassign other sections' })
  @IsOptional()
  keep_section_id?: string | number;

  @ApiPropertyOptional({ description: 'Explicit previous term_id to unassign' })
  @IsOptional()
  previous_term_id?: string | number;
}

export class LmsRecordProgressDto {
  @ApiPropertyOptional()
  @IsOptional()
  enrollment_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  lms_course_id?: string | number;

  @ApiProperty()
  @IsNotEmpty()
  content_id!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  attempt_no?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  score?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  completed?: boolean;

  @ApiPropertyOptional({ description: 'Map of questionId -> selected answer for auto-graded LMS Test' })
  @IsOptional()
  @IsObject()
  responses?: Record<string, any>;
}

export class LmsUpsertCollaboratorDto {
  @ApiProperty()
  @IsNotEmpty()
  lms_course_id!: string | number;

  @ApiProperty()
  @IsNotEmpty()
  employee_id!: string | number;
}

export class LmsCreateCollaborationRequestDto {
  @ApiProperty()
  @IsNotEmpty()
  lms_course_id!: string | number;

  @ApiProperty()
  @IsNotEmpty()
  receiver_institution_id!: string | number;
}

export class LmsDecideCollaborationRequestDto {
  @ApiProperty({ enum: ['approved', 'declined'] })
  @IsIn(['approved', 'declined'])
  decision!: 'approved' | 'declined';
}

export class LmsUpsertSyllabusLinkDto {
  @ApiProperty()
  @IsNotEmpty()
  lms_module_id!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  syllabus_unit_id?: string | number;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  syllabus_unit_ids?: Array<string | number>;
}

export class LmsUpsertApproverDto {
  @ApiPropertyOptional({ default: 'lms_content' })
  @IsOptional()
  @IsString()
  subject_type?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  level?: number;

  @ApiPropertyOptional()
  @IsOptional()
  subject_user_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  scope?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  approver_user_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  approver_role_id?: string | number | null;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class LmsAssignEmployeeCourseDto {
  @ApiProperty()
  @IsNotEmpty()
  lms_course_id!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  person_id?: string | number;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  person_ids?: Array<string | number>;

  @ApiPropertyOptional()
  @IsOptional()
  instructor_id?: string | number | null;

  @ApiPropertyOptional({ description: 'Due date YYYY-MM-DD' })
  @IsOptional()
  @IsString()
  due_on?: string | null;
}

export class LmsUpdateAssignmentInstructorDto {
  @ApiPropertyOptional()
  @IsOptional()
  instructor_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  due_on?: string | null;
}

export class LmsUpsertDiscussionDto {
  @ApiProperty()
  @IsNotEmpty()
  lms_course_id!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  parent_id?: string | number | null;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  body!: string;
}

export class LmsUpsertRatingDto {
  @ApiProperty()
  @IsNotEmpty()
  lms_course_id!: string | number;

  @ApiProperty()
  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  comment?: string;

  @ApiPropertyOptional()
  @IsOptional()
  person_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  external_learner_id?: string | number | null;
}

export class LmsUpsertBadgeDto {
  @ApiProperty()
  @IsNotEmpty()
  person_id!: string | number;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  badge_code!: string;
}

export class LmsUpsertCertificateTemplateDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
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
  @IsObject()
  layout?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  body_html?: string;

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

export class LmsImportCsvDto {
  @ApiProperty({ description: 'CSV text content' })
  @IsString()
  @IsNotEmpty()
  csv!: string;

  @ApiPropertyOptional()
  @IsOptional()
  lms_course_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  content_id?: string | number;
}

export class LmsPrintDto {
  @ApiProperty({ enum: ['certificate', 'course_summary', 'qr_poster', 'report'] })
  @IsIn(['certificate', 'course_summary', 'qr_poster', 'report'])
  kind!: 'certificate' | 'course_summary' | 'qr_poster' | 'report';

  @ApiPropertyOptional()
  @IsOptional()
  enrollment_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  lms_course_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  template_id?: string | number;

  @ApiPropertyOptional({ enum: LMS_REPORT_CODES })
  @IsOptional()
  @IsString()
  report_code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  filters?: Record<string, any>;
}

export class LmsSelfEnrollDto {
  @ApiProperty()
  @IsNotEmpty()
  lms_course_id!: string | number;
}
