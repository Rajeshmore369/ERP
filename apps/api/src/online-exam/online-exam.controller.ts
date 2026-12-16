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
import { OnlineExamService } from './online-exam.service.js';
import { OnlineExamDeliveryService } from './online-exam-delivery.service.js';
import {
  OeBulkDeletePaperQuestionsDto,
  OeBulkUpdateQuestionsDto,
  OeCopyExamDto,
  OeCopyQuestionDto,
  OeCreatePaperSetDto,
  OeCreateRemedialAssignmentDto,
  OeImportCsvDto,
  OePrintDto,
  OeSaveScreenPreferenceDto,
  OeStudentSaveAnswerDto,
  OeStudentStartExamDto,
  OeStudentSubmitAttemptDto,
  OeUpdateExamStatusDto,
  OeUpdatePaperQuestionDto,
  OeUpdateSettingsDto,
  OeUpsertBloomLookupDto,
  OeUpsertExamAssignmentDto,
  OeUpsertExamAttemptDto,
  OeUpsertExamDto,
  OeUpsertExamPaperDto,
  OeUpsertLearnerLevelRuleDto,
  OeUpsertPaperQuestionDto,
  OeUpsertProctorEventDto,
  OeUpsertQuestionDto,
  OeUpsertQuestionScoreDto,
  OeUpsertTemplateDto,
} from './dto/online-exam.dto.js';

@ApiTags('Online exams')
@ApiBearerAuth()
@RequireModule('online_exam')
@Controller('online-exam')
export class OnlineExamController {
  constructor(
    private readonly core: OnlineExamService,
    private readonly delivery: OnlineExamDeliveryService
  ) {}

  // =========================================================================
  // 1. OVERVIEW DASHBOARD & BLOOM'S LEVEL MASTER SELECTION
  // =========================================================================

  @Get('overview')
  @ApiOperation({ summary: 'Online Exam Overview KPIs, recent exams, Bloom master & master lookups' })
  @RequirePermission('online_exam.exam.view')
  async getOverview(@Query() query: Record<string, any>) {
    return this.core.getOverview(query);
  }

  @Get('bloom-levels')
  @ApiOperation({ summary: 'Online Exam – Bloom’s Level Master Selection options from lookup_value' })
  @RequirePermission('online_exam.question.view')
  async listBloomLevels() {
    return this.core.listBloomLevels();
  }

  @Post('bloom-levels')
  @ApiOperation({ summary: 'Create or update Bloom’s Level Master Selection option' })
  @RequirePermission('online_exam.settings.configure')
  async createBloomLevel(@Body() dto: OeUpsertBloomLookupDto) {
    return this.core.upsertBloomLevel(dto);
  }

  @Put('bloom-levels/:id')
  @ApiOperation({ summary: 'Update Bloom’s Level Master Selection option' })
  @RequirePermission('online_exam.settings.configure')
  async updateBloomLevel(@Param('id') id: string, @Body() dto: OeUpsertBloomLookupDto) {
    return this.core.upsertBloomLevel(dto, id);
  }

  // =========================================================================
  // 2. EXAMS (exam): List, Filter, Create, Manage, Copy, Edit Details, Details Page, Delete, Export
  // =========================================================================

  @Get('exams/export')
  @ApiOperation({ summary: 'Export Online Exams matching on-screen filters as CSV' })
  @RequirePermission('online_exam.exam.export')
  async exportExams(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.core.exportExamsCsv(query, user);
  }

  @Get('exams')
  @ApiOperation({ summary: 'List Online Exams with search, filters, sort, and pagination' })
  @RequirePermission('online_exam.exam.view')
  async listExams(@Query() query: Record<string, any>) {
    return this.core.listExams(query);
  }

  @Get('exams/:id/details')
  @ApiOperation({ summary: 'Consolidated 360-degree Exam Details Page dossier (blueprint, assignments, proctoring, results)' })
  @RequirePermission('online_exam.exam.view')
  async getExamDetailsPage(@Param('id') id: string) {
    return this.delivery.getFullExamDetailsDossier(id);
  }

