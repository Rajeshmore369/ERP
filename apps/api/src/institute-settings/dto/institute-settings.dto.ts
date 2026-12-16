import { IsString, IsOptional, IsEmail, IsInt, IsObject, IsArray, IsNotEmpty, Min, Max } from 'class-validator';

export class UpdateProfileDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  short_name?: string;

  @IsOptional()
  @IsString()
  institute_code?: string;

  @IsOptional()
  @IsString()
  vision?: string;

  @IsOptional()
  @IsString()
  mission?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  website?: string;

  @IsOptional()
  @IsInt()
  @Min(1800)
  @Max(2100)
  established_year?: number;

  @IsOptional()
  logo_file_id?: string | number | null;

  @IsOptional()
  banner_file_id?: string | number | null;

  @IsOptional()
  secondary_logo_file_id?: string | number | null;

  @IsOptional()
  @IsObject()
  address?: {
    line1?: string;
    line2?: string;
    city?: string;
    state?: string;
    pincode?: string;
    country?: string;
  };

  @IsOptional()
  @IsObject()
  extra?: Record<string, any>;

  // Platform-only fields
  @IsOptional()
  @IsString()
  type?: string;

  @IsOptional()
  @IsString()
  status?: string;
}

export class CreateBuildingDto {
  @IsString()
  name!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  floors?: number;
}

export class UpdateBuildingDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  floors?: number;
}

export class CreateDepartmentDto {
  @IsString()
  code!: string;

  @IsString()
  name!: string;

  @IsOptional()
  @IsString()
  kind?: 'academic' | 'administrative';

  @IsOptional()
  head_employee_id?: string | number | null;

  @IsOptional()
  is_active?: boolean;
}

export class UpdateDepartmentDto {
  @IsOptional()
  @IsString()
  code?: string;

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  kind?: 'academic' | 'administrative';

  @IsOptional()
  head_employee_id?: string | number | null;

  @IsOptional()
  is_active?: boolean;
}

export class CreateProgramDto {
  @IsNotEmpty()
  department_id!: string | number;

  @IsString()
  code!: string;

  @IsString()
  name!: string;

  @IsString()
  level!: 'ug' | 'pg' | 'diploma' | 'phd' | 'school' | 'certificate';

  @IsInt()
  @Min(1)
  duration_terms!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  sanctioned_intake?: number;

  @IsOptional()
  is_active?: boolean;
}

export class UpdateProgramDto {
  @IsOptional()
  department_id?: string | number;

  @IsOptional()
  @IsString()
  code?: string;

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  level?: 'ug' | 'pg' | 'diploma' | 'phd' | 'school' | 'certificate';

  @IsOptional()
  @IsInt()
  @Min(1)
  duration_terms?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  sanctioned_intake?: number;

  @IsOptional()
  is_active?: boolean;
}

export class CreateAcademicYearDto {
  @IsString()
  label!: string;

  @IsString()
  starts_on!: string;

  @IsString()
  ends_on!: string;

  @IsOptional()
  is_current?: boolean;
}

export class CreateTermDto {
  @IsString()
  name!: string;

  @IsInt()
  @Min(1)
  seq!: number;

  @IsString()
  starts_on!: string;

  @IsString()
  ends_on!: string;
}

export class GrantAccessDto {
  @IsNotEmpty()
  userId!: string | number;

  @IsOptional()
  roleId?: string | number;

  @IsString()
  module_code!: string;

  @IsString()
  screen!: string;

  @IsOptional()
  @IsObject()
  scope?: {
    department_id?: string | number;
    program_ids?: (string | number)[];
    faculty_category?: string;
  };

  @IsOptional()
  can_view?: boolean;

  @IsOptional()
  can_add?: boolean;

  @IsOptional()
  can_edit?: boolean;

  @IsOptional()
  can_delete?: boolean;
}

export class ImportDataDto {
  @IsArray()
  data!: Record<string, any>[];
}
