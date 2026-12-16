import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { WebsiteIntegrationController } from './website-integration.controller.js';
import { WebsiteIntegrationService } from './website-integration.service.js';

@Module({
  imports: [DatabaseModule],
  controllers: [WebsiteIntegrationController],
  providers: [WebsiteIntegrationService],
  exports: [WebsiteIntegrationService],
})
export class WebsiteIntegrationModule {}
