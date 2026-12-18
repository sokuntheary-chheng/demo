import type { CoverageDataset, CoverageKey, CoverageLevel, CoverageStatus, CoverageView } from '@where2open/contracts';

/** Heuristic thresholds for "is there enough open data here to trust a comparison". They are not statistics. */
export const THRESHOLDS = {
  places: 30,
  roadsKm: 5,
  population: 5000,
  competitors: 5,
  staleDays: 365,
} as const;

export interface CoverageCounts {
  places: number;
  roadsKm: number;
  population: number;
  /** null when the water dataset has not been loaded at all. */
  waterBodies: number | null;
  /** null when no business type was chosen. */
  competitors: number | null;
}

export interface DatasetMeta {
  retrievedAt: Date | null;
  licence: string | null;
}

export type CoverageMeta = Partial<Record<CoverageKey, DatasetMeta>>;

function level3(count: number, enough: number): CoverageStatus {
  return count <= 0 ? 'missing' : count < enough ? 'thin' : 'ok';
}

export function classify(
  counts: CoverageCounts,
  meta: CoverageMeta,
  now: Date,
): Pick<CoverageView, 'level' | 'datasets' | 'missing' | 'notes'> {
  const entries: Array<[CoverageKey, CoverageStatus, number, CoverageDataset['unit']]> = [
    ['places', level3(counts.places, THRESHOLDS.places), counts.places, 'places'],
    ['roads', level3(counts.roadsKm, THRESHOLDS.roadsKm), Math.round(counts.roadsKm * 10) / 10, 'km'],
    ['population', level3(counts.population, THRESHOLDS.population), Math.round(counts.population), 'people'],
    ['water', counts.waterBodies === null ? 'missing' : 'ok', counts.waterBodies ?? 0, 'bodies'],
  ];
  if (counts.competitors !== null) {
    entries.push(['competitors', level3(counts.competitors, THRESHOLDS.competitors), counts.competitors, 'places']);
  }

  const datasets: CoverageDataset[] = entries.map(([key, status, count, unit]) => ({
    key,
    status,
    count,
    unit,
    retrievedAt: meta[key]?.retrievedAt?.toISOString() ?? null,
    licence: meta[key]?.licence ?? null,
  }));

  const stale = datasets.some((d) => {
    const at = meta[d.key]?.retrievedAt;
    return at ? (now.getTime() - at.getTime()) / 86_400_000 > THRESHOLDS.staleDays : false;
  });
  const missing = datasets.filter((d) => d.status === 'missing').map((d) => d.key);
  const essentialMissing = datasets.some((d) => d.status === 'missing' && ['places', 'roads', 'population'].includes(d.key));
  const thin = datasets.filter((d) => d.status === 'thin').length;

  let level: CoverageLevel;
  if (essentialMissing || thin >= 2) level = 'low';
  else if (missing.length > 0 || thin > 0 || stale) level = 'medium';
  else level = 'high';

  return { level, datasets, missing, notes: [...(stale ? (['stale'] as const) : []), 'major_roads_only'] };
}
