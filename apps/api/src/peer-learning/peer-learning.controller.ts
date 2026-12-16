import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { RequireModule } from '../common/decorators/require-module.decorator.js';
import { RequirePermission } from '../common/decorators/require-permission.decorator.js';
import { PeerLearningService } from './peer-learning.service.js';
import {
  ApprovePeerSessionDto,
  CreatePeerAnswerDto,
  CreatePeerPostDto,
  CreatePeerSessionDto,
  PeerLearningImportCsvDto,
  PrintPeerLearningDto,
  TogglePeerPostActiveDto,
  UpdatePeerAnswerDto,
  UpdatePeerLearningSettingsDto,
  UpdatePeerPostDto,
  UpdatePeerSessionAttendeeRatingDto,
  UpdatePeerSessionDto,
  UpsertPeerLearningTemplateDto,
  UpsertPeerSessionAttendeeDto,
} from './dto/peer-learning.dto.js';

@ApiTags('Peer learning')
@ApiBearerAuth()
@RequireModule('peer_learning')
@Controller('peer-learning')
export class PeerLearningController {
  constructor(private readonly service: PeerLearningService) {}

  // =========================================================================
  // 1. MODULE OVERVIEW, HELP, SETTINGS, TEMPLATES, PRINT & IMPORT ERRORS
  // =========================================================================

  @Get('overview')
  @ApiOperation({
    summary:
      'Peer Learning Module Overview across local & global peer_post, peer_answer, peer_session, and peer_session_attendee',
  })
  @RequirePermission('peer_learning.peer_post.view')
  async getOverview(@CurrentUser() user: any) {
    return this.service.getOverview(user);
  }

  @Get('help')
  @ApiOperation({ summary: 'View Peer Learning Help guide for Faculty App and Student App' })
  @RequirePermission('peer_learning.peer_post.view')
  async getHelp() {
    return this.service.getHelpGuide();
  }

  @Get('my/workspace')
  @ApiOperation({ summary: 'Self-service Faculty App and Student App My Posts & My Answers workspace' })
  @RequirePermission('peer_learning.peer_post.view')
  async getMyWorkspace(@CurrentUser() user: any) {
    return this.service.getMyWorkspace(user);
  }

  @Get('settings')
  @ApiOperation({ summary: 'Get Peer Learning community and point settings' })
  @RequirePermission('peer_learning.peer_post.view')
  async getSettings() {
    return this.service.getSettings();
  }

  @Put('settings')
  @ApiOperation({ summary: 'Configure Peer Learning global post rules, attachment limits, and activity points' })
  @RequirePermission('peer_learning.settings.configure')
  async updateSettings(@Body() dto: UpdatePeerLearningSettingsDto, @CurrentUser() user: any) {
    return this.service.updateSettings(dto, user);
  }

  @Get('templates')
  @ApiOperation({ summary: 'List editable document_template designs for Peer Learning PDFs' })
  @RequirePermission('peer_learning.peer_post.view')
  async listTemplates(@CurrentUser() user: any) {
    return this.service.listTemplates(user);
  }

  @Post('templates')
  @ApiOperation({ summary: 'Create or edit a Peer Learning document_template' })
  @RequirePermission('peer_learning.settings.configure')
  async upsertTemplate(@Body() dto: UpsertPeerLearningTemplateDto, @CurrentUser() user: any) {
    return this.service.upsertTemplate(dto, user);
  }

  @Post('print')
  @ApiOperation({ summary: 'Render Question Thread, Community Q&A Digest, or Peer Tutoring Report to PDF' })
  @RequirePermission('peer_learning.peer_post.view')
  async printDocument(@Body() dto: PrintPeerLearningDto, @CurrentUser() user: any) {
    return this.service.printDocument(dto, user);
  }

