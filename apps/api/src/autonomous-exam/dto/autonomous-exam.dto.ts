import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
} from 'class-validator';

// =========================================================================
// 1. SESSIONS, ASSESSMENT TYPES, LOOKUPS, MODULE SETTINGS & TEMPLATES
// =========================================================================

export class UpsertExamSessionDto {
  @ApiProperty()
  @IsNotEmpty()
  academic_year_id!: string | number;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  month_year?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpdateExamSessionDto {
  @ApiPropertyOptional()
  @IsOptional()
  academic_year_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  month_year?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpsertAssessmentTypeDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_external?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpdateAssessmentTypeDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_external?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpsertLookupItemDto {
  @ApiProperty()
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
  @IsBoolean()
  is_active?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  sort_order?: number;

  @ApiPropertyOptional()
  @IsOptional()
  meta?: Record<string, any>;
}

export class UpdateAutonomousExamSettingsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  grace_marks_enabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allow_evaluated_sheet_download?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allow_evaluated_sheet_print?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  delegate_barcode_generation?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  prn_dob_public_result_auth?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  multi_level_moderation_levels?: number;

  @ApiPropertyOptional()
  @IsOptional()
  extra?: Record<string, any>;
}

export class UpsertDocumentTemplateDto {
  @ApiPropertyOptional()
  @IsOptional()
  id?: string | number;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  kind!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  page_size?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  orientation?: 'portrait' | 'landscape';

  @ApiPropertyOptional()
  @IsOptional()
  layout?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  body_html?: string;

  @ApiPropertyOptional()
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

export class UpsertAccessGrantDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  screen!: string;

  @ApiPropertyOptional()
  @IsOptional()
  user_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  role_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  scope?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  can_view?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  can_add?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  can_edit?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  can_delete?: boolean;
}

// =========================================================================
// 2. SEATING LOCATIONS, FEE HEADS, RULES, GRADE PATTERNS, TEMPLATES
// =========================================================================

export class UpsertCampusBuildingDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  floors?: number;
}

export class UpsertExamHallDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty()
  @IsNotEmpty()
  rows_count!: number;

  @ApiProperty()
  @IsNotEmpty()
  cols_count!: number;

  @ApiPropertyOptional()
  @IsOptional()
  building_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  floor_no?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  capacity?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpsertExamFeeHeadDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  kind!: 'exam' | 'revaluation' | 'photocopy' | 'transcript' | 'late_fee';

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty()
  @IsNotEmpty()
  amount!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  per?: 'form' | 'course' | 'credit' | 'page';

  @ApiPropertyOptional()
  @IsOptional()
  fee_head_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpsertGraceMarkRuleDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  grace_type!: string;

  @ApiProperty()
  @IsObject()
  rule!: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpsertPassingRuleDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  program_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  year_no?: number | null;

  @ApiProperty()
  @IsObject()
  rule!: Record<string, any>;
}

export class UpsertGradePatternDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  kind!: 'absolute' | 'relative';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  applies_to?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  relative_method?: Record<string, any> | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  bands?: Array<{
    grade: string;
    min_value: string | number;
    max_value: string | number;
    grade_point: string | number;
    is_pass?: boolean;
    remark?: string | null;
  }>;
}

export class UpsertGradePenaltyDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty()
  @IsObject()
  config!: Record<string, any>;
}

export class UpsertCourseExamSettingDto {
  @ApiProperty()
  @IsNotEmpty()
  course_id!: string | number;

  @ApiProperty()
  @IsNotEmpty()
  assessment_type_id!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  passing_rule_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  grade_pattern_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  grade_penalty_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  consider_for_sgpa?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  regular_fee?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  backlog_fee?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  exam_category?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  applicable_credits?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  exclude_credit_based_sgpa?: boolean;
}

export class UpsertResultTemplateDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  columns?: Array<{
    seq: number;
    name: string;
    operation: string;
    operands?: any;
  }>;
}

export class UpsertModerationCriteriaDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty()
  @IsObject()
  config!: Record<string, any>;
}

export class UpsertQuestionPaperPatternDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  header_template_id?: string | number | null;

  @ApiProperty()
  @IsArray()
  sections!: any[];

  @ApiProperty()
  @IsNotEmpty()
  total_marks!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpsertApproverConfigDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  subject_type!: 'exam_result' | 'question_paper' | 'transcript_request';

  @ApiPropertyOptional()
  @IsOptional()
  level?: number;

  @ApiPropertyOptional()
  @IsOptional()
  approver_user_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  approver_role_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  scope?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

