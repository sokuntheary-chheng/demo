import { Injectable } from '@nestjs/common';
import type { CountEvidence, ScoringInput } from '@where2open/scoring';
import type { DatasetInfo, Point } from '../spatial/datasets.js';
import { DATASET } from '../spatial/datasets.js';
import { PoiRepository, type NearbyPlace } from '../spatial/poi.repository.js';
import { PopulationRepository } from '../spatial/population.repository.js';
import { RoadRepository } from '../spatial/road.repository.js';
import { CityReferenceService } from './city-reference.service.js';

const COMMERCIAL_CATEGORIES = ['food', 'retail', 'personal_care', 'professional', 'health', 'hospitality'];
export const ROAD_SEARCH_M = 500;
const CONTEXT_LIMIT = 8;

/** Sub-categories of the shops, services and places to eat that make a street commercially busy. */
export function commercialSubcategories(places: DatasetInfo | undefined): string[] {
  const taxonomy = places?.metadata.taxonomy as { subs?: Array<{ id: string; cat: string }> } | undefined;
  return (taxonomy?.subs ?? []).filter((s) => COMMERCIAL_CATEGORIES.includes(s.cat)).map((s) => s.id);
}

export interface BusinessTypeSpec {
  isTuned: boolean;
  competitorCategories: string[];
  driverCategories: string[];
}

export interface Evidence {
  input: ScoringInput;
  context: { competitors: NearbyPlace[]; customerMagnets: NearbyPlace[] };
}

@Injectable()
export class EvidenceService {
  constructor(
    private readonly pois: PoiRepository,
    private readonly population: PopulationRepository,
    private readonly roads: RoadRepository,
    private readonly references: CityReferenceService,
  ) {}

  async collect(at: Point, radiusM: number, type: BusinessTypeSpec, datasets: Map<string, DatasetInfo>): Promise<Evidence> {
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

  private commercialSubcategories(places: DatasetInfo | undefined): string[] {
    return commercialSubcategories(places);
  }

  private async countEvidence(
    places: DatasetInfo | undefined,
    pop: DatasetInfo | undefined,
    at: Point,
    radiusM: number,
    subs: string[],
  ): Promise<CountEvidence> {
    if (!subs.length) return { configured: false, count: null, citywideTotal: null, reference: null };
    if (!places) return { configured: true, count: null, citywideTotal: null, reference: null };
    const [count, citywideTotal, reference] = await Promise.all([
      this.pois.countWithin(places.id, at, radiusM, subs),
      this.pois.countCitywide(places.id, subs),
      pop ? this.references.placeCounts(places.id, pop.id, subs, radiusM) : Promise.resolve(null),
    ]);
    return { configured: true, count, citywideTotal, reference };
  }

  private async accessibility(
    places: DatasetInfo | undefined,
    pop: DatasetInfo | undefined,
    roads: DatasetInfo | undefined,
    at: Point,
    radiusM: number,
  ): Promise<ScoringInput['accessibility']> {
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
}
