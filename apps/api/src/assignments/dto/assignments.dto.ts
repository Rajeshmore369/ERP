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

export const ASSIGNMENT_TYPES = ['A', 'B', 'C'] as const;
export const ASSIGNMENT_STATUSES = ['draft', 'assigned', 'closed'] as const;
export const SUBMISSION_STATUSES = ['assigned', 'submitted', 'change_requested', 'graded', 'unassigned'] as const;
export const ASGN_QUESTION_TYPES = [
  'mcq_single',
  'mcq_multi',
  'true_false',
  'one_word',
  'numeric',
  'descriptive',
  'file_upload',
] as const;
export const ASGN_PRINT_TYPES = [
  'type_a',
  'type_b',
  'type_c',
  'sub_assignments_report',
  'course_file_register',
] as const;

export class AsgnUploadFileDto {
  @ApiProperty({ example: 'dsa_type_a_problem_sheet.pdf' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  file_name!: string;

  @ApiPropertyOptional({ example: 'application/pdf' })
  @IsOptional()
  @IsString()
  mime_type?: string;

  @ApiPropertyOptional({ example: 64200 })
  @IsOptional()
  @IsNumber()
  size_bytes?: number;
}

export class AsgnUpsertAssignmentDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  offering_id!: string | number;

  @ApiPropertyOptional({ example: null, description: 'Parent assignment id for Assignment Sets / Sub-assignments' })
  @IsOptional()
  parent_id?: string | number | null;

  @ApiProperty({ enum: ASSIGNMENT_TYPES, example: 'A' })
  @IsIn(ASSIGNMENT_TYPES)
  assignment_type!: (typeof ASSIGNMENT_TYPES)[number];

  @ApiProperty({ example: 'Assignment 1 (Type A): Heap & Balanced Tree Implementation Report' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(250)
  title!: string;

  @ApiPropertyOptional({ example: 'Download the attached problem brief, implement AVL rotations, and upload your PDF report.' })
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  instructions?: string | null;

  @ApiPropertyOptional({ example: null })
  @IsOptional()
  file_id?: string | number | null;

  @ApiPropertyOptional({ example: 'problem_brief_unit1.pdf', description: 'Convenience field to register a stored_file on Type A create/update' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  file_name?: string | null;

  @ApiPropertyOptional({ example: '20.00' })
  @IsOptional()
  max_marks?: number | string | null;

  @ApiPropertyOptional({ example: '2026-12-28T18:00:00.000Z' })
  @IsOptional()
  @IsString()
  due_at?: string | null;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  is_remedial?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  grading_closed?: boolean;

  @ApiPropertyOptional({ enum: ASSIGNMENT_STATUSES, default: 'draft' })
  @IsOptional()
  @IsIn(ASSIGNMENT_STATUSES)
  status?: (typeof ASSIGNMENT_STATUSES)[number];

  @ApiPropertyOptional({ example: null })
  @IsOptional()
  created_by?: string | number | null;
}

export class AsgnCreateSubAssignmentDto {
  @ApiProperty({ example: 'Set B — Advanced Graph Shortest-Path Variant' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(250)
  title!: string;

  @ApiPropertyOptional({ enum: ASSIGNMENT_TYPES })
  @IsOptional()
  @IsIn(ASSIGNMENT_TYPES)
  assignment_type?: (typeof ASSIGNMENT_TYPES)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  instructions?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  file_id?: string | number | null;

  @ApiPropertyOptional({ example: 'set_b_handout.pdf' })
  @IsOptional()
  @IsString()
  file_name?: string | null;

  @ApiPropertyOptional({ example: '10.00' })
  @IsOptional()
  max_marks?: number | string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  due_at?: string | null;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  is_remedial?: boolean;
}

export class AsgnCopyAssignmentDto {
  @ApiPropertyOptional({ example: 'Copy of Assignment 1' })
  @IsOptional()
  @IsString()
  @MaxLength(250)
  title?: string;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  offering_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  due_at?: string | null;
}

export class AsgnUpsertAssignmentQuestionDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  assignment_id!: string | number;

  @ApiPropertyOptional({ example: '1', description: 'Existing Question Bank question_id' })
  @IsOptional()
  question_id?: string | number;

  @ApiPropertyOptional({ type: [String], description: 'Bulk Question Bank question_ids' })
  @IsOptional()
  @IsArray()
  question_ids?: Array<string | number>;

  @ApiPropertyOptional({ enum: ASGN_QUESTION_TYPES, description: 'Create a new question directly if question_id is omitted' })
  @IsOptional()
  @IsIn(ASGN_QUESTION_TYPES)
  qtype?: (typeof ASGN_QUESTION_TYPES)[number];

  @ApiPropertyOptional({ example: 'Derive the amortized cost of dynamic table doubling using the potential method.' })
  @IsOptional()
  @IsString()
  @MaxLength(8000)
  body?: string;

  @ApiPropertyOptional()
  @IsOptional()
  options?: any;

  @ApiPropertyOptional()
  @IsOptional()
  answer_key?: any;

  @ApiPropertyOptional()
  @IsOptional()
  co_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  pi_id?: string | number | null;

  @ApiPropertyOptional({ example: 4 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(6)
  bloom_level?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(8000)
  explanation?: string | null;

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

export class AsgnUpdateAssignmentQuestionDto {
  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(500)
  seq?: number;

  @ApiPropertyOptional({ example: '5.00' })
  @IsOptional()
  marks?: number | string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(8000)
  body?: string;

  @ApiPropertyOptional()
  @IsOptional()
  options?: any;

  @ApiPropertyOptional()
  @IsOptional()
  answer_key?: any;
}

export class AsgnAssignStudentsDto {
  @ApiPropertyOptional({ type: [String], example: ['1', '2'] })
  @IsOptional()
  @IsArray()
  student_ids?: Array<string | number>;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  section_id?: string | number | null;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  assign_all_section_students?: boolean;
}

export class AsgnUnassignStudentsDto {
  @ApiProperty({ type: [String], example: ['1'] })
  @IsArray()
  student_ids!: Array<string | number>;
}

export class AsgnUpsertSubmissionDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  assignment_id!: string | number;

  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  student_id!: string | number;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  file_ids?: Array<string | number>;

  @ApiPropertyOptional()
  @IsOptional()
  answers?: any;

  @ApiPropertyOptional({ enum: SUBMISSION_STATUSES })
  @IsOptional()
  @IsIn(SUBMISSION_STATUSES)
  status?: (typeof SUBMISSION_STATUSES)[number];

  @ApiPropertyOptional({ example: '16.00' })
  @IsOptional()
  marks?: number | string | null;

  @ApiPropertyOptional({ example: 'A' })
  @IsOptional()
  @IsString()
  grade?: string | null;

  @ApiPropertyOptional({ example: 'Advanced Learner' })
  @IsOptional()
  @IsString()
  learner_level?: string | null;

  @ApiPropertyOptional({ example: 'Well-structured complexity proof and clean rotation diagrams.' })
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  feedback?: string | null;
}

export class AsgnGradeSubmissionDto {
  @ApiPropertyOptional({ example: '18.00' })
  @IsOptional()
  marks?: number | string | null;

  @ApiPropertyOptional({ default: false, description: 'For Type C objective assignments, auto-compute marks from objective answer keys' })
  @IsOptional()
  @IsBoolean()
  auto_score_type_c?: boolean;

  @ApiPropertyOptional({ example: 'A+' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  grade?: string | null;

  @ApiPropertyOptional({ example: 'Advanced Learner' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  learner_level?: string | null;

  @ApiPropertyOptional({ example: 'Excellent mastery of recurrence relations and heap invariants.' })
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  feedback?: string | null;

  @ApiPropertyOptional({ enum: ['stay', 'previous', 'next'], default: 'stay' })
  @IsOptional()
  @IsIn(['stay', 'previous', 'next'])
  navigate?: 'stay' | 'previous' | 'next';
}

export class AsgnRequestChangeDto {
  @ApiProperty({
    example: 'Please re-upload page 2 with clear step-by-step LR double rotation balance factor labels.',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  feedback!: string;
}

export class AsgnUpsertLearnerLevelRuleDto {
  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  offering_id?: string | number | null;

  @ApiProperty({
    description: 'Enhanced Learner Status Configuration with Multiple Performance Levels',
    example: [
      { name: 'slow', label: 'Slow Learner', min_pct: 0, max_pct: 39.99, grade: 'D', needs_remedial: true },
      { name: 'developing', label: 'Developing Learner', min_pct: 40, max_pct: 59.99, grade: 'C', needs_remedial: false },
      { name: 'proficient', label: 'Proficient Learner', min_pct: 60, max_pct: 74.99, grade: 'B', needs_remedial: false },
      { name: 'advanced', label: 'Advanced Learner', min_pct: 75, max_pct: 89.99, grade: 'A', needs_remedial: false },
      { name: 'exemplary', label: 'Exemplary / Honours Learner', min_pct: 90, max_pct: 100, grade: 'O', needs_remedial: false },
    ],
  })
  @IsArray()
  levels!: Array<Record<string, any>>;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  remedial_assignment?: boolean;
}

export class AsgnImportCsvDto {
  @ApiProperty({ description: 'Raw CSV content with header row' })
  @IsString()
  @IsNotEmpty()
  csv!: string;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  assignment_id?: string | number | null;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  offering_id?: string | number | null;
}

export class AsgnStudentSubmitDto {
  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  student_id?: string | number | null;

  @ApiPropertyOptional({ type: [String], example: ['1'] })
  @IsOptional()
  @IsArray()
  file_ids?: Array<string | number>;

  @ApiPropertyOptional({ example: 'student_solution_report.pdf' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  uploaded_file_name?: string | null;

  @ApiPropertyOptional({
    example: {
      note: 'Uploaded signed PDF solution.',
      items: [{ question_id: '1', answer: 'A' }],
    },
  })
  @IsOptional()
  answers?: any;
}

export class AsgnUpdateSettingsDto {
  @ApiPropertyOptional({ example: '20.00' })
  @IsOptional()
  default_max_marks?: number | string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  show_remarks_on_mobile_app?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  auto_score_type_c_on_submit?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  enable_course_file_admin_view?: boolean;
}

export class AsgnSaveScreenPreferenceDto {
  @ApiProperty({ example: 'assignments.dashboard' })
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

export class AsgnUpsertTemplateDto {
  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  id?: string | number;

  @ApiProperty({ example: 'Official Assignment & Internal Test Assessment Dossier' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name!: string;

  @ApiPropertyOptional({ enum: ['question_paper', 'course_file', 'result_report'], default: 'question_paper' })
  @IsOptional()
  @IsIn(['question_paper', 'course_file', 'result_report'])
  kind?: 'question_paper' | 'course_file' | 'result_report';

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

export class AsgnPrintDto {
  @ApiPropertyOptional({ enum: ASGN_PRINT_TYPES, default: 'type_a' })
  @IsOptional()
  @IsIn(ASGN_PRINT_TYPES)
  print_type?: (typeof ASGN_PRINT_TYPES)[number];

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  assignment_id?: string | number;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  offering_id?: string | number;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  template_id?: string | number;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  include_answer_key?: boolean;
}