// =========================================================================
// 3. ASSESSMENTS, EXAMS, PAPERS, SETS, PERFORMANCE, HALL TICKETS & SEATING
// =========================================================================

export class CreateAssessmentDto {
  @ApiProperty()
  @IsNotEmpty()
  exam_session_id!: string | number;

  @ApiProperty()
  @IsNotEmpty()
  assessment_type_id!: string | number;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  program_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  semester_no?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  faculty_can_add_exams?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  hall_ticket_fee_restriction?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  hall_ticket_template_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  marks_entry_until?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  answer_sheet_view_until?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;
}

export class UpdateAssessmentDto {
  @ApiPropertyOptional()
  @IsOptional()
  exam_session_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  assessment_type_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  program_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  semester_no?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  faculty_can_add_exams?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  hall_ticket_fee_restriction?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  hall_ticket_template_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  marks_entry_until?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  answer_sheet_view_until?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;
}

export class CreateAutonomousExamDto {
  @ApiProperty()
  @IsNotEmpty()
  assessment_id!: string | number;

  @ApiProperty()
  @IsNotEmpty()
  term_id!: string | number;

  @ApiProperty()
  @IsNotEmpty()
  offering_id!: string | number;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category?: 'internal' | 'end_term' | 'quiz' | 'assignment' | 'practical';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  scheme?: 'regular' | 'backlog' | 'summer' | 'supplementary';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  mode?: 'online' | 'offline';

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  show_result_to_students?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  requires_model_answer?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  paper_setter_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  question_paper_pattern_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  starts_at?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  duration_min?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  max_marks?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  pass_marks?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  settings?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  set_labels?: string[];
}

export class UpdateAutonomousExamDto {
  @ApiPropertyOptional()
  @IsOptional()
  assessment_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  scheme?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  mode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  show_result_to_students?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  requires_model_answer?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  paper_setter_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  question_paper_pattern_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  starts_at?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  duration_min?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  max_marks?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  pass_marks?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  settings?: Record<string, any>;
}

export class ManagePaperSetDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  label!: string;

  @ApiPropertyOptional()
  @IsOptional()
  copy_from_set_id?: string | number | null;
}

export class AddPaperQuestionDto {
  @ApiPropertyOptional()
  @IsOptional()
  question_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  body?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  qtype?: string;

  @ApiPropertyOptional()
  @IsOptional()
  bloom_level?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  co_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  explanation?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  seq?: number;

  @ApiPropertyOptional()
  @IsOptional()
  marks?: string | number;
}

export class AutoGenerateQuestionPaperDto {
  @ApiPropertyOptional()
  @IsOptional()
  pattern_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  question_count?: number;
}

export class ReviewQuestionPaperDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  status!: 'pending' | 'approved' | 'changes_requested';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remarks?: string | null;
}

export class RegisterExamStudentsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  student_ids?: Array<string | number>;

  @ApiPropertyOptional()
  @IsOptional()
  set_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  from_academic_planning?: boolean;
}

export class UpdateStudentPerformanceDto {
  @ApiProperty()
  @IsArray()
  entries!: Array<{
    student_id: string | number;
    set_id?: string | number | null;
    status?: 'assigned' | 'absent' | 'in_progress' | 'submitted' | 'graded';
    total_marks?: string | number | null;
    question_scores?: Array<{
      question_id: string | number;
      marks: string | number;
    }>;
  }>;
}

export class BulkExamStatusActionDto {
  @ApiProperty()
  @IsArray()
  exam_ids!: Array<string | number>;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  action!: 'lock' | 'unlock' | 'publish' | 'unpublish';
}

export class UpsertDetentionRecordDto {
  @ApiProperty()
  @IsNotEmpty()
  assessment_id!: string | number;

  @ApiProperty()
  @IsNotEmpty()
  student_id!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  course_id?: string | number | null;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  kind!: 'detained' | 'condoned';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  fee_amount?: string | number | null;
}

export class UpsertMalpracticeCaseDto {
  @ApiProperty()
  @IsNotEmpty()
  exam_id!: string | number;

  @ApiProperty()
  @IsNotEmpty()
  student_id!: string | number;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  description!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  rule_code?: 'rule_1' | 'rule_2' | 'other';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  action?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: 'reported' | 'under_review' | 'penalised' | 'dismissed';
}

export class GenerateHallTicketsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  student_ids?: Array<string | number>;

  @ApiPropertyOptional()
  @IsOptional()
  template_id?: string | number | null;
}

export class GenerateSeatingDto {
  @ApiPropertyOptional()
  @IsOptional()
  assessment_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  exam_ids?: Array<string | number>;

