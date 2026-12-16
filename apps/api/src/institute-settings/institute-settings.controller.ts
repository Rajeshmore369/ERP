import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Req,
  Res,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { InstituteSettingsService } from './institute-settings.service.js';
import { CurrentTenant } from '../common/decorators/current-tenant.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { RequirePermission } from '../common/decorators/require-permission.decorator.js';
import {
  UpdateProfileDto,
  CreateBuildingDto,
  UpdateBuildingDto,
  CreateDepartmentDto,
  UpdateDepartmentDto,
  CreateProgramDto,
  UpdateProgramDto,
  CreateAcademicYearDto,
  CreateTermDto,
  GrantAccessDto,
  ImportDataDto,
} from './dto/institute-settings.dto.js';

@ApiTags('Institute Settings')
@ApiBearerAuth()
@Controller('institute-settings')
export class InstituteSettingsController {
  constructor(private service: InstituteSettingsService) {}

  // =========================================================================
  // 1. INSTITUTION PROFILE
  // =========================================================================

  @Get('profile')
  @ApiOperation({ summary: 'Get current college profile and summary counts' })
  @RequirePermission('institute_settings.institution_profile.view')
  async getProfile(@CurrentTenant() tenant: any) {
    return this.service.getProfile(tenant.institutionId);
  }

  @Put('profile')
  @ApiOperation({ summary: 'Update college profile' })
  @RequirePermission('institute_settings.institution_profile.update')
  async updateProfile(
    @CurrentTenant() tenant: any,
    @CurrentUser() user: any,
    @Body() dto: UpdateProfileDto
  ) {
    return this.service.updateProfile(tenant.institutionId, dto, user);
  }

  @Post('profile/logo')
  @ApiOperation({ summary: 'Attach or update institute primary logo' })
  @RequirePermission('institute_settings.institution_profile.update')
  async uploadLogo(
    @CurrentTenant() tenant: any,
    @Body() body: { fileName: string; mimeType: string; fileSize?: number }
  ) {
    if (!body.fileName || !body.mimeType) {
      throw new HttpException(
        { title: 'Bad Request', code: 'INVALID_FILE_DATA', message: 'fileName and mimeType are required' },
        HttpStatus.BAD_REQUEST
      );
    }
    return this.service.attachStoredAsset(tenant.institutionId, 'logo', body.fileName, body.mimeType, body.fileSize);
  }

  @Post('profile/banner')
  @ApiOperation({ summary: 'Attach or update institute banner image' })
  @RequirePermission('institute_settings.institution_profile.update')
  async uploadBanner(
    @CurrentTenant() tenant: any,
    @Body() body: { fileName: string; mimeType: string; fileSize?: number }
  ) {
    if (!body.fileName || !body.mimeType) {
      throw new HttpException(
        { title: 'Bad Request', code: 'INVALID_FILE_DATA', message: 'fileName and mimeType are required' },
        HttpStatus.BAD_REQUEST
      );
    }
    return this.service.attachStoredAsset(tenant.institutionId, 'banner', body.fileName, body.mimeType, body.fileSize);
  }

  @Post('profile/secondary-logo')
  @ApiOperation({ summary: 'Attach or update secondary logo for report headers' })
  @RequirePermission('institute_settings.institution_profile.update')
  async uploadSecondaryLogo(
    @CurrentTenant() tenant: any,
    @Body() body: { fileName: string; mimeType: string; fileSize?: number }
  ) {
    if (!body.fileName || !body.mimeType) {
      throw new HttpException(
        { title: 'Bad Request', code: 'INVALID_FILE_DATA', message: 'fileName and mimeType are required' },
        HttpStatus.BAD_REQUEST
      );
    }
    return this.service.attachStoredAsset(tenant.institutionId, 'secondary_logo', body.fileName, body.mimeType, body.fileSize);
  }

  // =========================================================================
  // 2. SUMMARY HEADER
  // =========================================================================

