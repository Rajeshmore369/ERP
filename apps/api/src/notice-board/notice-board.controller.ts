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
import { NoticeBoardCoreService } from './notice-board-core.service.js';
import { NoticeBoardOperationsService } from './notice-board-operations.service.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { RequirePermission } from '../common/decorators/require-permission.decorator.js';
import { RequireModule } from '../common/decorators/require-module.decorator.js';
import {
  CreateNoticeDto,
  UpdateNoticeDto,
  NoticeApprovalDecisionDto,
  AddNoticeAssigneesDto,
  EditNoticeAssigneesDto,
  ImportNoticeRowsDto,
  CreateNoticeRecipientDto,
  UpdateNoticeRecipientDto,
  CreateNoticeCategoryDto,
  UpdateNoticeCategoryDto,
  AssignNoticeCategoryAccessDto,
  AssignNoticeApproverDto,
  UpdateNoticeTemplateDto,
  PrintNoticesPdfDto,
  SendNoticeDigestDto,
} from './dto/notice-board.dto.js';

@ApiTags('Notice Board')
@ApiBearerAuth()
@RequireModule('notice_board')
@Controller('notice-board')
export class NoticeBoardController {
  constructor(
    private coreService: NoticeBoardCoreService,
    private opsService: NoticeBoardOperationsService
  ) {}

  // =========================================================================
  // 1. OVERVIEW, AUDIENCE OPTIONS & PERSONALISED STUDENT/PARENT/FACULTY FEED
  // =========================================================================

  @Get('overview')
  @ApiOperation({ summary: 'Notice Board Overview, read rate KPIs, category stats & user capabilities' })
  @RequirePermission('notice_board.notice.view')
  async getOverview(@CurrentUser() user: any) {
    return this.coreService.getOverview(user);
  }

  @Get('audience-options')
  @ApiOperation({ summary: 'List postable categories, departments, programs, sections, subgroups, roles, hostels & transport routes' })
  @RequirePermission('notice_board.notice.view')
  async getAudienceOptions(@CurrentUser() user: any) {
    return this.coreService.getAudienceOptions(user);
  }

  @Get('my-notices')
  @ApiOperation({ summary: 'Personalised Notice Board feed for Student Web, Student App, Parent App & Faculty App' })
  @RequirePermission('notice_board.notice.view')
  async getMyNoticesFeed(
    @Query('search') search?: string,
    @Query('category_id') category_id?: string,
    @Query('read_status') read_status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @CurrentUser() user?: any
  ) {
    return this.opsService.getMyNoticesFeed(
      {
        search,
        category_id,
        read_status,
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined,
      },
      user
    );
  }

  // =========================================================================
  // 2. NOTICES CRUD, APPROVAL, READ RECEIPTS, ANALYTICS, ASSIGNEES & IMPORT/EXPORT
  // =========================================================================

  @Get('notices/import/template')
  @ApiOperation({ summary: 'Download CSV import template for Notice Board' })
  @RequirePermission('notice_board.notice.import')
  async downloadNoticeImportTemplate(@Res({ passthrough: true }) res: Response) {
    const csv = this.coreService.getNoticeImportTemplate();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="notice_board_import_template.csv"');
    return csv;
  }

  @Post('notices/import')
  @ApiOperation({ summary: 'Import notices via import_job with validation errors and downloadable error CSV' })
  @RequirePermission('notice_board.notice.import')
  async importNotices(@Body() dto: ImportNoticeRowsDto, @CurrentUser() user: any) {
    return this.coreService.importNotices(dto, user);
  }

  @Get('imports/:jobId')
  @ApiOperation({ summary: 'Get status and validation summary of a notice_board import_job' })
  @RequirePermission('notice_board.notice.view')
  async getImportJob(@Param('jobId') jobId: string) {
    return this.coreService.getImportJob(jobId);
  }

