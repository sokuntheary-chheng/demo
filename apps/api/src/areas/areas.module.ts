import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module.js';
import { IdentityModule } from '../identity/identity.module.js';
import { SpatialModule } from '../spatial/spatial.module.js';
import { AreasController } from './areas.controller.js';
import { AreasRepository } from './areas.repository.js';
import { AreasService } from './areas.service.js';

@Module({
  imports: [IdentityModule, SpatialModule, CatalogModule],
  controllers: [AreasController],
  providers: [AreasRepository, AreasService],
  exports: [AreasService],
})
export class AreasModule {}
