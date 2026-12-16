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
import { AssignmentsService } from './assignments.service.js';
import { AssignmentsGradingService } from './assignments-grading.service.js';
import {
  AsgnAssignStudentsDto,
  AsgnCopyAssignmentDto,
  AsgnCreateSubAssignmentDto,
  AsgnGradeSubmissionDto,
  AsgnImportCsvDto,
  AsgnPrintDto,
  AsgnRequestChangeDto,
  AsgnSaveScreenPreferenceDto,
  AsgnStudentSubmitDto,
  AsgnUnassignStudentsDto,
  AsgnUpdateAssignmentQuestionDto,
  AsgnUpdateSettingsDto,
  AsgnUploadFileDto,
  AsgnUpsertAssignmentDto,
  AsgnUpsertAssignmentQuestionDto,
  AsgnUpsertLearnerLevelRuleDto,
  AsgnUpsertSubmissionDto,
  AsgnUpsertTemplateDto,
} from './dto/assignments.dto.js';

@ApiTags('Assignments and internal tests')
@ApiBearerAuth()
@RequireModule('assignments')
@Controller('assignments')
export class AssignmentsController {
  constructor(
    private readonly core: AssignmentsService,
    private readonly grading: AssignmentsGradingService
  ) {}

  // =========================================================================
  // 1. SUBJECT LIST, OVERVIEW KPIs, COURSE FILE ADMIN VIEW & REPORTS
  // =========================================================================

  @Get('overview')
  @ApiOperation({ summary: 'Subject List, Assignment Overview KPIs, and master lookups' })
  @RequirePermission('assignments.assignment.view')
  async getOverview(@Query() query: Record<string, any>) {
    return this.core.getOverview(query);
  }

  @Get('course-file')
  @ApiOperation({ summary: 'Assignment Module – Admin Access to View Submitted Assignments via Course File' })
  @RequirePermission('assignments.assignment.view')
  async getCourseFileView(@Query() query: Record<string, any>) {
    return this.core.getCourseFileSubmissionsView(query);
  }

  @Get('reports')
  @ApiOperation({ summary: 'Reports across Assignment Sets (Sub-assignments), Type A, Type B, Type C, and Multi-Level Learners' })
  @RequirePermission('assignments.assignment.view')
  async getReports(@Query() query: Record<string, any>) {
    return this.core.getReports(query);
  }

  @Post('upload-file')
  @ApiOperation({ summary: 'Upload Type A assignment brief or attachment file into stored_file' })
  @RequirePermission('assignments.assignment.create')
  async uploadReferenceFile(@Body() dto: AsgnUploadFileDto, @CurrentUser() user: any) {
    return this.core.uploadFile(dto, user);
  }

  // =========================================================================
  // 2. ASSIGNMENTS & SUB-ASSIGNMENTS (assignment)
  // =========================================================================

  @Get('assignments/import/template')
  @ApiOperation({ summary: 'Download CSV import template for assignments' })
  @RequirePermission('assignments.assignment.view')
  async downloadAssignmentsTemplate(@Res({ passthrough: true }) res: Response) {
    const csv = this.core.getAssignmentsImportTemplate();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="assignments_import_template.csv"');
    return csv;
  }

  @Post('assignments/import')
  @ApiOperation({ summary: 'Bulk import Type A, Type B, and Type C assignments via CSV' })
  @RequirePermission('assignments.assignment.import')
  async importAssignments(@Body() dto: AsgnImportCsvDto, @CurrentUser() user: any) {
    return this.core.importAssignmentsCsv(dto, user);
  }

  @Get('assignments/export')
  @ApiOperation({ summary: 'Export assignments matching on-screen filters as CSV' })
  @RequirePermission('assignments.assignment.export')
  async exportAssignments(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.core.exportAssignmentsCsv(query, user);
  }

  @Get('assignments')
  @ApiOperation({ summary: 'List Type A, Type B, Type C, and Sub-assignment sets with search, filters, sort, and pagination' })
  @RequirePermission('assignments.assignment.view')
  async listAssignments(@Query() query: Record<string, any>) {
    return this.core.listAssignments(query);
  }

