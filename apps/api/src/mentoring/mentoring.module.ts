import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { AcademicPlanningModule } from '../academic-planning/academic-planning.module.js';
import { OnlineExamModule } from '../online-exam/online-exam.module.js';
import { ResultAnalysisModule } from '../result-analysis/result-analysis.module.js';
import { AssignmentsModule } from '../assignments/assignments.module.js';
import { LmsModule } from '../lms/lms.module.js';
import { FeesModule } from '../fees/fees.module.js';
import { AdmissionsModule } from '../admissions/admissions.module.js';
import { MentoringController } from './mentoring.controller.js';
import { MentoringService } from './mentoring.service.js';
import { MentoringReports360Service } from './mentoring-reports-360.service.js';

@Module({
  imports: [
    DatabaseModule,
    AcademicPlanningModule,
    OnlineExamModule,
    ResultAnalysisModule,
    AssignmentsModule,
    LmsModule,
    FeesModule,
    AdmissionsModule,
  ],
  controllers: [MentoringController],
  providers: [MentoringService, MentoringReports360Service],
  exports: [MentoringService, MentoringReports360Service],
})
export class MentoringModule {}
