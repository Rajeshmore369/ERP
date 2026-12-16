import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsBoolean,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsNumber,
  MaxLength,
} from 'class-validator';

export class CreateSyllabusUnitDto {
  @ApiProperty({ example: '1', description: 'Course ID this syllabus unit belongs to' })
  @IsNotEmpty()
  course_id!: string | number;

  @ApiProperty({ example: 1 })
  @IsNumber()
  seq!: number;

  @ApiProperty({ example: 'Unit 1: Linear Data Structures & Complexity Analysis' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(240)
  title!: string;

  @ApiPropertyOptional({ example: 12.0, description: 'Planned teaching hours (up to 1 decimal, NUMERIC(5,1))' })
  @IsOptional()
  planned_hours?: number | string | null;

  @ApiPropertyOptional({ description: 'Optional custom syllabus_type_id from lookup_value (list syllabus_type)' })
  @IsOptional()
  syllabus_type_id?: string | number | null;

  @ApiPropertyOptional({ description: 'Optional offering_id context for syllabus_edit_access validation' })
  @IsOptional()
  offering_id?: string | number | null;
}

export class UpdateSyllabusUnitDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  seq?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(240)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  planned_hours?: number | string | null;

  @ApiPropertyOptional()
  @IsOptional()
  syllabus_type_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  offering_id?: string | number | null;
}

export class CreateSyllabusTopicDto {
  @ApiPropertyOptional({ description: 'Unit ID (optional when parent_topic_id is supplied; inherited from parent)' })
  @IsOptional()
  unit_id?: string | number;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsNumber()
  seq?: number;

  @ApiProperty({ example: 'Asymptotic Notations & Recurrence Relations' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  title!: string;

  @ApiPropertyOptional({ description: 'Optional parent_topic_id when adding a subtopic' })
  @IsOptional()
  parent_topic_id?: string | number | null;

  @ApiPropertyOptional({ description: 'Optional assigned instructor employee_id' })
  @IsOptional()
  instructor_employee_id?: string | number | null;

  @ApiPropertyOptional({ example: 2.5 })
  @IsOptional()
  planned_hours?: number | string | null;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  is_covered?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  offering_id?: string | number | null;
}

export class UpdateSyllabusTopicDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  seq?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  parent_topic_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  instructor_employee_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  planned_hours?: number | string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_covered?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  offering_id?: string | number | null;
}

export class AssignTopicInstructorDto {
  @ApiPropertyOptional({ description: 'Employee ID to assign as topic instructor (null to unassign)' })
  @IsOptional()
  instructor_employee_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  offering_id?: string | number | null;
}

export class BulkAssignTopicInstructorDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  topic_ids!: Array<string | number>;

  @ApiPropertyOptional()
  @IsOptional()
  instructor_employee_id?: string | number | null;
}

export class UpsertSyllabusEditAccessDto {
  @ApiProperty()
  @IsNotEmpty()
  offering_id!: string | number;

  @ApiProperty({ example: true })
  @IsBoolean()
  is_open!: boolean;
}

export class ToggleSyllabusEditAccessDto {
  @ApiPropertyOptional({ description: 'Explicit target state; if omitted, flips current is_open state' })
  @IsOptional()
  @IsBoolean()
  is_open?: boolean;
}

export class BulkToggleSyllabusEditAccessDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  offering_ids!: Array<string | number>;

  @ApiProperty()
  @IsBoolean()
  is_open!: boolean;
}

export class CreateCourseOutcomeDto {
  @ApiProperty()
  @IsNotEmpty()
  course_id!: string | number;

  @ApiProperty({ example: 'CO1' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  code!: string;

  @ApiProperty({ example: 'Analyze asymptotic time and space complexity of algorithms.' })
  @IsString()
  @IsNotEmpty()
  statement!: string;

  @ApiPropertyOptional({ example: 4, description: 'Bloom taxonomy level 1..6' })
  @IsOptional()
  @IsNumber()
  bloom_level?: number | null;

  @ApiPropertyOptional({ example: 65.0 })
  @IsOptional()
  target_pct?: number | string | null;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsNumber()
  seq?: number;
}

export class UpdateCourseOutcomeDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  statement?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  bloom_level?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  target_pct?: number | string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  seq?: number;
}

export class ReorderCourseOutcomesDto {
  @ApiProperty({ description: 'Course ID whose Course Outcomes are being reordered by faculty or admin' })
  @IsNotEmpty()
  course_id!: string | number;

  @ApiProperty({
    type: [String],
    description: 'Ordered array of course_outcome IDs from first (seq=1) to last',
  })
  @IsArray()
  ordered_co_ids!: Array<string | number>;
}

export class CreateLearningOutcomeDto {
  @ApiProperty()
  @IsNotEmpty()
  course_id!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  unit_id?: string | number | null;

  @ApiProperty({ example: 'LO1.1' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  code!: string;

  @ApiProperty({ example: 'Derive closed-form bounds for divide-and-conquer recurrences.' })
  @IsString()
  @IsNotEmpty()
  statement!: string;

  @ApiPropertyOptional({ example: 'Analyze (L4)' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  bloom_level?: string | null;

  @ApiPropertyOptional({ description: 'Optional mapped course_outcome ID' })
  @IsOptional()
  co_id?: string | number | null;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsNumber()
  seq?: number;
}

export class UpdateLearningOutcomeDto {
  @ApiPropertyOptional()
  @IsOptional()
  unit_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(50)
  code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  statement?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  bloom_level?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  co_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  seq?: number;
}

export class ImportSyllabusCsvDto {
  @ApiProperty({ description: 'Raw CSV content with header row for syllabus units, topics, subtopics & instructors' })
  @IsString()
  @IsNotEmpty()
  csv!: string;

  @ApiPropertyOptional({ enum: ['insert', 'update', 'upsert'], default: 'upsert' })
  @IsOptional()
  @IsIn(['insert', 'update', 'upsert'])
  mode?: 'insert' | 'update' | 'upsert';
}

export class UpdateStudentOutcomeVisibilityDto {
  @ApiProperty({ example: true, description: 'Whether Course Outcomes (CO) are visible on Student Web App' })
  @IsBoolean()
  show_co_to_students!: boolean;

  @ApiProperty({ example: true, description: 'Whether Learning Outcomes (LO) are visible on Student Web App' })
  @IsBoolean()
  show_lo_to_students!: boolean;

  @ApiPropertyOptional({
    type: [String],
    description: 'Optional list of course IDs where CO & LO outcomes are hidden on Student Web App',
  })
  @IsOptional()
  @IsArray()
  hidden_course_ids?: Array<string | number>;
}

export class UpsertCustomSyllabusTypeDto {
  @ApiPropertyOptional({ example: 'THEORY_UNIT' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  code?: string;

  @ApiProperty({ example: 'Theory Lecture Unit' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  label!: string;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsNumber()
  sort_order?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpsertSyllabusTemplateDto {
  @ApiPropertyOptional()
  @IsOptional()
  id?: string | number;

  @ApiProperty({ example: 'Official Course Syllabus, Topic Schedule & CO-LO Mapping Dossier' })
  @IsString()
  @IsNotEmpty()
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

export class PrintSyllabusDto {
  @ApiProperty({ description: 'Course ID whose syllabus dossier should be rendered to PDF' })
  @IsNotEmpty()
  course_id!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  template_id?: string | number;
}
