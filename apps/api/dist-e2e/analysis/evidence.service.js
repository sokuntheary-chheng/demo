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
import { DATASET } from '../spatial/datasets.js';
import { PoiRepository } from '../spatial/poi.repository.js';
import { PopulationRepository } from '../spatial/population.repository.js';
import { RoadRepository } from '../spatial/road.repository.js';
import { CityReferenceService } from './city-reference.service.js';
const COMMERCIAL_CATEGORIES = ['food', 'retail', 'personal_care', 'professional', 'health', 'hospitality'];
export const ROAD_SEARCH_M = 500;
const CONTEXT_LIMIT = 8;
export function commercialSubcategories(places) {
    const taxonomy = places?.metadata.taxonomy;
    return (taxonomy?.subs ?? []).filter((s) => COMMERCIAL_CATEGORIES.includes(s.cat)).map((s) => s.id);
}
let EvidenceService = class EvidenceService {
    pois;
    population;
    roads;
    references;
    constructor(pois, population, roads, references) {
        this.pois = pois;
        this.population = population;
        this.roads = roads;
        this.references = references;
    }
    async collect(at, radiusM, type, datasets) {
        const places = datasets.get(DATASET.places);
        const pop = datasets.get(DATASET.population);
        const roads = datasets.get(DATASET.roads);
        const commercial = this.commercialSubcategories(places);
        const [population, populationReference, target, competition, facilities, accessibility, competitors, magnets] = await Promise.all([
            pop ? this.population.residentsWithin(pop.id, at, radiusM) : Promise.resolve(null),
            pop ? this.references.residents(pop.id, radiusM) : Promise.resolve(null),
            this.countEvidence(places, pop, at, radiusM, type.driverCategories),
            this.countEvidence(places, pop, at, radiusM, type.competitorCategories),
            this.countEvidence(places, pop, at, radiusM, commercial),
            this.accessibility(places, pop, roads, at, radiusM),
            places && type.competitorCategories.length
                ? this.pois.nearestWithin(places.id, at, radiusM, type.competitorCategories, CONTEXT_LIMIT)
                : Promise.resolve([]),
            places && type.driverCategories.length
                ? this.pois.nearestWithin(places.id, at, radiusM, type.driverCategories, CONTEXT_LIMIT)
                : Promise.resolve([]),
        ]);
        return {
            input: { radius: radiusM, typeTuned: type.isTuned, population, populationReference, target, competition, accessibility, facilities },
            context: { competitors, customerMagnets: magnets },
        };
    }
    commercialSubcategories(places) {
        return commercialSubcategories(places);
    }
    async countEvidence(places, pop, at, radiusM, subs) {
        if (!subs.length)
            return { configured: false, count: null, citywideTotal: null, reference: null };
        if (!places)
            return { configured: true, count: null, citywideTotal: null, reference: null };
        const [count, citywideTotal, reference] = await Promise.all([
            this.pois.countWithin(places.id, at, radiusM, subs),
            this.pois.countCitywide(places.id, subs),
            pop ? this.references.placeCounts(places.id, pop.id, subs, radiusM) : Promise.resolve(null),
        ]);
        return { configured: true, count, citywideTotal, reference };
    }
    async accessibility(places, pop, roads, at, radiusM) {
        const [nearest, length, lengthRef, bus, busRef] = await Promise.all([
            roads ? this.roads.nearest(roads.id, at, ROAD_SEARCH_M) : Promise.resolve(undefined),
            roads ? this.roads.lengthWithin(roads.id, at, radiusM) : Promise.resolve(null),
            roads && pop ? this.references.roadLength(roads.id, pop.id, radiusM) : Promise.resolve(null),
            places ? this.pois.countWithin(places.id, at, radiusM, ['bus_stop']) : Promise.resolve(null),
            places && pop ? this.references.placeCounts(places.id, pop.id, ['bus_stop'], radiusM) : Promise.resolve(null),
        ]);
        return {
            road: nearest === undefined ? null : nearest ? { distanceM: nearest.distanceM, classIndex: nearest.classIndex } : { distanceM: null, classIndex: null },
            roadLengthM: length,
            roadLengthReference: lengthRef,
            busCount: bus,
            busReference: busRef,
        };
    }
};
EvidenceService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PoiRepository,
        PopulationRepository,
        RoadRepository,
        CityReferenceService])
], EvidenceService);
export { EvidenceService };
//# sourceMappingURL=evidence.service.js.map