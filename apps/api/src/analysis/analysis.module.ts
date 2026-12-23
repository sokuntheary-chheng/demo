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

@Module({
  imports: [SpatialModule, CatalogModule, IdentityModule, AreasModule],
  controllers: [AnalysesController, DemoController, SavedController],
  providers: [AnalysisService, CityReferenceService, DemoService, EvidenceService, GuestWorkspaceService, InsightService, SavedService],
  exports: [AnalysisService, CityReferenceService, DemoService, GuestWorkspaceService],
})
export class AnalysisModule {}
