import { Controller, Get, Post, Body, Param, Query } from '@nestjs/common';
import { SharedServicesService } from './shared.service.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { Public } from '../common/decorators/public-route.decorator.js';

@Controller('shared')
export class SharedController {
  constructor(private sharedService: SharedServicesService) {}

  @Get('lookups/:code')
  async getLookupValues(@Param('code') code: string) {
    return this.sharedService.getLookupValues(code);
  }

  @Post('lookups/:code')
  async createLookupValue(
    @Param('code') code: string,
    @Body() body: { code: string; label: string; parentId?: string; seq?: number; metadata?: any }
  ) {
    return this.sharedService.createLookupValue(code, body);
  }

  @Post('numbers/next')
  async getNextNumber(@Body() body: { purpose: string; scope?: string }) {
    return this.sharedService.getNextNumber(body.purpose, body.scope);
  }

  @Get('templates')
  async listTemplates(@Query('kind') kind?: string) {
    return this.sharedService.listTemplates(kind);
  }

  @Get('templates/:id')
  async getTemplate(@Param('id') id: string) {
    return this.sharedService.getTemplate(id);
  }

  @Get('custom-fields/:entityType')
  async getCustomFieldDefs(@Param('entityType') entityType: string) {
    return this.sharedService.getCustomFieldDefs(entityType);
  }

  @Post('workflows/start')
  async startWorkflow(
    @CurrentUser() user: any,
    @Body() body: { entityType: string; entityId: string }
  ) {
    return this.sharedService.startWorkflow(body.entityType, body.entityId, user.userId);
  }

  @Post('workflows/action')
  async actOnWorkflow(
    @CurrentUser() user: any,
    @Body() body: { instanceId: string; action: 'approve' | 'reject' | 'request_change'; comments?: string }
  ) {
    return this.sharedService.actOnWorkflow(body.instanceId, user.userId, body.action, body.comments);
  }

  @Get('notifications')
  async getMyNotifications(@CurrentUser() user: any) {
    return this.sharedService.getMyNotifications(user.personId);
  }

  @Post('payments/order')
  async createPaymentOrder(
    @CurrentUser() user: any,
    @Body() body: { amount: number; purpose: string; referenceId?: string }
  ) {
    return this.sharedService.createPaymentOrder(body.amount, body.purpose, body.referenceId, user.personId);
  }

  @Public()
  @Post('payments/webhook')
  async processPaymentWebhook(
    @Body() body: { id: string; event: string; payload: any }
  ) {
    return this.sharedService.processPaymentWebhook(body.id, body.event, body.payload);
  }
}
