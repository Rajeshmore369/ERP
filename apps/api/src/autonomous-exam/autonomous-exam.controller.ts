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
import { Public } from '../common/decorators/public-route.decorator.js';
import { RequireModule } from '../common/decorators/require-module.decorator.js';
import { RequirePermission } from '../common/decorators/require-permission.decorator.js';
import { AutonomousExamSettingsService } from './autonomous-exam-settings.service.js';
import { AutonomousExamOperationsService } from './autonomous-exam-operations.service.js';
import { AutonomousExamResultsService } from './autonomous-exam-results.service.js';
import {
  AddPaperQuestionDto,
  ApplyMarksModerationDto,
  AssignExamModeratorDto,
  AutoGenerateQuestionPaperDto,
  AutonomousExamImportCsvDto,
  AutonomousExamPrintDto,
  AwardGraceMarksDto,
  BulkConfirmModerationDto,
  BulkExamStatusActionDto,
  BulkRevaluationActionDto,
  CalculateResultDto,
  ConfigureLearnerLevelsDto,
  CreateAssessmentDto,
  CreateAutonomousExamDto,
  CreateExamResultDto,
  CreateModeratorSuggestionDto,
  CreateRevaluationRequestDto,
  CreateTranscriptRequestDto,
  DecideResultApprovalDto,
  DecideTranscriptRequestDto,
  EvaluateBookletByBarcodeDto,
  GenerateBarcodesDto,
  GenerateHallTicketsDto,
  GenerateSeatingDto,
  IssueGradeCardsDto,
  ManagePaperSetDto,
  PacketBarcodeActionDto,
  PublicResultLookupDto,
  RegisterExamStudentsDto,
  ReviewExamFormApplicationDto,
  ReviewQuestionPaperDto,
  SendAutonomousExamEmailDto,
  SubmitExamFormApplicationDto,
  UpdateAssessmentDto,
  UpdateAssessmentTypeDto,
  UpdateAutonomousExamDto,
  UpdateAutonomousExamSettingsDto,
  UpdateExamResultDto,
  UpdateExamSessionDto,
  UpdateRevaluationRequestDto,
  UpdateStudentPerformanceDto,
  UploadBookletScanDto,
  UpsertAccessGrantDto,
  UpsertAnswerSheetPacketDto,
  UpsertApproverConfigDto,
  UpsertAssessmentTypeDto,
  UpsertCampusBuildingDto,
  UpsertCourseExamSettingDto,
  UpsertDetentionRecordDto,
  UpsertDocumentTemplateDto,
  UpsertExamFeeHeadDto,
  UpsertExamFormDto,
  UpsertExamHallDto,
  UpsertExamModeratorDto,
  UpsertExamSessionDto,
  UpsertGraceMarkRuleDto,
  UpsertGradeCardStructureDto,
  UpsertGradePatternDto,
  UpsertGradePenaltyDto,
  UpsertLookupItemDto,
  UpsertMalpracticeCaseDto,
  UpsertModerationCriteriaDto,
  UpsertPassingRuleDto,
  UpsertQuestionPaperPatternDto,
  UpsertRemunerationDto,
  UpsertResultLedgerDto,
  UpsertResultTemplateDto,
  VerifyRazorpayExamPaymentDto,
} from './dto/autonomous-exam.dto.js';

@ApiTags('Autonomous Exam Office (COE)')
@ApiBearerAuth()
@RequireModule('autonomous_exam')
@Controller('autonomous-exam')
export class AutonomousExamController {
  constructor(
    private readonly settings: AutonomousExamSettingsService,
    private readonly ops: AutonomousExamOperationsService,
    private readonly results: AutonomousExamResultsService
  ) {}

  // =========================================================================
  // 1. OVERVIEW, SETTINGS BUNDLE, PRINT PDF, IMPORT ERRORS & ACTIVITY LOGS
  // =========================================================================

  @Get('overview')
  @ApiOperation({ summary: 'Assessment Dashboard KPIs, month/date filtered assessments, setter-evaluator matrix & lookups' })
  @RequirePermission('autonomous_exam.assessment.view')
  async getOverview(@Query() query: Record<string, any>) {
    return this.ops.getDashboardOverview(query);
  }

  @Get('settings')
  @ApiOperation({ summary: 'Fetch complete Exam Office (Autonomous) configuration bundle across all settings tabs' })
  @RequirePermission('autonomous_exam.exam_session.view')
  async getSettingsBundle() {
    return this.settings.getSettingsBundle();
  }

  @Put('settings/general')
  @ApiOperation({ summary: 'Update general Exam Office toggles (grace marks on/off, DVS download/print access, barcode delegation)' })
  @RequirePermission('autonomous_exam.settings.configure')
  async updateGeneralSettings(@Body() dto: UpdateAutonomousExamSettingsDto, @CurrentUser() user: any) {
    return this.settings.updateGeneralSettings(dto, user);
  }

  @Get('activity-logs')
  @ApiOperation({ summary: 'List Exam Office audit_log activity history across assessments, barcodes, moderation & results' })
  @RequirePermission('autonomous_exam.assessment.view')
  async listActivityLogs(@Query() query: Record<string, any>) {
    return this.settings.listActivityLogs(query);
  }

  @Post('print')
  @ApiOperation({ summary: 'Render Hall Ticket, Barcode, Fee Receipt, Question Paper, Result Ledger, Grade Card or Transcript PDF via document_template' })
  @RequirePermission('autonomous_exam.assessment.view')
  async printDocument(@Body() dto: AutonomousExamPrintDto, @CurrentUser() user: any) {
    return this.results.printDocument(dto, user);
  }

