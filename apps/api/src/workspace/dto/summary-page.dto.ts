import {
  IsString,
  IsOptional,
  IsInt,
  IsBoolean,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsObject,
  Matches,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

// =========================================================================
// 1. NOTICE DTOs (notice)
// =========================================================================

export class CreateNoticeDto {
  @ApiPropertyOptional({ example: 'Academic' })
  @IsOptional()
  @IsString()
  category?: string;

  @ApiProperty({ example: 'End-Semester Practical Exam Schedule' })
  @IsString()
  @IsNotEmpty()
  title!: string;

  @ApiPropertyOptional({ example: 'Lab batches and viva schedules are published department-wise.' })
  @IsOptional()
  @IsString()
  body?: string;

  @ApiPropertyOptional({ type: [Number] })
  @IsOptional()
  @IsArray()
  file_ids?: Array<string | number>;

  @ApiPropertyOptional({ example: { all: true } })
  @IsOptional()
  @IsObject()
  audience?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  published_at?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  expires_at?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  category_id?: string | number | null;

  @ApiPropertyOptional({ enum: ['pending_approval', 'published', 'declined'] })
  @IsOptional()
  @IsString()
  @IsIn(['pending_approval', 'published', 'declined'])
  status?: 'pending_approval' | 'published' | 'declined';
}

export class UpdateNoticeDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  body?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  file_ids?: Array<string | number>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  audience?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  published_at?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  expires_at?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  category_id?: string | number | null;

  @ApiPropertyOptional({ enum: ['pending_approval', 'published', 'declined'] })
  @IsOptional()
  @IsString()
  @IsIn(['pending_approval', 'published', 'declined'])
  status?: 'pending_approval' | 'published' | 'declined';
}

// =========================================================================
// 2. EVENT DTOs (event)
// =========================================================================

export class CreateEventDto {
  @ApiPropertyOptional()
  @IsOptional()
  department_id?: string | number | null;

  @ApiPropertyOptional({ example: 'workshop' })
  @IsOptional()
  @IsString()
  category?: string;

  @ApiProperty({ example: 'National Workshop on AI & Cloud Systems' })
  @IsString()
  @IsNotEmpty()
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: '2026-12-10T09:30:00Z' })
  @IsString()
  @IsNotEmpty()
  starts_at!: string;

  @ApiProperty({ example: '2026-12-10T16:30:00Z' })
  @IsString()
  @IsNotEmpty()
  ends_at!: string;

  @ApiPropertyOptional({ example: 'Main Seminar Hall' })
  @IsOptional()
  @IsString()
  venue?: string;

  @ApiPropertyOptional({ enum: ['planned', 'completed', 'cancelled'] })
  @IsOptional()
  @IsString()
  @IsIn(['planned', 'completed', 'cancelled'])
  status?: 'planned' | 'completed' | 'cancelled';

  @ApiPropertyOptional()
  @IsOptional()
  event_category_id?: string | number | null;

  @ApiPropertyOptional({ example: 'national' })
  @IsOptional()
  @IsString()
  level?: string;

  @ApiPropertyOptional({ example: '250.00', description: 'Decimal string in INR (NUMERIC(12,2))' })
  @IsOptional()
  @Matches(/^\d+(\.\d{1,2})?$/, { message: 'fee_amount must be a valid decimal amount (up to 2 decimal places)' })
  fee_amount?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_backdated?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  report_body?: string;
}

export class UpdateEventDto {
  @ApiPropertyOptional()
  @IsOptional()
  department_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  starts_at?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  ends_at?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  venue?: string;

  @ApiPropertyOptional({ enum: ['planned', 'completed', 'cancelled'] })
  @IsOptional()
  @IsString()
  @IsIn(['planned', 'completed', 'cancelled'])
  status?: 'planned' | 'completed' | 'cancelled';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  level?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^\d+(\.\d{1,2})?$/)
  fee_amount?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  report_body?: string;
}

// =========================================================================
// 3. CLASS SESSION DTOs (class_session)
// =========================================================================

export class CreateClassSessionDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  offering_id!: string | number;

  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  employee_id!: string | number;

  @ApiPropertyOptional({ enum: ['lecture', 'practical', 'tutorial', 'revision', 'extra'] })
  @IsOptional()
  @IsString()
  @IsIn(['lecture', 'practical', 'tutorial', 'revision', 'extra'])
  session_type?: 'lecture' | 'practical' | 'tutorial' | 'revision' | 'extra';

  @ApiProperty({ example: '2026-12-07' })
  @IsString()
  @IsNotEmpty()
  held_on!: string;

  @ApiPropertyOptional({ example: '10:00:00' })
  @IsOptional()
  @IsString()
  starts_at?: string;

  @ApiPropertyOptional({ example: '11:00:00' })
  @IsOptional()
  @IsString()
  ends_at?: string;

  @ApiPropertyOptional({ example: 'Chalk and Talk' })
  @IsOptional()
  @IsString()
  teaching_method?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  online_link?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remarks?: string;

  @ApiPropertyOptional({ example: 'lecture' })
  @IsOptional()
  @IsString()
  kind?: string;

  @ApiPropertyOptional()
  @IsOptional()
  owner_employee_id?: string | number | null;
}

