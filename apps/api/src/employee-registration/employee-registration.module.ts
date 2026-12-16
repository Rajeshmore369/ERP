import { Module } from '@nestjs/common';
import { EmployeeRegistrationController } from './employee-registration.controller.js';
import { EmployeeCoreService } from './employee-core.service.js';
import { EmployeeOperationsService } from './employee-operations.service.js';

@Module({
  controllers: [EmployeeRegistrationController],
  providers: [EmployeeCoreService, EmployeeOperationsService],
  exports: [EmployeeCoreService, EmployeeOperationsService],
})
export class EmployeeRegistrationModule {}
