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
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { Public } from '../common/decorators/public-route.decorator.js';
import { RequireModule } from '../common/decorators/require-module.decorator.js';
import { RequirePermission } from '../common/decorators/require-permission.decorator.js';
import { WebsiteIntegrationService } from './website-integration.service.js';
import {
  CreateWebsiteWidgetDto,
  UpdateWebsiteWidgetDto,
  BulkDeleteWebsiteIdsDto,
  CreateWebsiteAllowedOriginDto,
  UpdateWebsiteAllowedOriginDto,
  ImportWebsiteIntegrationCsvDto,
  UpsertWebsiteIntegrationTemplateDto,
  PrintWebsiteIntegrationDto,
  SubmitPublicGrievanceWidgetDto,
} from './dto/website-integration.dto.js';

@ApiTags('Website Integration')
@ApiBearerAuth()
@RequireModule('website_integration')
@Controller('website-integration')
export class WebsiteIntegrationController {
  constructor(private readonly service: WebsiteIntegrationService) {}

  private resolveClientIp(req: Request): string {
    const xff = req.headers['x-forwarded-for'];
    if (typeof xff === 'string' && xff.trim()) {
      return xff.split(',')[0].trim();
    }
    return req.ip || '';
  }

  // =========================================================================
  // 1. OVERVIEW & ONE-CLICK STANDARD INTEGRATIONS PROVISIONING
  // =========================================================================

  @Get('overview')
  @ApiOperation({
    summary: 'Website Integration Overview KPIs, all 10 standard campus website integrations status & templates',
  })
  @RequirePermission('website_integration.website_widget.view')
  async getOverview(@Headers('host') host?: string) {
    return this.service.getOverview(host);
  }

  @Post('provision-defaults')
  @ApiOperation({
    summary: 'One-click idempotent provisioning of all 10 standard college website integration widgets',
  })
  @RequirePermission('website_integration.website_widget.create')
  async provisionStandardIntegrations(@Headers('host') host?: string) {
    return this.service.provisionStandardIntegrations(host);
  }

  // =========================================================================
  // 2. WEBSITE WIDGETS (website_widget)
  // =========================================================================

  @Get('widgets/import/template')
  @ApiOperation({ summary: 'Download CSV import template for Website Integration Widgets' })
  @RequirePermission('website_integration.website_widget.view')
  async downloadWidgetsImportTemplate(@Res({ passthrough: true }) res: Response) {
    const csv = this.service.getWidgetsImportTemplate();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="website_widgets_template.csv"');
    return csv;
  }

  @Post('widgets/import')
  @ApiOperation({ summary: 'Bulk import Website Widgets via CSV with validation error file' })
  @RequirePermission('website_integration.website_widget.create')
  async importWidgets(
    @Body() dto: ImportWebsiteIntegrationCsvDto,
    @CurrentUser() user: any,
    @Headers('host') host?: string
  ) {
    return this.service.importWidgets(dto, user, host);
  }

  @Get('widgets/export')
  @ApiOperation({ summary: 'Export Website Integration Widgets matching on-screen filters as CSV' })
  @RequirePermission('website_integration.website_widget.export')
  async exportWidgets(
    @Query() query: Record<string, any>,
    @CurrentUser() user: any,
    @Headers('host') host?: string
  ) {
    return this.service.exportWidgets(query, user, host);
  }

  @Post('widgets/bulk-delete')
  @ApiOperation({ summary: 'Delete Website Integration Widgets in bulk' })
  @RequirePermission('website_integration.website_widget.delete')
  async bulkDeleteWidgets(@Body() dto: BulkDeleteWebsiteIdsDto) {
    return this.service.bulkDeleteWidgets(dto.ids || []);
  }

  @Get('widgets')
  @ApiOperation({ summary: 'List Website Integration Widgets with search, filters, sort & pagination' })
  @RequirePermission('website_integration.website_widget.view')
  async listWidgets(@Query() query: Record<string, any>, @Headers('host') host?: string) {
    return this.service.listWidgets(query, host);
  }

  @Get('widgets/:id/preview')
  @ApiOperation({ summary: 'Authenticated Admin Live Preview of a Website Widget (reads published public data)' })
  @RequirePermission('website_integration.website_widget.view')
  async previewWidget(@Param('id') id: string, @Query() query: Record<string, any>) {
    return this.service.previewWidgetForAdmin(id, query);
  }

