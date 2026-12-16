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
import { ResultAnalysisService } from './result-analysis.service.js';
import { ResultAnalysisAnalyticsService } from './result-analysis-analytics.service.js';
import {
  RaAddAttachmentDto,
  RaAssignTemplateUsersDto,
  RaBulkStudentPerformanceDto,
  RaClearScoresDto,
  RaComputeAttainmentDto,
  RaCopyExamDto,
  RaCopyExamQuestionsDto,
  RaCreateResultUpdateRequestDto,
  RaDecideResultUpdateRequestDto,
  RaEnterQuestionScoresDto,
  RaImportCsvDto,
  RaPrintDto,
  RaSavePaperConfigDto,
  RaSaveScreenPreferenceDto,
  RaTemplateModuleItemDto,
  RaUpdateGeneralSettingsDto,
  RaUpsertColumnTypeDto,
  RaUpsertDocumentTemplateDto,
  RaUpsertExamModuleDto,
  RaUpsertExamModuleTemplateDto,
  RaUpsertLearnerRuleDto,
  RaUpsertPaperQuestionDto,
  RaUpsertPaperSetDto,
  RaUpsertQuestionDto,
  RaUpsertResultSheetDto,
} from './dto/result-analysis.dto.js';

@ApiTags('Result analysis')
@ApiBearerAuth()
@RequireModule('result_analysis')
@Controller('result-analysis')
export class ResultAnalysisController {
  constructor(
    private readonly core: ResultAnalysisService,
    private readonly analytics: ResultAnalysisAnalyticsService
  ) {}

  // =========================================================================
  // 1. OVERVIEW, GROUP LIST, COURSE LIST, TOP 3 RANK HOLDERS & REPORTS
  // =========================================================================

  @Get('overview')
  @ApiOperation({ summary: 'Result Analysis Overview, Group List, Course List, Top 3 Rank Holders, and master lookups' })
  @RequirePermission('result_analysis.exam.view')
  async getOverview(@Query() query: Record<string, any>) {
    return this.core.getOverview(query);
  }

  @Get('reports')
  @ApiOperation({ summary: 'Faculty-wise, Semester-wise, and Consolidated Group-wise Result Analysis Reports' })
  @RequirePermission('result_analysis.result_sheet.view')
  async getReports(@Query() query: Record<string, any>) {
    return this.analytics.getReports(query);
  }

  @Get('exam-monitoring')
  @ApiOperation({ summary: 'Exam Monitoring & Manage Examination Overview against assigned templates' })
  @RequirePermission('result_analysis.exam_module_template.view')
  async getExamMonitoring(@Query() query: Record<string, any>) {
    return this.core.getExamMonitoringOverview(query);
  }

  // =========================================================================
  // 2. INTERNAL EXAM MODULES (exam & exam_paper)
  // =========================================================================

  @Get('exams/export')
  @ApiOperation({ summary: 'Export internal exam modules matching on-screen filters as CSV' })
  @RequirePermission('result_analysis.exam.export')
  async exportExams(
    @Query() query: Record<string, any>,
    @CurrentUser() user: any,
    @Res({ passthrough: true }) res: Response
  ) {
    const csv = await this.core.exportExamsCsv(query, user);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="result_analysis_exams.csv"');
    return csv;
  }

  @Get('exams')
  @ApiOperation({ summary: 'List internal exam modules (Theory & Practical) with search, filters, sort, pagination' })
  @RequirePermission('result_analysis.exam.view')
  async listExams(@Query() query: Record<string, any>) {
    return this.core.listExams(query);
  }

  @Get('exams/:id')
  @ApiOperation({ summary: 'Get internal exam module dossier with paper sets, questions, sections, attachments, and activities' })
  @RequirePermission('result_analysis.exam.view')
  async getExam(@Param('id') id: string) {
    return this.core.getExam(id);
  }

  @Post('exams')
  @ApiOperation({ summary: 'Add Module — For Theory Subject or Practical Subject' })
  @RequirePermission('result_analysis.exam.create')
  async createExam(@Body() dto: RaUpsertExamModuleDto, @CurrentUser() user: any) {
    return this.core.upsertExam(dto, user);
  }

