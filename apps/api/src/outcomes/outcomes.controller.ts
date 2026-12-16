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
import { OutcomesService } from './outcomes.service.js';
import { OutcomesReportsService } from './outcomes-reports.service.js';
import {
  ComputeAttainmentDto,
  OutcomesImportCsvDto,
  OutcomesPrintDto,
  UpsertAttainmentRuleDto,
  UpsertCompetencyDto,
  UpsertDepartmentMissionDto,
  UpsertObeCoPoMapDto,
  UpsertObeCourseOutcomeDto,
  UpsertObeSettingDto,
  UpsertOutcomesTemplateDto,
  UpsertPeoDto,
  UpsertPeoMissionMapDto,
  UpsertPerformanceIndicatorDto,
  UpsertProgramOutcomeDto,
  UpsertUnitCoMapDto,
} from './dto/outcomes.dto.js';

@ApiTags('Outcome-based education')
@ApiBearerAuth()
@RequireModule('outcomes')
@Controller('outcomes')
export class OutcomesController {
  constructor(
    private readonly core: OutcomesService,
    private readonly reports: OutcomesReportsService
  ) {}

  // =========================================================================
  // 1. DASHBOARD OVERVIEW
  // =========================================================================

  @Get('overview')
  @ApiOperation({ summary: 'Outcome Overview Dashboard KPIs, recent attainment & master lookups' })
  @RequirePermission('outcomes.program_outcome.view')
  async getOverview(@Query() query: Record<string, any>) {
    return this.reports.getDashboardOverview(query);
  }

  // =========================================================================
  // 2. PO / PSO, COMPETENCY LEVELS & PERFORMANCE INDICATORS
  // =========================================================================

  @Get('program-outcomes')
  @ApiOperation({ summary: 'List PO / PSO with nested Competency Levels, Performance Indicators & PO-vs-PSO guide' })
  @RequirePermission('outcomes.program_outcome.view')
  async listProgramOutcomes(@Query() query: Record<string, any>) {
    return this.core.listProgramOutcomes(query);
  }

  @Get('program-outcomes/export')
  @ApiOperation({ summary: 'Export PO / PSO / Competency Levels & Performance Indicators as CSV' })
  @RequirePermission('outcomes.program_outcome.export')
  async exportProgramOutcomes(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.core.exportProgramOutcomesCsv(query, user);
  }

  @Post('program-outcomes')
  @ApiOperation({ summary: 'Add Program Outcome (PO) or Program Specific Outcome (PSO)' })
  @RequirePermission('outcomes.program_outcome.create')
  async createProgramOutcome(@Body() dto: UpsertProgramOutcomeDto) {
    return this.core.upsertProgramOutcome(dto);
  }

  @Put('program-outcomes/:id')
  @ApiOperation({ summary: 'Update PO/PSO or toggle Active/Inactive' })
  @RequirePermission('outcomes.program_outcome.update')
  async updateProgramOutcome(@Param('id') id: string, @Body() dto: UpsertProgramOutcomeDto) {
    return this.core.upsertProgramOutcome(dto, id);
  }

  @Delete('program-outcomes/:id')
  @ApiOperation({ summary: 'Delete PO/PSO' })
  @RequirePermission('outcomes.program_outcome.delete')
  async deleteProgramOutcome(@Param('id') id: string) {
    return this.core.deleteProgramOutcome(id);
  }

  @Get('competencies')
  @ApiOperation({ summary: 'List Competency Levels under PO/PSO' })
  @RequirePermission('outcomes.competency.view')
  async listCompetencies(@Query() query: Record<string, any>) {
    return this.core.listCompetencies(query);
  }

  @Post('competencies')
  @ApiOperation({ summary: 'Add Competency Level' })
  @RequirePermission('outcomes.competency.create')
  async createCompetency(@Body() dto: UpsertCompetencyDto) {
    return this.core.upsertCompetency(dto);
  }

