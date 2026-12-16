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
import { RubricsService } from './rubrics.service.js';
import { RubricsProjectsService } from './rubrics-projects.service.js';
import {
  RubricsAddLevelAndCategoryDto,
  RubricsEditTypeWeightageDto,
  RubricsEvaluateStudentDto,
  RubricsImportCsvDto,
  RubricsManageMembersDto,
  RubricsManageProjectRubricsDto,
  RubricsPrintDto,
  RubricsProjectBasicDetailsDto,
  RubricsSaveScreenPreferenceDto,
  RubricsSelectFromPiDto,
  RubricsUpdateFullDto,
  RubricsUpdateSettingsDto,
  RubricsUpsertCriterionDto,
  RubricsUpsertLevelDto,
  RubricsUpsertProjectDto,
  RubricsUpsertProjectTypeDto,
  RubricsUpsertRubricDto,
  RubricsUpsertScoreDto,
  RubricsUpsertTemplateDto,
  RubricsUpsertWorkMemberDto,
} from './dto/rubrics.dto.js';

@ApiTags('Rubrics and projects')
@ApiBearerAuth()
@RequireModule('rubrics')
@Controller('rubrics')
export class RubricsController {
  constructor(
    private readonly core: RubricsService,
    private readonly projects: RubricsProjectsService
  ) {}

  // =========================================================================
  // 1. DASHBOARD: RUBRICS OVERVIEW & SHARED PICKERS
  // =========================================================================

  @Get('overview')
  @ApiOperation({ summary: 'Rubrics Overview dashboard KPIs, project type breakdown, recent evaluations, and master lookups' })
  @RequirePermission('rubrics.rubric.view')
  async getOverview(@Query() query: Record<string, any>) {
    return this.core.getOverview(query);
  }

  @Get('performance-indicators')
  @ApiOperation({ summary: 'Search and filter Performance Indicators (PO / Competency / PI) for Select from Performance Indicator' })
  @RequirePermission('rubrics.rubric_criterion.view')
  async listPerformanceIndicators(@Query() query: Record<string, any>) {
    return this.core.listPerformanceIndicators(query);
  }

  // =========================================================================
  // 2. NEW PROJECT TYPE OPTIONS (lookup_value: list_code = 'project_type')
  // =========================================================================

  @Get('project-types')
  @ApiOperation({ summary: 'List New Project Type Options for Rubrics & Projects' })
  @RequirePermission('rubrics.student_work.view')
  async listProjectTypes(@Query() query: Record<string, any>) {
    return this.core.listProjectTypes(query);
  }

  @Post('project-types')
  @ApiOperation({ summary: 'Add a new Project Type option to lookup_value (project_type)' })
  @RequirePermission('rubrics.settings.configure')
  async createProjectType(@Body() dto: RubricsUpsertProjectTypeDto) {
    return this.core.upsertProjectType(dto);
  }

  @Put('project-types/:id')
  @ApiOperation({ summary: 'Edit or activate/deactivate a Project Type option' })
  @RequirePermission('rubrics.settings.configure')
  async updateProjectType(@Param('id') id: string, @Body() dto: RubricsUpsertProjectTypeDto) {
    return this.core.upsertProjectType(dto, id);
  }

  @Delete('project-types/:id')
  @ApiOperation({ summary: 'Delete or deactivate a Project Type option' })
  @RequirePermission('rubrics.settings.configure')
  async deleteProjectType(@Param('id') id: string) {
    return this.core.deleteProjectType(id);
  }

  // =========================================================================
  // 3. RUBRICS MANAGEMENT (rubric)
  // =========================================================================

  @Get('rubrics/import/template')
  @ApiOperation({ summary: 'Download CSV import template for Rubrics' })
  @RequirePermission('rubrics.rubric.view')
  async downloadRubricsTemplate(@Res({ passthrough: true }) res: Response) {
    const csv = this.core.getRubricsImportTemplate();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="rubrics_import_template.csv"');
    return csv;
  }

