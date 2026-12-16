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
import { WorkspaceService } from './workspace.service.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { RequirePermission } from '../common/decorators/require-permission.decorator.js';
import { RequireModule } from '../common/decorators/require-module.decorator.js';
import {
  CreatePlatformAnnouncementDto,
  UpdatePlatformAnnouncementDto,
  CreateBookmarkDto,
  UpdateBookmarkDto,
  ReorderBookmarksDto,
  CreateRecognitionPostDto,
  UpdateRecognitionPostDto,
  ReviewRecognitionPostDto,
  UpdateWorkspaceSettingsDto,
  UpdateWorkspaceTemplateDto,
  RenderWorkspacePdfDto,
  ImportWorkspaceRowsDto,
} from './dto/workspace.dto.js';

@ApiTags('Workspace')
@ApiBearerAuth()
@RequireModule('workspace')
@Controller('workspace')
export class WorkspaceController {
  constructor(private service: WorkspaceService) {}

  // =========================================================================
  // 1. UNIFIED WORKSPACE DASHBOARD & CELEBRATIONS WIDGETS
  // =========================================================================

  @Get('dashboard')
  @ApiOperation({
    summary:
      'Signed-in home page: clickable latest announcements, bookmarks, separate employee & student celebration widgets, quick links, and notifications',
  })
  @RequirePermission('workspace.platform_announcement.view')
  async getDashboard(@CurrentUser() user: any) {
    return this.service.getDashboard(user);
  }

  @Get('celebrations')
  @ApiOperation({ summary: 'Separate Employee and Student Celebration Widgets data' })
  @RequirePermission('workspace.recognition_post.view')
  async getCelebrations(@Query('lookahead_days') lookaheadDays?: string) {
    return this.service.getCelebrations(lookaheadDays ? Number(lookaheadDays) : undefined);
  }

  @Get('people')
  @ApiOperation({ summary: 'Search employees and students in this college for recognition posts' })
  @RequirePermission('workspace.recognition_post.view')
  async listPeople(
    @Query('search') search?: string,
    @Query('person_type') personType?: 'employee' | 'student' | 'all'
  ) {
    return this.service.listPeopleDirectory(search, personType);
  }

  // =========================================================================
  // 2. WORKSPACE SETTINGS (module_setting)
  // =========================================================================

  @Get('settings')
  @ApiOperation({ summary: 'Get Workspace settings including bookmarkLimit (default 20)' })
  @RequirePermission('workspace.platform_announcement.view')
  async getSettings() {
    return this.service.getSettings();
  }

  @Put('settings')
  @ApiOperation({ summary: 'Update Workspace settings including increased bookmark limit' })
  @RequirePermission('workspace.settings.configure')
  async updateSettings(@CurrentUser() user: any, @Body() dto: UpdateWorkspaceSettingsDto) {
    return this.service.updateSettings(dto, user?.userId);
  }

  // =========================================================================
  // 3. PLATFORM ANNOUNCEMENTS (platform_announcement)
  // =========================================================================

