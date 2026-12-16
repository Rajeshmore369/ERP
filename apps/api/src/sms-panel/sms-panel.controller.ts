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
import { SmsPanelCoreService } from './sms-panel-core.service.js';
import { SmsPanelOperationsService } from './sms-panel-operations.service.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { RequirePermission } from '../common/decorators/require-permission.decorator.js';
import { RequireModule } from '../common/decorators/require-module.decorator.js';
import { Public } from '../common/decorators/public-route.decorator.js';
import {
  CreateSmsSenderIdDto,
  UpdateSmsSenderIdDto,
  ImportSmsSendersDto,
  CreateMessageTemplateDto,
  UpdateMessageTemplateDto,
  ImportMessageTemplatesDto,
  RegisterSmsUserDto,
  SendPanelMessageDto,
  UpdateSmsPanelSettingsDto,
  TwilioStatusCallbackDto,
  ResendWebhookDto,
  UpdateSmsPrintTemplateDto,
  PrintSmsReportPdfDto,
} from './dto/sms-panel.dto.js';

@ApiTags('SMS, Email and WhatsApp')
@ApiBearerAuth()
@RequireModule('sms_panel')
@Controller('sms-panel')
export class SmsPanelController {
  constructor(
    private coreService: SmsPanelCoreService,
    private opsService: SmsPanelOperationsService
  ) {}

  // =========================================================================
  // 1. SMS DASHBOARD
  // =========================================================================

  @Get('dashboard')
  @ApiOperation({ summary: 'SMS, Email and WhatsApp Dashboard Overview & delivery KPIs' })
  @RequirePermission('sms_panel.sms_sender_id.view')
  async getDashboardOverview() {
    return this.coreService.getDashboardOverview();
  }

  // =========================================================================
  // 2. USER REGISTRATION (access_grant)
  // =========================================================================

  @Get('users/options')
  @ApiOperation({ summary: 'List active staff users, roles, departments & sections for User Registration & Send SMS' })
  @RequirePermission('sms_panel.sms_sender_id.view')
  async getRegistrationOptions() {
    return this.opsService.getRegistrationOptions();
  }

  @Get('users')
  @ApiOperation({ summary: 'List users and roles registered to dispatch SMS, Email and WhatsApp' })
  @RequirePermission('sms_panel.sms_sender_id.view')
  async listRegisteredUsers(@Query('search') search?: string) {
    return this.opsService.listRegisteredUsers(search);
  }

  @Post('users')
  @ApiOperation({ summary: 'User Registration: Add User or Role to SMS Panel dispatch grants' })
  @RequirePermission('sms_panel.settings.configure')
  async registerUser(@Body() dto: RegisterSmsUserDto, @CurrentUser() user: any) {
    return this.opsService.registerUser(dto, user?.userId);
  }

  @Delete('users/:id')
  @ApiOperation({ summary: 'Revoke SMS Panel User Registration grant' })
  @RequirePermission('sms_panel.settings.configure')
  async deleteRegisteredUser(@Param('id') id: string) {
    return this.opsService.deleteRegisteredUser(id);
  }

  // =========================================================================
  // 3. SENDER IDs (sms_sender_id — India TRAI DLT Headers)
  // =========================================================================

  @Get('senders/import/template')
  @ApiOperation({ summary: 'Download CSV import template for DLT Sender IDs' })
  @RequirePermission('sms_panel.sms_sender_id.view')
  async getSenderImportTemplate(@Res() res: Response) {
    const csv = this.coreService.getSenderImportTemplate();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="sms_sender_ids_template.csv"');
    res.send(csv);
  }

  @Post('senders/import')
  @ApiOperation({ summary: 'Import DLT Sender IDs from CSV' })
  @RequirePermission('sms_panel.sms_sender_id.create')
  async importSenders(@Body() dto: ImportSmsSendersDto, @CurrentUser() user: any) {
    return this.coreService.importSenders(dto, user);
  }

  @Get('senders/export')
  @ApiOperation({ summary: 'Export filtered DLT Sender IDs as CSV' })
  @RequirePermission('sms_panel.sms_sender_id.export')
  async exportSenders(
    @Query('search') search?: string,
    @Query('status') status?: string,
    @CurrentUser() user?: any
  ) {
    return this.coreService.exportSenders({ search, status }, user);
  }

