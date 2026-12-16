import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

// =========================================================================
// 1. MENTOR ASSIGNMENTS (mentor_assignment)
// =========================================================================

export class CreateMentorAssignmentDto {
  @ApiProperty({ description: 'Mentor employee ID' })
  @IsNotEmpty()
  mentor_id!: string | number;

  @ApiProperty({ description: 'Student ID' })
  @IsNotEmpty()
  student_id!: string | number;

  @ApiPropertyOptional({ description: 'Assignment start date (YYYY-MM-DD)' })
  @IsOptional()
  @IsString()
  from_date?: string;

  @ApiPropertyOptional({ description: 'Assignment end date (YYYY-MM-DD), null for ongoing active assignment' })
  @IsOptional()
  @IsString()
  to_date?: string | null;
}

export class BulkCreateMentorAssignmentsDto {
  @ApiProperty({ description: 'Mentor employee ID' })
  @IsNotEmpty()
  mentor_id!: string | number;

  @ApiProperty({ type: [String], description: 'Student IDs to assign as active mentees' })
  @IsArray()
  student_ids!: Array<string | number>;

  @ApiPropertyOptional({ description: 'Assignment start date (YYYY-MM-DD)' })
  @IsOptional()
  @IsString()
  from_date?: string;

  @ApiPropertyOptional({ description: 'Optional end date (YYYY-MM-DD)' })
  @IsOptional()
  @IsString()
  to_date?: string | null;
}

export class UpdateMentorAssignmentDurationDto {
  @ApiPropertyOptional({ description: 'Updated start date (YYYY-MM-DD)' })
  @IsOptional()
  @IsString()
  from_date?: string;

  @ApiPropertyOptional({ description: 'Updated end date (YYYY-MM-DD), or null/empty to make active indefinitely' })
  @IsOptional()
  to_date?: string | null;

  @ApiPropertyOptional({ description: 'Optional mentor ID change' })
  @IsOptional()
  mentor_id?: string | number;
}

export class BulkUpdateAssignmentDurationDto {
  @ApiProperty({ type: [String], description: 'Mentor assignment IDs to update' })
  @IsArray()
  assignment_ids!: Array<string | number>;

  @ApiPropertyOptional({ description: 'Updated start date (YYYY-MM-DD)' })
  @IsOptional()
  @IsString()
  from_date?: string;

  @ApiPropertyOptional({ description: 'Updated end date (YYYY-MM-DD), or null to reactivate' })
  @IsOptional()
  to_date?: string | null;
}

export class BulkRemoveMentorAssignmentsDto {
  @ApiProperty({ type: [String], description: 'Mentor assignment IDs' })
  @IsArray()
  assignment_ids!: Array<string | number>;

  @ApiPropertyOptional({
    enum: ['inactivate', 'delete'],
    description: 'inactivate sets to_date to yesterday (for active mentees); delete removes rows (for inactive/mistaken rows)',
  })
  @IsOptional()
  @IsIn(['inactivate', 'delete'])
  mode?: 'inactivate' | 'delete';
}

// =========================================================================
// 2. MENTORING MEETINGS, PARTICIPANTS & QUESTIONS
// =========================================================================

export class CreateMentoringMeetingDto {
  @ApiPropertyOptional({ description: 'Mentor employee ID (defaults to logged-in faculty mentor)' })
  @IsOptional()
  mentor_id?: string | number;

