import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
} from 'class-validator';

export class RaUpsertExamModuleDto {
  @ApiProperty({ description: 'Course offering ID' })
  @IsNotEmpty()
  offering_id!: string | number;

  @ApiPropertyOptional({ description: 'Term ID (auto-derived from offering if omitted)' })
  @IsOptional()
  term_id?: string | number;

  @ApiProperty({ description: 'Internal exam / module title' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({ enum: ['internal', 'end_term', 'quiz', 'assignment', 'practical'] })
  @IsOptional()
  @IsIn(['internal', 'end_term', 'quiz', 'assignment', 'practical'])
  category?: 'internal' | 'end_term' | 'quiz' | 'assignment' | 'practical';

  @ApiPropertyOptional({ enum: ['theory', 'practical'], description: 'Theory vs Practical subject module tag' })
  @IsOptional()
  @IsIn(['theory', 'practical'])
  subject_kind?: 'theory' | 'practical';

  @ApiPropertyOptional({ enum: ['regular', 'backlog', 'summer', 'supplementary'] })
  @IsOptional()
  @IsIn(['regular', 'backlog', 'summer', 'supplementary'])
  scheme?: 'regular' | 'backlog' | 'summer' | 'supplementary';

  @ApiPropertyOptional({ enum: ['online', 'offline'] })
  @IsOptional()
  @IsIn(['online', 'offline'])
  mode?: 'online' | 'offline';

  @ApiPropertyOptional({ enum: ['draft', 'scheduled', 'live', 'marking', 'locked', 'published'] })
  @IsOptional()
  @IsIn(['draft', 'scheduled', 'live', 'marking', 'locked', 'published'])
  status?: 'draft' | 'scheduled' | 'live' | 'marking' | 'locked' | 'published';

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  show_result_to_students?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  starts_at?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  duration_min?: number | null;

  @ApiPropertyOptional({ default: '20.00' })
  @IsOptional()
  max_marks?: string | number;

  @ApiPropertyOptional({ default: '8.00' })
  @IsOptional()
  pass_marks?: string | number | null;

  @ApiPropertyOptional({ description: 'Set Score Out Of Value for Student Performance' })
  @IsOptional()
  score_out_of?: string | number | null;

  @ApiPropertyOptional({ description: 'Show Marks Without Decimal in Question Paper Print' })
  @IsOptional()
  @IsBoolean()
  show_marks_without_decimal?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  instructions?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  header_config?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  sections?: Array<Record<string, any>>;

  @ApiPropertyOptional()
  @IsOptional()
  question_paper_pattern_id?: string | number | null;
}

export class RaCopyExamDto {
  @ApiPropertyOptional()
  @IsOptional()
  target_offering_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;
}

export class RaCopyExamQuestionsDto {
  @ApiPropertyOptional()
  @IsOptional()
  source_exam_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  source_set_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  target_set_id?: string | number;
}

export class RaAddAttachmentDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  file_name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  mime_type?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  size_bytes?: number;
}

export class RaUpsertPaperSetDto {
  @ApiProperty()
  @IsNotEmpty()
  paper_id!: string | number;

  @ApiProperty({ example: 'A' })
  @IsString()
  @IsNotEmpty()
  label!: string;
}

export class RaSavePaperConfigDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  instructions?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  sections?: Array<{ id?: string; seq?: number; title: string; instructions?: string }>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  header_config?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  show_marks_without_decimal?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  score_out_of?: string | number | null;
}

export class RaUpsertQuestionDto {
  @ApiProperty()
  @IsNotEmpty()
  course_id!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  unit_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  co_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  pi_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  bloom_level?: number | null;

  @ApiProperty({
    enum: ['mcq_single', 'mcq_multi', 'true_false', 'one_word', 'numeric', 'descriptive', 'file_upload'],
  })
  @IsIn(['mcq_single', 'mcq_multi', 'true_false', 'one_word', 'numeric', 'descriptive', 'file_upload'])
  qtype!: 'mcq_single' | 'mcq_multi' | 'true_false' | 'one_word' | 'numeric' | 'descriptive' | 'file_upload';

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  body!: string;