  @Get('announcements')
  @ApiOperation({ summary: 'List clickable platform announcements' })
  @RequirePermission('workspace.platform_announcement.view')
  async listAnnouncements(
    @Query('search') search?: string,
    @Query('audience') audience?: string,
    @Query('active_only') activeOnly?: string,
    @Query('sort_by') sortBy?: string,
    @Query('sort_dir') sortDir?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string
  ) {
    return this.service.listAnnouncements({
      search,
      audience,
      activeOnly: activeOnly === 'true',
      sortBy,
      sortDir,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Get('announcements/export')
  @ApiOperation({ summary: 'Export platform announcements matching filters as CSV' })
  @RequirePermission('workspace.platform_announcement.export')
  async exportAnnouncements(
    @CurrentUser() user: any,
    @Query('search') search: string | undefined,
    @Query('audience') audience: string | undefined,
    @Query('active_only') activeOnly: string | undefined,
    @Res() res: Response
  ) {
    const data = await this.service.exportAnnouncements(
      {
        search,
        audience,
        activeOnly: activeOnly === 'true',
      },
      user?.userId
    );
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="platform_announcements.csv"');
    const header = 'id,title,body,link,audience,starts_at,ends_at\n';
    const csv = data
      .map(
        (a: any) =>
          `"${a.id}","${(a.title || '').replace(/"/g, '""')}","${(a.body || '').replace(/"/g, '""')}","${a.link || ''}","${(a.audience || []).join(';')}","${a.starts_at}","${a.ends_at || ''}"`
      )
      .join('\n');
    res.send(header + csv);
  }

  @Get('announcements/:id')
  @ApiOperation({ summary: 'Get single platform announcement' })
  @RequirePermission('workspace.platform_announcement.view')
  async getAnnouncement(@Param('id') id: string) {
    return this.service.getAnnouncement(id);
  }

  @Post('announcements')
  @ApiOperation({ summary: 'Publish platform announcement (platform team only; read-only for colleges)' })
  @RequirePermission('workspace.platform_announcement.create')
  async createAnnouncement(@CurrentUser() user: any, @Body() dto: CreatePlatformAnnouncementDto) {
    return this.service.createAnnouncement(dto, user);
  }

  @Put('announcements/:id')
  @ApiOperation({ summary: 'Update platform announcement (platform team only; read-only for colleges)' })
  @RequirePermission('workspace.platform_announcement.update')
  async updateAnnouncement(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: UpdatePlatformAnnouncementDto
  ) {
    return this.service.updateAnnouncement(id, dto, user);
  }

  @Delete('announcements/:id')
  @ApiOperation({ summary: 'Delete platform announcement (platform team only; read-only for colleges)' })
  @RequirePermission('workspace.platform_announcement.delete')
  async deleteAnnouncement(@CurrentUser() user: any, @Param('id') id: string) {
    return this.service.deleteAnnouncement(id, user);
  }

  // =========================================================================
  // 4. BOOKMARKS (bookmark)
  // =========================================================================

  @Get('bookmarks')
  @ApiOperation({ summary: 'List bookmarks with search, sort, pagination and bookmark limit' })
  @RequirePermission('workspace.bookmark.view')
  async listBookmarks(
    @CurrentUser() user: any,
    @Query('search') search?: string,
    @Query('user_id') userId?: string,
    @Query('sort_by') sortBy?: string,
    @Query('sort_dir') sortDir?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string
  ) {
    return this.service.listBookmarks(user, {
      search,
      userId,
      sortBy,
      sortDir,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 50,
    });
  }

  @Get('bookmarks/export')
  @ApiOperation({ summary: 'Export bookmarks matching filters as CSV' })
  @RequirePermission('workspace.bookmark.export')
  async exportBookmarks(
    @CurrentUser() user: any,
    @Query('search') search: string | undefined,
    @Res() res: Response
  ) {
    const data = await this.service.exportBookmarks(user, search);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="workspace_bookmarks.csv"');
    const header = 'id,title,target,sort_order\n';
    const csv = data
      .map(
        (b: any) =>
          `"${b.id}","${(b.title || '').replace(/"/g, '""')}","${(b.target || '').replace(/"/g, '""')}",${b.sort_order}`
      )
      .join('\n');
    res.send(header + csv);
  }

  @Get('bookmarks/import/template')
  @ApiOperation({ summary: 'Download CSV template for bookmarks import' })
  @RequirePermission('workspace.bookmark.view')
  async downloadBookmarksTemplate(@Res() res: Response) {
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="bookmarks_import_template.csv"');
    res.send(
      'title,target,sort_order\n"Institute Profile","/institute-settings",1\n"Access Management","/access-management",2\n'
    );
  }

  @Post('bookmarks/import')
  @ApiOperation({ summary: 'Import bookmarks in batch (enforces bookmarkLimit from module_setting)' })
  @RequirePermission('workspace.bookmark.create')
  async importBookmarks(@CurrentUser() user: any, @Body() body: ImportWorkspaceRowsDto) {
    return this.service.importBookmarks(body.data, user);
  }

  @Get('bookmarks/import/:jobId/errors')
  @ApiOperation({ summary: 'Download bookmark import validation errors as CSV' })
  @RequirePermission('workspace.bookmark.view')
  async downloadBookmarkImportErrors(@Param('jobId') jobId: string, @Res() res: Response) {
    const job = await this.service.getImportJobErrors(jobId);
    const errs: Array<{ row: number; error: string }> = job.errors || [];
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="bookmark_import_errors_${jobId}.csv"`
    );
    const header = 'row,error\n';
    const csv = errs.map((e) => `${e.row},"${(e.error || '').replace(/"/g, '""')}"`).join('\n');
    res.send(header + csv);
  }

  @Post('bookmarks/reorder')
  @ApiOperation({ summary: 'Reorder current user bookmarks' })
  @RequirePermission('workspace.bookmark.update')
  async reorderBookmarks(@CurrentUser() user: any, @Body() dto: ReorderBookmarksDto) {
    return this.service.reorderBookmarks(dto.orderedIds, user);
  }

  @Get('bookmarks/:id')
  @ApiOperation({ summary: 'Get single bookmark' })
  @RequirePermission('workspace.bookmark.view')
  async getBookmark(@CurrentUser() user: any, @Param('id') id: string) {
    return this.service.getBookmark(id, user);
  }

  @Post('bookmarks')
  @ApiOperation({ summary: 'Pin a new bookmark (checks bookmark_limit module_setting)' })
  @RequirePermission('workspace.bookmark.create')
  async createBookmark(@CurrentUser() user: any, @Body() dto: CreateBookmarkDto) {
    return this.service.createBookmark(dto, user);
  }

  @Put('bookmarks/:id')
  @ApiOperation({ summary: 'Update bookmark title, target, or sort order' })
  @RequirePermission('workspace.bookmark.update')
  async updateBookmark(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: UpdateBookmarkDto
  ) {
    return this.service.updateBookmark(id, dto, user);
  }

  @Delete('bookmarks/:id')
  @ApiOperation({ summary: 'Remove bookmark' })
  @RequirePermission('workspace.bookmark.delete')
  async deleteBookmark(@CurrentUser() user: any, @Param('id') id: string) {
    return this.service.deleteBookmark(id, user);
  }

  // =========================================================================
  // 5. RECOGNITION POSTS (recognition_post)
  // =========================================================================

  @Get('recognition-posts')
  @ApiOperation({ summary: 'List employee and student recognition posts' })
  @RequirePermission('workspace.recognition_post.view')
  async listRecognitionPosts(
    @Query('search') search?: string,
    @Query('kind') kind?: string,
    @Query('status') status?: string,
    @Query('person_type') personType?: 'employee' | 'student' | 'all',
    @Query('sort_by') sortBy?: string,
    @Query('sort_dir') sortDir?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string
  ) {
    return this.service.listRecognitionPosts({
      search,
      kind,
      status,
      personType,
      sortBy,
      sortDir,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Get('recognition-posts/export')
  @ApiOperation({ summary: 'Export recognition posts matching on-screen filters as CSV' })
  @RequirePermission('workspace.recognition_post.export')
  async exportRecognitionPosts(
    @CurrentUser() user: any,
    @Query('search') search: string | undefined,
    @Query('kind') kind: string | undefined,
    @Query('status') status: string | undefined,
    @Query('person_type') personType: 'employee' | 'student' | 'all' | undefined,
    @Res() res: Response
  ) {
    const data = await this.service.exportRecognitionPosts(
      { search, kind, status, personType },
      user?.userId
    );
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="recognition_posts.csv"');
    const header = 'id,person_name,person_type,kind,title,body,status,posted_at\n';
    const csv = data
      .map(
        (r: any) =>
          `"${r.id}","${(r.person_name || '').trim().replace(/"/g, '""')}","${r.person_type}","${r.kind}","${(r.title || '').replace(/"/g, '""')}","${(r.body || '').replace(/"/g, '""')}","${r.status}","${r.posted_at}"`
      )
      .join('\n');
    res.send(header + csv);
  }

  @Get('recognition-posts/import/template')
  @ApiOperation({ summary: 'Download CSV template for recognition posts import' })
  @RequirePermission('workspace.recognition_post.view')
  async downloadRecognitionTemplate(@Res() res: Response) {
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="recognition_posts_import_template.csv"'
    );
    res.send(
      'person_email,kind,title,body\n"faculty1@demo_auto.edu","award","Excellence in Teaching Award","Outstanding student mentorship"\n"student1@demo_auto.edu","appreciation","National Robotics Winner","First place at national inter-collegiate robotics championship"\n'
    );
  }

  @Post('recognition-posts/import')
  @ApiOperation({ summary: 'Import recognition posts in batch with validation' })
  @RequirePermission('workspace.recognition_post.create')
  async importRecognitionPosts(
    @CurrentUser() user: any,
    @Body() body: ImportWorkspaceRowsDto
  ) {
    return this.service.importRecognitionPosts(body.data, user?.userId);
  }

  @Get('recognition-posts/import/:jobId/errors')
  @ApiOperation({ summary: 'Download recognition post import validation errors as CSV' })
  @RequirePermission('workspace.recognition_post.view')
  async downloadRecognitionImportErrors(@Param('jobId') jobId: string, @Res() res: Response) {
    const job = await this.service.getImportJobErrors(jobId);
    const errs: Array<{ row: number; error: string }> = job.errors || [];
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="recognition_import_errors_${jobId}.csv"`
    );
    const header = 'row,error\n';
    const csv = errs.map((e) => `${e.row},"${(e.error || '').replace(/"/g, '""')}"`).join('\n');
    res.send(header + csv);
  }

  @Get('recognition-posts/:id')
  @ApiOperation({ summary: 'Get single recognition post and approval workflow trail' })
  @RequirePermission('workspace.recognition_post.view')
  async getRecognitionPost(@Param('id') id: string) {
    return this.service.getRecognitionPost(id);
  }

  @Post('recognition-posts')
  @ApiOperation({ summary: 'Submit a new recognition post for approval' })
  @RequirePermission('workspace.recognition_post.create')
  async createRecognitionPost(
    @CurrentUser() user: any,
    @Body() dto: CreateRecognitionPostDto
  ) {
    return this.service.createRecognitionPost(dto, user?.userId);
  }

  @Put('recognition-posts/:id')
  @ApiOperation({ summary: 'Update recognition post details' })
  @RequirePermission('workspace.recognition_post.update')
  async updateRecognitionPost(
    @Param('id') id: string,
    @Body() dto: UpdateRecognitionPostDto
  ) {
    return this.service.updateRecognitionPost(id, dto);
  }

  @Post('recognition-posts/:id/approve')
  @ApiOperation({ summary: 'Approve a pending recognition post via workflow engine' })
  @RequirePermission('workspace.recognition_post.approve')
  async approveRecognitionPost(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: ReviewRecognitionPostDto
  ) {
    return this.service.approveRecognitionPost(id, user?.userId, dto?.remark);
  }

  @Post('recognition-posts/:id/decline')
  @ApiOperation({ summary: 'Decline a recognition post via workflow engine' })
  @RequirePermission('workspace.recognition_post.approve')
  async declineRecognitionPost(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: ReviewRecognitionPostDto
  ) {
    return this.service.declineRecognitionPost(id, user?.userId, dto?.remark);
  }

  @Post('recognition-posts/:id/deactivate')
  @ApiOperation({ summary: 'Deactivate an existing recognition post' })
  @RequirePermission('workspace.recognition_post.update')
  async deactivateRecognitionPost(@Param('id') id: string) {
    return this.service.deactivateRecognitionPost(id);
  }

  @Delete('recognition-posts/:id')
  @ApiOperation({ summary: 'Delete recognition post' })
  @RequirePermission('workspace.recognition_post.delete')
  async deleteRecognitionPost(@Param('id') id: string) {
    return this.service.deleteRecognitionPost(id);
  }

  // =========================================================================
  // 6. NOTIFICATIONS (notification)
  // =========================================================================

  @Get('notifications')
  @ApiOperation({ summary: 'List current user notifications in My Workspace' })
  @RequirePermission('workspace.platform_announcement.view')
  async listNotifications(
    @CurrentUser() user: any,
    @Query('unread_only') unreadOnly?: string,
    @Query('module_code') moduleCode?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string
  ) {
    return this.service.listNotifications(user, {
      unreadOnly: unreadOnly === 'true',
      moduleCode,
      search,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Post('notifications/read-all')
  @ApiOperation({ summary: 'Mark all unread notifications as read for current user' })
  @RequirePermission('workspace.platform_announcement.view')
  async markAllNotificationsRead(@CurrentUser() user: any) {
    return this.service.markAllNotificationsRead(user);
  }

  @Post('notifications/:id/read')
  @ApiOperation({ summary: 'Mark single notification as read' })
  @RequirePermission('workspace.platform_announcement.view')
  async markNotificationRead(@CurrentUser() user: any, @Param('id') id: string) {
    return this.service.markNotificationRead(id, user);
  }

  // =========================================================================
  // 7. PRINT DIGEST TEMPLATE & WORKER PDF (document_template)
  // =========================================================================

  @Get('templates/digest')
  @ApiOperation({ summary: 'Get editable Workspace Digest document_template and merged HTML preview' })
  @RequirePermission('workspace.platform_announcement.view')
  async getDigestTemplate() {
    return this.service.getDigestTemplate();
  }

  @Put('templates/digest')
  @ApiOperation({ summary: 'Edit Workspace Digest document_template' })
  @RequirePermission('workspace.settings.configure')
  async updateDigestTemplate(@Body() dto: UpdateWorkspaceTemplateDto) {
    return this.service.updateDigestTemplate(dto);
  }

  @Post('templates/render-pdf')
  @ApiOperation({ summary: 'Render Workspace Digest document_template to PDF in worker' })
  @RequirePermission('workspace.platform_announcement.view')
  async renderDigestPdf(@CurrentUser() user: any, @Body() dto: RenderWorkspacePdfDto) {
    return this.service.renderDigestPdf(dto?.title, user?.userId);
  }

  // =========================================================================
  // 8. SECURITY TESTING: FACULTY SIDE – SECURITY AND COMPLIANCE ENHANCEMENT
  // =========================================================================

  @Get('security-testing/faculty-compliance')
  @ApiOperation({
    summary: 'Run faculty-side security and compliance verification for My Workspace',
  })
  @RequirePermission('workspace.settings.configure')
  async getFacultyComplianceReport() {
    return this.service.getFacultyComplianceReport();
  }
}
