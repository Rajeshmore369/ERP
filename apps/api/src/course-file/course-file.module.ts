import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { CourseFileController } from './course-file.controller.js';
import { CourseFileService } from './course-file.service.js';
import { CourseFileReportsService } from './course-file-reports.service.js';

@Module({
  imports: [DatabaseModule],
  controllers: [CourseFileController],
  providers: [CourseFileService, CourseFileReportsService],
  exports: [CourseFileService, CourseFileReportsService],
})
export class CourseFileModule {}
