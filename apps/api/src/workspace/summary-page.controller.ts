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
import { SummaryPageService } from './summary-page.service.js';
import { WorkspaceService } from './workspace.service.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { RequirePermission } from '../common/decorators/require-permission.decorator.js';
import { RequireModule } from '../common/decorators/require-module.decorator.js';
import {
  CreateNoticeDto,
  UpdateNoticeDto,
  CreateEventDto,
  UpdateEventDto,
  CreateClassSessionDto,
  UpdateClassSessionDto,
  CreateLeaveRequestDto,
  UpdateLeaveRequestDto,
  RespondAlternateLeaveDto,
  WorkflowDecisionDto,
  CreateActivityPointDto,
  UpdateActivityPointDto,
  UpdateWorkspaceInstitutionProfileDto,
  UpdateMyProfileDto,
  CreateContactSupportDto,
} from './dto/summary-page.dto.js';
import {
  ImportWorkspaceRowsDto,
  UpdateWorkspaceTemplateDto,
} from './dto/workspace.dto.js';

@ApiTags('Workspace – Summary Page')
@ApiBearerAuth()
@RequireModule('workspace')
@Controller('workspace')
export class SummaryPageController {
  constructor(
    private service: SummaryPageService,
    private workspaceService: WorkspaceService
  ) {}

  // =========================================================================
  // 1. DAILY SUMMARY PAGE DASHBOARD, MY PROFILE & HELP
  // =========================================================================

  @Get('summary')
  @ApiOperation({
    summary:
      'Daily Summary Page: notifications, profile completion, leaderboard, weekly birthdays & anniversaries, notices, events, today’s lectures, staff on leave (with alternate), vision & mission, product help, and daily fee collection',
  })
  async getSummaryDashboard(
    @CurrentUser() user: any,
    @Query('module_code') moduleCode?: string,
    @Query('collection_date') collectionDate?: string
  ) {
    return this.service.getSummaryDashboard(user, {
      moduleFilter: moduleCode,
      collectionDate,
    });
  }

  @Get('summary/lookups')
  @ApiOperation({ summary: 'Dropdown lookups for lectures and leave requests' })
  async getSummaryLookups() {
    return this.service.listLectureLookups();
  }

  @Get('my-profile')
  @ApiOperation({ summary: 'Get signed-in user profile and completion percentage' })
  async getMyProfile(@CurrentUser() user: any) {
    return this.service.getMyProfile(user);
  }

  @Put('my-profile')
  @ApiOperation({ summary: 'Update signed-in user profile from Summary Page Update Profile Tab' })
  async updateMyProfile(@CurrentUser() user: any, @Body() dto: UpdateMyProfileDto) {
    return this.service.updateMyProfile(user, dto);
  }

  @Get('product-help')
  @ApiOperation({ summary: 'Product Documentation and Contact Us helpdesk details' })
  async getProductHelp(@CurrentUser() user: any) {
    return this.service.getProductHelp(user);
  }

  @Post('contact-support')
  @ApiOperation({ summary: 'Submit a Contact Us helpdesk inquiry from Summary Page' })
  async createContactSupport(
    @CurrentUser() user: any,
    @Body() dto: CreateContactSupportDto
  ) {
    return this.service.createContactSupportTicket(user, dto);
  }

  // =========================================================================
  // 2. NOTICES (notice)
  // =========================================================================