  @Get('exams/:id/preview')
  @ApiOperation({ summary: 'Preview Online Exam Question Paper with OBE blueprint and shuffle settings' })
  @RequirePermission('online_exam.exam_paper.view')
  async previewExamPaper(@Param('id') id: string, @Query('set_id') setId?: string) {
    return this.core.previewExamQuestionPaper(id, setId);
  }

  @Get('exams/:id/assign-dashboard')
  @ApiOperation({ summary: 'Enhanced Assign Exam Dashboard with Student Summary, Search, ERP ID & PRN visibility, and Proctoring' })
  @RequirePermission('online_exam.exam_assignment.view')
  async getAssignDashboard(@Param('id') id: string, @Query() query: Record<string, any>) {
    return this.core.getAssignExamDashboard(id, query);
  }

  @Post('exams/:id/sets')
  @ApiOperation({ summary: 'Create an additional question set (Set B / Set C) for an online exam' })
  @RequirePermission('online_exam.exam_paper.create')
  async createExamSet(@Param('id') id: string, @Body() dto: OeCreatePaperSetDto) {
    return this.core.createPaperSetForExam(id, dto);
  }

  @Post('exams/:id/copy')
  @ApiOperation({ summary: 'Copy an Online Exam along with its papers, sets, and mapped questions' })
  @RequirePermission('online_exam.exam.create')
  async copyExam(@Param('id') id: string, @Body() dto: OeCopyExamDto, @CurrentUser() user: any) {
    return this.core.copyExam(id, dto, user);
  }

  @Post('exams/:id/status')
  @ApiOperation({ summary: 'Manage Online Exam status, student result visibility, and proctoring switch' })
  @RequirePermission('online_exam.exam.update')
  async updateExamStatus(@Param('id') id: string, @Body() dto: OeUpdateExamStatusDto) {
    return this.core.updateExamStatus(id, dto);
  }

  @Get('exams/:id')
  @ApiOperation({ summary: 'Get Online Exam details, papers, sets, questions, and assignments' })
  @RequirePermission('online_exam.exam.view')
  async getExam(@Param('id') id: string) {
    return this.core.getExam(id);
  }

  @Post('exams')
  @ApiOperation({ summary: 'Create an Online Exam with configured paper, proctoring, and default question set' })
  @RequirePermission('online_exam.exam.create')
  async createExam(@Body() dto: OeUpsertExamDto, @CurrentUser() user: any) {
    return this.core.upsertExam(dto, user);
  }

  @Put('exams/:id')
  @ApiOperation({ summary: 'Edit Online Exam details, schedule, marks, shuffle, and proctoring configuration' })
  @RequirePermission('online_exam.exam.update')
  async updateExam(@Param('id') id: string, @Body() dto: OeUpsertExamDto, @CurrentUser() user: any) {
    return this.core.upsertExam(dto, user, id);
  }

  @Delete('exams/:id')
  @ApiOperation({ summary: 'Delete an unlocked Online Exam' })
  @RequirePermission('online_exam.exam.delete')
  async deleteExam(@Param('id') id: string) {
    return this.core.deleteExam(id);
  }

  // =========================================================================
  // 3. EXAM PAPERS (exam_paper)
  // =========================================================================

  @Get('exam-papers/export')
  @ApiOperation({ summary: 'Export Online Exam Papers as CSV' })
  @RequirePermission('online_exam.exam_paper.export')
  async exportExamPapers(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.core.exportExamPapersCsv(query, user);
  }

  @Get('exam-papers')
  @ApiOperation({ summary: 'List Online Exam Papers with search, filters, and pagination' })
  @RequirePermission('online_exam.exam_paper.view')
  async listExamPapers(@Query() query: Record<string, any>) {
    return this.core.listExamPapers(query);
  }

  @Get('exam-papers/:id')
  @ApiOperation({ summary: 'Get Online Exam Paper details and sets' })
  @RequirePermission('online_exam.exam_paper.view')
  async getExamPaper(@Param('id') id: string) {
    return this.core.getExamPaper(id);
  }

  @Post('exam-papers')
  @ApiOperation({ summary: 'Create an Online Exam Paper' })
  @RequirePermission('online_exam.exam_paper.create')
  async createExamPaper(@Body() dto: OeUpsertExamPaperDto) {
    return this.core.upsertExamPaper(dto);
  }

