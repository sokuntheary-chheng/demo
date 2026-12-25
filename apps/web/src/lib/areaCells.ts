import type { RunCellsView } from '@where2open/contracts';
import { combineExact, distanceM, selectSpaced, type FactorKey, type Weights } from '@where2open/scoring';
import { cellFactors } from './rerank';

/** One scored area (a 250 m grid cell). It is a place on the map, never a property that is on offer. */
export interface Area {
  index: number;
  lng: number;
  lat: number;
  score: number;
  factors: Record<FactorKey, number | null>;
  residents: number | null;
  competitors: number | null;
  magnets: number | null;
  commercialPlaces: number | null;
  busStops: number | null;
  roadLengthM: number | null;
  roadDistanceM: number | null;
  khanCode: string | null;
  sangkatPcode: string | null;
}

export type Tier = 'strong' | 'good' | 'fair' | 'weak';

export const TIERS: Tier[] = ['strong', 'good', 'fair', 'weak'];

export const SORT_KEYS = ['score', 'residents', 'competitors', 'magnets', 'commercialPlaces', 'busStops', 'roadDistanceM'] as const;

export type SortKey = (typeof SORT_KEYS)[number];

const FEWER_IS_FIRST: SortKey[] = ['competitors', 'roadDistanceM'];

export interface AreaFilters {
  khan: string | null;
  minScore: number | null;
  minResidents: number | null;
  maxCompetitors: number | null;
}

export const NO_FILTERS: AreaFilters = { khan: null, minScore: null, minResidents: null, maxCompetitors: null };

/** Colour bands for reading a 0 to 100 score at a glance. They are a visual aid and change no score. */
export function tierOf(score: number): Tier {
  if (score >= 80) return 'strong';
  if (score >= 60) return 'good';
  if (score >= 40) return 'fair';
  return 'weak';
}

export function toAreas(view: RunCellsView): Area[] {
  return view.cells.flatMap((row) => {
    const [index, lng, lat] = row;
    const factors = cellFactors(row);
    // An API older than this page sends no score column, so the factors are combined the way the server does it.
    const score = row[8] === undefined ? combineExact(factors, view.weights as unknown as Weights) : row[8];
    const [residents, competitors, magnets, commercialPlaces, busStops, roadLengthM, roadDistanceM] = [
      row[9], row[10], row[11], row[12], row[13], row[14], row[15],
    ];
    if (score === null) return [];
    return [
      {
        index, lng, lat, score, factors, residents, competitors, magnets, commercialPlaces, busStops,
        roadLengthM, roadDistanceM, khanCode: row[16] ?? null, sangkatPcode: row[17] ?? null,
      },
    ];
  });
}

/** A filter on a figure drops the areas where that figure is unknown: unknown is never counted as zero. */
export function filterAreas(areas: Area[], f: AreaFilters): Area[] {
  return areas.filter(
    (a) =>
      (f.khan === null || a.khanCode === f.khan) &&
      (f.minScore === null || a.score >= f.minScore) &&
      (f.minResidents === null || (a.residents !== null && a.residents >= f.minResidents)) &&
      (f.maxCompetitors === null || (a.competitors !== null && a.competitors <= f.maxCompetitors)),
  );
}

/**
 * The first `count` areas in the chosen order, at least `minDistM` apart, so the list shows different places and not one
 * hot spot. With the score order this gives the same first ten as the server's stored top sites.
 */
export function rankAreas(
  areas: Area[],
  sort: SortKey,
  count: number,
  minDistM: number,
  notNear: { lng: number; lat: number } | null = null,
): Area[] {
  const direction = FEWER_IS_FIRST.includes(sort) ? -1 : 1;
  const candidates = areas.flatMap((area) => {
    const value = area[sort];
    if (value === null || (notNear && distanceM(area, notNear) < minDistM)) return [];
    return [{ area, lng: area.lng, lat: area.lat, score: value * direction }];
  });
  return selectSpaced(candidates, count, minDistM).map((c) => c.area);
}

/** Number of areas in each ten-point band, 0 to 9 up to 90 to 100. */
export function histogram(areas: Area[]): number[] {
  const bins = new Array<number>(10).fill(0);
  for (const a of areas) bins[Math.min(9, Math.max(0, Math.floor(a.score / 10)))]! += 1;
  return bins;
}

export interface KhanCount extends Record<Tier, number> {
  khan: string | null;
  total: number;
}

export function byKhan(areas: Area[]): KhanCount[] {
  const groups = new Map<string | null, KhanCount>();
  for (const a of areas) {
    const g = groups.get(a.khanCode) ?? { khan: a.khanCode, total: 0, strong: 0, good: 0, fair: 0, weak: 0 };
    g.total += 1;
    g[tierOf(a.score)] += 1;
    groups.set(a.khanCode, g);
  }
  return [...groups.values()].sort((a, b) => Number(a.khan === null) - Number(b.khan === null) || b.strong - a.strong || b.total - a.total);
}
