import { Module } from '@nestjs/common';
import { AccountingController } from './accounting.controller.js';
import { AccountingCoreService } from './accounting-core.service.js';
import { AccountingProcurementOpsService } from './accounting-procurement-ops.service.js';

@Module({
  controllers: [AccountingController],
  providers: [AccountingCoreService, AccountingProcurementOpsService],
  exports: [AccountingCoreService, AccountingProcurementOpsService],
})
export class AccountingModule {}