  @Put('exam-papers/:id')
  @ApiOperation({ summary: 'Update Online Exam Paper schedule, marks, shuffle, and proctoring settings' })
  @RequirePermission('online_exam.exam_paper.update')
  async updateExamPaper(@Param('id') id: string, @Body() dto: OeUpsertExamPaperDto) {
    return this.core.upsertExamPaper(dto, id);
  }

  @Delete('exam-papers/:id')
  @ApiOperation({ summary: 'Delete an Online Exam Paper' })
  @RequirePermission('online_exam.exam_paper.delete')
  async deleteExamPaper(@Param('id') id: string) {
    return this.core.deleteExamPaper(id);
  }

  // =========================================================================
  // 4. QUESTIONS (question): Single/Multi/TF/OneWord, Bulk Import, Copy, OBE Updates
  // =========================================================================

  @Get('questions/import/template')
  @ApiOperation({ summary: 'Download CSV template for Online Exam Bulk Question Import' })
  @RequirePermission('online_exam.question.view')
  async downloadQuestionsTemplate(@Res({ passthrough: true }) res: Response) {
    const csv = this.core.getQuestionsImportTemplate();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="online_exam_questions_template.csv"');
    return csv;
  }

  @Post('questions/import')
  @ApiOperation({ summary: 'Online Exam Bulk Question Import via CSV (optionally auto-attaching to exam/set)' })
  @RequirePermission('online_exam.question.create')
  async importQuestions(@Body() dto: OeImportCsvDto, @CurrentUser() user: any) {
    return this.core.importQuestionsCsv(dto, user);
  }

  @Get('questions/export')
  @ApiOperation({ summary: 'Export Online Exam Questions matching filters as CSV' })
  @RequirePermission('online_exam.question.export')
  async exportQuestions(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.core.exportQuestionsCsv(query, user);
  }

  @Post('questions/bulk-update')
  @ApiOperation({
    summary:
      'Bulk update Questions Marks, Course Outcome, Bloom’s Level, Performance Indicator, Question Set, or Shuffle Answers',
  })
  @RequirePermission('online_exam.question.update')
  async bulkUpdateQuestions(@Body() dto: OeBulkUpdateQuestionsDto) {
    return this.core.bulkUpdateQuestions(dto);
  }

  @Get('questions')
  @ApiOperation({ summary: 'List & search Question Bank questions for Online Exams' })
  @RequirePermission('online_exam.question.view')
  async listQuestions(@Query() query: Record<string, any>) {
    return this.core.listQuestions(query);
  }

  @Get('questions/:id')
  @ApiOperation({ summary: 'Get Question details' })
  @RequirePermission('online_exam.question.view')
  async getQuestion(@Param('id') id: string) {
    return this.core.getQuestion(id);
  }

  @Post('questions')
  @ApiOperation({ summary: 'Add Single Correct, Multiple Correct, True/False, One Word, or Numeric Question' })
  @RequirePermission('online_exam.question.create')
  async createQuestion(@Body() dto: OeUpsertQuestionDto, @CurrentUser() user: any) {
    return this.core.upsertQuestion(dto, user);
  }

  @Post('questions/:id/copy')
  @ApiOperation({ summary: 'Copy Question (optionally attaching directly to an online exam set)' })
  @RequirePermission('online_exam.question.create')
  async copyQuestion(@Param('id') id: string, @Body() dto: OeCopyQuestionDto) {
    return this.core.copyQuestion(id, dto);
  }

  @Put('questions/:id')
  @ApiOperation({ summary: 'Edit Question content, options, answer key, OBE tags, or shuffle answers' })
  @RequirePermission('online_exam.question.update')
  async updateQuestion(@Param('id') id: string, @Body() dto: OeUpsertQuestionDto, @CurrentUser() user: any) {
    return this.core.upsertQuestion(dto, user, id);
  }

  @Delete('questions/:id')
  @ApiOperation({ summary: 'Delete or deactivate Question' })
  @RequirePermission('online_exam.question.delete')
  async deleteQuestion(@Param('id') id: string) {
    return this.core.deleteQuestion(id);
  }

