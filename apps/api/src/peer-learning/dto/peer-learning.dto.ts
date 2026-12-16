import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export const PEER_POST_SCOPES = ['local', 'global'] as const;
export type PeerPostScope = (typeof PEER_POST_SCOPES)[number];

export class PeerPostAttachmentInputDto {
  @ApiProperty({ example: 'dijkstra_proof_sketch.pdf' })
  @IsString()
  @IsNotEmpty()
  file_name!: string;

  @ApiPropertyOptional({ example: 'application/pdf' })
  @IsOptional()
  @IsString()
  mime_type?: string;

  @ApiPropertyOptional({ example: 184320 })
  @IsOptional()
  @IsInt()
  @Min(0)
  size_bytes?: number;
}

export class CreatePeerPostDto {
  @ApiProperty({ example: 'How do we prove amortized O(1) push on dynamic arrays?' })
  @IsString()
  @IsNotEmpty()
  title!: string;

  @ApiProperty({
    example: 'Can someone walk through the accounting method vs potential method for table doubling?',
  })
  @IsString()
  @IsNotEmpty()
  body!: string;

  @ApiPropertyOptional({ enum: PEER_POST_SCOPES, default: 'local' })
  @IsOptional()
  @IsIn([...PEER_POST_SCOPES])
  scope?: PeerPostScope;

  @ApiPropertyOptional({ description: 'Optional academic course ID' })
  @IsOptional()
  course_id?: string | number | null;

  @ApiPropertyOptional({ type: [String], description: 'Existing stored_file IDs' })
  @IsOptional()
  @IsArray()
  file_ids?: Array<string | number>;

  @ApiPropertyOptional({ type: [PeerPostAttachmentInputDto], description: 'New file attachments to register' })
  @IsOptional()
  @IsArray()
  attachments?: PeerPostAttachmentInputDto[];
}

export class UpdatePeerPostDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  body?: string;

  @ApiPropertyOptional({ enum: PEER_POST_SCOPES })
  @IsOptional()
  @IsIn([...PEER_POST_SCOPES])
  scope?: PeerPostScope;

  @ApiPropertyOptional()
  @IsOptional()
  course_id?: string | number | null;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  file_ids?: Array<string | number>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class TogglePeerPostActiveDto {
  @ApiProperty({ example: false })
  @IsBoolean()
  is_active!: boolean;
}

export class CreatePeerAnswerDto {
  @ApiPropertyOptional({ description: 'Target peer_post ID (optional when provided in URL param)' })
  @IsOptional()
  post_id?: string | number;

  @ApiProperty({
    example: 'Charge 3 credits per insertion: 1 pays for the insert itself, and 2 are banked to copy the element and its older twin on the next resize.',
  })
  @IsString()
  @IsNotEmpty()
  body!: string;
}

export class UpdatePeerAnswerDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  body!: string;
}

export class CreatePeerSessionDto {
  @ApiPropertyOptional({ description: 'Optional course_offering ID' })
  @IsOptional()
  offering_id?: string | number | null;

  @ApiPropertyOptional({ description: 'Tutor student ID (defaults to signed-in student when omitted)' })
  @IsOptional()
  tutor_student_id?: string | number;

  @ApiProperty({ example: 'Peer Study Circle: Dynamic Programming & Memoization Patterns' })
  @IsString()
  @IsNotEmpty()
  topic!: string;

  @ApiProperty({ example: '2026-12-20T11:00:00.000Z' })
  @IsDateString()
  held_at!: string;
}

export class UpdatePeerSessionDto {
  @ApiPropertyOptional()
  @IsOptional()
  offering_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  tutor_student_id?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  topic?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  held_at?: string;
}

export class ApprovePeerSessionDto {
  @ApiPropertyOptional({ enum: ['approved', 'rejected'], default: 'approved' })
  @IsOptional()
  @IsIn(['approved', 'rejected'])
  decision?: 'approved' | 'rejected';

  @ApiPropertyOptional({ description: 'Optional approving employee ID (auto-resolved from signed-in user)' })
  @IsOptional()
  approved_by?: string | number;

  @ApiPropertyOptional({ example: 'Verified peer tutoring outline and attendance sheet.' })
  @IsOptional()
  @IsString()
  remark?: string;
}

export class UpsertPeerSessionAttendeeDto {
  @ApiProperty()
  @IsNotEmpty()
  session_id!: string | number;

  @ApiPropertyOptional({ description: 'Student ID (defaults to signed-in student when omitted)' })
  @IsOptional()
  student_id?: string | number;

  @ApiPropertyOptional({ minimum: 1, maximum: 5, example: 5 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  rating?: number | null;
}

export class UpdatePeerSessionAttendeeRatingDto {
  @ApiProperty({ minimum: 1, maximum: 5, example: 5 })
  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;
}

export class PeerLearningImportCsvDto {
  @ApiProperty({ description: 'Raw CSV content including header line' })
  @IsString()
  @IsNotEmpty()
  csv!: string;

  @ApiPropertyOptional({ enum: ['insert', 'upsert'], default: 'upsert' })
  @IsOptional()
  @IsIn(['insert', 'upsert'])
  mode?: 'insert' | 'upsert';
}

export class UpdatePeerLearningSettingsDto {
  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  allow_global_posts?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  allow_student_file_attachments?: boolean;

  @ApiPropertyOptional({ default: 5 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  max_attachments_per_post?: number;

  @ApiPropertyOptional({ default: 10 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(500)
  accepted_answer_points?: number;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(500)
  approved_session_points?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  faculty_help_note?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  student_help_note?: string;
}

export class UpsertPeerLearningTemplateDto {
  @ApiPropertyOptional()
  @IsOptional()
  id?: string | number;

  @ApiProperty({ example: 'Peer Learning Q&A & Tutoring Summary Template' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({ default: 'A4' })
  @IsOptional()
  @IsString()
  page_size?: string;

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

export class PrintPeerLearningDto {
  @ApiProperty({ enum: ['question_thread', 'digest', 'sessions_report'] })
  @IsIn(['question_thread', 'digest', 'sessions_report'])
  print_type!: 'question_thread' | 'digest' | 'sessions_report';

  @ApiPropertyOptional()
  @IsOptional()
  template_id?: string | number;

  @ApiPropertyOptional({ description: 'Required when print_type = question_thread' })
  @IsOptional()
  post_id?: string | number;

  @ApiPropertyOptional({ enum: ['all', 'local', 'global'] })
  @IsOptional()
  scope?: 'all' | 'local' | 'global';
}