  @Post('rubrics/import')
  @ApiOperation({ summary: 'Bulk import Rubrics with levels and custom categories via CSV (validating 500-char title limit)' })
  @RequirePermission('rubrics.rubric.import')
  async importRubrics(@Body() dto: RubricsImportCsvDto, @CurrentUser() user: any) {
    return this.core.importRubricsCsv(dto, user);
  }

  @Get('rubrics/export')
  @ApiOperation({ summary: 'Export Rubrics matching on-screen filters as CSV' })
  @RequirePermission('rubrics.rubric.export')
  async exportRubrics(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.core.exportRubricsCsv(query, user);
  }

  @Get('rubrics')
  @ApiOperation({ summary: 'Rubrics Management Overview list with search, filters, sort, and pagination' })
  @RequirePermission('rubrics.rubric.view')
  async listRubrics(@Query() query: Record<string, any>) {
    return this.core.listRubrics(query);
  }

  @Get('rubrics/:id')
  @ApiOperation({ summary: 'Get Rubric with ordered levels, PI-linked and custom categories, and full scale descriptors' })
  @RequirePermission('rubrics.rubric.view')
  async getRubric(@Param('id') id: string) {
    return this.core.getRubric(id);
  }

  @Post('rubrics')
  @ApiOperation({ summary: 'Add Rubrics (enforces 500-character limit on title)' })
  @RequirePermission('rubrics.rubric.create')
  async createRubric(@Body() dto: RubricsUpsertRubricDto) {
    return this.core.upsertRubric(dto);
  }

  @Put('rubrics/:id')
  @ApiOperation({ summary: 'Edit Rubrics metadata and optional levels/criteria (enforces 500-character limit on title)' })
  @RequirePermission('rubrics.rubric.update')
  async updateRubric(@Param('id') id: string, @Body() dto: RubricsUpsertRubricDto) {
    return this.core.upsertRubric(dto, id);
  }

  @Put('rubrics/:id/full')
  @ApiOperation({ summary: 'Update Rubrics atomically across rubric metadata, levels, PI criteria, and custom categories' })
  @RequirePermission('rubrics.rubric.update')
  async updateRubricFull(@Param('id') id: string, @Body() dto: RubricsUpdateFullDto) {
    return this.core.updateRubricFull(id, dto);
  }

  @Post('rubrics/:id/levels-and-categories')
  @ApiOperation({ summary: 'Add Rubric Level and Category in a single operation' })
  @RequirePermission('rubrics.rubric.update')
  async addLevelAndCategory(
    @Param('id') id: string,
    @Body() dto: RubricsAddLevelAndCategoryDto
  ) {
    return this.core.addLevelAndCategory(id, dto);
  }

  @Delete('rubrics/:id')
  @ApiOperation({ summary: 'Delete Rubric (guarded when student evaluations exist)' })
  @RequirePermission('rubrics.rubric.delete')
  async deleteRubric(@Param('id') id: string) {
    return this.core.deleteRubric(id);
  }

  // =========================================================================
  // 4. RUBRIC LEVELS (rubric_level)
  // =========================================================================

  @Get('levels/export')
  @ApiOperation({ summary: 'Export Rubric Levels matching filters as CSV' })
  @RequirePermission('rubrics.rubric_level.export')
  async exportLevels(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.core.exportLevelsCsv(query, user);
  }

  @Get('levels')
  @ApiOperation({ summary: 'List Rubric Levels with search, filters, and pagination' })
  @RequirePermission('rubrics.rubric_level.view')
  async listLevels(@Query() query: Record<string, any>) {
    return this.core.listLevels(query);
  }

  @Get('levels/:id')
  @ApiOperation({ summary: 'Get Rubric Level details' })
  @RequirePermission('rubrics.rubric_level.view')
  async getLevel(@Param('id') id: string) {
    return this.core.getLevel(id);
  }

  @Post('levels')
  @ApiOperation({ summary: 'Add Rubric Level and synchronize criterion scale headers' })
  @RequirePermission('rubrics.rubric_level.create')
  async createLevel(@Body() dto: RubricsUpsertLevelDto) {
    return this.core.upsertLevel(dto);
  }

  @Put('levels/:id')
  @ApiOperation({ summary: 'Update Rubric Level name, score, or sequence' })
  @RequirePermission('rubrics.rubric_level.update')
  async updateLevel(@Param('id') id: string, @Body() dto: RubricsUpsertLevelDto) {
    return this.core.upsertLevel(dto, id);
  }

