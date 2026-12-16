import { Module } from '@nestjs/common';
import { PeerLearningController } from './peer-learning.controller.js';
import { PeerLearningService } from './peer-learning.service.js';

@Module({
  controllers: [PeerLearningController],
  providers: [PeerLearningService],
  exports: [PeerLearningService],
})
export class PeerLearningModule {}
