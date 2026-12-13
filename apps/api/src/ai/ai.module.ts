import { Module } from '@nestjs/common';
import { AnalysisModule } from '../analysis/analysis.module.js';
import { IdentityModule } from '../identity/identity.module.js';
import { AiController } from './ai.controller.js';
import { MyAdvisorController } from './my-advisor.controller.js';
import { AnalystService } from './analyst.service.js';

@Module({
  imports: [AnalysisModule, IdentityModule],
  controllers: [AiController, MyAdvisorController],
  providers: [AnalystService],
})
export class AiModule {}
