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

export const SESSION_TYPES = ['lecture', 'practical', 'tutorial', 'revision', 'extra'] as const;
export const SESSION_KINDS = ['lecture', 'tutorial', 'revision', 'recess', 'practical', 'extra'] as const;
export const SESSION_STATUSES = ['scheduled', 'completed', 'cancelled', 'inactive'] as const;
export const ACADEMIC_RULE_CODES = [
  'restrict_add_session',
  'restrict_add_tutorial',
  'restrict_add_revision',
  'block_all_session_edits',
  'block_session_update',
  'block_learner_attendance',
  'lock_after_complete',
  'restrict_overlap',
  'restrict_multiple_faculty_edit',
  'backdated_attendance_days',
  'auto_syllabus_selection',
  'attendance_edit_window_hours',
] as const;

export class CreateTimetableSlotDto {
  @ApiProperty({ example: '1', description: 'Course offering ID' })
  @IsNotEmpty()
  offering_id!: string | number;

  @ApiProperty({ example: 1, description: 'ISO weekday 1 (Monday) through 7 (Sunday)' })
  @IsInt()
  @Min(1)
  @Max(7)
  weekday!: number;

  @ApiProperty({ example: '09:00', description: 'Slot start time (HH:MM or HH:MM:SS)' })
  @IsString()
  @IsNotEmpty()
  starts_at!: string;

  @ApiProperty({ example: '10:00', description: 'Slot end time (HH:MM or HH:MM:SS)' })
  @IsString()
  @IsNotEmpty()
  ends_at!: string;