  @Get('notices')
  @ApiOperation({ summary: 'List campus notices with search, category, status, sort, pagination' })
  @RequirePermission('workspace.notice.view')
  async listNotices(
    @Query('search') search?: string,
    @Query('category') category?: string,
    @Query('status') status?: string,
    @Query('sort_by') sortBy?: string,
    @Query('sort_dir') sortDir?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string
  ) {
    return this.service.listNotices({
      search,
      category,
      status,
      sortBy,
      sortDir,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Get('notices/export')
  @ApiOperation({ summary: 'Export notices matching on-screen filters as CSV' })
  @RequirePermission('workspace.notice.export')
  async exportNotices(
    @CurrentUser() user: any,
    @Query('search') search: string | undefined,
    @Query('category') category: string | undefined,
    @Query('status') status: string | undefined,
    @Res() res: Response
  ) {
    const data = await this.service.exportNotices({ search, category, status }, user?.userId);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="workspace_notices.csv"');
    const header = 'id,category,title,body,status,published_at,expires_at\n';
    const csv = data
      .map(
        (n: any) =>
          `"${n.id}","${(n.category || '').replace(/"/g, '""')}","${(n.title || '').replace(/"/g, '""')}","${(n.body || '').replace(/"/g, '""')}","${n.status}","${n.published_at || ''}","${n.expires_at || ''}"`
      )
      .join('\n');
    res.send(header + csv);
  }

  @Get('notices/import/template')
  @ApiOperation({ summary: 'Download CSV template for notices import' })
  @RequirePermission('workspace.notice.view')
  async downloadNoticesTemplate(@Res() res: Response) {
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="notices_import_template.csv"');
    res.send(
      'category,title,body\n"Academic","Internal Exam Seating Plan","Seating plan uploaded for Semester 1"\n'
    );
  }

  @Post('notices/import')
  @ApiOperation({ summary: 'Import notices in batch with validation' })
  @RequirePermission('workspace.notice.create')
  async importNotices(@CurrentUser() user: any, @Body() body: ImportWorkspaceRowsDto) {
    return this.service.importNotices(body.data, user?.userId);
  }

  @Get('notices/import/:jobId/errors')
  @ApiOperation({ summary: 'Download notice import validation errors as CSV' })
  @RequirePermission('workspace.notice.view')
  async downloadNoticeImportErrors(@Param('jobId') jobId: string, @Res() res: Response) {
    const job = await this.workspaceService.getImportJobErrors(jobId);
    const errs: Array<{ row: number; error: string }> = job.errors || [];
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="notice_import_errors_${jobId}.csv"`);
    res.send('row,error\n' + errs.map((e) => `${e.row},"${(e.error || '').replace(/"/g, '""')}"`).join('\n'));
  }

  @Get('notices/:id')
  @ApiOperation({ summary: 'Get single notice' })
  @RequirePermission('workspace.notice.view')
  async getNotice(@Param('id') id: string) {
    return this.service.getNotice(id);
  }

  @Post('notices')
  @ApiOperation({ summary: 'Publish or submit a campus notice' })
  @RequirePermission('workspace.notice.create')
  async createNotice(@CurrentUser() user: any, @Body() dto: CreateNoticeDto) {
    return this.service.createNotice(dto, user?.userId);
  }

  @Put('notices/:id')
  @ApiOperation({ summary: 'Update notice' })
  @RequirePermission('workspace.notice.update')
  async updateNotice(@Param('id') id: string, @Body() dto: UpdateNoticeDto) {
    return this.service.updateNotice(id, dto);
  }

  @Post('notices/:id/approve')
  @ApiOperation({ summary: 'Approve and publish a pending notice via workflow engine' })
  @RequirePermission('workspace.notice.approve')
  async approveNotice(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: WorkflowDecisionDto
  ) {
    return this.service.approveNotice(id, user?.userId, dto?.remark);
  }

  @Delete('notices/:id')
  @ApiOperation({ summary: 'Delete notice' })
  @RequirePermission('workspace.notice.delete')
  async deleteNotice(@Param('id') id: string) {
    return this.service.deleteNotice(id);
  }

  // =========================================================================
  // 3. EVENTS (event)
  // =========================================================================

  @Get('events')
  @ApiOperation({ summary: 'List campus events with search, category, status, sort, pagination' })
  @RequirePermission('workspace.event.view')
  async listEvents(
    @Query('search') search?: string,
    @Query('category') category?: string,
    @Query('status') status?: string,
    @Query('sort_by') sortBy?: string,
    @Query('sort_dir') sortDir?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string
  ) {
    return this.service.listEvents({
      search,
      category,
      status,
      sortBy,
      sortDir,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Get('events/export')
  @ApiOperation({ summary: 'Export events matching on-screen filters as CSV' })
  @RequirePermission('workspace.event.export')
  async exportEvents(
    @CurrentUser() user: any,
    @Query('search') search: string | undefined,
    @Query('category') category: string | undefined,
    @Query('status') status: string | undefined,
    @Res() res: Response
  ) {
    const data = await this.service.exportEvents({ search, category, status }, user?.userId);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="workspace_events.csv"');
    const header = 'id,category,title,venue,starts_at,ends_at,fee_amount,status\n';
    const csv = data
      .map(
        (e: any) =>
          `"${e.id}","${e.category || ''}","${(e.title || '').replace(/"/g, '""')}","${(e.venue || '').replace(/"/g, '""')}","${e.starts_at}","${e.ends_at}","${e.fee_amount}","${e.status}"`
      )
      .join('\n');
    res.send(header + csv);
  }

  @Get('events/import/template')
  @ApiOperation({ summary: 'Download CSV template for events import' })
  @RequirePermission('workspace.event.view')
  async downloadEventsTemplate(@Res() res: Response) {
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="events_import_template.csv"');
    res.send(
      'category,title,venue,starts_at,ends_at,fee_amount\n"workshop","Cloud Native Bootcamp","Auditorium","2026-12-15T09:30:00Z","2026-12-15T16:30:00Z","150.00"\n'
    );
  }

  @Post('events/import')
  @ApiOperation({ summary: 'Import events in batch with validation' })
  @RequirePermission('workspace.event.create')
  async importEvents(@CurrentUser() user: any, @Body() body: ImportWorkspaceRowsDto) {
    return this.service.importEvents(body.data, user?.userId);
  }

  @Get('events/import/:jobId/errors')
  @ApiOperation({ summary: 'Download event import validation errors as CSV' })
  @RequirePermission('workspace.event.view')
  async downloadEventImportErrors(@Param('jobId') jobId: string, @Res() res: Response) {
    const job = await this.workspaceService.getImportJobErrors(jobId);
    const errs: Array<{ row: number; error: string }> = job.errors || [];
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="event_import_errors_${jobId}.csv"`);
    res.send('row,error\n' + errs.map((e) => `${e.row},"${(e.error || '').replace(/"/g, '""')}"`).join('\n'));
  }

  @Get('events/:id')
  @ApiOperation({ summary: 'Get single event' })
  @RequirePermission('workspace.event.view')
  async getEvent(@Param('id') id: string) {
    return this.service.getEvent(id);
  }

  @Post('events')
  @ApiOperation({ summary: 'Schedule a campus event' })
  @RequirePermission('workspace.event.create')
  async createEvent(@Body() dto: CreateEventDto) {
    return this.service.createEvent(dto);
  }

  @Put('events/:id')
  @ApiOperation({ summary: 'Update campus event' })
  @RequirePermission('workspace.event.update')
  async updateEvent(@Param('id') id: string, @Body() dto: UpdateEventDto) {
    return this.service.updateEvent(id, dto);
  }

  @Post('events/:id/approve')
  @ApiOperation({ summary: 'Approve campus event via workflow engine' })
  @RequirePermission('workspace.event.approve')
  async approveEvent(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: WorkflowDecisionDto
  ) {
    return this.service.approveEvent(id, user?.userId, dto?.remark);
  }

  @Post('events/:id/cancel')
  @ApiOperation({ summary: 'Cancel campus event' })
  @RequirePermission('workspace.event.update')
  async cancelEvent(@Param('id') id: string) {
    return this.service.cancelEvent(id);
  }

  @Delete('events/:id')
  @ApiOperation({ summary: 'Delete campus event' })
  @RequirePermission('workspace.event.delete')
  async deleteEvent(@Param('id') id: string) {
    return this.service.deleteEvent(id);
  }

  // =========================================================================
  // 4. CLASS SESSIONS / TODAY'S LECTURES (class_session)
  // =========================================================================

  @Get('class-sessions')
  @ApiOperation({ summary: 'List class sessions (supports mine_only and held_on filters)' })
  @RequirePermission('workspace.class_session.view')
  async listClassSessions(
    @CurrentUser() user: any,
    @Query('search') search?: string,
    @Query('held_on') heldOn?: string,
    @Query('mine_only') mineOnly?: string,
    @Query('status') status?: string,
    @Query('session_type') sessionType?: string,
    @Query('sort_by') sortBy?: string,
    @Query('sort_dir') sortDir?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string
  ) {
    return this.service.listClassSessions(user, {
      search,
      heldOn,
      mineOnly: mineOnly === 'true',
      status,
      sessionType,
      sortBy,
      sortDir,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Get('class-sessions/export')
  @ApiOperation({ summary: 'Export class sessions matching filters as CSV' })
  @RequirePermission('workspace.class_session.export')
  async exportClassSessions(
    @CurrentUser() user: any,
    @Query('search') search: string | undefined,
    @Query('held_on') heldOn: string | undefined,
    @Query('mine_only') mineOnly: string | undefined,
    @Query('status') status: string | undefined,
    @Res() res: Response
  ) {
    const data = await this.service.exportClassSessions(
      user,
      { search, heldOn, mineOnly: mineOnly === 'true', status },
      user?.userId
    );
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="class_sessions.csv"');
    const header = 'id,course_code,course_title,faculty_name,session_type,held_on,starts_at,ends_at,status\n';
    const csv = data
      .map(
        (s: any) =>
          `"${s.id}","${s.course_code}","${(s.course_title || '').replace(/"/g, '""')}","${(s.faculty_name || '').trim()}","${s.session_type}","${s.held_on}","${s.starts_at || ''}","${s.ends_at || ''}","${s.status}"`
      )
      .join('\n');
    res.send(header + csv);
  }

  @Get('class-sessions/import/template')
  @ApiOperation({ summary: 'Download CSV template for class sessions import' })
  @RequirePermission('workspace.class_session.view')
  async downloadClassSessionsTemplate(@Res() res: Response) {
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="class_sessions_import_template.csv"');
    res.send(
      'course_code,employee_code,held_on,starts_at,ends_at,session_type,remarks\n"CSE-101","EMP-DEMO_AUTO-101","2026-12-07","09:30:00","10:30:00","lecture","Graph Algorithms"\n'
    );
  }

  @Post('class-sessions/import')
  @ApiOperation({ summary: 'Import class sessions in batch with validation' })
  @RequirePermission('workspace.class_session.create')
  async importClassSessions(@CurrentUser() user: any, @Body() body: ImportWorkspaceRowsDto) {
    return this.service.importClassSessions(body.data, user?.userId);
  }

  @Get('class-sessions/import/:jobId/errors')
  @ApiOperation({ summary: 'Download class session import validation errors as CSV' })
  @RequirePermission('workspace.class_session.view')
  async downloadClassSessionImportErrors(@Param('jobId') jobId: string, @Res() res: Response) {
    const job = await this.workspaceService.getImportJobErrors(jobId);
    const errs: Array<{ row: number; error: string }> = job.errors || [];
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="class_session_import_errors_${jobId}.csv"`
    );
    res.send('row,error\n' + errs.map((e) => `${e.row},"${(e.error || '').replace(/"/g, '""')}"`).join('\n'));
  }

  @Get('class-sessions/:id')
  @ApiOperation({ summary: 'Get single class session' })
  @RequirePermission('workspace.class_session.view')
  async getClassSession(@Param('id') id: string) {
    return this.service.getClassSession(id);
  }

  @Post('class-sessions')
  @ApiOperation({ summary: 'Schedule a class session' })
  @RequirePermission('workspace.class_session.create')
  async createClassSession(@Body() dto: CreateClassSessionDto) {
    return this.service.createClassSession(dto);
  }

  @Put('class-sessions/:id')
  @ApiOperation({ summary: 'Update class session' })
  @RequirePermission('workspace.class_session.update')
  async updateClassSession(@Param('id') id: string, @Body() dto: UpdateClassSessionDto) {
    return this.service.updateClassSession(id, dto);
  }

  @Post('class-sessions/:id/complete')
  @ApiOperation({ summary: 'Mark class session as completed' })
  @RequirePermission('workspace.class_session.update')
  async completeClassSession(@Param('id') id: string) {
    return this.service.completeClassSession(id);
  }

  @Delete('class-sessions/:id')
  @ApiOperation({ summary: 'Delete class session' })
  @RequirePermission('workspace.class_session.delete')
  async deleteClassSession(@Param('id') id: string) {
    return this.service.deleteClassSession(id);
  }

  // =========================================================================
  // 5. LEAVE REQUESTS (WITH ALTERNATE RESPONSIBLE) (leave_request)
  // =========================================================================

  @Get('leave-requests')
  @ApiOperation({ summary: 'List staff leave requests with alternate responsible details' })
  @RequirePermission('workspace.leave_request.view')
  async listLeaveRequests(
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('on_leave_today') onLeaveToday?: string,
    @Query('sort_by') sortBy?: string,
    @Query('sort_dir') sortDir?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string
  ) {
    return this.service.listLeaveRequests({
      search,
      status,
      onLeaveToday: onLeaveToday === 'true',
      sortBy,
      sortDir,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Get('leave-requests/export')
  @ApiOperation({ summary: 'Export leave requests matching filters as CSV' })
  @RequirePermission('workspace.leave_request.export')
  async exportLeaveRequests(
    @CurrentUser() user: any,
    @Query('search') search: string | undefined,
    @Query('status') status: string | undefined,
    @Query('on_leave_today') onLeaveToday: string | undefined,
    @Res() res: Response
  ) {
    const data = await this.service.exportLeaveRequests(
      { search, status, onLeaveToday: onLeaveToday === 'true' },
      user?.userId
    );
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="leave_requests.csv"');
    const header =
      'id,employee_code,employee_name,leave_type_code,from_date,to_date,responsible_employee_name,responsible_status,status\n';
    const csv = data
      .map(
        (lr: any) =>
          `"${lr.id}","${lr.employee_code}","${(lr.employee_name || '').trim()}","${lr.leave_type_code}","${lr.from_date}","${lr.to_date}","${(lr.responsible_employee_name || '').trim()}","${lr.responsible_status || ''}","${lr.status}"`
      )
      .join('\n');
    res.send(header + csv);
  }

  @Get('leave-requests/import/template')
  @ApiOperation({ summary: 'Download CSV template for leave requests import' })
  @RequirePermission('workspace.leave_request.view')
  async downloadLeaveRequestsTemplate(@Res() res: Response) {
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="leave_requests_import_template.csv"');
    res.send(
      'employee_code,leave_type_code,from_date,to_date,responsible_employee_code,reason\n"EMP-DEMO_AUTO-101","CL","2026-12-07","2026-12-08","EMP-DEMO_AUTO-102","Academic conference duty"\n'
    );
  }

  @Post('leave-requests/import')
  @ApiOperation({ summary: 'Import leave requests in batch with validation' })
  @RequirePermission('workspace.leave_request.create')
  async importLeaveRequests(@CurrentUser() user: any, @Body() body: ImportWorkspaceRowsDto) {
    return this.service.importLeaveRequests(body.data, user?.userId);
  }

  @Get('leave-requests/import/:jobId/errors')
  @ApiOperation({ summary: 'Download leave request import validation errors as CSV' })
  @RequirePermission('workspace.leave_request.view')
  async downloadLeaveRequestImportErrors(@Param('jobId') jobId: string, @Res() res: Response) {
    const job = await this.workspaceService.getImportJobErrors(jobId);
    const errs: Array<{ row: number; error: string }> = job.errors || [];
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="leave_request_import_errors_${jobId}.csv"`
    );
    res.send('row,error\n' + errs.map((e) => `${e.row},"${(e.error || '').replace(/"/g, '""')}"`).join('\n'));
  }

  @Get('leave-requests/:id')
  @ApiOperation({ summary: 'Get single leave request with alternate responsible details' })
  @RequirePermission('workspace.leave_request.view')
  async getLeaveRequest(@Param('id') id: string) {
    return this.service.getLeaveRequest(id);
  }

  @Post('leave-requests')
  @ApiOperation({ summary: 'Submit a leave request with optional alternate responsible employee' })
  @RequirePermission('workspace.leave_request.create')
  async createLeaveRequest(@Body() dto: CreateLeaveRequestDto) {
    return this.service.createLeaveRequest(dto);
  }

  @Put('leave-requests/:id')
  @ApiOperation({ summary: 'Update leave request' })
  @RequirePermission('workspace.leave_request.update')
  async updateLeaveRequest(@Param('id') id: string, @Body() dto: UpdateLeaveRequestDto) {
    return this.service.updateLeaveRequest(id, dto);
  }

  @Post('leave-requests/:id/approve')
  @ApiOperation({ summary: 'Approve leave request via workflow engine' })
  @RequirePermission('workspace.leave_request.approve')
  async approveLeaveRequest(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: WorkflowDecisionDto
  ) {
    return this.service.approveLeaveRequest(id, user?.userId, dto?.remark);
  }

  @Post('leave-requests/:id/reject')
  @ApiOperation({ summary: 'Reject leave request via workflow engine' })
  @RequirePermission('workspace.leave_request.approve')
  async rejectLeaveRequest(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: WorkflowDecisionDto
  ) {
    return this.service.rejectLeaveRequest(id, user?.userId, dto?.remark);
  }

  @Post('leave-requests/:id/respond-alternate')
  @ApiOperation({ summary: 'Accept or decline alternate responsibility for a colleague on leave' })
  @RequirePermission('workspace.leave_request.update')
  async respondAlternateLeave(
    @Param('id') id: string,
    @Body() dto: RespondAlternateLeaveDto
  ) {
    return this.service.respondAlternateLeave(id, dto);
  }

  @Post('leave-requests/:id/cancel')
  @ApiOperation({ summary: 'Cancel leave request' })
  @RequirePermission('workspace.leave_request.update')
  async cancelLeaveRequest(@Param('id') id: string) {
    return this.service.cancelLeaveRequest(id);
  }

  @Delete('leave-requests/:id')
  @ApiOperation({ summary: 'Delete leave request' })
  @RequirePermission('workspace.leave_request.delete')
  async deleteLeaveRequest(@Param('id') id: string) {
    return this.service.deleteLeaveRequest(id);
  }

  // =========================================================================
  // 6. ACTIVITY POINTS & LEADERBOARD (activity_point)
  // =========================================================================

  @Get('leaderboard')
  @ApiOperation({ summary: 'Get aggregated Leaderboard rankings from activity_point' })
  @RequirePermission('workspace.activity_point.view')
  async getLeaderboard(
    @Query('person_type') personType?: 'all' | 'student' | 'employee',
    @Query('limit') limit?: string
  ) {
    return this.service.getLeaderboard(personType, limit ? Number(limit) : 20);
  }

  @Get('activity-points')
  @ApiOperation({ summary: 'List activity point entries' })
  @RequirePermission('workspace.activity_point.view')
  async listActivityPoints(
    @Query('search') search?: string,
    @Query('source') source?: string,
    @Query('sort_by') sortBy?: string,
    @Query('sort_dir') sortDir?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string
  ) {
    return this.service.listActivityPoints({
      search,
      source,
      sortBy,
      sortDir,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Get('activity-points/export')
  @ApiOperation({ summary: 'Export activity points matching filters as CSV' })
  @RequirePermission('workspace.activity_point.export')
  async exportActivityPoints(
    @CurrentUser() user: any,
    @Query('search') search: string | undefined,
    @Query('source') source: string | undefined,
    @Res() res: Response
  ) {
    const data = await this.service.exportActivityPoints({ search, source }, user?.userId);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="activity_points.csv"');
    const header = 'id,person_name,identifier_code,source,points,earned_at\n';
    const csv = data
      .map(
        (a: any) =>
          `"${a.id}","${(a.person_name || '').trim()}","${a.identifier_code || ''}","${a.source}",${a.points},"${a.earned_at}"`
      )
      .join('\n');
    res.send(header + csv);
  }

  @Get('activity-points/import/template')
  @ApiOperation({ summary: 'Download CSV template for activity points import' })
  @RequirePermission('workspace.activity_point.view')
  async downloadActivityPointsTemplate(@Res() res: Response) {
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="activity_points_import_template.csv"');
    res.send(
      'person_email,source,points\n"student1@demo_auto.edu","lms_quiz",50\n"faculty1@demo_auto.edu","peer_session",75\n'
    );
  }

  @Post('activity-points/import')
  @ApiOperation({ summary: 'Import activity points in batch with validation' })
  @RequirePermission('workspace.activity_point.create')
  async importActivityPoints(@CurrentUser() user: any, @Body() body: ImportWorkspaceRowsDto) {
    return this.service.importActivityPoints(body.data, user?.userId);
  }

  @Get('activity-points/import/:jobId/errors')
  @ApiOperation({ summary: 'Download activity point import validation errors as CSV' })
  @RequirePermission('workspace.activity_point.view')
  async downloadActivityPointImportErrors(@Param('jobId') jobId: string, @Res() res: Response) {
    const job = await this.workspaceService.getImportJobErrors(jobId);
    const errs: Array<{ row: number; error: string }> = job.errors || [];
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="activity_point_import_errors_${jobId}.csv"`
    );
    res.send('row,error\n' + errs.map((e) => `${e.row},"${(e.error || '').replace(/"/g, '""')}"`).join('\n'));
  }

  @Get('activity-points/:id')
  @ApiOperation({ summary: 'Get single activity point entry' })
  @RequirePermission('workspace.activity_point.view')
  async getActivityPoint(@Param('id') id: string) {
    return this.service.getActivityPoint(id);
  }

  @Post('activity-points')
  @ApiOperation({ summary: 'Award activity points for leaderboard' })
  @RequirePermission('workspace.activity_point.create')
  async createActivityPoint(@Body() dto: CreateActivityPointDto) {
    return this.service.createActivityPoint(dto);
  }

  @Put('activity-points/:id')
  @ApiOperation({ summary: 'Update activity point entry' })
  @RequirePermission('workspace.activity_point.update')
  async updateActivityPoint(@Param('id') id: string, @Body() dto: UpdateActivityPointDto) {
    return this.service.updateActivityPoint(id, dto);
  }

  @Delete('activity-points/:id')
  @ApiOperation({ summary: 'Delete activity point entry' })
  @RequirePermission('workspace.activity_point.delete')
  async deleteActivityPoint(@Param('id') id: string) {
    return this.service.deleteActivityPoint(id);
  }

  // =========================================================================
  // 7. INSTITUTION PROFILE (VISION & MISSION) (institution_profile)
  // =========================================================================

  @Get('institution-profile')
  @ApiOperation({ summary: 'View college Vision and Mission from Summary Page' })
  @RequirePermission('workspace.institution_profile.view')
  async getInstitutionProfile() {
    return this.service.getInstitutionProfile();
  }

  @Post('institution-profile')
  @ApiOperation({ summary: 'Initialize or upsert Vision and Mission profile' })
  @RequirePermission('workspace.institution_profile.create')
  async createInstitutionProfile(@Body() dto: UpdateWorkspaceInstitutionProfileDto) {
    return this.service.upsertInstitutionProfile(dto);
  }

  @Put('institution-profile')
  @ApiOperation({ summary: 'Update Vision and Mission profile' })
  @RequirePermission('workspace.institution_profile.update')
  async updateInstitutionProfile(@Body() dto: UpdateWorkspaceInstitutionProfileDto) {
    return this.service.upsertInstitutionProfile(dto);
  }

  @Delete('institution-profile')
  @ApiOperation({ summary: 'Clear Vision and Mission text' })
  @RequirePermission('workspace.institution_profile.delete')
  async clearInstitutionProfile() {
    return this.service.clearVisionMission();
  }

  @Get('institution-profile/export')
  @ApiOperation({ summary: 'Export Vision and Mission profile as CSV' })
  @RequirePermission('workspace.institution_profile.export')
  async exportInstitutionProfile(@CurrentUser() user: any, @Res() res: Response) {
    const p = await this.service.exportInstitutionProfile(user?.userId);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="vision_and_mission.csv"');
    const header = 'institution_id,name,short_name,institute_code,vision,mission,established_year\n';
    const row = `"${p.institution_id}","${(p.name || '').replace(/"/g, '""')}","${p.short_name || ''}","${p.institute_code || ''}","${(p.vision || '').replace(/"/g, '""')}","${(p.mission || '').replace(/"/g, '""')}","${p.established_year || ''}"`;
    res.send(header + row);
  }

  // =========================================================================
  // 8. DAILY COLLECTION REPORT – FEES MODULE & SUMMARY PDF TEMPLATE
  // =========================================================================

  @Get('daily-collection')
  @ApiOperation({ summary: 'Daily Collection Report – Fees Module (gated by fees module access)' })
  async getDailyCollection(
    @CurrentUser() user: any,
    @Query('on_date') onDate?: string
  ) {
    return this.service.getDailyCollectionReport(user, onDate, false);
  }

  @Get('daily-collection/export')
  @ApiOperation({ summary: 'Export Daily Collection Report matching selected date as CSV' })
  async exportDailyCollection(
    @CurrentUser() user: any,
    @Query('on_date') onDate: string | undefined,
    @Res() res: Response
  ) {
    const report = await this.service.exportDailyCollectionReport(user, onDate);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="daily_collection_${report.reportDate}.csv"`
    );
    const header = 'receipt_no,payer_name,admission_no,mode,amount,gateway_ref,paid_at\n';
    const csv = report.receipts
      .map(
        (r: any) =>
          `"${r.receipt_no}","${(r.payer_name || '').trim()}","${r.admission_no || ''}","${r.mode}","${r.amount}","${r.gateway_ref || ''}","${r.paid_at}"`
      )
      .join('\n');
    res.send(header + csv);
  }

  @Get('templates/summary-report')
  @ApiOperation({ summary: 'Get editable Summary & Daily Collection Report document_template' })
  async getSummaryReportTemplate(
    @CurrentUser() user: any,
    @Query('on_date') onDate?: string
  ) {
    return this.service.getSummaryReportTemplate(user, onDate);
  }

  @Put('templates/summary-report')
  @ApiOperation({ summary: 'Edit Summary & Daily Collection Report document_template' })
  @RequirePermission('workspace.settings.configure')
  async updateSummaryReportTemplate(
    @CurrentUser() user: any,
    @Body() dto: UpdateWorkspaceTemplateDto
  ) {
    return this.service.updateSummaryReportTemplate(user, dto);
  }

  @Post('templates/summary-report/render-pdf')
  @ApiOperation({ summary: 'Render Summary & Daily Collection Report document_template to PDF in worker' })
  async renderSummaryReportPdf(
    @CurrentUser() user: any,
    @Body() body: { on_date?: string }
  ) {
    return this.service.renderSummaryReportPdf(user, body?.on_date);
  }
}