  @Put('competencies/:id')
  @ApiOperation({ summary: 'Edit Competency Level Statement' })
  @RequirePermission('outcomes.competency.update')
  async updateCompetency(@Param('id') id: string, @Body() dto: UpsertCompetencyDto) {
    return this.core.upsertCompetency(dto, id);
  }

  @Delete('competencies/:id')
  @ApiOperation({ summary: 'Delete Competency Level' })
  @RequirePermission('outcomes.competency.delete')
  async deleteCompetency(@Param('id') id: string) {
    return this.core.deleteCompetency(id);
  }

  @Get('performance-indicators')
  @ApiOperation({ summary: 'List Performance Indicators (PI)' })
  @RequirePermission('outcomes.performance_indicator.view')
  async listPis(@Query() query: Record<string, any>) {
    return this.core.listPerformanceIndicators(query);
  }

  @Post('performance-indicators')
  @ApiOperation({ summary: 'Add Performance Indicator under Competency Level or PO' })
  @RequirePermission('outcomes.performance_indicator.create')
  async createPi(@Body() dto: UpsertPerformanceIndicatorDto) {
    return this.core.upsertPerformanceIndicator(dto);
  }

  @Put('performance-indicators/:id')
  @ApiOperation({ summary: 'Edit Performance Indicator' })
  @RequirePermission('outcomes.performance_indicator.update')
  async updatePi(@Param('id') id: string, @Body() dto: UpsertPerformanceIndicatorDto) {
    return this.core.upsertPerformanceIndicator(dto, id);
  }

  @Delete('performance-indicators/:id')
  @ApiOperation({ summary: 'Delete Performance Indicator' })
  @RequirePermission('outcomes.performance_indicator.delete')
  async deletePi(@Param('id') id: string) {
    return this.core.deletePerformanceIndicator(id);
  }

  // =========================================================================
  // 3. PEO, DEPARTMENT MISSION & PEO-MISSION CORRELATION MATRIX
  // =========================================================================

  @Get('peos')
  @ApiOperation({ summary: 'List Program Educational Objectives (PEO)' })
  @RequirePermission('outcomes.program_educational_objective.view')
  async listPeos(@Query() query: Record<string, any>) {
    return this.core.listPeos(query);
  }

  @Get('peos/export')
  @ApiOperation({ summary: 'Export Program Educational Objectives as CSV' })
  @RequirePermission('outcomes.program_educational_objective.export')
  async exportPeos(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.core.exportPeosCsv(query, user);
  }

  @Post('peos')
  @ApiOperation({ summary: 'Add Program Educational Objective (PEO)' })
  @RequirePermission('outcomes.program_educational_objective.create')
  async createPeo(@Body() dto: UpsertPeoDto) {
    return this.core.upsertPeo(dto);
  }

  @Put('peos/:id')
  @ApiOperation({ summary: 'Update PEO or toggle Active/Inactive' })
  @RequirePermission('outcomes.program_educational_objective.update')
  async updatePeo(@Param('id') id: string, @Body() dto: UpsertPeoDto) {
    return this.core.upsertPeo(dto, id);
  }

  @Delete('peos/:id')
  @ApiOperation({ summary: 'Delete PEO' })
  @RequirePermission('outcomes.program_educational_objective.delete')
  async deletePeo(@Param('id') id: string) {
    return this.core.deletePeo(id);
  }

  @Get('missions')
  @ApiOperation({ summary: 'List Department-Wise Vision & Mission Statements' })
  @RequirePermission('outcomes.department_mission.view')
  async listMissions(@Query() query: Record<string, any>) {
    return this.core.listMissions(query);
  }

  @Get('missions/export')
  @ApiOperation({ summary: 'Export Department-Wise Vision & Mission Statements as CSV' })
  @RequirePermission('outcomes.department_mission.export')
  async exportMissions(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.core.exportMissionsCsv(query, user);
  }

  @Post('missions')
  @ApiOperation({ summary: 'Add Department Vision or Mission Statement' })
  @RequirePermission('outcomes.department_mission.create')
  async createMission(@Body() dto: UpsertDepartmentMissionDto) {
    return this.core.upsertMission(dto);
  }

