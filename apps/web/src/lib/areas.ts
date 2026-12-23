import type { AreaCoverage, KhanSummaryItem, SangkatListItem } from '@where2open/contracts';

export type Measure = 'population' | 'density' | 'places' | 'placesPer10k' | 'roadKm' | 'gap';
export type SortKey = 'name' | Measure;
export type SortOrder = 'asc' | 'desc';

export const MEASURES: Measure[] = ['population', 'density', 'places', 'placesPer10k', 'roadKm', 'gap'];

/** What a person can tick as "what matters". Each one stands for a measure where more is better for that wish. */
export const WISHES = [
  { key: 'people', measure: 'population' },
  { key: 'dense', measure: 'density' },
  { key: 'busy', measure: 'places' },
  { key: 'room', measure: 'gap' },
  { key: 'roads', measure: 'roadKm' },
] as const;
export type Wish = (typeof WISHES)[number]['key'];

export interface AreaRow {
  id: string;
  name: string;
  khanCode: string;
  khanName: string | null;
  coverage: AreaCoverage;
  population: number;
  densityPerKm2: number | null;
  places: number;
  placesPer10k: number | null;
  roadKm: number | null;
  gap: number | null;
}

export function toRows(items: Array<SangkatListItem | KhanSummaryItem>): AreaRow[] {
  return items.map((item) =>
    'pcode' in item
      ? {
          id: item.pcode,
          name: item.name,
          khanCode: item.khanCode,
          khanName: item.khanName,
          coverage: item.dataCoverage,
          population: item.population,
          densityPerKm2: item.densityPerKm2,
          places: item.places,
          placesPer10k: item.placesPer10k,
          roadKm: item.roadKm,
          gap: item.signal?.gap ?? null,
        }
      : {
          id: item.khanCode,
          name: item.name,
          khanCode: item.khanCode,
          khanName: item.name,
          coverage: item.dataCoverage,
          population: item.population,
          densityPerKm2: item.densityPerKm2,
          places: item.places,
          placesPer10k: item.placesPer10k,
          roadKm: item.roadKm,
          gap: item.signal?.gap ?? null,
        },
  );
}

export function measureValue(row: AreaRow, measure: Measure): number | null {
  switch (measure) {
    case 'population':
      return row.population;
    case 'density':
      return row.densityPerKm2;
    case 'places':
      return row.places;
    case 'placesPer10k':
      return row.placesPer10k;
    case 'roadKm':
      return row.roadKm;
    case 'gap':
      return row.gap;
  }
}

export interface RowFilter {
  khans: ReadonlySet<string>;
  coverage: ReadonlySet<string>;
}

/** An empty group means no filter. A row must match every group that has ticks, and any one value inside a group. */
export function filterRows(rows: readonly AreaRow[], filter: RowFilter): AreaRow[] {
  return rows.filter((r) => (filter.khans.size === 0 || filter.khans.has(r.khanCode)) && (filter.coverage.size === 0 || filter.coverage.has(r.coverage)));
}

export function sortRows(rows: readonly AreaRow[], key: SortKey, order: SortOrder): AreaRow[] {
  const sign = order === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    if (key === 'name') return sign * a.name.localeCompare(b.name);
    const x = measureValue(a, key);
    const y = measureValue(b, key);
    if (x === null && y === null) return 0;
    if (x === null) return 1;
    if (y === null) return -1;
    return sign * (x - y);
  });
}

/** Thresholds that split the values into classes of about equal count. Missing values are ignored. */
export function classBreaks(values: ReadonlyArray<number | null>, classes: number): number[] {
  const sorted = values.filter((v): v is number => v !== null).sort((a, b) => a - b);
  if (sorted.length === 0 || classes < 2) return [];
  const min = sorted[0];
  const cuts = new Set<number>();
  for (let k = 1; k < classes; k += 1) {
    const cut = sorted[Math.min(sorted.length - 1, Math.floor((k * sorted.length) / classes))];
    if (cut > min) cuts.add(cut);
  }
  return [...cuts].sort((a, b) => a - b);
}

export function classOf(value: number | null, breaks: readonly number[]): number | null {
  if (value === null) return null;
  return breaks.filter((b) => b <= value).length;
}

export interface CombinedRank {
  score: number | null;
  used: Measure[];
}

function percentile(values: readonly number[], value: number): number {
  if (values.length < 2) return 0.5;
  const less = values.filter((v) => v < value).length;
  const same = values.filter((v) => v === value).length;
  return (less + (same - 1) / 2) / (values.length - 1);
}

/**
 * Ranks areas by what the person ticked: the mean percentile of every ticked measure the area has a value for
 * (1 is best, 0 is worst). A measure an area does not have is left out for that area; it is never counted as 0.
 */
export function combinedRank(rows: readonly AreaRow[], ticked: readonly Measure[]): Map<string, CombinedRank> {
  const pools = new Map<Measure, number[]>();
  for (const m of ticked) {
    pools.set(m, rows.map((r) => measureValue(r, m)).filter((v): v is number => v !== null));
  }
  const out = new Map<string, CombinedRank>();
  for (const row of rows) {
    const parts: Array<{ measure: Measure; p: number }> = [];
    for (const m of ticked) {
      const v = measureValue(row, m);
      if (v !== null) parts.push({ measure: m, p: percentile(pools.get(m) as number[], v) });
    }
    out.set(row.id, {
      score: parts.length ? parts.reduce((a, x) => a + x.p, 0) / parts.length : null,
      used: parts.map((x) => x.measure),
    });
  }
  return out;
}
