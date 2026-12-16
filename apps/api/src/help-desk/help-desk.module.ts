import { Module } from '@nestjs/common';
import { HelpDeskController } from './help-desk.controller.js';
import { HelpDeskCoreService } from './help-desk-core.service.js';
import { HelpDeskOperationsService } from './help-desk-operations.service.js';

@Module({
  controllers: [HelpDeskController],
  providers: [HelpDeskCoreService, HelpDeskOperationsService],
  exports: [HelpDeskCoreService, HelpDeskOperationsService],
})
export class HelpDeskModule {}
