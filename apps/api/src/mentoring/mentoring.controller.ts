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
import { MentoringService } from './mentoring.service.js';
import { MentoringReports360Service } from './mentoring-reports-360.service.js';
import {
  BulkCreateMentorAssignmentsDto,
  BulkDecideMenteeTransfersDto,
  BulkRemoveMentorAssignmentsDto,
  BulkTransferMenteesDto,
  BulkUpdateAssignmentDurationDto,
  BulkUpdateMeetingResponsesDto,
  CreateMenteeTransferDto,
  CreateMentorAssignmentDto,
  CreateMentoringGuidelineDto,
  CreateMentoringMeetingDto,
  CreateMentoringQuestionDto,
  DecideMenteeTransferDto,
  ManageMeetingParticipantsDto,
  ManageMeetingQuestionsDto,
  MentoringImportCsvDto,
  PrintMentoringDocumentDto,
  SendMenteeEmailDto,
  StudentRequestMentorTransferDto,
  StudentSolveMeetingQuestionsDto,
  UpdateMentoringGuidelineDto,
  UpdateMentoringMeetingDto,
  UpdateMentoringQuestionDto,
  UpdateMentoringSettingsDto,
  UpdateMentorAssignmentDurationDto,
  UploadMentoringAttachmentDto,
  UpsertMentoringParticipantDto,
  UpsertMentoringResponseDto,
  UpsertMentoringTemplateDto,
} from './dto/mentoring.dto.js';

@ApiTags('Mentoring')
@ApiBearerAuth()
@RequireModule('mentoring')
@Controller('mentoring')
export class MentoringController {
  constructor(
    private readonly core: MentoringService,
    private readonly reports360: MentoringReports360Service
  ) {}

  // =========================================================================
  // 1. OVERVIEW, SETTINGS, TEMPLATES, ATTACHMENTS, PRINT & IMPORT ERRORS
  // =========================================================================

  @Get('overview')
  @ApiOperation({ summary: 'Mentoring Overview dashboard KPIs, recent meetings, department breakdown, and lookups' })
  @RequirePermission('mentoring.mentor_assignment.view')
  async getOverview(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.core.getOverview(query, user);
  }

  @Get('settings')
  @ApiOperation({ summary: 'Get Custom Header, Footer, Signature & Display settings for Mentoring Reports' })
  @RequirePermission('mentoring.mentor_assignment.view')
  async getSettings() {
    return this.core.getSettings();
  }

  @Put('settings')
  @ApiOperation({ summary: 'Configure Custom Header, Footer, Mentor Signature & Display settings for Mentoring Reports' })
  @RequirePermission('mentoring.settings.configure')
  async updateSettings(@Body() dto: UpdateMentoringSettingsDto, @CurrentUser() user: any) {
    return this.core.updateSettings(dto, user);
  }

  @Get('templates')
  @ApiOperation({ summary: 'List editable document_template designs for Mentoring prints & reports' })
  @RequirePermission('mentoring.mentor_assignment.view')
  async listTemplates() {
    return this.core.listTemplates();
  }

  @Post('templates')
  @ApiOperation({ summary: 'Create or update a Mentoring document_template' })
  @RequirePermission('mentoring.settings.configure')
  async upsertTemplate(@Body() dto: UpsertMentoringTemplateDto, @CurrentUser() user: any) {
    return this.core.upsertTemplate(dto, user);
  }

  @Post('files')
  @ApiOperation({ summary: 'Upload an attachment (stored_file) for meetings, guidelines, rules, signature, or mentee emails' })
  @RequirePermission('mentoring.mentoring_meeting.create')
  async uploadAttachment(@Body() dto: UploadMentoringAttachmentDto, @CurrentUser() user: any) {
    return this.core.uploadAttachment(dto, user);
  }

  @Post('print')
  @ApiOperation({ summary: 'Render Mentee Meeting Print, Mentoring Reports, or 360 Mentee Dossier to PDF via document_template' })
  @RequirePermission('mentoring.mentor_assignment.view')
  async printDocument(@Body() dto: PrintMentoringDocumentDto, @CurrentUser() user: any) {
    return this.reports360.printDocument(dto, user);
  }

