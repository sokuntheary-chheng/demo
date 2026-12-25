import { Module } from '@nestjs/common';
import { AnalysisModule } from '../analysis/analysis.module.js';
import { BillingModule } from '../billing/billing.module.js';
import { CatalogModule } from '../catalog/catalog.module.js';
import { CoverageModule } from '../coverage/coverage.module.js';
import { IdentityModule } from '../identity/identity.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { SpatialModule } from '../spatial/spatial.module.js';
import { RunDetailsService } from './run-details.service.js';
import { RunCellsRepository } from './run-cells.repository.js';
import { RunScorer } from './run-scorer.js';
import { RunWorker } from './run-worker.service.js';
import { RunsController } from './runs.controller.js';
import { RunsService } from './runs.service.js';

@Module({
  imports: [IdentityModule, AnalysisModule, BillingModule, CatalogModule, CoverageModule, NotificationsModule, SpatialModule],
  controllers: [RunsController],
  providers: [RunsService, RunCellsRepository, RunScorer, RunWorker, RunDetailsService],
  exports: [RunsService, RunWorker],
})
export class RunsModule {}