  @Put('exams/:id')
  @ApiOperation({ summary: 'Edit Module (exam & exam_paper configuration)' })
  @RequirePermission('result_analysis.exam.update')
  async updateExam(@Param('id') id: string, @Body() dto: RaUpsertExamModuleDto, @CurrentUser() user: any) {
    return this.core.upsertExam(dto, user, id);
  }

  @Post('exams/:id/toggle-active')
  @ApiOperation({ summary: 'Active / Inactive Exam Module toggle' })
  @RequirePermission('result_analysis.exam.update')
  async toggleExamActive(@Param('id') id: string, @Body() body?: { is_active?: boolean }) {
    return this.core.toggleExamActive(id, body?.is_active);
  }

  @Post('exams/:id/copy')
  @ApiOperation({ summary: 'Copy Exam along with paper sets and mapped questions' })
  @RequirePermission('result_analysis.exam.create')
  async copyExam(@Param('id') id: string, @Body() dto: RaCopyExamDto, @CurrentUser() user: any) {
    return this.core.copyExam(id, dto, user);
  }

  @Post('exams/:id/copy-questions')
  @ApiOperation({ summary: 'Copy Exam Questions from another exam or paper set' })
  @RequirePermission('result_analysis.paper_question.create')
  async copyExamQuestions(@Param('id') id: string, @Body() dto: RaCopyExamQuestionsDto) {
    return this.core.copyExamQuestions(id, dto);
  }

  @Post('exams/:id/attachments')
  @ApiOperation({ summary: 'Add Supportive Attachment to an internal exam module' })
  @RequirePermission('result_analysis.exam.update')
  async addAttachment(@Param('id') id: string, @Body() dto: RaAddAttachmentDto, @CurrentUser() user: any) {
    return this.core.addAttachment(id, dto, user);
  }

  @Post('exams/:id/paper-config')
  @ApiOperation({ summary: 'Save Question Paper Instructions, Sections, Header Customization, and Show Marks Without Decimal' })
  @RequirePermission('result_analysis.exam_paper.update')
  async savePaperConfig(@Param('id') id: string, @Body() dto: RaSavePaperConfigDto) {
    return this.core.savePaperConfig(id, dto);
  }

  @Get('exams/:id/paper-quality')
  @ApiOperation({ summary: 'View Quality of Question Paper Report (Bloom, CO, Difficulty & Question Type balance)' })
  @RequirePermission('result_analysis.exam_paper.view')
  async getPaperQuality(@Param('id') id: string, @Query('set_id') setId?: string) {
    return this.core.getPaperQualityReport(id, setId);
  }

  @Delete('exams/:id')
  @ApiOperation({ summary: 'Delete Module' })
  @RequirePermission('result_analysis.exam.delete')
  async deleteExam(@Param('id') id: string) {
    return this.core.deleteExam(id);
  }

  // =========================================================================
  // 3. PAPER SETS, QUESTION BANK & GENERATE QUESTION PAPER
  // =========================================================================

  @Get('paper-sets')
  @ApiOperation({ summary: 'List question paper sets (A, B, C)' })
  @RequirePermission('result_analysis.paper_set.view')
  async listPaperSets(@Query() query: Record<string, any>) {
    return this.core.listPaperSets(query);
  }

  @Post('paper-sets')
  @ApiOperation({ summary: 'Create question paper set' })
  @RequirePermission('result_analysis.paper_set.create')
  async createPaperSet(@Body() dto: RaUpsertPaperSetDto) {
    return this.core.upsertPaperSet(dto);
  }

  @Put('paper-sets/:id')
  @ApiOperation({ summary: 'Update question paper set label' })
  @RequirePermission('result_analysis.paper_set.update')
  async updatePaperSet(@Param('id') id: string, @Body() dto: RaUpsertPaperSetDto) {
    return this.core.upsertPaperSet(dto, id);
  }

  @Delete('paper-sets/:id')
  @ApiOperation({ summary: 'Delete question paper set' })
  @RequirePermission('result_analysis.paper_set.delete')
  async deletePaperSet(@Param('id') id: string) {
    return this.core.deletePaperSet(id);
  }

  @Get('questions')
  @ApiOperation({ summary: 'List Question Bank items with CO, PI, Bloom, Unit, and Custom Image Pixel Dimensions' })
  @RequirePermission('result_analysis.question.view')
  async listQuestions(@Query() query: Record<string, any>) {
    return this.core.listQuestions(query);
  }

