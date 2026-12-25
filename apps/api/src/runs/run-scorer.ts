import { Injectable } from '@nestjs/common';
import {
  combineExact,
  FACTOR_KEYS,
  scoreFactors,
  type CountEvidence,
  type FactorKey,
  type ScoringInput,
} from '@where2open/scoring';
import { CityReferenceService } from '../analysis/city-reference.service.js';
import { commercialSubcategories } from '../analysis/evidence.service.js';
import type { ResolvedBusinessType } from '../catalog/business-types.service.js';
import { DATASET, type DatasetInfo, type Point } from '../spatial/datasets.js';
import { PoiRepository } from '../spatial/poi.repository.js';
import { PopulationRepository } from '../spatial/population.repository.js';
import { RoadRepository } from '../spatial/road.repository.js';

const CHUNK = 400;
const ROAD_SEARCH_M = 500;

export interface ScoredCell {
  index: number;
  lng: number;
  lat: number;
  values: Record<FactorKey, number | null>;
  /** Unrounded 0 to 100, so thousands of cells rank without ties. The engine shows it rounded. */
  score: number | null;
  /** The figures the factors were computed from, at the run radius. */
  counts: CellCounts;
}

export interface CellCounts {
  residents: number;
  competitors: number | null;
  magnets: number | null;
  commercialPlaces: number;
  busStops: number;
  roadLengthM: number;
  /** Null when no major road lies within the search distance. */
  roadDistanceM: number | null;
}

export interface ScoreHooks {
  /** Called after each chunk with the number of cells done, so the run can report progress. */
  onChunk: (done: number, total: number) => Promise<void>;
}

const unconfigured: CountEvidence = { configured: false, count: null, citywideTotal: null, reference: null };

/**
 * Scores every candidate cell with the same evidence and the same engine as a single point (EvidenceService), but
 * reads the database in batches of cells instead of one query per cell. The back-test uses the same batch queries.
 */
@Injectable()
export class RunScorer {
  constructor(
    private readonly pois: PoiRepository,
    private readonly population: PopulationRepository,
    private readonly roads: RoadRepository,
    private readonly references: CityReferenceService,
  ) {}

  async scoreCells(
    points: Point[],
    type: ResolvedBusinessType,
    radiusM: number,
    datasets: Map<string, DatasetInfo>,
    hooks: ScoreHooks,
  ): Promise<ScoredCell[]> {
    const places = datasets.get(DATASET.places);
    const pop = datasets.get(DATASET.population);
    const roads = datasets.get(DATASET.roads);
    if (!places || !pop || !roads) throw new Error('datasets_missing');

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

    const out: ScoredCell[] = [];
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
        const input: ScoringInput = {
          radius: radiusM,
          typeTuned: type.isTuned,
          population: residents[k],
          populationReference: popRef,
          target: targets ? { configured: true, count: targets[k], citywideTotal: driversTotal, reference: targetRef } : unconfigured,
          competition: competitors
            ? { configured: true, count: competitors[k], citywideTotal: competitorsTotal, reference: competitionRef }
            : unconfigured,
          accessibility: {
            road: nearest[k] ? { distanceM: nearest[k]!.distanceM, classIndex: nearest[k]!.classIndex } : { distanceM: null, classIndex: null },
            roadLengthM: lengths[k],
            roadLengthReference: lengthRef,
            busCount: buses[k],
            busReference: busRef,
          },
          facilities: { configured: true, count: facilities[k], citywideTotal: null, reference: facilityRef },
        };
        const factors = scoreFactors(input);
        const values = Object.fromEntries(FACTOR_KEYS.map((key) => [key, factors[key].value])) as Record<FactorKey, number | null>;
        const counts: CellCounts = {
          residents: Math.round(residents[k]),
          competitors: competitors ? competitors[k] : null,
          magnets: targets ? targets[k] : null,
          commercialPlaces: facilities[k],
          busStops: buses[k],
          roadLengthM: Math.round(lengths[k]),
          roadDistanceM: nearest[k] ? Math.round(nearest[k]!.distanceM) : null,
        };
        out.push({ index: start + k, lng: point.lng, lat: point.lat, values, score: combineExact(values, type.weights), counts });
      });
      await hooks.onChunk(Math.min(start + CHUNK, points.length), points.length);
    }
    return out;
  }
}
