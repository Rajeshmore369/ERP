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
import type { Request, Response } from 'express';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { RequireModule } from '../common/decorators/require-module.decorator.js';
import { RequirePermission } from '../common/decorators/require-permission.decorator.js';
import { Public } from '../common/decorators/public-route.decorator.js';
import { FormsService } from './forms.service.js';
import {
  CreateFormsCategoryDto,
  UpdateFormsCategoryDto,
  ImportFormsCsvDto,
  CreateFormBuilderDefinitionDto,
  UpdateFormBuilderDefinitionDto,
  CreateLearnerFormAssignmentDto,
  UpdateLearnerFormAssignmentDto,
  SendFormOtpDto,
  VerifyFormOtpDto,
  SubmitFormResponseDto,
  ReviewFormResponseDto,
  UpdateFormsPrintTemplateDto,
} from './dto/forms.dto.js';

@ApiTags('Forms')
@ApiBearerAuth()
@RequireModule('forms')
@Controller('forms')
export class FormsController {
  constructor(private readonly formsService: FormsService) {}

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
  // 1. OVERVIEW & OPTIONS
  // =========================================================================

  @Get('overview')
  @ApiOperation({ summary: 'Forms module KPI summary and builder options' })
  @RequirePermission('forms.form_category.view')
  async getOverview() {
    return this.formsService.getOverview();
  }

  // =========================================================================
  // 2. CATEGORY MANAGEMENT (form_category)
  // =========================================================================

  @Get('categories/import/template')
  @ApiOperation({ summary: 'Download CSV import template for form categories' })
  @RequirePermission('forms.form_category.import')
  async downloadCategoryImportTemplate(@Res({ passthrough: true }) res: Response) {
    const csv = this.formsService.getCategoryImportTemplate();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="forms_category_import_template.csv"');
    return csv;
  }

  @Post('categories/import')
  @ApiOperation({ summary: 'Bulk import form categories from CSV' })
  @RequirePermission('forms.form_category.import')
  async importCategories(@Body() dto: ImportFormsCsvDto, @CurrentUser() user: any) {
    return this.formsService.importCategories(dto, user);
  }

  @Get('categories/export')
  @ApiOperation({ summary: 'Export form categories matching on-screen filters as CSV' })
  @RequirePermission('forms.form_category.export')
  async exportCategories(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.formsService.exportCategories(query, user);
  }

  @Get('categories')
  @ApiOperation({ summary: 'List form categories with search, audience filter, sort, and pagination' })
  @RequirePermission('forms.form_category.view')
  async listCategories(@Query() query: Record<string, any>) {
    return this.formsService.listCategories({
      ...query,
      page: query.page ? Number(query.page) : undefined,
      limit: query.limit ? Number(query.limit) : undefined,
    });
  }

  @Get('categories/:id')
  @ApiOperation({ summary: 'Get form category by ID' })
  @RequirePermission('forms.form_category.view')
  async getCategory(@Param('id') id: string) {
    return this.formsService.getCategory(id);
  }

  @Post('categories')
  @ApiOperation({ summary: 'Create form category' })
  @RequirePermission('forms.form_category.create')
  async createCategory(@Body() dto: CreateFormsCategoryDto) {
    return this.formsService.createCategory(dto);
  }

  @Put('categories/:id')
  @ApiOperation({ summary: 'Update form category' })
  @RequirePermission('forms.form_category.update')
  async updateCategory(@Param('id') id: string, @Body() dto: UpdateFormsCategoryDto) {
    return this.formsService.updateCategory(id, dto);
  }

  @Delete('categories/:id')
  @ApiOperation({ summary: 'Delete or deactivate form category' })
  @RequirePermission('forms.form_category.delete')
  async deleteCategory(@Param('id') id: string) {
    return this.formsService.deleteCategory(id);
  }

  // =========================================================================
  // 3. PUBLIC FORMS & LEARNER FORMS DEFINITIONS (form_definition)
  // =========================================================================

