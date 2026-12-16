import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { RubricsController } from './rubrics.controller.js';
import { RubricsService } from './rubrics.service.js';
import { RubricsProjectsService } from './rubrics-projects.service.js';

@Module({
  imports: [DatabaseModule],
  controllers: [RubricsController],
  providers: [RubricsService, RubricsProjectsService],
  exports: [RubricsService, RubricsProjectsService],
})
export class RubricsModule {}