  @Post('questions')
  @ApiOperation({ summary: 'Add Single/Multiple Choice, True/False, One Word, or Descriptive Question (with optional image_px & set_id)' })
  @RequirePermission('result_analysis.question.create')
  async createQuestion(@Body() dto: RaUpsertQuestionDto, @CurrentUser() user: any) {
    return this.core.upsertQuestion(dto, user);
  }

  @Put('questions/:id')
  @ApiOperation({ summary: 'Edit Question (including copied question edits and custom pixel dimensions)' })
  @RequirePermission('result_analysis.question.update')
  async updateQuestion(@Param('id') id: string, @Body() dto: RaUpsertQuestionDto, @CurrentUser() user: any) {
    return this.core.upsertQuestion(dto, user, id);
  }

  @Delete('questions/:id')
  @ApiOperation({ summary: 'Delete or deactivate Question' })
  @RequirePermission('result_analysis.question.delete')
  async deleteQuestion(@Param('id') id: string) {
    return this.core.deleteQuestion(id);
  }

  @Get('paper-questions/import/template')
  @ApiOperation({ summary: 'Download CSV/Excel template for Question Paper Import' })
  @RequirePermission('result_analysis.paper_question.view')
  async downloadQuestionPaperTemplate(@Res({ passthrough: true }) res: Response) {
    const csv = this.core.getQuestionPaperImportTemplate();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="question_paper_import_template.csv"');
    return csv;
  }

  @Post('paper-questions/import')
  @ApiOperation({ summary: 'Question Paper Import Using Excel / CSV' })
  @RequirePermission('result_analysis.paper_question.import')
  async importQuestionPaper(@Body() dto: RaImportCsvDto, @CurrentUser() user: any) {
    return this.core.importQuestionPaperCsv(dto, user);
  }

  @Get('paper-questions/export')
  @ApiOperation({ summary: 'View & Download Question Paper with Customized Columns (Grid View)' })
  @RequirePermission('result_analysis.paper_question.export')
  async exportQuestionPaper(
    @Query() query: Record<string, any>,
    @CurrentUser() user: any,
    @Res({ passthrough: true }) res: Response
  ) {
    const csv = await this.core.exportQuestionPaperCsv(query, user);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="question_paper_grid.csv"');
    return csv;
  }

  @Get('paper-questions')
  @ApiOperation({ summary: 'List mapped questions in paper sets' })
  @RequirePermission('result_analysis.paper_question.view')
  async listPaperQuestions(@Query() query: Record<string, any>) {
    return this.core.listPaperQuestions(query);
  }

  @Post('paper-questions')
  @ApiOperation({ summary: 'Add Question from Question Bank to Paper Set or Edit Copied Question in Paper' })
  @RequirePermission('result_analysis.paper_question.create')
  async upsertPaperQuestion(@Body() dto: RaUpsertPaperQuestionDto) {
    return this.core.upsertPaperQuestion(dto);
  }

  @Delete('paper-questions/:setId/:questionId')
  @ApiOperation({ summary: 'Remove Question from Paper Set' })
  @RequirePermission('result_analysis.paper_question.delete')
  async deletePaperQuestion(@Param('setId') setId: string, @Param('questionId') questionId: string) {
    return this.core.deletePaperQuestion(setId, questionId);
  }

  // =========================================================================
  // 4. QUESTION-WISE ANALYSIS, MARKS ENTRY & STUDENT PERFORMANCE
  // =========================================================================

  @Get('question-scores/import/template')
  @ApiOperation({ summary: 'Download CSV template for Question-wise Student Scores Import' })
  @RequirePermission('result_analysis.question_score.view')
  async downloadQuestionScoresTemplate(
    @Query('exam_id') examId: string | undefined,
    @Res({ passthrough: true }) res: Response
  ) {
    const csv = await this.analytics.getQuestionScoresImportTemplate(examId);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="question_scores_import_template.csv"');
    return csv;
  }

  @Post('question-scores/import')
  @ApiOperation({ summary: 'Import CSV Student Scores (Business Rule 1: validates against max marks per question)' })
  @RequirePermission('result_analysis.question_score.import')
  async importQuestionScores(@Body() dto: RaImportCsvDto, @CurrentUser() user: any) {
    return this.analytics.importQuestionScoresCsv(dto, user);
  }