  // =========================================================================
  // 5. PAPER QUESTIONS (paper_question): Pull from Question Bank, Marks, Sets, Bulk Delete
  // =========================================================================

  @Get('paper-questions/export')
  @ApiOperation({ summary: 'Export Exam Paper Questions as CSV' })
  @RequirePermission('online_exam.paper_question.export')
  async exportPaperQuestions(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.core.exportPaperQuestionsCsv(query, user);
  }

  @Post('paper-questions/bulk-delete')
  @ApiOperation({ summary: 'Update Delete Question: remove selected questions from an exam question set in bulk' })
  @RequirePermission('online_exam.paper_question.delete')
  async bulkDeletePaperQuestions(@Body() dto: OeBulkDeletePaperQuestionsDto) {
    return this.core.bulkDeletePaperQuestions(dto);
  }

  @Get('paper-questions')
  @ApiOperation({ summary: 'List Paper Questions mapped to online exam sets' })
  @RequirePermission('online_exam.paper_question.view')
  async listPaperQuestions(@Query() query: Record<string, any>) {
    return this.core.listPaperQuestions(query);
  }

  @Get('paper-questions/:setId/:questionId')
  @ApiOperation({ summary: 'Get a specific Paper Question mapping' })
  @RequirePermission('online_exam.paper_question.view')
  async getPaperQuestion(@Param('setId') setId: string, @Param('questionId') questionId: string) {
    return this.core.getPaperQuestion(setId, questionId);
  }

  @Post('paper-questions')
  @ApiOperation({ summary: 'Add single or multiple Question Bank questions to an online exam set' })
  @RequirePermission('online_exam.paper_question.create')
  async addPaperQuestions(@Body() dto: OeUpsertPaperQuestionDto) {
    return this.core.addPaperQuestions(dto);
  }

  @Put('paper-questions/:setId/:questionId')
  @ApiOperation({ summary: 'Update Question Marks, Sequence, or Question Set for an exam question' })
  @RequirePermission('online_exam.paper_question.update')
  async updatePaperQuestion(
    @Param('setId') setId: string,
    @Param('questionId') questionId: string,
    @Body() dto: OeUpdatePaperQuestionDto
  ) {
    return this.core.updatePaperQuestion(setId, questionId, dto);
  }

  @Delete('paper-questions/:setId/:questionId')
  @ApiOperation({ summary: 'Remove Question from an online exam set' })
  @RequirePermission('online_exam.paper_question.delete')
  async removePaperQuestion(@Param('setId') setId: string, @Param('questionId') questionId: string) {
    return this.core.removePaperQuestion(setId, questionId);
  }

  // =========================================================================
  // 6. EXAM ASSIGNMENTS & REMEDIAL LEARNING (exam_assignment)
  // =========================================================================

  @Get('exam-assignments/import/template')
  @ApiOperation({ summary: 'Download CSV template for Online Exam Assignments by ERP ID / PRN / Section' })
  @RequirePermission('online_exam.exam_assignment.view')
  async downloadAssignmentsTemplate(@Res({ passthrough: true }) res: Response) {
    const csv = this.core.getExamAssignmentsImportTemplate();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="online_exam_assignments_template.csv"');
    return csv;
  }

  @Post('exam-assignments/import')
  @ApiOperation({ summary: 'Bulk import Exam Assignments via CSV using ERP ID, PRN, or Section Name' })
  @RequirePermission('online_exam.exam_assignment.create')
  async importExamAssignments(@Body() dto: OeImportCsvDto, @CurrentUser() user: any) {
    return this.core.importExamAssignmentsCsv(dto, user);
  }

  @Get('exam-assignments/export')
  @ApiOperation({ summary: 'Export Exam Assignments matching filters as CSV' })
  @RequirePermission('online_exam.exam_assignment.export')
  async exportExamAssignments(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.core.exportExamAssignmentsCsv(query, user);
  }

