import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { AdmissionCrmController } from './admission-crm.controller.js';
import { AdmissionCrmCoreService } from './admission-crm-core.service.js';
import { AdmissionCrmEngagementService } from './admission-crm-engagement.service.js';
import { AdmissionCrmOperationsService } from './admission-crm-operations.service.js';

@Module({
  imports: [DatabaseModule],
  controllers: [AdmissionCrmController],
  providers: [
    AdmissionCrmCoreService,
    AdmissionCrmEngagementService,
    AdmissionCrmOperationsService,
  ],
  exports: [
    AdmissionCrmCoreService,
    AdmissionCrmEngagementService,
    AdmissionCrmOperationsService,
  ],
})
export class AdmissionCrmModule {}
