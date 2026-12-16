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
import { HelpDeskCoreService } from './help-desk-core.service.js';
import { HelpDeskOperationsService } from './help-desk-operations.service.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { RequirePermission } from '../common/decorators/require-permission.decorator.js';
import { RequireModule } from '../common/decorators/require-module.decorator.js';
import {
  CreateSupportTicketDto,
  UpdateSupportTicketDto,
  ImportSupportTicketsDto,
  CreateModuleTrainingSessionDto,
  UpdateModuleTrainingSessionDto,
  ImportModuleTrainingsDto,
  UpsertHelpdeskCoordinatorDto,
  ImportCoordinatorsDto,
  CreateReferralDto,
  UpdateReferralDto,
  ImportReferralsDto,
  UpdateLibraryScanOutSettingDto,
  UpdateModuleOnboardingDto,
  UpdateHelpDeskTemplateDto,
  PrintHelpDeskPdfDto,
} from './dto/help-desk.dto.js';

@ApiTags('Help Desk')
@ApiBearerAuth()
@RequireModule('help_desk')
@Controller('help-desk')
export class HelpDeskController {
  constructor(
    private coreService: HelpDeskCoreService,
    private opsService: HelpDeskOperationsService
  ) {}

  // =========================================================================
  // 1. DASHBOARD & RECENT UPDATES (Admin Dashboard + Faculty App)
  // =========================================================================

  @Get('dashboard')
  @ApiOperation({ summary: 'Help Desk Module Overview & Dashboard KPIs across tickets, trainings, coordinators & referrals' })
  @RequirePermission('help_desk.support_ticket.view')
  async getDashboardOverview(@CurrentUser() user: any) {
    return this.coreService.getDashboardOverview(user);
  }

  @Get('recent-updates')
  @ApiOperation({ summary: 'Filter Recent Updates across support tickets and training demos (Faculty App & Dashboard)' })
  @RequirePermission('help_desk.support_ticket.view')
  async getRecentUpdates(
    @Query('category') category?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('limit') limit?: string
  ) {
    return this.coreService.getRecentUpdates({
      category,
      status,
      search,
      limit: limit ? Number(limit) : undefined,
    });
  }

  // =========================================================================
  // 2. SERVICE REQUESTS (QUERY) & QUERY LOGBOOK (support_ticket)
  // =========================================================================

  @Get('tickets/import/template')
  @ApiOperation({ summary: 'Download CSV import template for service request tickets' })
  @RequirePermission('help_desk.support_ticket.view')
  async getTicketImportTemplate(@Res() res: Response) {
    const csv = this.coreService.getTicketImportTemplate();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="help_desk_tickets_template.csv"');
    res.send(csv);
  }

  @Post('tickets/import')
  @ApiOperation({ summary: 'Import service request tickets (enforces coordinator rule per row)' })
  @RequirePermission('help_desk.support_ticket.create')
  async importTickets(@Body() dto: ImportSupportTicketsDto, @CurrentUser() user: any) {
    return this.coreService.importTickets(dto, user);
  }

  @Get('tickets/export')
  @ApiOperation({ summary: 'Export filtered service requests / query logbook as CSV' })
  @RequirePermission('help_desk.support_ticket.export')
  async exportTickets(
    @Query('search') search?: string,
    @Query('module') moduleCode?: string,
    @Query('kind') kind?: string,
    @Query('status') status?: string,
    @Query('coordinator_id') coordinator_id?: string,
    @Query('scope') scope?: string,
    @CurrentUser() user?: any
  ) {
    return this.coreService.exportTickets(
      { search, module: moduleCode, kind, status, coordinator_id, scope },
      user
    );
  }

  @Get('tickets')
  @ApiOperation({ summary: 'List and filter service requests (all, my_raised, or my_coordinated)' })
  @RequirePermission('help_desk.support_ticket.view')
  async listTickets(
    @Query('search') search?: string,
    @Query('module') moduleCode?: string,
    @Query('kind') kind?: string,
    @Query('status') status?: string,
    @Query('coordinator_id') coordinator_id?: string,
    @Query('scope') scope?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortDir') sortDir?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @CurrentUser() user?: any
  ) {
    return this.coreService.listTickets(
      {
        search,
        module: moduleCode,
        kind,
        status,
        coordinator_id,
        scope,
        sortBy,
        sortDir,
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined,
      },
      user
    );
  }

  @Get('logbook')
  @ApiOperation({ summary: 'Service Request Logbook (Query Logbook): View Service Requests & Raised Tickets' })
  @RequirePermission('help_desk.support_ticket.view')
  async getLogbook(
    @Query('search') search?: string,
    @Query('module') moduleCode?: string,
    @Query('kind') kind?: string,
    @Query('status') status?: string,
    @Query('scope') scope?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortDir') sortDir?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @CurrentUser() user?: any
  ) {
    return this.coreService.listTickets(
      {
        search,
        module: moduleCode,
        kind,
        status,
        scope,
        sortBy: sortBy || 'created_at',
        sortDir: sortDir || 'desc',
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined,
      },
      user
    );
  }