  @Post('exam-assignments/remedial')
  @ApiOperation({
    summary:
      'Assignment-Based Remedial Learning: create/assign remedial online exam assignment to Slow Learners',
  })
  @RequirePermission('online_exam.exam_assignment.create')
  async createRemedialAssignment(@Body() dto: OeCreateRemedialAssignmentDto, @CurrentUser() user: any) {
    return this.delivery.createRemedialAssignment(dto, user);
  }

  @Get('exam-assignments')
  @ApiOperation({ summary: 'List Online Exam & Remedial Assignments with ERP ID & PRN search' })
  @RequirePermission('online_exam.exam_assignment.view')
  async listExamAssignments(@Query() query: Record<string, any>) {
    return this.core.listExamAssignments(query);
  }

  @Get('exam-assignments/:id')
  @ApiOperation({ summary: 'Get Exam Assignment details' })
  @RequirePermission('online_exam.exam_assignment.view')
  async getExamAssignment(@Param('id') id: string) {
    return this.core.getExamAssignment(id);
  }

  @Post('exam-assignments')
  @ApiOperation({ summary: 'Assign Online Exam or Assignment to sections and/or individual students' })
  @RequirePermission('online_exam.exam_assignment.create')
  async createExamAssignment(@Body() dto: OeUpsertExamAssignmentDto) {
    return this.core.upsertExamAssignment(dto);
  }

  @Put('exam-assignments/:id')
  @ApiOperation({ summary: 'Update Exam Assignment window or target' })
  @RequirePermission('online_exam.exam_assignment.update')
  async updateExamAssignment(@Param('id') id: string, @Body() dto: OeUpsertExamAssignmentDto) {
    return this.core.upsertExamAssignment(dto, id);
  }

  @Delete('exam-assignments/:id')
  @ApiOperation({ summary: 'Delete Exam Assignment' })
  @RequirePermission('online_exam.exam_assignment.delete')
  async deleteExamAssignment(@Param('id') id: string) {
    return this.core.deleteExamAssignment(id);
  }

  // =========================================================================
  // 7. EXAM ATTEMPTS (exam_attempt)
  // =========================================================================

  @Get('exam-attempts/export')
  @ApiOperation({ summary: 'Export Online Exam Attempts with ERP ID & PRN as CSV' })
  @RequirePermission('online_exam.exam_attempt.export')
  async exportExamAttempts(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.delivery.exportExamAttemptsCsv(query, user);
  }

  @Get('exam-attempts')
  @ApiOperation({ summary: 'List Online Exam Attempts with ERP ID, PRN, scores, and proctoring counts' })
  @RequirePermission('online_exam.exam_attempt.view')
  async listExamAttempts(@Query() query: Record<string, any>) {
    return this.delivery.listExamAttempts(query);
  }

  @Get('exam-attempts/:id')
  @ApiOperation({ summary: 'Get Online Exam Attempt details with per-question scores and proctoring logs' })
  @RequirePermission('online_exam.exam_attempt.view')
  async getExamAttempt(@Param('id') id: string) {
    return this.delivery.getExamAttempt(id);
  }

  @Post('exam-attempts')
  @ApiOperation({ summary: 'Create or initialize an Online Exam Attempt' })
  @RequirePermission('online_exam.exam_attempt.create')
  async createExamAttempt(@Body() dto: OeUpsertExamAttemptDto) {
    return this.delivery.upsertExamAttempt(dto);
  }

  @Put('exam-attempts/:id')
  @ApiOperation({ summary: 'Update Online Exam Attempt status or marks' })
  @RequirePermission('online_exam.exam_attempt.update')
  async updateExamAttempt(@Param('id') id: string, @Body() dto: OeUpsertExamAttemptDto) {
    return this.delivery.upsertExamAttempt(dto, id);
  }

  @Delete('exam-attempts/:id')
  @ApiOperation({ summary: 'Delete Online Exam Attempt' })
  @RequirePermission('online_exam.exam_attempt.delete')
  async deleteExamAttempt(@Param('id') id: string) {
    return this.delivery.deleteExamAttempt(id);
  }

  // =========================================================================
  // 8. QUESTION SCORES (question_score)
  // =========================================================================

  @Get('question-scores/export')
  @ApiOperation({ summary: 'Export Question Scores as CSV' })
  @RequirePermission('online_exam.question_score.export')
  async exportQuestionScores(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.delivery.exportQuestionScoresCsv(query, user);
  }

