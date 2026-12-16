import { Module } from '@nestjs/common';
import { SmsPanelController } from './sms-panel.controller.js';
import { SmsPanelCoreService } from './sms-panel-core.service.js';
import { SmsPanelOperationsService } from './sms-panel-operations.service.js';

@Module({
  controllers: [SmsPanelController],
  providers: [SmsPanelCoreService, SmsPanelOperationsService],
  exports: [SmsPanelCoreService, SmsPanelOperationsService],
})
export class SmsPanelModule {}
