import { Module } from '@nestjs/common';
import { OnlineCoursesController } from './online-courses.controller.js';
import { OnlineCoursesService } from './online-courses.service.js';

@Module({
  controllers: [OnlineCoursesController],
  providers: [OnlineCoursesService],
  exports: [OnlineCoursesService],
})
export class OnlineCoursesModule {}
