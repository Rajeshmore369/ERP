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
  MaxLength,
} from 'class-validator';

export const COURSE_FILE_STATUSES = ['in_progress', 'submitted', 'verified'] as const;

export const COURSE_FILE_REPORT_CODES = [
  'student_list',
  'syllabus_coverage',
  'attendance_register',
  'co_po_mapping',
  'question_paper_structure',
  'result_analysis',
  'slow_advance_learners',
  'co_attainment',
  'outcome_attainment',
  'mentoring_meetings',
] as const;

export const IN_CHARGE_DISPLAY_MODES = [
  'in_charge_only',
  'in_charge_with_designation',
  'in_charge_and_co_faculty',
  'salutation_name_code',
] as const;

export const ATTENDANCE_AP_MODES = ['A_P', 'P_ONLY', 'A_ONLY', 'NUMERIC_SUMMARY'] as const;

export const COURSE_FILE_PRINT_TYPES = [
  'consolidated_dossier',
  'single_item_report',
  'completion_certificate',
] as const;

export class CfTemplateItemInputDto {
  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  id?: string | number;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsNumber()
  seq?: number;

  @ApiProperty({ example: 'Enrolled Student List Register' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  title!: string;

  @ApiPropertyOptional({ enum: COURSE_FILE_REPORT_CODES, nullable: true })
  @IsOptional()
  @IsString()
  report_code?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  columns?: Record<string, any> | null;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  needs_upload?: boolean;
}

export class CfUpsertTemplateDto {
  @ApiProperty({ example: 'Standard OBE Semester Course File Template (NEP 2020)' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(250)
  name!: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @ApiPropertyOptional({ type: [CfTemplateItemInputDto] })
  @IsOptional()
  @IsArray()
  items?: Array<Record<string, any>>;
}

export class CfUpsertTemplateItemDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  template_id!: string | number;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsNumber()
  seq?: number;

  @ApiProperty({ example: 'Proposed & Completed Syllabus Coverage with Total Sessions' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  title!: string;

  @ApiPropertyOptional({ enum: COURSE_FILE_REPORT_CODES, nullable: true })
  @IsOptional()
  @IsString()
  report_code?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  columns?: Record<string, any> | null;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  needs_upload?: boolean;
}

export class CfConfigureStudentListTogglesDto {
  @ApiProperty({
    example: {
      roll_no: true,
      admission_no: true,
      erp_id: true,
      prn: true,
      student_name: true,
      gender: true,
      email: true,
      phone: false,
      section_name: true,
      mentor_name: true,
      enrollment_status: false,
    },
  })
  @IsObject()
  toggles!: Record<string, boolean>;
}

export class CfSwitchAttainmentReportModeDto {
  @ApiProperty({
    enum: ['co_attainment', 'outcome_attainment'],
    example: 'co_attainment',
    description: 'Course-wise CO Attainment Report as Alternative to Outcome Attainment Report',
  })
  @IsIn(['co_attainment', 'outcome_attainment'])
  report_code!: 'co_attainment' | 'outcome_attainment';

  @ApiPropertyOptional({ enum: ['all', 'direct', 'indirect', 'final'], default: 'all' })
  @IsOptional()
  @IsIn(['all', 'direct', 'indirect', 'final'])
  attainment_method?: 'all' | 'direct' | 'indirect' | 'final';

  @ApiPropertyOptional({ example: 2.0 })
  @IsOptional()
  @IsNumber()
  target_level_threshold?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  show_gap_analysis?: boolean;
}

export class CfUpsertCourseFileDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  offering_id!: string | number;

  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  template_id!: string | number;

  @ApiPropertyOptional({ example: '1', nullable: true })
  @IsOptional()
  in_charge_id?: string | number | null;
}

export class CfUploadFileDto {
  @ApiProperty({ example: 'signed_syllabus_and_sample_scripts.pdf' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  file_name!: string;

  @ApiPropertyOptional({ example: 'application/pdf' })
  @IsOptional()
  @IsString()
  mime_type?: string;

  @ApiPropertyOptional({ example: 124500 })
  @IsOptional()
  @IsNumber()
  size_bytes?: number;
}

export class CfUpsertEntryDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  course_file_id!: string | number;

  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  item_id!: string | number;

  @ApiPropertyOptional({ example: '1', nullable: true })
  @IsOptional()
  file_id?: string | number | null;

  @ApiPropertyOptional({ example: 'signed_lab_manual.pdf', description: 'Convenience field to register a stored_file inline' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  file_name?: string | null;

  @ApiPropertyOptional({ example: 'application/pdf' })
  @IsOptional()
  @IsString()
  mime_type?: string;

  @ApiPropertyOptional({ example: 84200 })
  @IsOptional()
  @IsNumber()
  size_bytes?: number;

  @ApiPropertyOptional({ example: 'Verified against IQAC semester checklist.' })
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  notes?: string | null;
}

export class CfCompleteCourseFileDto {
  @ApiPropertyOptional({ example: 'All semester OBE reports and evidence uploads verified.' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  remarks?: string;

  @ApiPropertyOptional({ description: 'Optional certificate document_template id override' })
  @IsOptional()
  certificate_template_id?: string | number;
}

export class CfVerifyCourseFileDto {
  @ApiPropertyOptional({ enum: ['verified', 'in_progress'], default: 'verified' })
  @IsOptional()
  @IsIn(['verified', 'in_progress'])
  decision?: 'verified' | 'in_progress';

  @ApiPropertyOptional({ example: 'Verified by HOD & IQAC Coordinator.' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  remarks?: string;
}

export class CfImportCsvDto {
  @ApiProperty({ description: 'Raw CSV content including header row' })
  @IsString()
  @IsNotEmpty()
  csv!: string;

  @ApiPropertyOptional()
  @IsOptional()
  template_id?: string | number;
}

export class CfUpdateSettingsDto {
  @ApiPropertyOptional({ enum: IN_CHARGE_DISPLAY_MODES })
  @IsOptional()
  @IsIn(IN_CHARGE_DISPLAY_MODES)
  in_charge_display_mode?: (typeof IN_CHARGE_DISPLAY_MODES)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  show_in_charge_employee_code?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  show_in_charge_department?: boolean;

  @ApiPropertyOptional({ enum: ATTENDANCE_AP_MODES })
  @IsOptional()
  @IsIn(ATTENDANCE_AP_MODES)
  default_ap_parameter?: (typeof ATTENDANCE_AP_MODES)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  default_co_attainment_as_alternative?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  only_assigned_faculty_mentoring?: boolean;

  @ApiPropertyOptional({ description: 'Terminology Update dictionary overrides' })
  @IsOptional()
  @IsObject()
  terminology?: Record<string, string>;
}

export class CfSaveScreenPreferenceDto {
  @ApiProperty({ example: 'course_file.register' })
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

  @ApiPropertyOptional({ example: 25 })
  @IsOptional()
  @IsNumber()
  page_size?: number;
}

export class CfUpsertDocTemplateDto {
  @ApiPropertyOptional()
  @IsOptional()
  id?: string | number;

  @ApiProperty({ example: 'Official Consolidated Course File Dossier Template' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name!: string;

  @ApiPropertyOptional({ enum: ['course_file', 'certificate', 'result_report', 'other'], default: 'course_file' })
  @IsOptional()
  @IsIn(['course_file', 'certificate', 'result_report', 'other'])
  kind?: 'course_file' | 'certificate' | 'result_report' | 'other';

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

export class CfPrintDto {
  @ApiProperty({ enum: COURSE_FILE_PRINT_TYPES, example: 'consolidated_dossier' })
  @IsIn(COURSE_FILE_PRINT_TYPES)
  print_type!: (typeof COURSE_FILE_PRINT_TYPES)[number];

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  course_file_id?: string | number;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  item_id?: string | number;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  template_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  parameters?: Record<string, any>;
}
