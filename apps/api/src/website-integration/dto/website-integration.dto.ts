import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsBoolean,
  IsArray,
  IsObject,
  IsIn,
  IsNotEmpty,
  MaxLength,
} from 'class-validator';

export const WEBSITE_WIDGET_KINDS = [
  'grievance_portal',
  'lms_login',
  'alumni_portal',
  'news_events',
  'feedback_analysis',
  'online_courses',
  'faculty_profile',
  'committee_meetings',
  'caste_discrimination_portal',
  'library_opac',
  'online_admission',
  'enquiry_form',
  'results',
  'notices',
  'crm_web_widget',
  'placement_openings',
] as const;

export type WebsiteWidgetKind = (typeof WEBSITE_WIDGET_KINDS)[number];

export class CreateWebsiteWidgetDto {
  @ApiProperty({ enum: WEBSITE_WIDGET_KINDS, example: 'news_events' })
  @IsIn([...WEBSITE_WIDGET_KINDS])
  kind!: WebsiteWidgetKind;

  @ApiProperty({ example: 'Latest News & Events of Institute' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title!: string;

  @ApiPropertyOptional({
    description: 'Widget appearance & embed options (theme_color, max_items, allowed_domains, cta_label, etc.)',
  })
  @IsOptional()
  @IsObject()
  config?: Record<string, any>;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpdateWebsiteWidgetDto {
  @ApiPropertyOptional({ enum: WEBSITE_WIDGET_KINDS })
  @IsOptional()
  @IsIn([...WEBSITE_WIDGET_KINDS])
  kind?: WebsiteWidgetKind;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  config?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class BulkDeleteWebsiteIdsDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  ids!: Array<string | number>;
}

export class CreateWebsiteAllowedOriginDto {
  @ApiProperty({ enum: ['domain', 'ip'], example: 'domain' })
  @IsIn(['domain', 'ip'])
  kind!: 'domain' | 'ip';

  @ApiProperty({ example: 'www.college.edu.in' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  value!: string;

  @ApiPropertyOptional({ default: 'website_widget' })
  @IsOptional()
  @IsString()
  integration?: string;
}

export class UpdateWebsiteAllowedOriginDto {
  @ApiPropertyOptional({ enum: ['domain', 'ip'] })
  @IsOptional()
  @IsIn(['domain', 'ip'])
  kind?: 'domain' | 'ip';

  @ApiPropertyOptional({ example: 'portal.college.edu.in' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  value?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  integration?: string;
}

export class ImportWebsiteIntegrationCsvDto {
  @ApiProperty({ description: 'Raw CSV text with header row' })
  @IsString()
  @IsNotEmpty()
  csv!: string;
}

export class UpsertWebsiteIntegrationTemplateDto {
  @ApiPropertyOptional()
  @IsOptional()
  id?: string | number;

  @ApiProperty({ example: 'Official Website Integration & Embed Handover Guide' })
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

export class PrintWebsiteIntegrationDto {
  @ApiPropertyOptional({ description: 'Optional template ID override' })
  @IsOptional()
  template_id?: string | number;

  @ApiPropertyOptional({ description: 'Optional filter by widget kind' })
  @IsOptional()
  @IsString()
  kind?: string;

  @ApiPropertyOptional({ description: 'Optional single widget ID to print embed sheet for' })
  @IsOptional()
  widget_id?: string | number;
}

export class SubmitPublicGrievanceWidgetDto {
  @ApiPropertyOptional({ enum: ['student', 'parent', 'faculty', 'staff', 'alumni', 'management'], default: 'student' })
  @IsOptional()
  @IsIn(['student', 'parent', 'faculty', 'staff', 'alumni', 'management'])
  stakeholder?: 'student' | 'parent' | 'faculty' | 'staff' | 'alumni' | 'management';

  @ApiPropertyOptional({ example: 'Aarav Kulkarni' })
  @IsOptional()
  @IsString()
  complainant_name?: string;

  @ApiPropertyOptional({ example: 'aarav@student.edu.in' })
  @IsOptional()
  @IsString()
  email?: string;

  @ApiPropertyOptional({ example: '+91 9845012345' })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional({ example: 'Academic / Examination' })
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  committee_id?: string | number;

  @ApiProperty({ example: 'Request for timely revaluation schedule update' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(240)
  subject!: string;

  @ApiProperty({ example: 'Submitting request through the official college website grievance portal.' })
  @IsString()
  @IsNotEmpty()
  description!: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  is_anonymous?: boolean;
}