  @Get('assignments/:id')
  @ApiOperation({ summary: 'Get Assignment dossier including sub-assignments, questions, submission status counts, and learner rules' })
  @RequirePermission('assignments.assignment.view')
  async getAssignment(@Param('id') id: string) {
    return this.core.getAssignment(id);
  }

  @Post('assignments')
  @ApiOperation({ summary: 'Create Type A (file upload), Type B (descriptive), or Type C (objective) assignment' })
  @RequirePermission('assignments.assignment.create')
  async createAssignment(@Body() dto: AsgnUpsertAssignmentDto, @CurrentUser() user: any) {
    return this.core.upsertAssignment(dto, user);
  }

  @Put('assignments/:id')
  @ApiOperation({ summary: 'Edit Type A, Type B, Type C, or Sub-assignment details' })
  @RequirePermission('assignments.assignment.update')
  async updateAssignment(
    @Param('id') id: string,
    @Body() dto: AsgnUpsertAssignmentDto,
    @CurrentUser() user: any
  ) {
    return this.core.upsertAssignment(dto, user, id);
  }

  @Post('assignments/:id/sub-assignments')
  @ApiOperation({ summary: 'Add Sub Assignment under an existing parent assignment set' })
  @RequirePermission('assignments.assignment.create')
  async createSubAssignment(
    @Param('id') id: string,
    @Body() dto: AsgnCreateSubAssignmentDto,
    @CurrentUser() user: any
  ) {
    return this.core.createSubAssignment(id, dto, user);
  }

  @Post('assignments/:id/copy')
  @ApiOperation({ summary: 'Copy Assignment along with mapped questions and child sub-assignments' })
  @RequirePermission('assignments.assignment.create')
  async copyAssignment(
    @Param('id') id: string,
    @Body() dto: AsgnCopyAssignmentDto,
    @CurrentUser() user: any
  ) {
    return this.core.copyAssignment(id, dto, user);
  }

  @Post('assignments/:id/close-grading')
  @ApiOperation({ summary: 'Assignment Grading – Close Option (Business Rule 1: Closing grading locks marks)' })
  @RequirePermission('assignments.assignment.update')
  async closeGrading(@Param('id') id: string) {
    return this.core.setGradingClosed(id, true);
  }

  @Post('assignments/:id/reopen-grading')
  @ApiOperation({ summary: 'Reopen locked assignment grading (requires assignments.settings.configure)' })
  @RequirePermission('assignments.settings.configure')
  async reopenGrading(@Param('id') id: string) {
    return this.core.setGradingClosed(id, false);
  }

  @Delete('assignments/:id')
  @ApiOperation({ summary: 'Delete Type A, Type B, Type C, or parent assignment' })
  @RequirePermission('assignments.assignment.delete')
  async deleteAssignment(@Param('id') id: string) {
    return this.core.deleteAssignment(id);
  }

  // =========================================================================
  // 3. ASSIGN / UNASSIGN STUDENTS WITH STUDENT SEARCH & STATUS FILTERING
  // =========================================================================

  @Get('assignments/:id/eligible-students')
  @ApiOperation({ summary: 'List & search students for Assign to Students with ERP ID, PRN, and status filtering' })
  @RequirePermission('assignments.assignment_submission.view')
  async listEligibleStudents(@Param('id') id: string, @Query() query: Record<string, any>) {
    return this.grading.listEligibleStudents(id, query);
  }

  @Post('assignments/:id/assign-students')
  @ApiOperation({ summary: 'Assign Type A, Type B, Type C, or Sub-assignment to selected students or section' })
  @RequirePermission('assignments.assignment_submission.create')
  async assignToStudents(@Param('id') id: string, @Body() dto: AsgnAssignStudentsDto) {
    return this.grading.assignToStudents(id, dto);
  }

  @Post('assignments/:id/unassign-students')
  @ApiOperation({ summary: 'Unassign selected students from an assignment' })
  @RequirePermission('assignments.assignment_submission.update')
  async unassignStudents(@Param('id') id: string, @Body() dto: AsgnUnassignStudentsDto) {
    return this.grading.unassignStudents(id, dto);
  }

  // =========================================================================
  // 4. ASSIGNMENT QUESTIONS (assignment_question for Type B & Type C)
  // =========================================================================

