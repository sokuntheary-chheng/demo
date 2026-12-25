var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module.js';
import { IdentityModule } from '../identity/identity.module.js';
import { SpatialModule } from '../spatial/spatial.module.js';
import { AreasModule } from '../areas/areas.module.js';
import { AnalysesController } from './analyses.controller.js';
import { AnalysisService } from './analysis.service.js';
import { CityReferenceService } from './city-reference.service.js';
import { DemoController } from './demo.controller.js';
import { DemoService } from './demo.service.js';
import { EvidenceService } from './evidence.service.js';
import { GuestWorkspaceService } from './guest-workspace.service.js';
import { InsightService } from './insight.service.js';
import { SavedController } from './saved.controller.js';
import { SavedService } from './saved.service.js';
let AnalysisModule = class AnalysisModule {
};
AnalysisModule = __decorate([
    Module({
        imports: [SpatialModule, CatalogModule, IdentityModule, AreasModule],
        controllers: [AnalysesController, DemoController, SavedController],
        providers: [AnalysisService, CityReferenceService, DemoService, EvidenceService, GuestWorkspaceService, InsightService, SavedService],
        exports: [AnalysisService, CityReferenceService, DemoService, GuestWorkspaceService],
    })
], AnalysisModule);
export { AnalysisModule };
//# sourceMappingURL=analysis.module.js.map