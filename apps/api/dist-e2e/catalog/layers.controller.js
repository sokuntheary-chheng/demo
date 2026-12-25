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
import { Controller, Get, Param, Query } from '@nestjs/common';
import { z } from 'zod';
import { ApiError } from '../common/api-error.js';
import { parseOrThrow } from '../common/zod.js';
import { DatasetRepository } from '../spatial/dataset.repository.js';
import { DATASET } from '../spatial/datasets.js';
import { BusinessTypesService } from './business-types.service.js';
import { LayersRepository } from './layers.repository.js';
const LAYERS = ['pois', 'competitors', 'khans', 'sangkats', 'popgrid', 'roads', 'streets'];
const SANGKAT_POPULATION_NOTE = 'Population per sangkat is a model estimate (WorldPop 2020), not a census count.';
const STREETS_NOTE = 'Small streets are shown on the map only. They are never used in a score.';
const MAX_SPAN_DEGREES = 1;
const MAX_LIMIT = 5000;
const querySchema = z.object({
    bbox: z.string().optional(),
    limit: z.coerce.number().int().min(1).max(MAX_LIMIT).default(2000),
    subcategories: z.string().max(500).optional(),
    businessType: z.string().max(100).optional(),
});
function parseBBox(raw) {
    if (!raw)
        throw new ApiError(422, 'bbox_required', 'This layer needs bbox=minLng,minLat,maxLng,maxLat.');
    const parts = raw.split(',').map(Number);
    const [west, south, east, north] = parts;
    const valid = parts.length === 4 &&
        parts.every(Number.isFinite) &&
        west >= -180 && east <= 180 && south >= -90 && north <= 90 &&
        west < east && south < north;
    if (!valid)
        throw new ApiError(422, 'bbox_invalid', 'bbox must be minLng,minLat,maxLng,maxLat in degrees.');
    if (east - west > MAX_SPAN_DEGREES || north - south > MAX_SPAN_DEGREES) {
        throw new ApiError(422, 'bbox_too_large', `bbox may span at most ${MAX_SPAN_DEGREES} degree.`);
    }
    return { west, south, east, north };
}
let LayersController = class LayersController {
    layers;
    datasets;
    types;
    constructor(layers, datasets, types) {
        this.layers = layers;
        this.datasets = datasets;
        this.types = types;
    }
    async get(name, rawQuery) {
        if (!LAYERS.includes(name)) {
            throw new ApiError(404, 'layer_not_found', `Unknown layer "${name}". Available: ${LAYERS.join(', ')}.`);
        }
        const query = parseOrThrow(querySchema, rawQuery);
        const current = await this.datasets.current();
        const need = (key) => {
            const d = current.get(key);
            if (!d)
                throw new ApiError(503, 'dataset_unavailable', `The ${key} dataset is not loaded.`);
            return d;
        };
        let features;
        let dataset;
        switch (name) {
            case 'khans':
                dataset = DATASET.khans;
                features = await this.layers.khans(need(dataset).id);
                break;
            case 'sangkats':
                dataset = DATASET.sangkats;
                features = await this.layers.sangkats(need(dataset).id);
                break;
            case 'popgrid':
                dataset = DATASET.population;
                features = await this.layers.popgrid(need(dataset).id, parseBBox(query.bbox), query.limit);
                break;
            case 'roads':
                dataset = DATASET.roads;
                features = await this.layers.roads(need(dataset).id, parseBBox(query.bbox), query.limit);
                break;
            case 'streets':
                dataset = DATASET.streets;
                features = await this.layers.roads(need(dataset).id, parseBBox(query.bbox), query.limit);
                break;
            case 'competitors': {
                if (!query.businessType)
                    throw new ApiError(422, 'business_type_required', 'The competitors layer needs businessType=<id>.');
                const type = await this.types.resolve(query.businessType);
                dataset = DATASET.places;
                features = await this.layers.pois(need(dataset).id, parseBBox(query.bbox), type.competitorCategories, query.limit);
                break;
            }
            default: {
                dataset = DATASET.places;
                const subs = query.subcategories ? query.subcategories.split(',').map((s) => s.trim()).filter(Boolean) : null;
                features = await this.layers.pois(need(dataset).id, parseBBox(query.bbox), subs, query.limit);
            }
        }
        const info = current.get(dataset);
        return {
            type: 'FeatureCollection',
            features,
            meta: {
                layer: name,
                count: features.length,
                truncated: features.length >= query.limit,
                class: 'open',
                source: info.sourceName,
                licence: info.licenseName,
                version: info.versionLabel,
                retrievedAt: info.retrievedAt.toISOString().slice(0, 10),
                ...(name === 'sangkats' ? { populationNote: SANGKAT_POPULATION_NOTE } : {}),
                ...(name === 'streets' ? { displayOnly: true, note: STREETS_NOTE } : {}),
            },
        };
    }
};
__decorate([
    Get(':name'),
    __param(0, Param('name')),
    __param(1, Query()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], LayersController.prototype, "get", null);
LayersController = __decorate([
    Controller('layers'),
    __metadata("design:paramtypes", [LayersRepository,
        DatasetRepository,
        BusinessTypesService])
], LayersController);
export { LayersController };
//# sourceMappingURL=layers.controller.js.map