  @Get('definitions/export')
  @ApiOperation({ summary: 'Export public and learner form definitions matching filters as CSV' })
  @RequirePermission('forms.form_definition.export')
  async exportDefinitions(
    @Query() query: Record<string, any>,
    @Req() req: Request,
    @CurrentUser() user: any
  ) {
    return this.formsService.exportFormDefinitions(query, this.getHost(req), user);
  }

  @Get('definitions')
  @ApiOperation({ summary: 'List public and learner form definitions with search, filters, sort, and pagination' })
  @RequirePermission('forms.form_definition.view')
  async listDefinitions(@Query() query: Record<string, any>, @Req() req: Request) {
    return this.formsService.listFormDefinitions(
      {
        ...query,
        page: query.page ? Number(query.page) : undefined,
        limit: query.limit ? Number(query.limit) : undefined,
      },
      this.getHost(req)
    );
  }

  @Get('definitions/:id')
  @ApiOperation({ summary: 'Get form definition with structured JSON schema, slug, and QR metadata' })
  @RequirePermission('forms.form_definition.view')
  async getDefinition(@Param('id') id: string, @Req() req: Request) {
    return this.formsService.getFormDefinition(id, this.getHost(req));
  }

  @Post('definitions')
  @ApiOperation({ summary: 'Create Public Form (auto slug & QR) or Learner Form (sign-in required)' })
  @RequirePermission('forms.form_definition.create')
  async createDefinition(@Body() dto: CreateFormBuilderDefinitionDto, @Req() req: Request) {
    return this.formsService.createFormDefinition(dto, this.getHost(req));
  }

  @Put('definitions/:id')
  @ApiOperation({ summary: 'Update Public Form or Learner Form definition and JSON schema' })
  @RequirePermission('forms.form_definition.update')
  async updateDefinition(
    @Param('id') id: string,
    @Body() dto: UpdateFormBuilderDefinitionDto,
    @Req() req: Request
  ) {
    return this.formsService.updateFormDefinition(id, dto, this.getHost(req));
  }

  @Delete('definitions/:id')
  @ApiOperation({ summary: 'Delete or deactivate form definition' })
  @RequirePermission('forms.form_definition.delete')
  async deleteDefinition(@Param('id') id: string) {
    return this.formsService.deleteFormDefinition(id);
  }

  @Get('definitions/:id/qr')
  @ApiOperation({ summary: 'Get Public Form link and SVG QR code (rejected for learner forms)' })
  @RequirePermission('forms.form_definition.view')
  async getDefinitionQr(@Param('id') id: string, @Req() req: Request) {
    return this.formsService.getPublicFormQr(id, this.getHost(req));
  }

  @Post('definitions/:id/print')
  @ApiOperation({ summary: 'Render Form Definition & QR summary to PDF via editable document_template' })
  @RequirePermission('forms.form_definition.view')
  async printDefinitionPdf(
    @Param('id') id: string,
    @Req() req: Request,
    @CurrentUser() user: any
  ) {
    return this.formsService.printFormDefinitionPdf(id, this.getHost(req), user);
  }

  // =========================================================================
  // 4. LEARNER FORM ASSIGNMENTS (form_assignment)
  // =========================================================================

  @Get('assignments/import/template')
  @ApiOperation({ summary: 'Download CSV import template for learner form assignments' })
  @RequirePermission('forms.form_assignment.import')
  async downloadAssignmentImportTemplate(@Res({ passthrough: true }) res: Response) {
    const csv = this.formsService.getAssignmentImportTemplate();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="forms_assignment_import_template.csv"');
    return csv;
  }

  @Post('assignments/import')
  @ApiOperation({ summary: 'Bulk import learner form assignments from CSV' })
  @RequirePermission('forms.form_assignment.import')
  async importAssignments(@Body() dto: ImportFormsCsvDto, @CurrentUser() user: any) {
    return this.formsService.importAssignments(dto, user);
  }

