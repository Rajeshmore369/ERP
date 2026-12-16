import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { StudentDetailsController } from './student-details.controller.js';
import { StudentDetailsCoreService } from './student-details-core.service.js';
import { StudentDetailsOperationsService } from './student-details-operations.service.js';

@Module({
  imports: [DatabaseModule],
  controllers: [StudentDetailsController],
  providers: [StudentDetailsCoreService, StudentDetailsOperationsService],
  exports: [StudentDetailsCoreService, StudentDetailsOperationsService],
})
export class StudentDetailsModule {}
