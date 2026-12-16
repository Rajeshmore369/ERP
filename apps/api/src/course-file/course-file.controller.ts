import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { RequireModule } from '../common/decorators/require-module.decorator.js';
import { RequirePermission } from '../common/decorators/require-permission.decorator.js';
import { CourseFileService } from './course-file.service.js';
import {
  CfCompleteCourseFileDto,
  CfConfigureStudentListTogglesDto,
  CfImportCsvDto,
  CfPrintDto,
  CfSaveScreenPreferenceDto,
  CfSwitchAttainmentReportModeDto,
  CfUpdateSettingsDto,
  CfUploadFileDto,
  CfUpsertCourseFileDto,
  CfUpsertDocTemplateDto,
  CfUpsertEntryDto,
  CfUpsertTemplateDto,
  CfUpsertTemplateItemDto,
  CfVerifyCourseFileDto,
} from './dto/course-file.dto.js';

@ApiTags('Course file')
@ApiBearerAuth()
@RequireModule('course_file')
@Controller('course-file')
export class CourseFileController {
  constructor(private readonly core: CourseFileService) {}

  // =========================================================================
  // 1. MODULE OVERVIEW
  // =========================================================================

  @Get('overview')
  @ApiOperation({
    summary:
      'Course File Module Overview KPIs, report catalog, Course In-Charge display settings, terminology dictionary, page numbering notice, and lookups',
  })
  @RequirePermission('course_file.course_file.view')
  async getOverview(@Query() query: Record<string, any>) {
    return this.core.getOverview(query);
  }

  // =========================================================================
  // 2. TEMPLATE MANAGEMENT (course_file_template)
  // =========================================================================

  @Get('templates/import/template')
  @ApiOperation({ summary: 'Download CSV import template for Course File Templates' })
  @RequirePermission('course_file.course_file_template.view')
  async downloadTemplatesImportCsv(@Res({ passthrough: true }) res: Response) {
    const csv = this.core.getTemplatesImportTemplate();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="course_file_templates_import.csv"');
    return csv;
  }

  @Post('templates/import')
  @ApiOperation({ summary: 'Bulk import Course File Templates and items via CSV' })
  @RequirePermission('course_file.course_file_template.import')
  async importTemplates(@Body() dto: CfImportCsvDto, @CurrentUser() user: any) {
    return this.core.importTemplatesCsv(dto, user);
  }

  @Get('templates/export')
  @ApiOperation({ summary: 'Export Course File Templates matching filters as CSV' })
  @RequirePermission('course_file.course_file_template.export')
  async exportTemplates(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.core.exportTemplatesCsv(query, user);
  }

  @Get('templates')
  @ApiOperation({ summary: 'List Course File Templates with search, active filter, and pagination' })
  @RequirePermission('course_file.course_file_template.view')
  async listTemplates(@Query() query: Record<string, any>) {
    return this.core.listTemplates(query);
  }

  @Get('templates/:id')
  @ApiOperation({ summary: 'Get Course File Template with ordered report and upload items' })
  @RequirePermission('course_file.course_file_template.view')
  async getTemplate(@Param('id') id: string) {
    return this.core.getTemplate(id);
  }

  @Post('templates')
  @ApiOperation({ summary: 'Create Course File Template with optional items' })
  @RequirePermission('course_file.course_file_template.create')
  async createTemplate(@Body() dto: CfUpsertTemplateDto) {
    return this.core.upsertTemplate(dto);
  }

  @Put('templates/:id')
  @ApiOperation({ summary: 'Update Course File Template and synchronize report/upload items' })
  @RequirePermission('course_file.course_file_template.update')
  async updateTemplate(@Param('id') id: string, @Body() dto: CfUpsertTemplateDto) {
    return this.core.upsertTemplate(dto, id);
  }

  @Delete('templates/:id')
  @ApiOperation({ summary: 'Delete or deactivate Course File Template' })
  @RequirePermission('course_file.course_file_template.delete')
  async deleteTemplate(@Param('id') id: string) {
    return this.core.deleteTemplate(id);
  }

