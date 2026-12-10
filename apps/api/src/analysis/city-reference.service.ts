import { Injectable } from '@nestjs/common';
import { cityReference, type CityReference } from '@where2open/scoring';
import type { Point } from '../spatial/datasets.js';
import { PoiRepository } from '../spatial/poi.repository.js';
import { PopulationRepository } from '../spatial/population.repository.js';
import { RoadRepository } from '../spatial/road.repository.js';
import { sampleResidentWeighted } from '../spatial/sampling.js';

const SAMPLE_SIZE = 400;
const MIN_RESIDENTS = 5;

/**
 * City reference percentiles (ADR-0005): the factor is scaled against the inhabited city itself.
 * Computed once per dataset version, radius and metric, then cached in memory.
 */
@Injectable()
export class CityReferenceService {
  private readonly samples = new Map<string, Promise<Point[]>>();
  private readonly references = new Map<string, Promise<CityReference | null>>();

  constructor(
    private readonly pois: PoiRepository,
    private readonly population: PopulationRepository,
    private readonly roads: RoadRepository,
  ) {}

  private sample(populationVersionId: string): Promise<Point[]> {
    let p = this.samples.get(populationVersionId);
    if (!p) {
      p = this.population
        .inhabitedCells(populationVersionId, MIN_RESIDENTS)
        .then((cells) => sampleResidentWeighted(cells, SAMPLE_SIZE));
      this.samples.set(populationVersionId, p);
    }
    return p;
  }

  private memo(key: string, compute: () => Promise<CityReference | null>): Promise<CityReference | null> {
    let p = this.references.get(key);
    if (!p) {
      p = compute().catch((error: unknown) => {
        this.references.delete(key);
        throw error;
      });
      this.references.set(key, p);
    }
    return p;
  }

  placeCounts(
    placesVersionId: string,
    populationVersionId: string,
    subcategories: string[],
    radiusM: number,
  ): Promise<CityReference | null> {
    const key = `places|${placesVersionId}|${populationVersionId}|${[...subcategories].sort().join(',')}|${radiusM}`;
    return this.memo(key, async () => {
      const points = await this.sample(populationVersionId);
      return cityReference(await this.pois.countsAround(placesVersionId, points, radiusM, subcategories));
    });
  }

  roadLength(roadsVersionId: string, populationVersionId: string, radiusM: number): Promise<CityReference | null> {
    const key = `roads|${roadsVersionId}|${populationVersionId}|${radiusM}`;
    return this.memo(key, async () => {
      const points = await this.sample(populationVersionId);
      return cityReference(await this.roads.lengthsAround(roadsVersionId, points, radiusM));
    });
  }
}
