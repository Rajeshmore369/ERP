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
import { EmployeeCoreService } from './employee-core.service.js';
import { EmployeeOperationsService } from './employee-operations.service.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { RequirePermission } from '../common/decorators/require-permission.decorator.js';
import { RequireModule } from '../common/decorators/require-module.decorator.js';
import { Public } from '../common/decorators/public-route.decorator.js';
import {
  CreateEmployeeDto,
  UpdateEmployeeDto,
  LockAccessDto,
  BulkEmployeeIdsDto,
  BulkUpdateAltEmailDto,
  BulkUpdateDepartmentDto,
  BulkInstitutionActivityDto,
  SetPasswordFromLinkDto,
  OnlineFacultyRegistrationDto,
  ImportCsvRowsDto,
  CreateInstitutionLinkDto,
  UpdateInstitutionLinkDto,
  UpsertLookupSettingDto,
  SetKeyPersonRoleDto,
  UpsertDepartmentSettingDto,
  UpsertCustomFieldDefDto,
  CreateLifecycleChecklistDto,
  UpdateLifecycleChecklistDto,
  CreateLifecycleTaskDto,
  UpdateLifecycleTaskDto,
  CreateDocumentRequestDto,
  UploadDocumentRequestFileDto,
  UploadPersonDocumentDto,
  CreateIncidentReportDto,
  UpdateIncidentReportDto,
  CreateDisciplinaryCaseDto,
  UpdateDisciplinaryCaseDto,
  CreateHealthCheckupDto,
  UpdateHealthCheckupDto,
  CreateHrPolicyDto,
  UpdateHrPolicyDto,
  WorkflowDecisionDto,
  CreateRecruitmentRequestDto,
  UpdateRecruitmentRequestDto,
  CreateBudgetRequestDto,
  UpdateBudgetRequestDto,
  UpdateEmployeePrintTemplateDto,
  RenderEmployeePdfDto,
} from './dto/employee-registration.dto.js';

@ApiTags('Employee Registration')
@ApiBearerAuth()
@RequireModule('employee_registration')
@Controller('employee-registration')
export class EmployeeRegistrationController {
  constructor(
    private coreService: EmployeeCoreService,
    private opsService: EmployeeOperationsService
  ) {}

  private getTenantDomain(req: Request): string {
    const customDomain = req.headers['x-tenant-domain'];
    if (typeof customDomain === 'string' && customDomain.trim()) {
      return customDomain.trim();
    }
    return (req as any).tenant?.domain || req.headers.host || 'demo-auto.localhost';
  }

  // =========================================================================
  // 1. DASHBOARD, OVERVIEW & ORGANOGRAM
  // =========================================================================

  @Get('dashboard')
  @ApiOperation({ summary: 'Dynamic role-aware Employee Registration dashboard & module overview' })
  @RequirePermission('employee_registration.employee.view')
  async getDashboard(@CurrentUser() user: any) {
    return this.coreService.getDashboard(user);
  }

  @Get('organogram')
  @ApiOperation({ summary: 'Hierarchical employee organogram built from reports_to_employee_id and key person roles' })
  @RequirePermission('employee_registration.employee.view')
  async getOrganogram() {
    return this.coreService.getOrganogram();
  }

  @Get('sister-institutions')
  @ApiOperation({ summary: 'List active sister institutions on the platform for linking or transferring staff' })
  @RequirePermission('employee_registration.employee_institution_link.view')
  async listSisterInstitutions() {
    return this.coreService.listSisterInstitutions();
  }

  // =========================================================================
  // 2. PUBLIC ONE-TIME SET-PASSWORD & ONLINE FACULTY REGISTRATION ENDPOINTS
  // =========================================================================

  @Public()
  @Post('set-password')
  @ApiOperation({ summary: 'Consume one-time set-password token emailed via Resend and set account password' })
  async setPasswordFromToken(@Body() dto: SetPasswordFromLinkDto) {
    return this.coreService.setPasswordFromToken(dto);
  }

  @Get('online-registration/link')
  @ApiOperation({ summary: 'Get or generate Online Faculty Registration public link' })
  @RequirePermission('employee_registration.employee.create')
  async getOnlineRegistrationLink(@Req() req: Request, @CurrentUser() user: any) {
    return this.coreService.getOnlineRegistrationLink(this.getTenantDomain(req), user?.userId);
  }

  @Public()
  @Post('online-registration/submit')
  @ApiOperation({ summary: 'Public submission via Online Faculty Registration Link' })
  async submitOnlineRegistration(@Body() dto: OnlineFacultyRegistrationDto) {
    return this.coreService.submitOnlineRegistration(dto);
  }

  // =========================================================================
  // 3. EMPLOYEE DIRECTORY, IMPORT/EXPORT (import_job/export_job) & BULK ACTIVITY
  // =========================================================================

  @Get('employees/import/template')
  @ApiOperation({ summary: 'Download CSV import template for employee registration' })
  @RequirePermission('employee_registration.employee.import')
  async downloadEmployeeImportTemplate(@Res({ passthrough: true }) res: Response) {
    const csv = this.coreService.getEmployeeImportTemplate();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="employee_registration_template.csv"');
    return csv;
  }