  // =========================================================================
  // 3. TEMPLATE ITEMS & CONFIGURABLE REPORT COLUMNS (course_file_template_item)
  // =========================================================================

  @Get('template-items/export')
  @ApiOperation({ summary: 'Export Course File Template Items as CSV' })
  @RequirePermission('course_file.course_file_template_item.export')
  async exportTemplateItems(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.core.exportTemplateItemsCsv(query, user);
  }

  @Get('template-items')
  @ApiOperation({ summary: 'List Course File Template Items with filters and pagination' })
  @RequirePermission('course_file.course_file_template_item.view')
  async listTemplateItems(@Query() query: Record<string, any>) {
    return this.core.listTemplateItems(query);
  }

  @Get('template-items/:id')
  @ApiOperation({ summary: 'Get Course File Template Item details and column configuration' })
  @RequirePermission('course_file.course_file_template_item.view')
  async getTemplateItem(@Param('id') id: string) {
    return this.core.getTemplateItem(id);
  }

  @Post('template-items')
  @ApiOperation({ summary: 'Add Report or Upload Item to Template with configurable columns' })
  @RequirePermission('course_file.course_file_template_item.create')
  async createTemplateItem(@Body() dto: CfUpsertTemplateItemDto) {
    return this.core.upsertTemplateItem(dto);
  }

  @Put('template-items/:id')
  @ApiOperation({ summary: 'Modify Report or Upload Item on Template (title, sequence, configurable columns, parameters)' })
  @RequirePermission('course_file.course_file_template_item.update')
  async updateTemplateItem(@Param('id') id: string, @Body() dto: CfUpsertTemplateItemDto) {
    return this.core.upsertTemplateItem(dto, id);
  }

  @Put('template-items/:id/student-list-toggles')
  @ApiOperation({ summary: 'Student List Report – Toggle-Based Column Control configuration' })
  @RequirePermission('course_file.course_file_template_item.update')
  async configureStudentListToggles(
    @Param('id') id: string,
    @Body() dto: CfConfigureStudentListTogglesDto
  ) {
    return this.core.configureStudentListColumnToggles(id, dto);
  }

  @Put('template-items/:id/attainment-mode')
  @ApiOperation({
    summary:
      'Switch between Course-wise CO Attainment Report (alternative) and Full Outcome Attainment Report with parameters',
  })
  @RequirePermission('course_file.course_file_template_item.update')
  async switchAttainmentMode(
    @Param('id') id: string,
    @Body() dto: CfSwitchAttainmentReportModeDto
  ) {
    return this.core.switchAttainmentReportMode(id, dto);
  }

  @Delete('template-items/:id')
  @ApiOperation({ summary: 'Delete Report or Upload Item from Template' })
  @RequirePermission('course_file.course_file_template_item.delete')
  async deleteTemplateItem(@Param('id') id: string) {
    return this.core.deleteTemplateItem(id);
  }

  // =========================================================================
  // 4. COURSE FILES (course_file), LIVE ITEM REPORTS & COMPLETION CERTIFICATE
  // =========================================================================

  @Get('files/import/template')
  @ApiOperation({ summary: 'Download CSV import template for Course Files' })
  @RequirePermission('course_file.course_file.view')
  async downloadCourseFilesImportCsv(@Res({ passthrough: true }) res: Response) {
    const csv = this.core.getCourseFilesImportTemplate();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="course_files_import_template.csv"');
    return csv;
  }

  @Post('files/import')
  @ApiOperation({ summary: 'Bulk import Course File assignments via CSV' })
  @RequirePermission('course_file.course_file.import')
  async importCourseFiles(@Body() dto: CfImportCsvDto, @CurrentUser() user: any) {
    return this.core.importCourseFilesCsv(dto, user);
  }