  @Get('question-scores/export')
  @ApiOperation({ summary: 'Export Question-wise Student Scores & Slow/Advanced Learner Mark Sheet as CSV' })
  @RequirePermission('result_analysis.question_score.export')
  async exportQuestionScores(
    @Query() query: Record<string, any>,
    @CurrentUser() user: any,
    @Res({ passthrough: true }) res: Response
  ) {
    const csv = await this.analytics.exportQuestionScoresCsv(query, user);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="question_wise_scores.csv"');
    return csv;
  }

  @Get('mark-sheet/import/template')
  @ApiOperation({ summary: 'Download CSV/Excel template for Mark Sheet & CCE Marks Import' })
  @RequirePermission('result_analysis.question_score.view')
  async downloadMarkSheetTemplate(@Res({ passthrough: true }) res: Response) {
    const csv = this.analytics.getMarkSheetImportTemplate();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="cce_mark_sheet_template.csv"');
    return csv;
  }

  @Post('mark-sheet/import')
  @ApiOperation({ summary: 'Import Mark Sheet / Result Analysis CCE Marks Excel-CSV' })
  @RequirePermission('result_analysis.question_score.import')
  async importMarkSheet(@Body() dto: RaImportCsvDto, @CurrentUser() user: any) {
    return this.analytics.importMarkSheetCsv(dto, user);
  }

  @Get('outcome-analysis/export')
  @ApiOperation({ summary: 'Export Outcome Analysis (Question-based and Number-based)' })
  @RequirePermission('result_analysis.attainment_result.export')
  async exportOutcomeAnalysis(
    @Query() query: Record<string, any>,
    @CurrentUser() user: any,
    @Res({ passthrough: true }) res: Response
  ) {
    const csv = await this.analytics.exportOutcomeAnalysisCsv(query, user);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="outcome_analysis.csv"');
    return csv;
  }

  @Get('exams/:id/question-wise-analysis')
  @ApiOperation({ summary: 'Get Question-wise Analysis Matrix, Student Performance, Slow/Advanced Learners, and Detailed/Short Attainment' })
  @RequirePermission('result_analysis.question_score.view')
  async getQuestionWiseAnalysis(@Param('id') id: string, @Query() query: Record<string, any>) {
    return this.analytics.getQuestionWiseAnalysis(id, query);
  }

  @Post('question-scores')
  @ApiOperation({ summary: 'Enter Question-wise Marks & Mark Absent/Present (validates max marks per question)' })
  @RequirePermission('result_analysis.question_score.create')
  async enterQuestionScores(@Body() dto: RaEnterQuestionScoresDto, @CurrentUser() user: any) {
    return this.analytics.enterQuestionScores(dto, user);
  }

  @Post('student-performance')
  @ApiOperation({ summary: 'Enter Student Performance Exam Scores, Set Score Out Of Value, Absent/Present, and Publish' })
  @RequirePermission('result_analysis.question_score.update')
  async bulkUpdateStudentPerformance(@Body() dto: RaBulkStudentPerformanceDto) {
    return this.analytics.bulkUpdateStudentPerformance(dto);
  }

  @Post('question-scores/clear')
  @ApiOperation({ summary: 'Clear Question-wise & Student Performance Scores' })
  @RequirePermission('result_analysis.question_score.delete')
  async clearExamScores(@Body() dto: RaClearScoresDto) {
    return this.analytics.clearExamScores(dto);
  }

  // =========================================================================
  // 5. RESULT SHEETS (VIEW ANALYSIS UNIFIED) & RESULT UPDATE REQUESTS
  // =========================================================================

  @Get('result-sheets')
  @ApiOperation({ summary: 'List per-offering Result Analysis Sheets' })
  @RequirePermission('result_analysis.result_sheet.view')
  async listResultSheets(@Query() query: Record<string, any>) {
    return this.analytics.listResultSheets(query);
  }

  @Get('result-sheets/:id/export')
  @ApiOperation({ summary: 'Export Student Overall Performance from Result Sheet as CSV' })
  @RequirePermission('result_analysis.result_sheet.export')
  async exportResultSheetStudents(
    @Param('id') id: string,
    @Query() query: Record<string, any>,
    @CurrentUser() user: any,
    @Res({ passthrough: true }) res: Response
  ) {
    const csv = await this.analytics.exportResultSheetStudentsCsv(id, query, user);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="result_sheet_overall_performance.csv"');
    return csv;
  }