  @Get('questions/import/template')
  @ApiOperation({ summary: 'Download CSV import template for Type B & Type C assignment questions' })
  @RequirePermission('assignments.assignment_question.view')
  async downloadQuestionsTemplate(@Res({ passthrough: true }) res: Response) {
    const csv = this.core.getAssignmentQuestionsImportTemplate();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="assignment_questions_template.csv"');
    return csv;
  }

  @Post('questions/import')
  @ApiOperation({ summary: 'Import Type B descriptive & Type C objective assignment questions via CSV' })
  @RequirePermission('assignments.assignment_question.import')
  async importQuestions(@Body() dto: AsgnImportCsvDto, @CurrentUser() user: any) {
    return this.core.importAssignmentQuestionsCsv(dto, user);
  }

  @Get('questions/export')
  @ApiOperation({ summary: 'Export assignment questions matching filters as CSV' })
  @RequirePermission('assignments.assignment_question.export')
  async exportQuestions(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.core.exportAssignmentQuestionsCsv(query, user);
  }

  @Get('questions')
  @ApiOperation({ summary: 'List assignment_question mappings with search, filters, and pagination' })
  @RequirePermission('assignments.assignment_question.view')
  async listQuestions(@Query() query: Record<string, any>) {
    return this.core.listAssignmentQuestions(query);
  }

  @Get('questions/:assignmentId/:questionId')
  @ApiOperation({ summary: 'Get single assignment_question mapping details' })
  @RequirePermission('assignments.assignment_question.view')
  async getQuestion(
    @Param('assignmentId') assignmentId: string,
    @Param('questionId') questionId: string
  ) {
    return this.core.getAssignmentQuestion(assignmentId, questionId);
  }

  @Post('questions')
  @ApiOperation({ summary: 'Add Questions to Type A/B/C assignment (inline creation or from Question Bank)' })
  @RequirePermission('assignments.assignment_question.create')
  async addQuestion(@Body() dto: AsgnUpsertAssignmentQuestionDto, @CurrentUser() user: any) {
    return this.core.addAssignmentQuestions(dto, user);
  }

  @Put('questions/:assignmentId/:questionId')
  @ApiOperation({ summary: 'Edit assignment_question sequence, marks, or question content' })
  @RequirePermission('assignments.assignment_question.update')
  async updateQuestion(
    @Param('assignmentId') assignmentId: string,
    @Param('questionId') questionId: string,
    @Body() dto: AsgnUpdateAssignmentQuestionDto
  ) {
    return this.core.updateAssignmentQuestion(assignmentId, questionId, dto);
  }

  @Delete('questions/:assignmentId/:questionId')
  @ApiOperation({ summary: 'Remove question from assignment' })
  @RequirePermission('assignments.assignment_question.delete')
  async removeQuestion(
    @Param('assignmentId') assignmentId: string,
    @Param('questionId') questionId: string
  ) {
    return this.core.removeAssignmentQuestion(assignmentId, questionId);
  }

  // =========================================================================
  // 5. SUBMISSIONS, GRADING (WITH SAVE & PREV/NEXT) & REQUEST CHANGE
  // =========================================================================

  @Get('submissions/import/template')
  @ApiOperation({ summary: 'Download CSV import template for bulk assignment grading' })
  @RequirePermission('assignments.assignment_submission.view')
  async downloadSubmissionsTemplate(@Res({ passthrough: true }) res: Response) {
    const csv = this.grading.getSubmissionsImportTemplate();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="assignment_grades_template.csv"');
    return csv;
  }

  @Post('submissions/import')
  @ApiOperation({ summary: 'Import bulk student submission grades via CSV' })
  @RequirePermission('assignments.assignment_submission.import')
  async importSubmissionGrades(@Body() dto: AsgnImportCsvDto, @CurrentUser() user: any) {
    return this.grading.importSubmissionsGradesCsv(dto, user);
  }

  @Get('submissions/export')
  @ApiOperation({ summary: 'Export assignment submissions matching filters as CSV' })
  @RequirePermission('assignments.assignment_submission.export')
  async exportSubmissions(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.grading.exportSubmissionsCsv(query, user);
  }

  @Get('submissions')
  @ApiOperation({ summary: 'List assignment submissions with Status-based Student Filtering and search' })
  @RequirePermission('assignments.assignment_submission.view')
  async listSubmissions(@Query() query: Record<string, any>) {
    return this.grading.listSubmissions(query);
  }

