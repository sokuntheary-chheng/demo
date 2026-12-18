import { Injectable } from '@nestjs/common';
import { cityReference, MODEL_VERSION, type CityReference } from '@where2open/scoring';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Point } from '../spatial/datasets.js';
import { PoiRepository } from '../spatial/poi.repository.js';
import { PopulationRepository } from '../spatial/population.repository.js';
import { RoadRepository } from '../spatial/road.repository.js';
import { sampleResidentWeighted } from '../spatial/sampling.js';

export const SAMPLE_SIZE = 400;
const MIN_RESIDENTS = 5;

export interface ReferenceDescriptor {
  metric: 'places' | 'roadLength' | 'population';
  subcategories: string[];
  radiusM: number;
  datasetVersions: { places?: string; population: string; roads?: string };
}

export function referenceKey(d: ReferenceDescriptor): string {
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

/**
 * City reference percentiles (ADR-0005): a factor is scaled against the inhabited city itself, per radius.
 * Each reference is stored in `city_references`, keyed by model version, dataset versions, metric and radius, so a
 * stored analysis can always be reproduced and no radius reuses another radius's reference (D-29).
 * An in-memory layer avoids repeated database reads.
 */
@Injectable()
export class CityReferenceService {
  private readonly samples = new Map<string, Promise<Point[]>>();
  private readonly references = new Map<string, Promise<CityReference | null>>();

  constructor(
    private readonly prisma: PrismaService,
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

  private resolve(descriptor: ReferenceDescriptor, compute: () => Promise<CityReference | null>): Promise<CityReference | null> {
    const key = referenceKey(descriptor);
    let p = this.references.get(key);
    if (!p) {
      p = this.loadOrCompute(key, descriptor, compute).catch((error: unknown) => {
        this.references.delete(key);
        throw error;
      });
      this.references.set(key, p);
    }
    return p;
  }

  private async loadOrCompute(
    key: string,
    descriptor: ReferenceDescriptor,
    compute: () => Promise<CityReference | null>,
  ): Promise<CityReference | null> {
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
        datasetVersions: descriptor.datasetVersions as unknown as Prisma.InputJsonValue,
        sampleSize: SAMPLE_SIZE,
        ...ref,
      };
      await this.prisma.cityReference.upsert({ where: { key }, create: data, update: {} });
    }
    return ref;
  }

  placeCounts(
    placesVersionId: string,
    populationVersionId: string,
    subcategories: string[],
    radiusM: number,
  ): Promise<CityReference | null> {
    const descriptor: ReferenceDescriptor = {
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

  roadLength(roadsVersionId: string, populationVersionId: string, radiusM: number): Promise<CityReference | null> {
    const descriptor: ReferenceDescriptor = {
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

  /** Residents within the radius across the resident-weighted city sample. */
  residents(populationVersionId: string, radiusM: number): Promise<CityReference | null> {
    const descriptor: ReferenceDescriptor = {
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
}