  @Get('result-sheets/:id')
  @ApiOperation({ summary: 'Get Result Analysis Sheet with Consider/De-consider, Sum/Avg/Highest/2nd Highest, Round Off, Score Out Of, Weightage, and Attendance' })
  @RequirePermission('result_analysis.result_sheet.view')
  async getResultSheet(@Param('id') id: string, @Query() query: Record<string, any>) {
    return this.analytics.getResultSheet(id, query);
  }

  @Post('result-sheets')
  @ApiOperation({ summary: 'Create / Save a New Result Analysis Overview Sheet' })
  @RequirePermission('result_analysis.result_sheet.create')
  async createResultSheet(@Body() dto: RaUpsertResultSheetDto) {
    return this.analytics.upsertResultSheet(dto);
  }

  @Put('result-sheets/:id')
  @ApiOperation({ summary: 'Update Existing Result Analysis Sheet (columns, weightage, round_off, score_out_of, template name)' })
  @RequirePermission('result_analysis.result_sheet.update')
  async updateResultSheet(@Param('id') id: string, @Body() dto: RaUpsertResultSheetDto) {
    return this.analytics.upsertResultSheet(dto, id);
  }

  @Post('result-sheets/:id/publish')
  @ApiOperation({ summary: 'Publish Result Analysis Sheet' })
  @RequirePermission('result_analysis.result_sheet.update')
  async publishResultSheet(@Param('id') id: string) {
    return this.analytics.publishResultSheet(id);
  }

  @Post('result-sheets/:id/unpublish')
  @ApiOperation({ summary: 'Unpublish Result Analysis Sheet (Business Rule 2: requires an approved result_update_request)' })
  @RequirePermission('result_analysis.result_sheet.update')
  async unpublishResultSheet(@Param('id') id: string) {
    return this.analytics.unpublishResultSheet(id);
  }

  @Delete('result-sheets/:id')
  @ApiOperation({ summary: 'Delete Result Analysis Sheet' })
  @RequirePermission('result_analysis.result_sheet.delete')
  async deleteResultSheet(@Param('id') id: string) {
    return this.analytics.deleteResultSheet(id);
  }

  @Get('result-update-requests')
  @ApiOperation({ summary: 'List Result Update Requests (For Unpublish)' })
  @RequirePermission('result_analysis.result_update_request.view')
  async listResultUpdateRequests(@Query() query: Record<string, any>) {
    return this.analytics.listResultUpdateRequests(query);
  }

  @Post('result-update-requests')
  @ApiOperation({ summary: 'Request Result Update (For Unpublish)' })
  @RequirePermission('result_analysis.result_update_request.create')
  async createResultUpdateRequest(@Body() dto: RaCreateResultUpdateRequestDto, @CurrentUser() user: any) {
    return this.analytics.createResultUpdateRequest(dto, user);
  }

  @Post('result-update-requests/:id/decide')
  @ApiOperation({ summary: 'Approve or Decline Result Update Request (requires result_analysis.result_update_request.approve)' })
  @RequirePermission('result_analysis.result_update_request.approve')
  async decideResultUpdateRequest(
    @Param('id') id: string,
    @Body() dto: RaDecideResultUpdateRequestDto,
    @CurrentUser() user: any
  ) {
    return this.analytics.decideResultUpdateRequest(id, dto, user);
  }

  // =========================================================================
  // 6. OUTCOME ATTAINMENT & "AVERAGE PO ATTAINMENT CALCULATION"
  // =========================================================================

  @Get('outcomes')
  @ApiOperation({ summary: 'Outcome Overview with CO Attainment, CO-PO Matrix, and Average PO Attainment Calculation column' })
  @RequirePermission('result_analysis.attainment_result.view')
  async getOutcomeOverview(@Query() query: Record<string, any>) {
    return this.analytics.getOutcomeOverview(query);
  }

  @Get('attainment-results')
  @ApiOperation({ summary: 'List persisted CO, PO, and PSO attainment_result snapshots' })
  @RequirePermission('result_analysis.attainment_result.view')
  async listAttainmentResults(@Query() query: Record<string, any>) {
    return this.analytics.listAttainmentResults(query);
  }