export class UpdateClassSessionDto {
  @ApiPropertyOptional()
  @IsOptional()
  offering_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  employee_id?: string | number;

  @ApiPropertyOptional({ enum: ['lecture', 'practical', 'tutorial', 'revision', 'extra'] })
  @IsOptional()
  @IsString()
  @IsIn(['lecture', 'practical', 'tutorial', 'revision', 'extra'])
  session_type?: 'lecture' | 'practical' | 'tutorial' | 'revision' | 'extra';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  held_on?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  starts_at?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  ends_at?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  teaching_method?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  online_link?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remarks?: string;

  @ApiPropertyOptional({ enum: ['scheduled', 'completed', 'cancelled', 'inactive'] })
  @IsOptional()
  @IsString()
  @IsIn(['scheduled', 'completed', 'cancelled', 'inactive'])
  status?: 'scheduled' | 'completed' | 'cancelled' | 'inactive';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  cancelled_reason?: string;
}

// =========================================================================
// 4. LEAVE REQUEST DTOs (leave_request)
// =========================================================================

export class CreateLeaveRequestDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  employee_id!: string | number;

  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  leave_type_id!: string | number;

  @ApiProperty({ example: '2026-12-07' })
  @IsString()
  @IsNotEmpty()
  from_date!: string;

  @ApiProperty({ example: '2026-12-08' })
  @IsString()
  @IsNotEmpty()
  to_date!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  half_day?: boolean;

  @ApiPropertyOptional({ example: 'University Examination Duty' })
  @IsOptional()
  @IsString()
  reason?: string;

  @ApiPropertyOptional({ description: 'Workload handover employee ID' })
  @IsOptional()
  handover_to?: string | number | null;

  @ApiPropertyOptional({ description: 'Alternate responsible employee ID' })
  @IsOptional()
  responsible_employee_id?: string | number | null;
}

export class UpdateLeaveRequestDto {
  @ApiPropertyOptional()
  @IsOptional()
  leave_type_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  from_date?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  to_date?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  half_day?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;

  @ApiPropertyOptional()
  @IsOptional()
  handover_to?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  responsible_employee_id?: string | number | null;
}

export class RespondAlternateLeaveDto {
  @ApiProperty({ enum: ['accepted', 'declined'] })
  @IsString()
  @IsIn(['accepted', 'declined'])
  decision!: 'accepted' | 'declined';
}

export class WorkflowDecisionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remark?: string;
}

// =========================================================================
// 5. ACTIVITY POINT DTOs (activity_point - Leaderboard)
// =========================================================================

export class CreateActivityPointDto {
  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  person_id!: string | number;

  @ApiProperty({ example: 'lms_quiz' })
  @IsString()
  @IsNotEmpty()
  source!: string;

  @ApiPropertyOptional()
  @IsOptional()
  source_id?: string | number | null;

  @ApiProperty({ example: 50 })
  @IsInt()
  points!: number;
}

export class UpdateActivityPointDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  source?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  points?: number;
}

// =========================================================================
// 6. INSTITUTION PROFILE, MY PROFILE & CONTACT SUPPORT DTOs
// =========================================================================

export class UpdateWorkspaceInstitutionProfileDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  short_name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  institute_code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  vision?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  mission?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  website?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  established_year?: number;
}

export class UpdateMyProfileDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  first_name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  last_name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  gender?: string;

  @ApiPropertyOptional({ example: '1992-05-14' })
  @IsOptional()
  @IsString()
  date_of_birth?: string;

  @ApiPropertyOptional({ example: '+91 9876543210' })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  address?: Record<string, any>;
}

export class CreateContactSupportDto {
  @ApiPropertyOptional({ example: 'workspace' })
  @IsOptional()
  @IsString()
  module?: string;

  @ApiProperty({ example: 'Need assistance configuring alternate leave handover' })
  @IsString()
  @IsNotEmpty()
  subject!: string;

  @ApiProperty({ example: 'Please share steps to enable mandatory alternate faculty assignment.' })
  @IsString()
  @IsNotEmpty()
  body!: string;

  @ApiPropertyOptional({ enum: ['issue', 'question', 'enhancement'] })
  @IsOptional()
  @IsString()
  @IsIn(['issue', 'question', 'enhancement'])
  kind?: 'issue' | 'question' | 'enhancement';
}