  @ApiProperty({ description: 'Meeting / discussion agenda' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  agenda!: string;

  @ApiProperty({ description: 'Scheduled or held timestamp (ISO 8601)' })
  @IsString()
  @IsNotEmpty()
  held_at!: string;

  @ApiPropertyOptional({ description: 'Discussion remarks / minutes' })
  @IsOptional()
  @IsString()
  remarks?: string | null;

  @ApiPropertyOptional({ description: 'Online meeting link for Join Meeting' })
  @IsOptional()
  @IsString()
  meeting_link?: string | null;

  @ApiPropertyOptional({ description: 'Academic term / semester ID for semester-wise filtering' })
  @IsOptional()
  term_id?: string | number | null;

  @ApiPropertyOptional({ type: [String], description: 'Attached stored_file IDs' })
  @IsOptional()
  @IsArray()
  file_ids?: Array<string | number>;

  @ApiPropertyOptional({ type: [String], description: 'Mentee student IDs participating in this meeting' })
  @IsOptional()
  @IsArray()
  student_ids?: Array<string | number>;

  @ApiPropertyOptional({ type: [String], description: 'Questionnaire question IDs attached to this meeting' })
  @IsOptional()
  @IsArray()
  question_ids?: Array<string | number>;
}

export class UpdateMentoringMeetingDto {
  @ApiPropertyOptional()
  @IsOptional()
  mentor_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  agenda?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  held_at?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remarks?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  meeting_link?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  term_id?: string | number | null;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  file_ids?: Array<string | number>;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  question_ids?: Array<string | number>;
}

export class UpsertMentoringParticipantDto {
  @ApiPropertyOptional()
  @IsOptional()
  meeting_id?: string | number;

  @ApiProperty()
  @IsNotEmpty()
  student_id!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  attended?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  mentee_feedback?: string | null;
}

export class ManageMeetingParticipantsDto {
  @ApiPropertyOptional({ type: [String], description: 'Student IDs to add to the meeting' })
  @IsOptional()
  @IsArray()
  add_student_ids?: Array<string | number>;

  @ApiPropertyOptional({ type: [String], description: 'Student IDs to remove from the meeting' })
  @IsOptional()
  @IsArray()
  remove_student_ids?: Array<string | number>;

  @ApiPropertyOptional({ description: 'Per-participant attendance and feedback updates' })
  @IsOptional()
  @IsArray()
  updates?: Array<{
    student_id: string | number;
    attended?: boolean;
    mentee_feedback?: string | null;
  }>;
}

export class ManageMeetingQuestionsDto {
  @ApiPropertyOptional({ description: 'Single question ID to add' })
  @IsOptional()
  question_id?: string | number;

  @ApiPropertyOptional({ type: [String], description: 'Question IDs to add to the meeting' })
  @IsOptional()
  @IsArray()
  add_question_ids?: Array<string | number>;

  @ApiPropertyOptional({ type: [String], description: 'Question IDs to remove from the meeting' })
  @IsOptional()
  @IsArray()
  remove_question_ids?: Array<string | number>;

  @ApiPropertyOptional({ type: [String], description: 'Replace full question ID list for the meeting' })
  @IsOptional()
  @IsArray()
  set_question_ids?: Array<string | number>;
}

// =========================================================================
// 3. QUESTIONS (mentoring_question) & RESPONSES (mentoring_response)
// =========================================================================

export class CreateMentoringQuestionDto {
  @ApiProperty({ description: 'Question prompt text' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  body!: string;

  @ApiPropertyOptional({ enum: ['text', 'choice', 'rating'], default: 'text' })
  @IsOptional()
  @IsIn(['text', 'choice', 'rating'])
  kind?: 'text' | 'choice' | 'rating';

  @ApiPropertyOptional({ description: 'Choice options array or rating scale JSON' })
  @IsOptional()
  options?: any;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpdateMentoringQuestionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  body?: string;

  @ApiPropertyOptional({ enum: ['text', 'choice', 'rating'] })
  @IsOptional()
  @IsIn(['text', 'choice', 'rating'])
  kind?: 'text' | 'choice' | 'rating';

  @ApiPropertyOptional()
  @IsOptional()
  options?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpsertMentoringResponseDto {
  @ApiProperty()
  @IsNotEmpty()
  meeting_id!: string | number;

  @ApiProperty()
  @IsNotEmpty()
  question_id!: string | number;

  @ApiProperty()
  @IsNotEmpty()
  student_id!: string | number;

  @ApiPropertyOptional({ description: 'Mentee response text / selected option / rating' })
  @IsOptional()
  @IsString()
  response?: string | null;

  @ApiPropertyOptional({ description: 'Multi-line mentor reply / counsel' })
  @IsOptional()
  @IsString()
  mentor_reply?: string | null;
}

export class BulkUpdateSelectedMenteesResponseItemDto {
  @ApiProperty()
  @IsNotEmpty()
  question_id!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  response?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  mentor_reply?: string | null;
}

export class BulkUpdateMeetingResponsesDto {
  @ApiProperty({ type: [String], description: 'Selected mentee student IDs' })
  @IsArray()
  student_ids!: Array<string | number>;

  @ApiPropertyOptional({ type: [BulkUpdateSelectedMenteesResponseItemDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BulkUpdateSelectedMenteesResponseItemDto)
  items?: BulkUpdateSelectedMenteesResponseItemDto[];

  @ApiPropertyOptional({ description: 'Single question ID shortcut for bulk update' })
  @IsOptional()
  question_id?: string | number;

  @ApiPropertyOptional({ description: 'Response value shortcut for selected mentees' })
  @IsOptional()
  @IsString()
  response?: string | null;

  @ApiPropertyOptional({ description: 'Multi-line mentor reply shortcut for selected mentees' })
  @IsOptional()
  @IsString()
  mentor_reply?: string | null;

  @ApiPropertyOptional({ description: 'Optional attendance update alongside responses' })
  @IsOptional()
  @IsBoolean()
  attended?: boolean;

  @ApiPropertyOptional({ description: 'Optional mentee feedback update' })
  @IsOptional()
  @IsString()
  mentee_feedback?: string | null;
}

export class StudentSolveMeetingQuestionsDto {
  @ApiPropertyOptional({ description: 'Mentee overall meeting feedback' })
  @IsOptional()
  @IsString()
  mentee_feedback?: string | null;

  @ApiProperty({ description: 'Array of { question_id, response } answers' })
  @IsArray()
  answers!: Array<{
    question_id: string | number;
    response: string;
  }>;
}

// =========================================================================
// 4. RULES & GUIDELINES (mentoring_guideline)
// =========================================================================

export class CreateMentoringGuidelineDto {
  @ApiProperty({ enum: ['rule', 'guideline'] })
  @IsIn(['rule', 'guideline'])
  kind!: 'rule' | 'guideline';

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  body?: string | null;

  @ApiPropertyOptional({ description: 'Optional stored_file attachment ID' })
  @IsOptional()
  file_id?: string | number | null;
}

export class UpdateMentoringGuidelineDto {
  @ApiPropertyOptional({ enum: ['rule', 'guideline'] })
  @IsOptional()
  @IsIn(['rule', 'guideline'])
  kind?: 'rule' | 'guideline';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  body?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  file_id?: string | number | null;
}

// =========================================================================
// 5. MENTEE TRANSFERS & WORKFLOW APPROVALS (mentee_transfer)
// =========================================================================

export class CreateMenteeTransferDto {
  @ApiProperty()
  @IsNotEmpty()
  student_id!: string | number;

  @ApiPropertyOptional({ description: 'Current mentor employee ID (auto-detected from active assignment if omitted)' })
  @IsOptional()
  from_mentor_id?: string | number;

  @ApiProperty({ description: 'Target mentor employee ID' })
  @IsNotEmpty()
  to_mentor_id!: string | number;

  @ApiPropertyOptional({ description: 'Reason for transfer request' })
  @IsOptional()
  @IsString()
  reason?: string;

  @ApiPropertyOptional({ description: 'Auto-approve immediately if caller has approve permission and no pending workflow blocks it' })
  @IsOptional()
  @IsBoolean()
  auto_approve?: boolean;
}

export class BulkTransferMenteesDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  student_ids!: Array<string | number>;

  @ApiProperty()
  @IsNotEmpty()
  from_mentor_id!: string | number;

  @ApiProperty()
  @IsNotEmpty()
  to_mentor_id!: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  auto_approve?: boolean;
}

export class DecideMenteeTransferDto {
  @ApiProperty({ enum: ['approved', 'declined'] })
  @IsIn(['approved', 'declined'])
  decision!: 'approved' | 'declined';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remark?: string;
}

export class BulkDecideMenteeTransfersDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  transfer_ids!: Array<string | number>;

  @ApiProperty({ enum: ['approved', 'declined'] })
  @IsIn(['approved', 'declined'])
  decision!: 'approved' | 'declined';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remark?: string;
}

export class StudentRequestMentorTransferDto {
  @ApiProperty({ description: 'Requested target mentor employee ID' })
  @IsNotEmpty()
  to_mentor_id!: string | number;

  @ApiPropertyOptional({ description: 'Reason for mentor request / transfer' })
  @IsOptional()
  @IsString()
  reason?: string;
}

// =========================================================================
// 6. FILES, PERSONALIZED EMAIL, SETTINGS, TEMPLATES, PRINT & CSV IMPORT
// =========================================================================

export class UploadMentoringAttachmentDto {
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
  @Type(() => Number)
  @IsInt()
  @Min(0)
  size_bytes?: number;

  @ApiPropertyOptional({ description: 'Optional base64 or text content note' })
  @IsOptional()
  @IsString()
  content_base64?: string;
}

export class SendMenteeEmailDto {
  @ApiProperty({ type: [String], description: 'Target mentee student IDs' })
  @IsArray()
  student_ids!: Array<string | number>;

  @ApiProperty({ description: 'Email subject (supports {{student_name}}, {{admission_no}}, {{mentor_name}}, etc.)' })
  @IsString()
  @IsNotEmpty()
  subject!: string;

  @ApiProperty({
    description:
      'Personalized email body template with dynamic parameters ({{student_name}}, {{admission_no}}, {{serial_no}}, {{roll_no}}, {{program_name}}, {{section_name}}, {{department_name}}, {{mentor_name}})',
  })
  @IsString()
  @IsNotEmpty()
  body_template!: string;

  @ApiPropertyOptional({ type: [String], description: 'Attached stored_file IDs' })
  @IsOptional()
  @IsArray()
  file_ids?: Array<string | number>;

  @ApiPropertyOptional({ description: 'Preview only without dispatching message rows' })
  @IsOptional()
  @IsBoolean()
  preview_only?: boolean;
}

export class UpdateMentoringSettingsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  custom_header_html?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  custom_footer_html?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  show_mentor_signature?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  mentor_signature_label?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  hod_signature_label?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  principal_signature_label?: string;

  @ApiPropertyOptional()
  @IsOptional()
  mentor_signature_file_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  order_mentees_by_serial_no?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  show_inactive_mentees_on_dashboard?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  require_transfer_approval?: boolean;
}

export class UpsertMentoringTemplateDto {
  @ApiPropertyOptional()
  @IsOptional()
  id?: string | number;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({ enum: ['report_header_footer', 'student_report', 'letter', 'email', 'other'] })
  @IsOptional()
  @IsIn(['report_header_footer', 'student_report', 'letter', 'email', 'other'])
  kind?: string;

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
}

export class PrintMentoringDocumentDto {
  @ApiProperty({
    enum: [
      'meeting_print',
      'meetings_report',
      'mentor_count_report',
      'mentees_detail_report',
      'class_mapping_report',
      'mentee_360_dossier',
      'my_mentees_roster',
      'consent_declaration',
    ],
  })
  @IsIn([
    'meeting_print',
    'meetings_report',
    'mentor_count_report',
    'mentees_detail_report',
    'class_mapping_report',
    'mentee_360_dossier',
    'my_mentees_roster',
    'consent_declaration',
  ])
  kind!:
    | 'meeting_print'
    | 'meetings_report'
    | 'mentor_count_report'
    | 'mentees_detail_report'
    | 'class_mapping_report'
    | 'mentee_360_dossier'
    | 'my_mentees_roster'
    | 'consent_declaration';

  @ApiPropertyOptional()
  @IsOptional()
  meeting_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  student_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  mentor_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  template_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  filters?: Record<string, any>;
}

export class MentoringImportCsvDto {
  @ApiProperty({ description: 'Raw CSV content with header row' })
  @IsString()
  @IsNotEmpty()
  csv!: string;

  @ApiPropertyOptional({ enum: ['insert', 'update', 'upsert'], default: 'upsert' })
  @IsOptional()
  @IsIn(['insert', 'update', 'upsert'])
  mode?: 'insert' | 'update' | 'upsert';
}
