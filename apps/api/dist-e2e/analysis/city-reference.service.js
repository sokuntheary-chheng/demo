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
import { cityReference, MODEL_VERSION } from '@where2open/scoring';
import { PrismaService } from '../prisma/prisma.service.js';
import { PoiRepository } from '../spatial/poi.repository.js';
import { PopulationRepository } from '../spatial/population.repository.js';
import { RoadRepository } from '../spatial/road.repository.js';
import { sampleResidentWeighted } from '../spatial/sampling.js';
export const SAMPLE_SIZE = 400;
const MIN_RESIDENTS = 5;
export function referenceKey(d) {
    const v = d.datasetVersions;
    return [
        MODEL_VERSION,
        d.metric,
        [...d.subcategories].sort().join(',') || '-',
        d.radiusM,
        `places=${v.places ?? '-'}`,
        `population=${v.population}`,
        `roads=${v.roads ?? '-'}`,
    ].join('|');
}
let CityReferenceService = class CityReferenceService {
    prisma;
    pois;
    population;
    roads;
    samples = new Map();
    references = new Map();
    constructor(prisma, pois, population, roads) {
        this.prisma = prisma;
        this.pois = pois;
        this.population = population;
        this.roads = roads;
    }
    sample(populationVersionId) {
        let p = this.samples.get(populationVersionId);
        if (!p) {
            p = this.population
                .inhabitedCells(populationVersionId, MIN_RESIDENTS)
                .then((cells) => sampleResidentWeighted(cells, SAMPLE_SIZE));
            this.samples.set(populationVersionId, p);
        }
        return p;
    }
    resolve(descriptor, compute) {
        const key = referenceKey(descriptor);
        let p = this.references.get(key);
        if (!p) {
            p = this.loadOrCompute(key, descriptor, compute).catch((error) => {
                this.references.delete(key);
                throw error;
            });
            this.references.set(key, p);
        }
        return p;
    }
    async loadOrCompute(key, descriptor, compute) {
        const stored = await this.prisma.cityReference.findUnique({ where: { key } });
        if (stored) {
            return { p10: stored.p10, p50: stored.p50, p75: stored.p75, p90: stored.p90, p98: stored.p98, n: stored.n };
        }
        const ref = await compute();
        if (ref) {
            const data = {
                key,
                modelVersion: MODEL_VERSION,
                metric: descriptor.metric,
                subcategories: descriptor.subcategories,
                radiusM: descriptor.radiusM,
                datasetVersions: descriptor.datasetVersions,
                sampleSize: SAMPLE_SIZE,
                ...ref,
            };
            await this.prisma.cityReference.upsert({ where: { key }, create: data, update: {} });
        }
        return ref;
    }
    placeCounts(placesVersionId, populationVersionId, subcategories, radiusM) {
        const descriptor = {
            metric: 'places',
            subcategories,
            radiusM,
            datasetVersions: { places: placesVersionId, population: populationVersionId },
        };
        return this.resolve(descriptor, async () => {
            const points = await this.sample(populationVersionId);
            return cityReference(await this.pois.countsAround(placesVersionId, points, radiusM, subcategories));
        });
    }
    roadLength(roadsVersionId, populationVersionId, radiusM) {
        const descriptor = {
            metric: 'roadLength',
            subcategories: [],
            radiusM,
            datasetVersions: { roads: roadsVersionId, population: populationVersionId },
        };
        return this.resolve(descriptor, async () => {
            const points = await this.sample(populationVersionId);
            return cityReference(await this.roads.lengthsAround(roadsVersionId, points, radiusM));
        });
    }
    residents(populationVersionId, radiusM) {
        const descriptor = {
            metric: 'population',
            subcategories: [],
            radiusM,
            datasetVersions: { population: populationVersionId },
        };
        return this.resolve(descriptor, async () => {
            const points = await this.sample(populationVersionId);
            return cityReference(await this.population.residentsAround(populationVersionId, points, radiusM));
        });
    }
};
CityReferenceService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService,
        PoiRepository,
        PopulationRepository,
        RoadRepository])
], CityReferenceService);
export { CityReferenceService };
//# sourceMappingURL=city-reference.service.js.map