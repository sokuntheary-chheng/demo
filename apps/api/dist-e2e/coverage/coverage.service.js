var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Injectable } from '@nestjs/common';
import { areaSelection } from '@where2open/contracts';
import { ApiError } from '../common/api-error.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { DATASET } from '../spatial/datasets.js';
import { DatasetRepository } from '../spatial/dataset.repository.js';
import { checkSelection } from './area-selection.js';
import { CoverageRepository } from './coverage.repository.js';
import { classify } from './coverage.rules.js';
const KEY_TO_DATASET = {
    places: DATASET.places,
    roads: DATASET.roads,
    population: DATASET.population,
    water: DATASET.water,
};
let CoverageService = class CoverageService {
    repo;
    datasets;
    prisma;
    constructor(repo, datasets, prisma) {
        this.repo = repo;
        this.datasets = datasets;
        this.prisma = prisma;
    }
    async coverage(query, now = new Date()) {
        const selection = areaSelection(query);
        const names = await checkSelection(this.prisma, selection);
        const areaName = names.length ? names.join(', ') : 'Phnom Penh';
        let competitorCategories = null;
        if (query.businessTypeId) {
            const type = await this.prisma.businessCategory.findUnique({
                where: { slug: query.businessTypeId },
                select: { competitorCategories: true },
            });
            if (!type)
                throw new ApiError(404, 'business_type_not_found', `Unknown business type "${query.businessTypeId}".`);
            competitorCategories = type.competitorCategories;
        }
        const current = await this.datasets.current();
        const versions = {
            places: current.get(DATASET.places)?.id ?? null,
            roads: current.get(DATASET.roads)?.id ?? null,
            population: current.get(DATASET.population)?.id ?? null,
            water: current.get(DATASET.water)?.id ?? null,
        };
        const counts = await this.repo.counts(versions, competitorCategories, selection);
        const meta = {};
        for (const key of Object.keys(KEY_TO_DATASET)) {
            const info = current.get(KEY_TO_DATASET[key]);
            if (info)
                meta[key] = { retrievedAt: info.retrievedAt, licence: info.licenseName };
        }
        if (meta.places)
            meta.competitors = meta.places;
        const result = classify({
            places: counts.places,
            roadsKm: counts.roadsKm,
            population: counts.population,
            waterBodies: counts.waterBodies,
            competitors: counts.competitors,
        }, meta, now);
        return {
            area: { id: selection.districtIds.length === 1 ? selection.districtIds[0] : null, name: areaName, areaKm2: Math.round(counts.areaKm2 * 10) / 10 },
            ...result,
        };
    }
};
CoverageService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [CoverageRepository,
        DatasetRepository,
        PrismaService])
], CoverageService);
export { CoverageService };
//# sourceMappingURL=coverage.service.js.map