  @Put('missions/:id')
  @ApiOperation({ summary: 'Edit Department Mission or toggle Active/Inactive' })
  @RequirePermission('outcomes.department_mission.update')
  async updateMission(@Param('id') id: string, @Body() dto: UpsertDepartmentMissionDto) {
    return this.core.upsertMission(dto, id);
  }

  @Delete('missions/:id')
  @ApiOperation({ summary: 'Delete Department Mission' })
  @RequirePermission('outcomes.department_mission.delete')
  async deleteMission(@Param('id') id: string) {
    return this.core.deleteMission(id);
  }

  @Get('peo-mission-maps')
  @ApiOperation({ summary: 'List PEO with Department Mission Correlation Matrix & Justifications' })
  @RequirePermission('outcomes.peo_mission_map.view')
  async listPeoMissionMaps(@Query() query: Record<string, any>) {
    return this.core.listPeoMissionMaps(query);
  }

  @Get('peo-mission-maps/export')
  @ApiOperation({ summary: 'Export PEO and Mission Mapping Matrix as CSV' })
  @RequirePermission('outcomes.peo_mission_map.export')
  async exportPeoMissionMaps(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.core.exportPeoMissionMapsCsv(query, user);
  }

  @Post('peo-mission-maps')
  @ApiOperation({ summary: 'Establish Correlation & Justification between PEO and Department Mission' })
  @RequirePermission('outcomes.peo_mission_map.create')
  async upsertPeoMissionMap(@Body() dto: UpsertPeoMissionMapDto) {
    return this.core.upsertPeoMissionMap(dto);
  }

  @Delete('peo-mission-maps/:peoId/:missionId')
  @ApiOperation({ summary: 'Delete PEO-Mission Correlation Mapping' })
  @RequirePermission('outcomes.peo_mission_map.delete')
  async deletePeoMissionMap(@Param('peoId') peoId: string, @Param('missionId') missionId: string) {
    return this.core.deletePeoMissionMap(peoId, missionId);
  }

  // =========================================================================
  // 4. COURSE OUTCOMES, CO-PO MAPPINGS (WITH DESIRED & JUSTIFICATION) & UNIT-CO
  // =========================================================================

  @Get('course-outcomes')
  @ApiOperation({ summary: 'List Course Outcomes (CO)' })
  @RequirePermission('outcomes.course_outcome.view')
  async listCourseOutcomes(@Query() query: Record<string, any>) {
    return this.core.listCourseOutcomes(query);
  }

  @Post('course-outcomes')
  @ApiOperation({ summary: 'Add Course Outcome' })
  @RequirePermission('outcomes.course_outcome.create')
  async createCourseOutcome(@Body() dto: UpsertObeCourseOutcomeDto) {
    return this.core.upsertCourseOutcome(dto);
  }

  @Put('course-outcomes/:id')
  @ApiOperation({ summary: 'Update Course Outcome' })
  @RequirePermission('outcomes.course_outcome.update')
  async updateCourseOutcome(@Param('id') id: string, @Body() dto: UpsertObeCourseOutcomeDto) {
    return this.core.upsertCourseOutcome(dto, id);
  }

  @Delete('course-outcomes/:id')
  @ApiOperation({ summary: 'Delete Course Outcome' })
  @RequirePermission('outcomes.course_outcome.delete')
  async deleteCourseOutcome(@Param('id') id: string) {
    return this.core.deleteCourseOutcome(id);
  }

  @Get('co-po-maps')
  @ApiOperation({ summary: 'List CO-PO Mappings with Desired Strength & Justification' })
  @RequirePermission('outcomes.co_po_map.view')
  async listCoPoMaps(@Query() query: Record<string, any>) {
    return this.core.listCoPoMaps(query);
  }