  @Get('question-scores')
  @ApiOperation({ summary: 'List Question Scores across attempts' })
  @RequirePermission('online_exam.question_score.view')
  async listQuestionScores(@Query() query: Record<string, any>) {
    return this.delivery.listQuestionScores(query);
  }

  @Get('question-scores/:attemptId/:questionId')
  @ApiOperation({ summary: 'Get Question Score for an attempt and question' })
  @RequirePermission('online_exam.question_score.view')
  async getQuestionScore(@Param('attemptId') attemptId: string, @Param('questionId') questionId: string) {
    return this.delivery.getQuestionScore(attemptId, questionId);
  }

  @Post('question-scores')
  @ApiOperation({ summary: 'Create or update Question Score and recalculate attempt total marks' })
  @RequirePermission('online_exam.question_score.create')
  async createQuestionScore(@Body() dto: OeUpsertQuestionScoreDto, @CurrentUser() user: any) {
    return this.delivery.upsertQuestionScore(dto, user);
  }

  @Put('question-scores/:attemptId/:questionId')
  @ApiOperation({ summary: 'Grade or override Question Score and recalculate attempt total marks' })
  @RequirePermission('online_exam.question_score.update')
  async updateQuestionScore(
    @Param('attemptId') attemptId: string,
    @Param('questionId') questionId: string,
    @Body() dto: OeUpsertQuestionScoreDto,
    @CurrentUser() user: any
  ) {
    return this.delivery.upsertQuestionScore(dto, user, attemptId, questionId);
  }

  @Delete('question-scores/:attemptId/:questionId')
  @ApiOperation({ summary: 'Delete Question Score' })
  @RequirePermission('online_exam.question_score.delete')
  async deleteQuestionScore(@Param('attemptId') attemptId: string, @Param('questionId') questionId: string) {
    return this.delivery.deleteQuestionScore(attemptId, questionId);
  }

  // =========================================================================
  // 9. PROCTOR EVENTS (proctor_event): Logged for review, NEVER auto-fails!
  // =========================================================================

  @Get('proctor-events/export')
  @ApiOperation({ summary: 'Export Proctoring Events as CSV' })
  @RequirePermission('online_exam.proctor_event.export')
  async exportProctorEvents(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.delivery.exportProctorEventsCsv(query, user);
  }

  @Get('proctor-events')
  @ApiOperation({ summary: 'List Proctoring Events with ERP ID, PRN, and attempt status' })
  @RequirePermission('online_exam.proctor_event.view')
  async listProctorEvents(@Query() query: Record<string, any>) {
    return this.delivery.listProctorEvents(query);
  }

  @Get('proctor-events/:id')
  @ApiOperation({ summary: 'Get Proctoring Event details' })
  @RequirePermission('online_exam.proctor_event.view')
  async getProctorEvent(@Param('id') id: string) {
    return this.delivery.getProctorEvent(id);
  }

  @Post('proctor-events')
  @ApiOperation({ summary: 'Log Proctoring Event (never auto-fails or penalizes student)' })
  @RequirePermission('online_exam.proctor_event.create')
  async createProctorEvent(@Body() dto: OeUpsertProctorEventDto, @CurrentUser() user: any) {
    return this.delivery.logProctorEvent(dto, user);
  }

  @Put('proctor-events/:id')
  @ApiOperation({ summary: 'Update Proctoring Event metadata' })
  @RequirePermission('online_exam.proctor_event.update')
  async updateProctorEvent(
    @Param('id') id: string,
    @Body() dto: OeUpsertProctorEventDto,
    @CurrentUser() user: any
  ) {
    return this.delivery.logProctorEvent(dto, user, id);
  }

  @Delete('proctor-events/:id')
  @ApiOperation({ summary: 'Delete Proctoring Event' })
  @RequirePermission('online_exam.proctor_event.delete')
  async deleteProctorEvent(@Param('id') id: string) {
    return this.delivery.deleteProctorEvent(id);
  }

  // =========================================================================
  // 10. LEARNER LEVEL RULES & RESULT ANALYSIS DASHBOARD (learner_level_rule)
  // =========================================================================

