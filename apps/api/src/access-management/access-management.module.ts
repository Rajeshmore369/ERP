import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { AccessManagementController } from './access-management.controller.js';
import { AccessManagementService } from './access-management.service.js';

@Module({
  imports: [DatabaseModule],
  controllers: [AccessManagementController],
  providers: [AccessManagementService],
  exports: [AccessManagementService],
})
export class AccessManagementModule {}
