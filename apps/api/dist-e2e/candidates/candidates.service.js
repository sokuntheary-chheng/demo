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
import { checkSelection } from '../coverage/area-selection.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { DATASET } from '../spatial/datasets.js';
import { DatasetRepository } from '../spatial/dataset.repository.js';
import { CandidatesRepository } from './candidates.repository.js';
export const ACCESS_M = 300;
const CACHE_MS = 10 * 60_000;
const CACHE_MAX = 200;
let CandidatesService = class CandidatesService {
    repo;
    datasets;
    prisma;
    cache = new Map();
    constructor(repo, datasets, prisma) {
        this.repo = repo;
        this.datasets = datasets;
        this.prisma = prisma;
    }
    async options(cellM, selection) {
        const current = await this.datasets.current();
        const roads = current.get(DATASET.roads);
        if (!roads)
            throw new ApiError(503, 'roads_missing', 'The road dataset is not loaded.');
        return { cellM, accessM: ACCESS_M, roadsVersion: roads.id, waterVersion: current.get(DATASET.water)?.id ?? null, selection };
    }
    async preview(query, now = Date.now()) {
        const selection = areaSelection(query);
        const key = `${[...selection.districtIds].sort().join(',') || 'city'}|${[...selection.sangkatPcodes].sort().join(',')}:${query.cellM}`;
        const hit = this.cache.get(key);
        if (hit && now - hit.at < CACHE_MS)
            return hit.value;
        await checkSelection(this.prisma, selection);
        const options = await this.options(query.cellM, selection);
        const counts = await this.repo.counts(options);
        if (counts.total === 0)
            throw new ApiError(404, 'area_not_found', 'This district was not found.');
        const value = {
            cellM: query.cellM,
            accessM: ACCESS_M,
            ...counts,
            waterChecked: options.waterVersion !== null,
        };
        if (this.cache.size >= CACHE_MAX)
            this.cache.delete(this.cache.keys().next().value);
        this.cache.set(key, { at: now, value });
        return value;
    }
    async cells(query) {
        return this.repo.cells(await this.options(query.cellM, areaSelection(query)));
    }
};
CandidatesService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [CandidatesRepository,
        DatasetRepository,
        PrismaService])
], CandidatesService);
export { CandidatesService };
//# sourceMappingURL=candidates.service.js.map