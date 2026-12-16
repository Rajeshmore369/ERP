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
  Headers,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { RequireModule } from '../common/decorators/require-module.decorator.js';
import { RequirePermission } from '../common/decorators/require-permission.decorator.js';
import { Public } from '../common/decorators/public-route.decorator.js';
import { AdmissionsCoreService } from './admissions-core.service.js';
import { AdmissionsFormsService } from './admissions-forms.service.js';
import { AdmissionsOperationsService } from './admissions-operations.service.js';
import {
  RegisterStudentDto,
  UpdateRegisteredStudentDto,
  CancelAdmissionDto,
  ToggleStudentAccessLockDto,
  ImportStudentsCsvDto,
  CreateAdmissionCustomFieldDto,
  ReorderCustomFieldsDto,
  CreateGuardianDto,
  UpdateGuardianDto,
  CreateParentGroupProgramDto,
  UpdateParentGroupProgramDto,
  CreateBatchDto,
  UpdateBatchDto,
  CreateSemesterGroupDto,
  ToggleGroupActiveDto,
  CreateSubgroupDto,
  UpdateSubgroupDto,
  AssignSubgroupStudentsDto,
  BulkGroupStudentsActionDto,
  BulkPrnUpdateDto,
  CreateIntakeCapacityDto,
  UpdateIntakeCapacityDto,
  CreateFormCategoryDto,
  UpdateFormCategoryDto,
  CreateAdmissionFormDto,
  UpdateAdmissionFormDto,
  BulkToggleFormFieldsDto,
  CreateFormStatusDefDto,
  UpdateFormStatusDefDto,
  SendPublicOtpDto,
  VerifyPublicOtpDto,
  SubmitPublicFormDto,
  VerifyRazorpayPaymentDto,
  CreateFormResponseDto,
  UpdateFormResponseDto,
  RegisterResponseAsStudentDto,
  SendResponseMailDto,
  CreateMeritListDto,
  UpdateMeritListDto,
  AddMeritListEntryDto,
  UpdateMeritListEntryDto,
  CreateFormAssignmentDto,
  UploadStudentPhotoDto,
  CreateProfileTemplateDto,
  UpdateProfileTemplateDto,
  AssignProfileTemplateDto,
  CreateProfileChangeRequestDto,
  ReviewProfileChangeRequestDto,
  CreatePersonDocumentDto,
  VerifyPersonDocumentDto,
  UpsertAdmissionLookupDto,
  UpsertAdmissionSeriesDto,
  UpsertAdmissionDocumentTemplateDto,
  UpsertAdmissionMessageTemplateDto,
  UpdateAdmissionsSettingsDto,
  CreateAdmissionApiKeyDto,
  CreateAdmissionAllowedOriginDto,
  ExternalAdmissionLeadDto,
} from './dto/admissions.dto.js';

@ApiTags('Admissions')
@ApiBearerAuth()
@RequireModule('admissions')
@Controller('admissions')
export class AdmissionsController {
  constructor(
    private coreService: AdmissionsCoreService,
    private formsService: AdmissionsFormsService,
    private opsService: AdmissionsOperationsService
  ) {}

  private ensureTenant(req: Request): void {
    if (!(req as any).tenant?.institutionId) {
      throw new HttpException(
        { title: 'Tenant Required', code: 'TENANT_REQUIRED', message: 'Valid college hostname is required' },
        HttpStatus.BAD_REQUEST
      );
    }
  }

  private getHost(req: Request): string {
    const xDomain = req.headers['x-tenant-domain'];
    if (typeof xDomain === 'string' && xDomain.trim()) return xDomain.trim();
    return req.headers.host || 'demo-auto.localhost';
  }

  // =========================================================================
  // 1. DASHBOARD & FILTER OPTIONS
  // =========================================================================

  @Get('dashboard')
  @ApiOperation({ summary: 'Admissions Dashboard KPIs, Programme Intake Fill & Funnel' })
  @RequirePermission('admissions.student.view')
  async getDashboard() {
    return this.coreService.getDashboard();
  }

  @Get('filter-options')
  @ApiOperation({ summary: 'Master dropdown options for Admissions screens and reports' })
  @RequirePermission('admissions.student.view')
  async getFilterOptions() {
    return this.coreService.getFilterOptions();
  }

  // =========================================================================
  // 2. REGISTERED STUDENTS, CUSTOM FIELDS, IMPORT / EXPORT & GUARDIANS
  // =========================================================================

  @Get('students/import/template')
  @ApiOperation({ summary: 'Download CSV / Excel-compatible student registration import template' })
  @RequirePermission('admissions.student.import')
  async downloadStudentImportTemplate(@Res({ passthrough: true }) res: Response) {
    const csv = this.coreService.getStudentImportTemplate();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="admissions_student_import_template.csv"');
    return csv;
  }

  @Get('students/import/prerequisites')
  @ApiOperation({ summary: 'Prerequisite City, State, Blood Group & Field Length reference for CSV/Excel import' })
  @RequirePermission('admissions.student.view')
  async getImportPrerequisites() {
    return this.coreService.getImportPrerequisites();
  }

  @Post('students/import')
  @ApiOperation({ summary: 'Bulk register or bulk update students from CSV / Excel TSV' })
  @RequirePermission('admissions.student.import')
  async importStudents(@Body() dto: ImportStudentsCsvDto, @CurrentUser() user: any) {
    return this.coreService.importStudents(dto, user);
  }

  @Get('imports')
  @ApiOperation({ summary: 'List Admissions bulk import jobs' })
  @RequirePermission('admissions.student.view')
  async listImportJobs() {
    return this.coreService.listImportJobs();
  }

  @Get('imports/:jobId')
  @ApiOperation({ summary: 'Get Admissions import job summary' })
  @RequirePermission('admissions.student.view')
  async getImportJob(@Param('jobId') jobId: string) {
    return this.coreService.getImportJob(jobId);
  }