  @Get('widgets/:id')
  @ApiOperation({ summary: 'Get Website Integration Widget details and embed snippets' })
  @RequirePermission('website_integration.website_widget.view')
  async getWidget(@Param('id') id: string, @Headers('host') host?: string) {
    return this.service.getWidget(id, host);
  }

  @Post('widgets')
  @ApiOperation({ summary: 'Create Website Integration Widget with unique public token' })
  @RequirePermission('website_integration.website_widget.create')
  async createWidget(@Body() dto: CreateWebsiteWidgetDto, @Headers('host') host?: string) {
    return this.service.createWidget(dto, host);
  }

  @Put('widgets/:id')
  @ApiOperation({ summary: 'Update Website Integration Widget configuration or active status' })
  @RequirePermission('website_integration.website_widget.update')
  async updateWidget(
    @Param('id') id: string,
    @Body() dto: UpdateWebsiteWidgetDto,
    @Headers('host') host?: string
  ) {
    return this.service.updateWidget(id, dto, host);
  }

  @Post('widgets/:id/regenerate-token')
  @ApiOperation({ summary: 'Rotate Website Widget public token and invalidate previous token' })
  @RequirePermission('website_integration.website_widget.update')
  async regenerateWidgetToken(@Param('id') id: string, @Headers('host') host?: string) {
    return this.service.regenerateWidgetToken(id, host);
  }

  @Delete('widgets/:id')
  @ApiOperation({ summary: 'Delete Website Integration Widget' })
  @RequirePermission('website_integration.website_widget.delete')
  async deleteWidget(@Param('id') id: string) {
    return this.service.deleteWidget(id);
  }

  // =========================================================================
  // 3. ALLOWED WEBSITE DOMAINS & IPS (api_allowed_origin)
  // =========================================================================

  @Get('allowed-origins/import/template')
  @ApiOperation({ summary: 'Download CSV import template for Allowed Website Domains & IPs' })
  @RequirePermission('website_integration.api_allowed_origin.view')
  async downloadAllowedOriginsImportTemplate(@Res({ passthrough: true }) res: Response) {
    const csv = this.service.getAllowedOriginsImportTemplate();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="website_allowed_origins_template.csv"');
    return csv;
  }

  @Post('allowed-origins/import')
  @ApiOperation({ summary: 'Bulk import Allowed Website Domains & IPs via CSV' })
  @RequirePermission('website_integration.api_allowed_origin.create')
  async importAllowedOrigins(@Body() dto: ImportWebsiteIntegrationCsvDto, @CurrentUser() user: any) {
    return this.service.importAllowedOrigins(dto, user);
  }

  @Get('allowed-origins/export')
  @ApiOperation({ summary: 'Export Allowed Website Domains & IPs matching filters as CSV' })
  @RequirePermission('website_integration.api_allowed_origin.export')
  async exportAllowedOrigins(@Query() query: Record<string, any>, @CurrentUser() user: any) {
    return this.service.exportAllowedOrigins(query, user);
  }

  @Get('allowed-origins')
  @ApiOperation({ summary: 'List Allowed Website Domains & IPs (api_allowed_origin)' })
  @RequirePermission('website_integration.api_allowed_origin.view')
  async listAllowedOrigins(@Query() query: Record<string, any>) {
    return this.service.listAllowedOrigins(query);
  }

  @Get('allowed-origins/:id')
  @ApiOperation({ summary: 'Get Allowed Website Domain / IP by ID' })
  @RequirePermission('website_integration.api_allowed_origin.view')
  async getAllowedOrigin(@Param('id') id: string) {
    return this.service.getAllowedOrigin(id);
  }

  @Post('allowed-origins')
  @ApiOperation({ summary: 'Register Allowed Website Domain or IP for widget rendering' })
  @RequirePermission('website_integration.api_allowed_origin.create')
  async createAllowedOrigin(@Body() dto: CreateWebsiteAllowedOriginDto) {
    return this.service.createAllowedOrigin(dto);
  }

