import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Headers,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { RequireModule } from '../common/decorators/require-module.decorator.js';
import { RequirePermission } from '../common/decorators/require-permission.decorator.js';
import { QuestionBankService } from './question-bank.service.js';
import { QuestionBankPortalService } from './question-bank-portal.service.js';
import {
  BulkQuestionStatusDto,
  CreateExamPaperContainerDto,
  InitiateForgotPasswordDto,
  QuestionBankImportCsvDto,
  QuestionBankPrintDto,
  ResetForgotPasswordDto,
  SaveQuestionBankScreenPreferenceDto,
  UpdateForgotPasswordPolicyDto,
  UpdateInstituteLoginUrlSettingsDto,
  UpdatePaperQuestionItemDto,
  UpdateQuestionBankSettingsDto,
  UploadQuestionImageDto,
  UpsertPaperQuestionDto,
  UpsertPaperSetDto,
  UpsertQuestionBankTemplateDto,
  UpsertQuestionDto,
} from './dto/question-bank.dto.js';

@ApiTags('Question bank')
@ApiBearerAuth()
@RequireModule('question_bank')
@Controller('question-bank')
export class QuestionBankController {
  constructor(
    private readonly core: QuestionBankService,
    private readonly portal: QuestionBankPortalService
  ) {}

  // =========================================================================
  // 1. OVERVIEW DASHBOARD & EXAM PAPER CONTAINERS
  // =========================================================================

  @Get('overview')
  @ApiOperation({ summary: 'Question bank overview KPIs, Bloom/type distributions, recent questions & lookups' })
  @RequirePermission('question_bank.question.view')
  async getOverview(@Query() query: Record<string, any>) {
    return this.core.getOverview(query);
  }

  @Get('exam-papers')
  @ApiOperation({ summary: 'List examination papers available for assembling question bank paper sets' })
  @RequirePermission('question_bank.paper_set.view')
  async listExamPapers(@Query() query: Record<string, any>) {
    return this.core.listExamPapers(query);
  }

  @Post('exam-papers')
  @ApiOperation({ summary: 'Create an examination paper container for assembling paper sets' })
  @RequirePermission('question_bank.paper_set.create')
  async createExamPaper(@Body() dto: CreateExamPaperContainerDto, @CurrentUser() user: any) {
    return this.core.createExamPaperContainer(dto, user);
  }

  @Post('exam-papers/:paperId/publish')
  @ApiOperation({ summary: 'Publish examination paper and lock all assigned questions against hard deletion' })
  @RequirePermission('question_bank.paper_set.update')
  async publishExamPaper(@Param('paperId') paperId: string) {
    return this.core.publishExamPaper(paperId);
  }

  // =========================================================================
  // 2. QUESTIONS REPOSITORY (question)
  // =========================================================================

  @Get('questions/import/template')
  @ApiOperation({ summary: 'Download CSV import template for Question Bank questions' })
  @RequirePermission('question_bank.question.view')
  async downloadQuestionsTemplate(@Res({ passthrough: true }) res: Response) {
    const csv = this.core.getQuestionsImportTemplate();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="question_bank_questions_template.csv"');
    return csv;
  }

  @Post('questions/import')
  @ApiOperation({ summary: 'Bulk import questions via CSV with OBE tag validation and error report' })
  @RequirePermission('question_bank.question.create')
  async importQuestions(@Body() dto: QuestionBankImportCsvDto, @CurrentUser() user: any) {
    return this.core.importQuestionsCsv(dto, user);
  }

  @Get('questions/export')
  @ApiOperation({ summary: 'Export questions matching on-screen filters as CSV' })
  @RequirePermission('question_bank.question.export')
  async exportQuestions(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.core.exportQuestionsCsv(query, user);
  }

  @Post('questions/bulk-status')
  @ApiOperation({ summary: 'Bulk activate or deactivate selected questions' })
  @RequirePermission('question_bank.question.update')
  async bulkUpdateQuestionStatus(@Body() dto: BulkQuestionStatusDto) {
    return this.core.bulkUpdateQuestionStatus(dto);
  }

