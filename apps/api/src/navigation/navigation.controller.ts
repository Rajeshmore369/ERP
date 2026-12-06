import { Controller, Get } from '@nestjs/common';
import { NavigationService } from './navigation.service.js';
import { CurrentTenant } from '../common/decorators/current-tenant.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';

@Controller('me/navigation')
export class NavigationController {
  constructor(private navService: NavigationService) {}

  @Get()
  async getNavigation(
    @CurrentTenant() tenant: any,
    @CurrentUser() user: any
  ) {
    return this.navService.getUserNavigation(tenant.institutionId, user);
  }
}
