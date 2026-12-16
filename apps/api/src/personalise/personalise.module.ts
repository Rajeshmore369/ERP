import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { PersonaliseController } from './personalise.controller.js';
import { PersonaliseService } from './personalise.service.js';

@Module({
  imports: [DatabaseModule],
  controllers: [PersonaliseController],
  providers: [PersonaliseService],
  exports: [PersonaliseService],
})
export class PersonaliseModule {}