  @ApiPropertyOptional()
  @IsOptional()
  options?: any;

  @ApiPropertyOptional()
  @IsOptional()
  answer_key?: any;

  @ApiPropertyOptional()
  @IsOptional()
  default_marks?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  difficulty?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  explanation?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  image_file_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  image_file_name?: string | null;

  @ApiPropertyOptional({ description: 'Custom pixel dimensions { width, height } for question image' })
  @IsOptional()
  @IsObject()
  image_px?: { width?: number; height?: number } | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @ApiPropertyOptional({ description: 'Optional paper_set ID to attach immediately' })
  @IsOptional()
  set_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  seq?: number;

  @ApiPropertyOptional()
  @IsOptional()
  marks?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  section_id?: string;
}

export class RaUpsertPaperQuestionDto {
  @ApiProperty()
  @IsNotEmpty()
  set_id!: string | number;

  @ApiProperty()
  @IsNotEmpty()
  question_id!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  seq?: number;

  @ApiProperty()
  @IsNotEmpty()
  marks!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  section_id?: string;

  @ApiPropertyOptional({ description: 'Optional question body edit for copied questions in paper' })
  @IsOptional()
  @IsString()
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
  @IsNumber()
  bloom_level?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  image_px?: { width?: number; height?: number } | null;
}

export class RaEnterQuestionScoresDto {
  @ApiPropertyOptional()
  @IsOptional()
  exam_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  paper_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  set_id?: string | number;

  @ApiProperty()
  @IsNotEmpty()
  student_id!: string | number;

  @ApiPropertyOptional({ enum: ['assigned', 'absent', 'in_progress', 'submitted', 'graded'] })
  @IsOptional()
  @IsIn(['assigned', 'absent', 'in_progress', 'submitted', 'graded'])
  status?: 'assigned' | 'absent' | 'in_progress' | 'submitted' | 'graded';

  @ApiPropertyOptional()
  @IsOptional()
  total_marks?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  scores?: Array<{
    question_id: string | number;
    marks: string | number | null;
    response?: any;
  }>;
}

export class RaBulkStudentPerformanceDto {
  @ApiProperty()
  @IsNotEmpty()
  exam_id!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  score_out_of?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  publish?: boolean;

  @ApiProperty()
  @IsArray()
  entries!: Array<{
    student_id: string | number;
    status?: 'absent' | 'graded' | 'present';
    total_marks?: string | number | null;
  }>;
}

export class RaClearScoresDto {
  @ApiProperty()
  @IsNotEmpty()
  exam_id!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  student_id?: string | number;
}

export class RaComputeAttainmentDto {
  @ApiProperty()
  @IsNotEmpty()
  offering_id!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  exam_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  batch_id?: string | number | null;

  @ApiPropertyOptional({ default: 60 })
  @IsOptional()
  @IsNumber()
  target_pct?: number;

  @ApiPropertyOptional({ default: 0.8 })
  @IsOptional()
  @IsNumber()
  direct_weight?: number;

  @ApiPropertyOptional({ default: 0.2 })
  @IsOptional()
  @IsNumber()
  indirect_weight?: number;

  @ApiPropertyOptional({ default: 2.4 })
  @IsOptional()
  @IsNumber()
  indirect_score?: number;
}

export class RaUpsertExamModuleTemplateDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty()
  @IsArray()
  modules!: Array<{
    id?: string;
    name: string;
    max: number;
    kind?: 'theory' | 'practical';
    is_active?: boolean;
  }>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class RaTemplateModuleItemDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  module_id?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty()
  @IsNumber()
  max!: number;

  @ApiPropertyOptional({ enum: ['theory', 'practical'] })
  @IsOptional()
  @IsIn(['theory', 'practical'])
  kind?: 'theory' | 'practical';

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class RaAssignTemplateUsersDto {
  @ApiProperty()
  @IsNotEmpty()
  template_id!: string | number;

  @ApiProperty()
  @IsArray()
  user_ids!: Array<string | number>;
}

