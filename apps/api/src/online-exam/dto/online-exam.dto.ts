import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const OE_EXAM_CATEGORIES = ['internal', 'end_term', 'quiz', 'assignment', 'practical'] as const;
export const OE_EXAM_SCHEMES = ['regular', 'backlog', 'summer', 'supplementary'] as const;
export const OE_EXAM_MODES = ['online', 'offline'] as const;
export const OE_EXAM_STATUSES = ['draft', 'scheduled', 'live', 'marking', 'locked', 'published'] as const;
export const OE_QUESTION_TYPES = [
  'mcq_single',
  'mcq_multi',
  'true_false',
  'one_word',
  'numeric',
  'descriptive',
  'file_upload',
] as const;
export const OE_ATTEMPT_STATUSES = ['assigned', 'absent', 'in_progress', 'submitted', 'graded'] as const;
export const OE_PROCTOR_KINDS = [
  'tab_switch',
  'face_missing',
  'multiple_faces',
  'fullscreen_exit',
  'copy_paste',
  'snapshot',
] as const;
export const OE_PRINT_TYPES = ['question_paper', 'result_analysis', 'exam_details'] as const;

export class OeUpsertExamDto {
  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  term_id?: string | number;

  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  offering_id!: string | number;

  @ApiProperty({ example: 'Unit 1 Online Objective Quiz — Trees & Heaps' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(250)
  name!: string;

  @ApiPropertyOptional({ enum: OE_EXAM_CATEGORIES, default: 'quiz' })
  @IsOptional()
  @IsIn(OE_EXAM_CATEGORIES)
  category?: (typeof OE_EXAM_CATEGORIES)[number];

  @ApiPropertyOptional({ enum: OE_EXAM_SCHEMES, default: 'regular' })
  @IsOptional()
  @IsIn(OE_EXAM_SCHEMES)
  scheme?: (typeof OE_EXAM_SCHEMES)[number];

  @ApiPropertyOptional({ enum: OE_EXAM_MODES, default: 'online' })
  @IsOptional()
  @IsIn(OE_EXAM_MODES)
  mode?: (typeof OE_EXAM_MODES)[number];

  @ApiPropertyOptional({ enum: OE_EXAM_STATUSES, default: 'draft' })
  @IsOptional()
  @IsIn(OE_EXAM_STATUSES)
  status?: (typeof OE_EXAM_STATUSES)[number];

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  show_result_to_students?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  proctoring?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  requires_model_answer?: boolean;

  @ApiPropertyOptional({ example: null })
  @IsOptional()
  assessment_id?: string | number | null;

  @ApiPropertyOptional({ example: null })
  @IsOptional()
  paper_setter_id?: string | number | null;

  @ApiPropertyOptional({ example: null })
  @IsOptional()
  question_paper_pattern_id?: string | number | null;

  @ApiPropertyOptional({ example: '2026-12-15T04:30:00.000Z' })
  @IsOptional()
  @IsString()
  starts_at?: string | null;

  @ApiPropertyOptional({ example: 45 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(600)
  duration_min?: number;

  @ApiPropertyOptional({ example: '20.00' })
  @IsOptional()
  max_marks?: number | string;

  @ApiPropertyOptional({ example: '8.00' })
  @IsOptional()
  pass_marks?: number | string | null;

  @ApiPropertyOptional({
    example: {
      shuffle_questions: true,
      shuffle_answers: true,
      block_mobile: false,
      late_submit: false,
      instructions: 'Answer all objective questions carefully. Proctoring events are logged for faculty review.',
      proctoring_config: {
        warn_on_tab_switch: true,
        warn_on_fullscreen_exit: true,
        warn_on_copy_paste: true,
        snapshot_interval_sec: 120,
      },
    },
  })
  @IsOptional()
  @IsObject()
  settings?: Record<string, any>;

  @ApiPropertyOptional({ example: 'A' })
  @IsOptional()
  @IsString()
  default_set_label?: string;
}

export class OeCopyExamDto {
  @ApiPropertyOptional({ example: 'Copy of Unit 1 Online Objective Quiz' })
  @IsOptional()
  @IsString()
  @MaxLength(250)
  name?: string;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  term_id?: string | number;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  offering_id?: string | number;

  @ApiPropertyOptional({ example: '2026-12-20T04:30:00.000Z' })
  @IsOptional()
  @IsString()
  starts_at?: string | null;
}

export class OeUpdateExamStatusDto {
  @ApiPropertyOptional({ enum: OE_EXAM_STATUSES })
  @IsOptional()
  @IsIn(OE_EXAM_STATUSES)
  status?: (typeof OE_EXAM_STATUSES)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  show_result_to_students?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  proctoring?: boolean;
}

export class OeUpsertExamPaperDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  exam_id!: string | number;

  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  offering_id!: string | number;

  @ApiPropertyOptional({ example: '2026-12-15T04:30:00.000Z' })
  @IsOptional()
  @IsString()
  starts_at?: string | null;

  @ApiPropertyOptional({ example: 45 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(600)
  duration_min?: number | null;

  @ApiProperty({ example: '20.00' })
  @IsNotEmpty()
  max_marks!: number | string;

  @ApiPropertyOptional({ example: '8.00' })
  @IsOptional()
  pass_marks?: number | string | null;

  @ApiPropertyOptional({ example: { shuffle_questions: true, shuffle_answers: true } })
  @IsOptional()
  @IsObject()
  settings?: Record<string, any>;
}

export class OeCreatePaperSetDto {
  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  paper_id?: string | number;

  @ApiProperty({ example: 'B' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  label!: string;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  source_set_id?: string | number | null;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  shuffle_from_source?: boolean;
}

export class OeUpsertQuestionDto {
  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  course_id?: string | number;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  exam_id?: string | number | null;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  set_id?: string | number | null;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(500)
  seq?: number;

  @ApiPropertyOptional({ example: '2.00' })
  @IsOptional()
  paper_marks?: number | string;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  unit_id?: string | number | null;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  co_id?: string | number | null;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  pi_id?: string | number | null;

  @ApiPropertyOptional({ example: 3 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(6)
  bloom_level?: number | null;

  @ApiProperty({ enum: OE_QUESTION_TYPES, example: 'mcq_single' })
  @IsIn(OE_QUESTION_TYPES)
  qtype!: (typeof OE_QUESTION_TYPES)[number];

  @ApiProperty({ example: 'What is the worst-case time complexity of binary search on a sorted array of n elements?' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(8000)
  body!: string;

  @ApiPropertyOptional({
    example: [
      { key: 'A', text: 'O(log n)' },
      { key: 'B', text: 'O(n)' },
      { key: 'C', text: 'O(n log n)' },
      { key: 'D', text: 'O(1)' },
    ],
  })
  @IsOptional()
  options?: any;

  @ApiPropertyOptional({ example: { correct: 'A', shuffle_answers: true } })
  @IsOptional()
  answer_key?: any;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  shuffle_answers?: boolean;

  @ApiPropertyOptional({ example: '2.00', default: '1.00' })
  @IsOptional()
  default_marks?: number | string;

  @ApiPropertyOptional({ example: 2 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  difficulty?: number | null;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  created_by?: string | number | null;

  @ApiPropertyOptional({ example: 'Binary search halves the search interval in each step, yielding O(log n).' })
  @IsOptional()
  @IsString()
  @MaxLength(8000)
  explanation?: string | null;

  @ApiPropertyOptional({ example: null })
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

export class OeCopyQuestionDto {
  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  target_course_id?: string | number | null;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  attach_to_set_id?: string | number | null;

  @ApiPropertyOptional({ example: '2.00' })
  @IsOptional()
  marks?: number | string | null;
}

export class OeBulkUpdateQuestionsDto {
  @ApiProperty({ type: [String], example: ['1', '2'] })
  @IsArray()
  question_ids!: Array<string | number>;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  set_id?: string | number | null;

  @ApiPropertyOptional({ example: '3.00' })
  @IsOptional()
  marks?: number | string;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  co_id?: string | number | null;

  @ApiPropertyOptional({ example: 4 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(6)
  bloom_level?: number | null;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  pi_id?: string | number | null;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  shuffle_answers?: boolean;

  @ApiPropertyOptional({ example: '2', description: 'Move/copy questions to target paper_set id' })
  @IsOptional()
  target_set_id?: string | number | null;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class OeUpsertPaperQuestionDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  set_id!: string | number;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  question_id?: string | number;

  @ApiPropertyOptional({ type: [String], example: ['1', '2'] })
  @IsOptional()
  @IsArray()
  question_ids?: Array<string | number>;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(500)
  seq?: number;

  @ApiPropertyOptional({ example: '2.00' })
  @IsOptional()
  marks?: number | string;
}

export class OeUpdatePaperQuestionDto {
  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(500)
  seq?: number;

  @ApiPropertyOptional({ example: '4.00' })
  @IsOptional()
  marks?: number | string;

  @ApiPropertyOptional({ example: '2' })
  @IsOptional()
  target_set_id?: string | number | null;
}

export class OeBulkDeletePaperQuestionsDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  set_id!: string | number;

  @ApiProperty({ type: [String], example: ['1', '2'] })
  @IsArray()
  question_ids!: Array<string | number>;
}

export class OeUpsertExamAssignmentDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  exam_id!: string | number;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  student_id?: string | number | null;

  @ApiPropertyOptional({ type: [String], example: ['1', '2'] })
  @IsOptional()
  @IsArray()
  student_ids?: Array<string | number>;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  section_id?: string | number | null;

  @ApiPropertyOptional({ type: [String], example: ['1'] })
  @IsOptional()
  @IsArray()
  section_ids?: Array<string | number>;

  @ApiPropertyOptional({ example: '2026-12-14T00:00:00.000Z' })
  @IsOptional()
  @IsString()
  opens_at?: string | null;

  @ApiPropertyOptional({ example: '2026-12-30T23:59:59.000Z' })
  @IsOptional()
  @IsString()
  closes_at?: string | null;
}

export class OeCreateRemedialAssignmentDto {
  @ApiProperty({ example: '1', description: 'Source exam whose slow learners need remedial assignment' })
  @IsNotEmpty()
  source_exam_id!: string | number;

  @ApiPropertyOptional({
    example: '2',
    description: 'Existing remedial online exam id; if omitted, a remedial online assignment exam is auto-created from source exam',
  })
  @IsOptional()
  remedial_exam_id?: string | number | null;

  @ApiPropertyOptional({ example: 'Remedial Objective Assignment — Unit 1 Foundation Recovery' })
  @IsOptional()
  @IsString()
  @MaxLength(250)
  remedial_title?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  student_ids?: Array<string | number>;

  @ApiPropertyOptional({ example: 40 })
  @IsOptional()
  max_pct_override?: number;

  @ApiPropertyOptional({ example: '2026-12-15T00:00:00.000Z' })
  @IsOptional()
  @IsString()
  opens_at?: string | null;

  @ApiPropertyOptional({ example: '2026-12-31T23:59:59.000Z' })
  @IsOptional()
  @IsString()
  closes_at?: string | null;
}

export class OeUpsertExamAttemptDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  paper_id!: string | number;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  set_id?: string | number | null;

  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  student_id!: string | number;

  @ApiPropertyOptional({ enum: OE_ATTEMPT_STATUSES, default: 'assigned' })
  @IsOptional()
  @IsIn(OE_ATTEMPT_STATUSES)
  status?: (typeof OE_ATTEMPT_STATUSES)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  started_at?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  submitted_at?: string | null;

  @ApiPropertyOptional({ example: { browser: 'Chrome', os: 'Windows', device: 'desktop' } })
  @IsOptional()
  @IsObject()
  client_info?: Record<string, any> | null;

  @ApiPropertyOptional({ example: '14.00' })
  @IsOptional()
  total_marks?: number | string | null;
}

export class OeUpsertQuestionScoreDto {
  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  attempt_id?: string | number;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  question_id?: string | number;

  @ApiPropertyOptional({ example: { answer: 'A' } })
  @IsOptional()
  response?: any;

  @ApiPropertyOptional({ example: '2.00' })
  @IsOptional()
  marks?: number | string | null;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  graded_by?: string | number | null;
}

export class OeUpsertProctorEventDto {
  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  attempt_id?: string | number;

  @ApiProperty({ enum: OE_PROCTOR_KINDS, example: 'tab_switch' })
  @IsIn(OE_PROCTOR_KINDS)
  kind!: (typeof OE_PROCTOR_KINDS)[number];

  @ApiPropertyOptional({ example: null })
  @IsOptional()
  snapshot_file_id?: string | number | null;

  @ApiPropertyOptional({ example: 'proctor_webcam_snapshot_01.jpg' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  snapshot_file_name?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  at?: string | null;
}

export class OeUpsertLearnerLevelRuleDto {
  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  offering_id?: string | number | null;

  @ApiProperty({
    example: [
      { name: 'slow', label: 'Slow Learner', min_pct: 0, max_pct: 40 },
      { name: 'average', label: 'Average Learner', min_pct: 40.01, max_pct: 74.99 },
      { name: 'advanced', label: 'Advanced Learner', min_pct: 75, max_pct: 100 },
    ],
  })
  @IsArray()
  levels!: Array<Record<string, any>>;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  remedial_assignment?: boolean;
}

export class OeUpsertBloomLookupDto {
  @ApiProperty({ example: '1', description: 'Bloom level number 1..6' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(10)
  code!: string;

  @ApiProperty({ example: 'L1: Remember & Recall' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  label!: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  sort_order?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @ApiPropertyOptional({ example: { action_verbs: 'Define, List, Recall, Identify' } })
  @IsOptional()
  @IsObject()
  meta?: Record<string, any>;
}

export class OeImportCsvDto {
  @ApiProperty({ description: 'Raw CSV content with header row' })
  @IsString()
  @IsNotEmpty()
  csv!: string;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  exam_id?: string | number | null;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  set_id?: string | number | null;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  course_id?: string | number | null;
}

export class OeStudentStartExamDto {
  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  student_id?: string | number | null;

  @ApiPropertyOptional({ example: { device: 'desktop', user_agent: 'Mozilla/5.0' } })
  @IsOptional()
  @IsObject()
  client_info?: Record<string, any>;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  is_mobile?: boolean;
}

export class OeStudentSaveAnswerDto {
  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  question_id?: string | number;

  @ApiPropertyOptional({ example: { answer: 'A' } })
  @IsOptional()
  response?: any;

  @ApiPropertyOptional({
    type: [Object],
    example: [{ question_id: '1', response: { answer: 'A' } }],
  })
  @IsOptional()
  @IsArray()
  answers?: Array<{ question_id: string | number; response: any }>;
}

export class OeStudentSubmitAttemptDto {
  @ApiPropertyOptional({
    type: [Object],
    example: [{ question_id: '1', response: { answer: 'A' } }],
  })
  @IsOptional()
  @IsArray()
  answers?: Array<{ question_id: string | number; response: any }>;

  @ApiPropertyOptional({ example: { submitted_from: 'student_web' } })
  @IsOptional()
  @IsObject()
  client_info?: Record<string, any>;
}

export class OeUpdateSettingsDto {
  @ApiPropertyOptional({ example: 45 })
  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(600)
  default_duration_min?: number;

  @ApiPropertyOptional({ example: '40.00' })
  @IsOptional()
  default_pass_percentage?: number | string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  default_proctoring?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  default_show_result_to_students?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  default_shuffle_questions?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  default_shuffle_answers?: boolean;

  @ApiPropertyOptional({ example: 120 })
  @IsOptional()
  @IsInt()
  @Min(15)
  @Max(3600)
  snapshot_interval_sec?: number;
}

export class OeSaveScreenPreferenceDto {
  @ApiProperty({ example: 'online_exam.exams' })
  @IsString()
  @IsNotEmpty()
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

export class OeUpsertTemplateDto {
  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  id?: string | number;

  @ApiProperty({ example: 'Official Online Exam Question Paper & Result Analysis Dossier' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name!: string;

  @ApiPropertyOptional({ enum: ['question_paper', 'result_report'], default: 'question_paper' })
  @IsOptional()
  @IsIn(['question_paper', 'result_report'])
  kind?: 'question_paper' | 'result_report';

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

export class OePrintDto {
  @ApiPropertyOptional({ enum: OE_PRINT_TYPES, default: 'question_paper' })
  @IsOptional()
  @IsIn(OE_PRINT_TYPES)
  print_type?: (typeof OE_PRINT_TYPES)[number];

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  exam_id?: string | number;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  paper_id?: string | number;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  set_id?: string | number;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  template_id?: string | number;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  include_answer_key?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  include_obe_tags?: boolean;
}