  @Get('summary-header')
  @ApiOperation({ summary: 'Get summary header data for dashboard' })
  @RequirePermission('institute_settings.institution_profile.view')
  async getSummaryHeader(@CurrentTenant() tenant: any, @CurrentUser() user: any) {
    return this.service.getSummaryHeader(tenant.institutionId, user);
  }

  // =========================================================================
  // 3. CAMPUS BUILDINGS
  // =========================================================================

  @Get('buildings')
  @ApiOperation({ summary: 'List campus buildings' })
  @RequirePermission('institute_settings.campus_building.view')
  async listBuildings(
    @CurrentTenant() tenant: any,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string
  ) {
    return this.service.listBuildings(
      tenant.institutionId,
      search,
      page ? Number(page) : 1,
      limit ? Number(limit) : 20
    );
  }

  @Get('buildings/export')
  @ApiOperation({ summary: 'Export campus buildings as CSV' })
  @RequirePermission('institute_settings.campus_building.export')
  async exportBuildings(@CurrentTenant() tenant: any, @Res() res: Response) {
    const data = await this.service.exportBuildings(tenant.institutionId);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="campus_buildings.csv"');
    const header = 'id,name,floors\n';
    const csv = data.map((b) => `"${b.id}","${b.name}",${b.floors}`).join('\n');
    res.send(header + csv);
  }

  @Get('buildings/import/template')
  @ApiOperation({ summary: 'Download buildings import CSV template' })
  @RequirePermission('institute_settings.campus_building.view')
  async downloadBuildingTemplate(@Res() res: Response) {
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="campus_buildings_template.csv"');
    res.send('name,floors\n"Main Academic Block",4\n"Science Tower",3\n');
  }

  @Post('buildings/import')
  @ApiOperation({ summary: 'Import campus buildings' })
  @RequirePermission('institute_settings.campus_building.create')
  async importBuildings(@CurrentTenant() tenant: any, @Body() body: ImportDataDto) {
    if (!Array.isArray(body.data)) {
      throw new HttpException(
        { title: 'Bad Request', code: 'INVALID_IMPORT_DATA', message: 'data array is required' },
        HttpStatus.BAD_REQUEST
      );
    }
    return this.service.importBuildings(tenant.institutionId, body.data);
  }

  @Get('buildings/:id')
  @ApiOperation({ summary: 'Get single campus building' })
  @RequirePermission('institute_settings.campus_building.view')
  async getBuilding(@CurrentTenant() tenant: any, @Param('id') id: string) {
    return this.service.getBuilding(tenant.institutionId, id);
  }

  @Post('buildings')
  @ApiOperation({ summary: 'Create campus building' })
  @RequirePermission('institute_settings.campus_building.create')
  async createBuilding(@CurrentTenant() tenant: any, @Body() dto: CreateBuildingDto) {
    return this.service.createBuilding(tenant.institutionId, dto);
  }

  @Put('buildings/:id')
  @ApiOperation({ summary: 'Update campus building' })
  @RequirePermission('institute_settings.campus_building.update')
  async updateBuilding(
    @CurrentTenant() tenant: any,
    @Param('id') id: string,
    @Body() dto: UpdateBuildingDto
  ) {
    return this.service.updateBuilding(tenant.institutionId, id, dto);
  }

  @Delete('buildings/:id')
  @ApiOperation({ summary: 'Delete campus building' })
  @RequirePermission('institute_settings.campus_building.delete')
  async deleteBuilding(@CurrentTenant() tenant: any, @Param('id') id: string) {
    return this.service.deleteBuilding(tenant.institutionId, id);
  }

  // =========================================================================
  // 4. DEPARTMENTS
  // =========================================================================

  @Get('departments')
  @ApiOperation({ summary: 'List departments with active/inactive filtering' })
  @RequirePermission('institute_settings.department.view')
  async listDepartments(
    @CurrentTenant() tenant: any,
    @Query('search') search?: string,
    @Query('status') status = 'all',
    @Query('kind') kind?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string
  ) {
    return this.service.listDepartments(
      tenant.institutionId,
      search,
      status,
      kind,
      page ? Number(page) : 1,
      limit ? Number(limit) : 50
    );
  }