  @Get('assignments/export')
  @ApiOperation({ summary: 'Export learner form assignments matching filters as CSV' })
  @RequirePermission('forms.form_assignment.export')
  async exportAssignments(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.formsService.exportAssignments(query, user);
  }

  @Get('assignments')
  @ApiOperation({ summary: 'List learner form assignments with search, filters, and pagination' })
  @RequirePermission('forms.form_assignment.view')
  async listAssignments(@Query() query: Record<string, any>) {
    return this.formsService.listAssignments({
      ...query,
      page: query.page ? Number(query.page) : undefined,
      limit: query.limit ? Number(query.limit) : undefined,
    });
  }

  @Get('assignments/:id')
  @ApiOperation({ summary: 'Get learner form assignment by ID' })
  @RequirePermission('forms.form_assignment.view')
  async getAssignment(@Param('id') id: string) {
    return this.formsService.getAssignment(id);
  }

  @Post('assignments')
  @ApiOperation({ summary: 'Assign learner form to students or sections' })
  @RequirePermission('forms.form_assignment.create')
  async createAssignment(@Body() dto: CreateLearnerFormAssignmentDto, @CurrentUser() user: any) {
    return this.formsService.createAssignment(dto, user);
  }

  @Put('assignments/:id')
  @ApiOperation({ summary: 'Update learner form assignment' })
  @RequirePermission('forms.form_assignment.update')
  async updateAssignment(@Param('id') id: string, @Body() dto: UpdateLearnerFormAssignmentDto) {
    return this.formsService.updateAssignment(id, dto);
  }

  @Delete('assignments/:id')
  @ApiOperation({ summary: 'Delete learner form assignment' })
  @RequirePermission('forms.form_assignment.delete')
  async deleteAssignment(@Param('id') id: string) {
    return this.formsService.deleteAssignment(id);
  }

  // =========================================================================
  // 5. IMPORT JOB STATUS & ERROR CSV DOWNLOADS (import_job)
  // =========================================================================

  @Get('imports/:jobId')
  @ApiOperation({ summary: 'Get Forms CSV import job summary' })
  @RequirePermission('forms.form_category.view')
  async getImportJob(@Param('jobId') jobId: string) {
    return this.formsService.getImportJob(jobId);
  }