  @Get('learner-level-rules/export')
  @ApiOperation({ summary: 'Export Learner Level Rules as CSV' })
  @RequirePermission('online_exam.learner_level_rule.export')
  async exportLearnerLevelRules(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.delivery.exportLearnerLevelRulesCsv(query, user);
  }

  @Get('learner-level-rules')
  @ApiOperation({ summary: 'List Advanced / Slow Learner Level Rules for Online Exams' })
  @RequirePermission('online_exam.learner_level_rule.view')
  async listLearnerLevelRules(@Query() query: Record<string, any>) {
    return this.delivery.listLearnerLevelRules(query);
  }

  @Get('learner-level-rules/:id')
  @ApiOperation({ summary: 'Get Learner Level Rule details' })
  @RequirePermission('online_exam.learner_level_rule.view')
  async getLearnerLevelRule(@Param('id') id: string) {
    return this.delivery.getLearnerLevelRule(id);
  }

  @Post('learner-level-rules')
  @ApiOperation({ summary: 'Create Advanced / Slow Learner Level Rule with Remedial Assignment flag' })
  @RequirePermission('online_exam.learner_level_rule.create')
  async createLearnerLevelRule(@Body() dto: OeUpsertLearnerLevelRuleDto) {
    return this.delivery.upsertLearnerLevelRule(dto);
  }

  @Put('learner-level-rules/:id')
  @ApiOperation({ summary: 'Update Advanced / Slow Learner Level Rule thresholds' })
  @RequirePermission('online_exam.learner_level_rule.update')
  async updateLearnerLevelRule(@Param('id') id: string, @Body() dto: OeUpsertLearnerLevelRuleDto) {
    return this.delivery.upsertLearnerLevelRule(dto, id);
  }

  @Delete('learner-level-rules/:id')
  @ApiOperation({ summary: 'Delete Learner Level Rule' })
  @RequirePermission('online_exam.learner_level_rule.delete')
  async deleteLearnerLevelRule(@Param('id') id: string) {
    return this.delivery.deleteLearnerLevelRule(id);
  }

  @Get('result-analysis')
  @ApiOperation({
    summary:
      'Result Analysis Dashboard: Student Performance, Question-wise Analysis & Advanced/Slow Learner Analysis',
  })
  @RequirePermission('online_exam.exam_attempt.view')
  async getResultAnalysis(@Query() query: Record<string, any>) {
    return this.delivery.getResultAnalysis(query);
  }

  // =========================================================================
  // 11. IMPORT ERRORS, SETTINGS, SCREEN PREFERENCES & DOCUMENT TEMPLATES / PDF
  // =========================================================================

