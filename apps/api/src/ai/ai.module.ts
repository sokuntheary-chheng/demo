import { Module } from '@nestjs/common';
import { AnalysisModule } from '../analysis/analysis.module.js';
import { AiController } from './ai.controller.js';
import { AnalystService } from './analyst.service.js';

@Module({
  imports: [AnalysisModule],
  controllers: [AiController],
  providers: [AnalystService],
})
export class AiModule {}
