var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
import { Module } from '@nestjs/common';
import { AnalysisModule } from '../analysis/analysis.module.js';
import { AreasModule } from '../areas/areas.module.js';
import { BillingModule } from '../billing/billing.module.js';
import { IdentityModule } from '../identity/identity.module.js';
import { ReportsController, SharedReportsController } from './reports.controller.js';
import { ReportsService } from './reports.service.js';
let ReportsModule = class ReportsModule {
};
ReportsModule = __decorate([
    Module({
        imports: [IdentityModule, AnalysisModule, AreasModule, BillingModule],
        controllers: [ReportsController, SharedReportsController],
        providers: [ReportsService],
        exports: [ReportsService],
    })
], ReportsModule);
export { ReportsModule };
//# sourceMappingURL=reports.module.js.map