  @Get('departments/export')
  @ApiOperation({ summary: 'Export departments matching filters' })
  @RequirePermission('institute_settings.department.export')
  async exportDepartments(
    @CurrentTenant() tenant: any,
    @Query('status') status = 'all',
    @Query('kind') kind: string | undefined,
    @Res() res: Response
  ) {
    const data = await this.service.exportDepartments(tenant.institutionId, status, kind);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="departments.csv"');
    const header = 'id,code,name,kind,is_active\n';
    const csv = data.map((d) => `"${d.id}","${d.code}","${d.name}","${d.kind}",${d.is_active}`).join('\n');
    res.send(header + csv);
  }

  @Get('departments/import/template')
  @ApiOperation({ summary: 'Download department import template' })
  @RequirePermission('institute_settings.department.view')
  async downloadDepartmentTemplate(@Res() res: Response) {
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="departments_template.csv"');
    res.send('code,name,kind,is_active\n"CSE","Computer Science & Engineering","academic",true\n"MECH","Mechanical Engineering","academic",true\n"ADMIN","Administration","administrative",true\n');
  }

  @Post('departments/import')
  @ApiOperation({ summary: 'Import departments with validation' })
  @RequirePermission('institute_settings.department.create')
  async importDepartments(@CurrentTenant() tenant: any, @Body() body: ImportDataDto) {
    if (!Array.isArray(body.data)) {
      throw new HttpException(
        { title: 'Bad Request', code: 'INVALID_IMPORT_DATA', message: 'data array is required' },
        HttpStatus.BAD_REQUEST
      );
    }
    return this.service.importDepartments(tenant.institutionId, body.data);
  }

  @Get('departments/:id')
  @ApiOperation({ summary: 'Get single department' })
  @RequirePermission('institute_settings.department.view')
  async getDepartment(@CurrentTenant() tenant: any, @Param('id') id: string) {
    return this.service.getDepartment(tenant.institutionId, id);
  }

  @Post('departments')
  @ApiOperation({ summary: 'Create department' })
  @RequirePermission('institute_settings.department.create')
  async createDepartment(@CurrentTenant() tenant: any, @Body() dto: CreateDepartmentDto) {
    return this.service.createDepartment(tenant.institutionId, dto);
  }

  @Put('departments/:id')
  @ApiOperation({ summary: 'Update department' })
  @RequirePermission('institute_settings.department.update')
  async updateDepartment(
    @CurrentTenant() tenant: any,
    @Param('id') id: string,
    @Body() dto: UpdateDepartmentDto
  ) {
    return this.service.updateDepartment(tenant.institutionId, id, dto);
  }

  @Post('departments/:id/deactivate')
  @ApiOperation({ summary: 'Mark department as inactive' })
  @RequirePermission('institute_settings.department.update')
  async deactivateDepartment(@CurrentTenant() tenant: any, @Param('id') id: string) {
    return this.service.setDepartmentActiveStatus(tenant.institutionId, id, false);
  }

  @Post('departments/:id/activate')
  @ApiOperation({ summary: 'Mark department as active' })
  @RequirePermission('institute_settings.department.update')
  async activateDepartment(@CurrentTenant() tenant: any, @Param('id') id: string) {
    return this.service.setDepartmentActiveStatus(tenant.institutionId, id, true);
  }

  // =========================================================================
  // 5. PROGRAMS
  // =========================================================================

  @Get('programs')
  @ApiOperation({ summary: 'List programs with active/inactive filtering' })
  @RequirePermission('institute_settings.program.view')
  async listPrograms(
    @CurrentTenant() tenant: any,
    @Query('department_id') departmentId?: string,
    @Query('level') level?: string,
    @Query('status') status = 'all',
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string
  ) {
    return this.service.listPrograms(
      tenant.institutionId,
      departmentId,
      level,
      status,
      search,
      page ? Number(page) : 1,
      limit ? Number(limit) : 50
    );
  }

