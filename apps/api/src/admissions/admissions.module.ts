import { Module } from '@nestjs/common';
import { AdmissionsController } from './admissions.controller.js';
import { AdmissionsCoreService } from './admissions-core.service.js';
import { AdmissionsFormsService } from './admissions-forms.service.js';
import { AdmissionsOperationsService } from './admissions-operations.service.js';

@Module({
  controllers: [AdmissionsController],
  providers: [AdmissionsCoreService, AdmissionsFormsService, AdmissionsOperationsService],
  exports: [AdmissionsCoreService, AdmissionsFormsService, AdmissionsOperationsService],
})
export class AdmissionsModule {}