  @Get('senders')
  @ApiOperation({ summary: 'List registered DLT Sender IDs' })
  @RequirePermission('sms_panel.sms_sender_id.view')
  async listSenders(
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortDir') sortDir?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string
  ) {
    return this.coreService.listSenders({
      search,
      status,
      sortBy,
      sortDir,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('senders/:id')
  @ApiOperation({ summary: 'Get DLT Sender ID details' })
  @RequirePermission('sms_panel.sms_sender_id.view')
  async getSender(@Param('id') id: string) {
    return this.coreService.getSender(id);
  }

  @Post('senders')
  @ApiOperation({ summary: 'Register a new DLT Sender ID header' })
  @RequirePermission('sms_panel.sms_sender_id.create')
  async createSender(@Body() dto: CreateSmsSenderIdDto) {
    return this.coreService.createSender(dto);
  }

  @Put('senders/:id')
  @ApiOperation({ summary: 'Update DLT Sender ID or approval status' })
  @RequirePermission('sms_panel.sms_sender_id.update')
  async updateSender(@Param('id') id: string, @Body() dto: UpdateSmsSenderIdDto) {
    return this.coreService.updateSender(id, dto);
  }

  @Delete('senders/:id')
  @ApiOperation({ summary: 'Delete DLT Sender ID' })
  @RequirePermission('sms_panel.sms_sender_id.delete')
  async deleteSender(@Param('id') id: string) {
    return this.coreService.deleteSender(id);
  }

  // =========================================================================
  // 4. SMS, EMAIL & WHATSAPP TEMPLATES (message_template)
  // =========================================================================

  @Get('templates/import/template')
  @ApiOperation({ summary: 'Download CSV import template for DLT SMS/Email/WhatsApp templates' })
  @RequirePermission('sms_panel.sms_sender_id.view')
  async getTemplateImportTemplate(@Res() res: Response) {
    const csv = this.coreService.getTemplateImportTemplate();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="sms_templates_template.csv"');
    res.send(csv);
  }

  @Post('templates/import')
  @ApiOperation({ summary: 'Import SMS, Email & WhatsApp templates from CSV' })
  @RequirePermission('sms_panel.settings.configure')
  async importTemplates(@Body() dto: ImportMessageTemplatesDto, @CurrentUser() user: any) {
    return this.coreService.importTemplates(dto, user);
  }

  @Get('templates/export')
  @ApiOperation({ summary: 'Export filtered SMS, Email & WhatsApp templates as CSV' })
  @RequirePermission('sms_panel.sms_sender_id.export')
  async exportTemplates(
    @Query('search') search?: string,
    @Query('channel') channel?: string,
    @Query('is_approved') is_approved?: string,
    @CurrentUser() user?: any
  ) {
    return this.coreService.exportTemplates({ search, channel, is_approved }, user);
  }

  @Get('templates')
  @ApiOperation({ summary: 'List SMS, Email and WhatsApp message templates' })
  @RequirePermission('sms_panel.sms_sender_id.view')
  async listTemplates(
    @Query('search') search?: string,
    @Query('channel') channel?: string,
    @Query('is_approved') is_approved?: string,
    @Query('sender_id') sender_id?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string
  ) {
    return this.coreService.listTemplates({
      search,
      channel,
      is_approved,
      sender_id,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('templates/:id')
  @ApiOperation({ summary: 'Get SMS/Email/WhatsApp template details' })
  @RequirePermission('sms_panel.sms_sender_id.view')
  async getTemplate(@Param('id') id: string) {
    return this.coreService.getTemplate(id);
  }

  @Post('templates')
  @ApiOperation({ summary: 'Add SMS Template (Twilio / Other SMS Service Provider), Email or WhatsApp template' })
  @RequirePermission('sms_panel.settings.configure')
  async createTemplate(@Body() dto: CreateMessageTemplateDto) {
    return this.coreService.createTemplate(dto);
  }

  @Put('templates/:id')
  @ApiOperation({ summary: 'Edit SMS Template (Twilio / Other SMS Service Provider), Email or WhatsApp template' })
  @RequirePermission('sms_panel.settings.configure')
  async updateTemplate(@Param('id') id: string, @Body() dto: UpdateMessageTemplateDto) {
    return this.coreService.updateTemplate(id, dto);
  }

  @Delete('templates/:id')
  @ApiOperation({ summary: 'Delete SMS Template (Twilio / Other SMS Service Provider)' })
  @RequirePermission('sms_panel.settings.configure')
  async deleteTemplate(@Param('id') id: string) {
    return this.coreService.deleteTemplate(id);
  }

  // =========================================================================
  // 5. SEND SMS, EMAIL & WHATSAPP + TWILIO / RESEND WEBHOOKS
  // =========================================================================

  @Post('send')
  @ApiOperation({ summary: 'Send SMS (Twilio + DLT), Email (Resend) or WhatsApp messages and write message rows' })
  @RequirePermission('sms_panel.sms_sender_id.view')
  async sendMessages(@Body() dto: SendPanelMessageDto, @CurrentUser() user: any) {
    return this.opsService.sendMessages(dto, user);
  }

  @Public()
  @Post('webhooks/twilio-status')
  @ApiOperation({ summary: 'Twilio SMS Status Callback: idempotently updates delivered_at and error on message' })
  async handleTwilioStatusCallback(@Body() dto: TwilioStatusCallbackDto) {
    return this.opsService.handleTwilioStatusCallback(dto);
  }

  @Public()
  @Post('webhooks/resend')
  @ApiOperation({ summary: 'Resend Email Webhook: idempotently updates delivered_at and bounce error on message' })
  async handleResendWebhook(@Body() dto: ResendWebhookDto) {
    return this.opsService.handleResendWebhook(dto);
  }

  // =========================================================================
  // 6. SMS DELIVERY REPORTS (message)
  // =========================================================================

  @Get('delivery-reports/export')
  @ApiOperation({ summary: 'Export filtered SMS, Email & WhatsApp delivery reports as CSV' })
  @RequirePermission('sms_panel.sms_sender_id.export')
  async exportDeliveryReports(
    @Query('search') search?: string,
    @Query('channel') channel?: string,
    @Query('status') status?: string,
    @Query('provider_ref') provider_ref?: string,
    @Query('template_id') template_id?: string,
    @CurrentUser() user?: any
  ) {
    return this.opsService.exportDeliveryReports(
      { search, channel, status, provider_ref, template_id },
      user
    );
  }

  @Get('delivery-reports')
  @ApiOperation({ summary: 'SMS, Email & WhatsApp Delivery Reports' })
  @RequirePermission('sms_panel.sms_sender_id.view')
  async listDeliveryReports(
    @Query('search') search?: string,
    @Query('channel') channel?: string,
    @Query('status') status?: string,
    @Query('provider_ref') provider_ref?: string,
    @Query('template_id') template_id?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortDir') sortDir?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string
  ) {
    return this.opsService.listDeliveryReports({
      search,
      channel,
      status,
      provider_ref,
      template_id,
      sortBy,
      sortDir,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('delivery-reports/:id')
  @ApiOperation({ summary: 'Get single message delivery report details' })
  @RequirePermission('sms_panel.sms_sender_id.view')
  async getDeliveryReport(@Param('id') id: string) {
    return this.opsService.getDeliveryReport(id);
  }

  // =========================================================================
  // 7. SMS SETTINGS (integration_account + module_setting) & PRINT PDF
  // =========================================================================

  @Get('settings')
  @ApiOperation({ summary: 'SMS Settings: read college integration_account providers and messaging settings' })
  @RequirePermission('sms_panel.sms_sender_id.view')
  async getSettings() {
    return this.opsService.getSettings();
  }

  @Put('settings')
  @ApiOperation({ summary: 'Update SMS, Email & WhatsApp module_setting configuration' })
  @RequirePermission('sms_panel.settings.configure')
  async updateSettings(@Body() dto: UpdateSmsPanelSettingsDto, @CurrentUser() user: any) {
    return this.opsService.updateSettings(dto, user);
  }

  @Get('print-templates')
  @ApiOperation({ summary: 'List editable PDF document_template designs for Delivery Reports' })
  @RequirePermission('sms_panel.sms_sender_id.view')
  async listPrintTemplates() {
    return this.opsService.listPrintTemplates();
  }

  @Put('print-templates/:id')
  @ApiOperation({ summary: 'Update Delivery Report printable document_template' })
  @RequirePermission('sms_panel.settings.configure')
  async updatePrintTemplate(@Param('id') id: string, @Body() dto: UpdateSmsPrintTemplateDto) {
    return this.opsService.updatePrintTemplate(id, dto);
  }

  @Post('print')
  @ApiOperation({ summary: 'Render Delivery Report or DLT Sender Register PDF' })
  @RequirePermission('sms_panel.sms_sender_id.view')
  async renderPdfPrintJob(@Body() dto: PrintSmsReportPdfDto, @CurrentUser() user: any) {
    return this.opsService.renderPdfPrintJob(dto, user);
  }

  @Get('imports/:jobId/errors')
  @ApiOperation({ summary: 'Download CSV validation error file for an SMS Panel import_job' })
  @RequirePermission('sms_panel.sms_sender_id.view')
  async getImportErrorsCsv(@Param('jobId') jobId: string, @Res() res: Response) {
    const csv = await this.coreService.getImportErrorsCsv(jobId);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="sms_panel_import_${jobId}_errors.csv"`);
    res.send(csv);
  }
}
