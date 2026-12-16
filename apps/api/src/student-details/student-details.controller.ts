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
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { StudentDetailsCoreService } from './student-details-core.service.js';
import { StudentDetailsOperationsService } from './student-details-operations.service.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { RequirePermission } from '../common/decorators/require-permission.decorator.js';
import { RequireModule } from '../common/decorators/require-module.decorator.js';
import {
  UpdateStudentDetailsDto,
  ImportStudentRowsDto,
  SendStudentLoginDto,
  SendParentLoginDto,
  SendStudentMailDto,
  CreateGuardianDto,
  UpdateGuardianDto,
  CreateSubgroupDto,
  UpdateSubgroupDto,
  ToggleSubgroupActiveDto,
  AssignSubgroupMembersDto,
  UpdateSubgroupMemberDto,
  CreateDiaryEntryDto,
  UpdateDiaryEntryDto,
  CreateStudentEnrollmentDto,
  UpdateStudentEnrollmentDto,
  UpsertColumnPreferenceDto,
  CreateStudentTemplateDto,
  UpdateStudentTemplateDto,
  GenerateStudentReportDto,
  GenerateProgressReportDto,
  BulkPrintCommunicationsDto,
  CreateStudentCustomFieldDto,
  UpdateStudentCustomFieldDto,
  UpdateStudentDetailsPolicyDto,
  CreateStudentDetailsAccessGrantDto,
} from './dto/student-details.dto.js';

@ApiTags('Student Details')
@ApiBearerAuth()
@RequireModule('student_details')
@Controller('student-details')
export class StudentDetailsController {
  constructor(
    private coreService: StudentDetailsCoreService,
    private opsService: StudentDetailsOperationsService
  ) {}

  private getTenantDomain(req: Request): string {
    const customDomain = req.headers['x-tenant-domain'];
    if (typeof customDomain === 'string' && customDomain.trim()) {
      return customDomain.trim();
    }
    return (req as any).tenant?.domain || req.headers.host || 'demo-auto.localhost';
  }

  // =========================================================================
  // 1. OVERVIEW, DEPARTMENT-WISE SUMMARY, FACULTY APP OVERVIEW & FILTER OPTIONS
  // =========================================================================

  @Get('overview')
  @ApiOperation({ summary: 'Student Details Overview (scoped to faculty taught/mentored sections unless granted wider access)' })
  @RequirePermission('student_details.student.view')
  async getOverview(@CurrentUser() user: any) {
    return this.coreService.getOverview(user);
  }

  @Get('departments')
  @ApiOperation({ summary: 'Department-wise Student Details summary cards and counts' })
  @RequirePermission('student_details.student.view')
  async getDepartmentsSummary(@CurrentUser() user: any) {
    return this.coreService.getDepartmentsSummary(user);
  }

  @Get('faculty-app/overview')
  @ApiOperation({ summary: 'Phone-friendly Faculty App Student Details Overview & quick filter metadata' })
  @RequirePermission('student_details.student.view')
  async getFacultyAppOverview(@CurrentUser() user: any) {
    return this.coreService.getFacultyAppOverview(user);
  }

  @Get('filter-options')
  @ApiOperation({ summary: 'Filter dropdown options (departments, programs, sections, subgroups, custom fields)' })
  @RequirePermission('student_details.student.view')
  async getFilterOptions(@CurrentUser() user: any) {
    return this.coreService.getFilterOptions(user);
  }

  // =========================================================================
  // 2. STUDENTS DIRECTORY, IMPORT / EXPORT, PHOTO, UPDATE, LOGINS & MAIL
  // =========================================================================

  @Get('students/import/template')
  @ApiOperation({ summary: 'Download CSV import template for Student Details' })
  @RequirePermission('student_details.student.import')
  async downloadStudentImportTemplate(@Res({ passthrough: true }) res: Response) {
    const csv = this.coreService.getStudentImportTemplate();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="student_details_import_template.csv"');
    return csv;
  }

  @Post('students/import')
  @ApiOperation({ summary: 'Import students via import_job with validation errors and downloadable error CSV' })
  @RequirePermission('student_details.student.import')
  async importStudents(@Body() dto: ImportStudentRowsDto, @CurrentUser() user: any) {
    return this.coreService.importStudents(dto, user);
  }

