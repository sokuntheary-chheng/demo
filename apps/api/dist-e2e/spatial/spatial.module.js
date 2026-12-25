var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
import { Module } from '@nestjs/common';
import { AreaRepository } from './area.repository.js';
import { DatasetRepository } from './dataset.repository.js';
import { PoiRepository } from './poi.repository.js';
import { PopulationRepository } from './population.repository.js';
import { RoadRepository } from './road.repository.js';
const repositories = [AreaRepository, DatasetRepository, PoiRepository, PopulationRepository, RoadRepository];
let SpatialModule = class SpatialModule {
};
SpatialModule = __decorate([
    Module({ providers: repositories, exports: repositories })
], SpatialModule);
export { SpatialModule };
//# sourceMappingURL=spatial.module.js.map