  @Delete('levels/:id')
  @ApiOperation({ summary: 'Delete Rubric Level' })
  @RequirePermission('rubrics.rubric_level.delete')
  async deleteLevel(@Param('id') id: string) {
    return this.core.deleteLevel(id);
  }

  // =========================================================================
  // 5. RUBRIC CRITERIA / CUSTOM CATEGORY / PERFORMANCE INDICATOR (rubric_criterion)
  // =========================================================================

  @Get('criteria/export')
  @ApiOperation({ summary: 'Export Rubric Criteria & Categories matching filters as CSV' })
  @RequirePermission('rubrics.rubric_criterion.export')
  async exportCriteria(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.core.exportCriteriaCsv(query, user);
  }

  @Post('criteria/from-pi')
  @ApiOperation({ summary: 'Select from Performance Indicator to create PI-linked Rubric Criteria' })
  @RequirePermission('rubrics.rubric_criterion.create')
  async selectFromPerformanceIndicator(@Body() dto: RubricsSelectFromPiDto) {
    return this.core.selectFromPerformanceIndicators(dto);
  }

  @Post('criteria/custom')
  @ApiOperation({ summary: 'Add Custom Category (unlinked from Performance Indicator) to a Rubric' })
  @RequirePermission('rubrics.rubric_criterion.create')
  async addCustomCategory(@Body() dto: RubricsUpsertCriterionDto) {
    return this.core.upsertCriterion({ ...dto, pi_id: null });
  }

  @Get('criteria')
  @ApiOperation({ summary: 'List Rubric Criteria & Categories with search, filters, and pagination' })
  @RequirePermission('rubrics.rubric_criterion.view')
  async listCriteria(@Query() query: Record<string, any>) {
    return this.core.listCriteria(query);
  }

  @Get('criteria/:id')
  @ApiOperation({ summary: 'Get Rubric Criterion details' })
  @RequirePermission('rubrics.rubric_criterion.view')
  async getCriterion(@Param('id') id: string) {
    return this.core.getCriterion(id);
  }

  @Post('criteria')
  @ApiOperation({ summary: 'Create a Rubric Criterion (PI-linked or Custom Category)' })
  @RequirePermission('rubrics.rubric_criterion.create')
  async createCriterion(@Body() dto: RubricsUpsertCriterionDto) {
    return this.core.upsertCriterion(dto);
  }

  @Put('criteria/:id')
  @ApiOperation({ summary: 'Update a Rubric Criterion title, PI link, or level scale descriptors' })
  @RequirePermission('rubrics.rubric_criterion.update')
  async updateCriterion(@Param('id') id: string, @Body() dto: RubricsUpsertCriterionDto) {
    return this.core.upsertCriterion(dto, id);
  }

  @Delete('criteria/:id')
  @ApiOperation({ summary: 'Delete a Rubric Criterion' })
  @RequirePermission('rubrics.rubric_criterion.delete')
  async deleteCriterion(@Param('id') id: string) {
    return this.core.deleteCriterion(id);
  }

  // =========================================================================
  // 6. PROJECTS (student_work) & PROJECT DETAILS DASHBOARD
  // =========================================================================

  @Get('projects/import/template')
  @ApiOperation({ summary: 'Download CSV import template for Projects / Student Works' })
  @RequirePermission('rubrics.student_work.view')
  async downloadProjectsTemplate(@Res({ passthrough: true }) res: Response) {
    const csv = this.projects.getProjectsImportTemplate();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="projects_import_template.csv"');
    return csv;
  }

  @Post('projects/import')
  @ApiOperation({ summary: 'Bulk import Projects / Seminars / Internships via CSV' })
  @RequirePermission('rubrics.student_work.import')
  async importProjects(@Body() dto: RubricsImportCsvDto, @CurrentUser() user: any) {
    return this.projects.importProjectsCsv(dto, user);
  }

  @Get('projects/export')
  @ApiOperation({ summary: 'Export Projects matching on-screen filters as CSV' })
  @RequirePermission('rubrics.student_work.export')
  async exportProjects(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.projects.exportProjectsCsv(query, user);
  }

