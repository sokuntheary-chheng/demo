import type { RunCellsView } from '@where2open/contracts';
import { combineExact, selectSpaced, type FactorKey, type Weights } from '@where2open/scoring';

export const FACTOR_ORDER: FactorKey[] = ['population', 'target', 'competition', 'accessibility', 'facilities'];

export interface RankedCell {
  index: number;
  lng: number;
  lat: number;
  score: number;
  factors: Record<FactorKey, number | null>;
}

export function cellFactors(row: RunCellsView['cells'][number]): Record<FactorKey, number | null> {
  return { population: row[3], target: row[4], competition: row[5], accessibility: row[6], facilities: row[7] };
}

export function sameWeights(a: Record<string, number>, b: Record<string, number>): boolean {
  return FACTOR_ORDER.every((k) => (a[k] ?? 0) === (b[k] ?? 0));
}

/**
 * Re-ranks every stored cell with the given weights and keeps the best sites that are at least `minDistM` apart. It
 * only recombines the stored factor scores (it never recomputes a factor), the same way the server ranked them.
 * Returns an empty list when every weight is zero.
 */
export function rankCells(
  data: RunCellsView,
  weights: Record<string, number>,
  count: number,
  minDistM: number,
): RankedCell[] {
  if (FACTOR_ORDER.every((k) => (weights[k] ?? 0) <= 0)) return [];
  const w = weights as unknown as Weights;
  const scored: RankedCell[] = [];
  for (const row of data.cells) {
    const factors = cellFactors(row);
    const score = combineExact(factors, w);
    if (score !== null) scored.push({ index: row[0], lng: row[1], lat: row[2], score, factors });
  }
  return selectSpaced(scored, count, minDistM);
}

const SAME_PLACE = 1e-6;

export function samePlace(a: { lng: number; lat: number }, b: { lng: number; lat: number }): boolean {
  return Math.abs(a.lng - b.lng) < SAME_PLACE && Math.abs(a.lat - b.lat) < SAME_PLACE;
}