  @Get('files/export')
  @ApiOperation({ summary: 'Export Course Files matching on-screen filters as CSV' })
  @RequirePermission('course_file.course_file.export')
  async exportCourseFiles(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.core.exportCourseFilesCsv(query, user);
  }

  @Get('files')
  @ApiOperation({ summary: 'List Course Files with search, filters, checklist progress, and pagination' })
  @RequirePermission('course_file.course_file.view')
  async listCourseFiles(@Query() query: Record<string, any>) {
    return this.core.listCourseFiles(query);
  }

  @Get('files/:id')
  @ApiOperation({
    summary:
      'Get Course File dossier with Course In-Charge formatted display, checklist items, completion status, and certificate info',
  })
  @RequirePermission('course_file.course_file.view')
  async getCourseFile(@Param('id') id: string) {
    return this.core.getCourseFile(id);
  }

  @Get('files/:id/items/:itemId/report')
  @ApiOperation({
    summary:
      'Generate live Course File section report (Student List, Syllabus Total Sessions, Attendance A/P, CO-PO Natural Order & Justification, Section/Sub-Section Questions, Result Analysis + Question-Wise Attainment, Slow vs Advance Learners, CO Attainment, Faculty-Only Mentoring)',
  })
  @RequirePermission('course_file.course_file.view')
  async getGeneratedItemReport(
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Query() query: Record<string, any>
  ) {
    return this.core.generateItemReport(id, itemId, query);
  }

  @Post('files')
  @ApiOperation({ summary: 'Create Course File for a Course Offering and Template' })
  @RequirePermission('course_file.course_file.create')
  async createCourseFile(@Body() dto: CfUpsertCourseFileDto, @CurrentUser() user: any) {
    return this.core.upsertCourseFile(dto, user);
  }

  @Put('files/:id')
  @ApiOperation({ summary: 'Update Course File offering, template, or faculty in-charge' })
  @RequirePermission('course_file.course_file.update')
  async updateCourseFile(
    @Param('id') id: string,
    @Body() dto: CfUpsertCourseFileDto,
    @CurrentUser() user: any
  ) {
    return this.core.upsertCourseFile(dto, user, id);
  }

  @Post('files/:id/complete')
  @ApiOperation({
    summary:
      'Complete Course File and issue numbered Course Work File Completion Certificate (Business Rule: requires every item to have a report or upload)',
  })
  @RequirePermission('course_file.course_file.update')
  async completeCourseFile(
    @Param('id') id: string,
    @Body() dto: CfCompleteCourseFileDto,
    @CurrentUser() user: any
  ) {
    return this.core.completeCourseFile(id, dto, user);
  }

  @Post('files/:id/verify')
  @ApiOperation({ summary: 'Verify completed Course File or reopen for revision (HOD / Admin)' })
  @RequirePermission('course_file.course_file.approve')
  async verifyCourseFile(
    @Param('id') id: string,
    @Body() dto: CfVerifyCourseFileDto,
    @CurrentUser() user: any
  ) {
    return this.core.verifyCourseFile(id, dto, user);
  }

  @Delete('files/:id')
  @ApiOperation({ summary: 'Delete Course File' })
  @RequirePermission('course_file.course_file.delete')
  async deleteCourseFile(@Param('id') id: string) {
    return this.core.deleteCourseFile(id);
  }

  // =========================================================================
  // 5. COURSE FILE ENTRIES & EVIDENCE UPLOADS (course_file_entry)
  // =========================================================================

  @Post('upload-file')
  @ApiOperation({ summary: 'Upload Course File evidence attachment into stored_file' })
  @RequirePermission('course_file.course_file_entry.create')
  async uploadEvidenceFile(@Body() dto: CfUploadFileDto, @CurrentUser() user: any) {
    return this.core.uploadFile(dto, user);
  }

  @Get('entries/export')
  @ApiOperation({ summary: 'Export Course File Entries as CSV' })
  @RequirePermission('course_file.course_file_entry.export')
  async exportEntries(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.core.exportEntriesCsv(query, user);
  }

