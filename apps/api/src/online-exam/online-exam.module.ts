import { Module } from '@nestjs/common';
import { OnlineExamController } from './online-exam.controller.js';
import { OnlineExamService } from './online-exam.service.js';
import { OnlineExamDeliveryService } from './online-exam-delivery.service.js';

@Module({
  controllers: [OnlineExamController],
  providers: [OnlineExamService, OnlineExamDeliveryService],
  exports: [OnlineExamService, OnlineExamDeliveryService],
})
export class OnlineExamModule {}
