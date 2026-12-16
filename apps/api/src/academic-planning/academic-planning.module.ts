import { Module } from '@nestjs/common';
import { AcademicPlanningController } from './academic-planning.controller.js';
import { AcademicPlanningService } from './academic-planning.service.js';
import { AcademicPlanningReportsService } from './academic-planning-reports.service.js';

@Module({
  controllers: [AcademicPlanningController],
  providers: [AcademicPlanningService, AcademicPlanningReportsService],
  exports: [AcademicPlanningService, AcademicPlanningReportsService],
})
export class AcademicPlanningModule {}