  @Get('import-jobs/:jobId/errors')
  @ApiOperation({ summary: 'Download CSV validation errors for an Online Exam import job' })
  @RequirePermission('online_exam.question.view')
  async downloadImportJobErrors(@Param('jobId') jobId: string, @Res({ passthrough: true }) res: Response) {
    const csv = await this.core.getImportJobErrorsCsv(jobId);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="online_exam_import_${jobId}_errors.csv"`);
    return csv;
  }

  @Get('settings')
  @ApiOperation({ summary: 'Get Online Exam general settings, Bloom master, editable templates & screen preferences' })
  @RequirePermission('online_exam.exam.view')
  async getSettings(@CurrentUser() user: any) {
    return this.core.getSettingsBundle(user);
  }

  @Put('settings')
  @ApiOperation({ summary: 'Update Online Exam general settings' })
  @RequirePermission('online_exam.settings.configure')
  async updateSettings(@Body() dto: OeUpdateSettingsDto, @CurrentUser() user: any) {
    return this.core.updateSettings(dto, user);
  }

  @Put('screen-preferences')
  @ApiOperation({ summary: 'Save column chooser and saved filter preferences' })
  @RequirePermission('online_exam.exam.view')
  async saveScreenPreference(@Body() dto: OeSaveScreenPreferenceDto, @CurrentUser() user: any) {
    return this.core.saveScreenPreference(dto, user);
  }

  @Post('templates')
  @ApiOperation({ summary: 'Create or update editable Online Exam Question Paper / Result Report document_template' })
  @RequirePermission('online_exam.settings.configure')
  async upsertTemplate(@Body() dto: OeUpsertTemplateDto, @CurrentUser() user: any) {
    return this.core.upsertTemplate(dto, user);
  }

  @Post('print')
  @ApiOperation({ summary: 'Render Online Exam Question Paper or Result Analysis Dossier PDF from document_template' })
  @RequirePermission('online_exam.exam.view')
  async printDocument(@Body() dto: OePrintDto, @CurrentUser() user: any) {
    return this.delivery.printOnlineExamDocument(dto, user);
  }

  // =========================================================================
  // 12. STUDENT WEB & STUDENT APP PORTAL (Overview, Semesters/Courses, Solve Exam)
  // =========================================================================

  @Get('student/portal')
  @ApiOperation({ summary: 'Student Web & Student App: Online Exam Overview, Semesters & Courses, and Assessment List' })
  @RequirePermission('online_exam.exam.view')
  async getStudentPortal(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.delivery.getStudentPortal(query, user);
  }

  @Get('student/exams/:examId')
  @ApiOperation({ summary: 'Student Web & App: View Exam Details, instructions, and post-submission scored review' })
  @RequirePermission('online_exam.exam.view')
  async getStudentExamDetails(
    @Param('examId') examId: string,
    @Query() query: Record<string, any>,
    @CurrentUser() user: any
  ) {
    return this.delivery.getStudentExamDetails(examId, query, user);
  }

  @Post('student/exams/:examId/start')
  @ApiOperation({ summary: 'Student Web & App: Start or resume solving an Online Exam (returns sanitized questions)' })
  @RequirePermission('online_exam.exam_attempt.create')
  async startStudentExam(
    @Param('examId') examId: string,
    @Body() dto: OeStudentStartExamDto,
    @CurrentUser() user: any
  ) {
    return this.delivery.startStudentExam(examId, dto, user);
  }

  @Post('student/attempts/:attemptId/answer')
  @ApiOperation({ summary: 'Student Web & App: Save draft answer(s) while solving an Online Exam' })
  @RequirePermission('online_exam.question_score.create')
  async saveStudentAnswer(@Param('attemptId') attemptId: string, @Body() dto: OeStudentSaveAnswerDto) {
    return this.delivery.saveStudentAnswer(attemptId, dto);
  }

  @Post('student/attempts/:attemptId/proctor-events')
  @ApiOperation({ summary: 'Student Web & App: Log proctoring event during solving (never auto-fails student)' })
  @RequirePermission('online_exam.proctor_event.create')
  async logStudentProctorEvent(
    @Param('attemptId') attemptId: string,
    @Body() dto: OeUpsertProctorEventDto,
    @CurrentUser() user: any
  ) {
    return this.delivery.logProctorEvent(dto, user, undefined, attemptId);
  }

  @Post('student/attempts/:attemptId/submit')
  @ApiOperation({ summary: 'Student Web & App: Submit Online Exam attempt and auto-score all objective answers' })
  @RequirePermission('online_exam.exam_attempt.update')
  async submitStudentAttempt(@Param('attemptId') attemptId: string, @Body() dto: OeStudentSubmitAttemptDto) {
    return this.delivery.submitStudentAttempt(attemptId, dto);
  }

  // =========================================================================
  // 13. FACULTY APP PORTAL (Online Exam Details for Faculty – Mobile Enhancement)
  // =========================================================================

  @Get('faculty/portal')
  @ApiOperation({ summary: 'Faculty App: Assigned courses online exams, live attempt tracker & proctoring summary' })
  @RequirePermission('online_exam.exam.view')
  async getFacultyPortal(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.delivery.getFacultyPortal(query, user);
  }

  @Get('faculty/exams/:examId')
  @ApiOperation({ summary: 'Faculty App: Online Exam Details for Faculty – Mobile App Enhancement' })
  @RequirePermission('online_exam.exam.view')
  async getFacultyExamDetails(@Param('examId') examId: string) {
    return this.delivery.getFacultyExamDetails(examId);
  }
}