  @Get('imports/:jobId/errors')
  @ApiOperation({ summary: 'Download CSV error file for failed rows of a notice_board import_job' })
  @RequirePermission('notice_board.notice.view')
  async downloadImportErrors(@Param('jobId') jobId: string, @Res({ passthrough: true }) res: Response) {
    const csv = await this.coreService.getImportErrorsCsv(jobId);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="notice_import_${jobId}_errors.csv"`);
    return csv;
  }

  @Get('notices/export')
  @ApiOperation({ summary: 'Export Notices CSV matching active screen filters' })
  @RequirePermission('notice_board.notice.export')
  async exportNotices(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.coreService.exportNotices(query, user);
  }

  @Post('notices/send-digest')
  @ApiOperation({ summary: 'Send Resend email digest of published notices using editable email document_template' })
  @RequirePermission('notice_board.notice.export')
  async sendEmailDigest(@Body() dto: SendNoticeDigestDto) {
    return this.opsService.sendEmailDigest(dto);
  }

  @Post('print')
  @ApiOperation({ summary: 'Render Notice or Notice Board Report PDF in worker using editable document_template' })
  @RequirePermission('notice_board.notice.export')
  async renderPdfPrintJob(@Body() dto: PrintNoticesPdfDto, @CurrentUser() user: any) {
    return this.opsService.renderPdfPrintJob(dto, user);
  }

  @Get('notices')
  @ApiOperation({ summary: 'List notices with search, category, status, department & audience source filters' })
  @RequirePermission('notice_board.notice.view')
  async listNotices(
    @Query('search') search?: string,
    @Query('category_id') category_id?: string,
    @Query('category') category?: string,
    @Query('status') status?: string,
    @Query('audience_source') audience_source?: string,
    @Query('department_id') department_id?: string,
    @Query('posted_by') posted_by?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortDir') sortDir?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @CurrentUser() user?: any
  ) {
    return this.coreService.listNotices(
      {
        search,
        category_id,
        category,
        status,
        audience_source,
        department_id,
        posted_by,
        sortBy,
        sortDir,
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined,
      },
      user
    );
  }

  @Get('notices/:id/analytics')
  @ApiOperation({ summary: 'Per-notice read receipt analytics (total, read, unread, read %, source & role breakdown)' })
  @RequirePermission('notice_board.notice.view')
  async getNoticeAnalytics(@Param('id') id: string, @CurrentUser() user: any) {
    return this.coreService.getNoticeAnalytics(id, user);
  }

  @Get('notices/:id/assignees')
  @ApiOperation({ summary: 'List resolved notice_recipient assignees for a notice' })
  @RequirePermission('notice_board.notice_recipient.view')
  async listNoticeAssignees(@Param('id') id: string, @CurrentUser() user: any) {
    return this.coreService.listNoticeAssignees(id, user);
  }

  @Post('notices/:id/assignees')
  @ApiOperation({ summary: 'Add individual assignee(s) to a notice' })
  @RequirePermission('notice_board.notice_recipient.create')
  async addNoticeAssignees(
    @Param('id') id: string,
    @Body() dto: AddNoticeAssigneesDto,
    @CurrentUser() user: any
  ) {
    return this.coreService.addNoticeAssignees(id, dto, user);
  }

  @Put('notices/:id/assignees')
  @ApiOperation({ summary: 'Edit / replace assignees or audience of a notice' })
  @RequirePermission('notice_board.notice_recipient.update')
  async editNoticeAssignees(
    @Param('id') id: string,
    @Body() dto: EditNoticeAssigneesDto,
    @CurrentUser() user: any
  ) {
    return this.coreService.editNoticeAssignees(id, dto, user);
  }

  @Delete('notices/:id/assignees/:userId')
  @ApiOperation({ summary: 'Remove assignee from a notice' })
  @RequirePermission('notice_board.notice_recipient.delete')
  async removeNoticeAssignee(
    @Param('id') id: string,
    @Param('userId') userId: string,
    @CurrentUser() user: any
  ) {
    return this.coreService.removeNoticeAssignee(id, userId, user);
  }

  @Post('notices/:id/read')
  @ApiOperation({ summary: 'Record per-recipient read receipt for a notice' })
  @RequirePermission('notice_board.notice.view')
  async markNoticeRead(@Param('id') id: string, @CurrentUser() user: any) {
    return this.coreService.markNoticeRead(id, user);
  }

  @Post('notices/:id/decision')
  @ApiOperation({ summary: 'Approve or Decline a pending_approval notice via workflow engine & approver_assignment' })
  @RequirePermission('notice_board.notice.approve')
  async approveOrDeclineNotice(
    @Param('id') id: string,
    @Body() dto: NoticeApprovalDecisionDto,
    @CurrentUser() user: any
  ) {
    return this.coreService.approveOrDeclineNotice(id, dto, user);
  }

  @Get('notices/:id')
  @ApiOperation({ summary: 'View notice details (optionally recording read receipt when markRead=true)' })
  @RequirePermission('notice_board.notice.view')
  async getNotice(
    @Param('id') id: string,
    @Query('markRead') markRead?: string,
    @CurrentUser() user?: any
  ) {
    return this.coreService.getNotice(id, user, markRead === 'true');
  }

  @Post('notices')
  @ApiOperation({ summary: 'Post Notice (enforcing category posting grant, category approval workflow, audience resolution, push & Resend digest)' })
  @RequirePermission('notice_board.notice.create')
  async createNotice(@Body() dto: CreateNoticeDto, @CurrentUser() user: any) {
    return this.coreService.createNotice(dto, user);
  }

  @Put('notices/:id')
  @ApiOperation({ summary: 'Update Notice details and audience' })
  @RequirePermission('notice_board.notice.update')
  async updateNotice(@Param('id') id: string, @Body() dto: UpdateNoticeDto, @CurrentUser() user: any) {
    return this.coreService.updateNotice(id, dto, user);
  }

  @Delete('notices/:id')
  @ApiOperation({ summary: 'Delete Notice' })
  @RequirePermission('notice_board.notice.delete')
  async deleteNotice(@Param('id') id: string, @CurrentUser() user: any) {
    return this.coreService.deleteNotice(id, user);
  }

  // =========================================================================
  // 3. NOTICE RECIPIENTS DIRECT CRUD & EXPORT (notice_recipient)
  // =========================================================================

  @Get('recipients/export')
  @ApiOperation({ summary: 'Export notice_recipient read receipts CSV' })
  @RequirePermission('notice_board.notice_recipient.export')
  async exportRecipients(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.opsService.exportRecipients(query, user);
  }

  @Get('recipients')
  @ApiOperation({ summary: 'List notice_recipient deliveries and read receipts' })
  @RequirePermission('notice_board.notice_recipient.view')
  async listRecipients(
    @Query('search') search?: string,
    @Query('notice_id') notice_id?: string,
    @Query('user_id') user_id?: string,
    @Query('read_status') read_status?: string,
    @Query('source') source?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortDir') sortDir?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string
  ) {
    return this.opsService.listRecipients({
      search,
      notice_id,
      user_id,
      read_status,
      source,
      sortBy,
      sortDir,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('recipients/:id')
  @ApiOperation({ summary: 'Get single notice_recipient record' })
  @RequirePermission('notice_board.notice_recipient.view')
  async getRecipient(@Param('id') id: string) {
    return this.opsService.getRecipient(id);
  }

  @Post('recipients')
  @ApiOperation({ summary: 'Create notice_recipient assignment' })
  @RequirePermission('notice_board.notice_recipient.create')
  async createRecipient(@Body() dto: CreateNoticeRecipientDto) {
    return this.opsService.createRecipient(dto);
  }

  @Put('recipients/:id')
  @ApiOperation({ summary: 'Update notice_recipient scope or read state' })
  @RequirePermission('notice_board.notice_recipient.update')
  async updateRecipient(@Param('id') id: string, @Body() dto: UpdateNoticeRecipientDto) {
    return this.opsService.updateRecipient(id, dto);
  }

  @Delete('recipients/:id')
  @ApiOperation({ summary: 'Delete notice_recipient assignment' })
  @RequirePermission('notice_board.notice_recipient.delete')
  async deleteRecipient(@Param('id') id: string) {
    return this.opsService.deleteRecipient(id);
  }

  // =========================================================================
  // 4. GRANT ACCESS SETTINGS: CATEGORIES, POSTING GRANTS & APPROVERS
  // =========================================================================

  @Get('grant-access/overview')
  @ApiOperation({ summary: 'Grant Access Overview (categories, approval gates, granted users & approvers)' })
  @RequirePermission('notice_board.settings.configure')
  async getGrantAccessOverview() {
    return this.opsService.getGrantAccessOverview();
  }

  @Get('categories')
  @ApiOperation({ summary: 'List Notice Board categories with search, requires_approval & active filters' })
  @RequirePermission('notice_board.notice.view')
  async listCategories(
    @Query('search') search?: string,
    @Query('requires_approval') requires_approval?: string,
    @Query('is_active') is_active?: string
  ) {
    return this.opsService.listCategories({ search, requires_approval, is_active });
  }

  @Post('categories')
  @ApiOperation({ summary: 'Add Notice Category (lookup_value list_code = notice_category)' })
  @RequirePermission('notice_board.settings.configure')
  async createCategory(@Body() dto: CreateNoticeCategoryDto) {
    return this.opsService.createCategory(dto);
  }

  @Put('categories/:id')
  @ApiOperation({ summary: 'Update Notice Category & approval requirement' })
  @RequirePermission('notice_board.settings.configure')
  async updateCategory(@Param('id') id: string, @Body() dto: UpdateNoticeCategoryDto) {
    return this.opsService.updateCategory(id, dto);
  }

  @Delete('categories/:id')
  @ApiOperation({ summary: 'Delete or deactivate Notice Category' })
  @RequirePermission('notice_board.settings.configure')
  async deleteCategory(@Param('id') id: string) {
    return this.opsService.deleteCategory(id);
  }

  @Get('grants')
  @ApiOperation({ summary: 'List category posting grants with user and category filters' })
  @RequirePermission('notice_board.settings.configure')
  async listCategoryGrants(
    @Query('search') search?: string,
    @Query('category_id') category_id?: string
  ) {
    return this.opsService.listCategoryGrants({ search, category_id });
  }

  @Post('grants')
  @ApiOperation({ summary: 'Assign category posting / editing / deleting access to user or role' })
  @RequirePermission('notice_board.settings.configure')
  async assignCategoryAccess(@Body() dto: AssignNoticeCategoryAccessDto, @CurrentUser() user: any) {
    return this.opsService.assignCategoryAccess(dto, user?.userId);
  }

  @Delete('grants/:id')
  @ApiOperation({ summary: 'Delete User category access grant (Grant Access User Management)' })
  @RequirePermission('notice_board.settings.configure')
  async deleteCategoryGrant(@Param('id') id: string) {
    return this.opsService.deleteCategoryGrant(id);
  }

  @Get('approvers')
  @ApiOperation({ summary: 'List Notice Approval Access assignments (approver_assignment)' })
  @RequirePermission('notice_board.settings.configure')
  async listApproverAssignments(@Query('search') search?: string) {
    return this.opsService.listApproverAssignments(search);
  }

  @Post('approvers')
  @ApiOperation({ summary: 'Assign Notice Approver for specific or all categories' })
  @RequirePermission('notice_board.settings.configure')
  async createApproverAssignment(@Body() dto: AssignNoticeApproverDto) {
    return this.opsService.createApproverAssignment(dto);
  }

  @Delete('approvers/:id')
  @ApiOperation({ summary: 'Remove Notice Approver assignment' })
  @RequirePermission('notice_board.settings.configure')
  async deleteApproverAssignment(@Param('id') id: string) {
    return this.opsService.deleteApproverAssignment(id);
  }

  // =========================================================================
  // 5. REPORTS & EDITABLE DOCUMENT TEMPLATES
  // =========================================================================

  @Get('reports/overview')
  @ApiOperation({ summary: 'Reports Overview & Departmental Notice Summary' })
  @RequirePermission('notice_board.notice.view')
  async getReportsOverview() {
    return this.opsService.getReportsOverview();
  }

  @Get('reports/department-count')
  @ApiOperation({ summary: 'Department wise Notice Count Report' })
  @RequirePermission('notice_board.notice.view')
  async getDepartmentNoticeCountReport(@Query('search') search?: string) {
    return this.opsService.getDepartmentNoticeCountReport(search);
  }

  @Get('reports/department-list')
  @ApiOperation({ summary: 'Department wise Notice List Report' })
  @RequirePermission('notice_board.notice.view')
  async getDepartmentNoticeListReport(
    @Query('department_id') department_id?: string,
    @Query('category_id') category_id?: string,
    @Query('status') status?: string,
    @Query('search') search?: string
  ) {
    return this.opsService.getDepartmentNoticeListReport({
      department_id,
      category_id,
      status,
      search,
    });
  }

  @Get('reports/notices-list')
  @ApiOperation({ summary: 'Master Notices List Report' })
  @RequirePermission('notice_board.notice.view')
  async getNoticesListReport(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.coreService.listNotices(
      {
        ...query,
        page: query.page ? Number(query.page) : 1,
        limit: query.limit ? Number(query.limit) : 100,
      },
      user
    );
  }

  @Get('templates')
  @ApiOperation({ summary: 'List editable print & email digest templates for Notice Board' })
  @RequirePermission('notice_board.notice.view')
  async listTemplates() {
    return this.opsService.listTemplates();
  }

  @Put('templates/:id')
  @ApiOperation({ summary: 'Update editable Notice Board print or email digest template' })
  @RequirePermission('notice_board.settings.configure')
  async updateTemplate(@Param('id') id: string, @Body() dto: UpdateNoticeTemplateDto) {
    return this.opsService.updateTemplate(id, dto);
  }
}
