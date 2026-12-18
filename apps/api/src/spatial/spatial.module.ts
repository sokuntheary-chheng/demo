import { Module } from '@nestjs/common';
import { AreaRepository } from './area.repository.js';
import { DatasetRepository } from './dataset.repository.js';
import { PoiRepository } from './poi.repository.js';
import { PopulationRepository } from './population.repository.js';
import { RoadRepository } from './road.repository.js';

const repositories = [AreaRepository, DatasetRepository, PoiRepository, PopulationRepository, RoadRepository];

@Module({ providers: repositories, exports: repositories })
export class SpatialModule {}
