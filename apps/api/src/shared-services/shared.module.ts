import { Module } from '@nestjs/common';
import { SharedServicesService } from './shared.service.js';
import { SharedController } from './shared.controller.js';

@Module({
  controllers: [SharedController],
  providers: [SharedServicesService],
  exports: [SharedServicesService],
})
export class SharedServicesModule {}