export class RaUpsertResultSheetDto {
  @ApiProperty()
  @IsNotEmpty()
  offering_id!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  template_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  columns?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  round_off?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  score_out_of?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  custom_weightage?: Record<string, any> | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  publish?: boolean;
}

export class RaCreateResultUpdateRequestDto {
  @ApiProperty()
  @IsNotEmpty()
  result_sheet_id!: string | number;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  reason!: string;
}

export class RaDecideResultUpdateRequestDto {
  @ApiProperty({ enum: ['approved', 'declined'] })
  @IsIn(['approved', 'declined'])
  status!: 'approved' | 'declined';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remark?: string;
}

export class RaUpsertColumnTypeDto {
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
  @IsNumber()
  sort_order?: number;
}

export class RaUpsertLearnerRuleDto {
  @ApiPropertyOptional()
  @IsOptional()
  offering_id?: string | number | null;

  @ApiProperty()
  @IsArray()
  levels!: Array<Record<string, any>>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  remedial_assignment?: boolean;
}

export class RaImportCsvDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  csv!: string;

  @ApiPropertyOptional()
  @IsOptional()
  exam_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  set_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  offering_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  result_sheet_id?: string | number;

  @ApiPropertyOptional({ enum: ['insert', 'update', 'upsert'] })
  @IsOptional()
  @IsIn(['insert', 'update', 'upsert'])
  mode?: 'insert' | 'update' | 'upsert';
}

export class RaUpsertDocumentTemplateDto {
  @ApiPropertyOptional()
  @IsOptional()
  id?: string | number;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({ enum: ['question_paper', 'result_report', 'report_header_footer', 'student_report'] })
  @IsOptional()
  @IsIn(['question_paper', 'result_report', 'report_header_footer', 'student_report'])
  kind?: 'question_paper' | 'result_report' | 'report_header_footer' | 'student_report';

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
  footer_html?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  body_html?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_default?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class RaSaveScreenPreferenceDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  screen!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  columns?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  filters?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  page_size?: number;
}

export class RaUpdateGeneralSettingsDto {
  @ApiPropertyOptional()
  @IsOptional()
  default_score_out_of?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  default_round_off?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  show_marks_without_decimal_in_qp?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  co_target_threshold_pct?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  direct_weight?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  indirect_weight?: number;
}

export class RaPrintDto {
  @ApiProperty({
    enum: [
      'question_paper',
      'mark_sheet',
      'question_wise_attainment',
      'result_sheet',
      'student_result_card',
      'faculty_report',
      'semester_report',
      'consolidated_group_report',
    ],
  })
  @IsIn([
    'question_paper',
    'mark_sheet',
    'question_wise_attainment',
    'result_sheet',
    'student_result_card',
    'faculty_report',
    'semester_report',
    'consolidated_group_report',
  ])
  print_type!:
    | 'question_paper'
    | 'mark_sheet'
    | 'question_wise_attainment'
    | 'result_sheet'
    | 'student_result_card'
    | 'faculty_report'
    | 'semester_report'
    | 'consolidated_group_report';

  @ApiPropertyOptional()
  @IsOptional()
  exam_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  set_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  offering_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  result_sheet_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  student_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  section_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  term_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  template_id?: string | number;

  @ApiPropertyOptional({ enum: ['list', 'grid'] })
  @IsOptional()
  @IsIn(['list', 'grid'])
  view_mode?: 'list' | 'grid';

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  custom_columns?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  show_marks_without_decimal?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  round_off?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  custom_header?: Record<string, any>;
}