  @Get('tickets/:id')
  @ApiOperation({ summary: 'View Service Request / Ticket Details' })
  @RequirePermission('help_desk.support_ticket.view')
  async getTicket(@Param('id') id: string) {
    return this.coreService.getTicket(id);
  }

  @Post('tickets')
  @ApiOperation({ summary: 'Add Service Request / Raise Ticket (restricted to assigned module co-ordinators)' })
  @RequirePermission('help_desk.support_ticket.create')
  async createTicket(@Body() dto: CreateSupportTicketDto, @CurrentUser() user: any) {
    return this.coreService.createTicket(dto, user);
  }

  @Put('tickets/:id')
  @ApiOperation({ summary: 'Update Service Request details or status' })
  @RequirePermission('help_desk.support_ticket.update')
  async updateTicket(@Param('id') id: string, @Body() dto: UpdateSupportTicketDto) {
    return this.coreService.updateTicket(id, dto);
  }

  @Delete('tickets/:id')
  @ApiOperation({ summary: 'Delete Service Request' })
  @RequirePermission('help_desk.support_ticket.delete')
  async deleteTicket(@Param('id') id: string) {
    return this.coreService.deleteTicket(id);
  }

  // =========================================================================
  // 3. MODULE TRAINING & PRODUCT DEMOS (module_training_session)
  // =========================================================================

  @Get('trainings/import/template')
  @ApiOperation({ summary: 'Download CSV import template for module training sessions' })
  @RequirePermission('help_desk.module_training_session.view')
  async getTrainingImportTemplate(@Res() res: Response) {
    const csv = this.opsService.getTrainingImportTemplate();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="module_trainings_template.csv"');
    res.send(csv);
  }

  @Post('trainings/import')
  @ApiOperation({ summary: 'Import module training bookings from CSV' })
  @RequirePermission('help_desk.module_training_session.create')
  async importTrainings(@Body() dto: ImportModuleTrainingsDto, @CurrentUser() user: any) {
    return this.opsService.importTrainings(dto, user);
  }

  @Get('trainings/export')
  @ApiOperation({ summary: 'Export filtered module training sessions as CSV' })
  @RequirePermission('help_desk.module_training_session.export')
  async exportTrainings(
    @Query('search') search?: string,
    @Query('module_code') module_code?: string,
    @Query('mode') mode?: string,
    @Query('status') status?: string,
    @CurrentUser() user?: any
  ) {
    return this.opsService.exportTrainings({ search, module_code, mode, status }, user);
  }