  @Post('co-po-maps')
  @ApiOperation({ summary: 'Upsert CO-PO Mapping Strength, Desired Strength & Justification' })
  @RequirePermission('outcomes.co_po_map.create')
  async upsertCoPoMap(@Body() dto: UpsertObeCoPoMapDto) {
    return this.core.upsertCoPoMap(dto);
  }

  @Delete('co-po-maps/:coId/:poId')
  @ApiOperation({ summary: 'Delete CO-PO Mapping' })
  @RequirePermission('outcomes.co_po_map.delete')
  async deleteCoPoMap(@Param('coId') coId: string, @Param('poId') poId: string) {
    return this.core.deleteCoPoMap(coId, poId);
  }

  @Get('unit-co-maps')
  @ApiOperation({ summary: 'List Syllabus Unit to Course Outcome Mappings' })
  @RequirePermission('outcomes.unit_co_map.view')
  async listUnitCoMaps(@Query() query: Record<string, any>) {
    return this.core.listUnitCoMaps(query);
  }

  @Post('unit-co-maps')
  @ApiOperation({ summary: 'Map Syllabus Unit to Course Outcome' })
  @RequirePermission('outcomes.unit_co_map.create')
  async createUnitCoMap(@Body() dto: UpsertUnitCoMapDto) {
    return this.core.upsertUnitCoMap(dto);
  }

  @Delete('unit-co-maps/:unitId/:coId')
  @ApiOperation({ summary: 'Delete Unit-CO Mapping' })
  @RequirePermission('outcomes.unit_co_map.delete')
  async deleteUnitCoMap(@Param('unitId') unitId: string, @Param('coId') coId: string) {
    return this.core.deleteUnitCoMap(unitId, coId);
  }

  // =========================================================================
  // 5. SETTINGS: ATTAINMENT RANGE, DESIRED RANGE, EXAM & DIRECT/INDIRECT WEIGHTAGE
  // =========================================================================

  @Get('settings')
  @ApiOperation({ summary: 'List Attainment Ranges, Desired Ranges, Exam Weightages & Direct/Indirect Weightages' })
  @RequirePermission('outcomes.obe_setting.view')
  async listSettings(@Query() query: Record<string, any>) {
    return this.core.listObeSettings(query);
  }

  @Get('settings/export')
  @ApiOperation({ summary: 'Export OBE Attainment Range & Weightage Settings as CSV' })
  @RequirePermission('outcomes.obe_setting.export')
  async exportSettings(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.core.exportSettingsCsv(query, user);
  }

  @Post('settings')
  @ApiOperation({ summary: 'Add or Upsert Attainment Range, Desired Range, Exam Weightage or Direct/Indirect Weightage' })
  @RequirePermission('outcomes.settings.configure')
  async upsertSetting(@Body() dto: UpsertObeSettingDto) {
    return this.core.upsertObeSetting(dto);
  }

  @Put('settings/:id')
  @ApiOperation({ summary: 'Edit OBE Setting by ID' })
  @RequirePermission('outcomes.settings.configure')
  async updateSetting(@Param('id') id: string, @Body() dto: UpsertObeSettingDto) {
    return this.core.upsertObeSetting(dto, id);
  }

  @Post('attainment-rules')
  @ApiOperation({ summary: 'Add or Update Programme Attainment Rule Level Threshold' })
  @RequirePermission('outcomes.attainment_rule.create')
  async createAttainmentRule(@Body() dto: UpsertAttainmentRuleDto) {
    return this.core.upsertAttainmentRule(dto);
  }

  @Put('attainment-rules/:id')
  @ApiOperation({ summary: 'Update Attainment Rule' })
  @RequirePermission('outcomes.attainment_rule.update')
  async updateAttainmentRule(@Param('id') id: string, @Body() dto: UpsertAttainmentRuleDto) {
    return this.core.upsertAttainmentRule(dto, id);
  }

  @Delete('attainment-rules/:id')
  @ApiOperation({ summary: 'Delete Attainment Rule' })
  @RequirePermission('outcomes.attainment_rule.delete')
  async deleteAttainmentRule(@Param('id') id: string) {
    return this.core.deleteAttainmentRule(id);
  }