  @Get('imports/:jobId/errors')
  @ApiOperation({ summary: 'Download CSV error file for failed rows of a Forms import job' })
  @RequirePermission('forms.form_category.view')
  async downloadImportErrors(@Param('jobId') jobId: string, @Res({ passthrough: true }) res: Response) {
    const csv = await this.formsService.getImportErrorsCsv(jobId);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="forms_import_${jobId}_errors.csv"`);
    return csv;
  }

  // =========================================================================
  // 6. PUBLIC FORM RESPONDENT ENDPOINTS (Slug + Optional OTP)
  // =========================================================================

  @Public()
  @Get('public/:slug')
  @ApiOperation({ summary: 'Load public form definition by public slug' })
  async getPublicForm(@Param('slug') slug: string, @Req() req: Request) {
    this.ensureTenant(req);
    return this.formsService.getPublicFormBySlug(slug);
  }

  @Public()
  @Post('public/:slug/otp/send')
  @ApiOperation({ summary: 'Send OTP challenge for public form verification' })
  async sendPublicFormOtp(
    @Param('slug') slug: string,
    @Body() dto: SendFormOtpDto,
    @Req() req: Request
  ) {
    this.ensureTenant(req);
    return this.formsService.sendPublicFormOtp(slug, dto);
  }

  @Public()
  @Post('public/:slug/otp/verify')
  @ApiOperation({ summary: 'Verify OTP challenge before submitting public form' })
  async verifyPublicFormOtp(
    @Param('slug') slug: string,
    @Body() dto: VerifyFormOtpDto,
    @Req() req: Request
  ) {
    this.ensureTenant(req);
    return this.formsService.verifyPublicFormOtp(slug, dto);
  }

  @Public()
  @Post('public/:slug/submit')
  @ApiOperation({ summary: 'Submit response to public form (validates sections, validation & conditional visibility)' })
  async submitPublicForm(
    @Param('slug') slug: string,
    @Body() dto: SubmitFormResponseDto,
    @Req() req: Request
  ) {
    this.ensureTenant(req);
    return this.formsService.submitPublicForm(slug, dto);
  }

  // =========================================================================
  // 7. SIGNED-IN LEARNER FORM ENDPOINTS (Authentication Required)
  // =========================================================================

  @Get('learner/my-forms')
  @ApiOperation({ summary: 'List active learner forms assigned to the signed-in learner' })
  @RequirePermission('forms.form_definition.view')
  async listMyLearnerForms(@CurrentUser() user: any) {
    return this.formsService.listMyLearnerForms(user);
  }

  @Post('learner/:id/submit')
  @ApiOperation({ summary: 'Submit signed-in learner form response' })
  @RequirePermission('forms.form_response.create')
  async submitLearnerForm(
    @Param('id') id: string,
    @Body() dto: SubmitFormResponseDto,
    @CurrentUser() user: any
  ) {
    return this.formsService.submitLearnerForm(id, dto, user);
  }

  // =========================================================================
  // 8. FORM RESPONSES & EDITABLE PRINT TEMPLATES (form_response, document_template)
  // =========================================================================

  @Get('responses/export')
  @ApiOperation({ summary: 'Export form responses matching filters as CSV' })
  @RequirePermission('forms.form_response.export')
  async exportResponses(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.formsService.exportResponses(query, user);
  }

  @Get('responses')
  @ApiOperation({ summary: 'List public and learner form responses with search, filters, and pagination' })
  @RequirePermission('forms.form_response.view')
  async listResponses(@Query() query: Record<string, any>) {
    return this.formsService.listResponses({
      ...query,
      page: query.page ? Number(query.page) : undefined,
      limit: query.limit ? Number(query.limit) : undefined,
    });
  }

  @Get('responses/:id')
  @ApiOperation({ summary: 'Get form response details by ID' })
  @RequirePermission('forms.form_response.view')
  async getResponse(@Param('id') id: string) {
    return this.formsService.getResponse(id);
  }

  @Post('responses/:id/review')
  @ApiOperation({ summary: 'Approve or reject form response via shared workflow engine' })
  @RequirePermission('forms.form_response.approve')
  async reviewResponse(
    @Param('id') id: string,
    @Body() dto: ReviewFormResponseDto,
    @CurrentUser() user: any
  ) {
    return this.formsService.reviewResponse(id, dto, user);
  }

  @Post('responses/:id/print')
  @ApiOperation({ summary: 'Render form response to PDF via editable document_template' })
  @RequirePermission('forms.form_response.view')
  async printResponsePdf(@Param('id') id: string, @CurrentUser() user: any) {
    return this.formsService.printResponsePdf(id, user);
  }

  @Delete('responses/:id')
  @ApiOperation({ summary: 'Delete form response' })
  @RequirePermission('forms.form_response.delete')
  async deleteResponse(@Param('id') id: string) {
    return this.formsService.deleteResponse(id);
  }

  @Get('print-templates')
  @ApiOperation({ summary: 'List editable document_template layouts for Forms module' })
  @RequirePermission('forms.form_definition.view')
  async listPrintTemplates() {
    return this.formsService.listPrintTemplates();
  }

  @Put('print-templates/:id')
  @ApiOperation({ summary: 'Update editable document_template header, body, footer, and orientation' })
  @RequirePermission('forms.settings.configure')
  async updatePrintTemplate(@Param('id') id: string, @Body() dto: UpdateFormsPrintTemplateDto) {
    return this.formsService.updatePrintTemplate(id, dto);
  }
}
