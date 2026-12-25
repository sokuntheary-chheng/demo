var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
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
let RunsModule = class RunsModule {
};
RunsModule = __decorate([
    Module({
        imports: [IdentityModule, AnalysisModule, BillingModule, CatalogModule, CoverageModule, NotificationsModule, SpatialModule],
        controllers: [RunsController],
        providers: [RunsService, RunCellsRepository, RunScorer, RunWorker, RunDetailsService],
        exports: [RunsService, RunWorker],
    })
], RunsModule);
export { RunsModule };
//# sourceMappingURL=runs.module.js.map