import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { QuestionBankController } from './question-bank.controller.js';
import { QuestionBankService } from './question-bank.service.js';
import { QuestionBankPortalService } from './question-bank-portal.service.js';

@Module({
  imports: [DatabaseModule],
  controllers: [QuestionBankController],
  providers: [QuestionBankService, QuestionBankPortalService],
  exports: [QuestionBankService, QuestionBankPortalService],
})
export class QuestionBankModule {}
