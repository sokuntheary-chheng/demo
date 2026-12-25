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
import { combineExact, FACTOR_KEYS, scoreFactors, } from '@where2open/scoring';
import { CityReferenceService } from '../analysis/city-reference.service.js';
import { commercialSubcategories } from '../analysis/evidence.service.js';
import { DATASET } from '../spatial/datasets.js';
import { PoiRepository } from '../spatial/poi.repository.js';
import { PopulationRepository } from '../spatial/population.repository.js';
import { RoadRepository } from '../spatial/road.repository.js';
const CHUNK = 400;
const ROAD_SEARCH_M = 500;
const unconfigured = { configured: false, count: null, citywideTotal: null, reference: null };
let RunScorer = class RunScorer {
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
    async scoreCells(points, type, radiusM, datasets, hooks) {
        const places = datasets.get(DATASET.places);
        const pop = datasets.get(DATASET.population);
        const roads = datasets.get(DATASET.roads);
        if (!places || !pop || !roads)
            throw new Error('datasets_missing');
        const commercial = commercialSubcategories(places);
        const { driverCategories, competitorCategories } = type;
        const [popRef, targetRef, competitionRef, facilityRef, busRef, lengthRef, driversTotal, competitorsTotal] = await Promise.all([
            this.references.residents(pop.id, radiusM),
            driverCategories.length ? this.references.placeCounts(places.id, pop.id, driverCategories, radiusM) : null,
            competitorCategories.length ? this.references.placeCounts(places.id, pop.id, competitorCategories, radiusM) : null,
            this.references.placeCounts(places.id, pop.id, commercial, radiusM),
            this.references.placeCounts(places.id, pop.id, ['bus_stop'], radiusM),
            this.references.roadLength(roads.id, pop.id, radiusM),
            driverCategories.length ? this.pois.countCitywide(places.id, driverCategories) : null,
            competitorCategories.length ? this.pois.countCitywide(places.id, competitorCategories) : null,
        ]);
        const out = [];
        for (let start = 0; start < points.length; start += CHUNK) {
            const part = points.slice(start, start + CHUNK);
            const [residents, targets, competitors, facilities, buses, lengths, nearest] = await Promise.all([
                this.population.residentsAround(pop.id, part, radiusM),
                driverCategories.length ? this.pois.countsAround(places.id, part, radiusM, driverCategories) : null,
                competitorCategories.length ? this.pois.countsAround(places.id, part, radiusM, competitorCategories) : null,
                this.pois.countsAround(places.id, part, radiusM, commercial),
                this.pois.countsAround(places.id, part, radiusM, ['bus_stop']),
                this.roads.lengthsAround(roads.id, part, radiusM),
                this.roads.nearestAround(roads.id, part, ROAD_SEARCH_M),
            ]);
            part.forEach((point, k) => {
                const input = {
                    radius: radiusM,
                    typeTuned: type.isTuned,
                    population: residents[k],
                    populationReference: popRef,
                    target: targets ? { configured: true, count: targets[k], citywideTotal: driversTotal, reference: targetRef } : unconfigured,
                    competition: competitors
                        ? { configured: true, count: competitors[k], citywideTotal: competitorsTotal, reference: competitionRef }
                        : unconfigured,
                    accessibility: {
                        road: nearest[k] ? { distanceM: nearest[k].distanceM, classIndex: nearest[k].classIndex } : { distanceM: null, classIndex: null },
                        roadLengthM: lengths[k],
                        roadLengthReference: lengthRef,
                        busCount: buses[k],
                        busReference: busRef,
                    },
                    facilities: { configured: true, count: facilities[k], citywideTotal: null, reference: facilityRef },
                };
                const factors = scoreFactors(input);
                const values = Object.fromEntries(FACTOR_KEYS.map((key) => [key, factors[key].value]));
                const counts = {
                    residents: Math.round(residents[k]),
                    competitors: competitors ? competitors[k] : null,
                    magnets: targets ? targets[k] : null,
                    commercialPlaces: facilities[k],
                    busStops: buses[k],
                    roadLengthM: Math.round(lengths[k]),
                    roadDistanceM: nearest[k] ? Math.round(nearest[k].distanceM) : null,
                };
                out.push({ index: start + k, lng: point.lng, lat: point.lat, values, score: combineExact(values, type.weights), counts });
            });
            await hooks.onChunk(Math.min(start + CHUNK, points.length), points.length);
        }
        return out;
    }
};
RunScorer = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PoiRepository,
        PopulationRepository,
        RoadRepository,
        CityReferenceService])
], RunScorer);
export { RunScorer };
//# sourceMappingURL=run-scorer.js.map