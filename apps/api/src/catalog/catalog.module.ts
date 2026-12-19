import { Module } from '@nestjs/common';
import { SpatialModule } from '../spatial/spatial.module.js';
import { BusinessTypesController } from './business-types.controller.js';
import { BusinessTypesService } from './business-types.service.js';
import { DatasetsController } from './datasets.controller.js';
import { LayersController } from './layers.controller.js';
import { LayersRepository } from './layers.repository.js';
import { PlacesController } from './places.controller.js';

@Module({
  imports: [SpatialModule],
  controllers: [BusinessTypesController, DatasetsController, LayersController, PlacesController],
  providers: [BusinessTypesService, LayersRepository],
  exports: [BusinessTypesService],
})
export class CatalogModule {}
