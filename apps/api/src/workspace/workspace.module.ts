import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { WorkspaceController } from './workspace.controller.js';
import { WorkspaceService } from './workspace.service.js';
import { SummaryPageController } from './summary-page.controller.js';
import { SummaryPageService } from './summary-page.service.js';

@Module({
  imports: [DatabaseModule],
  controllers: [WorkspaceController, SummaryPageController],
  providers: [WorkspaceService, SummaryPageService],
  exports: [WorkspaceService, SummaryPageService],
})
export class WorkspaceModule {}