  @Get('programs/export')
  @ApiOperation({ summary: 'Export programs matching filters' })
  @RequirePermission('institute_settings.program.export')
  async exportPrograms(
    @CurrentTenant() tenant: any,
    @Query('department_id') departmentId: string | undefined,
    @Query('status') status = 'all',
    @Res() res: Response
  ) {
    const data = await this.service.exportPrograms(tenant.institutionId, departmentId, status);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="programs.csv"');
    const header = 'id,code,name,department_code,department_name,level,duration_terms,sanctioned_intake,is_active\n';
    const csv = data
      .map(
        (p) =>
          `"${p.id}","${p.code}","${p.name}","${p.department_code}","${p.department_name}","${p.level}",${p.duration_terms},${p.sanctioned_intake || 0},${p.is_active}`
      )
      .join('\n');
    res.send(header + csv);
  }

  @Get('programs/import/template')
  @ApiOperation({ summary: 'Download program import template' })
  @RequirePermission('institute_settings.program.view')
  async downloadProgramTemplate(@Res() res: Response) {
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="programs_template.csv"');
    res.send('code,name,department_code,level,duration_terms,sanctioned_intake,is_active\n"BTECH-CSE","Bachelor of Technology in Computer Science","CSE","ug",8,120,true\n"MTECH-CSE","Master of Technology in Computer Science","CSE","pg",4,30,true\n');
  }

  @Post('programs/import')
  @ApiOperation({ summary: 'Import programs with validation' })
  @RequirePermission('institute_settings.program.create')
  async importPrograms(@CurrentTenant() tenant: any, @Body() body: ImportDataDto) {
    if (!Array.isArray(body.data)) {
      throw new HttpException(
        { title: 'Bad Request', code: 'INVALID_IMPORT_DATA', message: 'data array is required' },
        HttpStatus.BAD_REQUEST
      );
    }
    return this.service.importPrograms(tenant.institutionId, body.data);
  }

  @Get('programs/:id')
  @ApiOperation({ summary: 'Get single program' })
  @RequirePermission('institute_settings.program.view')
  async getProgram(@CurrentTenant() tenant: any, @Param('id') id: string) {
    return this.service.getProgram(tenant.institutionId, id);
  }

  @Post('programs')
  @ApiOperation({ summary: 'Create program' })
  @RequirePermission('institute_settings.program.create')
  async createProgram(@CurrentTenant() tenant: any, @Body() dto: CreateProgramDto) {
    return this.service.createProgram(tenant.institutionId, dto);
  }

  @Put('programs/:id')
  @ApiOperation({ summary: 'Update program' })
  @RequirePermission('institute_settings.program.update')
  async updateProgram(
    @CurrentTenant() tenant: any,
    @Param('id') id: string,
    @Body() dto: UpdateProgramDto
  ) {
    return this.service.updateProgram(tenant.institutionId, id, dto);
  }

  @Post('programs/:id/deactivate')
  @ApiOperation({ summary: 'Mark program as inactive' })
  @RequirePermission('institute_settings.program.update')
  async deactivateProgram(@CurrentTenant() tenant: any, @Param('id') id: string) {
    return this.service.setProgramActiveStatus(tenant.institutionId, id, false);
  }

  @Post('programs/:id/activate')
  @ApiOperation({ summary: 'Mark program as active' })
  @RequirePermission('institute_settings.program.update')
  async activateProgram(@CurrentTenant() tenant: any, @Param('id') id: string) {
    return this.service.setProgramActiveStatus(tenant.institutionId, id, true);
  }

  // =========================================================================
  // 6. ACADEMIC YEARS & TERMS
  // =========================================================================

  @Get('academic-years')
  @ApiOperation({ summary: 'List academic years and terms' })
  @RequirePermission('institute_settings.academic_year.view')
  async listAcademicYears(@CurrentTenant() tenant: any) {
    return this.service.listAcademicYears(tenant.institutionId);
  }

