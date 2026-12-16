import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsDefined,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export const RUBRIC_APPLIES_TO = ['project', 'seminar', 'internship', 'assignment'] as const;
export const STUDENT_WORK_KINDS = ['project', 'seminar', 'internship'] as const;
export const RUBRICS_PRINT_TYPES = [
  'rubric_full',
  'project_evaluation',
  'project_list_report',
] as const;

export class RubricLevelInputDto {
  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  id?: string | number;

  @ApiProperty({ example: 'Exemplary' })
  @IsString()
  name!: string;

  @ApiProperty({ example: 4 })
  @IsDefined()
  score!: number | string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  seq?: number;
}

export class RubricScaleCellDto {
  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  seq?: number;

  @ApiProperty({ example: 4 })
  @IsNumber()
  score!: number;

  @ApiProperty({ example: 'Exemplary' })
  @IsString()
  label!: string;

  @ApiPropertyOptional({
    example:
      'Formulates rigorous problem bounds grounded in peer-reviewed benchmarks, quantifiable constraints, and complete edge-case analysis.',
  })
  @IsOptional()
  @IsString()
  desc?: string;
}

export class RubricCriterionInputDto {
  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  id?: string | number;

  @ApiPropertyOptional({ example: '1', nullable: true, description: 'Null for Custom Category; set for Performance Indicator linked criterion' })
  @IsOptional()
  pi_id?: string | number | null;

  @ApiProperty({ example: 'System Architecture, Modular Implementation & Automated Verification' })
  @IsString()
  title!: string;

  @ApiPropertyOptional({ type: [RubricScaleCellDto] })
  @IsOptional()
  @IsArray()
  scale?: Array<Record<string, any>>;
}

export class RubricsUpsertRubricDto {
  @ApiProperty({ example: 'RUB-CAP-01' })
  @IsString()
  @MaxLength(80)
  code!: string;

  @ApiProperty({
    maxLength: 500,
    example:
      'Capstone Project Architecture, Algorithmic Implementation & Experimental Verification Rubric',
  })
  @IsString()
  title!: string;

  @ApiProperty({ enum: RUBRIC_APPLIES_TO, example: 'project' })
  @IsIn(RUBRIC_APPLIES_TO)
  applies_to!: (typeof RUBRIC_APPLIES_TO)[number];

  @ApiPropertyOptional({ type: [RubricLevelInputDto], description: 'Optional initial or updated levels for atomic rubric save' })
  @IsOptional()
  @IsArray()
  levels?: Array<Record<string, any>>;

  @ApiPropertyOptional({ type: [RubricCriterionInputDto], description: 'Optional initial or updated criteria/categories for atomic rubric save' })
  @IsOptional()
  @IsArray()
  criteria?: Array<Record<string, any>>;
}

export class RubricsUpdateFullDto {
  @ApiPropertyOptional({ example: 'RUB-CAP-01' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  code?: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional({ enum: RUBRIC_APPLIES_TO })
  @IsOptional()
  @IsIn(RUBRIC_APPLIES_TO)
  applies_to?: (typeof RUBRIC_APPLIES_TO)[number];

  @ApiPropertyOptional({ type: [RubricLevelInputDto] })
  @IsOptional()
  @IsArray()
  levels?: Array<Record<string, any>>;

  @ApiPropertyOptional({ type: [RubricCriterionInputDto] })
  @IsOptional()
  @IsArray()
  criteria?: Array<Record<string, any>>;
}

export class RubricsUpsertLevelDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  rubric_id!: string | number;

  @ApiProperty({ example: 'Exemplary' })
  @IsString()
  @MaxLength(120)
  name!: string;

  @ApiProperty({ example: 4 })
  @IsDefined()
  score!: number | string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  seq?: number;
}

export class RubricsUpsertCriterionDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  rubric_id!: string | number;

  @ApiPropertyOptional({ example: null, nullable: true })
  @IsOptional()
  pi_id?: string | number | null;

  @ApiProperty({ example: 'Oral Viva Defence & Team Collaboration (Custom Category)' })
  @IsString()
  @MaxLength(1000)
  title!: string;

  @ApiPropertyOptional({ type: [RubricScaleCellDto] })
  @IsOptional()
  @IsArray()
  scale?: Array<Record<string, any>>;
}

