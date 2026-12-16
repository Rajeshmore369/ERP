import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { LmsController } from './lms.controller.js';
import { LmsService } from './lms.service.js';
import { LmsReportsService } from './lms-reports.service.js';

@Module({
  imports: [DatabaseModule],
  controllers: [LmsController],
  providers: [LmsService, LmsReportsService],
  exports: [LmsService, LmsReportsService],
})
export class LmsModule {}