  @Get('import-jobs/:jobId/errors')
  @ApiOperation({ summary: 'Download CSV validation errors for an autonomous_exam import job' })
  @RequirePermission('autonomous_exam.assessment.view')
  async downloadImportJobErrors(@Param('jobId') jobId: string, @Res({ passthrough: true }) res: Response) {
    const csv = await this.settings.getImportJobErrorsCsv(jobId);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="autonomous_exam_import_errors_${jobId}.csv"`);
    return csv;
  }

  // =========================================================================
  // 2. SESSIONS, ASSESSMENT TYPES, LOOKUPS, TEMPLATES, GRANTS & APPROVERS
  // =========================================================================

  @Get('sessions')
  @ApiOperation({ summary: 'List examination sessions with search, filter, sort & pagination' })
  @RequirePermission('autonomous_exam.exam_session.view')
  async listSessions(@Query() query: Record<string, any>) {
    return this.settings.listExamSessions(query);
  }

  @Get('sessions/export')
  @ApiOperation({ summary: 'Export examination sessions as CSV' })
  @RequirePermission('autonomous_exam.exam_session.export')
  async exportSessions(@Query() query: Record<string, any>, @Res({ passthrough: true }) res: Response) {
    const csv = await this.settings.exportExamSessionsCsv(query);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="exam_sessions.csv"');
    return csv;
  }

  @Post('sessions')
  @ApiOperation({ summary: 'Create an examination session' })
  @RequirePermission('autonomous_exam.exam_session.create')
  async createSession(@Body() dto: UpsertExamSessionDto, @CurrentUser() user: any) {
    return this.settings.createExamSession(dto, user);
  }

  @Put('sessions/:id')
  @ApiOperation({ summary: 'Update an examination session' })
  @RequirePermission('autonomous_exam.exam_session.update')
  async updateSession(@Param('id') id: string, @Body() dto: UpdateExamSessionDto, @CurrentUser() user: any) {
    return this.settings.updateExamSession(id, dto, user);
  }

  @Delete('sessions/:id')
  @ApiOperation({ summary: 'Delete or deactivate an examination session' })
  @RequirePermission('autonomous_exam.exam_session.delete')
  async deleteSession(@Param('id') id: string, @CurrentUser() user: any) {
    return this.settings.deleteExamSession(id, user);
  }

  @Get('assessment-types')
  @ApiOperation({ summary: 'List assessment types' })
  @RequirePermission('autonomous_exam.assessment_type.view')
  async listAssessmentTypes(@Query() query: Record<string, any>) {
    return this.settings.listAssessmentTypes(query);
  }

  @Post('assessment-types')
  @ApiOperation({ summary: 'Create assessment type' })
  @RequirePermission('autonomous_exam.assessment_type.create')
  async createAssessmentType(@Body() dto: UpsertAssessmentTypeDto, @CurrentUser() user: any) {
    return this.settings.createAssessmentType(dto, user);
  }

  @Put('assessment-types/:id')
  @ApiOperation({ summary: 'Update assessment type' })
  @RequirePermission('autonomous_exam.assessment_type.update')
  async updateAssessmentType(@Param('id') id: string, @Body() dto: UpdateAssessmentTypeDto, @CurrentUser() user: any) {
    return this.settings.updateAssessmentType(id, dto, user);
  }

  @Delete('assessment-types/:id')
  @ApiOperation({ summary: 'Delete or deactivate assessment type' })
  @RequirePermission('autonomous_exam.assessment_type.delete')
  async deleteAssessmentType(@Param('id') id: string, @CurrentUser() user: any) {
    return this.settings.deleteAssessmentType(id, user);
  }

  @Get('lookups/:listCode')
  @ApiOperation({ summary: 'List lookup values for result_type, grade_card_remark, or assessment_exam_type' })
  @RequirePermission('autonomous_exam.exam_session.view')
  async listLookupItems(@Param('listCode') listCode: string) {
    return this.settings.listLookupItems(listCode);
  }

  @Post('lookups')
  @ApiOperation({ summary: 'Create lookup item (Result Type, Grade Card Remark Library, Assessment Exam Type)' })
  @RequirePermission('autonomous_exam.settings.configure')
  async createLookupItem(@Body() dto: UpsertLookupItemDto, @CurrentUser() user: any) {
    return this.settings.upsertLookupItem(null, dto, user);
  }

  @Put('lookups/:id')
  @ApiOperation({ summary: 'Update lookup item' })
  @RequirePermission('autonomous_exam.settings.configure')
  async updateLookupItem(@Param('id') id: string, @Body() dto: UpsertLookupItemDto, @CurrentUser() user: any) {
    return this.settings.upsertLookupItem(id, dto, user);
  }

  @Delete('lookups/:id')
  @ApiOperation({ summary: 'Delete lookup item' })
  @RequirePermission('autonomous_exam.settings.configure')
  async deleteLookupItem(@Param('id') id: string, @CurrentUser() user: any) {
    return this.settings.deleteLookupItem(id, user);
  }

  @Post('settings/buildings')
  @ApiOperation({ summary: 'Create campus building for seating location' })
  @RequirePermission('autonomous_exam.settings.configure')
  async createBuilding(@Body() dto: UpsertCampusBuildingDto, @CurrentUser() user: any) {
    return this.settings.upsertBuilding(null, dto, user);
  }

  @Put('settings/buildings/:id')
  @ApiOperation({ summary: 'Update campus building' })
  @RequirePermission('autonomous_exam.settings.configure')
  async updateBuilding(@Param('id') id: string, @Body() dto: UpsertCampusBuildingDto, @CurrentUser() user: any) {
    return this.settings.upsertBuilding(id, dto, user);
  }

  @Delete('settings/buildings/:id')
  @ApiOperation({ summary: 'Delete campus building' })
  @RequirePermission('autonomous_exam.settings.configure')
  async deleteBuilding(@Param('id') id: string) {
    return this.settings.deleteBuilding(id);
  }

  @Post('settings/exam-halls')
  @ApiOperation({ summary: 'Create exam hall / classroom' })
  @RequirePermission('autonomous_exam.settings.configure')
  async createExamHall(@Body() dto: UpsertExamHallDto, @CurrentUser() user: any) {
    return this.settings.upsertExamHall(null, dto, user);
  }

  @Put('settings/exam-halls/:id')
  @ApiOperation({ summary: 'Update exam hall / classroom' })
  @RequirePermission('autonomous_exam.settings.configure')
  async updateExamHall(@Param('id') id: string, @Body() dto: UpsertExamHallDto, @CurrentUser() user: any) {
    return this.settings.upsertExamHall(id, dto, user);
  }

  @Delete('settings/exam-halls/:id')
  @ApiOperation({ summary: 'Delete or deactivate exam hall' })
  @RequirePermission('autonomous_exam.settings.configure')
  async deleteExamHall(@Param('id') id: string) {
    return this.settings.deleteExamHall(id);
  }

  @Post('settings/fee-heads')
  @ApiOperation({ summary: 'Create exam or re-evaluation fee head' })
  @RequirePermission('autonomous_exam.settings.configure')
  async createExamFeeHead(@Body() dto: UpsertExamFeeHeadDto, @CurrentUser() user: any) {
    return this.settings.upsertExamFeeHead(null, dto, user);
  }

  @Put('settings/fee-heads/:id')
  @ApiOperation({ summary: 'Update exam or re-evaluation fee head' })
  @RequirePermission('autonomous_exam.settings.configure')
  async updateExamFeeHead(@Param('id') id: string, @Body() dto: UpsertExamFeeHeadDto, @CurrentUser() user: any) {
    return this.settings.upsertExamFeeHead(id, dto, user);
  }

  @Delete('settings/fee-heads/:id')
  @ApiOperation({ summary: 'Delete exam or re-evaluation fee head' })
  @RequirePermission('autonomous_exam.settings.configure')
  async deleteExamFeeHead(@Param('id') id: string) {
    return this.settings.deleteExamFeeHead(id);
  }

  @Post('settings/grace-rules')
  @ApiOperation({ summary: 'Create grace mark rule' })
  @RequirePermission('autonomous_exam.settings.configure')
  async createGraceRule(@Body() dto: UpsertGraceMarkRuleDto, @CurrentUser() user: any) {
    return this.settings.upsertGraceMarkRule(null, dto, user);
  }

  @Put('settings/grace-rules/:id')
  @ApiOperation({ summary: 'Update grace mark rule' })
  @RequirePermission('autonomous_exam.settings.configure')
  async updateGraceRule(@Param('id') id: string, @Body() dto: UpsertGraceMarkRuleDto, @CurrentUser() user: any) {
    return this.settings.upsertGraceMarkRule(id, dto, user);
  }

  @Delete('settings/grace-rules/:id')
  @ApiOperation({ summary: 'Delete grace mark rule' })
  @RequirePermission('autonomous_exam.settings.configure')
  async deleteGraceRule(@Param('id') id: string) {
    return this.settings.deleteGraceMarkRule(id);
  }

  @Post('settings/passing-rules')
  @ApiOperation({ summary: 'Create year-wise passing rule' })
  @RequirePermission('autonomous_exam.settings.configure')
  async createPassingRule(@Body() dto: UpsertPassingRuleDto, @CurrentUser() user: any) {
    return this.settings.upsertPassingRule(null, dto, user);
  }

  @Put('settings/passing-rules/:id')
  @ApiOperation({ summary: 'Update year-wise passing rule' })
  @RequirePermission('autonomous_exam.settings.configure')
  async updatePassingRule(@Param('id') id: string, @Body() dto: UpsertPassingRuleDto, @CurrentUser() user: any) {
    return this.settings.upsertPassingRule(id, dto, user);
  }

  @Delete('settings/passing-rules/:id')
  @ApiOperation({ summary: 'Delete year-wise passing rule' })
  @RequirePermission('autonomous_exam.settings.configure')
  async deletePassingRule(@Param('id') id: string) {
    return this.settings.deletePassingRule(id);
  }

  @Post('settings/grade-patterns')
  @ApiOperation({ summary: 'Create absolute or relative grade pattern with bands' })
  @RequirePermission('autonomous_exam.settings.configure')
  async createGradePattern(@Body() dto: UpsertGradePatternDto, @CurrentUser() user: any) {
    return this.settings.upsertGradePattern(null, dto, user);
  }

  @Put('settings/grade-patterns/:id')
  @ApiOperation({ summary: 'Update absolute or relative grade pattern and bands' })
  @RequirePermission('autonomous_exam.settings.configure')
  async updateGradePattern(@Param('id') id: string, @Body() dto: UpsertGradePatternDto, @CurrentUser() user: any) {
    return this.settings.upsertGradePattern(id, dto, user);
  }

  @Post('settings/grade-patterns/:id/copy')
  @ApiOperation({ summary: 'Copy an existing grade pattern with its bands' })
  @RequirePermission('autonomous_exam.settings.configure')
  async copyGradePattern(@Param('id') id: string, @CurrentUser() user: any) {
    return this.settings.copyGradePattern(id, user);
  }

  @Delete('settings/grade-patterns/:id')
  @ApiOperation({ summary: 'Delete grade pattern' })
  @RequirePermission('autonomous_exam.settings.configure')
  async deleteGradePattern(@Param('id') id: string) {
    return this.settings.deleteGradePattern(id);
  }

  @Post('settings/grade-penalties')
  @ApiOperation({ summary: 'Create grade penalty configuration' })
  @RequirePermission('autonomous_exam.settings.configure')
  async createGradePenalty(@Body() dto: UpsertGradePenaltyDto, @CurrentUser() user: any) {
    return this.settings.upsertGradePenalty(null, dto, user);
  }

  @Put('settings/grade-penalties/:id')
  @ApiOperation({ summary: 'Update grade penalty configuration' })
  @RequirePermission('autonomous_exam.settings.configure')
  async updateGradePenalty(@Param('id') id: string, @Body() dto: UpsertGradePenaltyDto, @CurrentUser() user: any) {
    return this.settings.upsertGradePenalty(id, dto, user);
  }

  @Delete('settings/grade-penalties/:id')
  @ApiOperation({ summary: 'Delete grade penalty configuration' })
  @RequirePermission('autonomous_exam.settings.configure')
  async deleteGradePenalty(@Param('id') id: string) {
    return this.settings.deleteGradePenalty(id);
  }

  @Post('settings/result-templates')
  @ApiOperation({ summary: 'Create result template with column operations' })
  @RequirePermission('autonomous_exam.settings.configure')
  async createResultTemplate(@Body() dto: UpsertResultTemplateDto, @CurrentUser() user: any) {
    return this.settings.upsertResultTemplate(null, dto, user);
  }

  @Put('settings/result-templates/:id')
  @ApiOperation({ summary: 'Update result template and columns' })
  @RequirePermission('autonomous_exam.settings.configure')
  async updateResultTemplate(@Param('id') id: string, @Body() dto: UpsertResultTemplateDto, @CurrentUser() user: any) {
    return this.settings.upsertResultTemplate(id, dto, user);
  }

  @Delete('settings/result-templates/:id')
  @ApiOperation({ summary: 'Delete result template' })
  @RequirePermission('autonomous_exam.settings.configure')
  async deleteResultTemplate(@Param('id') id: string) {
    return this.settings.deleteResultTemplate(id);
  }

  @Post('settings/moderation-criteria')
  @ApiOperation({ summary: 'Create moderation criteria' })
  @RequirePermission('autonomous_exam.moderation_criteria.create')
  async createModerationCriteria(@Body() dto: UpsertModerationCriteriaDto, @CurrentUser() user: any) {
    return this.settings.upsertModerationCriteria(null, dto, user);
  }

  @Put('settings/moderation-criteria/:id')
  @ApiOperation({ summary: 'Update moderation criteria' })
  @RequirePermission('autonomous_exam.moderation_criteria.update')
  async updateModerationCriteria(@Param('id') id: string, @Body() dto: UpsertModerationCriteriaDto, @CurrentUser() user: any) {
    return this.settings.upsertModerationCriteria(id, dto, user);
  }

  @Delete('settings/moderation-criteria/:id')
  @ApiOperation({ summary: 'Delete moderation criteria' })
  @RequirePermission('autonomous_exam.moderation_criteria.delete')
  async deleteModerationCriteria(@Param('id') id: string) {
    return this.settings.deleteModerationCriteria(id);
  }

  @Post('settings/course-wise')
  @ApiOperation({ summary: 'Create or update course-wise exam setting (passing rule, grade pattern, SGPA flag, fees)' })
  @RequirePermission('autonomous_exam.settings.configure')
  async upsertCourseExamSetting(@Body() dto: UpsertCourseExamSettingDto, @CurrentUser() user: any) {
    return this.settings.upsertCourseExamSetting(dto, user);
  }

  @Get('settings/course-wise/import/template')
  @ApiOperation({ summary: 'Download CSV template for Course-Wise Exam Settings import' })
  @RequirePermission('autonomous_exam.exam_session.view')
  async downloadCourseWiseImportTemplate(@Res({ passthrough: true }) res: Response) {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="course_exam_settings_template.csv"');
    return this.settings.getCourseExamSettingsImportTemplateCsv();
  }

  @Post('settings/course-wise/import')
  @ApiOperation({ summary: 'Import Course-Wise Exam Settings from CSV' })
  @RequirePermission('autonomous_exam.settings.configure')
  async importCourseWiseSettings(@Body() dto: AutonomousExamImportCsvDto, @CurrentUser() user: any) {
    return this.settings.importCourseExamSettingsCsv(dto, user);
  }

  @Post('settings/question-paper-patterns')
  @ApiOperation({ summary: 'Create question paper pattern' })
  @RequirePermission('autonomous_exam.settings.configure')
  async createQpPattern(@Body() dto: UpsertQuestionPaperPatternDto, @CurrentUser() user: any) {
    return this.settings.upsertQuestionPaperPattern(null, dto, user);
  }

  @Put('settings/question-paper-patterns/:id')
  @ApiOperation({ summary: 'Update question paper pattern' })
  @RequirePermission('autonomous_exam.settings.configure')
  async updateQpPattern(@Param('id') id: string, @Body() dto: UpsertQuestionPaperPatternDto, @CurrentUser() user: any) {
    return this.settings.upsertQuestionPaperPattern(id, dto, user);
  }

  @Delete('settings/question-paper-patterns/:id')
  @ApiOperation({ summary: 'Delete question paper pattern' })
  @RequirePermission('autonomous_exam.settings.configure')
  async deleteQpPattern(@Param('id') id: string) {
    return this.settings.deleteQuestionPaperPattern(id);
  }

  @Get('templates')
  @ApiOperation({ summary: 'List editable document_template designs (Hall Ticket, Barcode, Fee Receipt, QP, Grade Card, Transcript)' })
  @RequirePermission('autonomous_exam.exam_session.view')
  async listTemplates(@Query('kind') kind?: string) {
    return this.settings.listDocumentTemplates(kind);
  }

  @Post('templates')
  @ApiOperation({ summary: 'Create or update an Exam Office document_template' })
  @RequirePermission('autonomous_exam.settings.configure')
  async upsertTemplate(@Body() dto: UpsertDocumentTemplateDto, @CurrentUser() user: any) {
    return this.settings.upsertDocumentTemplate(dto, user);
  }

  @Get('templates/:id/preview')
  @ApiOperation({ summary: 'Render HTML preview of a barcode, hall ticket, receipt, or custom template' })
  @RequirePermission('autonomous_exam.exam_session.view')
  async previewTemplate(@Param('id') id: string) {
    return this.settings.previewDocumentTemplate(id);
  }

  @Delete('templates/:id')
  @ApiOperation({ summary: 'Delete document_template' })
  @RequirePermission('autonomous_exam.settings.configure')
  async deleteTemplate(@Param('id') id: string) {
    return this.settings.deleteDocumentTemplate(id);
  }

  @Post('settings/access-grants')
  @ApiOperation({ summary: 'Grant screen/task access to faculty or moderators (Grant Access & Moderator Suggestion Access)' })
  @RequirePermission('autonomous_exam.settings.configure')
  async createAccessGrant(@Body() dto: UpsertAccessGrantDto, @CurrentUser() user: any) {
    return this.settings.upsertAccessGrant(null, dto, user);
  }

  @Put('settings/access-grants/:id')
  @ApiOperation({ summary: 'Update access grant' })
  @RequirePermission('autonomous_exam.settings.configure')
  async updateAccessGrant(@Param('id') id: string, @Body() dto: UpsertAccessGrantDto, @CurrentUser() user: any) {
    return this.settings.upsertAccessGrant(id, dto, user);
  }

  @Delete('settings/access-grants/:id')
  @ApiOperation({ summary: 'Revoke access grant' })
  @RequirePermission('autonomous_exam.settings.configure')
  async deleteAccessGrant(@Param('id') id: string) {
    return this.settings.deleteAccessGrant(id);
  }

  @Post('settings/approvers')
  @ApiOperation({ summary: 'Configure Manage Result Approver / Question Paper Approver assignment' })
  @RequirePermission('autonomous_exam.settings.configure')
  async createApprover(@Body() dto: UpsertApproverConfigDto, @CurrentUser() user: any) {
    return this.settings.upsertApproverConfig(null, dto, user);
  }

  @Put('settings/approvers/:id')
  @ApiOperation({ summary: 'Update approver configuration' })
  @RequirePermission('autonomous_exam.settings.configure')
  async updateApprover(@Param('id') id: string, @Body() dto: UpsertApproverConfigDto, @CurrentUser() user: any) {
    return this.settings.upsertApproverConfig(id, dto, user);
  }

  @Delete('settings/approvers/:id')
  @ApiOperation({ summary: 'Delete approver configuration' })
  @RequirePermission('autonomous_exam.settings.configure')
  async deleteApprover(@Param('id') id: string) {
    return this.settings.deleteApproverConfig(id);
  }

  // =========================================================================
  // 3. ASSESSMENTS, DETENTION, EXAMS, PAPER SETS, PERFORMANCE, HALL TICKETS, SEATING
  // =========================================================================

  @Get('assessments')
  @ApiOperation({ summary: 'List assessments with general & advanced filters' })
  @RequirePermission('autonomous_exam.assessment.view')
  async listAssessments(@Query() query: Record<string, any>) {
    return this.ops.listAssessments(query);
  }

  @Post('assessments')
  @ApiOperation({ summary: 'Create assessment' })
  @RequirePermission('autonomous_exam.assessment.create')
  async createAssessment(@Body() dto: CreateAssessmentDto, @CurrentUser() user: any) {
    return this.ops.createAssessment(dto, user);
  }

  @Put('assessments/:id')
  @ApiOperation({ summary: 'Update assessment (including marks entry & answer-sheet viewing validity deadlines)' })
  @RequirePermission('autonomous_exam.assessment.update')
  async updateAssessment(@Param('id') id: string, @Body() dto: UpdateAssessmentDto, @CurrentUser() user: any) {
    return this.ops.updateAssessment(id, dto, user);
  }

  @Delete('assessments/:id')
  @ApiOperation({ summary: 'Delete or close assessment' })
  @RequirePermission('autonomous_exam.assessment.delete')
  async deleteAssessment(@Param('id') id: string, @CurrentUser() user: any) {
    return this.ops.deleteAssessment(id, user);
  }

  @Post('assessments/:id/generate-hall-tickets')
  @ApiOperation({ summary: 'Generate Hall Tickets enforcing hall_ticket_fee_restriction and detention checks' })
  @RequirePermission('autonomous_exam.assessment.update')
  async generateHallTickets(
    @Param('id') id: string,
    @Body() dto: GenerateHallTicketsDto,
    @CurrentUser() user: any
  ) {
    return this.ops.generateHallTicketsForAssessment(id, dto, user);
  }

  @Get('hall-tickets')
  @ApiOperation({ summary: 'List issued and blocked hall tickets with sorting options' })
  @RequirePermission('autonomous_exam.assessment.view')
  async listHallTickets(@Query() query: Record<string, any>) {
    return this.ops.listHallTickets(query);
  }

  @Get('detentions')
  @ApiOperation({ summary: 'List student detention and condonation records' })
  @RequirePermission('autonomous_exam.assessment.view')
  async listDetentions(@Query() query: Record<string, any>) {
    return this.ops.listDetentionRecords(query);
  }

  @Post('detentions')
  @ApiOperation({ summary: 'Record student detention or condonation' })
  @RequirePermission('autonomous_exam.assessment.update')
  async createDetention(@Body() dto: UpsertDetentionRecordDto, @CurrentUser() user: any) {
    return this.ops.upsertDetentionRecord(dto, user);
  }

  @Delete('detentions/:id')
  @ApiOperation({ summary: 'Delete detention or condonation record' })
  @RequirePermission('autonomous_exam.assessment.delete')
  async deleteDetention(@Param('id') id: string) {
    return this.ops.deleteDetentionRecord(id);
  }

  @Get('exams')
  @ApiOperation({ summary: 'List autonomous exams across COE and Faculty views' })
  @RequirePermission('autonomous_exam.exam.view')
  async listExams(@Query() query: Record<string, any>) {
    return this.ops.listExams(query);
  }

  @Post('exams')
  @ApiOperation({ summary: 'Create autonomous exam with paper and initial question paper sets' })
  @RequirePermission('autonomous_exam.exam.create')
  async createExam(@Body() dto: CreateAutonomousExamDto, @CurrentUser() user: any) {
    return this.ops.createExam(dto, user);
  }

  @Post('exams/bulk-status')
  @ApiOperation({ summary: 'COE Bulk Lock, Unlock, Publish & Unpublish Marks across exams' })
  @RequirePermission('autonomous_exam.exam.update')
  async bulkExamStatus(@Body() dto: BulkExamStatusActionDto, @CurrentUser() user: any) {
    return this.ops.bulkExamStatusAction(dto, user);
  }

  @Get('exams/:id')
  @ApiOperation({ summary: 'Get full Exam Details (sets, questions, registered students, performance & CO outcome attainment)' })
  @RequirePermission('autonomous_exam.exam.view')
  async getExamDetails(@Param('id') id: string) {
    return this.ops.getExamDetails(id);
  }

  @Put('exams/:id')
  @ApiOperation({ summary: 'Modify exam, configuration, or move exam to another assessment' })
  @RequirePermission('autonomous_exam.exam.update')
  async updateExam(@Param('id') id: string, @Body() dto: UpdateAutonomousExamDto, @CurrentUser() user: any) {
    return this.ops.updateExam(id, dto, user);
  }

  @Delete('exams/:id')
  @ApiOperation({ summary: 'Delete or deactivate exam' })
  @RequirePermission('autonomous_exam.exam.delete')
  async deleteExam(@Param('id') id: string, @CurrentUser() user: any) {
    return this.ops.deleteExam(id, user);
  }

  @Post('exams/:id/sets')
  @ApiOperation({ summary: 'Create or copy a question paper set' })
  @RequirePermission('autonomous_exam.exam.update')
  async createPaperSet(@Param('id') id: string, @Body() dto: ManagePaperSetDto, @CurrentUser() user: any) {
    return this.ops.createOrCopyPaperSet(id, dto, user);
  }

  @Delete('sets/:setId')
  @ApiOperation({ summary: 'Delete question paper set' })
  @RequirePermission('autonomous_exam.exam.delete')
  async deletePaperSet(@Param('setId') setId: string) {
    return this.ops.deletePaperSet(setId);
  }

  @Post('exams/:id/sets/:setId/questions')
  @ApiOperation({ summary: 'Add new or Question Bank question to a paper set' })
  @RequirePermission('autonomous_exam.exam.update')
  async addQuestionToSet(
    @Param('id') id: string,
    @Param('setId') setId: string,
    @Body() dto: AddPaperQuestionDto,
    @CurrentUser() user: any
  ) {
    return this.ops.addQuestionToSet(id, setId, dto, user);
  }

  @Post('exams/:id/sets/:setId/auto-generate')
  @ApiOperation({ summary: 'Auto-generate question paper set from Question Bank using Question Paper Pattern' })
  @RequirePermission('autonomous_exam.exam.update')
  async autoGenerateQp(
    @Param('id') id: string,
    @Param('setId') setId: string,
    @Body() dto: AutoGenerateQuestionPaperDto,
    @CurrentUser() user: any
  ) {
    return this.ops.autoGenerateQuestionPaper(id, setId, dto, user);
  }

  @Post('sets/:setId/review')
  @ApiOperation({ summary: 'Secure Question Paper Approver Workflow review decision' })
  @RequirePermission('autonomous_exam.exam.update')
  async reviewPaperSet(
    @Param('setId') setId: string,
    @Body() dto: ReviewQuestionPaperDto,
    @CurrentUser() user: any
  ) {
    return this.ops.reviewQuestionPaperSet(setId, dto, user);
  }

  @Post('exams/:id/register-students')
  @ApiOperation({ summary: 'Register students to exam schedule and optionally assign set' })
  @RequirePermission('autonomous_exam.exam.update')
  async registerStudents(
    @Param('id') id: string,
    @Body() dto: RegisterExamStudentsDto,
    @CurrentUser() user: any
  ) {
    return this.ops.registerStudentsToExam(id, dto, user);
  }

  @Delete('exams/:id/students/:studentId')
  @ApiOperation({ summary: 'Remove student from exam schedule' })
  @RequirePermission('autonomous_exam.exam.update')
  async removeStudentFromExam(@Param('id') id: string, @Param('studentId') studentId: string) {
    return this.ops.removeStudentFromExam(id, studentId);
  }

  @Post('exams/:id/performance')
  @ApiOperation({ summary: 'Update student attendance, set assignment, marks & question-wise scores (enforcing marks_entry_until)' })
  @RequirePermission('autonomous_exam.exam.update')
  async updatePerformance(
    @Param('id') id: string,
    @Body() dto: UpdateStudentPerformanceDto,
    @CurrentUser() user: any
  ) {
    return this.ops.updateStudentPerformance(id, dto, user);
  }

  @Get('exams/:id/performance/import/template')
  @ApiOperation({ summary: 'Download CSV template for Student Performance & Attendance import' })
  @RequirePermission('autonomous_exam.exam.view')
  async downloadPerformanceTemplate(@Res({ passthrough: true }) res: Response) {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="student_performance_template.csv"');
    return this.ops.getPerformanceImportTemplateCsv();
  }

  @Post('exams/:id/performance/import')
  @ApiOperation({ summary: 'Import Student Performance & Attendance CSV with mandatory marks validation' })
  @RequirePermission('autonomous_exam.exam.update')
  async importPerformance(
    @Param('id') id: string,
    @Body() dto: AutonomousExamImportCsvDto,
    @CurrentUser() user: any
  ) {
    return this.ops.importStudentPerformanceCsv(id, dto, user);
  }

  @Get('exams/:id/performance/export')
  @ApiOperation({ summary: 'Export Student Performance & Registered Students CSV' })
  @RequirePermission('autonomous_exam.exam.export')
  async exportPerformance(@Param('id') id: string, @Res({ passthrough: true }) res: Response) {
    const csv = await this.ops.exportStudentPerformanceCsv(id);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="exam_${id}_performance.csv"`);
    return csv;
  }

  @Post('learner-levels')
  @ApiOperation({ summary: 'Configure Slow and Advanced Learner thresholds for Student Performance' })
  @RequirePermission('autonomous_exam.settings.configure')
  async configureLearnerLevels(@Body() dto: ConfigureLearnerLevelsDto, @CurrentUser() user: any) {
    return this.ops.configureLearnerLevels(dto, user);
  }

  @Get('malpractice')
  @ApiOperation({ summary: 'List malpractice cases' })
  @RequirePermission('autonomous_exam.exam.view')
  async listMalpractice(@Query() query: Record<string, any>) {
    return this.ops.listMalpracticeCases(query);
  }

  @Post('malpractice')
  @ApiOperation({ summary: 'Report malpractice with Rule 1 or Rule 2 enforcement' })
  @RequirePermission('autonomous_exam.exam.update')
  async createMalpractice(@Body() dto: UpsertMalpracticeCaseDto, @CurrentUser() user: any) {
    return this.ops.upsertMalpracticeCase(null, dto, user);
  }

  @Put('malpractice/:id')
  @ApiOperation({ summary: 'Update malpractice case decision' })
  @RequirePermission('autonomous_exam.exam.update')
  async updateMalpractice(@Param('id') id: string, @Body() dto: UpsertMalpracticeCaseDto, @CurrentUser() user: any) {
    return this.ops.upsertMalpracticeCase(id, dto, user);
  }

  @Post('seating/generate')
  @ApiOperation({ summary: 'Generate standard, unnumbered, or multi-program alternative seating arrangements' })
  @RequirePermission('autonomous_exam.assessment.update')
  async generateSeating(@Body() dto: GenerateSeatingDto, @CurrentUser() user: any) {
    return this.ops.generateSeatingArrangements(dto, user);
  }

  @Get('seating')
  @ApiOperation({ summary: 'List seating arrangements across buildings, floors and classrooms' })
  @RequirePermission('autonomous_exam.assessment.view')
  async listSeating(@Query() query: Record<string, any>) {
    return this.ops.listSeatingArrangements(query);
  }

  @Get('seating/export')
  @ApiOperation({ summary: 'Export seating arrangement CSV with additional notice-board columns' })
  @RequirePermission('autonomous_exam.assessment.export')
  async exportSeating(@Query() query: Record<string, any>, @Res({ passthrough: true }) res: Response) {
    const csv = await this.ops.exportSeatingArrangementsCsv(query);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="seating_arrangement.csv"');
    return csv;
  }

  // =========================================================================
  // 4. BARCODES, PACKETS, SCAN UPLOAD, MODERATORS, BLIND DVS & EMAILS
  // =========================================================================

  @Post('exams/:id/barcodes')
  @ApiOperation({ summary: 'Generate blind answer booklet barcodes and dummy numbers for an exam' })
  @RequirePermission('autonomous_exam.exam.update')
  async generateBarcodes(
    @Param('id') id: string,
    @Body() dto: GenerateBarcodesDto,
    @CurrentUser() user: any
  ) {
    return this.ops.generateExamBarcodes(id, dto, user);
  }

  @Get('packets')
  @ApiOperation({ summary: 'List answer sheet packets' })
  @RequirePermission('autonomous_exam.exam_moderator.view')
  async listPackets(@Query() query: Record<string, any>) {
    return this.ops.listAnswerSheetPackets(query);
  }

  @Post('packets')
  @ApiOperation({ summary: 'Create answer sheet packet' })
  @RequirePermission('autonomous_exam.exam_moderator.create')
  async createPacket(@Body() dto: UpsertAnswerSheetPacketDto, @CurrentUser() user: any) {
    return this.ops.upsertAnswerSheetPacket(null, dto, user);
  }

  @Put('packets/:id')
  @ApiOperation({ summary: 'Update or lock answer sheet packet' })
  @RequirePermission('autonomous_exam.exam_moderator.update')
  async updatePacket(@Param('id') id: string, @Body() dto: UpsertAnswerSheetPacketDto, @CurrentUser() user: any) {
    return this.ops.upsertAnswerSheetPacket(id, dto, user);
  }

  @Post('packets/:id/barcodes')
  @ApiOperation({ summary: 'Add answer booklet barcode to packet' })
  @RequirePermission('autonomous_exam.exam_moderator.update')
  async addBarcodeToPacket(
    @Param('id') id: string,
    @Body() dto: PacketBarcodeActionDto,
    @CurrentUser() user: any
  ) {
    return this.ops.addBarcodeToPacket(id, dto, user);
  }

  @Delete('packets/:id/barcodes/:barcode')
  @ApiOperation({ summary: 'Remove answer booklet barcode from packet' })
  @RequirePermission('autonomous_exam.exam_moderator.update')
  async removeBarcodeFromPacket(
    @Param('id') id: string,
    @Param('barcode') barcode: string,
    @CurrentUser() user: any
  ) {
    return this.ops.removeBarcodeFromPacket(id, barcode, user);
  }

  @Post('booklets/upload-scan')
  @ApiOperation({ summary: 'Upload scanned answer booklet PDF by barcode' })
  @RequirePermission('autonomous_exam.exam_moderator.update')
  async uploadBookletScan(@Body() dto: UploadBookletScanDto, @CurrentUser() user: any) {
    return this.ops.uploadBookletScan(dto, user);
  }

  @Delete('booklets/:barcode/scan')
  @ApiOperation({ summary: 'Remove uploaded scan from answer booklet barcode' })
  @RequirePermission('autonomous_exam.exam_moderator.delete')
  async deleteBookletScan(@Param('barcode') barcode: string, @CurrentUser() user: any) {
    return this.ops.deleteBookletScan(barcode, user);
  }

  @Get('moderator/booklets')
  @ApiOperation({ summary: 'List answer booklets for blind DVS evaluation (barcode & dummy_no only, zero student identity)' })
  @RequirePermission('autonomous_exam.exam_moderator.view')
  async listBlindBooklets(@Query() query: Record<string, any>) {
    return this.ops.listBlindBooklets(query);
  }

  @Get('moderator/booklets/:barcode')
  @ApiOperation({ summary: 'Preview blind answer booklet by barcode or dummy number for DVS navigation' })
  @RequirePermission('autonomous_exam.exam_moderator.view')
  async getBlindBooklet(@Param('barcode') barcode: string) {
    return this.ops.getBlindBookletByBarcode(barcode);
  }

  @Post('moderator/booklets/:barcode/evaluate')
  @ApiOperation({ summary: 'Submit blind DVS evaluation marks (L1/L2/L3 multi-level moderation) by barcode/dummy_no' })
  @RequirePermission('autonomous_exam.marks_moderation.create')
  async evaluateBlindBooklet(
    @Param('barcode') barcode: string,
    @Body() dto: EvaluateBookletByBarcodeDto,
    @CurrentUser() user: any
  ) {
    return this.ops.evaluateBookletByBarcode(barcode, dto, user);
  }

  @Get('moderator/booklets/:barcode/access')
  @ApiOperation({ summary: 'Download or print evaluated answer sheet with annotations enforcing COE access control' })
  @RequirePermission('autonomous_exam.exam_moderator.view')
  async checkEvaluatedSheetAccess(
    @Param('barcode') barcode: string,
    @Query('mode') mode: 'download' | 'print' = 'download',
    @CurrentUser() user: any
  ) {
    return this.ops.checkEvaluatedSheetDownloadAccess(barcode, mode, user);
  }

  @Get('moderators')
  @ApiOperation({ summary: 'List internal and external moderators' })
  @RequirePermission('autonomous_exam.exam_moderator.view')
  async listModerators(@Query() query: Record<string, any>) {
    return this.ops.listModerators(query);
  }

  @Get('moderators/export')
  @ApiOperation({ summary: 'Export moderators list as CSV' })
  @RequirePermission('autonomous_exam.exam_moderator.export')
  async exportModerators(@Query() query: Record<string, any>, @Res({ passthrough: true }) res: Response) {
    const csv = await this.ops.exportModeratorsCsv(query);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="exam_moderators.csv"');
    return csv;
  }

  @Post('moderators')
  @ApiOperation({ summary: 'Add internal or external exam moderator' })
  @RequirePermission('autonomous_exam.exam_moderator.create')
  async createModerator(@Body() dto: UpsertExamModeratorDto, @CurrentUser() user: any) {
    return this.ops.upsertModerator(null, dto, user);
  }

  @Put('moderators/:id')
  @ApiOperation({ summary: 'Update exam moderator' })
  @RequirePermission('autonomous_exam.exam_moderator.update')
  async updateModerator(@Param('id') id: string, @Body() dto: UpsertExamModeratorDto, @CurrentUser() user: any) {
    return this.ops.upsertModerator(id, dto, user);
  }

  @Delete('moderators/:id')
  @ApiOperation({ summary: 'Delete or deactivate exam moderator' })
  @RequirePermission('autonomous_exam.exam_moderator.delete')
  async deleteModerator(@Param('id') id: string) {
    return this.ops.deleteModerator(id);
  }

  @Post('moderator-assignments')
  @ApiOperation({ summary: 'Assign moderator/evaluator to exam with L1/L2/L3 level & deadline' })
  @RequirePermission('autonomous_exam.exam_moderator_assignment.create')
  async assignModerator(@Body() dto: AssignExamModeratorDto, @CurrentUser() user: any) {
    return this.ops.assignModeratorToExam(dto, user);
  }

  @Get('moderator-suggestions')
  @ApiOperation({ summary: 'List faculty moderator suggestions' })
  @RequirePermission('autonomous_exam.exam_moderator.view')
  async listModeratorSuggestions() {
    return this.ops.listModeratorSuggestions();
  }

  @Post('moderator-suggestions')
  @ApiOperation({ summary: 'Suggest moderator for a course (Faculty role)' })
  @RequirePermission('autonomous_exam.exam_moderator.create')
  async createModeratorSuggestion(@Body() dto: CreateModeratorSuggestionDto, @CurrentUser() user: any) {
    return this.ops.createModeratorSuggestion(dto, user);
  }

  @Put('moderator-suggestions/:id/decision')
  @ApiOperation({ summary: 'Accept or reject a faculty moderator suggestion' })
  @RequirePermission('autonomous_exam.exam_moderator.update')
  async decideModeratorSuggestion(
    @Param('id') id: string,
    @Body('status') status: 'accepted' | 'rejected',
    @CurrentUser() user: any
  ) {
    return this.ops.decideModeratorSuggestion(id, status, user);
  }

  @Post('moderation/apply')
  @ApiOperation({ summary: 'Apply marks moderation (sample_review, scale, add_constant, remark)' })
  @RequirePermission('autonomous_exam.marks_moderation.create')
  async applyModeration(@Body() dto: ApplyMarksModerationDto, @CurrentUser() user: any) {
    return this.ops.applyMarksModeration(dto, user);
  }

  @Post('moderation/bulk-confirm')
  @ApiOperation({ summary: 'Bulk confirm evaluated student marks in Moderator Evaluation' })
  @RequirePermission('autonomous_exam.marks_moderation.update')
  async bulkConfirmModeration(@Body() dto: BulkConfirmModerationDto, @CurrentUser() user: any) {
    return this.ops.bulkConfirmModerationMarks(dto, user);
  }

  @Post('remuneration')
  @ApiOperation({ summary: 'Record evaluator / moderator answer sheet remuneration' })
  @RequirePermission('autonomous_exam.exam_moderator.update')
  async createRemuneration(@Body() dto: UpsertRemunerationDto, @CurrentUser() user: any) {
    return this.ops.upsertEvaluationRemuneration(dto, user);
  }

  @Post('emails/send')
  @ApiOperation({ summary: 'Send Resend email to Question Paper Setter or Answer Sheet Moderator' })
  @RequirePermission('autonomous_exam.exam_moderator.update')
  async sendEmail(@Body() dto: SendAutonomousExamEmailDto, @CurrentUser() user: any) {
    return this.ops.sendAutonomousExamEmail(dto, user);
  }

  // =========================================================================
  // 5. EXAM FORMS, RAZORPAY PAYMENTS, RESULTS, RE-EVALUATION, LEDGERS, GRADE CARDS, TRANSCRIPTS
  // =========================================================================

  @Get('exam-forms')
  @ApiOperation({ summary: 'List examination forms' })
  @RequirePermission('autonomous_exam.exam_form.view')
  async listExamForms(@Query() query: Record<string, any>) {
    return this.results.listExamForms(query);
  }

  @Post('exam-forms')
  @ApiOperation({ summary: 'Create examination form' })
  @RequirePermission('autonomous_exam.exam_form.create')
  async createExamForm(@Body() dto: UpsertExamFormDto, @CurrentUser() user: any) {
    return this.results.upsertExamForm(null, dto, user);
  }

  @Put('exam-forms/:id')
  @ApiOperation({ summary: 'Update examination form' })
  @RequirePermission('autonomous_exam.exam_form.update')
  async updateExamForm(@Param('id') id: string, @Body() dto: UpsertExamFormDto, @CurrentUser() user: any) {
    return this.results.upsertExamForm(id, dto, user);
  }

  @Post('exam-forms/:id/copy')
  @ApiOperation({ summary: 'Copy examination form' })
  @RequirePermission('autonomous_exam.exam_form.create')
  async copyExamForm(@Param('id') id: string, @CurrentUser() user: any) {
    return this.results.copyExamForm(id, user);
  }

  @Get('exam-forms/:id/applications')
  @ApiOperation({ summary: 'List applications and registered courses for an examination form' })
  @RequirePermission('autonomous_exam.exam_form_application.view')
  async listExamFormApplications(@Param('id') id: string, @Query() query: Record<string, any>) {
    return this.results.listExamFormApplications(id, query);
  }

  @Post('exam-forms/:id/applications')
  @ApiOperation({ summary: 'Submit examination form application (student or COE registration)' })
  @RequirePermission('autonomous_exam.exam_form_application.create')
  async submitExamFormApplication(
    @Param('id') id: string,
    @Body() dto: SubmitExamFormApplicationDto,
    @CurrentUser() user: any
  ) {
    return this.results.submitExamFormApplication(id, dto, user);
  }

  @Put('exam-form-applications/:applicationId/review')
  @ApiOperation({ summary: 'Review, approve, or acknowledge offline payment for an exam form application' })
  @RequirePermission('autonomous_exam.exam_form_application.update')
  async reviewExamFormApplication(
    @Param('applicationId') applicationId: string,
    @Body() dto: ReviewExamFormApplicationDto,
    @CurrentUser() user: any
  ) {
    return this.results.reviewExamFormApplication(applicationId, dto, user);
  }

  @Delete('exam-form-applications/:applicationId')
  @ApiOperation({ summary: 'Clear examination form response' })
  @RequirePermission('autonomous_exam.exam_form_application.delete')
  async clearExamFormApplication(@Param('applicationId') applicationId: string, @CurrentUser() user: any) {
    return this.results.clearExamFormApplicationResponse(applicationId, user);
  }

  @Post('exam-form-applications/:applicationId/razorpay-order')
  @ApiOperation({ summary: 'Create Razorpay gateway_order for exam form fee payment' })
  @RequirePermission('autonomous_exam.exam_form_application.create')
  async createExamFormOrder(@Param('applicationId') applicationId: string, @CurrentUser() user: any) {
    return this.results.createExamFormRazorpayOrder(applicationId, user);
  }

  @Post('exam-form-applications/:applicationId/razorpay-verify')
  @ApiOperation({ summary: 'Verify Razorpay HMAC signature and issue exam fee payment receipt' })
  @RequirePermission('autonomous_exam.exam_form_application.create')
  async verifyExamFormPayment(
    @Param('applicationId') applicationId: string,
    @Body() dto: VerifyRazorpayExamPaymentDto,
    @CurrentUser() user: any
  ) {
    return this.results.verifyExamFormRazorpayPayment(applicationId, dto, user);
  }

  @Post('exam-forms/reconcile-receipts')
  @ApiOperation({ summary: 'Automated Cron Job endpoint: generate receipts for paid exam form gateway orders' })
  @RequirePermission('autonomous_exam.exam_form_application.update')
  async reconcileReceipts(@CurrentUser() user: any) {
    return this.results.reconcilePendingExamFormReceipts(user);
  }

  @Public()
  @Post('webhooks/razorpay')
  @ApiOperation({ summary: 'Idempotent Razorpay webhook receiver for Exam Form and Re-evaluation fee orders' })
  async handleRazorpayWebhook(@Body() payload: Record<string, any>) {
    return this.results.handleRazorpayWebhook(payload);
  }

  @Get('results')
  @ApiOperation({ summary: 'List exam results with session, status & backlog filters' })
  @RequirePermission('autonomous_exam.exam_result.view')
  async listResults(@Query() query: Record<string, any>) {
    return this.results.listExamResults(query);
  }

  @Post('results')
  @ApiOperation({ summary: 'Create draft exam result' })
  @RequirePermission('autonomous_exam.exam_result.create')
  async createResult(@Body() dto: CreateExamResultDto, @CurrentUser() user: any) {
    return this.results.createExamResult(dto, user);
  }

  @Get('results/:id')
  @ApiOperation({ summary: 'Get exam result summary, course results, SGPA/CGPA, std-dev statistics & linked history' })
  @RequirePermission('autonomous_exam.exam_result.view')
  async getResultDetail(@Param('id') id: string) {
    return this.results.getExamResultDetail(id);
  }

  @Put('results/:id')
  @ApiOperation({ summary: 'Update exam result configuration (refused when locked)' })
  @RequirePermission('autonomous_exam.exam_result.update')
  async updateResult(@Param('id') id: string, @Body() dto: UpdateExamResultDto, @CurrentUser() user: any) {
    return this.results.updateExamResult(id, dto, user);
  }

  @Post('results/:id/calculate')
  @ApiOperation({ summary: 'Calculate course grades (absolute/relative), grace awards, and SGPA/CGPA (refused when locked)' })
  @RequirePermission('autonomous_exam.exam_result.update')
  async calculateResult(@Param('id') id: string, @Body() dto: CalculateResultDto, @CurrentUser() user: any) {
    return this.results.calculateExamResult(id, dto, user);
  }

  @Post('results/:id/award-grace')
  @ApiOperation({ summary: 'Award grace marks separately in grace_award enforcing grace_mark_rule caps' })
  @RequirePermission('autonomous_exam.exam_result.update')
  async awardGraceMarks(@Param('id') id: string, @Body() dto: AwardGraceMarksDto, @CurrentUser() user: any) {
    return this.results.awardGraceMarks(id, dto, user);
  }

  @Post('results/:id/send-for-approval')
  @ApiOperation({ summary: 'Move result calculated -> pending_approval via workflow engine' })
  @RequirePermission('autonomous_exam.exam_result.update')
  async sendResultForApproval(@Param('id') id: string, @CurrentUser() user: any) {
    return this.results.sendResultForApproval(id, user);
  }

  @Post('results/:id/approve')
  @ApiOperation({ summary: 'Approve or return pending_approval result via workflow engine' })
  @RequirePermission('autonomous_exam.exam_result.approve')
  async decideResultApproval(
    @Param('id') id: string,
    @Body() dto: DecideResultApprovalDto,
    @CurrentUser() user: any
  ) {
    return this.results.decideResultApproval(id, dto, user);
  }

  @Post('results/:id/publish')
  @ApiOperation({ summary: 'Publish approved exam result' })
  @RequirePermission('autonomous_exam.exam_result.approve')
  async publishResult(@Param('id') id: string, @CurrentUser() user: any) {
    return this.results.publishOrUnpublishResult(id, true, user);
  }

  @Post('results/:id/unpublish')
  @ApiOperation({ summary: 'Unpublish unlocked exam result' })
  @RequirePermission('autonomous_exam.exam_result.approve')
  async unpublishResult(@Param('id') id: string, @CurrentUser() user: any) {
    return this.results.publishOrUnpublishResult(id, false, user);
  }

  @Post('results/:id/lock')
  @ApiOperation({ summary: 'Lock published exam result so it cannot be recalculated' })
  @RequirePermission('autonomous_exam.exam_result.approve')
  async lockResult(@Param('id') id: string, @CurrentUser() user: any) {
    return this.results.lockOrUnlockResult(id, true, user);
  }

  @Post('results/:id/unlock')
  @ApiOperation({ summary: 'Unlock locked exam result (COE approval required)' })
  @RequirePermission('autonomous_exam.exam_result.approve')
  async unlockResult(@Param('id') id: string, @CurrentUser() user: any) {
    return this.results.lockOrUnlockResult(id, false, user);
  }

  @Post('results/:id/clear')
  @ApiOperation({ summary: 'Clear unlocked exam result back to draft' })
  @RequirePermission('autonomous_exam.exam_result.delete')
  async clearResult(@Param('id') id: string, @CurrentUser() user: any) {
    return this.results.clearExamResult(id, user);
  }

  @Get('results/import/template')
  @ApiOperation({ summary: 'Download CSV template for Result Grade Data import' })
  @RequirePermission('autonomous_exam.exam_result.view')
  async downloadResultImportTemplate(@Res({ passthrough: true }) res: Response) {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="result_grades_import_template.csv"');
    return this.results.getResultGradeImportTemplateCsv();
  }

  @Post('results/:id/import')
  @ApiOperation({ summary: 'Import Result Grade Data CSV' })
  @RequirePermission('autonomous_exam.exam_result.update')
  async importResultGrades(
    @Param('id') id: string,
    @Body() dto: AutonomousExamImportCsvDto,
    @CurrentUser() user: any
  ) {
    return this.results.importResultGradesCsv(id, dto, user);
  }

  @Get('results/:id/export')
  @ApiOperation({ summary: 'Export Exam Result student grades CSV' })
  @RequirePermission('autonomous_exam.exam_result.export')
  async exportResultStudents(@Param('id') id: string, @Res({ passthrough: true }) res: Response) {
    const csv = await this.results.exportExamResultStudentsCsv(id);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="exam_result_${id}.csv"`);
    return csv;
  }

  @Public()
  @Get('public/results/:slug')
  @ApiOperation({ summary: 'Public Result Website Link metadata' })
  async getPublicResultInfo(@Param('slug') slug: string) {
    return this.results.getPublicResultInfo(slug);
  }

  @Public()
  @Post('public/results/:slug/lookup')
  @ApiOperation({ summary: 'Public Student Result Lookup authenticated via PRN & Date of Birth' })
  async lookupPublicResult(@Param('slug') slug: string, @Body() dto: PublicResultLookupDto) {
    return this.results.lookupPublicStudentResult(slug, dto);
  }

  @Get('revaluations')
  @ApiOperation({ summary: 'List re-evaluation and backlog grievance requests' })
  @RequirePermission('autonomous_exam.exam_result.view')
  async listRevaluations(@Query() query: Record<string, any>) {
    return this.results.listRevaluationRequests(query);
  }

  @Post('revaluations')
  @ApiOperation({ summary: 'Create manual or student re-evaluation / backlog grievance request' })
  @RequirePermission('autonomous_exam.exam_result.create')
  async createRevaluation(@Body() dto: CreateRevaluationRequestDto, @CurrentUser() user: any) {
    return this.results.createRevaluationRequest(dto, user);
  }

  @Put('revaluations/:id')
  @ApiOperation({ summary: 'Assign re-evaluator, update re-evaluated marks, link result & send Resend email' })
  @RequirePermission('autonomous_exam.exam_result.update')
  async updateRevaluation(
    @Param('id') id: string,
    @Body() dto: UpdateRevaluationRequestDto,
    @CurrentUser() user: any
  ) {
    return this.results.updateRevaluationRequest(id, dto, user);
  }

  @Post('revaluations/bulk')
  @ApiOperation({ summary: 'Bulk confirm, link result, recalculate, reject, approve_pass, or reset re-evaluation requests' })
  @RequirePermission('autonomous_exam.exam_result.update')
  async bulkRevaluation(@Body() dto: BulkRevaluationActionDto, @CurrentUser() user: any) {
    return this.results.bulkRevaluationAction(dto, user);
  }

  @Get('ledgers')
  @ApiOperation({ summary: 'List result ledgers and linked result sources' })
  @RequirePermission('autonomous_exam.exam_result.view')
  async listLedgers() {
    return this.results.listResultLedgers();
  }

  @Post('ledgers')
  @ApiOperation({ summary: 'Create result ledger' })
  @RequirePermission('autonomous_exam.exam_result.create')
  async createLedger(@Body() dto: UpsertResultLedgerDto, @CurrentUser() user: any) {
    return this.results.upsertResultLedger(null, dto, user);
  }

  @Put('ledgers/:id')
  @ApiOperation({ summary: 'Update result ledger columns, active toggle & linked sources' })
  @RequirePermission('autonomous_exam.exam_result.update')
  async updateLedger(@Param('id') id: string, @Body() dto: UpsertResultLedgerDto, @CurrentUser() user: any) {
    return this.results.upsertResultLedger(id, dto, user);
  }

  @Get('ledgers/:id/view')
  @ApiOperation({ summary: 'View result ledger (Beta/New version, vertical/horizontal, hide SGPA/CGPA of failed students)' })
  @RequirePermission('autonomous_exam.exam_result.view')
  async viewLedger(@Param('id') id: string, @Query() query: Record<string, any>) {
    return this.results.viewResultLedger(id, query);
  }

  @Get('ledgers/:id/export')
  @ApiOperation({ summary: 'Export result ledger CSV' })
  @RequirePermission('autonomous_exam.exam_result.export')
  async exportLedger(
    @Param('id') id: string,
    @Query() query: Record<string, any>,
    @Res({ passthrough: true }) res: Response
  ) {
    const csv = await this.results.exportResultLedgerCsv(id, query);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="result_ledger_${id}.csv"`);
    return csv;
  }

  @Get('grade-cards')
  @ApiOperation({ summary: 'List grade card structures and issued grade cards with sorting' })
  @RequirePermission('autonomous_exam.exam_result.view')
  async listGradeCards(@Query() query: Record<string, any>) {
    return this.results.listGradeCards(query);
  }

  @Post('grade-cards/structures')
  @ApiOperation({ summary: 'Create grade card structure (CGPA / Average % / Total Obtained % degree grading)' })
  @RequirePermission('autonomous_exam.exam_result.create')
  async createGradeCardStructure(@Body() dto: UpsertGradeCardStructureDto, @CurrentUser() user: any) {
    return this.results.upsertGradeCardStructure(null, dto, user);
  }

  @Put('grade-cards/structures/:id')
  @ApiOperation({ summary: 'Update grade card structure' })
  @RequirePermission('autonomous_exam.exam_result.update')
  async updateGradeCardStructure(
    @Param('id') id: string,
    @Body() dto: UpsertGradeCardStructureDto,
    @CurrentUser() user: any
  ) {
    return this.results.upsertGradeCardStructure(id, dto, user);
  }

  @Delete('grade-cards/structures/:id')
  @ApiOperation({ summary: 'Delete grade card structure' })
  @RequirePermission('autonomous_exam.exam_result.delete')
  async deleteGradeCardStructure(@Param('id') id: string) {
    return this.results.deleteGradeCardStructure(id);
  }

  @Post('grade-cards/issue')
  @ApiOperation({ summary: 'Generate sequential serial numbers (number_series) and issue student grade cards with remarks' })
  @RequirePermission('autonomous_exam.exam_result.create')
  async issueGradeCards(@Body() dto: IssueGradeCardsDto, @CurrentUser() user: any) {
    return this.results.issueGradeCards(dto, user);
  }

  @Get('transcripts')
  @ApiOperation({ summary: 'List transcript requests' })
  @RequirePermission('autonomous_exam.exam_form.view')
  async listTranscripts() {
    return this.results.listTranscriptRequests();
  }

  @Post('transcripts')
  @ApiOperation({ summary: 'Request official transcript via workflow engine' })
  @RequirePermission('autonomous_exam.exam_form.create')
  async createTranscript(@Body() dto: CreateTranscriptRequestDto, @CurrentUser() user: any) {
    return this.results.createTranscriptRequest(dto, user);
  }

  @Post('transcripts/:id/decide')
  @ApiOperation({ summary: 'Approve, reject, or issue transcript request' })
  @RequirePermission('autonomous_exam.exam_result.approve')
  async decideTranscript(
    @Param('id') id: string,
    @Body() dto: DecideTranscriptRequestDto,
    @CurrentUser() user: any
  ) {
    return this.results.decideTranscriptRequest(id, dto, user);
  }

  @Get('reports/:reportCode')
  @ApiOperation({ summary: 'Run COE Assessment, Remuneration, Malpractice, Detention, Topper, Result Analysis or IQAC Report' })
  @RequirePermission('autonomous_exam.assessment.view')
  async runReport(@Param('reportCode') reportCode: string, @Query() query: Record<string, any>) {
    return this.results.runAutonomousExamReport(reportCode, query);
  }

  // =========================================================================
  // 6. STUDENT SELF-SERVICE PORTAL ENDPOINTS
  // =========================================================================

  @Get('student/dashboard')
  @ApiOperation({ summary: 'Student Autonomous Exam Dashboard (assessments, forms, hall tickets, results, grade cards, transcripts)' })
  @RequirePermission('autonomous_exam.assessment.view')
  async getStudentDashboard(@Query('student_id') studentId: string | undefined, @CurrentUser() user: any) {
    return this.results.getStudentPortalDashboard(studentId, user);
  }

  @Get('student/exams/:examId/hall-ticket')
  @ApiOperation({ summary: 'View/download student hall ticket enforcing unpaid fee restriction block' })
  @RequirePermission('autonomous_exam.assessment.view')
  async getStudentHallTicket(
    @Param('examId') examId: string,
    @Query('student_id') studentId: string | undefined,
    @CurrentUser() user: any
  ) {
    return this.results.downloadStudentHallTicket(examId, studentId, user);
  }

  @Get('student/exams/:examId/answer-sheet')
  @ApiOperation({ summary: 'View evaluated student answer sheet enforcing answer_sheet_view_until deadline' })
  @RequirePermission('autonomous_exam.assessment.view')
  async viewStudentAnswerSheet(
    @Param('examId') examId: string,
    @Query('student_id') studentId: string | undefined,
    @CurrentUser() user: any
  ) {
    return this.results.viewStudentAnswerSheet(examId, studentId, user);
  }
}