  @Get('projects')
  @ApiOperation({ summary: 'Project Overview list with search, kind, project type, offering, guide filters, sort, and pagination' })
  @RequirePermission('rubrics.student_work.view')
  async listProjects(@Query() query: Record<string, any>) {
    return this.projects.listProjects(query);
  }

  @Get('projects/:id')
  @ApiOperation({
    summary:
      'Project Details Dashboard dossier (Basic Details, Attendees, Attached Rubrics, Type & Weightage, and Student Evaluation breakdown)',
  })
  @RequirePermission('rubrics.student_work.view')
  async getProject(@Param('id') id: string) {
    return this.projects.getProject(id);
  }

  @Post('projects')
  @ApiOperation({ summary: 'Add Project (student_work) with optional initial rubrics and attendees' })
  @RequirePermission('rubrics.student_work.create')
  async createProject(@Body() dto: RubricsUpsertProjectDto) {
    return this.projects.upsertProject(dto);
  }

  @Put('projects/:id')
  @ApiOperation({ summary: 'Edit Project details, project type, and rubric weightages' })
  @RequirePermission('rubrics.student_work.update')
  async updateProject(@Param('id') id: string, @Body() dto: RubricsUpsertProjectDto) {
    return this.projects.upsertProject(dto, id);
  }

  @Put('projects/:id/basic-details')
  @ApiOperation({ summary: 'Update Project Basic Details (title, kind, offering, guide, organisation, dates)' })
  @RequirePermission('rubrics.student_work.update')
  async updateProjectBasicDetails(
    @Param('id') id: string,
    @Body() dto: RubricsProjectBasicDetailsDto
  ) {
    return this.projects.updateProjectBasicDetails(id, dto);
  }

  @Get('projects/:id/eligible-students')
  @ApiOperation({ summary: 'Search eligible students for Manage Attendees on a project' })
  @RequirePermission('rubrics.student_work_member.view')
  async listEligibleStudents(@Param('id') id: string, @Query() query: Record<string, any>) {
    return this.projects.listEligibleStudents(id, query);
  }

  @Post('projects/:id/members')
  @ApiOperation({ summary: 'Manage Attendees — enroll one or more students into a project' })
  @RequirePermission('rubrics.student_work_member.create')
  async addProjectMembers(@Param('id') id: string, @Body() dto: RubricsManageMembersDto) {
    return this.projects.addProjectMembers(id, dto);
  }

  @Delete('projects/:id/members/:studentId')
  @ApiOperation({ summary: 'Manage Attendees — remove a student attendee from a project' })
  @RequirePermission('rubrics.student_work_member.delete')
  async removeProjectMember(@Param('id') id: string, @Param('studentId') studentId: string) {
    return this.projects.removeProjectMember(id, studentId);
  }

  @Put('projects/:id/rubrics')
  @ApiOperation({ summary: 'Manage Rubric — attach or detach evaluation rubrics on a project' })
  @RequirePermission('rubrics.student_work.update')
  async manageProjectRubrics(
    @Param('id') id: string,
    @Body() dto: RubricsManageProjectRubricsDto
  ) {
    return this.projects.manageProjectRubrics(id, dto);
  }

  @Put('projects/:id/type-weightage')
  @ApiOperation({ summary: 'Edit Type & Weightage — update Project Type option and rubric percentage weightages totaling 100%' })
  @RequirePermission('rubrics.student_work.update')
  async editProjectTypeAndWeightage(
    @Param('id') id: string,
    @Body() dto: RubricsEditTypeWeightageDto
  ) {
    return this.projects.editProjectTypeAndWeightage(id, dto);
  }

  @Post('projects/:id/evaluate')
  @ApiOperation({
    summary:
      'Evaluate Students / Evaluate Student Performance across attached rubric criteria with exact decimal weighted rollup and Prev/Next navigation',
  })
  @RequirePermission('rubrics.rubric_score.create')
  async evaluateStudent(
    @Param('id') id: string,
    @Body() dto: RubricsEvaluateStudentDto,
    @CurrentUser() user: any
  ) {
    return this.projects.evaluateStudentPerformance(id, dto, user);
  }