  @Get('imports/:jobId/errors')
  @ApiOperation({ summary: 'Download CSV error file for failed rows of an Admissions import job' })
  @RequirePermission('admissions.student.view')
  async downloadImportErrors(@Param('jobId') jobId: string, @Res({ passthrough: true }) res: Response) {
    const csv = await this.coreService.getImportErrorsCsv(jobId);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="admissions_import_${jobId}_errors.csv"`);
    return csv;
  }

  @Get('students/export')
  @ApiOperation({ summary: 'Export Registered Students matching on-screen filters' })
  @RequirePermission('admissions.student.export')
  async exportStudents(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.coreService.exportStudents(query, user);
  }

  @Get('students/custom-fields')
  @ApiOperation({ summary: 'List customizable registration form fields' })
  @RequirePermission('admissions.student.view')
  async listCustomFields() {
    return this.coreService.listCustomFields();
  }

  @Post('students/custom-fields')
  @ApiOperation({ summary: 'Add custom field to Student Registration Form' })
  @RequirePermission('admissions.settings.configure')
  async createCustomField(@Body() dto: CreateAdmissionCustomFieldDto) {
    return this.coreService.createCustomField(dto);
  }

  @Put('students/custom-fields/reorder')
  @ApiOperation({ summary: 'Drag and drop reorder Student Registration Form custom fields' })
  @RequirePermission('admissions.settings.configure')
  async reorderCustomFields(@Body() dto: ReorderCustomFieldsDto) {
    return this.coreService.reorderCustomFields(dto);
  }

  @Put('students/custom-fields/:id')
  @ApiOperation({ summary: 'Update Student Registration Form custom field' })
  @RequirePermission('admissions.settings.configure')
  async updateCustomField(@Param('id') id: string, @Body() dto: Partial<CreateAdmissionCustomFieldDto>) {
    return this.coreService.updateCustomField(id, dto);
  }

  @Delete('students/custom-fields/:id')
  @ApiOperation({ summary: 'Delete Student Registration Form custom field' })
  @RequirePermission('admissions.settings.configure')
  async deleteCustomField(@Param('id') id: string) {
    return this.coreService.deleteCustomField(id);
  }

  @Get('students')
  @ApiOperation({ summary: 'List Registered Students with multi-identifier search & filters' })
  @RequirePermission('admissions.student.view')
  async listStudents(@Query() query: Record<string, any>) {
    return this.coreService.listStudents({
      ...query,
      page: query.page ? Number(query.page) : undefined,
      limit: query.limit ? Number(query.limit) : undefined,
    });
  }

  @Get('students/:id')
  @ApiOperation({ summary: 'Get Registered Student details & overall admission history' })
  @RequirePermission('admissions.student.view')
  async getStudent(@Param('id') id: string) {
    return this.coreService.getStudent(id);
  }

  @Post('students')
  @ApiOperation({ summary: 'Register New Student (allocates number_series & validates year-wise intake)' })
  @RequirePermission('admissions.student.create')
  async registerStudent(@Body() dto: RegisterStudentDto, @CurrentUser() user: any) {
    return this.coreService.registerStudent(dto, user);
  }

  @Put('students/:id')
  @ApiOperation({ summary: 'Update Registered Student record' })
  @RequirePermission('admissions.student.update')
  async updateStudent(@Param('id') id: string, @Body() dto: UpdateRegisteredStudentDto, @CurrentUser() user: any) {
    return this.coreService.updateStudent(id, dto, user);
  }

  @Post('students/:id/cancel-admission')
  @ApiOperation({ summary: 'Cancel student admission, record status history & conditionally re-sequence roll numbers' })
  @RequirePermission('admissions.student.update')
  async cancelAdmission(@Param('id') id: string, @Body() dto: CancelAdmissionDto, @CurrentUser() user: any) {
    return this.coreService.cancelAdmission(id, dto, user);
  }

  @Post('students/:id/lock-access')
  @ApiOperation({ summary: 'Lock or unlock student access with mandatory remarks' })
  @RequirePermission('admissions.student.update')
  async toggleStudentAccessLock(
    @Param('id') id: string,
    @Body() dto: ToggleStudentAccessLockDto,
    @CurrentUser() user: any
  ) {
    return this.coreService.toggleStudentAccessLock(id, dto, user);
  }

  @Post('students/:id/photo')
  @ApiOperation({ summary: 'Upload student profile photo (upload, webcam, or bulk URL)' })
  @RequirePermission('admissions.student.update')
  async uploadStudentPhoto(@Param('id') id: string, @Body() dto: UploadStudentPhotoDto, @CurrentUser() user: any) {
    return this.formsService.uploadStudentProfilePhoto(id, dto, user);
  }

  // Guardians
  @Get('guardians/export')
  @ApiOperation({ summary: 'Export Guardians CSV' })
  @RequirePermission('admissions.guardian.export')
  async exportGuardians(@Query('search') search?: string, @CurrentUser() user?: any) {
    return this.coreService.exportGuardians(search, user);
  }

  @Get('guardians')
  @ApiOperation({ summary: 'List Guardians' })
  @RequirePermission('admissions.guardian.view')
  async listGuardians(
    @Query('search') search?: string,
    @Query('student_id') student_id?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string
  ) {
    return this.coreService.listGuardians({
      search,
      student_id,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('guardians/:id')
  @ApiOperation({ summary: 'Get Guardian record' })
  @RequirePermission('admissions.guardian.view')
  async getGuardian(@Param('id') id: string) {
    return this.coreService.getGuardian(id);
  }

  @Post('guardians')
  @ApiOperation({ summary: 'Add Guardian to student' })
  @RequirePermission('admissions.guardian.create')
  async createGuardian(@Body() dto: CreateGuardianDto) {
    return this.coreService.createGuardian(dto);
  }

  @Put('guardians/:id')
  @ApiOperation({ summary: 'Update Guardian record' })
  @RequirePermission('admissions.guardian.update')
  async updateGuardian(@Param('id') id: string, @Body() dto: UpdateGuardianDto) {
    return this.coreService.updateGuardian(id, dto);
  }

  @Delete('guardians/:id')
  @ApiOperation({ summary: 'Delete Guardian record' })
  @RequirePermission('admissions.guardian.delete')
  async deleteGuardian(@Param('id') id: string) {
    return this.coreService.deleteGuardian(id);
  }

  // =========================================================================
  // 3. GROUPS, BATCHES, SEMESTERS, SUBGROUPS & STATUS HISTORY
  // =========================================================================

  @Get('groups')
  @ApiOperation({ summary: 'Overview of Parent Groups, Batches & Semester Groups' })
  @RequirePermission('admissions.student_subgroup.view')
  async listGroupsOverview(@Query() query: Record<string, any>) {
    return this.coreService.listGroupsOverview(query);
  }

  @Post('groups/parent-groups')
  @ApiOperation({ summary: 'Add Parent Group (Programme)' })
  @RequirePermission('admissions.settings.configure')
  async createParentGroup(@Body() dto: CreateParentGroupProgramDto) {
    return this.coreService.createParentGroup(dto);
  }

  @Put('groups/parent-groups/:id')
  @ApiOperation({ summary: 'Update Parent Group (Programme)' })
  @RequirePermission('admissions.settings.configure')
  async updateParentGroup(@Param('id') id: string, @Body() dto: UpdateParentGroupProgramDto) {
    return this.coreService.updateParentGroup(id, dto);
  }

  @Delete('groups/parent-groups/:id')
  @ApiOperation({ summary: 'Delete or deactivate Parent Group' })
  @RequirePermission('admissions.settings.configure')
  async deleteParentGroup(@Param('id') id: string) {
    return this.coreService.deleteParentGroup(id);
  }

  @Post('groups/batches')
  @ApiOperation({ summary: 'Add Batch' })
  @RequirePermission('admissions.settings.configure')
  async createBatch(@Body() dto: CreateBatchDto) {
    return this.coreService.createBatch(dto);
  }

  @Put('groups/batches/:id')
  @ApiOperation({ summary: 'Edit Batch or toggle active status' })
  @RequirePermission('admissions.settings.configure')
  async updateBatch(@Param('id') id: string, @Body() dto: UpdateBatchDto) {
    return this.coreService.updateBatch(id, dto);
  }

  @Delete('groups/batches/:id')
  @ApiOperation({ summary: 'Delete or deactivate Batch' })
  @RequirePermission('admissions.settings.configure')
  async deleteBatch(@Param('id') id: string) {
    return this.coreService.deleteBatch(id);
  }

  @Post('groups/semesters')
  @ApiOperation({ summary: 'Add Semester / Division Group' })
  @RequirePermission('admissions.settings.configure')
  async createSemesterGroup(@Body() dto: CreateSemesterGroupDto) {
    return this.coreService.createSemesterGroup(dto);
  }

  @Put('groups/semesters/:id/active')
  @ApiOperation({ summary: 'Mark Semester Group as Active or Inactive' })
  @RequirePermission('admissions.settings.configure')
  async toggleSemesterGroupActive(@Param('id') id: string, @Body() dto: ToggleGroupActiveDto) {
    return this.coreService.toggleSemesterGroupActive(id, dto);
  }

  @Post('groups/remove-students')
  @ApiOperation({ summary: 'Remove selected students from group (blocks if fee structure is assigned)' })
  @RequirePermission('admissions.student.update')
  async removeStudentsFromGroup(@Body() dto: BulkGroupStudentsActionDto) {
    return this.coreService.removeStudentsFromGroup(dto);
  }

  @Post('groups/send-student-credentials')
  @ApiOperation({ summary: 'Send Student Login Details & generate downloadable password CSV' })
  @RequirePermission('admissions.student.update')
  async sendStudentCredentials(@Body() dto: BulkGroupStudentsActionDto) {
    return this.coreService.sendCredentialsAndRecordMessages(dto, 'student');
  }

  @Post('groups/send-parent-credentials')
  @ApiOperation({ summary: 'Send Parent Login Details & generate downloadable password CSV' })
  @RequirePermission('admissions.student.update')
  async sendParentCredentials(@Body() dto: BulkGroupStudentsActionDto) {
    return this.coreService.sendCredentialsAndRecordMessages(dto, 'parent');
  }

  @Post('groups/update-student-type')
  @ApiOperation({ summary: 'Update Student Type (including multi-year enhancement)' })
  @RequirePermission('admissions.student.update')
  async bulkUpdateStudentType(@Body() dto: BulkGroupStudentsActionDto, @CurrentUser() user: any) {
    return this.coreService.bulkUpdateStudentType(dto, user);
  }

  @Post('groups/transfer-or-promote')
  @ApiOperation({ summary: 'Update current group/semester or transfer across programmes/institutes' })
  @RequirePermission('admissions.student.update')
  async bulkTransferOrChangeGroup(@Body() dto: BulkGroupStudentsActionDto, @CurrentUser() user: any) {
    return this.coreService.bulkTransferOrChangeGroup(dto, user);
  }

  @Post('groups/update-prn')
  @ApiOperation({ summary: 'Bulk PRN / University Number update via Groups' })
  @RequirePermission('admissions.student.update')
  async bulkUpdatePrn(@Body() dto: BulkPrnUpdateDto) {
    return this.coreService.bulkUpdatePrn(dto);
  }

  @Post('groups/migrate-alumni')
  @ApiOperation({ summary: 'Migrate selected group students to Alumni module' })
  @RequirePermission('admissions.student.update')
  async migrateToAlumni(@Body() dto: BulkGroupStudentsActionDto, @CurrentUser() user: any) {
    return this.coreService.migrateToAlumni(dto, user);
  }

  // Subgroups & Members
  @Get('subgroups/export')
  @ApiOperation({ summary: 'Export Student Subgroups CSV' })
  @RequirePermission('admissions.student_subgroup.export')
  async exportSubgroups(@Query('section_id') section_id?: string, @CurrentUser() user?: any) {
    return this.coreService.exportSubgroups(section_id, user);
  }

  @Get('subgroups')
  @ApiOperation({ summary: 'List Student Subgroups' })
  @RequirePermission('admissions.student_subgroup.view')
  async listSubgroups(@Query('section_id') section_id?: string, @Query('search') search?: string) {
    return this.coreService.listSubgroups({ section_id, search });
  }

  @Get('subgroups/:id')
  @ApiOperation({ summary: 'Get Subgroup & assigned student list' })
  @RequirePermission('admissions.student_subgroup.view')
  async getSubgroup(@Param('id') id: string) {
    return this.coreService.getSubgroup(id);
  }

  @Post('subgroups')
  @ApiOperation({ summary: 'Add Subgroup' })
  @RequirePermission('admissions.student_subgroup.create')
  async createSubgroup(@Body() dto: CreateSubgroupDto) {
    return this.coreService.createSubgroup(dto);
  }

  @Put('subgroups/:id')
  @ApiOperation({ summary: 'Edit Subgroup' })
  @RequirePermission('admissions.student_subgroup.update')
  async updateSubgroup(@Param('id') id: string, @Body() dto: UpdateSubgroupDto) {
    return this.coreService.updateSubgroup(id, dto);
  }

  @Delete('subgroups/:id')
  @ApiOperation({ summary: 'Delete Subgroup' })
  @RequirePermission('admissions.student_subgroup.delete')
  async deleteSubgroup(@Param('id') id: string) {
    return this.coreService.deleteSubgroup(id);
  }

  @Post('subgroups/:id/members')
  @ApiOperation({ summary: 'Assign students to Subgroup' })
  @RequirePermission('admissions.student_subgroup_member.create')
  async assignSubgroupMembers(@Param('id') id: string, @Body() dto: AssignSubgroupStudentsDto) {
    return this.coreService.assignSubgroupMembers(id, dto);
  }

  @Delete('subgroups/:id/members/:studentId')
  @ApiOperation({ summary: 'Remove student from Subgroup' })
  @RequirePermission('admissions.student_subgroup_member.delete')
  async removeSubgroupMember(@Param('id') id: string, @Param('studentId') studentId: string) {
    return this.coreService.removeSubgroupMember(id, studentId);
  }

  @Get('status-history/export')
  @ApiOperation({ summary: 'Export Student Status History CSV' })
  @RequirePermission('admissions.student_status_history.export')
  async exportStatusHistory(@Query('student_id') student_id?: string, @CurrentUser() user?: any) {
    return this.coreService.exportStatusHistory(student_id, user);
  }

  @Get('status-history')
  @ApiOperation({ summary: 'List Student Status History' })
  @RequirePermission('admissions.student_status_history.view')
  async listStatusHistory(
    @Query('student_id') student_id?: string,
    @Query('change_kind') change_kind?: string
  ) {
    return this.coreService.listStatusHistory({ student_id, change_kind });
  }

  // =========================================================================
  // 4. YEAR-WISE INTAKE (intake_capacity)
  // =========================================================================

  @Get('intake/export')
  @ApiOperation({ summary: 'Export Year-wise Intake Capacity CSV' })
  @RequirePermission('admissions.intake_capacity.export')
  async exportIntakeCapacities(@Query('academic_year_id') academic_year_id?: string, @CurrentUser() user?: any) {
    return this.coreService.exportIntakeCapacities(academic_year_id, user);
  }

  @Get('intake')
  @ApiOperation({ summary: 'List Year-wise Intake capacities with live admitted & remaining seat counts' })
  @RequirePermission('admissions.intake_capacity.view')
  async listIntakeCapacities(
    @Query('academic_year_id') academic_year_id?: string,
    @Query('program_id') program_id?: string
  ) {
    return this.coreService.listIntakeCapacities({ academic_year_id, program_id });
  }

  @Get('intake/:id')
  @ApiOperation({ summary: 'Get Year-wise Intake record' })
  @RequirePermission('admissions.intake_capacity.view')
  async getIntakeCapacity(@Param('id') id: string) {
    return this.coreService.getIntakeCapacity(id);
  }

  @Post('intake')
  @ApiOperation({ summary: 'Add Year-wise Intake capacity' })
  @RequirePermission('admissions.intake_capacity.create')
  async createIntakeCapacity(@Body() dto: CreateIntakeCapacityDto) {
    return this.coreService.createIntakeCapacity(dto);
  }

  @Put('intake/:id')
  @ApiOperation({ summary: 'Edit Year-wise Intake capacity & override toggle' })
  @RequirePermission('admissions.intake_capacity.update')
  async updateIntakeCapacity(@Param('id') id: string, @Body() dto: UpdateIntakeCapacityDto) {
    return this.coreService.updateIntakeCapacity(id, dto);
  }

  @Delete('intake/:id')
  @ApiOperation({ summary: 'Delete Year-wise Intake record' })
  @RequirePermission('admissions.intake_capacity.delete')
  async deleteIntakeCapacity(@Param('id') id: string) {
    return this.coreService.deleteIntakeCapacity(id);
  }

  // =========================================================================
  // 5. FORM CATEGORIES, STATUS DEFS, ENQUIRY / ADMISSION FORMS & APPLICATIONS
  // =========================================================================

  @Get('form-categories/export')
  @ApiOperation({ summary: 'Export Form Categories CSV' })
  @RequirePermission('admissions.form_category.export')
  async exportFormCategories(@CurrentUser() user?: any) {
    return this.formsService.exportFormCategories(user);
  }

  @Get('form-categories')
  @ApiOperation({ summary: 'List Form Categories' })
  @RequirePermission('admissions.form_category.view')
  async listFormCategories(@Query('audience') audience?: string) {
    return this.formsService.listFormCategories(audience);
  }

  @Post('form-categories')
  @ApiOperation({ summary: 'Add Form Category' })
  @RequirePermission('admissions.form_category.create')
  async createFormCategory(@Body() dto: CreateFormCategoryDto) {
    return this.formsService.createFormCategory(dto);
  }

  @Put('form-categories/:id')
  @ApiOperation({ summary: 'Edit Form Category' })
  @RequirePermission('admissions.form_category.update')
  async updateFormCategory(@Param('id') id: string, @Body() dto: UpdateFormCategoryDto) {
    return this.formsService.updateFormCategory(id, dto);
  }

  @Delete('form-categories/:id')
  @ApiOperation({ summary: 'Delete Form Category' })
  @RequirePermission('admissions.form_category.delete')
  async deleteFormCategory(@Param('id') id: string) {
    return this.formsService.deleteFormCategory(id);
  }

  @Get('form-statuses/export')
  @ApiOperation({ summary: 'Export Form Status Definitions CSV' })
  @RequirePermission('admissions.form_status_def.export')
  async exportFormStatuses(@Query('form_id') form_id?: string, @CurrentUser() user?: any) {
    return this.formsService.exportFormStatusDefs(form_id, user);
  }

  @Get('form-statuses')
  @ApiOperation({ summary: 'List Form Status Definitions & Approvers' })
  @RequirePermission('admissions.form_status_def.view')
  async listFormStatuses(@Query('form_id') form_id?: string) {
    return this.formsService.listFormStatusDefs(form_id);
  }

  @Post('form-statuses')
  @ApiOperation({ summary: 'Create Form Status & Set Approvers' })
  @RequirePermission('admissions.form_status_def.create')
  async createFormStatus(@Body() dto: CreateFormStatusDefDto) {
    return this.formsService.createFormStatusDef(dto);
  }

  @Put('form-statuses/:id')
  @ApiOperation({ summary: 'Update Form Status & Edit Control' })
  @RequirePermission('admissions.form_status_def.update')
  async updateFormStatus(@Param('id') id: string, @Body() dto: UpdateFormStatusDefDto) {
    return this.formsService.updateFormStatusDef(id, dto);
  }

  @Delete('form-statuses/:id')
  @ApiOperation({ summary: 'Delete Form Status Definition' })
  @RequirePermission('admissions.form_status_def.delete')
  async deleteFormStatus(@Param('id') id: string) {
    return this.formsService.deleteFormStatusDef(id);
  }

  @Get('forms/sample-templates')
  @ApiOperation({ summary: 'Sample Form Templates (Template-1, Template-2, Template-3) & Pre-Configured Field Mappings' })
  @RequirePermission('admissions.form_definition.view')
  async getSampleFormTemplates() {
    return this.formsService.getSampleFormTemplates();
  }

  @Get('forms')
  @ApiOperation({ summary: 'List Enquiry / Admission Forms & Student Application Forms' })
  @RequirePermission('admissions.form_definition.view')
  async listForms(@Query() query: Record<string, any>) {
    return this.formsService.listForms(query);
  }

  @Get('forms/:id')
  @ApiOperation({ summary: 'Get Form Definition & Status Workflow' })
  @RequirePermission('admissions.form_definition.view')
  async getForm(@Param('id') id: string) {
    return this.formsService.getForm(id);
  }

  @Post('forms')
  @ApiOperation({ summary: 'Create Enquiry/Admission Form or Application Form' })
  @RequirePermission('admissions.form_definition.create')
  async createForm(@Body() dto: CreateAdmissionFormDto, @CurrentUser() user: any) {
    return this.formsService.createForm(dto, user);
  }

  @Put('forms/:id')
  @ApiOperation({ summary: 'Update Form Definition, Active Status, Templates or Drag-and-Drop Fields' })
  @RequirePermission('admissions.form_definition.update')
  async updateForm(@Param('id') id: string, @Body() dto: UpdateAdmissionFormDto) {
    return this.formsService.updateForm(id, dto);
  }

  @Post('forms/:id/fields/bulk-toggle')
  @ApiOperation({ summary: 'Mark multiple fields active or inactive at the same time in admission form design' })
  @RequirePermission('admissions.form_definition.update')
  async bulkToggleFormFields(@Param('id') id: string, @Body() dto: BulkToggleFormFieldsDto) {
    return this.formsService.bulkToggleFormFields(id, dto);
  }

  @Post('forms/:id/copy')
  @ApiOperation({ summary: 'Copy Enquiry / Admission Form or Application Form' })
  @RequirePermission('admissions.form_definition.create')
  async copyForm(@Param('id') id: string, @CurrentUser() user: any) {
    return this.formsService.copyForm(id, user);
  }

  @Get('forms/:id/public-link')
  @ApiOperation({ summary: 'Get Public Form Link & printable QR SVG' })
  @RequirePermission('admissions.form_definition.view')
  async getFormPublicLink(@Param('id') id: string, @Req() req: Request) {
    return this.formsService.getFormQrAndPublicLink(id, this.getHost(req));
  }

  @Post('forms/:id/print-preview')
  @ApiOperation({ summary: 'Render Form Preview to PDF via editable document_template' })
  @RequirePermission('admissions.form_definition.view')
  async printFormPreview(@Param('id') id: string, @Req() req: Request, @CurrentUser() user: any) {
    return this.formsService.printFormPreviewPdf(id, this.getHost(req), user);
  }

  // =========================================================================
  // 6. PUBLIC ENQUIRY / ADMISSION FORM, OTP CHALLENGES & RAZORPAY CHECKOUT
  // =========================================================================

  @Public()
  @Get('public/forms/:slug')
  @ApiOperation({ summary: 'Load public Enquiry / Admission Form by slug' })
  async getPublicForm(@Param('slug') slug: string, @Req() req: Request) {
    this.ensureTenant(req);
    return this.formsService.getPublicFormBySlug(slug);
  }

  @Public()
  @Post('public/forms/:slug/otp/send')
  @ApiOperation({ summary: 'Send Mobile OTP (Twilio) or Aadhaar KYC OTP challenge for public form' })
  async sendPublicOtp(@Param('slug') slug: string, @Body() dto: SendPublicOtpDto, @Req() req: Request) {
    this.ensureTenant(req);
    return this.formsService.sendPublicOtp(slug, dto);
  }

  @Public()
  @Post('public/forms/:slug/otp/verify')
  @ApiOperation({ summary: 'Verify Mobile OTP or Aadhaar KYC OTP challenge before form submit' })
  async verifyPublicOtp(@Param('slug') slug: string, @Body() dto: VerifyPublicOtpDto, @Req() req: Request) {
    this.ensureTenant(req);
    return this.formsService.verifyPublicOtp(slug, dto);
  }

  @Public()
  @Post('public/forms/:slug/razorpay/order')
  @ApiOperation({ summary: 'Create Razorpay order for public application fee' })
  async createPublicRazorpayOrder(@Param('slug') slug: string, @Req() req: Request) {
    this.ensureTenant(req);
    return this.formsService.createPublicRazorpayOrder(slug);
  }

  @Public()
  @Post('public/forms/:slug/razorpay/verify')
  @ApiOperation({ summary: 'Verify Razorpay payment signature on public form' })
  async verifyPublicRazorpayPayment(
    @Param('slug') slug: string,
    @Body() dto: VerifyRazorpayPaymentDto,
    @Req() req: Request
  ) {
    this.ensureTenant(req);
    return this.formsService.verifyPublicRazorpayPayment(slug, dto);
  }

  @Public()
  @Post('public/forms/:slug/submit')
  @ApiOperation({ summary: 'Submit public Enquiry / Admission Form (enforces Mobile & Aadhaar OTP)' })
  async submitPublicForm(@Param('slug') slug: string, @Body() dto: SubmitPublicFormDto, @Req() req: Request) {
    this.ensureTenant(req);
    return this.formsService.submitPublicForm(slug, dto);
  }

  @Public()
  @Post('webhooks/razorpay')
  @ApiOperation({ summary: 'Idempotent Razorpay webhook receiver for application fees & refunds' })
  async handleRazorpayWebhook(@Body() payload: Record<string, any>, @Req() req: Request) {
    this.ensureTenant(req);
    return this.formsService.handleRazorpayWebhook(payload);
  }

  @Get('otp-challenges/export')
  @ApiOperation({ summary: 'Export OTP Challenge Audit Log CSV' })
  @RequirePermission('admissions.otp_challenge.export')
  async exportOtpChallenges(@CurrentUser() user?: any) {
    return this.formsService.exportOtpChallenges(user);
  }

  @Get('otp-challenges')
  @ApiOperation({ summary: 'List OTP Challenges' })
  @RequirePermission('admissions.otp_challenge.view')
  async listOtpChallenges(@Query('purpose') purpose?: string) {
    return this.formsService.listOtpChallenges(purpose);
  }

  @Delete('otp-challenges/:id')
  @ApiOperation({ summary: 'Delete OTP Challenge' })
  @RequirePermission('admissions.otp_challenge.delete')
  async deleteOtpChallenge(@Param('id') id: string) {
    return this.formsService.deleteOtpChallenge(id);
  }

  // =========================================================================
  // 7. FORM RESPONSES, MERIT LISTS & FORM ASSIGNMENTS
  // =========================================================================

  @Get('responses/export')
  @ApiOperation({ summary: 'Export Form / Application Responses CSV' })
  @RequirePermission('admissions.form_response.export')
  async exportFormResponses(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.formsService.exportFormResponses(query, user);
  }

  @Get('responses/analysis')
  @ApiOperation({ summary: 'View Form Response conversion & district analysis' })
  @RequirePermission('admissions.form_response.view')
  async getFormAnalysis(@Query('form_id') form_id?: string) {
    return this.formsService.getFormAnalysis(form_id);
  }

  @Post('responses/analysis/print')
  @ApiOperation({ summary: 'Print Form Response Analysis to PDF via worker template' })
  @RequirePermission('admissions.form_response.view')
  async printFormAnalysis(@Query('form_id') form_id?: string, @CurrentUser() user?: any) {
    return this.formsService.printFormAnalysisPdf(form_id, user);
  }

  @Get('responses')
  @ApiOperation({ summary: 'List Enquiry / Admission & Application Responses' })
  @RequirePermission('admissions.form_response.view')
  async listFormResponses(@Query() query: Record<string, any>) {
    return this.formsService.listFormResponses({
      ...query,
      page: query.page ? Number(query.page) : undefined,
      limit: query.limit ? Number(query.limit) : undefined,
    });
  }

  @Get('responses/:id')
  @ApiOperation({ summary: 'Get Form Response details, document verifications, emails & approval history' })
  @RequirePermission('admissions.form_response.view')
  async getFormResponse(@Param('id') id: string) {
    return this.formsService.getFormResponse(id);
  }

  @Post('responses')
  @ApiOperation({ summary: 'Add Form / Application Response' })
  @RequirePermission('admissions.form_response.create')
  async createFormResponse(@Body() dto: CreateFormResponseDto, @CurrentUser() user: any) {
    return this.formsService.createFormResponse(dto, user);
  }

  @Put('responses/:id')
  @ApiOperation({ summary: 'Update Form Response, Status, Amount, Transaction or Independent Active Toggle' })
  @RequirePermission('admissions.form_response.update')
  async updateFormResponse(@Param('id') id: string, @Body() dto: UpdateFormResponseDto, @CurrentUser() user: any) {
    return this.formsService.updateFormResponse(id, dto, user);
  }

  @Post('responses/:id/reevaluate')
  @ApiOperation({ summary: 'Re-evaluate Form Response merit score' })
  @RequirePermission('admissions.form_response.update')
  async reevaluateResponse(@Param('id') id: string) {
    return this.formsService.reevaluateResponse(id);
  }

  @Post('responses/:id/register-student')
  @ApiOperation({ summary: 'Register Response as Student (creates person + student + guardian & links student_id)' })
  @RequirePermission('admissions.student.create')
  async registerResponseAsStudent(
    @Param('id') id: string,
    @Body() dto: RegisterResponseAsStudentDto,
    @CurrentUser() user: any
  ) {
    return this.formsService.registerResponseAsStudent(id, dto, user);
  }

  @Post('responses/:id/sync-registered-student')
  @ApiOperation({ summary: 'Update registered student data from response' })
  @RequirePermission('admissions.student.update')
  async syncRegisteredStudent(@Param('id') id: string) {
    return this.formsService.updateRegisteredStudentFromResponse(id);
  }

  @Post('responses/:id/send-mail')
  @ApiOperation({ summary: 'Send Email / WhatsApp / SMS communication to respondent' })
  @RequirePermission('admissions.form_response.update')
  async sendResponseMail(@Param('id') id: string, @Body() dto: SendResponseMailDto) {
    return this.formsService.sendResponseCommunication(id, dto);
  }

  @Post('responses/:id/admission-letter')
  @ApiOperation({ summary: 'Generate Admission Letter PDF from editable document_template' })
  @RequirePermission('admissions.form_response.view')
  async generateAdmissionLetter(@Param('id') id: string, @CurrentUser() user: any) {
    return this.formsService.generateAdmissionLetterPdf(id, user);
  }

  @Post('responses/:id/print')
  @ApiOperation({ summary: 'Print Form Response to PDF via worker template' })
  @RequirePermission('admissions.form_response.view')
  async printResponsePdf(@Param('id') id: string, @CurrentUser() user: any) {
    return this.formsService.printResponsePdf(id, user);
  }

  @Post('responses/:id/reset-defaults')
  @ApiOperation({ summary: 'Reset Application Response to default values' })
  @RequirePermission('admissions.form_response.update')
  async resetResponseDefaults(@Param('id') id: string) {
    return this.formsService.resetResponseDefaultValues(id);
  }

  // Merit Lists
  @Get('merit-lists')
  @ApiOperation({ summary: 'List Merit Lists' })
  @RequirePermission('admissions.merit_list.view')
  async listMeritLists(
    @Query('program_id') program_id?: string,
    @Query('academic_year_id') academic_year_id?: string,
    @Query('status') status?: string
  ) {
    return this.formsService.listMeritLists({ program_id, academic_year_id, status });
  }

  @Get('merit-lists/:id')
  @ApiOperation({ summary: 'Get Merit List & Ranked Entries' })
  @RequirePermission('admissions.merit_list.view')
  async getMeritList(@Param('id') id: string) {
    return this.formsService.getMeritList(id);
  }

  @Post('merit-lists')
  @ApiOperation({ summary: 'Add Merit List & Criteria' })
  @RequirePermission('admissions.merit_list.create')
  async createMeritList(@Body() dto: CreateMeritListDto) {
    return this.formsService.createMeritList(dto);
  }

  @Put('merit-lists/:id')
  @ApiOperation({ summary: 'Update Merit List Criteria or Status' })
  @RequirePermission('admissions.merit_list.update')
  async updateMeritList(@Param('id') id: string, @Body() dto: UpdateMeritListDto) {
    return this.formsService.updateMeritList(id, dto);
  }

  @Delete('merit-lists/:id')
  @ApiOperation({ summary: 'Delete Merit List' })
  @RequirePermission('admissions.merit_list.delete')
  async deleteMeritList(@Param('id') id: string) {
    return this.formsService.deleteMeritList(id);
  }

  @Get('merit-lists/:id/entries/export')
  @ApiOperation({ summary: 'Export Merit List Shortlisted Entries CSV' })
  @RequirePermission('admissions.merit_list_entry.export')
  async exportMeritListEntries(@Param('id') id: string, @CurrentUser() user?: any) {
    return this.formsService.exportMeritListEntries(id, user);
  }

  @Post('merit-lists/:id/entries')
  @ApiOperation({ summary: 'Add Applicant Response / Enquiry to Merit List' })
  @RequirePermission('admissions.merit_list_entry.create')
  async addMeritListEntry(@Param('id') id: string, @Body() dto: AddMeritListEntryDto) {
    return this.formsService.addMeritListEntry(id, dto);
  }

  @Put('merit-lists/:id/entries/:enquiryId')
  @ApiOperation({ summary: 'Update Merit List Entry Rank, Score or Decision' })
  @RequirePermission('admissions.merit_list_entry.update')
  async updateMeritListEntry(
    @Param('id') id: string,
    @Param('enquiryId') enquiryId: string,
    @Body() dto: UpdateMeritListEntryDto
  ) {
    return this.formsService.updateMeritListEntry(id, enquiryId, dto);
  }

  @Delete('merit-lists/:id/entries/:enquiryId')
  @ApiOperation({ summary: 'Remove Applicant from Merit List' })
  @RequirePermission('admissions.merit_list_entry.delete')
  async removeMeritListEntry(@Param('id') id: string, @Param('enquiryId') enquiryId: string) {
    return this.formsService.removeMeritListEntry(id, enquiryId);
  }

  // Form Assignments (Applications)
  @Get('form-assignments/export')
  @ApiOperation({ summary: 'Export Form Assignments CSV' })
  @RequirePermission('admissions.form_assignment.export')
  async exportFormAssignments(@Query('form_id') form_id?: string, @CurrentUser() user?: any) {
    return this.formsService.exportFormAssignments(form_id, user);
  }

  @Get('form-assignments')
  @ApiOperation({ summary: 'List Form Assignments to Students & Sections' })
  @RequirePermission('admissions.form_assignment.view')
  async listFormAssignments(@Query('form_id') form_id?: string) {
    return this.formsService.listFormAssignments(form_id);
  }

  @Post('form-assignments')
  @ApiOperation({ summary: 'Assign Application Form to Students or Sections' })
  @RequirePermission('admissions.form_assignment.create')
  async createFormAssignment(@Body() dto: CreateFormAssignmentDto, @CurrentUser() user: any) {
    return this.formsService.createFormAssignment(dto, user);
  }

  @Delete('form-assignments/:id')
  @ApiOperation({ summary: 'Remove Form Assignment' })
  @RequirePermission('admissions.form_assignment.delete')
  async deleteFormAssignment(@Param('id') id: string) {
    return this.formsService.deleteFormAssignment(id);
  }

  // =========================================================================
  // 8. PROFILE TEMPLATES, CHANGE REQUESTS & STUDENT WEB PROFILE
  // =========================================================================

  @Get('profile-templates/export-profiles')
  @ApiOperation({ summary: 'Export Student Profiles CSV' })
  @RequirePermission('admissions.profile_template.export')
  async exportStudentProfiles(@Query('template_id') template_id?: string, @CurrentUser() user?: any) {
    return this.opsService.exportStudentProfiles(template_id, user);
  }

  @Get('profile-templates')
  @ApiOperation({ summary: 'List Student Profile Templates' })
  @RequirePermission('admissions.profile_template.view')
  async listProfileTemplates(@Query('applies_to') applies_to?: string) {
    return this.opsService.listProfileTemplates(applies_to);
  }

  @Get('profile-templates/:id')
  @ApiOperation({ summary: 'Get Profile Template sections & fields' })
  @RequirePermission('admissions.profile_template.view')
  async getProfileTemplate(@Param('id') id: string) {
    return this.opsService.getProfileTemplate(id);
  }

  @Post('profile-templates')
  @ApiOperation({ summary: 'Create Profile Template' })
  @RequirePermission('admissions.profile_template.create')
  async createProfileTemplate(@Body() dto: CreateProfileTemplateDto) {
    return this.opsService.createProfileTemplate(dto);
  }

  @Put('profile-templates/:id')
  @ApiOperation({ summary: 'Update Profile Template sections & fields' })
  @RequirePermission('admissions.profile_template.update')
  async updateProfileTemplate(@Param('id') id: string, @Body() dto: UpdateProfileTemplateDto) {
    return this.opsService.updateProfileTemplate(id, dto);
  }

  @Delete('profile-templates/:id')
  @ApiOperation({ summary: 'Delete Profile Template' })
  @RequirePermission('admissions.profile_template.delete')
  async deleteProfileTemplate(@Param('id') id: string) {
    return this.opsService.deleteProfileTemplate(id);
  }

  @Post('profile-templates/:id/assign')
  @ApiOperation({ summary: 'Assign Profile Template to Students or Section' })
  @RequirePermission('admissions.profile_template.update')
  async assignProfileTemplate(@Param('id') id: string, @Body() dto: AssignProfileTemplateDto) {
    return this.opsService.assignProfileTemplate(id, dto);
  }

  @Post('profile-templates/:id/unassign')
  @ApiOperation({ summary: 'Unassign Profile Template from Students' })
  @RequirePermission('admissions.profile_template.update')
  async unassignProfileTemplate(@Param('id') id: string, @Body() dto: AssignProfileTemplateDto) {
    return this.opsService.unassignProfileTemplate(id, dto);
  }

  @Get('profile-requests')
  @ApiOperation({ summary: 'List Student Profile Change Requests' })
  @RequirePermission('admissions.profile_change_request.view')
  async listProfileChangeRequests(@Query('status') status?: string) {
    return this.opsService.listProfileChangeRequests(status);
  }

  @Get('profile-requests/:id')
  @ApiOperation({ summary: 'Get Profile Change Request & Approval History' })
  @RequirePermission('admissions.profile_change_request.view')
  async getProfileChangeRequest(@Param('id') id: string) {
    return this.opsService.getProfileChangeRequest(id);
  }

  @Post('profile-requests')
  @ApiOperation({ summary: 'Submit Student Profile Change Request' })
  @RequirePermission('admissions.profile_change_request.create')
  async createProfileChangeRequest(@Body() dto: CreateProfileChangeRequestDto, @CurrentUser() user: any) {
    return this.opsService.createProfileChangeRequest(dto, user);
  }

  @Post('profile-requests/:id/review')
  @ApiOperation({ summary: 'Approve or Reject Student Profile Change Request via Workflow Engine' })
  @RequirePermission('admissions.profile_change_request.approve')
  async reviewProfileChangeRequest(
    @Param('id') id: string,
    @Body() dto: ReviewProfileChangeRequestDto,
    @CurrentUser() user: any
  ) {
    return this.opsService.reviewProfileChangeRequest(id, dto, user);
  }

  @Delete('profile-requests/:id')
  @ApiOperation({ summary: 'Delete Profile Change Request' })
  @RequirePermission('admissions.profile_change_request.delete')
  async deleteProfileChangeRequest(@Param('id') id: string) {
    return this.opsService.deleteProfileChangeRequest(id);
  }

  // Student Web Surface: Profile(Student Web)
  @Get('student-web/profile')
  @ApiOperation({ summary: 'Student Web: Load current student profile, template, change history & assigned applications' })
  @RequirePermission('admissions.profile_template.view')
  async getMyStudentWebProfile(@CurrentUser() user: any) {
    return this.opsService.getMyStudentWebProfile(user);
  }

  @Post('student-web/profile/requests')
  @ApiOperation({ summary: 'Student Web: Submit profile update request for approval' })
  @RequirePermission('admissions.profile_change_request.create')
  async submitMyStudentWebProfileChange(@Body() dto: CreateProfileChangeRequestDto, @CurrentUser() user: any) {
    const profile = await this.opsService.getMyStudentWebProfile(user);
    return this.opsService.createProfileChangeRequest(
      { person_id: profile.person_id, changes: dto.changes },
      user
    );
  }

  // =========================================================================
  // 9. STUDENT DOCUMENTS (person_document)
  // =========================================================================

  @Get('documents/export')
  @ApiOperation({ summary: 'Export Student Documents Verification Register CSV' })
  @RequirePermission('admissions.person_document.export')
  async exportDocuments(@Query('status') status?: string, @CurrentUser() user?: any) {
    return this.opsService.exportPersonDocuments(status, user);
  }

  @Get('documents')
  @ApiOperation({ summary: 'List Student & Applicant Documents' })
  @RequirePermission('admissions.person_document.view')
  async listDocuments(
    @Query('status') status?: string,
    @Query('person_id') person_id?: string,
    @Query('search') search?: string
  ) {
    return this.opsService.listPersonDocuments({ status, person_id, search });
  }

  @Get('documents/:id')
  @ApiOperation({ summary: 'Get Document metadata' })
  @RequirePermission('admissions.person_document.view')
  async getDocument(@Param('id') id: string) {
    return this.opsService.getPersonDocument(id);
  }

  @Get('documents/:id/download')
  @ApiOperation({ summary: 'Individual Attachment Download for Student / Application Document' })
  @RequirePermission('admissions.person_document.view')
  async downloadDocument(@Param('id') id: string, @Res({ passthrough: true }) res: Response) {
    const doc = await this.opsService.getPersonDocument(id);
    const pdfBuf = this.coreService.buildValidPdfBuffer(
      `<h1>${doc.title}</h1><p>File: ${doc.file_name} | Status: ${doc.status}</p>`,
      'portrait'
    );
    res.setHeader('Content-Type', doc.mime_type || 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${doc.file_name || 'document.pdf'}"`);
    return pdfBuf;
  }

  @Post('documents')
  @ApiOperation({ summary: 'Upload or Request Student Document' })
  @RequirePermission('admissions.person_document.create')
  async createDocument(@Body() dto: CreatePersonDocumentDto, @CurrentUser() user: any) {
    return this.opsService.createPersonDocument(dto, user);
  }

  @Post('documents/:id/verify')
  @ApiOperation({ summary: 'Verify or Reject Student Document with remarks' })
  @RequirePermission('admissions.person_document.approve')
  async verifyDocument(@Param('id') id: string, @Body() dto: VerifyPersonDocumentDto, @CurrentUser() user: any) {
    return this.opsService.verifyPersonDocument(id, dto, user);
  }

  @Delete('documents/:id')
  @ApiOperation({ summary: 'Delete Student Document' })
  @RequirePermission('admissions.person_document.delete')
  async deleteDocument(@Param('id') id: string) {
    return this.opsService.deletePersonDocument(id);
  }

  // =========================================================================
  // 10. SETTINGS (MASTER LISTS, NUMBER SERIES, TEMPLATES & MODULE POLICY)
  // =========================================================================

  @Get('settings')
  @ApiOperation({ summary: 'Get Admissions Settings, Master Lists, Number Series & Document/Message Templates' })
  @RequirePermission('admissions.student.view')
  async getSettingsOverview() {
    return this.opsService.getSettingsOverview();
  }

  @Put('settings')
  @ApiOperation({ summary: 'Update Admissions policy settings (confirmation, acknowledgements, OTP, roll resequence)' })
  @RequirePermission('admissions.settings.configure')
  async updateSettings(@Body() dto: UpdateAdmissionsSettingsDto, @CurrentUser() user: any) {
    return this.opsService.updateAdmissionsSettings(dto, user);
  }

  @Post('settings/lookups')
  @ApiOperation({ summary: 'Add Master List item (Admission Type, Batch, Status, Category/Sub-category, Religion, etc.)' })
  @RequirePermission('admissions.settings.configure')
  async createLookup(@Body() dto: UpsertAdmissionLookupDto) {
    return this.opsService.createLookup(dto);
  }

  @Put('settings/lookups/:id')
  @ApiOperation({ summary: 'Edit Master List item' })
  @RequirePermission('admissions.settings.configure')
  async updateLookup(@Param('id') id: string, @Body() dto: Partial<UpsertAdmissionLookupDto>) {
    return this.opsService.updateLookup(id, dto);
  }

  @Delete('settings/lookups/:id')
  @ApiOperation({ summary: 'Delete Master List item or sub-category' })
  @RequirePermission('admissions.settings.configure')
  async deleteLookup(@Param('id') id: string) {
    return this.opsService.deleteLookup(id);
  }

  @Post('settings/series')
  @ApiOperation({ summary: 'Add Admission or GRN Number Series (supports multiple programs)' })
  @RequirePermission('admissions.settings.configure')
  async createSeries(@Body() dto: UpsertAdmissionSeriesDto) {
    return this.opsService.createNumberSeries(dto);
  }

  @Put('settings/series/:id')
  @ApiOperation({ summary: 'Edit Admission or GRN Number Series' })
  @RequirePermission('admissions.settings.configure')
  async updateSeries(@Param('id') id: string, @Body() dto: Partial<UpsertAdmissionSeriesDto>) {
    return this.opsService.updateNumberSeries(id, dto);
  }

  @Delete('settings/series/:id')
  @ApiOperation({ summary: 'Delete or deactivate Number Series' })
  @RequirePermission('admissions.settings.configure')
  async deleteSeries(@Param('id') id: string) {
    return this.opsService.deleteNumberSeries(id);
  }

  @Post('settings/document-templates')
  @ApiOperation({ summary: 'Add Custom Header, Receipt, or Admission Letter Template' })
  @RequirePermission('admissions.settings.configure')
  async createDocumentTemplate(@Body() dto: UpsertAdmissionDocumentTemplateDto, @CurrentUser() user: any) {
    return this.opsService.createDocumentTemplate(dto, user);
  }

  @Put('settings/document-templates/:id')
  @ApiOperation({ summary: 'Edit Custom Header, Receipt, or Admission Letter Template' })
  @RequirePermission('admissions.settings.configure')
  async updateDocumentTemplate(@Param('id') id: string, @Body() dto: Partial<UpsertAdmissionDocumentTemplateDto>) {
    return this.opsService.updateDocumentTemplate(id, dto);
  }

  @Post('settings/message-templates')
  @ApiOperation({ summary: 'Add Email / WhatsApp / SMS Acknowledgement Template (up to 250-char title)' })
  @RequirePermission('admissions.settings.configure')
  async createMessageTemplate(@Body() dto: UpsertAdmissionMessageTemplateDto) {
    return this.opsService.createMessageTemplate(dto);
  }

  @Put('settings/message-templates/:id')
  @ApiOperation({ summary: 'Edit Email / WhatsApp / SMS Acknowledgement Template' })
  @RequirePermission('admissions.settings.configure')
  async updateMessageTemplate(@Param('id') id: string, @Body() dto: Partial<UpsertAdmissionMessageTemplateDto>) {
    return this.opsService.updateMessageTemplate(id, dto);
  }

  // =========================================================================
  // 11. REPORTS CENTER (ALL 20 ADMISSION REPORTS)
  // =========================================================================

  @Get('reports/catalog')
  @ApiOperation({ summary: 'List all 20 Admissions Reports' })
  @RequirePermission('admissions.student.view')
  async getReportCatalog() {
    return this.opsService.getReportCatalog();
  }

  @Get('reports/:reportCode/export')
  @ApiOperation({ summary: 'Export Admissions Report CSV matching active filters & column choices' })
  @RequirePermission('admissions.student.export')
  async exportReport(
    @Param('reportCode') reportCode: string,
    @Query() query: Record<string, any>,
    @CurrentUser() user: any
  ) {
    return this.opsService.exportReportCsv(reportCode, query, user);
  }

  @Post('reports/:reportCode/print')
  @ApiOperation({ summary: 'Print Admissions Report to PDF via editable document_template' })
  @RequirePermission('admissions.student.view')
  async printReport(
    @Param('reportCode') reportCode: string,
    @Body() filters: Record<string, any>,
    @CurrentUser() user: any
  ) {
    return this.opsService.printReportPdf(reportCode, filters || {}, user);
  }

  @Get('reports/:reportCode')
  @ApiOperation({ summary: 'Run an Admissions Report with filters' })
  @RequirePermission('admissions.student.view')
  async runReport(@Param('reportCode') reportCode: string, @Query() query: Record<string, any>) {
    return this.opsService.runReport(reportCode, query);
  }

  // =========================================================================
  // 12. INTEGRATION (API SECRET KEYS, ALLOWED DOMAINS/IPs, MAPPING & EXTERNAL API)
  // =========================================================================

  @Get('integration/api-keys/export')
  @ApiOperation({ summary: 'Export Admission API Secret Keys metadata CSV' })
  @RequirePermission('admissions.api_secret_key.export')
  async exportApiKeys(@CurrentUser() user?: any) {
    return this.opsService.exportApiSecretKeys(user);
  }

  @Get('integration/api-keys')
  @ApiOperation({ summary: 'List Admission API Secret Keys (masked)' })
  @RequirePermission('admissions.api_secret_key.view')
  async listApiKeys() {
    return this.opsService.listApiSecretKeys();
  }

  @Post('integration/api-keys')
  @ApiOperation({ summary: 'Generate new Admission API Secret Key (shown once)' })
  @RequirePermission('admissions.api_secret_key.create')
  async createApiKey(@Body() dto: CreateAdmissionApiKeyDto, @CurrentUser() user: any) {
    return this.opsService.createApiSecretKey(dto, user);
  }

  @Post('integration/api-keys/:id/revoke')
  @ApiOperation({ summary: 'Revoke Admission API Secret Key' })
  @RequirePermission('admissions.api_secret_key.update')
  async revokeApiKey(@Param('id') id: string) {
    return this.opsService.revokeApiSecretKey(id);
  }

  @Delete('integration/api-keys/:id')
  @ApiOperation({ summary: 'Delete Admission API Secret Key' })
  @RequirePermission('admissions.api_secret_key.delete')
  async deleteApiKey(@Param('id') id: string) {
    return this.opsService.deleteApiSecretKey(id);
  }

  @Get('integration/allowed-origins')
  @ApiOperation({ summary: 'List Allowed Domains & IP Addresses for Admission API' })
  @RequirePermission('admissions.api_allowed_origin.view')
  async listAllowedOrigins(@Query('kind') kind?: 'domain' | 'ip') {
    return this.opsService.listAllowedOrigins(kind);
  }

  @Post('integration/allowed-origins')
  @ApiOperation({ summary: 'Add Allowed Domain or IP Address for Admission API' })
  @RequirePermission('admissions.api_allowed_origin.create')
  async createAllowedOrigin(@Body() dto: CreateAdmissionAllowedOriginDto) {
    return this.opsService.createAllowedOrigin(dto);
  }

  @Delete('integration/allowed-origins/:id')
  @ApiOperation({ summary: 'Delete Allowed Domain or IP Address' })
  @RequirePermission('admissions.api_allowed_origin.delete')
  async deleteAllowedOrigin(@Param('id') id: string) {
    return this.opsService.deleteAllowedOrigin(id);
  }

  @Get('integration/mapping-file')
  @ApiOperation({ summary: 'Download Admission API field mapping CSV file' })
  @RequirePermission('admissions.api_secret_key.view')
  async downloadMappingFile(@Res({ passthrough: true }) res: Response) {
    const csv = await this.opsService.getIntegrationMappingCsv();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="admissions_api_field_mapping.csv"');
    return csv;
  }

  @Get('integration/documentation')
  @ApiOperation({ summary: 'View Admission Integration API documentation & sample cURL' })
  @RequirePermission('admissions.api_secret_key.view')
  async getIntegrationDocs(@Req() req: Request) {
    return this.opsService.getIntegrationDocumentation(this.getHost(req));
  }

  @Public()
  @Post('external/leads')
  @ApiOperation({ summary: 'External Admission API endpoint authenticated by x-api-key and allowed domains/IPs' })
  async submitExternalLead(
    @Headers('x-api-key') apiKey: string | undefined,
    @Headers('origin') origin: string | undefined,
    @Headers('x-forwarded-for') xff: string | undefined,
    @Req() req: Request,
    @Body() dto: ExternalAdmissionLeadDto
  ) {
    this.ensureTenant(req);
    const clientIp = xff ? xff.split(',')[0].trim() : req.ip;
    return this.opsService.submitExternalAdmissionLead(apiKey, origin, clientIp, dto);
  }
}