  @Post('questions/upload-image')
  @ApiOperation({ summary: 'Register question diagram image in stored_file with pixel dimensions' })
  @RequirePermission('question_bank.question.create')
  async uploadQuestionImage(@Body() dto: UploadQuestionImageDto, @CurrentUser() user: any) {
    return this.core.uploadQuestionImage(dto, user);
  }

  @Get('questions')
  @ApiOperation({ summary: 'List questions with search, OBE filters, sort, and pagination' })
  @RequirePermission('question_bank.question.view')
  async listQuestions(@Query() query: Record<string, any>) {
    return this.core.listQuestions(query);
  }

  @Get('questions/:id')
  @ApiOperation({ summary: 'Get question details and paper set usage history' })
  @RequirePermission('question_bank.question.view')
  async getQuestion(@Param('id') id: string) {
    return this.core.getQuestion(id);
  }

  @Post('questions')
  @ApiOperation({ summary: 'Create a question tagged by course, unit, CO, PI, and Bloom level' })
  @RequirePermission('question_bank.question.create')
  async createQuestion(@Body() dto: UpsertQuestionDto, @CurrentUser() user: any) {
    return this.core.upsertQuestion(dto, user);
  }

  @Put('questions/:id')
  @ApiOperation({ summary: 'Update question content, OBE tags, options, answer key, or image dimensions' })
  @RequirePermission('question_bank.question.update')
  async updateQuestion(@Param('id') id: string, @Body() dto: UpsertQuestionDto, @CurrentUser() user: any) {
    return this.core.upsertQuestion(dto, user, id);
  }

  @Post('questions/:id/deactivate')
  @ApiOperation({ summary: 'Deactivate a question without breaking historical published papers' })
  @RequirePermission('question_bank.question.update')
  async deactivateQuestion(@Param('id') id: string) {
    return this.core.setQuestionActiveStatus(id, false);
  }

  @Post('questions/:id/activate')
  @ApiOperation({ summary: 'Reactivate an inactive question' })
  @RequirePermission('question_bank.question.update')
  async activateQuestion(@Param('id') id: string) {
    return this.core.setQuestionActiveStatus(id, true);
  }

  @Delete('questions/:id')
  @ApiOperation({ summary: 'Hard-delete an unused question (refuses with 409 once used in a published paper)' })
  @RequirePermission('question_bank.question.delete')
  async deleteQuestion(@Param('id') id: string) {
    return this.core.deleteQuestion(id);
  }

  // =========================================================================
  // 3. PAPER SETS (paper_set)
  // =========================================================================

  @Get('paper-sets/import/template')
  @ApiOperation({ summary: 'Download CSV import template for Paper Sets' })
  @RequirePermission('question_bank.paper_set.view')
  async downloadPaperSetsTemplate(@Res({ passthrough: true }) res: Response) {
    const csv = this.core.getPaperSetsImportTemplate();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="question_bank_paper_sets_template.csv"');
    return csv;
  }

  @Post('paper-sets/import')
  @ApiOperation({ summary: 'Bulk import paper sets via CSV' })
  @RequirePermission('question_bank.paper_set.create')
  async importPaperSets(@Body() dto: QuestionBankImportCsvDto, @CurrentUser() user: any) {
    return this.core.importPaperSetsCsv(dto, user);
  }

  @Get('paper-sets/export')
  @ApiOperation({ summary: 'Export paper sets matching on-screen filters as CSV' })
  @RequirePermission('question_bank.paper_set.export')
  async exportPaperSets(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.core.exportPaperSetsCsv(query, user);
  }

  @Get('paper-sets')
  @ApiOperation({ summary: 'List paper sets with search, filters, sort, and pagination' })
  @RequirePermission('question_bank.paper_set.view')
  async listPaperSets(@Query() query: Record<string, any>) {
    return this.core.listPaperSets(query);
  }

  @Get('paper-sets/:id')
  @ApiOperation({ summary: 'Get paper set details, ordered questions, and CO/Bloom marks blueprint' })
  @RequirePermission('question_bank.paper_set.view')
  async getPaperSet(@Param('id') id: string) {
    return this.core.getPaperSet(id);
  }

  @Post('paper-sets')
  @ApiOperation({ summary: 'Create a paper set (optionally cloning/shuffling questions from an existing set)' })
  @RequirePermission('question_bank.paper_set.create')
  async createPaperSet(@Body() dto: UpsertPaperSetDto) {
    return this.core.upsertPaperSet(dto);
  }