  @ApiProperty()
  @IsArray()
  hall_ids!: Array<string | number>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  alternative_seating?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  without_seat_number?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  invigilators?: Array<{
    exam_paper_id: string | number;
    hall_id: string | number;
    employee_id: string | number;
  }>;
}

export class ConfigureLearnerLevelsDto {
  @ApiPropertyOptional()
  @IsOptional()
  offering_id?: string | number | null;

  @ApiProperty()
  @IsArray()
  levels!: Array<{ name: string; min_pct?: number; max_pct?: number }>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  remedial_assignment?: boolean;
}

// =========================================================================
// 4. BARCODES, PACKETS, MODERATORS, DVS EVALUATION & MODERATION
// =========================================================================

export class GenerateBarcodesDto {
  @ApiPropertyOptional()
  @IsOptional()
  template_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  prefix?: string;
}

export class UpsertAnswerSheetPacketDto {
  @ApiProperty()
  @IsNotEmpty()
  exam_id!: string | number;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  packet_no!: string;

  @ApiPropertyOptional()
  @IsOptional()
  moderator_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_locked?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class PacketBarcodeActionDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  barcode!: string;
}

export class UploadBookletScanDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  barcode!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  file_name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  content_base64?: string;

  @ApiPropertyOptional()
  @IsOptional()
  pages?: number;
}

export class UpsertExamModeratorDto {
  @ApiPropertyOptional()
  @IsOptional()
  person_id?: string | number;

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
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_external?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  organisation?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  course_ids?: Array<string | number>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class AssignExamModeratorDto {
  @ApiProperty()
  @IsNotEmpty()
  exam_id!: string | number;

  @ApiProperty()
  @IsNotEmpty()
  moderator_id!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  level?: number;

  @ApiPropertyOptional()
  @IsOptional()
  deadline?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  role?: 'paper_setter' | 'evaluator' | 'moderator' | 're_evaluator';
}

export class CreateModeratorSuggestionDto {
  @ApiProperty()
  @IsNotEmpty()
  course_id!: string | number;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  moderator_name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  moderator_contact?: Record<string, any>;
}

export class EvaluateBookletByBarcodeDto {
  @ApiProperty()
  @IsNotEmpty()
  marks!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  level?: number;

  @ApiPropertyOptional()
  @IsOptional()
  moderator_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  annotations?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: 'marked' | 'moderated';
}

export class ApplyMarksModerationDto {
  @ApiProperty()
  @IsNotEmpty()
  exam_paper_id!: string | number;

  @ApiProperty()
  @IsNotEmpty()
  moderator_id!: string | number;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  method!: 'sample_review' | 'scale' | 'add_constant' | 'remark';

  @ApiPropertyOptional()
  @IsOptional()
  params?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  criteria_id?: string | number | null;
}

export class BulkConfirmModerationDto {
  @ApiProperty()
  @IsArray()
  booklet_ids!: Array<string | number>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  decode_booklets?: boolean;
}

export class UpsertRemunerationDto {
  @ApiProperty()
  @IsNotEmpty()
  moderator_id!: string | number;

  @ApiProperty()
  @IsNotEmpty()
  exam_id!: string | number;

  @ApiProperty()
  @IsNotEmpty()
  sheets_evaluated!: number;

  @ApiProperty()
  @IsNotEmpty()
  rate!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  paid_on?: string | null;
}

// =========================================================================
// 5. EXAM FORMS, RAZORPAY FEES, RESULTS, RE-EVALUATION, LEDGERS, GRADE CARDS, TRANSCRIPTS
// =========================================================================

export class UpsertExamFormDto {
  @ApiProperty()
  @IsNotEmpty()
  exam_session_id!: string | number;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  semester_type?: 'odd' | 'even' | 'all' | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  includes?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  form_definition_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  form_schema?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  fee_applicable?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  fee_restriction?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  attendance_restriction?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  auto_select_subjects?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  lock_subject_selection?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  integration_account_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  accepts_responses?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class SubmitExamFormApplicationDto {
  @ApiPropertyOptional()
  @IsOptional()
  student_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  answers?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  courses?: Array<{
    course_id: string | number;
    kind?: 'regular' | 'backlog' | 'improvement';
  }>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  acknowledged_offline?: boolean;
}

export class ReviewExamFormApplicationDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  status!: 'submitted' | 'approved' | 'rejected' | 'registered';

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  acknowledged_offline?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  fee_amount?: string | number;
}

export class VerifyRazorpayExamPaymentDto {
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

export class CreateExamResultDto {
  @ApiProperty()
  @IsNotEmpty()
  exam_session_id!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  assessment_id?: string | number | null;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  result_type_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  template_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_external?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  consider_for_sgpa?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  website_slug?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  parent_result_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpdateExamResultDto {
  @ApiPropertyOptional()
  @IsOptional()
  exam_session_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  assessment_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  result_type_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  template_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_external?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  consider_for_sgpa?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  website_slug?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class CalculateResultDto {
  @ApiPropertyOptional()
  @IsOptional()
  grade_pattern_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  apply_grace_marks?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  across_linked_institutes?: boolean;
}

export class AwardGraceMarksDto {
  @ApiProperty()
  @IsNotEmpty()
  course_result_id!: string | number;

  @ApiProperty()
  @IsNotEmpty()
  marks!: string | number;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  rule_code!: string;
}

export class DecideResultApprovalDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  decision!: 'approved' | 'rejected' | 'returned';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remark?: string;
}

export class PublicResultLookupDto {
  @ApiProperty({ description: 'Student PRN, Enrollment No, or Admission No' })
  @IsString()
  @IsNotEmpty()
  prn!: string;

