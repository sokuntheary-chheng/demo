var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
import { Controller, Get, Query } from '@nestjs/common';
import { z } from 'zod';
import { ApiError } from '../common/api-error.js';
import { parseOrThrow } from '../common/zod.js';
import { DatasetRepository } from '../spatial/dataset.repository.js';
import { DATASET } from '../spatial/datasets.js';
import { LayersRepository } from './layers.repository.js';
const querySchema = z.object({
    q: z.string().trim().min(2).max(80),
    limit: z.coerce.number().int().min(1).max(10).default(8),
});
let PlacesController = class PlacesController {
    layers;
    datasets;
    constructor(layers, datasets) {
        this.layers = layers;
        this.datasets = datasets;
    }
    async search(rawQuery) {
        const query = parseOrThrow(querySchema, rawQuery);
        const info = (await this.datasets.current()).get(DATASET.places);
        if (!info)
            throw new ApiError(503, 'dataset_unavailable', `The ${DATASET.places} dataset is not loaded.`);
        const items = await this.layers.searchPlaces(info.id, query.q, query.limit);
        return {
            items,
            meta: {
                class: 'open',
                source: info.sourceName,
                licence: info.licenseName,
                version: info.versionLabel,
                retrievedAt: info.retrievedAt.toISOString().slice(0, 10),
            },
        };
    }
};
__decorate([
    Get('search'),
    __param(0, Query()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], PlacesController.prototype, "search", null);
PlacesController = __decorate([
    Controller('places'),
    __metadata("design:paramtypes", [LayersRepository,
        DatasetRepository])
], PlacesController);
export { PlacesController };
//# sourceMappingURL=places.controller.js.map