  @Post('employees/import')
  @ApiOperation({ summary: 'Bulk import employees via import_job with downloadable CSV error report' })
  @RequirePermission('employee_registration.employee.import')
  async importEmployees(@Body() dto: ImportCsvRowsDto, @CurrentUser() user: any) {
    return this.coreService.importEmployees(dto, user?.userId);
  }

  @Get('imports/:jobId')
  @ApiOperation({ summary: 'Get status and validation summary of an employee_registration import_job' })
  @RequirePermission('employee_registration.employee.view')
  async getImportJob(@Param('jobId') jobId: string) {
    return this.coreService.getImportJob(jobId);
  }

  @Get('imports/:jobId/errors')
  @ApiOperation({ summary: 'Download CSV error file for failed rows of an import_job' })
  @RequirePermission('employee_registration.employee.view')
  async downloadImportErrors(@Param('jobId') jobId: string, @Res({ passthrough: true }) res: Response) {
    const csv = await this.coreService.getImportErrorsCsv(jobId);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="import_job_${jobId}_errors.csv"`);
    return csv;
  }

  @Get('employees/export')
  @ApiOperation({ summary: 'Enhanced bulk employee export matching all active filters including custom fields' })
  @RequirePermission('employee_registration.employee.export')
  async exportEmployees(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.coreService.exportEmployees(query, user?.userId);
  }

  @Post('employees/activity/send-login-emails')
  @ApiOperation({ summary: 'Activity > Send Login Details Email (one-time set-password links via Resend)' })
  @RequirePermission('employee_registration.employee.update')
  async bulkSendLoginEmails(@Body() dto: BulkEmployeeIdsDto, @Req() req: Request) {
    return this.coreService.bulkSendLoginEmails(dto, this.getTenantDomain(req));
  }

  @Post('employees/activity/bulk-lock')
  @ApiOperation({ summary: 'Activity > Lock Access (Bulk Selection)' })
  @RequirePermission('employee_registration.employee.update')
  async bulkLockAccess(@Body() dto: BulkEmployeeIdsDto, @CurrentUser() user: any) {
    return this.coreService.bulkLockAccess(dto, user?.userId);
  }

  @Post('employees/activity/bulk-unlock')
  @ApiOperation({ summary: 'Activity > Unlock Access (Bulk Selection)' })
  @RequirePermission('employee_registration.employee.update')
  async bulkUnlockAccess(@Body() dto: BulkEmployeeIdsDto) {
    return this.coreService.bulkUnlockAccess(dto);
  }

  @Post('employees/activity/update-alt-otp-email')
  @ApiOperation({ summary: 'Activity > Update Alternative Email ID for OTP' })
  @RequirePermission('employee_registration.employee.update')
  async bulkUpdateAltOtpEmail(@Body() dto: BulkUpdateAltEmailDto) {
    return this.coreService.bulkUpdateAltOtpEmail(dto);
  }

  @Post('employees/activity/update-department')
  @ApiOperation({ summary: 'Activity > Update Default Institute Department' })
  @RequirePermission('employee_registration.employee.update')
  async bulkUpdateDepartment(@Body() dto: BulkUpdateDepartmentDto) {
    return this.coreService.bulkUpdateDepartment(dto);
  }

  @Post('employees/activity/institution-link')
  @ApiOperation({ summary: 'Activity > Link Institute / Transfer to Other Institute / Update Default Branch' })
  @RequirePermission('employee_registration.employee_institution_link.create')
  async bulkInstitutionActivity(@Body() dto: BulkInstitutionActivityDto) {
    return this.coreService.bulkInstitutionActivity(dto);
  }

  @Get('employees')
  @ApiOperation({ summary: 'List employees with search, staff_type, department, location & custom field filters' })
  @RequirePermission('employee_registration.employee.view')
  async listEmployees(
    @Query('search') search?: string,
    @Query('staff_type') staff_type?: string,
    @Query('department_id') department_id?: string,
    @Query('designation_id') designation_id?: string,
    @Query('employee_role_id') employee_role_id?: string,
    @Query('status') status?: string,
    @Query('is_key_person') is_key_person?: string,
    @Query('district') district?: string,
    @Query('taluka') taluka?: string,
    @Query('city') city?: string,
    @Query('custom_field_key') custom_field_key?: string,
    @Query('custom_field_value') custom_field_value?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortDir') sortDir?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string
  ) {
    return this.coreService.listEmployees({
      search,
      staff_type,
      department_id,
      designation_id,
      employee_role_id,
      status,
      is_key_person,
      district,
      taluka,
      city,
      custom_field_key,
      custom_field_value,
      sortBy,
      sortDir,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('employees/:id')
  @ApiOperation({ summary: 'Get employee details including linked institutes and custom fields' })
  @RequirePermission('employee_registration.employee.view')
  async getEmployee(@Param('id') id: string) {
    return this.coreService.getEmployee(id);
  }

  @Post('employees')
  @ApiOperation({ summary: 'Register a new employee (number_series employee_code unless typed; 4 staff types)' })
  @RequirePermission('employee_registration.employee.create')
  async createEmployee(@Body() dto: CreateEmployeeDto) {
    return this.coreService.createEmployee(dto);
  }

  @Put('employees/:id')
  @ApiOperation({ summary: 'Edit an existing employee record' })
  @RequirePermission('employee_registration.employee.update')
  async updateEmployee(@Param('id') id: string, @Body() dto: UpdateEmployeeDto) {
    return this.coreService.updateEmployee(id, dto);
  }

  @Delete('employees/:id')
  @ApiOperation({ summary: 'Relieve / deactivate an employee and lock active login' })
  @RequirePermission('employee_registration.employee.delete')
  async deactivateEmployee(@Param('id') id: string, @CurrentUser() user: any) {
    return this.coreService.deactivateEmployee(id, user?.userId);
  }

  @Post('employees/:id/lock')
  @ApiOperation({ summary: 'Lock Access for an employee' })
  @RequirePermission('employee_registration.employee.update')
  async lockEmployeeAccess(@Param('id') id: string, @Body() dto: LockAccessDto, @CurrentUser() user: any) {
    return this.coreService.lockEmployeeAccess(id, dto?.reason, user?.userId);
  }

  @Post('employees/:id/unlock')
  @ApiOperation({ summary: 'Un-lock Access for an employee' })
  @RequirePermission('employee_registration.employee.update')
  async unlockEmployeeAccess(@Param('id') id: string) {
    return this.coreService.unlockEmployeeAccess(id);
  }

  @Post('employees/:id/send-login-email')
  @ApiOperation({ summary: 'Send one-time set-password link via Resend (never sends a password)' })
  @RequirePermission('employee_registration.employee.update')
  async sendLoginDetailsEmail(@Param('id') id: string, @Req() req: Request) {
    return this.coreService.sendLoginDetailsEmail(id, this.getTenantDomain(req));
  }

  @Post('employees/:id/reset-password')
  @ApiOperation({ summary: 'Activity > Reset Password (revokes active sessions & emails one-time reset link)' })
  @RequirePermission('employee_registration.employee.update')
  async resetEmployeePassword(@Param('id') id: string, @Req() req: Request) {
    return this.coreService.resetEmployeePassword(id, this.getTenantDomain(req));
  }

  // =========================================================================
  // 4. EMPLOYEE INSTITUTION LINKS (employee_institution_link)
  // =========================================================================

  @Get('institution-links/export')
  @ApiOperation({ summary: 'Export employee institution links via export_job' })
  @RequirePermission('employee_registration.employee_institution_link.export')
  async exportInstitutionLinks(
    @Query('employee_id') employee_id?: string,
    @Query('kind') kind?: string,
    @CurrentUser() user?: any
  ) {
    return this.coreService.exportInstitutionLinks({ employee_id, kind }, user?.userId);
  }

  @Get('institution-links')
  @ApiOperation({ summary: 'List employee institution links and transfers' })
  @RequirePermission('employee_registration.employee_institution_link.view')
  async listInstitutionLinks(
    @Query('employee_id') employee_id?: string,
    @Query('kind') kind?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string
  ) {
    return this.coreService.listInstitutionLinks({
      employee_id,
      kind,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('institution-links/:id')
  @RequirePermission('employee_registration.employee_institution_link.view')
  async getInstitutionLink(@Param('id') id: string) {
    return this.coreService.getInstitutionLink(id);
  }

  @Post('institution-links')
  @RequirePermission('employee_registration.employee_institution_link.create')
  async createInstitutionLink(@Body() dto: CreateInstitutionLinkDto) {
    return this.coreService.createInstitutionLink(dto);
  }

  @Put('institution-links/:id')
  @RequirePermission('employee_registration.employee_institution_link.update')
  async updateInstitutionLink(@Param('id') id: string, @Body() dto: UpdateInstitutionLinkDto) {
    return this.coreService.updateInstitutionLink(id, dto);
  }

  @Delete('institution-links/:id')
  @RequirePermission('employee_registration.employee_institution_link.delete')
  async deleteInstitutionLink(@Param('id') id: string) {
    return this.coreService.deleteInstitutionLink(id);
  }

  // =========================================================================
  // 5. SETTINGS: DESIGNATIONS, SALUTATIONS, ROLES, KEY PERSON, DEPTS, CUSTOM FIELDS & CHECKLISTS
  // =========================================================================

  @Get('settings')
  @ApiOperation({ summary: 'Get all Employee Registration settings, master lookups, departments, custom fields & checklists' })
  @RequirePermission('employee_registration.employee.view')
  async getAllSettings() {
    return this.coreService.getAllSettings();
  }

  @Post('settings/lookups')
  @ApiOperation({ summary: 'Add Designation, Salutation, Employee Role, or Appointment Type' })
  @RequirePermission('employee_registration.settings.configure')
  async createLookupSetting(@Body() dto: UpsertLookupSettingDto) {
    return this.coreService.createLookupSetting(dto);
  }

  @Put('settings/lookups/:id')
  @ApiOperation({ summary: 'Edit Designation, Salutation, or Employee Role' })
  @RequirePermission('employee_registration.settings.configure')
  async updateLookupSetting(@Param('id') id: string, @Body() dto: Partial<UpsertLookupSettingDto>) {
    return this.coreService.updateLookupSetting(id, dto);
  }

  @Post('settings/employee-roles/:id/key-person')
  @ApiOperation({ summary: 'Set Key Person Role and sync employees carrying this role' })
  @RequirePermission('employee_registration.settings.configure')
  async setKeyPersonRole(@Param('id') id: string, @Body() dto: SetKeyPersonRoleDto) {
    return this.coreService.setKeyPersonRole(id, dto.is_key_person_role);
  }

  @Delete('settings/lookups/:id')
  @ApiOperation({ summary: 'Delete Designation, Salutation, or Employee Role' })
  @RequirePermission('employee_registration.settings.configure')
  async deleteLookupSetting(@Param('id') id: string) {
    return this.coreService.deleteLookupSetting(id);
  }

  @Post('settings/departments')
  @ApiOperation({ summary: 'Add Institute Department' })
  @RequirePermission('employee_registration.settings.configure')
  async createDepartmentSetting(@Body() dto: UpsertDepartmentSettingDto) {
    return this.coreService.createDepartmentSetting(dto);
  }

  @Put('settings/departments/:id')
  @ApiOperation({ summary: 'Edit Institute Department' })
  @RequirePermission('employee_registration.settings.configure')
  async updateDepartmentSetting(@Param('id') id: string, @Body() dto: Partial<UpsertDepartmentSettingDto>) {
    return this.coreService.updateDepartmentSetting(id, dto);
  }

  @Delete('settings/departments/:id')
  @ApiOperation({ summary: 'Delete Institute Department' })
  @RequirePermission('employee_registration.settings.configure')
  async deleteDepartmentSetting(@Param('id') id: string) {
    return this.coreService.deleteDepartmentSetting(id);
  }

  @Post('settings/custom-fields')
  @ApiOperation({ summary: 'Add or update Custom Field definition for Advanced Filters' })
  @RequirePermission('employee_registration.settings.configure')
  async upsertCustomFieldDef(@Body() dto: UpsertCustomFieldDefDto) {
    return this.coreService.upsertCustomFieldDef(dto);
  }

  @Delete('settings/custom-fields/:id')
  @RequirePermission('employee_registration.settings.configure')
  async deleteCustomFieldDef(@Param('id') id: string) {
    return this.coreService.deleteCustomFieldDef(id);
  }

  // Lifecycle Checklists (lifecycle_checklist)
  @Get('lifecycle-checklists/export')
  @RequirePermission('employee_registration.lifecycle_checklist.export')
  async exportLifecycleChecklists(@Query('kind') kind?: string, @CurrentUser() user?: any) {
    return this.coreService.exportLifecycleChecklists(kind, user?.userId);
  }

  @Get('lifecycle-checklists')
  @ApiOperation({ summary: 'List On-Boarding & Off-Boarding Templates' })
  @RequirePermission('employee_registration.lifecycle_checklist.view')
  async listLifecycleChecklists(
    @Query('kind') kind?: string,
    @Query('include_inactive') include_inactive?: string
  ) {
    return this.coreService.listLifecycleChecklists({ kind, include_inactive });
  }

  @Get('lifecycle-checklists/:id')
  @RequirePermission('employee_registration.lifecycle_checklist.view')
  async getLifecycleChecklist(@Param('id') id: string) {
    return this.coreService.getLifecycleChecklist(id);
  }

  @Post('lifecycle-checklists')
  @ApiOperation({ summary: 'Create On-Boarding or Off-Boarding Template (Step 1 Role + Step 2 Sections + Header/Footer)' })
  @RequirePermission('employee_registration.lifecycle_checklist.create')
  async createLifecycleChecklist(@Body() dto: CreateLifecycleChecklistDto) {
    return this.coreService.createLifecycleChecklist(dto);
  }

  @Put('lifecycle-checklists/:id')
  @ApiOperation({ summary: 'Edit On-Boarding/Off-Boarding Template, Section Count, Header/Footer, or Inactive status' })
  @RequirePermission('employee_registration.lifecycle_checklist.update')
  async updateLifecycleChecklist(@Param('id') id: string, @Body() dto: UpdateLifecycleChecklistDto) {
    return this.coreService.updateLifecycleChecklist(id, dto);
  }

  @Delete('lifecycle-checklists/:id')
  @RequirePermission('employee_registration.lifecycle_checklist.delete')
  async deleteLifecycleChecklist(@Param('id') id: string) {
    return this.coreService.deleteLifecycleChecklist(id);
  }

  // =========================================================================
  // 6. EMPLOYEE LIFECYCLE TASKS (employee_lifecycle_task)
  // =========================================================================

  @Get('lifecycle-tasks/export')
  @RequirePermission('employee_registration.employee_lifecycle_task.export')
  async exportLifecycleTasks(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.opsService.exportLifecycleTasks(query, user?.userId);
  }

  @Get('lifecycle-tasks')
  @RequirePermission('employee_registration.employee_lifecycle_task.view')
  async listLifecycleTasks(
    @Query('employee_id') employee_id?: string,
    @Query('checklist_id') checklist_id?: string,
    @Query('kind') kind?: string,
    @Query('status') status?: string
  ) {
    return this.opsService.listLifecycleTasks({ employee_id, checklist_id, kind, status });
  }

  @Get('lifecycle-tasks/:id')
  @RequirePermission('employee_registration.employee_lifecycle_task.view')
  async getLifecycleTask(@Param('id') id: string) {
    return this.opsService.getLifecycleTask(id);
  }

  @Post('lifecycle-tasks')
  @RequirePermission('employee_registration.employee_lifecycle_task.create')
  async createLifecycleTasks(@Body() dto: CreateLifecycleTaskDto, @CurrentUser() user: any) {
    return this.opsService.createOrAssignLifecycleTasks(dto, user?.userId);
  }

  @Put('lifecycle-tasks/:id')
  @RequirePermission('employee_registration.employee_lifecycle_task.update')
  async updateLifecycleTask(@Param('id') id: string, @Body() dto: UpdateLifecycleTaskDto) {
    return this.opsService.updateLifecycleTask(id, dto);
  }

  @Delete('lifecycle-tasks/:id')
  @RequirePermission('employee_registration.employee_lifecycle_task.delete')
  async deleteLifecycleTask(@Param('id') id: string) {
    return this.opsService.deleteLifecycleTask(id);
  }

  // =========================================================================
  // 7. FORM 16 (TDS) & DOCUMENT REQUESTS + EMPLOYEE SELF-SERVICE PORTAL
  // =========================================================================

  @Get('document-requests/export')
  @RequirePermission('employee_registration.employee_document_request.export')
  async exportDocumentRequests(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.opsService.exportDocumentRequests(query, user?.userId);
  }

  @Get('document-requests')
  @ApiOperation({ summary: 'List Form 16 (TDS) and employee document requests' })
  @RequirePermission('employee_registration.employee_document_request.view')
  async listDocumentRequests(
    @Query('employee_id') employee_id?: string,
    @Query('doc_type') doc_type?: string,
    @Query('status') status?: string,
    @Query('financial_year') financial_year?: string
  ) {
    return this.opsService.listDocumentRequests({ employee_id, doc_type, status, financial_year });
  }

  @Get('document-requests/:id')
  @RequirePermission('employee_registration.employee_document_request.view')
  async getDocumentRequest(@Param('id') id: string) {
    return this.opsService.getDocumentRequest(id);
  }

  @Post('document-requests')
  @ApiOperation({ summary: 'Request Form 16 (TDS) or employee document' })
  @RequirePermission('employee_registration.employee_document_request.create')
  async createDocumentRequest(@Body() dto: CreateDocumentRequestDto, @CurrentUser() user: any) {
    return this.opsService.createDocumentRequest(dto, user);
  }

  @Post('document-requests/:id/upload')
  @ApiOperation({ summary: 'Upload Form 16 (TDS) PDF against an employee request' })
  @RequirePermission('employee_registration.employee_document_request.update')
  async uploadDocumentRequestFile(
    @Param('id') id: string,
    @Body() dto: UploadDocumentRequestFileDto,
    @CurrentUser() user: any
  ) {
    return this.opsService.uploadDocumentRequestFile(id, dto, user?.userId);
  }

  @Get('document-requests/:id/download')
  @ApiOperation({ summary: 'Download uploaded Form 16 (TDS) or requested document' })
  @RequirePermission('employee_registration.employee_document_request.view')
  async downloadDocumentRequestFile(@Param('id') id: string, @CurrentUser() user: any) {
    return this.opsService.downloadDocumentRequestFile(id, user);
  }

  @Delete('document-requests/:id')
  @RequirePermission('employee_registration.employee_document_request.delete')
  async deleteDocumentRequest(@Param('id') id: string) {
    return this.opsService.deleteDocumentRequest(id);
  }

  // Self-Service Portal (Staff user view + Admin ESS preview)
  @Get('self-service/overview')
  @ApiOperation({ summary: 'Employee Self Service Portal overview (profile, Form 16 requests, uploaded documents, policies, tasks)' })
  @RequirePermission('employee_registration.employee_document_request.view')
  async getSelfServiceOverview(@CurrentUser() user: any) {
    return this.opsService.getSelfServiceOverview(user);
  }

  @Post('self-service/document-requests')
  @RequirePermission('employee_registration.employee_document_request.create')
  async createSelfServiceDocumentRequest(@Body() dto: CreateDocumentRequestDto, @CurrentUser() user: any) {
    return this.opsService.createDocumentRequest({ ...dto, employee_id: undefined }, user);
  }

  @Post('self-service/documents')
  @RequirePermission('employee_registration.employee_document_request.create')
  async uploadSelfServiceDocument(@Body() dto: UploadPersonDocumentDto, @CurrentUser() user: any) {
    return this.opsService.uploadSelfServicePersonDocument(dto, user);
  }

  @Get('self-service/budget-requests')
  @ApiOperation({ summary: 'Budget Request - Staff self-service user view' })
  @RequirePermission('employee_registration.budget_request.view')
  async listSelfServiceBudgetRequests(@CurrentUser() user: any) {
    return this.opsService.listBudgetRequests({ requested_by: user?.userId });
  }

  @Post('self-service/budget-requests')
  @RequirePermission('employee_registration.budget_request.create')
  async createSelfServiceBudgetRequest(@Body() dto: CreateBudgetRequestDto, @CurrentUser() user: any) {
    return this.opsService.createBudgetRequest(dto, user?.userId);
  }

  // =========================================================================
  // 8. COMPLAINTS & ACTIONS (incident_report & disciplinary_case)
  // =========================================================================

  @Get('incident-reports/export')
  @RequirePermission('employee_registration.incident_report.export')
  async exportIncidentReports(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.opsService.exportIncidentReports(query, user?.userId);
  }

  @Get('incident-reports')
  @RequirePermission('employee_registration.incident_report.view')
  async listIncidentReports(
    @Query('status') status?: string,
    @Query('category') category?: string,
    @Query('against_employee_id') against_employee_id?: string
  ) {
    return this.opsService.listIncidentReports({ status, category, against_employee_id });
  }

  @Get('incident-reports/:id')
  @RequirePermission('employee_registration.incident_report.view')
  async getIncidentReport(@Param('id') id: string) {
    return this.opsService.getIncidentReport(id);
  }

  @Post('incident-reports')
  @RequirePermission('employee_registration.incident_report.create')
  async createIncidentReport(@Body() dto: CreateIncidentReportDto, @CurrentUser() user: any) {
    return this.opsService.createIncidentReport(dto, user?.userId);
  }

  @Put('incident-reports/:id')
  @RequirePermission('employee_registration.incident_report.update')
  async updateIncidentReport(@Param('id') id: string, @Body() dto: UpdateIncidentReportDto) {
    return this.opsService.updateIncidentReport(id, dto);
  }

  @Post('incident-reports/:id/escalate')
  @ApiOperation({ summary: 'Escalate an incident report into a formal disciplinary_case' })
  @RequirePermission('employee_registration.disciplinary_case.create')
  async escalateIncident(
    @Param('id') id: string,
    @Body() body: { summary?: string },
    @CurrentUser() user: any
  ) {
    return this.opsService.escalateIncidentToDisciplinaryCase(id, body?.summary, user?.userId);
  }

  @Delete('incident-reports/:id')
  @RequirePermission('employee_registration.incident_report.delete')
  async deleteIncidentReport(@Param('id') id: string) {
    return this.opsService.deleteIncidentReport(id);
  }

  @Get('disciplinary-cases/export')
  @RequirePermission('employee_registration.disciplinary_case.export')
  async exportDisciplinaryCases(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.opsService.exportDisciplinaryCases(query, user?.userId);
  }

  @Get('disciplinary-cases')
  @RequirePermission('employee_registration.disciplinary_case.view')
  async listDisciplinaryCases(@Query('status') status?: string) {
    return this.opsService.listDisciplinaryCases({ status });
  }

  @Get('disciplinary-cases/:id')
  @RequirePermission('employee_registration.disciplinary_case.view')
  async getDisciplinaryCase(@Param('id') id: string) {
    return this.opsService.getDisciplinaryCase(id);
  }

  @Post('disciplinary-cases')
  @RequirePermission('employee_registration.disciplinary_case.create')
  async createDisciplinaryCase(@Body() dto: CreateDisciplinaryCaseDto, @CurrentUser() user: any) {
    return this.opsService.createDisciplinaryCase(dto, user?.userId);
  }

  @Put('disciplinary-cases/:id')
  @RequirePermission('employee_registration.disciplinary_case.update')
  async updateDisciplinaryCase(@Param('id') id: string, @Body() dto: UpdateDisciplinaryCaseDto) {
    return this.opsService.updateDisciplinaryCase(id, dto);
  }

  @Delete('disciplinary-cases/:id')
  @RequirePermission('employee_registration.disciplinary_case.delete')
  async deleteDisciplinaryCase(@Param('id') id: string) {
    return this.opsService.deleteDisciplinaryCase(id);
  }

  // =========================================================================
  // 9. HEALTH CHECKUP RECORDS (health_checkup)
  // =========================================================================

  @Get('health-checkups/export')
  @RequirePermission('employee_registration.health_checkup.export')
  async exportHealthCheckups(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.opsService.exportHealthCheckups(query, user?.userId);
  }

  @Get('health-checkups')
  @RequirePermission('employee_registration.health_checkup.view')
  async listHealthCheckups(
    @Query('fitness') fitness?: string,
    @Query('person_id') person_id?: string
  ) {
    return this.opsService.listHealthCheckups({ fitness, person_id });
  }

  @Get('health-checkups/:id')
  @RequirePermission('employee_registration.health_checkup.view')
  async getHealthCheckup(@Param('id') id: string) {
    return this.opsService.getHealthCheckup(id);
  }

  @Post('health-checkups')
  @RequirePermission('employee_registration.health_checkup.create')
  async createHealthCheckup(@Body() dto: CreateHealthCheckupDto) {
    return this.opsService.createHealthCheckup(dto);
  }

  @Put('health-checkups/:id')
  @RequirePermission('employee_registration.health_checkup.update')
  async updateHealthCheckup(@Param('id') id: string, @Body() dto: UpdateHealthCheckupDto) {
    return this.opsService.updateHealthCheckup(id, dto);
  }

  @Delete('health-checkups/:id')
  @RequirePermission('employee_registration.health_checkup.delete')
  async deleteHealthCheckup(@Param('id') id: string) {
    return this.opsService.deleteHealthCheckup(id);
  }

  // =========================================================================
  // 10. HR POLICY MANAGEMENT, POLICY APPROVAL & ACKNOWLEDGEMENTS
  // =========================================================================

  @Get('hr-policies/export')
  @RequirePermission('employee_registration.hr_policy.export')
  async exportHrPolicies(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.opsService.exportHrPolicies(query, user?.userId);
  }

  @Get('hr-policies')
  @RequirePermission('employee_registration.hr_policy.view')
  async listHrPolicies(
    @Query('status') status?: string,
    @Query('search') search?: string,
    @CurrentUser() user?: any
  ) {
    return this.opsService.listHrPolicies({ status, search }, user);
  }

  @Get('hr-policies/:id')
  @RequirePermission('employee_registration.hr_policy.view')
  async getHrPolicy(@Param('id') id: string) {
    return this.opsService.getHrPolicy(id);
  }

  @Post('hr-policies')
  @RequirePermission('employee_registration.hr_policy.create')
  async createHrPolicy(@Body() dto: CreateHrPolicyDto, @CurrentUser() user: any) {
    return this.opsService.createHrPolicy(dto, user?.userId);
  }

  @Put('hr-policies/:id')
  @RequirePermission('employee_registration.hr_policy.update')
  async updateHrPolicy(@Param('id') id: string, @Body() dto: UpdateHrPolicyDto) {
    return this.opsService.updateHrPolicy(id, dto);
  }

  @Post('hr-policies/:id/review')
  @ApiOperation({ summary: 'Policy Approval decision (approve / reject) via shared workflow engine' })
  @RequirePermission('employee_registration.hr_policy.approve')
  async reviewHrPolicy(
    @Param('id') id: string,
    @Body() dto: WorkflowDecisionDto,
    @CurrentUser() user: any
  ) {
    return this.opsService.reviewHrPolicy(id, dto, user?.userId);
  }

  @Post('hr-policies/:id/acknowledge')
  @ApiOperation({ summary: 'Employee acknowledgement of an approved HR policy' })
  @RequirePermission('employee_registration.policy_acknowledgement.create')
  async acknowledgePolicy(
    @Param('id') id: string,
    @Body() body: { employee_id?: string },
    @CurrentUser() user: any
  ) {
    return this.opsService.acknowledgePolicy(id, body?.employee_id, user);
  }

  @Delete('hr-policies/:id')
  @RequirePermission('employee_registration.hr_policy.delete')
  async deleteHrPolicy(@Param('id') id: string) {
    return this.opsService.deleteHrPolicy(id);
  }

  @Get('policy-acknowledgements/export')
  @RequirePermission('employee_registration.policy_acknowledgement.export')
  async exportPolicyAcknowledgements(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.opsService.exportPolicyAcknowledgements(query, user?.userId);
  }

  @Get('policy-acknowledgements')
  @RequirePermission('employee_registration.policy_acknowledgement.view')
  async listPolicyAcknowledgements(
    @Query('policy_id') policy_id?: string,
    @Query('employee_id') employee_id?: string
  ) {
    return this.opsService.listPolicyAcknowledgements({ policy_id, employee_id });
  }

  // =========================================================================
  // 11. RECRUITMENT REQUESTS & STAFF REQUISITIONS (recruitment_request)
  // =========================================================================

  @Get('recruitment-requests/export')
  @RequirePermission('employee_registration.recruitment_request.export')
  async exportRecruitmentRequests(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.opsService.exportRecruitmentRequests(query, user?.userId);
  }

  @Get('recruitment-requests')
  @RequirePermission('employee_registration.recruitment_request.view')
  async listRecruitmentRequests(
    @Query('kind') kind?: string,
    @Query('status') status?: string,
    @Query('department_id') department_id?: string
  ) {
    return this.opsService.listRecruitmentRequests({ kind, status, department_id });
  }

  @Get('recruitment-requests/:id')
  @RequirePermission('employee_registration.recruitment_request.view')
  async getRecruitmentRequest(@Param('id') id: string) {
    return this.opsService.getRecruitmentRequest(id);
  }

  @Post('recruitment-requests')
  @RequirePermission('employee_registration.recruitment_request.create')
  async createRecruitmentRequest(@Body() dto: CreateRecruitmentRequestDto, @CurrentUser() user: any) {
    return this.opsService.createRecruitmentRequest(dto, user?.userId);
  }

  @Put('recruitment-requests/:id')
  @RequirePermission('employee_registration.recruitment_request.update')
  async updateRecruitmentRequest(@Param('id') id: string, @Body() dto: UpdateRecruitmentRequestDto) {
    return this.opsService.updateRecruitmentRequest(id, dto);
  }

  @Post('recruitment-requests/:id/review')
  @ApiOperation({ summary: 'Approve or reject Employee Recruitment Request / Staff Requisition via workflow engine' })
  @RequirePermission('employee_registration.recruitment_request.approve')
  async reviewRecruitmentRequest(
    @Param('id') id: string,
    @Body() dto: WorkflowDecisionDto,
    @CurrentUser() user: any
  ) {
    return this.opsService.reviewRecruitmentRequest(id, dto, user?.userId);
  }

  @Delete('recruitment-requests/:id')
  @RequirePermission('employee_registration.recruitment_request.delete')
  async deleteRecruitmentRequest(@Param('id') id: string) {
    return this.opsService.deleteRecruitmentRequest(id);
  }

  // =========================================================================
  // 12. BUDGET REQUESTS (budget_request)
  // =========================================================================

  @Post('budget-requests/import')
  @RequirePermission('employee_registration.budget_request.import')
  async importBudgetRequests(@Body() dto: ImportCsvRowsDto, @CurrentUser() user: any) {
    return this.opsService.importBudgetRequests(dto, user?.userId);
  }

  @Get('budget-requests/export')
  @RequirePermission('employee_registration.budget_request.export')
  async exportBudgetRequests(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.opsService.exportBudgetRequests(query, user?.userId);
  }

  @Get('budget-requests')
  @RequirePermission('employee_registration.budget_request.view')
  async listBudgetRequests(
    @Query('status') status?: string,
    @Query('head') head?: string,
    @Query('department_id') department_id?: string,
    @Query('academic_year_id') academic_year_id?: string
  ) {
    return this.opsService.listBudgetRequests({ status, head, department_id, academic_year_id });
  }

  @Get('budget-requests/:id')
  @RequirePermission('employee_registration.budget_request.view')
  async getBudgetRequest(@Param('id') id: string) {
    return this.opsService.getBudgetRequest(id);
  }

  @Post('budget-requests')
  @RequirePermission('employee_registration.budget_request.create')
  async createBudgetRequest(@Body() dto: CreateBudgetRequestDto, @CurrentUser() user: any) {
    return this.opsService.createBudgetRequest(dto, user?.userId);
  }

  @Put('budget-requests/:id')
  @RequirePermission('employee_registration.budget_request.update')
  async updateBudgetRequest(@Param('id') id: string, @Body() dto: UpdateBudgetRequestDto) {
    return this.opsService.updateBudgetRequest(id, dto);
  }

  @Post('budget-requests/:id/review')
  @ApiOperation({ summary: 'Approve, partially approve, or reject a Budget Request via workflow engine' })
  @RequirePermission('employee_registration.budget_request.approve')
  async reviewBudgetRequest(
    @Param('id') id: string,
    @Body() dto: WorkflowDecisionDto,
    @CurrentUser() user: any
  ) {
    return this.opsService.reviewBudgetRequest(id, dto, user?.userId);
  }

  @Delete('budget-requests/:id')
  @RequirePermission('employee_registration.budget_request.delete')
  async deleteBudgetRequest(@Param('id') id: string) {
    return this.opsService.deleteBudgetRequest(id);
  }

  // =========================================================================
  // 13. ACTIVITY LOGS (audit_log) & REPORTS + EDITABLE PRINT DOCUMENT TEMPLATE
  // =========================================================================

  @Get('activity-logs/export')
  @ApiOperation({ summary: 'Export Activity Logs List (including Student Logs filter)' })
  @RequirePermission('employee_registration.employee.export')
  async exportActivityLogs(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.coreService.exportActivityLogs(query, user?.userId);
  }

  @Get('activity-logs')
  @ApiOperation({ summary: 'Activity Logs with action, date, search, and Student Logs scope filters' })
  @RequirePermission('employee_registration.employee.view')
  async listActivityLogs(
    @Query('search') search?: string,
    @Query('action') action?: string,
    @Query('log_scope') log_scope?: 'employee' | 'student' | 'all',
    @Query('from_date') from_date?: string,
    @Query('to_date') to_date?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string
  ) {
    return this.coreService.listActivityLogs({
      search,
      action,
      log_scope,
      from_date,
      to_date,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('reports/registered-employees')
  @ApiOperation({ summary: 'Registered Employee Report' })
  @RequirePermission('employee_registration.employee.view')
  async getRegisteredEmployeeReport(@Query() query: Record<string, any>) {
    return this.coreService.getRegisteredEmployeeReport(query);
  }

  @Get('reports/joined-relieved/export')
  @RequirePermission('employee_registration.employee.export')
  async exportJoinedRelievedReport(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.coreService.exportJoinedRelievedReport(query, user?.userId);
  }

  @Get('reports/joined-relieved')
  @ApiOperation({ summary: 'Joined / Relieved Employee Analysis Report' })
  @RequirePermission('employee_registration.employee.view')
  async getJoinedRelievedReport(
    @Query('from_date') from_date?: string,
    @Query('to_date') to_date?: string,
    @Query('department_id') department_id?: string,
    @Query('staff_type') staff_type?: string
  ) {
    return this.coreService.getJoinedRelievedReport({ from_date, to_date, department_id, staff_type });
  }

  @Get('reports/location/export')
  @RequirePermission('employee_registration.employee.export')
  async exportLocationReport(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.coreService.exportLocationReport(query, user?.userId);
  }

  @Get('reports/location')
  @ApiOperation({ summary: 'Registered Employee Location Report with District, Taluka, and City/Village filtering' })
  @RequirePermission('employee_registration.employee.view')
  async getLocationReport(
    @Query('district') district?: string,
    @Query('taluka') taluka?: string,
    @Query('city') city?: string,
    @Query('staff_type') staff_type?: string,
    @Query('department_id') department_id?: string
  ) {
    return this.coreService.getLocationReport({ district, taluka, city, staff_type, department_id });
  }

  @Get('templates/print')
  @ApiOperation({ summary: 'Get editable document_template for Employee Registration printouts' })
  @RequirePermission('employee_registration.employee.view')
  async getPrintTemplate() {
    return this.opsService.getPrintTemplate();
  }

  @Put('templates/print')
  @ApiOperation({ summary: 'Update editable document_template for Employee Registration printouts' })
  @RequirePermission('employee_registration.settings.configure')
  async updatePrintTemplate(@Body() dto: UpdateEmployeePrintTemplateDto) {
    return this.opsService.updatePrintTemplate(dto);
  }

  @Post('templates/render-pdf')
  @ApiOperation({ summary: 'Render Activity Logs or Employee Report print template to PDF worker job (export_job)' })
  @RequirePermission('employee_registration.employee.export')
  async renderPdfPrintJob(@Body() dto: RenderEmployeePdfDto, @CurrentUser() user: any) {
    return this.opsService.renderPdfPrintJob(dto, user?.userId);
  }
}