  @Get('import-jobs/:jobId/errors')
  @ApiOperation({ summary: 'Download CSV validation error report for a mentoring import job' })
  @RequirePermission('mentoring.mentor_assignment.view')
  async downloadImportJobErrors(@Param('jobId') jobId: string, @Res({ passthrough: true }) res: Response) {
    const csv = await this.core.getImportJobErrorsCsv(jobId);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="mentoring_import_errors_${jobId}.csv"`);
    return csv;
  }

  // =========================================================================
  // 2. MENTORS OVERVIEW & MENTOR ASSIGNMENTS (mentor_assignment)
  // =========================================================================

  @Get('mentors')
  @ApiOperation({ summary: 'Mentors Overview with enhanced section, semester, department, and assignment filters' })
  @RequirePermission('mentoring.mentor_assignment.view')
  async listMentors(@Query() query: Record<string, any>) {
    return this.core.listMentorsOverview(query);
  }

  @Get('assignments/import/template')
  @ApiOperation({ summary: 'Download CSV template for importing mentor-mentee assignments' })
  @RequirePermission('mentoring.mentor_assignment.view')
  async downloadAssignmentsImportTemplate(@Res({ passthrough: true }) res: Response) {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="mentor_assignments_import_template.csv"');
    return this.core.getAssignmentsImportTemplateCsv();
  }

  @Post('assignments/import')
  @ApiOperation({ summary: 'Import mentor-mentee assignments from CSV' })
  @RequirePermission('mentoring.mentor_assignment.create')
  async importAssignments(@Body() dto: MentoringImportCsvDto, @CurrentUser() user: any) {
    return this.core.importAssignmentsCsv(dto, user);
  }

  @Get('assignments/export')
  @ApiOperation({ summary: 'Export active/inactive mentor assignments matching filters as CSV' })
  @RequirePermission('mentoring.mentor_assignment.export')
  async exportAssignments(
    @Query() query: Record<string, any>,
    @CurrentUser() user: any,
    @Res({ passthrough: true }) res: Response
  ) {
    const csv = await this.core.exportAssignmentsCsv(query, user);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="mentor_assignments_export.csv"');
    return csv;
  }

  @Post('assignments/bulk')
  @ApiOperation({ summary: 'Add multiple mentees to a mentor' })
  @RequirePermission('mentoring.mentor_assignment.create')
  async bulkCreateAssignments(@Body() dto: BulkCreateMentorAssignmentsDto, @CurrentUser() user: any) {
    return this.core.bulkCreateAssignments(dto, user);
  }

  @Put('assignments/bulk-duration')
  @ApiOperation({ summary: 'Update assignment duration (from_date / to_date) for selected active or inactive mentees' })
  @RequirePermission('mentoring.mentor_assignment.update')
  async bulkUpdateAssignmentDuration(@Body() dto: BulkUpdateAssignmentDurationDto, @CurrentUser() user: any) {
    return this.core.bulkUpdateAssignmentDuration(dto, user);
  }

  @Post('assignments/bulk-remove')
  @ApiOperation({ summary: 'Remove or inactivate selected active or inactive mentee(s)' })
  @RequirePermission('mentoring.mentor_assignment.delete')
  async bulkRemoveAssignments(@Body() dto: BulkRemoveMentorAssignmentsDto, @CurrentUser() user: any) {
    return this.core.bulkRemoveAssignments(dto, user);
  }

  @Get('assignments')
  @ApiOperation({ summary: 'List active or inactive mentees ordered by Admission Serial Number' })
  @RequirePermission('mentoring.mentor_assignment.view')
  async listAssignments(@Query() query: Record<string, any>) {
    return this.core.listAssignments(query);
  }

  @Get('assignments/:id')
  @ApiOperation({ summary: 'Get mentor assignment details' })
  @RequirePermission('mentoring.mentor_assignment.view')
  async getAssignment(@Param('id') id: string) {
    return this.core.getAssignment(id);
  }

  @Post('assignments')
  @ApiOperation({ summary: 'Add a mentee assignment to a mentor' })
  @RequirePermission('mentoring.mentor_assignment.create')
  async createAssignment(@Body() dto: CreateMentorAssignmentDto, @CurrentUser() user: any) {
    return this.core.createAssignment(dto, user);
  }

  @Put('assignments/:id')
  @ApiOperation({ summary: 'Update duration or mentor on a mentee assignment' })
  @RequirePermission('mentoring.mentor_assignment.update')
  async updateAssignment(
    @Param('id') id: string,
    @Body() dto: UpdateMentorAssignmentDurationDto,
    @CurrentUser() user: any
  ) {
    return this.core.updateAssignmentDuration(id, dto, user);
  }

  @Delete('assignments/:id')
  @ApiOperation({ summary: 'Remove or inactivate a mentee assignment' })
  @RequirePermission('mentoring.mentor_assignment.delete')
  async deleteAssignment(
    @Param('id') id: string,
    @Query('mode') mode: 'inactivate' | 'delete' = 'delete',
    @CurrentUser() user: any
  ) {
    return this.core.deleteOrInactivateAssignment(id, mode === 'inactivate' ? 'inactivate' : 'delete', user);
  }

  // =========================================================================
  // 3. MEETINGS (mentoring_meeting), PARTICIPANTS & MEETING QUESTIONS
  // =========================================================================

  @Get('meetings/import/template')
  @ApiOperation({ summary: 'Download CSV template for importing mentoring meetings' })
  @RequirePermission('mentoring.mentoring_meeting.view')
  async downloadMeetingsImportTemplate(@Res({ passthrough: true }) res: Response) {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="mentoring_meetings_import_template.csv"');
    return this.core.getMeetingsImportTemplateCsv();
  }

  @Post('meetings/import')
  @ApiOperation({ summary: 'Import mentoring meetings and participants from CSV' })
  @RequirePermission('mentoring.mentoring_meeting.create')
  async importMeetings(@Body() dto: MentoringImportCsvDto, @CurrentUser() user: any) {
    return this.core.importMeetingsCsv(dto, user);
  }

  @Get('meetings/export')
  @ApiOperation({ summary: 'Export mentoring meetings matching filters as CSV' })
  @RequirePermission('mentoring.mentoring_meeting.export')
  async exportMeetings(
    @Query() query: Record<string, any>,
    @CurrentUser() user: any,
    @Res({ passthrough: true }) res: Response
  ) {
    const csv = await this.core.exportMeetingsCsv(query, user);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="mentoring_meetings_export.csv"');
    return csv;
  }

  @Get('meetings')
  @ApiOperation({ summary: 'List and search mentoring meetings / discussions with filters, sort, and pagination' })
  @RequirePermission('mentoring.mentoring_meeting.view')
  async listMeetings(@Query() query: Record<string, any>) {
    return this.core.listMeetings(query);
  }

  @Post('meetings/:id/participants')
  @ApiOperation({ summary: 'Manage mentees for a meeting: add mentee(s), remove mentee(s), and mark attendance' })
  @RequirePermission('mentoring.mentoring_participant.update')
  async manageMeetingParticipants(
    @Param('id') id: string,
    @Body() dto: ManageMeetingParticipantsDto,
    @CurrentUser() user: any
  ) {
    return this.core.manageMeetingParticipants(id, dto, user);
  }

  @Delete('meetings/:id/participants/:studentId')
  @ApiOperation({ summary: 'Remove a mentee from a meeting' })
  @RequirePermission('mentoring.mentoring_participant.delete')
  async removeMeetingParticipant(
    @Param('id') id: string,
    @Param('studentId') studentId: string,
    @CurrentUser() user: any
  ) {
    return this.core.removeMeetingParticipant(id, studentId, user);
  }

  @Post('meetings/:id/questions')
  @ApiOperation({ summary: 'Add or remove questions on a meeting (Web & Faculty Mobile App enhancement)' })
  @RequirePermission('mentoring.mentoring_meeting.update')
  async manageMeetingQuestions(
    @Param('id') id: string,
    @Body() dto: ManageMeetingQuestionsDto,
    @CurrentUser() user: any
  ) {
    return this.core.manageMeetingQuestions(id, dto, user);
  }

  @Delete('meetings/:id/questions/:questionId')
  @ApiOperation({ summary: 'Remove a question from a meeting (Web & Faculty Mobile App enhancement)' })
  @RequirePermission('mentoring.mentoring_meeting.update')
  async removeMeetingQuestion(
    @Param('id') id: string,
    @Param('questionId') questionId: string,
    @CurrentUser() user: any
  ) {
    return this.core.removeMeetingQuestion(id, questionId, user);
  }

  @Post('meetings/:id/responses/bulk')
  @ApiOperation({ summary: 'Update questionnaire responses and multi-line mentor replies for selected mentees' })
  @RequirePermission('mentoring.mentoring_response.update')
  async bulkUpdateMeetingResponses(
    @Param('id') id: string,
    @Body() dto: BulkUpdateMeetingResponsesDto,
    @CurrentUser() user: any
  ) {
    return this.core.bulkUpdateMeetingResponses(id, dto, user);
  }

  @Get('meetings/:id')
  @ApiOperation({ summary: 'View Meeting Details including link, attachments, participants, questions, and responses' })
  @RequirePermission('mentoring.mentoring_meeting.view')
  async getMeeting(@Param('id') id: string) {
    return this.core.getMeeting(id);
  }

  @Post('meetings')
  @ApiOperation({ summary: 'Add Meeting / Discussion' })
  @RequirePermission('mentoring.mentoring_meeting.create')
  async createMeeting(@Body() dto: CreateMentoringMeetingDto, @CurrentUser() user: any) {
    return this.core.createMeeting(dto, user);
  }

  @Put('meetings/:id')
  @ApiOperation({ summary: 'Edit Meeting / Discussion' })
  @RequirePermission('mentoring.mentoring_meeting.update')
  async updateMeeting(@Param('id') id: string, @Body() dto: UpdateMentoringMeetingDto, @CurrentUser() user: any) {
    return this.core.updateMeeting(id, dto, user);
  }

  @Delete('meetings/:id')
  @ApiOperation({ summary: 'Delete Meeting / Discussion' })
  @RequirePermission('mentoring.mentoring_meeting.delete')
  async deleteMeeting(@Param('id') id: string, @CurrentUser() user: any) {
    return this.core.deleteMeeting(id, user);
  }

  @Get('participants/export')
  @ApiOperation({ summary: 'Export mentoring meeting participants as CSV' })
  @RequirePermission('mentoring.mentoring_participant.export')
  async exportParticipants(
    @Query() query: Record<string, any>,
    @CurrentUser() user: any,
    @Res({ passthrough: true }) res: Response
  ) {
    const csv = await this.core.exportParticipantsCsv(query, user);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="mentoring_participants_export.csv"');
    return csv;
  }

  @Get('participants')
  @ApiOperation({ summary: 'List mentoring meeting participants' })
  @RequirePermission('mentoring.mentoring_participant.view')
  async listParticipants(@Query() query: Record<string, any>) {
    return this.core.listParticipants(query);
  }

  @Post('participants')
  @ApiOperation({ summary: 'Add or update a mentoring meeting participant' })
  @RequirePermission('mentoring.mentoring_participant.create')
  async upsertParticipant(@Body() dto: UpsertMentoringParticipantDto, @CurrentUser() user: any) {
    return this.core.upsertParticipant(dto, user);
  }

  // =========================================================================
  // 4. QUESTIONS (mentoring_question) & RESPONSES (mentoring_response)
  // =========================================================================

  @Get('questions/import/template')
  @ApiOperation({ summary: 'Download CSV template for importing mentoring questions' })
  @RequirePermission('mentoring.mentoring_question.view')
  async downloadQuestionsImportTemplate(@Res({ passthrough: true }) res: Response) {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="mentoring_questions_import_template.csv"');
    return this.core.getQuestionsImportTemplateCsv();
  }

  @Post('questions/import')
  @ApiOperation({ summary: 'Import mentoring questions from CSV' })
  @RequirePermission('mentoring.mentoring_question.create')
  async importQuestions(@Body() dto: MentoringImportCsvDto, @CurrentUser() user: any) {
    return this.core.importQuestionsCsv(dto, user);
  }

  @Get('questions/export')
  @ApiOperation({ summary: 'Export mentoring questions matching filters as CSV' })
  @RequirePermission('mentoring.mentoring_question.export')
  async exportQuestions(
    @Query() query: Record<string, any>,
    @CurrentUser() user: any,
    @Res({ passthrough: true }) res: Response
  ) {
    const csv = await this.core.exportQuestionsCsv(query, user);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="mentoring_questions_export.csv"');
    return csv;
  }

  @Get('questions')
  @ApiOperation({ summary: 'Questions Overview with filters for kind, active status, and search' })
  @RequirePermission('mentoring.mentoring_question.view')
  async listQuestions(@Query() query: Record<string, any>) {
    return this.core.listQuestions(query);
  }

  @Get('questions/:id')
  @ApiOperation({ summary: 'Get mentoring question details' })
  @RequirePermission('mentoring.mentoring_question.view')
  async getQuestion(@Param('id') id: string) {
    return this.core.getQuestion(id);
  }

  @Post('questions')
  @ApiOperation({ summary: 'Add Question' })
  @RequirePermission('mentoring.mentoring_question.create')
  async createQuestion(@Body() dto: CreateMentoringQuestionDto, @CurrentUser() user: any) {
    return this.core.createQuestion(dto, user);
  }

  @Put('questions/:id')
  @ApiOperation({ summary: 'Edit Question' })
  @RequirePermission('mentoring.mentoring_question.update')
  async updateQuestion(@Param('id') id: string, @Body() dto: UpdateMentoringQuestionDto, @CurrentUser() user: any) {
    return this.core.updateQuestion(id, dto, user);
  }

  @Delete('questions/:id')
  @ApiOperation({ summary: 'Delete or deactivate a mentoring question' })
  @RequirePermission('mentoring.mentoring_question.delete')
  async deleteQuestion(@Param('id') id: string, @CurrentUser() user: any) {
    return this.core.deleteOrDeactivateQuestion(id, user);
  }

  @Get('responses/export')
  @ApiOperation({ summary: 'Export mentoring questionnaire responses and mentor replies as CSV' })
  @RequirePermission('mentoring.mentoring_response.export')
  async exportResponses(
    @Query() query: Record<string, any>,
    @CurrentUser() user: any,
    @Res({ passthrough: true }) res: Response
  ) {
    const csv = await this.core.exportResponsesCsv(query, user);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="mentoring_responses_export.csv"');
    return csv;
  }

  @Get('responses')
  @ApiOperation({ summary: 'List mentoring questionnaire responses' })
  @RequirePermission('mentoring.mentoring_response.view')
  async listResponses(@Query() query: Record<string, any>) {
    return this.core.listResponses(query);
  }

  @Post('responses')
  @ApiOperation({ summary: 'Upsert a mentee questionnaire response or multi-line mentor reply' })
  @RequirePermission('mentoring.mentoring_response.create')
  async upsertResponse(@Body() dto: UpsertMentoringResponseDto, @CurrentUser() user: any) {
    return this.core.upsertResponse(dto, user);
  }

  @Delete('responses/:meetingId/:questionId/:studentId')
  @ApiOperation({ summary: 'Delete a mentoring questionnaire response' })
  @RequirePermission('mentoring.mentoring_response.delete')
  async deleteResponse(
    @Param('meetingId') meetingId: string,
    @Param('questionId') questionId: string,
    @Param('studentId') studentId: string,
    @CurrentUser() user: any
  ) {
    return this.core.deleteResponse(meetingId, questionId, studentId, user);
  }

  // =========================================================================
  // 5. RULES (settings) & GUIDELINES (feature) — mentoring_guideline
  // =========================================================================

  @Get('guidelines/import/template')
  @ApiOperation({ summary: 'Download CSV template for importing mentoring rules and guidelines' })
  @RequirePermission('mentoring.mentoring_guideline.view')
  async downloadGuidelinesImportTemplate(@Res({ passthrough: true }) res: Response) {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="mentoring_guidelines_import_template.csv"');
    return this.core.getGuidelinesImportTemplateCsv();
  }

  @Post('guidelines/import')
  @ApiOperation({ summary: 'Import mentoring rules and guidelines from CSV' })
  @RequirePermission('mentoring.mentoring_guideline.create')
  async importGuidelines(@Body() dto: MentoringImportCsvDto, @CurrentUser() user: any) {
    return this.core.importGuidelinesCsv(dto, user);
  }

  @Get('guidelines/export')
  @ApiOperation({ summary: 'Export mentoring rules and guidelines as CSV' })
  @RequirePermission('mentoring.mentoring_guideline.export')
  async exportGuidelines(
    @Query() query: Record<string, any>,
    @CurrentUser() user: any,
    @Res({ passthrough: true }) res: Response
  ) {
    const csv = await this.core.exportGuidelinesCsv(query, user);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="mentoring_guidelines_export.csv"');
    return csv;
  }

  @Get('guidelines')
  @ApiOperation({ summary: 'List Mentoring Guidelines and Rules (filterable by kind=rule|guideline)' })
  @RequirePermission('mentoring.mentoring_guideline.view')
  async listGuidelines(@Query() query: Record<string, any>) {
    return this.core.listGuidelines(query);
  }

  @Get('guidelines/:id')
  @ApiOperation({ summary: 'View Guideline or Rule details including attachment' })
  @RequirePermission('mentoring.mentoring_guideline.view')
  async getGuideline(@Param('id') id: string) {
    return this.core.getGuideline(id);
  }

  @Post('guidelines')
  @ApiOperation({ summary: 'Add Guideline or Rule with optional attachment' })
  @RequirePermission('mentoring.mentoring_guideline.create')
  async createGuideline(@Body() dto: CreateMentoringGuidelineDto, @CurrentUser() user: any) {
    return this.core.createGuideline(dto, user);
  }

  @Put('guidelines/:id')
  @ApiOperation({ summary: 'Edit Guideline or Rule' })
  @RequirePermission('mentoring.mentoring_guideline.update')
  async updateGuideline(
    @Param('id') id: string,
    @Body() dto: UpdateMentoringGuidelineDto,
    @CurrentUser() user: any
  ) {
    return this.core.updateGuideline(id, dto, user);
  }

  @Delete('guidelines/:id')
  @ApiOperation({ summary: 'Delete Guideline or Rule' })
  @RequirePermission('mentoring.mentoring_guideline.delete')
  async deleteGuideline(@Param('id') id: string, @CurrentUser() user: any) {
    return this.core.deleteGuideline(id, user);
  }

  @Get('rules')
  @ApiOperation({ summary: 'Rules Overview (kind=rule)' })
  @RequirePermission('mentoring.mentoring_guideline.view')
  async listRules(@Query() query: Record<string, any>) {
    return this.core.listGuidelines({ ...query, kind: 'rule' });
  }

  @Post('rules')
  @ApiOperation({ summary: 'Add Mentoring Rule (settings screen)' })
  @RequirePermission('mentoring.settings.configure')
  async createRule(@Body() dto: CreateMentoringGuidelineDto, @CurrentUser() user: any) {
    return this.core.createGuideline({ ...dto, kind: 'rule' }, user);
  }

  @Put('rules/:id')
  @ApiOperation({ summary: 'Edit Mentoring Rule (settings screen)' })
  @RequirePermission('mentoring.settings.configure')
  async updateRule(@Param('id') id: string, @Body() dto: UpdateMentoringGuidelineDto, @CurrentUser() user: any) {
    return this.core.updateGuideline(id, { ...dto, kind: 'rule' }, user);
  }

  // =========================================================================
  // 6. MENTEE TRANSFERS & APPROVALS (mentee_transfer)
  // =========================================================================

  @Get('transfers/export')
  @ApiOperation({ summary: 'Export mentee transfer requests and history matching filters as CSV' })
  @RequirePermission('mentoring.mentee_transfer.export')
  async exportTransfers(
    @Query() query: Record<string, any>,
    @CurrentUser() user: any,
    @Res({ passthrough: true }) res: Response
  ) {
    const csv = await this.core.exportTransfersCsv(query, user);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="mentee_transfers_export.csv"');
    return csv;
  }

  @Post('transfers/bulk')
  @ApiOperation({ summary: 'Transfer selected active mentees to another mentor' })
  @RequirePermission('mentoring.mentee_transfer.create')
  async bulkTransferMentees(@Body() dto: BulkTransferMenteesDto, @CurrentUser() user: any) {
    return this.core.bulkTransferMentees(dto, user);
  }

  @Post('transfers/bulk-decide')
  @ApiOperation({ summary: 'Bulk Approve/Decline mentee transfer requests via workflow engine' })
  @RequirePermission('mentoring.mentee_transfer.approve')
  async bulkDecideTransfers(@Body() dto: BulkDecideMenteeTransfersDto, @CurrentUser() user: any) {
    return this.core.bulkDecideTransfers(dto, user);
  }

  @Get('transfers')
  @ApiOperation({ summary: 'Transfer Mentees Requests & Transfer History with filters' })
  @RequirePermission('mentoring.mentee_transfer.view')
  async listTransfers(@Query() query: Record<string, any>) {
    return this.core.listTransfers(query);
  }

  @Post('transfers/:id/decide')
  @ApiOperation({ summary: 'Approve or Decline a mentee transfer request via workflow engine' })
  @RequirePermission('mentoring.mentee_transfer.approve')
  async decideTransfer(
    @Param('id') id: string,
    @Body() dto: DecideMenteeTransferDto,
    @CurrentUser() user: any
  ) {
    return this.core.decideTransfer(id, dto, user);
  }

  @Get('transfers/:id')
  @ApiOperation({ summary: 'Get mentee transfer request details' })
  @RequirePermission('mentoring.mentee_transfer.view')
  async getTransfer(@Param('id') id: string) {
    return this.core.getTransfer(id);
  }

  @Post('transfers')
  @ApiOperation({ summary: 'Transfer Active Mentee / Request mentee transfer' })
  @RequirePermission('mentoring.mentee_transfer.create')
  async createTransfer(@Body() dto: CreateMenteeTransferDto, @CurrentUser() user: any) {
    return this.core.createTransfer(dto, user);
  }

  @Delete('transfers/:id')
  @ApiOperation({ summary: 'Delete a mentee transfer record' })
  @RequirePermission('mentoring.mentee_transfer.delete')
  async deleteTransfer(@Param('id') id: string, @CurrentUser() user: any) {
    return this.core.deleteTransfer(id, user);
  }

  // =========================================================================
  // 7. REPORTS (meetings_report, mentor_count_report, mentees_detail_report, class_mapping_report)
  // =========================================================================

  @Get('reports')
  @ApiOperation({ summary: 'Mentoring Reports Overview catalog and semester-wise filtering clarification' })
  @RequirePermission('mentoring.mentor_assignment.view')
  getReportsCatalog() {
    return this.reports360.getReportsCatalog();
  }

  @Get('reports/:reportCode/export')
  @ApiOperation({ summary: 'Export any Mentoring Report matching on-screen filters as CSV' })
  @RequirePermission('mentoring.mentor_assignment.export')
  async exportReport(
    @Param('reportCode') reportCode: string,
    @Query() query: Record<string, any>,
    @CurrentUser() user: any,
    @Res({ passthrough: true }) res: Response
  ) {
    const csv = await this.reports360.exportReportCsv(reportCode, query, user);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${reportCode}.csv"`);
    return csv;
  }

  @Get('reports/:reportCode')
  @ApiOperation({ summary: 'Run a Mentoring Report with advanced filters' })
  @RequirePermission('mentoring.mentor_assignment.view')
  async runReport(@Param('reportCode') reportCode: string, @Query() query: Record<string, any>) {
    return this.reports360.runReport(reportCode, query);
  }

  // =========================================================================
  // 8. STAFF SELF-SERVICE: MY MENTEES, 360-DEGREE MENTEE VIEW & EMAILS
  // =========================================================================

  @Get('my-mentees')
  @ApiOperation({ summary: 'Staff Self-Service My Mentees Overview with active & inactive visibility' })
  @RequirePermission('mentoring.mentor_assignment.view')
  async getMyMentees(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    const meta = await this.core.getMyMenteesDashboard(query, user);
    const mentorId = meta.mentor?.mentor_id;
    const [activeRes, inactiveRes, meetingsRes, guidelinesRes] = await Promise.all([
      this.core.listAssignments({
        ...query,
        ...(mentorId ? { mentor_id: mentorId } : {}),
        status: 'active',
        limit: 200,
      }),
      this.core.listAssignments({
        ...query,
        ...(mentorId ? { mentor_id: mentorId } : {}),
        status: 'inactive',
        limit: 200,
      }),
      this.core.listMeetings({
        ...(mentorId ? { mentor_id: mentorId } : {}),
        limit: 50,
      }),
      this.core.listGuidelines({ limit: 50 }),
    ]);

    return {
      ...meta,
      counts: {
        active_mentees: activeRes.total,
        inactive_mentees: inactiveRes.total,
        meetings_conducted: meetingsRes.total,
      },
      active_mentees: activeRes.data,
      inactive_mentees: inactiveRes.data,
      meetings: meetingsRes.data,
      guidelines: guidelinesRes.data,
    };
  }

  @Post('my-mentees/email')
  @ApiOperation({
    summary: 'Send Personalized Email Communication with Dynamic Parameters and File Attachments to Mentees',
  })
  @RequirePermission('mentoring.mentor_assignment.update')
  async sendPersonalizedMenteeEmail(@Body() dto: SendMenteeEmailDto, @CurrentUser() user: any) {
    return this.core.sendPersonalizedMenteeEmail(dto, user);
  }

  @Get('mentees/:studentId/360')
  @ApiOperation({
    summary:
      '360-Degree Mentee View reading attendance, exam, results, assignments, library, LMS, events, feedback, consent, interview, and fees via each module read API respecting module switches',
  })
  @RequirePermission('mentoring.mentor_assignment.view')
  async getMentee360View(@Param('studentId') studentId: string) {
    return this.reports360.getMentee360View(studentId);
  }

  // =========================================================================
  // 9. STUDENT WEB & STUDENT APP (MEETINGS, SOLVE QUESTIONS, MENTOR REQUESTS)
  // =========================================================================

  @Get('student/portal')
  @ApiOperation({ summary: 'Student Web & Student App Mentoring dashboard, meetings, questions, and mentors' })
  @RequirePermission('mentoring.mentoring_meeting.view')
  async getStudentPortal(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.core.getStudentPortal(query, user);
  }

  @Post('student/meetings/:id/solve')
  @ApiOperation({ summary: 'Student Web & Student App: Solve meeting questionnaire questions and submit feedback' })
  @RequirePermission('mentoring.mentoring_response.create')
  async studentSolveQuestions(
    @Param('id') id: string,
    @Body() dto: StudentSolveMeetingQuestionsDto,
    @Query('student_id') studentId: string | undefined,
    @CurrentUser() user: any
  ) {
    return this.core.studentSolveMeetingQuestions(id, dto, user, studentId);
  }

  @Post('student/transfer-requests')
  @ApiOperation({ summary: 'Student App Mentors: Request mentor assignment / transfer' })
  @RequirePermission('mentoring.mentee_transfer.create')
  async studentRequestMentorTransfer(
    @Body() dto: StudentRequestMentorTransferDto,
    @Query('student_id') studentId: string | undefined,
    @CurrentUser() user: any
  ) {
    return this.core.studentRequestMentorTransfer(dto, user, studentId);
  }
}