  @Post('attainment/calculate')
  @ApiOperation({ summary: 'Run Attainment Calculation for CO, PO, and PSO and persist snapshots' })
  @RequirePermission('result_analysis.attainment_result.create')
  async computeAttainment(@Body() dto: RaComputeAttainmentDto) {
    return this.analytics.computeAttainment(dto);
  }

  // =========================================================================
  // 7. TEMPLATES, TEMPLATE USERS, COLUMN TYPES, LEARNER RULES & SETTINGS
  // =========================================================================

  @Get('templates')
  @ApiOperation({ summary: 'List Exam Module Templates' })
  @RequirePermission('result_analysis.exam_module_template.view')
  async listTemplates(@Query() query: Record<string, any>) {
    return this.core.listTemplates(query);
  }

  @Get('templates/:id')
  @ApiOperation({ summary: 'View Exam Module Template & Assigned Users' })
  @RequirePermission('result_analysis.exam_module_template.view')
  async getTemplate(@Param('id') id: string) {
    return this.core.getTemplate(id);
  }

  @Post('templates')
  @ApiOperation({ summary: 'Add Exam Module Template' })
  @RequirePermission('result_analysis.exam_module_template.create')
  async createTemplate(@Body() dto: RaUpsertExamModuleTemplateDto) {
    return this.core.upsertTemplate(dto);
  }

  @Put('templates/:id')
  @ApiOperation({ summary: 'Edit Exam Module Template' })
  @RequirePermission('result_analysis.exam_module_template.update')
  async updateTemplate(@Param('id') id: string, @Body() dto: RaUpsertExamModuleTemplateDto) {
    return this.core.upsertTemplate(dto, id);
  }

  @Post('templates/:id/toggle-active')
  @ApiOperation({ summary: 'Active / Inactive Exam Module Template (Eye Icon action)' })
  @RequirePermission('result_analysis.exam_module_template.update')
  async toggleTemplateActive(@Param('id') id: string, @Body() body?: { is_active?: boolean }) {
    return this.core.toggleTemplateActive(id, body?.is_active);
  }

  @Post('templates/:id/modules')
  @ApiOperation({ summary: 'Add or Edit Module Item inside an Exam Module Template' })
  @RequirePermission('result_analysis.exam_module_template.update')
  async upsertTemplateModuleItem(@Param('id') id: string, @Body() dto: RaTemplateModuleItemDto) {
    return this.core.upsertTemplateModuleItem(id, dto);
  }

  @Delete('templates/:id/modules/:moduleId')
  @ApiOperation({ summary: 'Delete Module Item from an Exam Module Template' })
  @RequirePermission('result_analysis.exam_module_template.update')
  async deleteTemplateModuleItem(@Param('id') id: string, @Param('moduleId') moduleId: string) {
    return this.core.deleteTemplateModuleItem(id, moduleId);
  }

  @Delete('templates/:id')
  @ApiOperation({ summary: 'Delete Exam Module Template' })
  @RequirePermission('result_analysis.exam_module_template.delete')
  async deleteTemplate(@Param('id') id: string) {
    return this.core.deleteTemplate(id);
  }

  @Get('template-users')
  @ApiOperation({ summary: 'List Template-to-User Assignments' })
  @RequirePermission('result_analysis.exam_module_template_user.view')
  async listTemplateUsers(@Query() query: Record<string, any>) {
    return this.core.listTemplateUsers(query);
  }

  @Post('template-users')
  @ApiOperation({ summary: 'Assign Exam Module Template to Users' })
  @RequirePermission('result_analysis.exam_module_template_user.create')
  async assignTemplateUsers(@Body() dto: RaAssignTemplateUsersDto) {
    return this.core.assignTemplateUsers(dto);
  }

  @Delete('template-users/:templateId/:userId')
  @ApiOperation({ summary: 'Remove User Assignment from Exam Module Template' })
  @RequirePermission('result_analysis.exam_module_template_user.delete')
  async removeTemplateUser(@Param('templateId') templateId: string, @Param('userId') userId: string) {
    return this.core.removeTemplateUser(templateId, userId);
  }

  @Get('column-types')
  @ApiOperation({ summary: 'Column Type Overview (from shared lookup_value)' })
  @RequirePermission('result_analysis.result_sheet.view')
  async listColumnTypes() {
    return this.core.listColumnTypes();
  }