  @Put('paper-sets/:id')
  @ApiOperation({ summary: 'Update a draft paper set label' })
  @RequirePermission('question_bank.paper_set.update')
  async updatePaperSet(@Param('id') id: string, @Body() dto: UpsertPaperSetDto) {
    return this.core.upsertPaperSet(dto, id);
  }

  @Delete('paper-sets/:id')
  @ApiOperation({ summary: 'Delete an unpublished paper set' })
  @RequirePermission('question_bank.paper_set.delete')
  async deletePaperSet(@Param('id') id: string) {
    return this.core.deletePaperSet(id);
  }

  // =========================================================================
  // 4. PAPER QUESTIONS (paper_question)
  // =========================================================================

  @Get('paper-questions/import/template')
  @ApiOperation({ summary: 'Download CSV import template for Paper Questions' })
  @RequirePermission('question_bank.paper_question.view')
  async downloadPaperQuestionsTemplate(@Res({ passthrough: true }) res: Response) {
    const csv = this.core.getPaperQuestionsImportTemplate();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="question_bank_paper_questions_template.csv"');
    return csv;
  }

  @Post('paper-questions/import')
  @ApiOperation({ summary: 'Bulk import paper question mappings via CSV' })
  @RequirePermission('question_bank.paper_question.create')
  async importPaperQuestions(@Body() dto: QuestionBankImportCsvDto, @CurrentUser() user: any) {
    return this.core.importPaperQuestionsCsv(dto, user);
  }

  @Get('paper-questions/export')
  @ApiOperation({ summary: 'Export paper questions matching on-screen filters as CSV' })
  @RequirePermission('question_bank.paper_question.export')
  async exportPaperQuestions(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.core.exportPaperQuestionsCsv(query, user);
  }

  @Get('paper-questions')
  @ApiOperation({ summary: 'List paper questions with search, filters, sort, and pagination' })
  @RequirePermission('question_bank.paper_question.view')
  async listPaperQuestions(@Query() query: Record<string, any>) {
    return this.core.listPaperQuestions(query);
  }

  @Get('paper-questions/:setId/:questionId')
  @ApiOperation({ summary: 'Get a specific question assignment inside a paper set' })
  @RequirePermission('question_bank.paper_question.view')
  async getPaperQuestion(@Param('setId') setId: string, @Param('questionId') questionId: string) {
    return this.core.getPaperQuestion(setId, questionId);
  }

  @Post('paper-questions')
  @ApiOperation({ summary: 'Add an active question to a draft paper set with sequence and marks' })
  @RequirePermission('question_bank.paper_question.create')
  async addPaperQuestion(@Body() dto: UpsertPaperQuestionDto) {
    return this.core.addPaperQuestion(dto);
  }

  @Put('paper-questions/:setId/:questionId')
  @ApiOperation({ summary: 'Update sequence number or marks for a question in a draft paper set' })
  @RequirePermission('question_bank.paper_question.update')
  async updatePaperQuestion(
    @Param('setId') setId: string,
    @Param('questionId') questionId: string,
    @Body() dto: UpdatePaperQuestionItemDto
  ) {
    return this.core.updatePaperQuestion(setId, questionId, dto);
  }

  @Delete('paper-questions/:setId/:questionId')
  @ApiOperation({ summary: 'Remove a question from a draft paper set' })
  @RequirePermission('question_bank.paper_question.delete')
  async removePaperQuestion(@Param('setId') setId: string, @Param('questionId') questionId: string) {
    return this.core.removePaperQuestion(setId, questionId);
  }

  // =========================================================================
  // 5. IMPORT JOB ERROR CSV DOWNLOAD
  // =========================================================================

