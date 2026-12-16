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

export const OBE_PO_KINDS = ['PO', 'PSO'] as const;
export const OBE_MISSION_KINDS = ['vision', 'mission'] as const;
export const OBE_SETTING_KINDS = [
  'attainment_range',
  'desired_attainment_range',
  'exam_weightage',
  'direct_indirect_weightage',
  'co_target',
] as const;

export class UpsertProgramOutcomeDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  program_id!: string | number;

  @ApiProperty({ example: 'PO1' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  code!: string;

  @ApiProperty({ enum: OBE_PO_KINDS, example: 'PO' })
  @IsIn(OBE_PO_KINDS)
  kind!: 'PO' | 'PSO';

  @ApiProperty({
    example: 'Engineering knowledge: Apply mathematics, science, and engineering fundamentals to complex problems.',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  statement!: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpsertCompetencyDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  po_id!: string | number;

  @ApiProperty({ example: 'CL1.1' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  code!: string;

  @ApiProperty({ example: 'Demonstrate competence in mathematical modelling and algorithmic analysis.' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  statement!: string;
}

export class UpsertPerformanceIndicatorDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  po_id!: string | number;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  competency_id?: string | number | null;

  @ApiProperty({ example: '1.1.1' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  code!: string;

  @ApiProperty({ example: 'Apply discrete mathematics and recurrence equations to bound computational cost.' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  statement!: string;
}

export class UpsertPeoDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  program_id!: string | number;

  @ApiProperty({ example: 'PEO1' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  code!: string;

  @ApiProperty({
    example: 'Excel in software architecture, systems engineering, or advanced research with strong ethical grounding.',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  statement!: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpsertDepartmentMissionDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  department_id!: string | number;

  @ApiPropertyOptional({ enum: OBE_MISSION_KINDS, default: 'mission' })
  @IsOptional()
  @IsIn(OBE_MISSION_KINDS)
  kind?: 'vision' | 'mission';

  @ApiProperty({ example: 'M1' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  code!: string;

  @ApiProperty({
    example: 'Impart rigorous computing education integrating foundational theory with industry-aligned experiential learning.',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  statement!: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpsertPeoMissionMapDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  peo_id!: string | number;

  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  mission_id!: string | number;

  @ApiProperty({ example: 3, description: 'Correlation strength: 1 (Low), 2 (Medium), 3 (High)' })
  @IsInt()
  @Min(1)
  @Max(3)
  strength!: number;

  @ApiPropertyOptional({ example: 'Strong alignment between technical mastery objective and foundational mission.' })
  @IsOptional()
  @IsString()
  @MaxLength(1500)
  justification?: string | null;
}

export class UpsertObeCourseOutcomeDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  course_id!: string | number;

  @ApiProperty({ example: 'CO1' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  code!: string;

  @ApiProperty({ example: 'Analyze asymptotic time and space complexity of recursive and iterative algorithms.' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(1500)
  statement!: string;

  @ApiPropertyOptional({ example: 4 })
  @IsOptional()
  @IsNumber()
  bloom_level?: number | null;

  @ApiPropertyOptional({ example: 60.0 })
  @IsOptional()
  target_pct?: number | string | null;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpsertObeCoPoMapDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  co_id!: string | number;

  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  po_id!: string | number;

  @ApiProperty({ example: 3 })
  @IsInt()
  @Min(1)
  @Max(3)
  strength!: number;

  @ApiPropertyOptional({ example: 3 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3)
  desired_strength?: number | null;

  @ApiPropertyOptional({ example: 'Directly evaluates formal problem formulation and complexity proof.' })
  @IsOptional()
  @IsString()
  @MaxLength(1500)
  justification?: string | null;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_published?: boolean;
}

export class UpsertUnitCoMapDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  unit_id!: string | number;

  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  co_id!: string | number;
}

export class UpsertObeSettingDto {
  @ApiPropertyOptional({ description: 'Optional program_id; null applies as institution-wide default' })
  @IsOptional()
  program_id?: string | number | null;

  @ApiPropertyOptional({ description: 'Optional academic_year_id; null applies across years' })
  @IsOptional()
  academic_year_id?: string | number | null;

  @ApiProperty({ enum: OBE_SETTING_KINDS, example: 'attainment_range' })
  @IsIn(OBE_SETTING_KINDS)
  kind!: (typeof OBE_SETTING_KINDS)[number];

  @ApiProperty({
    example: {
      levels: [
        { level: 3, min: 70, max: 100 },
        { level: 2, min: 60, max: 69.99 },
        { level: 1, min: 50, max: 59.99 },
      ],
    },
  })
  @IsObject()
  config!: Record<string, any>;
}

export class UpsertAttainmentRuleDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  program_id!: string | number;

  @ApiProperty({ example: 3 })
  @IsInt()
  @Min(1)
  @Max(3)
  level!: number;

  @ApiProperty({ example: 70.0 })
  @IsNumber()
  min_pct_students!: number;

  @ApiPropertyOptional({ example: 0.8 })
  @IsOptional()
  @IsNumber()
  direct_weight?: number;

  @ApiPropertyOptional({ example: 0.2 })
  @IsOptional()
  @IsNumber()
  indirect_weight?: number;
}

export class ComputeAttainmentDto {
  @ApiProperty({ example: '1', description: 'Target course_offering.id to compute CO, PO & PSO attainment for' })
  @IsNotEmpty()
  offering_id!: string | number;

  @ApiPropertyOptional({ description: 'Optional batch_id override (defaults to offering section batch)' })
  @IsOptional()
  batch_id?: string | number | null;

  @ApiPropertyOptional({ description: 'Optional academic_year_id override (defaults to offering term academic year)' })
  @IsOptional()
  academic_year_id?: string | number | null;

  @ApiPropertyOptional({
    type: [Object],
    description:
      'Optional direct CO student-percentage overrides [{ co_id, internal_pct_students?, external_pct_students?, pct_students? }] when offline marks are supplied directly',
  })
  @IsOptional()
  @IsArray()
  direct_inputs?: Array<{
    co_id: string | number;
    pct_students?: number;
    internal_pct_students?: number;
    external_pct_students?: number;
  }>;

  @ApiPropertyOptional({
    type: [Object],
    description: 'Optional indirect CO feedback student-percentage overrides [{ co_id, pct_students }]',
  })
  @IsOptional()
  @IsArray()
  indirect_inputs?: Array<{
    co_id: string | number;
    pct_students: number;
  }>;
}

export class OutcomesImportCsvDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  csv!: string;

  @ApiPropertyOptional({ enum: ['insert', 'update', 'upsert'], default: 'upsert' })
  @IsOptional()
  @IsIn(['insert', 'update', 'upsert'])
  mode?: 'insert' | 'update' | 'upsert';
}

export class UpsertOutcomesTemplateDto {
  @ApiPropertyOptional()
  @IsOptional()
  id?: string | number;

  @ApiProperty({ example: 'Official NBA / NAAC Outcome-Based Education Attainment Dossier' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name!: string;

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

export class OutcomesPrintDto {
  @ApiPropertyOptional({
    example: 'course_co_po_attainment',
    description:
      'po_pso | peo | mission | settings | course_outcomes | desired_co_po | desired_co_po_justification | course_po_matrix | co_attainment | course_code_co_attainment | course_co_po_attainment | co_attainment_gap | direct_attainment | instructor_direct_attainment | indirect_attainment | combined_direct_indirect | batch_wise_outcome',
  })
  @IsOptional()
  @IsString()
  report_type?: string;

  @ApiPropertyOptional()
  @IsOptional()
  template_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  program_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  department_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  academic_year_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  course_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  offering_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  batch_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  setting_kind?: string;
}
