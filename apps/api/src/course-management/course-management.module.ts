import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { CourseManagementController } from './course-management.controller.js';
import { CourseManagementService } from './course-management.service.js';

@Module({
  imports: [DatabaseModule],
  controllers: [CourseManagementController],
  providers: [CourseManagementService],
  exports: [CourseManagementService],
})
export class CourseManagementModule {}