  @Post('column-types')
  @ApiOperation({ summary: 'Add Column Type & Active / Inactive' })
  @RequirePermission('result_analysis.settings.configure')
  async createColumnType(@Body() dto: RaUpsertColumnTypeDto) {
    return this.core.upsertColumnType(dto);
  }

  @Put('column-types/:id')
  @ApiOperation({ summary: 'Update Column Title & Active / Inactive status' })
  @RequirePermission('result_analysis.settings.configure')
  async updateColumnType(@Param('id') id: string, @Body() dto: RaUpsertColumnTypeDto) {
    return this.core.upsertColumnType(dto, id);
  }

  @Get('learner-level-rules')
  @ApiOperation({ summary: 'List Slow / Advanced Learner threshold rules' })
  @RequirePermission('result_analysis.question_score.view')
  async listLearnerRules(@Query() query: Record<string, any>) {
    return this.core.listLearnerRules(query);
  }

  @Post('learner-level-rules')
  @ApiOperation({ summary: 'Create Slow / Advanced Learner threshold rule' })
  @RequirePermission('result_analysis.settings.configure')
  async createLearnerRule(@Body() dto: RaUpsertLearnerRuleDto) {
    return this.core.upsertLearnerRule(dto);
  }

  @Put('learner-level-rules/:id')
  @ApiOperation({ summary: 'Update Slow / Advanced Learner threshold rule' })
  @RequirePermission('result_analysis.settings.configure')
  async updateLearnerRule(@Param('id') id: string, @Body() dto: RaUpsertLearnerRuleDto) {
    return this.core.upsertLearnerRule(dto, id);
  }

  @Get('settings')
  @ApiOperation({ summary: 'Get General Settings, Header/Footer Document Templates, Column Types, and Screen Preferences' })
  @RequirePermission('result_analysis.exam.view')
  async getSettings(@CurrentUser() user: any) {
    return this.core.getSettings(user);
  }

  @Put('settings')
  @ApiOperation({ summary: 'Update Result Analysis General Configuration' })
  @RequirePermission('result_analysis.settings.configure')
  async updateSettings(@Body() dto: RaUpdateGeneralSettingsDto, @CurrentUser() user: any) {
    return this.core.updateGeneralSettings(dto, user);
  }

  @Post('settings/templates')
  @ApiOperation({ summary: 'Header/Footer & Generalized Question Paper / Result Report Document Template upsert' })
  @RequirePermission('result_analysis.settings.configure')
  async upsertDocumentTemplate(@Body() dto: RaUpsertDocumentTemplateDto, @CurrentUser() user: any) {
    return this.core.upsertDocumentTemplate(dto, user);
  }

  @Post('screen-preferences')
  @ApiOperation({ summary: 'Save Customized Columns & Filters per User Screen' })
  @RequirePermission('result_analysis.exam.view')
  async saveScreenPreference(@Body() dto: RaSaveScreenPreferenceDto, @CurrentUser() user: any) {
    return this.core.saveScreenPreference(dto, user);
  }

  // =========================================================================
  // 8. FACULTY, STUDENT & PARENT PORTALS + WORKER PDF PRINT
  // =========================================================================

  @Get('faculty/portal')
  @ApiOperation({ summary: 'Faculty Exam Management & Result Analysis Portal (Web & Mobile App)' })
  @RequirePermission('result_analysis.exam.view')
  async getFacultyPortal(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.analytics.getFacultyPortal(query, user);
  }

  @Get('student/portal')
  @ApiOperation({ summary: 'Student Result Portal (Student Web & Student Mobile App)' })
  @RequirePermission('result_analysis.result_sheet.view')
  async getStudentPortal(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.analytics.getStudentPortal(query, user);
  }

  @Get('parent/portal')
  @ApiOperation({ summary: 'Parent Result Analysis Dashboard (Parent Mobile App)' })
  @RequirePermission('result_analysis.result_sheet.view')
  async getParentPortal(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.analytics.getParentPortal(query, user);
  }

  @Post('print')
  @ApiOperation({ summary: 'Render Question Paper, Mark Sheet, Result Sheet, or Report via editable document_template to PDF' })
  @RequirePermission('result_analysis.exam.view')
  async printDocument(@Body() dto: RaPrintDto, @CurrentUser() user: any) {
    return this.analytics.printDocument(dto, user);
  }
}