  @Post('academic-years')
  @ApiOperation({ summary: 'Create academic year' })
  @RequirePermission('institute_settings.academic_year.create')
  async createAcademicYear(@CurrentTenant() tenant: any, @Body() dto: CreateAcademicYearDto) {
    return this.service.createAcademicYear(tenant.institutionId, dto);
  }

  @Put('academic-years/:id')
  @ApiOperation({ summary: 'Update academic year' })
  @RequirePermission('institute_settings.academic_year.update')
  async updateAcademicYear(
    @CurrentTenant() tenant: any,
    @Param('id') id: string,
    @Body() dto: Partial<CreateAcademicYearDto>
  ) {
    return this.service.updateAcademicYear(tenant.institutionId, id, dto);
  }

  @Post('academic-years/:id/set-current')
  @ApiOperation({ summary: 'Set active academic year (enforces exactly one is_current)' })
  @RequirePermission('institute_settings.academic_year.update')
  async setCurrentAcademicYear(@CurrentTenant() tenant: any, @Param('id') id: string) {
    return this.service.setCurrentAcademicYear(tenant.institutionId, id);
  }

  @Post('academic-years/:id/terms')
  @ApiOperation({ summary: 'Add term to academic year' })
  @RequirePermission('institute_settings.academic_year.update')
  async createTerm(
    @CurrentTenant() tenant: any,
    @Param('id') id: string,
    @Body() dto: CreateTermDto
  ) {
    return this.service.createTerm(tenant.institutionId, id, dto);
  }

  // =========================================================================
  // 7. ACCESS MANAGEMENT: DEPARTMENT & PROGRAM SCOPING (e.g. MBBS Faculty)
  // =========================================================================

  @Get('access-management')
  @ApiOperation({ summary: 'List departmental & program scoped access grants' })
  @RequirePermission('institute_settings.settings.configure')
  async listScopedAccess(@CurrentTenant() tenant: any) {
    return this.service.listScopedAccess(tenant.institutionId);
  }

  @Post('access-management/grant')
  @ApiOperation({ summary: 'Grant department or program-level access' })
  @RequirePermission('institute_settings.settings.configure')
  async grantScopedAccess(@CurrentTenant() tenant: any, @Body() dto: GrantAccessDto) {
    return this.service.grantScopedAccess(tenant.institutionId, dto);
  }

  @Delete('access-management/grants/:id')
  @ApiOperation({ summary: 'Revoke access grant' })
  @RequirePermission('institute_settings.settings.configure')
  async revokeAccessGrant(@CurrentTenant() tenant: any, @Param('id') id: string) {
    return this.service.revokeAccessGrant(tenant.institutionId, id);
  }

  // =========================================================================
  // 8. SECURITY & COMPLIANCE TESTING
  // =========================================================================

  @Get('security-testing/faculty-compliance')
  @ApiOperation({ summary: 'Run faculty-side security and compliance verification' })
  @RequirePermission('institute_settings.settings.configure')
  async getFacultyComplianceReport(@CurrentTenant() tenant: any, @CurrentUser() user: any) {
    return this.service.getFacultyComplianceReport(tenant.institutionId, user);
  }

  // =========================================================================
  // 9. LETTERHEAD & PDF RENDERING
  // =========================================================================

  @Get('templates/letterhead')
  @ApiOperation({ summary: 'Preview college official letterhead template' })
  @RequirePermission('institute_settings.institution_profile.view')
  async getLetterheadTemplate(@CurrentTenant() tenant: any) {
    return this.service.getLetterheadTemplate(tenant.institutionId);
  }

  @Post('templates/render-pdf')
  @ApiOperation({ summary: 'Render letterhead or report to PDF via worker queue' })
  @RequirePermission('institute_settings.institution_profile.view')
  async renderPdf(
    @CurrentTenant() tenant: any,
    @Body() body: { title: string; content: string }
  ) {
    return this.service.renderPdf(tenant.institutionId, body.title || 'Official Letterhead', body.content || '');
  }
}
