import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { OutcomesController } from './outcomes.controller.js';
import { OutcomesService } from './outcomes.service.js';
import { OutcomesReportsService } from './outcomes-reports.service.js';

@Module({
  imports: [DatabaseModule],
  controllers: [OutcomesController],
  providers: [OutcomesService, OutcomesReportsService],
  exports: [OutcomesService, OutcomesReportsService],
})
export class OutcomesModule {}
