import { Controller, Get, Post, Patch, Body, Param, Query, HttpException, HttpStatus } from '@nestjs/common';
import { PlatformService } from './platform.service.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { InstitutionOnboardRequest, ModuleSwitchRequest } from '@campus-erp/api-client';

@Controller('platform')
export class PlatformController {
  constructor(private platformService: PlatformService) {}

  @Get('colleges')
  async listColleges() {
    return this.platformService.listColleges();
  }

  @Post('colleges')
  async onboardCollege(@Body() dto: InstitutionOnboardRequest) {
    return this.platformService.onboardCollege(dto);
  }

  @Get('colleges/:id/modules')
  async getCollegeModules(@Param('id') id: string) {
    return this.platformService.getCollegeModules(id);
  }

  @Post('colleges/:id/modules')
  async switchCollegeModule(
    @Param('id') id: string,
    @Body() dto: ModuleSwitchRequest
  ) {
    return this.platformService.switchCollegeModule(id, dto);
  }

  @Patch('colleges/:id/status')
  async updateCollegeStatus(
    @Param('id') id: string,
    @Body() body: { status: 'active' | 'suspended' }
  ) {
    return this.platformService.updateCollegeStatus(id, body.status);
  }

  @Get('announcements')
  async listAnnouncements(@CurrentUser() user: any) {
    if (!user?.isPlatformOperator) {
      throw new HttpException(
        {
          title: 'Forbidden',
          code: 'PLATFORM_OPERATOR_REQUIRED',
          message: 'Only platform operators can manage platform announcements.',
        },
        HttpStatus.FORBIDDEN
      );
    }
    return this.platformService.listAnnouncements();
  }

  @Post('announcements')
  async createAnnouncement(
    @CurrentUser() user: any,
    @Body()
    body: {
      title: string;
      body?: string;
      link?: string;
      audience?: string[];
      starts_at?: string;
      ends_at?: string | null;
    }
  ) {
    if (!user?.isPlatformOperator) {
      throw new HttpException(
        {
          title: 'Forbidden',
          code: 'PLATFORM_ANNOUNCEMENT_READ_ONLY',
          message: 'Announcements come from the platform team and are read-only for colleges.',
        },
        HttpStatus.FORBIDDEN
      );
    }
    return this.platformService.createAnnouncement(body);
  }

  @Get('support-tickets')
  async listSupportTickets(
    @CurrentUser() user: any,
    @Query('institutionId') institutionId?: string,
    @Query('status') status?: string,
    @Query('module') moduleCode?: string,
    @Query('kind') kind?: string,
    @Query('search') search?: string
  ) {
    if (!user?.isPlatformOperator) {
      throw new HttpException(
        {
          title: 'Forbidden',
          code: 'PLATFORM_OPERATOR_REQUIRED',
          message: 'Only platform operators can view cross-college support tickets in the platform console.',
        },
        HttpStatus.FORBIDDEN
      );
    }
    return this.platformService.listSupportTickets({
      institutionId,
      status,
      module: moduleCode,
      kind,
      search,
    });
  }

  @Get('support-tickets/:id')
  async getSupportTicket(@CurrentUser() user: any, @Param('id') id: string) {
    if (!user?.isPlatformOperator) {
      throw new HttpException(
        {
          title: 'Forbidden',
          code: 'PLATFORM_OPERATOR_REQUIRED',
          message: 'Only platform operators can view platform support tickets.',
        },
        HttpStatus.FORBIDDEN
      );
    }
    return this.platformService.getSupportTicket(id);
  }

  @Patch('support-tickets/:id/status')
  async updateSupportTicketStatus(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() body: { status: 'open' | 'in_progress' | 'resolved' | 'closed' }
  ) {
    if (!user?.isPlatformOperator) {
      throw new HttpException(
        {
          title: 'Forbidden',
          code: 'PLATFORM_OPERATOR_REQUIRED',
          message: 'Only platform operators can update platform support ticket status.',
        },
        HttpStatus.FORBIDDEN
      );
    }
    return this.platformService.updateSupportTicketStatus(id, body.status);
  }

  @Get('colleges/:id/integrations')
  async listCollegeIntegrations(@CurrentUser() user: any, @Param('id') id: string) {
    if (!user?.isPlatformOperator) {
      throw new HttpException(
        {
          title: 'Forbidden',
          code: 'PLATFORM_OPERATOR_REQUIRED',
          message: 'Only platform operators can manage college integration accounts.',
        },
        HttpStatus.FORBIDDEN
      );
    }
    return this.platformService.listCollegeIntegrations(id);
  }

  @Post('colleges/:id/integrations')
  async upsertCollegeIntegration(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body()
    body: {
      kind: 'payment' | 'email' | 'sms' | 'whatsapp';
      provider: string;
      public_config?: Record<string, any>;
      secret_ref: string;
      is_active?: boolean;
    }
  ) {
    if (!user?.isPlatformOperator) {
      throw new HttpException(
        {
          title: 'Forbidden',
          code: 'PLATFORM_OPERATOR_REQUIRED',
          message: 'Only platform operators can provision college integration accounts.',
        },
        HttpStatus.FORBIDDEN
      );
    }
    return this.platformService.upsertCollegeIntegration(id, body);
  }
}
