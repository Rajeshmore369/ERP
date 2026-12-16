import {
  IsString,
  IsOptional,
  IsBoolean,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsIn,
  IsObject,
  Min,
  Max,
} from 'class-validator';

export class GrantModuleAccessDto {
  @IsNotEmpty()
  userId!: string | number;

  @IsString()
  @IsNotEmpty()
  moduleCode!: string;
}

export class CreateAccessLockDto {
  @IsNotEmpty()
  userId!: string | number;

  @IsOptional()
  @IsString()
  moduleCode?: string | null;

  @IsOptional()
  @IsString()
  reason?: string;
}

export class UpdateAccessLockDto {
  @IsOptional()
  @IsString()
  moduleCode?: string | null;

  @IsOptional()
  @IsString()
  reason?: string;
}

export class ToggleStudentLockDto {
  @IsBoolean()
  locked!: boolean;

  @IsOptional()
  @IsString()
  reason?: string;
}

export class UpdateAccessSettingsDto {
  @IsOptional()
  @IsBoolean()
  globalLockdownEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  autoLockOnFailedAttempts?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  maxFailedAttempts?: number;

  @IsOptional()
  @IsBoolean()
  facultyLockingEnabled?: boolean;

  @IsOptional()
  @IsObject()
  studentDetailsAccessControl?: {
    allowProfileEdit?: boolean;
    allowDocumentDownload?: boolean;
    lockDefaultersLogin?: boolean;
    allowParentAccess?: boolean;
    maskSensitiveFields?: boolean;
  };
}

export class UpdateStudentAccessPolicyDto {
  @IsOptional()
  @IsBoolean()
  allowProfileEdit?: boolean;

  @IsOptional()
  @IsBoolean()
  allowDocumentDownload?: boolean;

  @IsOptional()
  @IsBoolean()
  lockDefaultersLogin?: boolean;

  @IsOptional()
  @IsBoolean()
  allowParentAccess?: boolean;

  @IsOptional()
  @IsBoolean()
  maskSensitiveFields?: boolean;
}

export class CreateApiSecretKeyDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  scopes?: string[];
}

export class UpdateApiSecretKeyDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  scopes?: string[];
}

export class CreateAllowedOriginDto {
  @IsString()
  @IsNotEmpty()
  integration!: string;

  @IsString()
  @IsIn(['domain', 'ip'])
  kind!: 'domain' | 'ip';

  @IsString()
  @IsNotEmpty()
  value!: string;
}

export class UpdateAllowedOriginDto {
  @IsOptional()
  @IsString()
  integration?: string;

  @IsOptional()
  @IsString()
  @IsIn(['domain', 'ip'])
  kind?: 'domain' | 'ip';

  @IsOptional()
  @IsString()
  value?: string;
}

export class ImportAccessRowsDto {
  @IsArray()
  data!: Record<string, any>[];
}
