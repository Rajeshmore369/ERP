import { Module } from '@nestjs/common';
import { FeesController } from './fees.controller.js';
import { FeesCoreService } from './fees-core.service.js';
import { FeesStructuresCollectService } from './fees-structures-collect.service.js';
import { FeesInstalmentsOperationsService } from './fees-instalments-operations.service.js';
import { FeesReportsStudentService } from './fees-reports-student.service.js';

@Module({
  controllers: [FeesController],
  providers: [
    FeesCoreService,
    FeesStructuresCollectService,
    FeesInstalmentsOperationsService,
    FeesReportsStudentService,
  ],
  exports: [
    FeesCoreService,
    FeesStructuresCollectService,
    FeesInstalmentsOperationsService,
    FeesReportsStudentService,
  ],
})
export class FeesModule {}
