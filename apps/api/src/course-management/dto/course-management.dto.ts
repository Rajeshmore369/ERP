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

export const COURSE_TYPES = ['theory', 'practical', 'tutorial', 'elective', 'project'] as const;
export type CourseType = (typeof COURSE_TYPES)[number];

export const COURSE_KINDS = ['theory', 'practical', 'project'] as const;
export type CourseKind = (typeof COURSE_KINDS)[number];

export const OFFERING_STATUSES = ['planned', 'running', 'completed'] as const;
export type OfferingStatus = (typeof OFFERING_STATUSES)[number];

export const FACULTY_ROLES = ['primary', 'co_teacher', 'lab'] as const;
export type OfferingFacultyRole = (typeof FACULTY_ROLES)[number];

export const ATTEMPT_TYPES = ['regular', 'backlog', 'improvement'] as const;
export type AttemptType = (typeof ATTEMPT_TYPES)[number];

export class CreateCourseDto {
  @ApiProperty({ example: '1', description: 'Department ID owning this course' })
  @IsNotEmpty()
  department_id!: string | number;

  @ApiProperty({ example: 'CSE-304E' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  code!: string;

  @ApiProperty({ example: 'Distributed Systems & Cloud Lab' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(240)
  title!: string;

  @ApiPropertyOptional({ enum: COURSE_TYPES, example: 'theory' })
  @IsOptional()
  @IsIn([...COURSE_TYPES])
  course_type?: CourseType;

  @ApiProperty({ example: 1.5, description: 'Course credits allowing up to one decimal place (e.g. 1.5, 3, 4.0)' })
  @IsNotEmpty()
  credits!: number | string;

  @ApiPropertyOptional({ enum: COURSE_KINDS, default: 'theory' })
  @IsOptional()
  @IsIn([...COURSE_KINDS])
  course_kind?: CourseKind;

  @ApiPropertyOptional({ description: 'Optional custom course type ID from lookup_value (list course_type)' })
  @IsOptional()
  custom_type_id?: string | number | null;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  is_experiential?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  is_elective?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  // Optional one-step curriculum, semester/group offering, elective basket, faculty & skill bindings
  @ApiPropertyOptional({ description: 'Optional programme ID to link in curriculum_course' })
  @IsOptional()
  program_id?: string | number | null;

  @ApiPropertyOptional({ example: 1, description: 'Optional semester/term number in curriculum_course' })
  @IsOptional()
  @IsNumber()
  term_no?: number;

  @ApiPropertyOptional({ description: 'Optional term ID to immediately create a course_offering for the semester' })
  @IsOptional()
  term_id?: string | number | null;

  @ApiPropertyOptional({ description: 'Optional section/group ID for the course_offering' })
  @IsOptional()
  section_id?: string | number | null;

  @ApiPropertyOptional({ description: 'Optional course_group ID (elective basket) to add course_group_item' })
  @IsOptional()
  course_group_id?: string | number | null;

  @ApiPropertyOptional({ description: 'Optional initial faculty employee_id to assign on offering_faculty' })
  @IsOptional()
  faculty_employee_id?: string | number | null;

  @ApiPropertyOptional({ enum: FACULTY_ROLES, default: 'primary' })
  @IsOptional()
  @IsIn([...FACULTY_ROLES])
  faculty_role?: OfferingFacultyRole;

  @ApiPropertyOptional({ example: '2026-06-01' })
  @IsOptional()
  @IsString()
  faculty_from_date?: string;

  @ApiPropertyOptional({ type: [String], description: 'Optional skill IDs to map in course_skill' })
  @IsOptional()
  @IsArray()
  skill_ids?: Array<string | number>;
}

export class UpdateCourseDto {
  @ApiPropertyOptional()
  @IsOptional()
  department_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(64)
  code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(240)
  title?: string;

  @ApiPropertyOptional({ enum: COURSE_TYPES })
  @IsOptional()
  @IsIn([...COURSE_TYPES])
  course_type?: CourseType;

  @ApiPropertyOptional({ example: 1.5 })
  @IsOptional()
  credits?: number | string;

  @ApiPropertyOptional({ enum: COURSE_KINDS })
  @IsOptional()
  @IsIn([...COURSE_KINDS])
  course_kind?: CourseKind;

  @ApiPropertyOptional()
  @IsOptional()
  custom_type_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_experiential?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_elective?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  skill_ids?: Array<string | number>;
}

export class SetExperientialTagDto {
  @ApiProperty({ example: true, description: 'Whether the course includes experiential learning (project/field work/internship)' })
  @IsBoolean()
  is_experiential!: boolean;
}

export class CreateCourseOfferingDto {
  @ApiProperty()
  @IsNotEmpty()
  course_id!: string | number;

  @ApiProperty()
  @IsNotEmpty()
  term_id!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  section_id?: string | number | null;

  @ApiPropertyOptional({ enum: OFFERING_STATUSES, default: 'planned' })
  @IsOptional()
  @IsIn([...OFFERING_STATUSES])
  status?: OfferingStatus;
}

export class UpdateCourseOfferingDto {
  @ApiPropertyOptional()
  @IsOptional()
  term_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  section_id?: string | number | null;

  @ApiPropertyOptional({ enum: OFFERING_STATUSES })
  @IsOptional()
  @IsIn([...OFFERING_STATUSES])
  status?: OfferingStatus;
}

export class CopyPreviousYearCoursesDto {
  @ApiPropertyOptional({ description: 'Source academic year ID to copy courses from' })
  @IsOptional()
  source_academic_year_id?: string | number;

  @ApiPropertyOptional({ description: 'Optional specific source term ID' })
  @IsOptional()
  source_term_id?: string | number;

  @ApiPropertyOptional({ description: 'Optional specific source section/group ID' })
  @IsOptional()
  source_section_id?: string | number | null;

  @ApiPropertyOptional({ description: 'Target academic year ID' })
  @IsOptional()
  target_academic_year_id?: string | number;

  @ApiPropertyOptional({ description: 'Target term ID to create copied offerings in' })
  @IsOptional()
  target_term_id?: string | number;

  @ApiPropertyOptional({ description: 'Optional target section/group ID' })
  @IsOptional()
  target_section_id?: string | number | null;

  @ApiPropertyOptional({ description: 'Optional filter by department ID' })
  @IsOptional()
  department_id?: string | number;

  @ApiPropertyOptional({ description: 'Optional filter by programme ID' })
  @IsOptional()
  program_id?: string | number;

  @ApiPropertyOptional({
    default: false,
    description: 'When true, also clones distinct course rows (with code_suffix) and deep-copies syllabus_unit + syllabus_topic',
  })
  @IsOptional()
  @IsBoolean()
  clone_courses?: boolean;

  @ApiPropertyOptional({ example: '-26', description: 'Code suffix used when clone_courses is true' })
  @IsOptional()
  @IsString()
  code_suffix?: string;
}

export class CreateCurriculumCourseDto {
  @ApiProperty()
  @IsNotEmpty()
  program_id!: string | number;

  @ApiProperty()
  @IsNotEmpty()
  course_id!: string | number;

  @ApiProperty({ example: 1 })
  @IsNumber()
  term_no!: number;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  is_elective?: boolean;
}

export class UpdateCurriculumCourseDto {
  @ApiPropertyOptional({ example: 2 })
  @IsOptional()
  @IsNumber()
  term_no?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_elective?: boolean;
}

export class CreateCourseGroupDto {
  @ApiProperty({ example: 'Professional Elective Basket I' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  term_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  section_id?: string | number | null;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @IsNumber()
  min_select?: number;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @IsNumber()
  max_select?: number;

  @ApiPropertyOptional({ type: [String], description: 'Optional initial course IDs in this group' })
  @IsOptional()
  @IsArray()
  course_ids?: Array<string | number>;
}

export class UpdateCourseGroupDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  term_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  section_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  min_select?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  max_select?: number;
}

export class CreateCourseGroupItemDto {
  @ApiProperty()
  @IsNotEmpty()
  course_group_id!: string | number;

  @ApiProperty()
  @IsNotEmpty()
  course_id!: string | number;
}

export class UpdateCourseGroupItemDto {
  @ApiProperty({ description: 'Replacement course_id for this course group item' })
  @IsNotEmpty()
  course_id!: string | number;
}

export class CreateOfferingBatchDto {
  @ApiProperty()
  @IsNotEmpty()
  offering_id!: string | number;

  @ApiProperty({ example: 'Practical Batch P1' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional({ description: 'Optional lab faculty employee_id assigned to this batch' })
  @IsOptional()
  employee_id?: string | number | null;
}

export class UpdateOfferingBatchDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  employee_id?: string | number | null;
}

export class CreateOfferingBatchMemberDto {
  @ApiProperty()
  @IsNotEmpty()
  batch_id!: string | number;

  @ApiPropertyOptional({ description: 'Single student ID to add to batch' })
  @IsOptional()
  student_id?: string | number;

  @ApiPropertyOptional({ type: [String], description: 'Multiple student IDs to add to batch in bulk' })
  @IsOptional()
  @IsArray()
  student_ids?: Array<string | number>;
}

export class UpdateOfferingBatchMemberDto {
  @ApiProperty({ description: 'Target batch_id to transfer this student to' })
  @IsNotEmpty()
  batch_id!: string | number;
}

export class CreateCourseRegistrationDto {
  @ApiProperty()
  @IsNotEmpty()
  offering_id!: string | number;

  @ApiPropertyOptional({ description: 'Single student ID to register in the elective/course offering' })
  @IsOptional()
  student_id?: string | number;

  @ApiPropertyOptional({ type: [String], description: 'Multiple student IDs to register in bulk' })
  @IsOptional()
  @IsArray()
  student_ids?: Array<string | number>;

  @ApiPropertyOptional({ enum: ATTEMPT_TYPES, default: 'regular' })
  @IsOptional()
  @IsIn([...ATTEMPT_TYPES])
  attempt_type?: AttemptType;
}

export class UpdateCourseRegistrationDto {
  @ApiProperty({ enum: ATTEMPT_TYPES })
  @IsIn([...ATTEMPT_TYPES])
  attempt_type!: AttemptType;
}

export class CreateOfferingFacultyDto {
  @ApiProperty()
  @IsNotEmpty()
  offering_id!: string | number;

  @ApiProperty()
  @IsNotEmpty()
  employee_id!: string | number;

  @ApiPropertyOptional({ enum: FACULTY_ROLES, default: 'primary' })
  @IsOptional()
  @IsIn([...FACULTY_ROLES])
  role?: OfferingFacultyRole;

  @ApiPropertyOptional({ example: '2026-06-01' })
  @IsOptional()
  @IsString()
  from_date?: string;

  @ApiPropertyOptional({ example: '2026-11-30' })
  @IsOptional()
  @IsString()
  to_date?: string | null;
}

export class UpdateOfferingFacultyDto {
  @ApiPropertyOptional({ enum: FACULTY_ROLES })
  @IsOptional()
  @IsIn([...FACULTY_ROLES])
  role?: OfferingFacultyRole;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  to_date?: string | null;
}

export class ImportFacultyAssignmentCsvDto {
  @ApiProperty({ description: 'Raw CSV payload with headers for Academic Planning V2 & V3 faculty assignment' })
  @IsString()
  @IsNotEmpty()
  csv!: string;

  @ApiPropertyOptional({ enum: ['insert', 'update', 'upsert'], default: 'upsert' })
  @IsOptional()
  @IsIn(['insert', 'update', 'upsert'])
  mode?: 'insert' | 'update' | 'upsert';
}

export class CreateSkillDto {
  @ApiProperty({ example: 'Cloud Systems Engineering' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  name!: string;

  @ApiPropertyOptional({ example: 'technical' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  category?: string | null;
}

export class UpdateSkillDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  category?: string | null;
}

export class CreateCourseSkillDto {
  @ApiProperty()
  @IsNotEmpty()
  course_id!: string | number;

  @ApiProperty()
  @IsNotEmpty()
  skill_id!: string | number;
}

export class UpdateCourseSkillDto {
  @ApiProperty({ description: 'Replacement skill_id for this course' })
  @IsNotEmpty()
  skill_id!: string | number;
}

export class UpsertCustomCourseTypeDto {
  @ApiPropertyOptional({ example: 'OEC' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  code?: string;

  @ApiProperty({ example: 'Open Elective Course' })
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

export class UpsertCourseManagementTemplateDto {
  @ApiPropertyOptional()
  @IsOptional()
  id?: string | number;

  @ApiProperty({ example: 'Official Academic Course Planning, CBCS & Experiential Learning Report' })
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

export class PrintCourseManagementReportDto {
  @ApiPropertyOptional({
    enum: ['experiential_learning', 'cbcs_implementation', 'course_overview'],
    default: 'experiential_learning',
  })
  @IsOptional()
  @IsIn(['experiential_learning', 'cbcs_implementation', 'course_overview'])
  report_type?: 'experiential_learning' | 'cbcs_implementation' | 'course_overview';

  @ApiPropertyOptional()
  @IsOptional()
  template_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  academic_year_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  department_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  program_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  term_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  section_id?: string | number;
}
