import {
  IsString,
  IsOptional,
  IsInt,
  IsBoolean,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsObject,
  IsEmail,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class UploadPersonaliseAssetDto {
  @ApiProperty({ example: 'faculty_portrait.png' })
  @IsString()
  @IsNotEmpty()
  fileName!: string;

  @ApiProperty({ example: 'image/png', enum: ['image/png', 'image/jpeg', 'image/webp'] })
  @IsString()
  @IsNotEmpty()
  mimeType!: string;

  @ApiPropertyOptional({ example: 124000 })
  @IsOptional()
  @IsInt()
  @Min(1)
  sizeBytes?: number;
}

export class UpdateContactDetailsDto {
  @ApiPropertyOptional({ example: 'faculty1@demo_auto.edu' })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ example: '+91 9876543210' })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional({
    example: { line1: '12 Knowledge Avenue', city: 'Bengaluru', state: 'Karnataka', pincode: '560001', country: 'India' },
  })
  @IsOptional()
  @IsObject()
  address?: Record<string, any>;

  @ApiPropertyOptional({ example: '+91 9123456780' })
  @IsOptional()
  @IsString()
  alternate_phone?: string;

  @ApiPropertyOptional({ example: 'Spouse – +91 9988776655' })
  @IsOptional()
  @IsString()
  emergency_contact?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  notify_email?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  notify_push?: boolean;
}

export class UpdateDateOfBirthDto {
  @ApiProperty({ example: '1990-06-15' })
  @IsString()
  @IsNotEmpty()
  date_of_birth!: string;

  @ApiPropertyOptional({ example: 'female' })
  @IsOptional()
  @IsString()
  gender?: string;
}

export class UpdatePersonaliseMeDto {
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

  @ApiPropertyOptional({ example: '1990-06-15' })
  @IsOptional()
  @IsString()
  date_of_birth?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  address?: Record<string, any>;

  @ApiPropertyOptional({ example: 'en' })
  @IsOptional()
  @IsString()
  language?: string;

  @ApiPropertyOptional({ enum: ['system', 'light', 'dark'] })
  @IsOptional()
  @IsString()
  @IsIn(['system', 'light', 'dark'])
  theme?: 'system' | 'light' | 'dark';

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  notify_email?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  notify_push?: boolean;
}

export class ChangePasswordDto {
  @ApiProperty({ example: 'Password@123' })
  @IsString()
  @IsNotEmpty()
  currentPassword!: string;

  @ApiProperty({ example: 'NewStrong@2027' })
  @IsString()
  @IsNotEmpty()
  newPassword!: string;
}

export class CreateUserPreferenceDto {
  @ApiPropertyOptional({ description: 'Defaults to signed-in user; admins may specify user_id' })
  @IsOptional()
  user_id?: string | number;

  @ApiPropertyOptional({ example: 'en' })
  @IsOptional()
  @IsString()
  language?: string;

  @ApiPropertyOptional({ enum: ['system', 'light', 'dark'] })
  @IsOptional()
  @IsString()
  @IsIn(['system', 'light', 'dark'])
  theme?: 'system' | 'light' | 'dark';

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  notify_email?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  notify_push?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  photo_file_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  signature_file_id?: string | number | null;
}

export class UpdateUserPreferenceDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  language?: string;

  @ApiPropertyOptional({ enum: ['system', 'light', 'dark'] })
  @IsOptional()
  @IsString()
  @IsIn(['system', 'light', 'dark'])
  theme?: 'system' | 'light' | 'dark';

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  notify_email?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  notify_push?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  photo_file_id?: string | number | null;

  @ApiPropertyOptional()
  @IsOptional()
  signature_file_id?: string | number | null;
}

export class UpdateSignedDocumentTemplateDto {
  @ApiProperty({ enum: ['certificate', 'letter'] })
  @IsString()
  @IsIn(['certificate', 'letter'])
  kind!: 'certificate' | 'letter';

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

export class SignDocumentDto {
  @ApiProperty({ enum: ['certificate', 'letter'] })
  @IsString()
  @IsIn(['certificate', 'letter'])
  kind!: 'certificate' | 'letter';

  @ApiProperty({ example: 'Rohan Deshmukh (ADM-DEMO_AUTO-202601)' })
  @IsString()
  @IsNotEmpty()
  recipientName!: string;

  @ApiPropertyOptional({
    example: 'Enrolled in Semester 1 of B.Tech Computer Science for Academic Year 2026-27.',
  })
  @IsOptional()
  @IsString()
  documentBody?: string;
}

export class ImportPersonaliseRowsDto {
  @ApiProperty({ type: [Object] })
  @IsArray()
  data!: Record<string, any>[];
}
