import { Controller, Get, Post, Patch, Body, Param } from '@nestjs/common';
import { PlatformService } from './platform.service.js';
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
}
