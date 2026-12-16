import { Module } from '@nestjs/common';
import { AutonomousExamController } from './autonomous-exam.controller.js';
import { AutonomousExamSettingsService } from './autonomous-exam-settings.service.js';
import { AutonomousExamOperationsService } from './autonomous-exam-operations.service.js';
import { AutonomousExamResultsService } from './autonomous-exam-results.service.js';

@Module({
  controllers: [AutonomousExamController],
  providers: [
    AutonomousExamSettingsService,
    AutonomousExamOperationsService,
    AutonomousExamResultsService,
  ],
  exports: [
    AutonomousExamSettingsService,
    AutonomousExamOperationsService,
    AutonomousExamResultsService,
  ],
})
export class AutonomousExamModule {}