export class RubricsSelectFromPiDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  rubric_id!: string | number;

  @ApiProperty({ example: ['1', '2'], description: 'One or more performance_indicator IDs to add as PI-linked rubric criteria' })
  @IsArray()
  pi_ids!: Array<string | number>;

  @ApiPropertyOptional({ description: 'Optional custom title override when selecting a single PI' })
  @IsOptional()
  @IsString()
  custom_title?: string;

  @ApiPropertyOptional({ description: 'Optional scale descriptor overrides' })
  @IsOptional()
  @IsArray()
  scale?: Array<Record<string, any>>;
}

export class RubricsAddLevelAndCategoryDto {
  @ApiPropertyOptional({ type: RubricLevelInputDto })
  @IsOptional()
  level?: Record<string, any>;

  @ApiPropertyOptional({ type: RubricCriterionInputDto })
  @IsOptional()
  category?: Record<string, any>;
}

export class RubricsUpsertProjectTypeDto {
  @ApiPropertyOptional({ example: 'industry_capstone' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  code?: string;

  @ApiProperty({ example: 'Industry-Co-Guided AI Capstone Project' })
  @IsString()
  @MaxLength(180)
  label!: string;

  @ApiPropertyOptional({ example: 11 })
  @IsOptional()
  @IsNumber()
  sort_order?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @ApiPropertyOptional({ enum: STUDENT_WORK_KINDS, example: 'project' })
  @IsOptional()
  @IsString()
  default_kind?: string;
}

export class RubricsUpsertProjectDto {
  @ApiProperty({ enum: STUDENT_WORK_KINDS, example: 'project' })
  @IsIn(STUDENT_WORK_KINDS)
  kind!: (typeof STUDENT_WORK_KINDS)[number];

  @ApiProperty({ example: 'Autonomous Drone Crop Health Telemetry & Edge Inference Platform' })
  @IsString()
  @MaxLength(500)
  title!: string;

  @ApiPropertyOptional({ example: '1', nullable: true })
  @IsOptional()
  offering_id?: string | number | null;

  @ApiPropertyOptional({ example: '1', nullable: true })
  @IsOptional()
  guide_id?: string | number | null;

  @ApiPropertyOptional({ example: 'AgriSense Robotics Pvt. Ltd.', nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(250)
  organisation?: string | null;

  @ApiPropertyOptional({ example: '2026-07-15', nullable: true })
  @IsOptional()
  @IsString()
  from_date?: string | null;

  @ApiPropertyOptional({ example: '2026-11-30', nullable: true })
  @IsOptional()
  @IsString()
  to_date?: string | null;

  @ApiPropertyOptional({ example: '1', nullable: true })
  @IsOptional()
  project_type_id?: string | number | null;

  @ApiPropertyOptional({
    example: {
      rubrics: [
        { rubric_id: '1', weight_pct: 70 },
        { rubric_id: '2', weight_pct: 30 },
      ],
    },
  })
  @IsOptional()
  rubric_weightage?: Record<string, any> | null;

  @ApiPropertyOptional({ example: ['1', '2'], description: 'Optional initial student attendee IDs' })
  @IsOptional()
  @IsArray()
  student_ids?: Array<string | number>;
}

export class RubricsProjectBasicDetailsDto {
  @ApiPropertyOptional({ enum: STUDENT_WORK_KINDS })
  @IsOptional()
  @IsIn(STUDENT_WORK_KINDS)
  kind?: (typeof STUDENT_WORK_KINDS)[number];

  @ApiProperty({ example: 'Autonomous Drone Crop Health Telemetry & Edge Inference Platform' })
  @IsString()
  @MaxLength(500)
  title!: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  offering_id?: string | number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  guide_id?: string | number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(250)
  organisation?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  from_date?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  to_date?: string | null;
}

export class RubricsManageMembersDto {
  @ApiProperty({ example: ['1', '2'] })
  @IsArray()
  student_ids!: Array<string | number>;
}

export class RubricsUpsertWorkMemberDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  work_id!: string | number;

  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  student_id!: string | number;
}

export class RubricsManageProjectRubricsDto {
  @ApiProperty({
    example: [
      { rubric_id: '1', weight_pct: 60 },
      { rubric_id: '2', weight_pct: 40 },
    ],
  })
  @IsArray()
  rubrics!: Array<{ rubric_id: string | number; weight_pct?: number | string }>;

  @ApiPropertyOptional({ example: 'Review 1 (60%) + Final Viva (40%)' })
  @IsOptional()
  @IsString()
  notes?: string;
}

export class RubricsEditTypeWeightageDto {
  @ApiPropertyOptional({ enum: STUDENT_WORK_KINDS })
  @IsOptional()
  @IsIn(STUDENT_WORK_KINDS)
  kind?: (typeof STUDENT_WORK_KINDS)[number];

  @ApiPropertyOptional({ example: '1', nullable: true })
  @IsOptional()
  project_type_id?: string | number | null;

  @ApiPropertyOptional({
    example: [
      { rubric_id: '1', weight_pct: 70 },
      { rubric_id: '2', weight_pct: 30 },
    ],
  })
  @IsOptional()
  @IsArray()
  rubrics?: Array<{ rubric_id: string | number; weight_pct: number | string }>;

  @ApiPropertyOptional()
  @IsOptional()
  rubric_weightage?: Record<string, any> | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class RubricsEvaluateStudentDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  student_id!: string | number;

  @ApiProperty({
    example: [
      { criterion_id: '1', score: 4 },
      { criterion_id: '2', score: 3 },
    ],
  })
  @IsArray()
  scores!: Array<{ criterion_id: string | number; score: number }>;

  @ApiPropertyOptional({ example: null, nullable: true })
  @IsOptional()
  assessor_id?: string | number | null;

  @ApiPropertyOptional({ enum: ['stay', 'previous', 'next'], default: 'stay' })
  @IsOptional()
  @IsIn(['stay', 'previous', 'next'])
  navigate?: 'stay' | 'previous' | 'next';
}

export class RubricsUpsertScoreDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  work_id!: string | number;

  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  student_id!: string | number;

  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  criterion_id!: string | number;

  @ApiProperty({ example: 4 })
  @IsNumber()
  score!: number;

  @ApiPropertyOptional({ example: null, nullable: true })
  @IsOptional()
  assessor_id?: string | number | null;
}

export class RubricsImportCsvDto {
  @ApiProperty({ description: 'Raw CSV content including header row' })
  @IsString()
  csv!: string;

  @ApiPropertyOptional({ description: 'Optional work_id context for performance score import' })
  @IsOptional()
  work_id?: string | number;

  @ApiPropertyOptional({ description: 'Optional offering_id context for project import' })
  @IsOptional()
  offering_id?: string | number;
}

export class RubricsUpdateSettingsDto {
  @ApiPropertyOptional({ default: 500 })
  @IsOptional()
  @IsNumber()
  max_rubric_title_chars?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  enforce_weightage_100_pct?: boolean;

  @ApiPropertyOptional({ default: 4 })
  @IsOptional()
  @IsNumber()
  default_scale_levels?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  full_content_print_no_truncate?: boolean;
}

export class RubricsSaveScreenPreferenceDto {
  @ApiProperty({ example: 'rubrics.management' })
  @IsString()
  screen!: string;

  @ApiPropertyOptional()
  @IsOptional()
  columns?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  filters?: Record<string, any>;

  @ApiPropertyOptional({ example: 25 })
  @IsOptional()
  @IsNumber()
  page_size?: number;
}

export class RubricsUpsertTemplateDto {
  @ApiPropertyOptional()
  @IsOptional()
  id?: string | number;

  @ApiProperty({ example: 'Official Full-Content Rubric Assessment Matrix Template' })
  @IsString()
  @MaxLength(200)
  name!: string;

  @ApiPropertyOptional({ example: 'course_file' })
  @IsOptional()
  @IsString()
  kind?: string;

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

export class RubricsPrintDto {
  @ApiProperty({ enum: RUBRICS_PRINT_TYPES, example: 'rubric_full' })
  @IsIn(RUBRICS_PRINT_TYPES)
  print_type!: (typeof RUBRICS_PRINT_TYPES)[number];

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  rubric_id?: string | number;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  work_id?: string | number;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  template_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  filters?: Record<string, any>;
}