  @Get('import-jobs/:jobId/errors')
  @ApiOperation({ summary: 'Download CSV validation error file for a Question Bank import job' })
  @RequirePermission('question_bank.question.view')
  async downloadImportJobErrors(@Param('jobId') jobId: string, @Res({ passthrough: true }) res: Response) {
    const csv = await this.core.getImportJobErrorsCsv(jobId);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="question_bank_import_${jobId}_errors.csv"`);
    return csv;
  }

  // =========================================================================
  // 6. SUB-MODULE: INSTITUTE LOGIN URL
  // =========================================================================

  @Get('institute-login-url')
  @ApiOperation({ summary: 'Institute Login URL workspace: tenant domain URLs, portal guidance & question bank readiness' })
  @RequirePermission('question_bank.question.view')
  async getInstituteLoginUrl(@Headers('host') host?: string) {
    return this.portal.getInstituteLoginUrlWorkspace(host);
  }

  @Put('institute-login-url')
  @ApiOperation({ summary: 'Configure Institute Login URL instructions and paper-setter notice' })
  @RequirePermission('question_bank.settings.configure')
  async updateInstituteLoginUrl(
    @Body() dto: UpdateInstituteLoginUrlSettingsDto,
    @CurrentUser() user: any,
    @Headers('host') host?: string
  ) {
    return this.portal.updateInstituteLoginUrlSettings(dto, user, host);
  }

  // =========================================================================
  // 7. SUB-MODULE: FORGOT PASSWORD & PAPER SETTER RECOVERY
  // =========================================================================

  @Get('forgot-password')
  @ApiOperation({ summary: 'Forgot Password workspace: OTP recovery policy, paper setters & reset challenges' })
  @RequirePermission('question_bank.question.view')
  async getForgotPasswordWorkspace() {
    return this.portal.getForgotPasswordWorkspace();
  }

  @Put('forgot-password/policy')
  @ApiOperation({ summary: 'Configure OTP password recovery policy for paper setters and staff' })
  @RequirePermission('question_bank.settings.configure')
  async updateForgotPasswordPolicy(@Body() dto: UpdateForgotPasswordPolicyDto, @CurrentUser() user: any) {
    return this.portal.updateForgotPasswordPolicy(dto, user);
  }

  @Post('forgot-password/initiate')
  @ApiOperation({ summary: 'Initiate an OTP password-reset challenge for an institution user' })
  @RequirePermission('question_bank.question.update')
  async initiateForgotPassword(@Body() dto: InitiateForgotPasswordDto) {
    return this.portal.initiateForgotPassword(dto);
  }

  @Post('forgot-password/reset')
  @ApiOperation({ summary: 'Verify OTP challenge and reset account password' })
  @RequirePermission('question_bank.question.update')
  async resetForgotPassword(@Body() dto: ResetForgotPasswordDto) {
    return this.portal.resetForgotPassword(dto);
  }

  // =========================================================================
  // 8. SETTINGS, SCREEN PREFERENCES & EDITABLE DOCUMENT TEMPLATES / PDF PRINT
  // =========================================================================

  @Get('settings')
  @ApiOperation({ summary: 'Get Question Bank general settings, editable print templates & saved screen preferences' })
  @RequirePermission('question_bank.question.view')
  async getSettings(@CurrentUser() user: any) {
    return this.portal.getSettingsBundle(user);
  }

  @Put('settings')
  @ApiOperation({ summary: 'Update Question Bank general configuration' })
  @RequirePermission('question_bank.settings.configure')
  async updateSettings(@Body() dto: UpdateQuestionBankSettingsDto, @CurrentUser() user: any) {
    return this.portal.updateGeneralSettings(dto, user);
  }

  @Put('screen-preferences')
  @ApiOperation({ summary: 'Save user column chooser and saved filter preferences' })
  @RequirePermission('question_bank.question.view')
  async saveScreenPreference(@Body() dto: SaveQuestionBankScreenPreferenceDto, @CurrentUser() user: any) {
    return this.portal.saveScreenPreference(dto, user);
  }

  @Post('templates')
  @ApiOperation({ summary: 'Create or update an editable Question Paper document_template' })
  @RequirePermission('question_bank.settings.configure')
  async upsertTemplate(@Body() dto: UpsertQuestionBankTemplateDto, @CurrentUser() user: any) {
    return this.portal.upsertTemplate(dto, user);
  }

  @Post('print')
  @ApiOperation({ summary: 'Render Question Paper, Answer Key, or Access Sheet PDF from editable document_template' })
  @RequirePermission('question_bank.question.view')
  async printDocument(
    @Body() dto: QuestionBankPrintDto,
    @CurrentUser() user: any,
    @Headers('host') host?: string
  ) {
    return this.portal.printDocument(dto, user, host);
  }
}
