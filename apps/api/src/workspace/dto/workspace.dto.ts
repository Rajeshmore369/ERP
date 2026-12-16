import {
  IsString,
  IsOptional,
  IsInt,
  IsBoolean,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsObject,
  Min,
  Max,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreatePlatformAnnouncementDto {
  @ApiProperty({ example: 'NEP 2020 Credit Bank Integration Released' })
  @IsString()
  @IsNotEmpty()
  title!: string;

  @ApiPropertyOptional({ example: 'Validate ABC IDs directly from Student Details.' })
  @IsOptional()
  @IsString()
  body?: string;

  @ApiPropertyOptional({ example: '/institute-settings' })
  @IsOptional()
  @IsString()
  link?: string;

  @ApiPropertyOptional({ example: ['admin', 'faculty', 'student'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  audience?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  starts_at?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  ends_at?: string | null;
}

export class UpdatePlatformAnnouncementDto {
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
  @IsString()
  link?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  audience?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  starts_at?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  ends_at?: string | null;
}

export class CreateBookmarkDto {
  @ApiProperty({ example: 'Institute Profile' })
  @IsString()
  @IsNotEmpty()
  title!: string;

  @ApiProperty({ example: '/institute-settings' })
  @IsString()
  @IsNotEmpty()
  target!: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  sort_order?: number;
}

export class UpdateBookmarkDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  target?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  sort_order?: number;
}

export class ReorderBookmarksDto {
  @ApiProperty({ example: ['1', '2', '3'] })
  @IsArray()
  orderedIds!: Array<string | number>;
}

export class CreateRecognitionPostDto {
  @ApiProperty({ enum: ['award', 'appreciation', 'birthday', 'work_anniversary'] })
  @IsString()
  @IsIn(['award', 'appreciation', 'birthday', 'work_anniversary'])
  kind!: 'award' | 'appreciation' | 'birthday' | 'work_anniversary';

  @ApiProperty({ example: '1' })
  @IsNotEmpty()
  person_id!: string | number;

  @ApiProperty({ example: 'Best Research Mentor Award' })
  @IsString()
  @IsNotEmpty()
  title!: string;

  @ApiPropertyOptional({ example: 'Guided undergraduate capstone projects to national recognition.' })
  @IsOptional()
  @IsString()
  body?: string;

  @ApiPropertyOptional()
  @IsOptional()
  image_file_id?: string | number | null;
}

export class UpdateRecognitionPostDto {
  @ApiPropertyOptional({ enum: ['award', 'appreciation', 'birthday', 'work_anniversary'] })
  @IsOptional()
  @IsString()
  @IsIn(['award', 'appreciation', 'birthday', 'work_anniversary'])
  kind?: 'award' | 'appreciation' | 'birthday' | 'work_anniversary';

  @ApiPropertyOptional()
  @IsOptional()
  person_id?: string | number;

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
  image_file_id?: string | number | null;
}

export class ReviewRecognitionPostDto {
  @ApiPropertyOptional({ example: 'Verified achievement certificate with HoD.' })
  @IsOptional()
  @IsString()
  remark?: string;
}

export class UpdateWorkspaceSettingsDto {
  @ApiPropertyOptional({ example: 25, minimum: 1, maximum: 100 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  bookmarkLimit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showAnnouncements?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showEmployeeCelebrations?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showStudentCelebrations?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showQuickLinks?: boolean;

  @ApiPropertyOptional({ example: 7, minimum: 1, maximum: 60 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(60)
  celebrationLookaheadDays?: number;
}

export class UpdateWorkspaceTemplateDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ example: 'A4' })
  @IsOptional()
  @IsString()
  page_size?: string;

  @ApiPropertyOptional({ enum: ['portrait', 'landscape'] })
  @IsOptional()
  @IsIn(['portrait', 'landscape'])
  orientation?: 'portrait' | 'landscape';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  body_html?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  layout?: Record<string, any>;
}

export class RenderWorkspacePdfDto {
  @ApiPropertyOptional({ example: 'Weekly Campus Celebrations & Announcements Digest' })
  @IsOptional()
  @IsString()
  title?: string;
}

export class ImportWorkspaceRowsDto {
  @ApiProperty({ type: [Object] })
  @IsArray()
  data!: Record<string, any>[];
}