  @Delete('projects/:id')
  @ApiOperation({ summary: 'Delete Project (cascades members and rubric scores)' })
  @RequirePermission('rubrics.student_work.delete')
  async deleteProject(@Param('id') id: string) {
    return this.projects.deleteProject(id);
  }

  // =========================================================================
  // 7. DIRECT STUDENT WORK MEMBERS (student_work_member)
  // =========================================================================

  @Get('members/export')
  @ApiOperation({ summary: 'Export project attendees (student_work_member) as CSV' })
  @RequirePermission('rubrics.student_work_member.export')
  async exportWorkMembers(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.projects.exportWorkMembersCsv(query, user);
  }

  @Get('members')
  @ApiOperation({ summary: 'List project attendees (student_work_member) with search and filters' })
  @RequirePermission('rubrics.student_work_member.view')
  async listWorkMembers(@Query() query: Record<string, any>) {
    return this.projects.listWorkMembers(query);
  }

  @Post('members')
  @ApiOperation({ summary: 'Add a student_work_member record' })
  @RequirePermission('rubrics.student_work_member.create')
  async createWorkMember(@Body() dto: RubricsUpsertWorkMemberDto) {
    return this.projects.createWorkMember(dto);
  }

  @Delete('members/:workId/:studentId')
  @ApiOperation({ summary: 'Delete a student_work_member record' })
  @RequirePermission('rubrics.student_work_member.delete')
  async deleteWorkMember(@Param('workId') workId: string, @Param('studentId') studentId: string) {
    return this.projects.removeProjectMember(workId, studentId);
  }

  // =========================================================================
  // 8. RUBRIC SCORES & PERFORMANCE IMPORT / EXPORT ENHANCEMENT (rubric_score)
  // =========================================================================