  @ApiPropertyOptional({ description: 'Date of birth in YYYY-MM-DD or DD/MM/YYYY format' })
  @IsOptional()
  @IsString()
  dob?: string;
}

export class CreateRevaluationRequestDto {
  @ApiProperty()
  @IsNotEmpty()
  attempt_id!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  kind?: 'revaluation' | 'recheck' | 'photocopy' | 'backlog_grievance';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;

  @ApiPropertyOptional()
  @IsOptional()
  re_evaluator_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  new_marks?: string | number | null;
}

export class UpdateRevaluationRequestDto {
  @ApiPropertyOptional()
  @IsOptional()
  re_evaluator_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  new_marks?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  revised_marks?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  linked_result_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  notify_email?: boolean;
}

export class BulkRevaluationActionDto {
  @ApiProperty()
  @IsArray()
  request_ids!: Array<string | number>;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  action!: 'confirm' | 'link_result' | 'recalculate' | 'reject' | 'reset' | 'approve_pass';

  @ApiPropertyOptional()
  @IsOptional()
  linked_result_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  notify_email?: boolean;
}

export class UpsertResultLedgerDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  columns?: any[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  sources?: Array<{
    exam_result_id: string | number;
    consider_backlog?: boolean;
    only_these_students?: boolean;
  }>;
}

export class UpsertGradeCardStructureDto {
  @ApiProperty()
  @IsNotEmpty()
  academic_year_id!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  program_id?: string | number | null;

  @ApiProperty()
  @IsNotEmpty()
  template_id!: string | number;

  @ApiProperty()
  @IsObject()
  config!: Record<string, any>;
}

export class IssueGradeCardsDto {
  @ApiProperty()
  @IsNotEmpty()
  structure_id!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  exam_result_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  student_ids?: Array<string | number>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  remark_ids?: Array<string | number>;
}

export class CreateTranscriptRequestDto {
  @ApiPropertyOptional()
  @IsOptional()
  student_id?: string | number;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  kind!: 'transcript' | 'grade_card' | 'consolidated' | 'migration' | 'degree';

  @ApiPropertyOptional()
  @IsOptional()
  copies?: number;
}

export class DecideTranscriptRequestDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  decision!: 'approved' | 'rejected' | 'issued';

  @ApiPropertyOptional()
  @IsOptional()
  template_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remark?: string;
}

export class AutonomousExamImportCsvDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  csv!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  mode?: 'insert' | 'update' | 'upsert';
}

export class AutonomousExamPrintDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  document_kind!:
    | 'hall_ticket'
    | 'barcode'
    | 'exam_fee_receipt'
    | 'question_paper'
    | 'model_answer'
    | 'result_summary'
    | 'result_ledger'
    | 'grade_card'
    | 'transcript'
    | 'moderator_list'
    | 'seating_plan'
    | 'attainment_report';

  @ApiPropertyOptional()
  @IsOptional()
  entity_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  student_ids?: Array<string | number>;

  @ApiPropertyOptional()
  @IsOptional()
  template_id?: string | number | null;
}

export class SendAutonomousExamEmailDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  purpose!: 'paper_setter' | 'moderator_assignment' | 'moderator_credentials' | 'revaluation_result';

  @ApiPropertyOptional()
  @IsOptional()
  exam_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  moderator_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  revaluation_request_id?: string | number;
}