  @Get('imports/:jobId')
  @ApiOperation({ summary: 'Get status and validation summary of a student_details import_job' })
  @RequirePermission('student_details.student.view')
  async getImportJob(@Param('jobId') jobId: string) {
    return this.coreService.getImportJob(jobId);
  }

  @Get('imports/:jobId/errors')
  @ApiOperation({ summary: 'Download CSV error file for failed rows of a student_details import_job' })
  @RequirePermission('student_details.student.view')
  async downloadImportErrors(@Param('jobId') jobId: string, @Res({ passthrough: true }) res: Response) {
    const csv = await this.coreService.getImportErrorsCsv(jobId);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="student_import_${jobId}_errors.csv"`);
    return csv;
  }

  @Get('students/export')
  @ApiOperation({ summary: 'Export Student Details CSV matching active screen filters' })
  @RequirePermission('student_details.student.export')
  async exportStudents(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.coreService.exportStudents(query, user);
  }

  @Post('students/send-login-details')
  @ApiOperation({ summary: 'Send Student Login Details email with one-time activation link' })
  @RequirePermission('student_details.message.create')
  async sendStudentLoginDetails(
    @Body() dto: SendStudentLoginDto,
    @Req() req: Request,
    @CurrentUser() user: any
  ) {
    return this.coreService.sendStudentLoginDetails(dto, this.getTenantDomain(req), user);
  }

  @Post('students/send-parent-login-details')
  @ApiOperation({ summary: 'Send Parent Login Details email to linked guardians' })
  @RequirePermission('student_details.message.create')
  async sendParentLoginDetails(
    @Body() dto: SendParentLoginDto,
    @Req() req: Request,
    @CurrentUser() user: any
  ) {
    return this.coreService.sendParentLoginDetails(dto, this.getTenantDomain(req), user);
  }

  @Post('students/send-mail')
  @ApiOperation({ summary: 'Send custom email to selected Students and/or Parents' })
  @RequirePermission('student_details.message.create')
  async sendMail(@Body() dto: SendStudentMailDto, @CurrentUser() user: any) {
    return this.coreService.sendMail(dto, user);
  }

  @Get('students')
  @ApiOperation({ summary: 'List students with search, department, program, section, subgroup, status, fee & custom field filters' })
  @RequirePermission('student_details.student.view')
  async listStudents(
    @Query('search') search?: string,
    @Query('department_id') department_id?: string,
    @Query('program_id') program_id?: string,
    @Query('section_id') section_id?: string,
    @Query('subgroup_id') subgroup_id?: string,
    @Query('status') status?: string,
    @Query('category') category?: string,
    @Query('gender') gender?: string,
    @Query('is_login_locked') is_login_locked?: string,
    @Query('custom_field_key') custom_field_key?: string,
    @Query('custom_field_value') custom_field_value?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortDir') sortDir?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @CurrentUser() user?: any
  ) {
    return this.coreService.listStudents(
      {
        search,
        department_id,
        program_id,
        section_id,
        subgroup_id,
        status,
        category,
        gender,
        is_login_locked,
        custom_field_key,
        custom_field_value,
        sortBy,
        sortDir,
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined,
      },
      user
    );
  }

  @Get('students/:id/photo')
  @ApiOperation({ summary: 'Enlarged Student Photo View metadata and portrait preview' })
  @RequirePermission('student_details.student.view')
  async getStudentPhoto(@Param('id') id: string, @CurrentUser() user: any) {
    return this.coreService.getStudentPhoto(id, user);
  }

  @Get('students/:id')
  @ApiOperation({ summary: 'View full Student Profile (personal, enrollments, subgroups, guardians, fee info, assessment results, diary & communication history)' })
  @RequirePermission('student_details.student.view')
  async getStudentProfile(@Param('id') id: string, @CurrentUser() user: any) {
    return this.coreService.getStudentProfile(id, user);
  }

  @Put('students/:id')
  @ApiOperation({ summary: 'Update Student Details' })
  @RequirePermission('student_details.student.update')
  async updateStudentDetails(
    @Param('id') id: string,
    @Body() dto: UpdateStudentDetailsDto,
    @CurrentUser() user: any
  ) {
    return this.coreService.updateStudentDetails(id, dto, user);
  }

  // =========================================================================
  // 3. CUSTOMIZE COLUMNS — GLOBAL & PROGRAM-WISE (user_screen_preference)
  // =========================================================================

  @Get('column-preferences')
  @ApiOperation({ summary: 'Get saved Customize Columns layout (global or program-wise)' })
  @RequirePermission('student_details.student.view')
  async getColumnPreferences(@Query('program_id') program_id?: string, @CurrentUser() user?: any) {
    return this.opsService.getColumnPreferences(program_id, user);
  }

  @Put('column-preferences')
  @ApiOperation({ summary: 'Save Customize Columns layout (global All Students or Program-Wise)' })
  @RequirePermission('student_details.student.view')
  async saveColumnPreferences(@Body() dto: UpsertColumnPreferenceDto, @CurrentUser() user: any) {
    return this.opsService.saveColumnPreferences(dto, user);
  }

  // =========================================================================
  // 4. GUARDIANS CRUD & EXPORT (guardian)
  // =========================================================================

  @Get('guardians/export')
  @ApiOperation({ summary: 'Export guardians CSV matching active filters' })
  @RequirePermission('student_details.guardian.export')
  async exportGuardians(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.opsService.exportGuardians(query, user);
  }

  @Get('guardians')
  @ApiOperation({ summary: 'List student guardians with search, student, section & relation filters' })
  @RequirePermission('student_details.guardian.view')
  async listGuardians(
    @Query('search') search?: string,
    @Query('student_id') student_id?: string,
    @Query('section_id') section_id?: string,
    @Query('relation') relation?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortDir') sortDir?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @CurrentUser() user?: any
  ) {
    return this.opsService.listGuardians(
      {
        search,
        student_id,
        section_id,
        relation,
        sortBy,
        sortDir,
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined,
      },
      user
    );
  }

  @Get('guardians/:id')
  @ApiOperation({ summary: 'Get guardian by ID' })
  @RequirePermission('student_details.guardian.view')
  async getGuardian(@Param('id') id: string, @CurrentUser() user: any) {
    return this.opsService.getGuardian(id, user);
  }

  @Post('guardians')
  @ApiOperation({ summary: 'Create guardian for a student' })
  @RequirePermission('student_details.guardian.create')
  async createGuardian(@Body() dto: CreateGuardianDto, @CurrentUser() user: any) {
    return this.opsService.createGuardian(dto, user);
  }

  @Put('guardians/:id')
  @ApiOperation({ summary: 'Update guardian details' })
  @RequirePermission('student_details.guardian.update')
  async updateGuardian(@Param('id') id: string, @Body() dto: UpdateGuardianDto, @CurrentUser() user: any) {
    return this.opsService.updateGuardian(id, dto, user);
  }

  @Delete('guardians/:id')
  @ApiOperation({ summary: 'Delete guardian record' })
  @RequirePermission('student_details.guardian.delete')
  async deleteGuardian(@Param('id') id: string, @CurrentUser() user: any) {
    return this.opsService.deleteGuardian(id, user);
  }

  // =========================================================================
  // 5. SUBGROUPS / PRACTICAL BATCHES CRUD & EXPORT (student_subgroup)
  // =========================================================================

  @Get('subgroups/export')
  @ApiOperation({ summary: 'Export student subgroups / practical batches CSV' })
  @RequirePermission('student_details.student_subgroup.export')
  async exportSubgroups(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.opsService.exportSubgroups(query, user);
  }

  @Get('subgroups')
  @ApiOperation({ summary: 'List student subgroups and practical batches' })
  @RequirePermission('student_details.student_subgroup.view')
  async listSubgroups(
    @Query('search') search?: string,
    @Query('section_id') section_id?: string,
    @Query('department_id') department_id?: string,
    @Query('program_id') program_id?: string,
    @Query('kind') kind?: string,
    @Query('is_active') is_active?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortDir') sortDir?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @CurrentUser() user?: any
  ) {
    return this.opsService.listSubgroups(
      {
        search,
        section_id,
        department_id,
        program_id,
        kind,
        is_active,
        sortBy,
        sortDir,
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined,
      },
      user
    );
  }

  @Get('subgroups/:id')
  @ApiOperation({ summary: 'Get subgroup / practical batch details including member students' })
  @RequirePermission('student_details.student_subgroup.view')
  async getSubgroup(@Param('id') id: string, @CurrentUser() user: any) {
    return this.opsService.getSubgroup(id, user);
  }

  @Post('subgroups')
  @ApiOperation({ summary: 'Add Subgroup / Practical Batch' })
  @RequirePermission('student_details.student_subgroup.create')
  async createSubgroup(@Body() dto: CreateSubgroupDto, @CurrentUser() user: any) {
    return this.opsService.createSubgroup(dto, user);
  }

  @Put('subgroups/:id')
  @ApiOperation({ summary: 'Update Subgroup / Practical Batch and member assignments' })
  @RequirePermission('student_details.student_subgroup.update')
  async updateSubgroup(@Param('id') id: string, @Body() dto: UpdateSubgroupDto, @CurrentUser() user: any) {
    return this.opsService.updateSubgroup(id, dto, user);
  }

  @Post('subgroups/:id/toggle-active')
  @ApiOperation({ summary: 'Mark Subgroup as Active or Inactive' })
  @RequirePermission('student_details.student_subgroup.update')
  async toggleSubgroupActive(
    @Param('id') id: string,
    @Body() dto: ToggleSubgroupActiveDto,
    @CurrentUser() user: any
  ) {
    return this.opsService.toggleSubgroupActive(id, dto, user);
  }

  @Delete('subgroups/:id')
  @ApiOperation({ summary: 'Delete Subgroup' })
  @RequirePermission('student_details.student_subgroup.delete')
  async deleteSubgroup(@Param('id') id: string, @CurrentUser() user: any) {
    return this.opsService.deleteSubgroup(id, user);
  }

  // =========================================================================
  // 6. SUBGROUP MEMBERS CRUD & EXPORT (student_subgroup_member)
  // =========================================================================

  @Get('subgroup-members/export')
  @ApiOperation({ summary: 'Export subgroup member assignments CSV' })
  @RequirePermission('student_details.student_subgroup_member.export')
  async exportSubgroupMembers(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.opsService.exportSubgroupMembers(query, user);
  }

  @Get('subgroup-members')
  @ApiOperation({ summary: 'List subgroup member assignments' })
  @RequirePermission('student_details.student_subgroup_member.view')
  async listSubgroupMembers(
    @Query('search') search?: string,
    @Query('subgroup_id') subgroup_id?: string,
    @Query('section_id') section_id?: string,
    @Query('student_id') student_id?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortDir') sortDir?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @CurrentUser() user?: any
  ) {
    return this.opsService.listSubgroupMembers(
      {
        search,
        subgroup_id,
        section_id,
        student_id,
        sortBy,
        sortDir,
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined,
      },
      user
    );
  }

  @Get('subgroup-members/:subgroupId/:studentId')
  @ApiOperation({ summary: 'Get single subgroup member assignment' })
  @RequirePermission('student_details.student_subgroup_member.view')
  async getSubgroupMember(
    @Param('subgroupId') subgroupId: string,
    @Param('studentId') studentId: string,
    @CurrentUser() user: any
  ) {
    return this.opsService.getSubgroupMember(subgroupId, studentId, user);
  }

  @Post('subgroup-members')
  @ApiOperation({ summary: 'Assign one or multiple students to a subgroup' })
  @RequirePermission('student_details.student_subgroup_member.create')
  async assignSubgroupMembers(@Body() dto: AssignSubgroupMembersDto, @CurrentUser() user: any) {
    return this.opsService.assignSubgroupMembers(dto, user);
  }

  @Put('subgroup-members/:subgroupId/:studentId')
  @ApiOperation({ summary: 'Move a student from one subgroup to another' })
  @RequirePermission('student_details.student_subgroup_member.update')
  async updateSubgroupMember(
    @Param('subgroupId') subgroupId: string,
    @Param('studentId') studentId: string,
    @Body() dto: UpdateSubgroupMemberDto,
    @CurrentUser() user: any
  ) {
    return this.opsService.updateSubgroupMember(subgroupId, studentId, dto, user);
  }

  @Delete('subgroup-members/:subgroupId/:studentId')
  @ApiOperation({ summary: 'Remove student from subgroup' })
  @RequirePermission('student_details.student_subgroup_member.delete')
  async removeSubgroupMember(
    @Param('subgroupId') subgroupId: string,
    @Param('studentId') studentId: string,
    @CurrentUser() user: any
  ) {
    return this.opsService.removeSubgroupMember(subgroupId, studentId, user);
  }

  // =========================================================================
  // 7. STUDENT DIARY ENTRIES CRUD, EXPORT & ACKNOWLEDGEMENT (student_diary_entry)
  // =========================================================================

  @Get('diary-entries/export')
  @ApiOperation({ summary: 'Export student diary entries CSV' })
  @RequirePermission('student_details.student_diary_entry.export')
  async exportDiaryEntries(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.opsService.exportDiaryEntries(query, user);
  }

  @Get('diary-entries')
  @ApiOperation({ summary: 'List student diary entries (visible to faculty, target students, and parents)' })
  @RequirePermission('student_details.student_diary_entry.view')
  async listDiaryEntries(
    @Query('search') search?: string,
    @Query('student_id') student_id?: string,
    @Query('section_id') section_id?: string,
    @Query('kind') kind?: string,
    @Query('acknowledged') acknowledged?: string,
    @Query('from_date') from_date?: string,
    @Query('to_date') to_date?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortDir') sortDir?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @CurrentUser() user?: any
  ) {
    return this.opsService.listDiaryEntries(
      {
        search,
        student_id,
        section_id,
        kind,
        acknowledged,
        from_date,
        to_date,
        sortBy,
        sortDir,
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined,
      },
      user
    );
  }

  @Get('diary-entries/:id')
  @ApiOperation({ summary: 'Get student diary entry by ID' })
  @RequirePermission('student_details.student_diary_entry.view')
  async getDiaryEntry(@Param('id') id: string, @CurrentUser() user: any) {
    return this.opsService.getDiaryEntry(id, user);
  }

  @Post('diary-entries')
  @ApiOperation({ summary: 'Create student diary entry for academic or daily communication' })
  @RequirePermission('student_details.student_diary_entry.create')
  async createDiaryEntry(@Body() dto: CreateDiaryEntryDto, @CurrentUser() user: any) {
    return this.opsService.createDiaryEntry(dto, user);
  }

  @Put('diary-entries/:id')
  @ApiOperation({ summary: 'Update student diary entry' })
  @RequirePermission('student_details.student_diary_entry.update')
  async updateDiaryEntry(@Param('id') id: string, @Body() dto: UpdateDiaryEntryDto, @CurrentUser() user: any) {
    return this.opsService.updateDiaryEntry(id, dto, user);
  }

  @Post('diary-entries/:id/acknowledge')
  @ApiOperation({ summary: 'Acknowledge student diary entry (student or parent/guardian)' })
  @RequirePermission('student_details.student_diary_entry.view')
  async acknowledgeDiaryEntry(@Param('id') id: string, @CurrentUser() user: any) {
    return this.opsService.acknowledgeDiaryEntry(id, user);
  }

  @Delete('diary-entries/:id')
  @ApiOperation({ summary: 'Delete student diary entry' })
  @RequirePermission('student_details.student_diary_entry.delete')
  async deleteDiaryEntry(@Param('id') id: string, @CurrentUser() user: any) {
    return this.opsService.deleteDiaryEntry(id, user);
  }

  // =========================================================================
  // 8. STUDENT ENROLLMENTS CRUD & EXPORT (student_enrollment)
  // =========================================================================

  @Get('enrollments/export')
  @ApiOperation({ summary: 'Export student enrollments CSV' })
  @RequirePermission('student_details.student_enrollment.export')
  async exportEnrollments(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.opsService.exportEnrollments(query, user);
  }

  @Get('enrollments')
  @ApiOperation({ summary: 'List student section enrollments' })
  @RequirePermission('student_details.student_enrollment.view')
  async listEnrollments(
    @Query('search') search?: string,
    @Query('student_id') student_id?: string,
    @Query('section_id') section_id?: string,
    @Query('department_id') department_id?: string,
    @Query('program_id') program_id?: string,
    @Query('status') status?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortDir') sortDir?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @CurrentUser() user?: any
  ) {
    return this.opsService.listEnrollments(
      {
        search,
        student_id,
        section_id,
        department_id,
        program_id,
        status,
        sortBy,
        sortDir,
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined,
      },
      user
    );
  }

  @Get('enrollments/:id')
  @ApiOperation({ summary: 'Get student enrollment by ID' })
  @RequirePermission('student_details.student_enrollment.view')
  async getEnrollment(@Param('id') id: string, @CurrentUser() user: any) {
    return this.opsService.getEnrollment(id, user);
  }

  @Post('enrollments')
  @ApiOperation({ summary: 'Enroll student in a section' })
  @RequirePermission('student_details.student_enrollment.create')
  async createEnrollment(@Body() dto: CreateStudentEnrollmentDto, @CurrentUser() user: any) {
    return this.opsService.createEnrollment(dto, user);
  }

  @Put('enrollments/:id')
  @ApiOperation({ summary: 'Update student section enrollment or roll number' })
  @RequirePermission('student_details.student_enrollment.update')
  async updateEnrollment(
    @Param('id') id: string,
    @Body() dto: UpdateStudentEnrollmentDto,
    @CurrentUser() user: any
  ) {
    return this.opsService.updateEnrollment(id, dto, user);
  }

  @Delete('enrollments/:id')
  @ApiOperation({ summary: 'Delete student enrollment' })
  @RequirePermission('student_details.student_enrollment.delete')
  async deleteEnrollment(@Param('id') id: string, @CurrentUser() user: any) {
    return this.opsService.deleteEnrollment(id, user);
  }

  // =========================================================================
  // 9. COMMUNICATION HISTORY & ADMIN BULK PRINT (message)
  // =========================================================================

  @Get('communications/export')
  @ApiOperation({ summary: 'Export Email & Communication History CSV' })
  @RequirePermission('student_details.message.export')
  async exportCommunications(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.opsService.exportCommunications(query, user);
  }

  @Post('communications/bulk-print')
  @ApiOperation({ summary: 'Admin Web: Bulk Print Option for Email Communication History via editable document_template' })
  @RequirePermission('student_details.message.export')
  async bulkPrintCommunications(@Body() dto: BulkPrintCommunicationsDto, @CurrentUser() user: any) {
    return this.opsService.bulkPrintCommunications(dto, user);
  }

  @Get('communications')
  @ApiOperation({ summary: 'List student & parent Email Communication History' })
  @RequirePermission('student_details.message.view')
  async listCommunications(
    @Query('search') search?: string,
    @Query('channel') channel?: string,
    @Query('status') status?: string,
    @Query('recipient_kind') recipient_kind?: string,
    @Query('department_id') department_id?: string,
    @Query('section_id') section_id?: string,
    @Query('student_id') student_id?: string,
    @Query('from_date') from_date?: string,
    @Query('to_date') to_date?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortDir') sortDir?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @CurrentUser() user?: any
  ) {
    return this.opsService.listCommunications(
      {
        search,
        channel,
        status,
        recipient_kind,
        department_id,
        section_id,
        student_id,
        from_date,
        to_date,
        sortBy,
        sortDir,
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined,
      },
      user
    );
  }

  // =========================================================================
  // 10. REPORTS GENERATION (PROFILE REPORT & PROGRESS REPORT)
  // =========================================================================

  @Post('reports/profile')
  @ApiOperation({ summary: 'Generate Student Profile Report PDF using editable document_template and report parameters' })
  @RequirePermission('student_details.student.export')
  async generateProfileReport(@Body() dto: GenerateStudentReportDto, @CurrentUser() user: any) {
    return this.opsService.generateProfileReport(dto, user);
  }

  @Post('reports/progress')
  @ApiOperation({ summary: 'Generate Student Academic Progress Report PDF using editable document_template' })
  @RequirePermission('student_details.student.export')
  async generateProgressReport(@Body() dto: GenerateProgressReportDto, @CurrentUser() user: any) {
    return this.opsService.generateProgressReport(dto, user);
  }

  // =========================================================================
  // 11. SETTINGS: TEMPLATES, REPORT PARAMETERS, CUSTOM FIELDS & ACCESS CONTROL
  // =========================================================================

  @Get('templates')
  @ApiOperation({ summary: 'List document templates and report parameter configurations for Student Details' })
  @RequirePermission('student_details.student.view')
  async listTemplates(@Query('kind') kind?: string) {
    return this.opsService.listTemplates(kind);
  }

  @Get('templates/:id')
  @ApiOperation({ summary: 'Get document template by ID' })
  @RequirePermission('student_details.student.view')
  async getTemplate(@Param('id') id: string) {
    return this.opsService.getTemplate(id);
  }

  @Post('templates')
  @ApiOperation({ summary: 'Add Template with Profile Details Report Parameter Enhancement configuration' })
  @RequirePermission('student_details.settings.configure')
  async createTemplate(@Body() dto: CreateStudentTemplateDto, @CurrentUser() user: any) {
    return this.opsService.createTemplate(dto, user?.userId);
  }

  @Put('templates/:id')
  @ApiOperation({ summary: 'Edit Template and Profile Report Parameters' })
  @RequirePermission('student_details.settings.configure')
  async updateTemplate(@Param('id') id: string, @Body() dto: UpdateStudentTemplateDto) {
    return this.opsService.updateTemplate(id, dto);
  }

  @Delete('templates/:id')
  @ApiOperation({ summary: 'Delete Template' })
  @RequirePermission('student_details.settings.configure')
  async deleteTemplate(@Param('id') id: string) {
    return this.opsService.deleteTemplate(id);
  }

  @Get('custom-fields')
  @ApiOperation({ summary: 'List custom field definitions for students' })
  @RequirePermission('student_details.student.view')
  async listCustomFields() {
    return this.opsService.listCustomFields();
  }

  @Post('custom-fields')
  @ApiOperation({ summary: 'Create student custom field definition' })
  @RequirePermission('student_details.settings.configure')
  async createCustomField(@Body() dto: CreateStudentCustomFieldDto) {
    return this.opsService.createCustomField(dto);
  }

  @Put('custom-fields/:id')
  @ApiOperation({ summary: 'Update student custom field definition' })
  @RequirePermission('student_details.settings.configure')
  async updateCustomField(@Param('id') id: string, @Body() dto: UpdateStudentCustomFieldDto) {
    return this.opsService.updateCustomField(id, dto);
  }

  @Delete('custom-fields/:id')
  @ApiOperation({ summary: 'Delete student custom field definition' })
  @RequirePermission('student_details.settings.configure')
  async deleteCustomField(@Param('id') id: string) {
    return this.opsService.deleteCustomField(id);
  }

  @Get('access-control')
  @ApiOperation({ summary: 'Get Student Details Access Control policy and wider faculty access grants' })
  @RequirePermission('student_details.settings.configure')
  async getAccessControl() {
    return this.opsService.getAccessControl();
  }

  @Put('access-control/policy')
  @ApiOperation({ summary: 'Update Student Details Access Control & Faculty Compliance settings' })
  @RequirePermission('student_details.settings.configure')
  async updateAccessPolicy(@Body() dto: UpdateStudentDetailsPolicyDto, @CurrentUser() user: any) {
    return this.opsService.updateAccessPolicy(dto, user?.userId);
  }

  @Post('access-control/grants')
  @ApiOperation({ summary: 'Grant wider section/department/institution Student Details access via access_grant' })
  @RequirePermission('student_details.settings.configure')
  async createAccessGrant(@Body() dto: CreateStudentDetailsAccessGrantDto, @CurrentUser() user: any) {
    return this.opsService.createAccessGrant(dto, user?.userId);
  }

  @Delete('access-control/grants/:id')
  @ApiOperation({ summary: 'Revoke Student Details wider access_grant' })
  @RequirePermission('student_details.settings.configure')
  async deleteAccessGrant(@Param('id') id: string) {
    return this.opsService.deleteAccessGrant(id);
  }
}