  @Get('trainings')
  @ApiOperation({ summary: 'List and filter Module Training & Demo sessions' })
  @RequirePermission('help_desk.module_training_session.view')
  async listTrainings(
    @Query('search') search?: string,
    @Query('module_code') module_code?: string,
    @Query('mode') mode?: string,
    @Query('status') status?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortDir') sortDir?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string
  ) {
    return this.opsService.listTrainings({
      search,
      module_code,
      mode,
      status,
      sortBy,
      sortDir,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('trainings/:id')
  @ApiOperation({ summary: 'View Module Training / Demo Details' })
  @RequirePermission('help_desk.module_training_session.view')
  async getTraining(@Param('id') id: string) {
    return this.opsService.getTraining(id);
  }

  @Post('trainings')
  @ApiOperation({ summary: 'Schedule Training / Add Demo' })
  @RequirePermission('help_desk.module_training_session.create')
  async scheduleTraining(@Body() dto: CreateModuleTrainingSessionDto, @CurrentUser() user: any) {
    return this.opsService.scheduleTraining(dto, user);
  }

  @Put('trainings/:id')
  @ApiOperation({ summary: 'Update Training / Reschedule or Mark Done' })
  @RequirePermission('help_desk.module_training_session.update')
  async updateTraining(@Param('id') id: string, @Body() dto: UpdateModuleTrainingSessionDto) {
    return this.opsService.updateTraining(id, dto);
  }

  @Post('trainings/:id/cancel')
  @ApiOperation({ summary: 'Cancel Demo / Module Training Session' })
  @RequirePermission('help_desk.module_training_session.update')
  async cancelTraining(@Param('id') id: string) {
    return this.opsService.cancelTraining(id);
  }

  @Delete('trainings/:id')
  @ApiOperation({ summary: 'Delete Module Training Session' })
  @RequirePermission('help_desk.module_training_session.delete')
  async deleteTraining(@Param('id') id: string) {
    return this.opsService.deleteTraining(id);
  }

  // =========================================================================
  // 4. CO-ORDINATORS (helpdesk_coordinator)
  // =========================================================================

  @Get('coordinators/options')
  @ApiOperation({ summary: 'List active employees, users & module catalog for co-ordinator assignment' })
  @RequirePermission('help_desk.helpdesk_coordinator.view')
  async getCoordinatorOptions() {
    return this.coreService.getCoordinatorOptions();
  }

  @Get('coordinators/import/template')
  @ApiOperation({ summary: 'Download CSV import template for Help Desk co-ordinators' })
  @RequirePermission('help_desk.helpdesk_coordinator.view')
  async getCoordinatorImportTemplate(@Res() res: Response) {
    const csv = this.coreService.getCoordinatorImportTemplate();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="help_desk_coordinators_template.csv"');
    res.send(csv);
  }

  @Post('coordinators/import')
  @ApiOperation({ summary: 'Import Help Desk co-ordinators from CSV' })
  @RequirePermission('help_desk.helpdesk_coordinator.create')
  async importCoordinators(@Body() dto: ImportCoordinatorsDto, @CurrentUser() user: any) {
    return this.coreService.importCoordinators(dto, user);
  }

  @Get('coordinators/export')
  @ApiOperation({ summary: 'Export filtered Help Desk co-ordinators as CSV' })
  @RequirePermission('help_desk.helpdesk_coordinator.export')
  async exportCoordinators(
    @Query('search') search?: string,
    @Query('module') moduleCode?: string,
    @CurrentUser() user?: any
  ) {
    return this.coreService.exportCoordinators({ search, module: moduleCode }, user);
  }

  @Get('coordinators')
  @ApiOperation({ summary: 'List Help Desk co-ordinators and their assigned modules' })
  @RequirePermission('help_desk.helpdesk_coordinator.view')
  async listCoordinators(
    @Query('search') search?: string,
    @Query('module') moduleCode?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string
  ) {
    return this.coreService.listCoordinators({
      search,
      module: moduleCode,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('coordinators/:employeeId')
  @ApiOperation({ summary: 'Get Help Desk co-ordinator details by employeeId' })
  @RequirePermission('help_desk.helpdesk_coordinator.view')
  async getCoordinator(@Param('employeeId') employeeId: string) {
    return this.coreService.getCoordinator(employeeId);
  }

  @Post('coordinators')
  @ApiOperation({ summary: 'Add or update a Help Desk module co-ordinator' })
  @RequirePermission('help_desk.helpdesk_coordinator.create')
  async createCoordinator(@Body() dto: UpsertHelpdeskCoordinatorDto) {
    return this.coreService.upsertCoordinator(dto);
  }

  @Put('coordinators/:employeeId')
  @ApiOperation({ summary: 'Update assigned modules for a Help Desk co-ordinator' })
  @RequirePermission('help_desk.helpdesk_coordinator.update')
  async updateCoordinator(
    @Param('employeeId') employeeId: string,
    @Body() body: { modules: string[] }
  ) {
    return this.coreService.upsertCoordinator({
      employee_id: employeeId,
      modules: body.modules,
    });
  }

  @Delete('coordinators/:employeeId')
  @ApiOperation({ summary: 'Delete / Remove Help Desk co-ordinator' })
  @RequirePermission('help_desk.helpdesk_coordinator.delete')
  async deleteCoordinator(@Param('employeeId') employeeId: string) {
    return this.coreService.deleteCoordinator(employeeId);
  }

  // =========================================================================
  // 5. EARN REWARDS & INSTITUTE REFERRALS (referral)
  // =========================================================================

  @Get('referrals/import/template')
  @ApiOperation({ summary: 'Download CSV import template for institute referrals' })
  @RequirePermission('help_desk.referral.view')
  async getReferralImportTemplate(@Res() res: Response) {
    const csv = this.opsService.getReferralImportTemplate();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="help_desk_referrals_template.csv"');
    res.send(csv);
  }

  @Post('referrals/import')
  @ApiOperation({ summary: 'Import institute referrals from CSV' })
  @RequirePermission('help_desk.referral.create')
  async importReferrals(@Body() dto: ImportReferralsDto, @CurrentUser() user: any) {
    return this.opsService.importReferrals(dto, user);
  }

  @Get('referrals/export')
  @ApiOperation({ summary: 'Export filtered institute referrals as CSV' })
  @RequirePermission('help_desk.referral.export')
  async exportReferrals(
    @Query('search') search?: string,
    @Query('status') status?: string,
    @CurrentUser() user?: any
  ) {
    return this.opsService.exportReferrals({ search, status }, user);
  }

  @Get('referrals')
  @ApiOperation({ summary: 'Earn Rewards: list institute referrals & reward points summary' })
  @RequirePermission('help_desk.referral.view')
  async listReferrals(
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortDir') sortDir?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string
  ) {
    return this.opsService.listReferrals({
      search,
      status,
      sortBy,
      sortDir,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('referrals/:id')
  @ApiOperation({ summary: 'Get institute referral details' })
  @RequirePermission('help_desk.referral.view')
  async getReferral(@Param('id') id: string) {
    return this.opsService.getReferral(id);
  }

  @Post('referrals')
  @ApiOperation({ summary: 'Educate Others and Earn Rewards: submit new institute referral' })
  @RequirePermission('help_desk.referral.create')
  async createReferral(@Body() dto: CreateReferralDto, @CurrentUser() user: any) {
    return this.opsService.createReferral(dto, user);
  }

  @Put('referrals/:id')
  @ApiOperation({ summary: 'Edit Institute reference Details' })
  @RequirePermission('help_desk.referral.update')
  async updateReferral(@Param('id') id: string, @Body() dto: UpdateReferralDto) {
    return this.opsService.updateReferral(id, dto);
  }

  @Delete('referrals/:id')
  @ApiOperation({ summary: 'Delete institute referral' })
  @RequirePermission('help_desk.referral.delete')
  async deleteReferral(@Param('id') id: string) {
    return this.opsService.deleteReferral(id);
  }

  // =========================================================================
  // 6. SETTINGS, ONBOARDING, CERTIFICATION, IMPORT ERRORS & PRINT PDF
  // =========================================================================

  @Get('settings/library-scan-out')
  @ApiOperation({ summary: 'Get Library Module Automatic Scan-Out Time Configuration' })
  @RequirePermission('help_desk.support_ticket.view')
  async getLibraryScanOutSetting() {
    return this.opsService.getLibraryScanOutSetting();
  }

  @Put('settings/library-scan-out')
  @ApiOperation({ summary: 'Update Library Module Automatic Scan-Out Time Configuration' })
  @RequirePermission('help_desk.settings.configure')
  async updateLibraryScanOutSetting(
    @Body() dto: UpdateLibraryScanOutSettingDto,
    @CurrentUser() user: any
  ) {
    return this.opsService.updateLibraryScanOutSetting(dto, user);
  }

  @Get('onboarding')
  @ApiOperation({ summary: 'Onboarding readiness matrix across enabled modules, coordinators, trainings & tickets' })
  @RequirePermission('help_desk.support_ticket.view')
  async getOnboardingMatrix() {
    return this.opsService.getOnboardingMatrix();
  }

  @Put('onboarding/:moduleCode')
  @ApiOperation({ summary: 'Update onboarding stage & checklist notes for a module' })
  @RequirePermission('help_desk.settings.configure')
  async updateModuleOnboarding(
    @Param('moduleCode') moduleCode: string,
    @Body() dto: UpdateModuleOnboardingDto,
    @CurrentUser() user: any
  ) {
    return this.opsService.updateModuleOnboarding(moduleCode, dto, user);
  }

  @Get('certifications')
  @ApiOperation({ summary: 'Certification register for staff & coordinators who completed module trainings' })
  @RequirePermission('help_desk.module_training_session.view')
  async getCertifications(
    @Query('search') search?: string,
    @Query('module_code') module_code?: string
  ) {
    return this.opsService.getCertifications({ search, module_code });
  }

  @Get('templates')
  @ApiOperation({ summary: 'List editable Help Desk logbook and training certificate document_templates' })
  @RequirePermission('help_desk.support_ticket.view')
  async listTemplates() {
    return this.opsService.listTemplates();
  }

  @Put('templates/:id')
  @ApiOperation({ summary: 'Edit Help Desk print or certificate document_template' })
  @RequirePermission('help_desk.settings.configure')
  async updateTemplate(@Param('id') id: string, @Body() dto: UpdateHelpDeskTemplateDto) {
    return this.opsService.updateTemplate(id, dto);
  }

  @Post('print')
  @ApiOperation({ summary: 'Render Service Request Logbook, Single Ticket, Training Schedule or Certificate PDF' })
  @RequirePermission('help_desk.support_ticket.view')
  async renderPdfPrintJob(@Body() dto: PrintHelpDeskPdfDto, @CurrentUser() user: any) {
    return this.opsService.renderPdfPrintJob(dto, user);
  }

  @Get('imports/:jobId/errors')
  @ApiOperation({ summary: 'Download CSV validation error file for a Help Desk import_job' })
  @RequirePermission('help_desk.support_ticket.view')
  async getImportErrorsCsv(@Param('jobId') jobId: string, @Res() res: Response) {
    const csv = await this.coreService.getImportErrorsCsv(jobId);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="help_desk_import_${jobId}_errors.csv"`);
    res.send(csv);
  }
}
