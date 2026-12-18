import { Module } from '@nestjs/common';
import { SpatialModule } from '../spatial/spatial.module.js';
import { BusinessTypesController } from './business-types.controller.js';
import { BusinessTypesService } from './business-types.service.js';
import { DatasetsController } from './datasets.controller.js';
import { LayersController } from './layers.controller.js';
import { LayersRepository } from './layers.repository.js';

@Module({
  imports: [SpatialModule],
  controllers: [BusinessTypesController, DatasetsController, LayersController],
  providers: [BusinessTypesService, LayersRepository],
  exports: [BusinessTypesService],
})
export class CatalogModule {}