  @Get('import-jobs/:jobId/errors')
  @ApiOperation({ summary: 'Download CSV validation error report for a peer_learning import job' })
  @RequirePermission('peer_learning.peer_post.view')
  async downloadImportJobErrors(@Param('jobId') jobId: string, @Res({ passthrough: true }) res: Response) {
    const csv = await this.service.getImportJobErrorsCsv(jobId);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="peer_learning_import_errors_${jobId}.csv"`);
    return csv;
  }

  // =========================================================================
  // 2. PEER POSTS (peer_post) — NEW POSTS, GLOBAL, LOCAL & MY POSTS
  // =========================================================================

  @Get('posts/import/template')
  @ApiOperation({ summary: 'Download CSV template for importing peer questions' })
  @RequirePermission('peer_learning.peer_post.view')
  async downloadPostsImportTemplate(@Res({ passthrough: true }) res: Response) {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="peer_posts_import_template.csv"');
    return this.service.getPostsImportTemplateCsv();
  }

  @Post('posts/import')
  @ApiOperation({ summary: 'Import local and global peer questions from CSV' })
  @RequirePermission('peer_learning.peer_post.create')
  async importPosts(@Body() dto: PeerLearningImportCsvDto, @CurrentUser() user: any) {
    return this.service.importPostsCsv(dto, user);
  }

  @Get('posts/export')
  @ApiOperation({ summary: 'Export peer questions matching on-screen filters as CSV' })
  @RequirePermission('peer_learning.peer_post.export')
  async exportPosts(
    @Query() query: Record<string, any>,
    @CurrentUser() user: any,
    @Res({ passthrough: true }) res: Response
  ) {
    const csv = await this.service.exportPostsCsv(query, user);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="peer_posts_export.csv"');
    return csv;
  }

  @Get('posts')
  @ApiOperation({
    summary: 'List peer questions (local, global, or My Posts) with search, filters, sort, and pagination',
  })
  @RequirePermission('peer_learning.peer_post.view')
  async listPosts(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.service.listPosts(query, user);
  }

  @Post('posts/:postId/answers')
  @ApiOperation({ summary: 'Post an answer to a peer question (Faculty App & Student App)' })
  @RequirePermission('peer_learning.peer_answer.create')
  async createAnswerForPost(
    @Param('postId') postId: string,
    @Body() dto: CreatePeerAnswerDto,
    @CurrentUser() user: any
  ) {
    return this.service.createAnswer(dto, user, postId);
  }

  @Post('posts/:id/toggle-active')
  @ApiOperation({ summary: 'Activate or deactivate a peer question' })
  @RequirePermission('peer_learning.peer_post.update')
  async togglePostActive(
    @Param('id') id: string,
    @Body() dto: TogglePeerPostActiveDto,
    @CurrentUser() user: any
  ) {
    return this.service.togglePostActive(id, dto, user);
  }

  @Get('posts/:id')
  @ApiOperation({ summary: 'View Question Details including attachments and sorted answers' })
  @RequirePermission('peer_learning.peer_post.view')
  async getPost(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.getPost(id, user);
  }

  @Post('posts')
  @ApiOperation({ summary: 'Post a new local or global question (Faculty App & Student App)' })
  @RequirePermission('peer_learning.peer_post.create')
  async createPost(@Body() dto: CreatePeerPostDto, @CurrentUser() user: any) {
    return this.service.createPost(dto, user);
  }

  @Put('posts/:id')
  @ApiOperation({ summary: 'Edit a peer question (author or administrator)' })
  @RequirePermission('peer_learning.peer_post.update')
  async updatePost(@Param('id') id: string, @Body() dto: UpdatePeerPostDto, @CurrentUser() user: any) {
    return this.service.updatePost(id, dto, user);
  }

  @Delete('posts/:id')
  @ApiOperation({ summary: 'Delete a peer question (author or administrator)' })
  @RequirePermission('peer_learning.peer_post.delete')
  async deletePost(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.deletePost(id, user);
  }

  // =========================================================================
  // 3. PEER ANSWERS (peer_answer) — POST ANSWERS, MY ANSWERS, UPVOTE & ACCEPT
  // =========================================================================

  @Get('answers/import/template')
  @ApiOperation({ summary: 'Download CSV template for importing peer answers' })
  @RequirePermission('peer_learning.peer_answer.view')
  async downloadAnswersImportTemplate(@Res({ passthrough: true }) res: Response) {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="peer_answers_import_template.csv"');
    return this.service.getAnswersImportTemplateCsv();
  }

  @Post('answers/import')
  @ApiOperation({ summary: 'Import peer answers from CSV' })
  @RequirePermission('peer_learning.peer_answer.create')
  async importAnswers(@Body() dto: PeerLearningImportCsvDto, @CurrentUser() user: any) {
    return this.service.importAnswersCsv(dto, user);
  }

  @Get('answers/export')
  @ApiOperation({ summary: 'Export peer answers matching on-screen filters as CSV' })
  @RequirePermission('peer_learning.peer_answer.export')
  async exportAnswers(
    @Query() query: Record<string, any>,
    @CurrentUser() user: any,
    @Res({ passthrough: true }) res: Response
  ) {
    const csv = await this.service.exportAnswersCsv(query, user);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="peer_answers_export.csv"');
    return csv;
  }

  @Get('answers')
  @ApiOperation({ summary: 'List peer answers (including View My Answers) with search, filters, sort, and pagination' })
  @RequirePermission('peer_learning.peer_answer.view')
  async listAnswers(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.service.listAnswers(query, user);
  }

  @Post('answers/:id/upvote')
  @ApiOperation({ summary: 'Upvote a helpful peer answer' })
  @RequirePermission('peer_learning.peer_answer.view')
  async upvoteAnswer(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.upvoteAnswer(id, user);
  }

  @Post('answers/:id/accept')
  @ApiOperation({ summary: 'Accept a peer answer as the verified solution and award activity points' })
  @RequirePermission('peer_learning.peer_answer.update')
  async acceptAnswer(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.acceptAnswer(id, user);
  }

  @Get('answers/:id')
  @ApiOperation({ summary: 'Get peer answer details' })
  @RequirePermission('peer_learning.peer_answer.view')
  async getAnswer(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.getAnswer(id, user);
  }

  @Post('answers')
  @ApiOperation({ summary: 'Post a new peer answer' })
  @RequirePermission('peer_learning.peer_answer.create')
  async createAnswer(@Body() dto: CreatePeerAnswerDto, @CurrentUser() user: any) {
    return this.service.createAnswer(dto, user);
  }

  @Put('answers/:id')
  @ApiOperation({ summary: 'Edit a peer answer (author or administrator)' })
  @RequirePermission('peer_learning.peer_answer.update')
  async updateAnswer(@Param('id') id: string, @Body() dto: UpdatePeerAnswerDto, @CurrentUser() user: any) {
    return this.service.updateAnswer(id, dto, user);
  }

  @Delete('answers/:id')
  @ApiOperation({ summary: 'Delete a peer answer (author or administrator)' })
  @RequirePermission('peer_learning.peer_answer.delete')
  async deleteAnswer(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.deleteAnswer(id, user);
  }

  // =========================================================================
  // 4. PEER TUTORING SESSIONS (peer_session) & ATTENDEES (peer_session_attendee)
  // =========================================================================

  @Get('sessions/import/template')
  @ApiOperation({ summary: 'Download CSV template for importing student-led peer tutoring sessions' })
  @RequirePermission('peer_learning.peer_session.view')
  async downloadSessionsImportTemplate(@Res({ passthrough: true }) res: Response) {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="peer_sessions_import_template.csv"');
    return this.service.getSessionsImportTemplateCsv();
  }

  @Post('sessions/import')
  @ApiOperation({ summary: 'Import peer tutoring sessions from CSV' })
  @RequirePermission('peer_learning.peer_session.create')
  async importSessions(@Body() dto: PeerLearningImportCsvDto, @CurrentUser() user: any) {
    return this.service.importSessionsCsv(dto, user);
  }

  @Get('sessions/export')
  @ApiOperation({ summary: 'Export peer tutoring sessions matching filters as CSV' })
  @RequirePermission('peer_learning.peer_session.export')
  async exportSessions(
    @Query() query: Record<string, any>,
    @CurrentUser() user: any,
    @Res({ passthrough: true }) res: Response
  ) {
    const csv = await this.service.exportSessionsCsv(query, user);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="peer_sessions_export.csv"');
    return csv;
  }

  @Get('sessions')
  @ApiOperation({ summary: 'List student-led peer tutoring sessions with filters and pagination' })
  @RequirePermission('peer_learning.peer_session.view')
  async listSessions(@Query() query: Record<string, any>) {
    return this.service.listSessions(query);
  }

  @Post('sessions/:id/approve')
  @ApiOperation({ summary: 'Approve or reject a peer tutoring session via the workflow engine' })
  @RequirePermission('peer_learning.peer_session.approve')
  async approveSession(
    @Param('id') id: string,
    @Body() dto: ApprovePeerSessionDto,
    @CurrentUser() user: any
  ) {
    return this.service.approveSession(id, dto, user);
  }

  @Put('sessions/:sessionId/attendees/:studentId')
  @ApiOperation({ summary: 'Update attendee 1–5 star rating for a peer tutoring session' })
  @RequirePermission('peer_learning.peer_session_attendee.update')
  async updateAttendeeRating(
    @Param('sessionId') sessionId: string,
    @Param('studentId') studentId: string,
    @Body() dto: UpdatePeerSessionAttendeeRatingDto,
    @CurrentUser() user: any
  ) {
    return this.service.updateAttendeeRating(sessionId, studentId, dto, user);
  }

  @Delete('sessions/:sessionId/attendees/:studentId')
  @ApiOperation({ summary: 'Remove student attendee from a peer tutoring session' })
  @RequirePermission('peer_learning.peer_session_attendee.delete')
  async deleteAttendee(
    @Param('sessionId') sessionId: string,
    @Param('studentId') studentId: string,
    @CurrentUser() user: any
  ) {
    return this.service.deleteAttendee(sessionId, studentId, user);
  }

  @Get('sessions/:id')
  @ApiOperation({ summary: 'Get peer tutoring session details, attendee ratings, and workflow status' })
  @RequirePermission('peer_learning.peer_session.view')
  async getSession(@Param('id') id: string) {
    return this.service.getSession(id);
  }

  @Post('sessions')
  @ApiOperation({ summary: 'Schedule a student-led peer tutoring session' })
  @RequirePermission('peer_learning.peer_session.create')
  async createSession(@Body() dto: CreatePeerSessionDto, @CurrentUser() user: any) {
    return this.service.createSession(dto, user);
  }

  @Put('sessions/:id')
  @ApiOperation({ summary: 'Update a peer tutoring session' })
  @RequirePermission('peer_learning.peer_session.update')
  async updateSession(
    @Param('id') id: string,
    @Body() dto: UpdatePeerSessionDto,
    @CurrentUser() user: any
  ) {
    return this.service.updateSession(id, dto, user);
  }

  @Delete('sessions/:id')
  @ApiOperation({ summary: 'Delete a peer tutoring session' })
  @RequirePermission('peer_learning.peer_session.delete')
  async deleteSession(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.deleteSession(id, user);
  }

  // ----------------- ATTENDEES (peer_session_attendee) -----------------

  @Get('attendees/import/template')
  @ApiOperation({ summary: 'Download CSV template for importing peer session attendees' })
  @RequirePermission('peer_learning.peer_session_attendee.view')
  async downloadAttendeesImportTemplate(@Res({ passthrough: true }) res: Response) {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="peer_attendees_import_template.csv"');
    return this.service.getAttendeesImportTemplateCsv();
  }

  @Post('attendees/import')
  @ApiOperation({ summary: 'Import peer tutoring session attendees and ratings from CSV' })
  @RequirePermission('peer_learning.peer_session_attendee.create')
  async importAttendees(@Body() dto: PeerLearningImportCsvDto, @CurrentUser() user: any) {
    return this.service.importAttendeesCsv(dto, user);
  }

  @Get('attendees/export')
  @ApiOperation({ summary: 'Export peer session attendees and ratings as CSV' })
  @RequirePermission('peer_learning.peer_session_attendee.export')
  async exportAttendees(
    @Query() query: Record<string, any>,
    @CurrentUser() user: any,
    @Res({ passthrough: true }) res: Response
  ) {
    const csv = await this.service.exportAttendeesCsv(query, user);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="peer_attendees_export.csv"');
    return csv;
  }

  @Get('attendees')
  @ApiOperation({ summary: 'List peer tutoring session attendees and ratings' })
  @RequirePermission('peer_learning.peer_session_attendee.view')
  async listAttendees(@Query() query: Record<string, any>) {
    return this.service.listAttendees(query);
  }

  @Post('attendees')
  @ApiOperation({ summary: 'Register an attendee and optional rating for a peer tutoring session' })
  @RequirePermission('peer_learning.peer_session_attendee.create')
  async upsertAttendee(@Body() dto: UpsertPeerSessionAttendeeDto, @CurrentUser() user: any) {
    return this.service.upsertAttendee(dto, user);
  }
}
