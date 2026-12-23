import { Module } from '@nestjs/common';
import { AnalysisModule } from '../analysis/analysis.module.js';
import { AreasModule } from '../areas/areas.module.js';
import { BillingModule } from '../billing/billing.module.js';
import { IdentityModule } from '../identity/identity.module.js';
import { ReportsController, SharedReportsController } from './reports.controller.js';
import { ReportsService } from './reports.service.js';

@Module({
  imports: [IdentityModule, AnalysisModule, AreasModule, BillingModule],
  controllers: [ReportsController, SharedReportsController],
  providers: [ReportsService],
  exports: [ReportsService],
})
export class ReportsModule {}