  @Get('scores/import/template')
  @ApiOperation({
    summary:
      'Download context-aware Performance Import CSV template (pre-populated with project attendees & criteria when work_id is passed)',
  })
  @RequirePermission('rubrics.rubric_score.view')
  async downloadPerformanceScoresTemplate(
    @Query('work_id') workId: string | undefined,
    @Res({ passthrough: true }) res: Response
  ) {
    const csv = await this.projects.getPerformanceImportTemplate(workId);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="rubrics_performance_template${workId ? `_project_${workId}` : ''}.csv"`
    );
    return csv;
  }

  @Post('scores/import')
  @ApiOperation({
    summary:
      'Rubrics Module – Performance Import & Export Enhancement: bulk import student rubric performance scores via CSV',
  })
  @RequirePermission('rubrics.rubric_score.import')
  async importPerformanceScores(@Body() dto: RubricsImportCsvDto, @CurrentUser() user: any) {
    return this.projects.importPerformanceScoresCsv(dto, user);
  }

  @Get('scores/export')
  @ApiOperation({
    summary:
      'Rubrics Module – Performance Import & Export Enhancement: export filtered student rubric performance scores & weighted totals as CSV',
  })
  @RequirePermission('rubrics.rubric_score.export')
  async exportPerformanceScores(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.projects.exportPerformanceScoresCsv(query, user);
  }

  @Get('scores')
  @ApiOperation({ summary: 'List student rubric scores with search, filters, and pagination' })
  @RequirePermission('rubrics.rubric_score.view')
  async listScores(@Query() query: Record<string, any>) {
    return this.projects.listScores(query);
  }

  @Get('scores/:workId/:studentId/:criterionId')
  @ApiOperation({ summary: 'Get single rubric_score entry' })
  @RequirePermission('rubrics.rubric_score.view')
  async getScore(
    @Param('workId') workId: string,
    @Param('studentId') studentId: string,
    @Param('criterionId') criterionId: string
  ) {
    return this.projects.getScore(workId, studentId, criterionId);
  }

  @Post('scores')
  @ApiOperation({ summary: 'Create or upsert a rubric_score entry' })
  @RequirePermission('rubrics.rubric_score.create')
  async createScore(@Body() dto: RubricsUpsertScoreDto, @CurrentUser() user: any) {
    return this.projects.upsertScore(dto, user);
  }

  @Put('scores/:workId/:studentId/:criterionId')
  @ApiOperation({ summary: 'Update a rubric_score entry' })
  @RequirePermission('rubrics.rubric_score.update')
  async updateScore(
    @Param('workId') workId: string,
    @Param('studentId') studentId: string,
    @Param('criterionId') criterionId: string,
    @Body() dto: RubricsUpsertScoreDto,
    @CurrentUser() user: any
  ) {
    return this.projects.upsertScore(
      { ...dto, work_id: workId, student_id: studentId, criterion_id: criterionId },
      user
    );
  }

  @Delete('scores/:workId/:studentId/:criterionId')
  @ApiOperation({ summary: 'Delete a rubric_score entry' })
  @RequirePermission('rubrics.rubric_score.delete')
  async deleteScore(
    @Param('workId') workId: string,
    @Param('studentId') studentId: string,
    @Param('criterionId') criterionId: string
  ) {
    return this.projects.deleteScore(workId, studentId, criterionId);
  }

  // =========================================================================
  // 9. REPORTS: PROJECT LIST REPORT
  // =========================================================================

  @Get('reports/project-list/export')
  @ApiOperation({ summary: 'Export Project List Report matching filters as CSV' })
  @RequirePermission('rubrics.student_work.export')
  async exportProjectListReport(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.projects.exportProjectListReportCsv(query, user);
  }

  @Get('reports/project-list')
  @ApiOperation({ summary: 'Project List Report with filters across department, offering, kind, project type, guide, rubric, and evaluation status' })
  @RequirePermission('rubrics.student_work.view')
  async getProjectListReport(@Query() query: Record<string, any>) {
    return this.projects.getProjectListReport(query);
  }

  // =========================================================================
  // 10. IMPORT ERRORS, SETTINGS, PREFERENCES, TEMPLATES & FULL-CONTENT PRINT
  // =========================================================================

  @Get('import-jobs/:jobId/errors')
  @ApiOperation({ summary: 'Download CSV validation errors for a rubrics import_job' })
  @RequirePermission('rubrics.rubric.view')
  async downloadImportJobErrors(
    @Param('jobId') jobId: string,
    @Res({ passthrough: true }) res: Response
  ) {
    const csv = await this.core.getImportJobErrorsCsv(jobId);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="rubrics_import_errors_${jobId}.csv"`);
    return csv;
  }

  @Get('settings')
  @ApiOperation({ summary: 'Get Rubrics module settings, project types, print templates, and saved screen preferences' })
  @RequirePermission('rubrics.rubric.view')
  async getSettings(@CurrentUser() user: any) {
    return this.core.getSettingsBundle(user);
  }

  @Put('settings')
  @ApiOperation({ summary: 'Update Rubrics module general settings' })
  @RequirePermission('rubrics.settings.configure')
  async updateSettings(@Body() dto: RubricsUpdateSettingsDto, @CurrentUser() user: any) {
    return this.core.updateSettings(dto, user);
  }

  @Put('screen-preferences')
  @ApiOperation({ summary: 'Save user column chooser and filter preferences for Rubrics & Projects tables' })
  @RequirePermission('rubrics.rubric.view')
  async saveScreenPreference(@Body() dto: RubricsSaveScreenPreferenceDto, @CurrentUser() user: any) {
    return this.core.saveScreenPreference(dto, user);
  }

  @Post('templates')
  @ApiOperation({ summary: 'Create or update editable document_template for Full-Content Rubric & Project Report PDFs' })
  @RequirePermission('rubrics.settings.configure')
  async upsertTemplate(@Body() dto: RubricsUpsertTemplateDto, @CurrentUser() user: any) {
    return this.core.upsertTemplate(dto, user);
  }

  @Post('print')
  @ApiOperation({
    summary:
      'Print Full-Content Rubric Matrix (without truncation), Project Evaluation Dossier, or Project List Report PDF via editable document_template',
  })
  @RequirePermission('rubrics.rubric.export')
  async printDocument(@Body() dto: RubricsPrintDto, @CurrentUser() user: any) {
    return this.projects.printDocument(dto, user);
  }
}
