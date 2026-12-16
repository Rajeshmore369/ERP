import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { AssignmentsController } from './assignments.controller.js';
import { AssignmentsService } from './assignments.service.js';
import { AssignmentsGradingService } from './assignments-grading.service.js';

@Module({
  imports: [DatabaseModule],
  controllers: [AssignmentsController],
  providers: [AssignmentsService, AssignmentsGradingService],
  exports: [AssignmentsService, AssignmentsGradingService],
})
export class AssignmentsModule {}
