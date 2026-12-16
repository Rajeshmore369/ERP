import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { ResultAnalysisController } from './result-analysis.controller.js';
import { ResultAnalysisService } from './result-analysis.service.js';
import { ResultAnalysisAnalyticsService } from './result-analysis-analytics.service.js';

@Module({
  imports: [DatabaseModule],
  controllers: [ResultAnalysisController],
  providers: [ResultAnalysisService, ResultAnalysisAnalyticsService],
  exports: [ResultAnalysisService, ResultAnalysisAnalyticsService],
})
export class ResultAnalysisModule {}
