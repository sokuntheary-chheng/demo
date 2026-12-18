import { Module } from '@nestjs/common';
import { AnalysisModule } from '../analysis/analysis.module.js';
import { BillingModule } from '../billing/billing.module.js';
import { IdentityModule } from '../identity/identity.module.js';
import { ComparisonsController } from './comparisons.controller.js';
import { MyComparisonsController } from './my-comparisons.controller.js';
import { ComparisonsService } from './comparisons.service.js';

@Module({
  imports: [AnalysisModule, BillingModule, IdentityModule],
  controllers: [ComparisonsController, MyComparisonsController],
  providers: [ComparisonsService],
  exports: [ComparisonsService],
})
export class ComparisonModule {}
