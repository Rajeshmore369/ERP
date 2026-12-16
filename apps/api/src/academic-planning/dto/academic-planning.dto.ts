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

export const AP_SESSION_TYPES = ['lecture', 'practical', 'tutorial', 'revision', 'extra', 'recess'] as const;
export const AP_SESSION_KINDS = ['lecture', 'tutorial', 'revision', 'recess', 'practical', 'extra'] as const;
export const AP_SESSION_STATUSES = ['scheduled', 'completed', 'cancelled', 'inactive'] as const;
export const AP_STATEMENT_KINDS = [
  'course_objective',
  'learning_objective',
  'intellectual_skill',
  'motor_skill',
] as const;
export const AP_CALENDAR_KINDS = ['event', 'holiday', 'exam', 'term_start', 'term_end', 'activity'] as const;
export const AP_NOTIFICATION_TRIGGERS = ['absent_today', 'below_threshold', 'weekly_summary'] as const;

// ============================================================================
// 1. COURSES, OFFERINGS, FACULTY, BATCHES & SYLLABUS ACCESS
// ============================================================================

export class ApUpsertCourseDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  department_id!: string | number;

  @ApiProperty({ example: 'CSE-401' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  code!: string;

  @ApiProperty({ example: 'Distributed Systems & Consensus' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(240)
  title!: string;

  @ApiPropertyOptional({ enum: ['theory', 'practical', 'tutorial', 'elective', 'project'], default: 'theory' })
  @IsOptional()
  @IsString()
  course_type?: string;

  @ApiPropertyOptional({ enum: ['theory', 'practical', 'project'], default: 'theory' })
  @IsOptional()
  @IsIn(['theory', 'practical', 'project'])
  course_kind?: 'theory' | 'practical' | 'project';

  @ApiPropertyOptional({ example: 1.5, description: 'Decimal credits supported (e.g. 1.5, 3.5, 4.0)' })
  @IsOptional()
  credits?: number | string;

  @ApiPropertyOptional()
  @IsOptional()
  custom_type_id?: string | number | null;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  is_elective?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  is_experiential?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @ApiPropertyOptional({ description: 'Optional term_id to immediately link offering' })
  @IsOptional()
  term_id?: string | number | null;

  @ApiPropertyOptional({ description: 'Optional section_id (group) to assign offering' })
  @IsOptional()
  section_id?: string | number | null;
}

export class ApUpdateCourseCodeCreditsDto {
  @ApiPropertyOptional({ example: 'CSE-101R' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  code?: string;

  @ApiPropertyOptional({ example: 'Data Structures & Advanced Algorithms' })
  @IsOptional()
  @IsString()
  @MaxLength(240)
  title?: string;

  @ApiPropertyOptional({ example: 3.5 })
  @IsOptional()
  credits?: number | string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_experiential?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class ApAssignOfferingFacultyDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  offering_id!: string | number;

  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  employee_id!: string | number;

  @ApiPropertyOptional({ enum: ['primary', 'co_teacher', 'lab'], default: 'primary' })
  @IsOptional()
  @IsIn(['primary', 'co_teacher', 'lab'])
  role?: 'primary' | 'co_teacher' | 'lab';

  @ApiPropertyOptional({ example: '2026-07-01' })
  @IsOptional()
  @IsString()
  from_date?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  to_date?: string | null;
}

export class ApUpsertOfferingBatchDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  offering_id!: string | number;

  @ApiProperty({ example: 'Practical Batch B1' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  employee_id?: string | number | null;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  student_ids?: Array<string | number>;
}

export class ApCopyCourseDataDto {
  @ApiProperty({ description: 'Source course_id or offering_id to copy from' })
  @IsNotEmpty()
  source_course_id!: string | number;

  @ApiPropertyOptional({ default: false, description: 'Link units via linked_from_unit_id as well as copying' })
  @IsOptional()
  @IsBoolean()
  link_units?: boolean;
}

export class ApBulkToggleEditAccessDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  offering_ids!: Array<string | number>;

  @ApiProperty({ example: true })
  @IsBoolean()
  is_open!: boolean;
}

// ============================================================================
// 2. SYLLABUS UNITS, TOPICS, OUTCOMES (CO, LO, CO-PO) & COURSE STATEMENTS
// ============================================================================

export class ApUpsertSyllabusUnitDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  course_id!: string | number;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsNumber()
  seq?: number;

  @ApiProperty({ example: 'Unit 3: Distributed Transactions & Consensus' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(240)
  title!: string;

  @ApiPropertyOptional({ example: 10.0 })
  @IsOptional()
  planned_hours?: number | string | null;

  @ApiPropertyOptional()
  @IsOptional()
  syllabus_type_id?: string | number | null;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class ApUpsertSyllabusTopicDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  unit_id!: string | number;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsNumber()
  seq?: number;

  @ApiProperty({ example: 'Raft Leader Election & Log Replication' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(240)
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  parent_topic_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  instructor_employee_id?: string | number | null;

  @ApiPropertyOptional({ example: 2.0 })
  @IsOptional()
  planned_hours?: number | string | null;

  @ApiPropertyOptional({ example: 'Flipped Classroom & Peer Instruction' })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  teaching_method?: string | null;

  @ApiPropertyOptional({ example: 'Kleppmann — Designing Data-Intensive Applications, Ch. 9' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  book_reference?: string | null;

  @ApiPropertyOptional({ default: false, description: 'Content Beyond Syllabus flag for curriculum gaps' })
  @IsOptional()
  @IsBoolean()
  is_beyond_syllabus?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_covered?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class ApUpsertCourseOutcomeDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  course_id!: string | number;

  @ApiProperty({ example: 'CO4' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  code!: string;

  @ApiProperty({ example: 'Evaluate fault-tolerant consensus protocols in replicated systems.' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  statement!: string;

  @ApiPropertyOptional({ example: 5 })
  @IsOptional()
  @IsNumber()
  bloom_level?: number | null;

  @ApiPropertyOptional({ example: 65 })
  @IsOptional()
  target_pct?: number | string | null;

  @ApiPropertyOptional({ example: 'Cognitive / Technical' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  outcome_type?: string | null;

  @ApiPropertyOptional({ example: 4 })
  @IsOptional()
  @IsNumber()
  seq?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class ApUpsertCoPoMapDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  co_id!: string | number;

  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  po_id!: string | number;

  @ApiProperty({ example: 3, description: 'Correlation strength 1 (Low), 2 (Medium), 3 (High)' })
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

  @ApiPropertyOptional({ example: 'Directly addresses complex engineering problem analysis via formal complexity proofs.' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  justification?: string | null;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  is_published?: boolean;
}

export class ApPublishCoPoDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  course_id!: string | number;

  @ApiProperty({ example: true })
  @IsBoolean()
  is_published!: boolean;
}

export class ApUpsertLearningOutcomeDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  course_id!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  unit_id?: string | number | null;

  @ApiProperty({ example: 'LO1.3' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  code!: string;

  @ApiProperty({ example: 'Construct amortized cost proofs using potential functions.' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  statement!: string;

  @ApiPropertyOptional({ example: 'Analyze (L4)' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  bloom_level?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  co_id?: string | number | null;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @IsNumber()
  seq?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class ApUpsertCourseStatementDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  course_id!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  unit_id?: string | number | null;

  @ApiProperty({ enum: AP_STATEMENT_KINDS })
  @IsIn(AP_STATEMENT_KINDS)
  kind!: (typeof AP_STATEMENT_KINDS)[number];

  @ApiPropertyOptional({ example: 'OBJ-1' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  code?: string | null;

  @ApiProperty({ example: 'Impart rigorous algorithmic thinking and data structure selection skills.' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  statement!: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @IsNumber()
  seq?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class ApBulkIdsDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  ids!: Array<string | number>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;
}

export class ApImportCsvDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  csv!: string;

  @ApiPropertyOptional({ enum: ['insert', 'update', 'upsert'], default: 'upsert' })
  @IsOptional()
  @IsIn(['insert', 'update', 'upsert'])
  mode?: 'insert' | 'update' | 'upsert';

  @ApiPropertyOptional()
  @IsOptional()
  course_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  offering_id?: string | number;
}

// ============================================================================
// 3. CLASS SESSIONS, VIRTUAL CLASSROOM, ATTENDANCE, POLLS & TRANSFERS
// ============================================================================

export class ApCreateSessionDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  offering_id!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  employee_id?: string | number | null;

  @ApiPropertyOptional({ enum: AP_SESSION_TYPES, default: 'lecture' })
  @IsOptional()
  @IsIn(AP_SESSION_TYPES)
  session_type?: (typeof AP_SESSION_TYPES)[number];

  @ApiPropertyOptional({ enum: AP_SESSION_KINDS, default: 'lecture' })
  @IsOptional()
  @IsIn(AP_SESSION_KINDS)
  kind?: (typeof AP_SESSION_KINDS)[number];

  @ApiProperty({ example: '2026-08-19' })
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

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  teaching_method?: string | null;

  @ApiPropertyOptional({ enum: ['google_meet', 'zoom', 'custom'] })
  @IsOptional()
  @IsString()
  virtual_provider?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  online_link?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  recording_url?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  remarks?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  offering_batch_id?: string | number | null;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  topic_ids?: Array<string | number>;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  is_beyond_syllabus?: boolean;

  @ApiPropertyOptional({ default: false, description: 'Allow scheduling on a holiday/weekly off when explicitly overridden by admin' })
  @IsOptional()
  @IsBoolean()
  allow_holiday_override?: boolean;
}

export class ApUpdateSessionDto {
  @ApiPropertyOptional()
  @IsOptional()
  employee_id?: string | number;

  @ApiPropertyOptional({ enum: AP_SESSION_TYPES })
  @IsOptional()
  @IsIn(AP_SESSION_TYPES)
  session_type?: (typeof AP_SESSION_TYPES)[number];

  @ApiPropertyOptional({ enum: AP_SESSION_KINDS })
  @IsOptional()
  @IsIn(AP_SESSION_KINDS)
  kind?: (typeof AP_SESSION_KINDS)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  held_on?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  starts_at?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  ends_at?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  room?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  teaching_method?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  virtual_provider?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  online_link?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  recording_url?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remarks?: string | null;

  @ApiPropertyOptional({ enum: AP_SESSION_STATUSES })
  @IsOptional()
  @IsIn(AP_SESSION_STATUSES)
  status?: (typeof AP_SESSION_STATUSES)[number];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  topic_ids?: Array<string | number>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  mark_topics_covered?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_beyond_syllabus?: boolean;
}

export class ApLinkVirtualClassroomDto {
  @ApiProperty({ enum: ['google_meet', 'zoom', 'custom'] })
  @IsIn(['google_meet', 'zoom', 'custom'])
  provider!: 'google_meet' | 'zoom' | 'custom';

  @ApiPropertyOptional({ example: 'https://meet.google.com/abc-defg-hij' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  online_link?: string;

  @ApiPropertyOptional({ example: 'https://recordings.campus-erp.edu.in/session-501.mp4' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  recording_url?: string | null;
}

export class ApMarkAttendanceDto {
  @ApiPropertyOptional({
    type: [Object],
    description: 'Explicit per-student attendance array [{ student_id, status: P|A|L|E }]',
  })
  @IsOptional()
  @IsArray()
  records?: Array<{ student_id: string | number; status: 'P' | 'A' | 'L' | 'E' }>;

  @ApiPropertyOptional({
    example: 'CSE-04, CSE-09, ADM-2026-012',
    description: 'Bulk Absent Marking via Comma-Separated Student IDs / Roll Nos / Admission Nos / PRNs (others marked Present)',
  })
  @IsOptional()
  @IsString()
  absent_identifiers_csv?: string;

  @ApiPropertyOptional({ enum: ['P', 'A'], default: 'P', description: 'Default status for enrolled students when using absent_identifiers_csv' })
  @IsOptional()
  @IsIn(['P', 'A'])
  default_status?: 'P' | 'A';

  @ApiPropertyOptional({ default: false, description: 'Also mark session as completed' })
  @IsOptional()
  @IsBoolean()
  mark_session_complete?: boolean;

  @ApiPropertyOptional({ default: false, description: 'Trigger active absent_today / below_threshold notification rules immediately' })
  @IsOptional()
  @IsBoolean()
  dispatch_notifications?: boolean;
}

export class ApBulkUpdateAttendanceDto {
  @ApiProperty({ type: [String], description: 'Target session IDs for bulk attendance update' })
  @IsArray()
  session_ids!: Array<string | number>;

  @ApiProperty({ enum: ['P', 'A', 'L', 'E'], default: 'P' })
  @IsIn(['P', 'A', 'L', 'E'])
  default_status!: 'P' | 'A' | 'L' | 'E';

  @ApiPropertyOptional({ description: 'Optional comma-separated roll/admission/student IDs to mark Absent' })
  @IsOptional()
  @IsString()
  absent_identifiers_csv?: string;
}

export class ApCreateTransferDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  session_id!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  from_employee_id?: string | number;

  @ApiPropertyOptional({ description: 'Single target faculty employee_id' })
  @IsOptional()
  to_employee_id?: string | number;

  @ApiPropertyOptional({
    type: [String],
    description: 'Multiple Faculty Session Transfer for Elective Subjects (target faculty employee IDs)',
  })
  @IsOptional()
  @IsArray()
  to_employee_ids?: Array<string | number>;

  @ApiPropertyOptional()
  @IsOptional()
  leave_request_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string | null;
}

export class ApCreatePollDto {
  @ApiPropertyOptional()
  @IsOptional()
  offering_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  session_id?: string | number | null;

  @ApiProperty({ example: 'Which sorting bound reduction needs a worked tutorial example?' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  question!: string;

  @ApiProperty({ example: ['Master Theorem Case 2', 'QuickSort Expected Depth', 'Heapify O(n) Proof'] })
  @IsArray()
  options!: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  closes_at?: string | null;
}

export class ApVotePollDto {
  @ApiProperty({ example: 'Master Theorem Case 2' })
  @IsNotEmpty()
  choice!: any;

  @ApiPropertyOptional()
  @IsOptional()
  student_id?: string | number;
}

// ============================================================================
// 4. ACADEMIC CALENDAR, STUDENT LEAVES, BIOMETRIC & NOTIFICATION RULES
// ============================================================================

export class ApUpsertCalendarEventDto {
  @ApiPropertyOptional()
  @IsOptional()
  academic_year_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  department_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  program_id?: string | number | null;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsNumber()
  semester_no?: number | null;

  @ApiProperty({ example: 'Internal Assessment 1 Examination Week' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(240)
  title!: string;

  @ApiPropertyOptional({ enum: AP_CALENDAR_KINDS, default: 'event' })
  @IsOptional()
  @IsIn(AP_CALENDAR_KINDS)
  kind?: (typeof AP_CALENDAR_KINDS)[number];

  @ApiProperty({ example: '2026-09-14' })
  @IsString()
  @IsNotEmpty()
  starts_on!: string;

  @ApiProperty({ example: '2026-09-18' })
  @IsString()
  @IsNotEmpty()
  ends_on!: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class ApUpsertStudentLeaveDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  student_id!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  leave_type_id?: string | number | null;

  @ApiProperty({ example: '2026-08-18' })
  @IsString()
  @IsNotEmpty()
  from_date!: string;

  @ApiProperty({ example: '2026-08-20' })
  @IsString()
  @IsNotEmpty()
  to_date!: string;

  @ApiPropertyOptional({ example: 'Representing college at Inter-University Coding Championship' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  file_name?: string | null;

  @ApiPropertyOptional({ enum: ['pending', 'approved', 'rejected', 'inactive'] })
  @IsOptional()
  @IsIn(['pending', 'approved', 'rejected', 'inactive'])
  status?: 'pending' | 'approved' | 'rejected' | 'inactive';

  @ApiPropertyOptional({ enum: ['admin', 'student_app', 'parent_app'] })
  @IsOptional()
  @IsIn(['admin', 'student_app', 'parent_app'])
  source?: 'admin' | 'student_app' | 'parent_app';
}

export class ApUpsertBiometricDeviceDto {
  @ApiProperty({ example: 'BIO-CSE-LH101' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  serial_no!: string;

  @ApiProperty({ example: 'Academic Block A — Lecture Hall 101 Terminal' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  location_label!: string;

  @ApiPropertyOptional({ enum: ['staff', 'student', 'hostel', 'gate'], default: 'student' })
  @IsOptional()
  @IsIn(['staff', 'student', 'hostel', 'gate'])
  purpose?: 'staff' | 'student' | 'hostel' | 'gate';
}

export class ApUpsertBiometricMapDto {
  @ApiProperty({ example: '1', description: 'Person ID of student or employee' })
  @IsNotEmpty()
  person_id!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  device_id?: string | number | null;

  @ApiProperty({
    example: 'EMP-CSE-01A',
    description: 'Alphanumeric device user ID (supports Varchar / Alphanumeric Employee & Student IDs)',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  device_user_id!: string;

  @ApiPropertyOptional({ enum: ['campus', 'academic', 'hostel', 'transport', 'library'], default: 'academic' })
  @IsOptional()
  @IsIn(['campus', 'academic', 'hostel', 'transport', 'library'])
  context?: 'campus' | 'academic' | 'hostel' | 'transport' | 'library';
}

export class ApBiometricSyncDto {
  @ApiPropertyOptional({
    type: [Object],
    description: 'Optional push punches [{ device_id?, device_serial_no?, device_user_id, punched_at }]; also processes queued unprocessed punches',
  })
  @IsOptional()
  @IsArray()
  punches?: Array<{
    device_id?: string | number;
    device_serial_no?: string;
    device_user_id?: string;
    person_id?: string | number;
    punched_at: string;
  }>;
}

export class ApUpsertNotificationRuleDto {
  @ApiProperty({ enum: AP_NOTIFICATION_TRIGGERS })
  @IsIn(AP_NOTIFICATION_TRIGGERS)
  trigger!: (typeof AP_NOTIFICATION_TRIGGERS)[number];

  @ApiPropertyOptional({ example: 75.0 })
  @IsOptional()
  threshold_pct?: number | string | null;

  @ApiPropertyOptional({ example: ['student', 'parent'] })
  @IsOptional()
  @IsArray()
  recipients?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  template_id?: string | number | null;

  @ApiPropertyOptional({ example: '18:00' })
  @IsOptional()
  @IsString()
  send_at?: string | null;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class ApDispatchNotificationsDto {
  @ApiPropertyOptional({ enum: AP_NOTIFICATION_TRIGGERS })
  @IsOptional()
  @IsIn(AP_NOTIFICATION_TRIGGERS)
  trigger?: (typeof AP_NOTIFICATION_TRIGGERS)[number];

  @ApiPropertyOptional({ example: '2026-08-19' })
  @IsOptional()
  @IsString()
  target_date?: string;

  @ApiPropertyOptional()
  @IsOptional()
  offering_id?: string | number;

  @ApiPropertyOptional({ default: false, description: 'Also queue cumulative attendance SMS if configured' })
  @IsOptional()
  @IsBoolean()
  include_sms?: boolean;
}

export class ApUpsertLookupDto {
  @ApiProperty({ enum: ['student_leave_type', 'teaching_methodology', 'syllabus_type', 'course_type'] })
  @IsIn(['student_leave_type', 'teaching_methodology', 'syllabus_type', 'course_type'])
  list_code!: 'student_leave_type' | 'teaching_methodology' | 'syllabus_type' | 'course_type';

  @ApiPropertyOptional({ example: 'MEDICAL' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  code?: string;

  @ApiProperty({ example: 'Medical & Hospitalization Leave' })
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

export class ApUpdateSettingsDto {
  @ApiPropertyOptional({ enum: ['v2_mandatory', 'v2_and_v3'], default: 'v2_and_v3' })
  @IsOptional()
  @IsString()
  faculty_webapp_version?: string;

  @ApiPropertyOptional({ enum: ['manual', 'automatic'], default: 'manual' })
  @IsOptional()
  @IsString()
  syllabus_selection_mode?: 'manual' | 'automatic';

  @ApiPropertyOptional({ enum: ['first_last', 'last_first_middle', 'roll_first_last'], default: 'last_first_middle' })
  @IsOptional()
  @IsString()
  student_name_format?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  attendance_report_remarks?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  count_approved_leave_as_attended?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allow_faculty_calendar_overlap?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  biometric_session_config?: {
    enabled?: boolean;
    early_grace_minutes?: number;
    late_grace_minutes?: number;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  sms_schedule_config?: {
    enabled?: boolean;
    cron?: string;
    send_to_parent?: boolean;
    send_to_student?: boolean;
  };
}

export class ApUpsertRuleDto {
  @ApiProperty({ example: 'attendance_edit_window_hours' })
  @IsString()
  @IsNotEmpty()
  rule_code!: string;

  @ApiProperty({ example: true })
  @IsBoolean()
  is_enabled!: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  program_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  value?: any;
}

export class ApUpsertTemplateDto {
  @ApiPropertyOptional()
  @IsOptional()
  id?: string | number;

  @ApiProperty({ example: 'Official Academic Planning, Attendance & Course Outcome Dossier' })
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

export class ApPrintDto {
  @ApiPropertyOptional({
    example: 'attendance_master',
    description:
      'report_type: course_outcomes | co_po_mapping | course_statements | calendar | attendance_master | defaulters | workload | study_materials | syllabus_dossier',
  })
  @IsOptional()
  @IsString()
  report_type?: string;

  @ApiPropertyOptional()
  @IsOptional()
  template_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  course_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  offering_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  department_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  term_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  statement_kind?: string;
}
