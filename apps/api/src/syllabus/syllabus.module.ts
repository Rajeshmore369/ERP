import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { SyllabusController } from './syllabus.controller.js';
import { SyllabusService } from './syllabus.service.js';

@Module({
  imports: [DatabaseModule],
  controllers: [SyllabusController],
  providers: [SyllabusService],
  exports: [SyllabusService],
})
export class SyllabusModule {}
