import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { NoticeBoardController } from './notice-board.controller.js';
import { NoticeBoardCoreService } from './notice-board-core.service.js';
import { NoticeBoardOperationsService } from './notice-board-operations.service.js';

@Module({
  imports: [DatabaseModule],
  controllers: [NoticeBoardController],
  providers: [NoticeBoardCoreService, NoticeBoardOperationsService],
  exports: [NoticeBoardCoreService, NoticeBoardOperationsService],
})
export class NoticeBoardModule {}