  // =========================================================================
  // 6. OUTCOME ATTAINMENT COMPUTATION & RESULTS (BUSINESS RULES 1, 2 & 3)
  // =========================================================================

  @Get('attainment')
  @ApiOperation({ summary: 'List Computed Direct, Indirect & Final CO / PO / PSO Attainment Results' })
  @RequirePermission('outcomes.attainment_result.view')
  async listAttainment(@Query() query: Record<string, any>) {
    return this.core.listAttainmentResults(query);
  }

  @Post('attainment/compute')
  @ApiOperation({
    summary:
      'Compute CO (Direct + Indirect weighted by programme/year range bands) & PO/PSO (weighted by CO-PO strength) Attainment',
  })
  @RequirePermission('outcomes.attainment_result.create')
  async computeAttainment(@Body() dto: ComputeAttainmentDto) {
    return this.core.computeAttainment(dto);
  }

  // =========================================================================
  // 7. REPORTS SECTION (NEW VERSION — 13 REPORTS), CSV IMPORTS & PDF PRINT
  // =========================================================================

  @Get('reports/:reportKey/export')
  @ApiOperation({ summary: 'Export OBE Report matching on-screen filters as CSV' })
  @RequirePermission('outcomes.attainment_result.export')
  async exportReport(
    @Param('reportKey') reportKey: string,
    @Query() query: Record<string, any>,
    @CurrentUser() user: any
  ) {
    return this.reports.exportReportCsv(reportKey, query, user);
  }

  @Get('reports/:reportKey')
  @ApiOperation({ summary: 'Run OBE Report from the 13 New-Version OBE Reports Suite' })
  @RequirePermission('outcomes.attainment_result.view')
  async getReport(@Param('reportKey') reportKey: string, @Query() query: Record<string, any>) {
    return this.reports.getReportSuite(reportKey, query);
  }

  @Get('imports/:entity/template')
  @ApiOperation({ summary: 'Download CSV Import Template (program_outcomes, peos, missions, competencies_pis, co_po_maps, peo_mission_maps)' })
  @RequirePermission('outcomes.program_outcome.view')
  async downloadImportTemplate(@Param('entity') entity: string, @Res({ passthrough: true }) res: Response) {
    const csv = this.core.getImportTemplate(entity);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="outcomes_${entity}_template.csv"`);
    return csv;
  }

  @Post('imports/:entity')
  @ApiOperation({ summary: 'Import OBE CSV with validation error reporting' })
  @RequirePermission('outcomes.program_outcome.create')
  async importCsv(@Param('entity') entity: string, @Body() dto: OutcomesImportCsvDto, @CurrentUser() user: any) {
    return this.core.importEntityCsv(entity, dto, user);
  }

  @Get('import-jobs/:id/errors')
  @ApiOperation({ summary: 'Download CSV Validation Errors for an Outcomes Import Job' })
  @RequirePermission('outcomes.program_outcome.view')
  async downloadImportErrors(@Param('id') id: string, @Res({ passthrough: true }) res: Response) {
    const csv = await this.core.getImportJobErrorCsv(id);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="outcomes_import_errors_${id}.csv"`);
    return csv;
  }

  @Post('templates')
  @ApiOperation({ summary: 'Configure Editable OBE Report Header, Body & Footer document_template' })
  @RequirePermission('outcomes.settings.configure')
  async upsertTemplate(@Body() dto: UpsertOutcomesTemplateDto, @CurrentUser() user: any) {
    return this.reports.upsertTemplate(dto, user);
  }

  @Post('print')
  @ApiOperation({ summary: 'Render PO/PSO/CL/PI, PEO, Mission, OBE Settings or Attainment Report to PDF' })
  @RequirePermission('outcomes.program_outcome.export')
  async printDossier(@Body() dto: OutcomesPrintDto, @CurrentUser() user: any) {
    return this.reports.printDossier(dto, user);
  }
}
