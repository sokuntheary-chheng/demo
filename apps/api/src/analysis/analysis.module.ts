import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module.js';
import { SpatialModule } from '../spatial/spatial.module.js';
import { AnalysesController } from './analyses.controller.js';
import { AnalysisService } from './analysis.service.js';
import { CityReferenceService } from './city-reference.service.js';
import { EvidenceService } from './evidence.service.js';
import { GuestWorkspaceService } from './guest-workspace.service.js';

@Module({
  imports: [SpatialModule, CatalogModule],
  controllers: [AnalysesController],
  providers: [AnalysisService, CityReferenceService, EvidenceService, GuestWorkspaceService],
  exports: [AnalysisService, GuestWorkspaceService],
})
export class AnalysisModule {}