  @Get('entries')
  @ApiOperation({ summary: 'List Course File Entries with filters and pagination' })
  @RequirePermission('course_file.course_file_entry.view')
  async listEntries(@Query() query: Record<string, any>) {
    return this.core.listEntries(query);
  }

  @Get('entries/:id')
  @ApiOperation({ summary: 'Get Course File Entry details' })
  @RequirePermission('course_file.course_file_entry.view')
  async getEntry(@Param('id') id: string) {
    return this.core.getEntry(id);
  }

  @Post('entries')
  @ApiOperation({ summary: 'Upload file or save notes for a Course File Checklist Item' })
  @RequirePermission('course_file.course_file_entry.create')
  async createEntry(@Body() dto: CfUpsertEntryDto, @CurrentUser() user: any) {
    return this.core.upsertEntry(dto, user);
  }

  @Put('entries/:id')
  @ApiOperation({ summary: 'Update Course File Entry file or notes' })
  @RequirePermission('course_file.course_file_entry.update')
  async updateEntry(
    @Param('id') id: string,
    @Body() dto: CfUpsertEntryDto,
    @CurrentUser() user: any
  ) {
    return this.core.upsertEntry(dto, user, id);
  }

  @Delete('entries/:id')
  @ApiOperation({ summary: 'Delete Course File Entry' })
  @RequirePermission('course_file.course_file_entry.delete')
  async deleteEntry(@Param('id') id: string) {
    return this.core.deleteEntry(id);
  }

  // =========================================================================
  // 6. IMPORT ERRORS, SETTINGS, TERMINOLOGY, DOCUMENT TEMPLATES & PRINT PDF
  // =========================================================================

  @Get('import-jobs/:jobId/errors')
  @ApiOperation({ summary: 'Download CSV validation errors for a course_file import_job' })
  @RequirePermission('course_file.course_file.view')
  async downloadImportJobErrors(
    @Param('jobId') jobId: string,
    @Res({ passthrough: true }) res: Response
  ) {
    const csv = await this.core.getImportJobErrorsCsv(jobId);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="course_file_import_errors_${jobId}.csv"`);
    return csv;
  }

  @Get('settings')
  @ApiOperation({
    summary:
      'Get Course File settings (Course In-Charge display mode, A/P default, Terminology Update dictionary, Page Numbering notice, print templates)',
  })
  @RequirePermission('course_file.course_file.view')
  async getSettings(@CurrentUser() user: any) {
    return this.core.getSettingsBundle(user);
  }

  @Put('settings')
  @ApiOperation({ summary: 'Update Course In-Charge Display Settings, A/P defaults, and Terminology Update labels' })
  @RequirePermission('course_file.settings.configure')
  async updateSettings(@Body() dto: CfUpdateSettingsDto, @CurrentUser() user: any) {
    return this.core.updateSettings(dto, user);
  }

  @Put('screen-preferences')
  @ApiOperation({ summary: 'Save user column chooser and filter preferences for Course File screens' })
  @RequirePermission('course_file.course_file.view')
  async saveScreenPreference(@Body() dto: CfSaveScreenPreferenceDto, @CurrentUser() user: any) {
    return this.core.saveScreenPreference(dto, user);
  }

  @Post('doc-templates')
  @ApiOperation({
    summary:
      'Create or update editable document_template for Consolidated Course File Dossier or Course Work File Completion Certificate',
  })
  @RequirePermission('course_file.settings.configure')
  async upsertDocTemplate(@Body() dto: CfUpsertDocTemplateDto, @CurrentUser() user: any) {
    return this.core.upsertDocTemplate(dto, user);
  }

  @Post('print')
  @ApiOperation({
    summary:
      'Print Consolidated Course File Dossier (section-indexed with page numbering notice), Single Item Report, or Course Work File Completion Certificate PDF',
  })
  @RequirePermission('course_file.course_file.export')
  async printDocument(@Body() dto: CfPrintDto, @CurrentUser() user: any) {
    return this.core.printDocument(dto, user);
  }
}