  @Put('allowed-origins/:id')
  @ApiOperation({ summary: 'Update Allowed Website Domain or IP' })
  @RequirePermission('website_integration.api_allowed_origin.update')
  async updateAllowedOrigin(@Param('id') id: string, @Body() dto: UpdateWebsiteAllowedOriginDto) {
    return this.service.updateAllowedOrigin(id, dto);
  }

  @Delete('allowed-origins/:id')
  @ApiOperation({ summary: 'Delete Allowed Website Domain or IP' })
  @RequirePermission('website_integration.api_allowed_origin.delete')
  async deleteAllowedOrigin(@Param('id') id: string) {
    return this.service.deleteAllowedOrigin(id);
  }

  // =========================================================================
  // 4. EDITABLE DOCUMENT_TEMPLATE & WORKER PDF PRINT
  // =========================================================================

  @Post('templates')
  @ApiOperation({ summary: 'Create or Edit Website Integration Handover Guide document_template' })
  @RequirePermission('website_integration.settings.configure')
  async upsertTemplate(@Body() dto: UpsertWebsiteIntegrationTemplateDto, @CurrentUser() user: any) {
    return this.service.upsertTemplate(dto, user);
  }

  @Post('print')
  @ApiOperation({ summary: 'Render Website Integration Handover & Embed Guide to PDF' })
  @RequirePermission('website_integration.website_widget.view')
  async printIntegrationGuide(
    @Body() dto: PrintWebsiteIntegrationDto,
    @CurrentUser() user: any,
    @Headers('host') host?: string
  ) {
    return this.service.printIntegrationGuide(dto, user, host);
  }

  // =========================================================================
  // 5. PUBLIC WIDGET EMBED ENDPOINTS (DOMAIN-ENFORCED, PUBLISHED DATA ONLY)
  // =========================================================================

  @Public()
  @Get('public/widgets/:token/embed.js')
  @ApiOperation({
    summary: 'Public JavaScript loader for embedding a Campus ERP widget on an allowed external website domain',
  })
  async getPublicWidgetEmbedScript(
    @Param('token') token: string,
    @Headers('host') host: string,
    @Headers('origin') origin: string | undefined,
    @Headers('referer') referer: string | undefined,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ) {
    const out = await this.service.renderPublicEmbedScript(
      token,
      host || 'localhost:3000',
      origin,
      referer,
      this.resolveClientIp(req)
    );
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Access-Control-Allow-Origin', out.matchedOrigin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Content-Security-Policy', out.frameAncestorsCsp);
    return out.script;
  }

  @Public()
  @Get('public/widgets/:token/grievances/:ticketNo')
  @ApiOperation({
    summary: 'Public Grievance / Caste Discrimination ticket status check on an allowed website domain',
  })
  async trackPublicGrievanceStatus(
    @Param('token') token: string,
    @Param('ticketNo') ticketNo: string,
    @Headers('origin') origin: string | undefined,
    @Headers('referer') referer: string | undefined,
    @Req() req: Request
  ) {
    return this.service.trackPublicGrievanceStatus(
      token,
      ticketNo,
      origin,
      referer,
      this.resolveClientIp(req)
    );
  }

  @Public()
  @Post('public/widgets/:token/grievances')
  @ApiOperation({
    summary: 'Submit public Grievance or Caste-Based Discrimination complaint from an allowed website domain',
  })
  async submitPublicGrievance(
    @Param('token') token: string,
    @Body() dto: SubmitPublicGrievanceWidgetDto,
    @Headers('origin') origin: string | undefined,
    @Headers('referer') referer: string | undefined,
    @Req() req: Request
  ) {
    return this.service.submitPublicGrievance(
      token,
      dto,
      origin,
      referer,
      this.resolveClientIp(req)
    );
  }

  @Public()
  @Get('public/widgets/:token')
  @ApiOperation({
    summary: 'Render public Website Widget feed (enforces allowed domain whitelist and returns only published public data)',
  })
  async renderPublicWidget(
    @Param('token') token: string,
    @Query() query: Record<string, any>,
    @Headers('origin') origin: string | undefined,
    @Headers('referer') referer: string | undefined,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ) {
    const out = await this.service.renderPublicWidget(
      token,
      query,
      origin,
      referer,
      this.resolveClientIp(req)
    );
    res.setHeader('Access-Control-Allow-Origin', out.security.matched_origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Content-Security-Policy', out.security.frame_ancestors_csp);
    return out;
  }
}