  @Get('submissions/:id')
  @ApiOperation({ summary: 'Get submission with files, Type C auto-score breakdown, and Prev/Next sibling IDs' })
  @RequirePermission('assignments.assignment_submission.view')
  async getSubmission(@Param('id') id: string) {
    return this.grading.getSubmission(id);
  }

  @Post('submissions')
  @ApiOperation({ summary: 'Create or upsert an assignment submission record' })
  @RequirePermission('assignments.assignment_submission.create')
  async createSubmission(@Body() dto: AsgnUpsertSubmissionDto, @CurrentUser() user: any) {
    return this.grading.upsertSubmission(dto, user);
  }

  @Put('submissions/:id')
  @ApiOperation({ summary: 'Update an assignment submission record' })
  @RequirePermission('assignments.assignment_submission.update')
  async updateSubmission(
    @Param('id') id: string,
    @Body() dto: AsgnUpsertSubmissionDto,
    @CurrentUser() user: any
  ) {
    return this.grading.upsertSubmission(dto, user, id);
  }

  @Post('submissions/:id/grade')
  @ApiOperation({
    summary:
      'Grade Type A, Type B, or Type C Assignment with Multi-Level Learner classification and Save & Previous / Save & Next Navigation',
  })
  @RequirePermission('assignments.assignment_submission.update')
  async gradeSubmission(
    @Param('id') id: string,
    @Body() dto: AsgnGradeSubmissionDto,
    @CurrentUser() user: any
  ) {
    return this.grading.gradeSubmission(id, dto, user);
  }

  @Post('submissions/:id/request-change')
  @ApiOperation({
    summary: 'Assignment Module – “Request Change” Feature (Business Rule 2: reopens one submission for the student)',
  })
  @RequirePermission('assignments.assignment_submission.update')
  async requestChange(@Param('id') id: string, @Body() dto: AsgnRequestChangeDto) {
    return this.grading.requestChangeOnSubmission(id, dto);
  }

  @Delete('submissions/:id')
  @ApiOperation({ summary: 'Delete assignment submission record' })
  @RequirePermission('assignments.assignment_submission.delete')
  async deleteSubmission(@Param('id') id: string) {
    return this.grading.deleteSubmission(id);
  }

  // =========================================================================
  // 6. ENHANCED MULTI-LEVEL LEARNER STATUS CONFIGURATION (learner_level_rule)
  // =========================================================================

  @Get('learner-level-rules/export')
  @ApiOperation({ summary: 'Export multi-level learner status rules as CSV' })
  @RequirePermission('assignments.learner_level_rule.export')
  async exportLearnerRules(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.core.exportLearnerLevelRulesCsv(query, user);
  }

  @Get('learner-level-rules')
  @ApiOperation({ summary: 'List Enhanced Multi-Level Learner Status Configuration rules' })
  @RequirePermission('assignments.learner_level_rule.view')
  async listLearnerRules(@Query() query: Record<string, any>) {
    return this.core.listLearnerLevelRules(query);
  }

  @Get('learner-level-rules/:id')
  @ApiOperation({ summary: 'Get Learner Level Rule details' })
  @RequirePermission('assignments.learner_level_rule.view')
  async getLearnerRule(@Param('id') id: string) {
    return this.core.getLearnerLevelRule(id);
  }

  @Post('learner-level-rules')
  @ApiOperation({ summary: 'Configure Rules for Advance/Slow Learner with Multiple Performance Levels' })
  @RequirePermission('assignments.learner_level_rule.create')
  async createLearnerRule(@Body() dto: AsgnUpsertLearnerLevelRuleDto) {
    return this.core.upsertLearnerLevelRule(dto);
  }

  @Put('learner-level-rules/:id')
  @ApiOperation({ summary: 'Update Enhanced Multi-Level Learner Status Configuration rule' })
  @RequirePermission('assignments.learner_level_rule.update')
  async updateLearnerRule(@Param('id') id: string, @Body() dto: AsgnUpsertLearnerLevelRuleDto) {
    return this.core.upsertLearnerLevelRule(dto, id);
  }