  @ApiPropertyOptional({ example: 'LH-201' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  room?: string | null;

  @ApiPropertyOptional({ description: 'Assigned faculty employee ID' })
  @IsOptional()
  employee_id?: string | number | null;
}

export class UpdateTimetableSlotDto {
  @ApiPropertyOptional()
  @IsOptional()
  offering_id?: string | number;

  @ApiPropertyOptional({ example: 2 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(7)
  weekday?: number;

  @ApiPropertyOptional({ example: '10:00' })
  @IsOptional()
  @IsString()
  starts_at?: string;

  @ApiPropertyOptional({ example: '11:00' })
  @IsOptional()
  @IsString()
  ends_at?: string;

  @ApiPropertyOptional({ example: 'LH-202' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  room?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  employee_id?: string | number | null;
}

export class GenerateSessionsFromSlotsDto {
  @ApiPropertyOptional({ description: 'Specific course offering ID to generate sessions for' })
  @IsOptional()
  offering_id?: string | number | null;

  @ApiPropertyOptional({ description: 'Term ID to generate sessions across all slotted offerings in the term' })
  @IsOptional()
  term_id?: string | number | null;

  @ApiPropertyOptional({ example: '2026-07-01', description: 'Optional start date override (YYYY-MM-DD)' })
  @IsOptional()
  @IsString()
  from_date?: string;

  @ApiPropertyOptional({ example: '2026-07-31', description: 'Optional end date override (YYYY-MM-DD)' })
  @IsOptional()
  @IsString()
  to_date?: string;

  @ApiPropertyOptional({ enum: SESSION_TYPES, default: 'lecture' })
  @IsOptional()
  @IsIn(SESSION_TYPES)
  session_type?: (typeof SESSION_TYPES)[number];

  @ApiPropertyOptional({ enum: SESSION_KINDS, default: 'lecture' })
  @IsOptional()
  @IsIn(SESSION_KINDS)
  kind?: (typeof SESSION_KINDS)[number];

  @ApiPropertyOptional({ example: 'Chalk and Talk' })
  @IsOptional()
  @IsString()
  teaching_method?: string | null;
}

export class CreateClassSessionDto {
  @ApiProperty({ example: '1', description: 'Course offering ID' })
  @IsNotEmpty()
  offering_id!: string | number;

  @ApiPropertyOptional({ description: 'Conducting faculty employee ID (defaults to caller employee or offering primary faculty)' })
  @IsOptional()
  employee_id?: string | number | null;

  @ApiPropertyOptional({ enum: SESSION_TYPES, default: 'lecture' })
  @IsOptional()
  @IsIn(SESSION_TYPES)
  session_type?: (typeof SESSION_TYPES)[number];

  @ApiPropertyOptional({ enum: SESSION_KINDS, default: 'lecture' })
  @IsOptional()
  @IsIn(SESSION_KINDS)
  kind?: (typeof SESSION_KINDS)[number];

  @ApiProperty({ example: '2026-08-10', description: 'Session date (YYYY-MM-DD)' })
  @IsString()
  @IsNotEmpty()
  held_on!: string;

  @ApiPropertyOptional({ example: '09:00' })
  @IsOptional()
  @IsString()
  starts_at?: string | null;

  @ApiPropertyOptional({ example: '10:00' })
  @IsOptional()
  @IsString()
  ends_at?: string | null;

  @ApiPropertyOptional({ example: 'LH-101' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  room?: string | null;

  @ApiPropertyOptional({ example: 'Interactive Lecture & Problem Solving' })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  teaching_method?: string | null;

  @ApiPropertyOptional({ example: 'https://meet.campus-erp.edu.in/cse-101' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  online_link?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  remarks?: string | null;

  @ApiPropertyOptional({ description: 'Optional practical/tutorial batch ID (offering_batch)' })
  @IsOptional()
  offering_batch_id?: string | number | null;

  @ApiPropertyOptional({ type: [String], description: 'Optional syllabus_topic IDs covered in this session' })
  @IsOptional()
  @IsArray()
  topic_ids?: Array<string | number>;
}

export class UpdateClassSessionDto {
  @ApiPropertyOptional()
  @IsOptional()
  employee_id?: string | number;

  @ApiPropertyOptional({ enum: SESSION_TYPES })
  @IsOptional()
  @IsIn(SESSION_TYPES)
  session_type?: (typeof SESSION_TYPES)[number];

  @ApiPropertyOptional({ enum: SESSION_KINDS })
  @IsOptional()
  @IsIn(SESSION_KINDS)
  kind?: (typeof SESSION_KINDS)[number];

  @ApiPropertyOptional({ example: '2026-08-11' })
  @IsOptional()
  @IsString()
  held_on?: string;

  @ApiPropertyOptional({ example: '11:00' })
  @IsOptional()
  @IsString()
  starts_at?: string | null;

  @ApiPropertyOptional({ example: '12:00' })
  @IsOptional()
  @IsString()
  ends_at?: string | null;

  @ApiPropertyOptional({ example: 'LH-104' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  room?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  teaching_method?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  online_link?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  remarks?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  offering_batch_id?: string | number | null;

  @ApiPropertyOptional({ enum: SESSION_STATUSES })
  @IsOptional()
  @IsIn(SESSION_STATUSES)
  status?: (typeof SESSION_STATUSES)[number];
}

export class MarkSessionCompleteDto {
  @ApiPropertyOptional({ type: [String], description: 'Optional syllabus topic IDs to attach upon completion' })
  @IsOptional()
  @IsArray()
  topic_ids?: Array<string | number>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  remarks?: string;
}

export class CancelSessionDto {
  @ApiProperty({ example: 'Department seminar rescheduled to auditorium' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  cancelled_reason!: string;
}

export class SetSessionTopicsDto {
  @ApiProperty({ type: [String], description: 'Syllabus topic IDs selected by faculty or admin for this session' })
  @IsArray()
  topic_ids!: Array<string | number>;

  @ApiPropertyOptional({ default: false, description: 'Also mark selected syllabus_topic rows as covered' })
  @IsOptional()
  @IsBoolean()
  mark_covered?: boolean;
}

export class CreateSessionMaterialDto {
  @ApiProperty({ example: 'Lecture 04 Slides — Divide & Conquer Recurrences (PDF)' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(240)
  title!: string;

  @ApiPropertyOptional({ example: 'https://storage.campus-erp.edu.in/materials/cse101-lec04.pdf' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  url?: string | null;

  @ApiPropertyOptional({ description: 'Optional existing stored_file ID' })
  @IsOptional()
  file_id?: string | number | null;

  @ApiPropertyOptional({ example: 'cse101_lec04_notes.pdf', description: 'Optional file name to register in stored_file' })
  @IsOptional()
  @IsString()
  @MaxLength(240)
  file_name?: string | null;

  @ApiPropertyOptional({ example: 'application/pdf' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  mime_type?: string | null;

  @ApiPropertyOptional({ example: 245760 })
  @IsOptional()
  @IsNumber()
  size_bytes?: number | null;
}

export class UpdateSessionMaterialDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(240)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  url?: string | null;
}

export class ImportClassSessionsCsvDto {
  @ApiProperty({ description: 'Raw CSV content with header row for custom-timing session import' })
  @IsString()
  @IsNotEmpty()
  csv!: string;

  @ApiPropertyOptional({ enum: ['insert', 'update', 'upsert'], default: 'insert' })
  @IsOptional()
  @IsIn(['insert', 'update', 'upsert'])
  mode?: 'insert' | 'update' | 'upsert';
}

export class UpsertAcademicRuleDto {
  @ApiProperty({ enum: ACADEMIC_RULE_CODES })
  @IsIn(ACADEMIC_RULE_CODES)
  rule_code!: (typeof ACADEMIC_RULE_CODES)[number];

  @ApiProperty({ example: true })
  @IsBoolean()
  is_enabled!: boolean;

  @ApiPropertyOptional({ description: 'Program ID for program-specific override (omit or null for institution-wide)' })
  @IsOptional()
  program_id?: string | number | null;

  @ApiPropertyOptional({ description: 'Optional JSON rule configuration payload' })
  @IsOptional()
  @IsObject()
  value?: Record<string, any> | null;
}

export class BulkUpdateAcademicRulesDto {
  @ApiPropertyOptional({ description: 'Optional program ID scope (null = institution-wide rules)' })
  @IsOptional()
  program_id?: string | number | null;

  @ApiProperty({ type: [Object], description: 'Array of { rule_code, is_enabled, value? } updates' })
  @IsArray()
  rules!: Array<{
    rule_code: (typeof ACADEMIC_RULE_CODES)[number];
    is_enabled: boolean;
    value?: Record<string, any> | null;
  }>;
}

export class UpsertTeachingMethodologyDto {
  @ApiPropertyOptional({ example: 'FLIPPED_CLASS' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  code?: string;

  @ApiProperty({ example: 'Flipped Classroom & Peer Instruction' })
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

export class CreateSessionRequestDto {
  @ApiProperty({ example: '1', description: 'Course offering ID' })
  @IsNotEmpty()
  offering_id!: string | number;

  @ApiPropertyOptional({ description: 'Requesting faculty employee ID (defaults to authenticated user employee record)' })
  @IsOptional()
  requested_by?: string | number;

  @ApiProperty({
    example: 'extra_session',
    description: 'Request kind (extra_session, tutorial_session, revision_session, backdated_session)',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  kind!: string;

  @ApiProperty({
    description: 'Requested session details JSON (held_on, starts_at, ends_at, session_type, room, teaching_method, reason)',
    example: {
      held_on: '2026-08-22',
      starts_at: '14:00',
      ends_at: '15:00',
      session_type: 'revision',
      room: 'LH-102',
      teaching_method: 'Problem-Based Learning',
      reason: 'Pre-midterm revision session requested by Division A students',
    },
  })
  @IsObject()
  details!: Record<string, any>;
}

export class UpdateSessionRequestDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  kind?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  details?: Record<string, any>;
}

export class DecideSessionRequestDto {
  @ApiPropertyOptional({ example: 'Approved for pre-midterm revision slot in LH-102' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  remark?: string;

  @ApiPropertyOptional({
    default: true,
    description: 'When approving, automatically create the scheduled class_session row from request details',
  })
  @IsOptional()
  @IsBoolean()
  create_session?: boolean;
}

export class CreateSessionTransferRequestDto {
  @ApiProperty({ example: '1', description: 'Class session ID to transfer/swap' })
  @IsNotEmpty()
  session_id!: string | number;

  @ApiPropertyOptional({ description: 'Source faculty employee ID (defaults to session owner/employee)' })
  @IsOptional()
  from_employee_id?: string | number;

  @ApiProperty({ example: '2', description: 'Target substitute faculty employee ID' })
  @IsNotEmpty()
  to_employee_id!: string | number;

  @ApiPropertyOptional({ description: 'Optional linked leave_request ID if raised during leave application' })
  @IsOptional()
  leave_request_id?: string | number | null;

  @ApiPropertyOptional({ example: 'Attending university BoS curriculum committee meeting' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string | null;
}

export class UpdateSessionTransferRequestDto {
  @ApiPropertyOptional()
  @IsOptional()
  to_employee_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string | null;
}

export class RespondSessionTransferRequestDto {
  @ApiPropertyOptional({ example: 'Happy to cover the lecture slot' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  remark?: string;
}

export class LearnerAttendanceCheckDto {
  @ApiPropertyOptional({ description: 'Optional student ID (defaults to authenticated student account)' })
  @IsOptional()
  student_id?: string | number;

  @ApiPropertyOptional({ enum: ['P', 'A', 'L', 'E'], default: 'P' })
  @IsOptional()
  @IsIn(['P', 'A', 'L', 'E'])
  status?: 'P' | 'A' | 'L' | 'E';
}

export class ConfirmRecentUpdateResolvedDto {
  @ApiProperty({ example: true })
  @IsBoolean()
  confirmed_resolved!: boolean;

  @ApiPropertyOptional({
    example: 'Verified semester timetable slots, overlap constraints, and faculty topic mappings after V3 update.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class UpsertTimetableTemplateDto {
  @ApiPropertyOptional()
  @IsOptional()
  id?: string | number;

  @ApiProperty({ example: 'Official Semester Timetable, Teaching Hours & Academic Planning Register' })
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

export class PrintTimetableReportDto {
  @ApiPropertyOptional({
    enum: ['semester_schedule', 'faculty_teaching_hours', 'enhanced_attendance'],
    default: 'semester_schedule',
  })
  @IsOptional()
  @IsIn(['semester_schedule', 'faculty_teaching_hours', 'enhanced_attendance'])
  report_type?: 'semester_schedule' | 'faculty_teaching_hours' | 'enhanced_attendance';

  @ApiPropertyOptional()
  @IsOptional()
  template_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  department_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  term_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  offering_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  from_date?: string;

  @ApiPropertyOptional()
  @IsOptional()
  to_date?: string;
}