  @Delete('learner-level-rules/:id')
  @ApiOperation({ summary: 'Delete Learner Level Rule' })
  @RequirePermission('assignments.learner_level_rule.delete')
  async deleteLearnerRule(@Param('id') id: string) {
    return this.core.deleteLearnerLevelRule(id);
  }

  // =========================================================================
  // 7. IMPORT ERRORS, SETTINGS, PREFERENCES, TEMPLATES & PRINT PDF
  // =========================================================================

  @Get('import-jobs/:jobId/errors')
  @ApiOperation({ summary: 'Download CSV validation errors for an assignments import_job' })
  @RequirePermission('assignments.assignment.view')
  async downloadImportJobErrors(
    @Param('jobId') jobId: string,
    @Res({ passthrough: true }) res: Response
  ) {
    const csv = await this.core.getImportJobErrorsCsv(jobId);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="assignments_import_errors_${jobId}.csv"`);
    return csv;
  }

  @Get('settings')
  @ApiOperation({ summary: 'Get Assignments general settings, templates, and saved screen preferences' })
  @RequirePermission('assignments.assignment.view')
  async getSettings(@CurrentUser() user: any) {
    return this.core.getSettingsBundle(user);
  }

  @Put('settings')
  @ApiOperation({ summary: 'Update Assignments module general settings' })
  @RequirePermission('assignments.settings.configure')
  async updateSettings(@Body() dto: AsgnUpdateSettingsDto, @CurrentUser() user: any) {
    return this.core.updateSettings(dto, user);
  }

  @Put('screen-preferences')
  @ApiOperation({ summary: 'Save user column chooser and filter preferences for Assignments tables' })
  @RequirePermission('assignments.assignment.view')
  async saveScreenPreference(@Body() dto: AsgnSaveScreenPreferenceDto, @CurrentUser() user: any) {
    return this.core.saveScreenPreference(dto, user);
  }

  @Post('templates')
  @ApiOperation({ summary: 'Create or update editable document_template for Type A/B/C & Course File PDF prints' })
  @RequirePermission('assignments.settings.configure')
  async upsertTemplate(@Body() dto: AsgnUpsertTemplateDto, @CurrentUser() user: any) {
    return this.core.upsertTemplate(dto, user);
  }

  @Post('print')
  @ApiOperation({ summary: 'Print Type A, Type B, Type C Assignment, Sub-assignment Sets Report, or Course File PDF' })
  @RequirePermission('assignments.assignment.export')
  async printDocument(@Body() dto: AsgnPrintDto, @CurrentUser() user: any) {
    return this.core.printDocument(dto, user);
  }

  // =========================================================================
  // 8. STUDENT WEB & STUDENT APP (Type A, B, C + Mobile Remarks Visibility)
  // =========================================================================

  @Get('student/portal')
  @ApiOperation({ summary: 'Student Web & Student App Assignment Overview (Type A, B, C + Remarks Visibility)' })
  @RequirePermission('assignments.assignment.view')
  async getStudentPortal(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.grading.getStudentPortal(query, user);
  }

  @Get('student/assignments/:assignmentId')
  @ApiOperation({ summary: 'Get Student Assignment details, questions (answer keys hidden until graded), submission, and remarks' })
  @RequirePermission('assignments.assignment.view')
  async getStudentAssignmentDetails(
    @Param('assignmentId') assignmentId: string,
    @Query() query: Record<string, any>,
    @CurrentUser() user: any
  ) {
    return this.grading.getStudentAssignmentDetails(assignmentId, query, user);
  }

  @Post('student/upload-file')
  @ApiOperation({ summary: 'Upload student Type A assignment solution file into stored_file' })
  @RequirePermission('assignments.assignment_submission.create')
  async studentUploadFile(@Body() dto: AsgnUploadFileDto, @CurrentUser() user: any) {
    return this.core.uploadFile(dto, user);
  }

  @Post('student/assignments/:assignmentId/submit')
  @ApiOperation({ summary: 'Submit or resubmit (after Request Change) Type A, Type B, or Type C assignment' })
  @RequirePermission('assignments.assignment_submission.create')
  async submitStudentAssignment(
    @Param('assignmentId') assignmentId: string,
    @Body() dto: AsgnStudentSubmitDto,
    @CurrentUser() user: any
  ) {
    return this.grading.submitStudentAssignment(assignmentId, dto, user);
  }
}
