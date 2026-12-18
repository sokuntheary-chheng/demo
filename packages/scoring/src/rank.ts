import { combine } from './combine.js';
import { FACTOR_KEYS, type FactorKey, type Weights } from './types.js';

export interface RankInput {
  id: string;
  factors: Record<FactorKey, number | null>;
}

export interface RankedItem {
  id: string;
  rank: number;
  total: number | null;
  coverage: number;
  missing: FactorKey[];
  gapToLeader: number | null;
}

/**
 * Re-combines stored factor scores with the given weights and ranks the items (best first, no total last).
 * Used for "what-if" weight sliders in the browser and for comparisons. It never recomputes factor scores.
 * Items with equal totals keep their input order and share no rank number: ranks are always 1..n.
 */
export function rankByWeights(items: RankInput[], weights: Weights): RankedItem[] {
  const scored = items.map((item, index) => {
    for (const key of FACTOR_KEYS) {
      const v = item.factors[key];
      if (v !== null && !(Number.isFinite(v) && v >= 0 && v <= 100)) {
        throw new RangeError(`factor ${key} of ${item.id} must be between 0 and 100 or null`);
      }
    }
    return { item, index, result: combine(item.factors, weights) };
  });

  scored.sort((a, b) => {
    if (a.result.score === null && b.result.score === null) return a.index - b.index;
    if (a.result.score === null) return 1;
    if (b.result.score === null) return -1;
    return b.result.score - a.result.score || a.index - b.index;
  });

  const leader = scored[0]?.result.score ?? null;
  return scored.map((s, i) => ({
    id: s.item.id,
    rank: i + 1,
    total: s.result.score,
    coverage: s.result.coverage,
    missing: s.result.missing,
    gapToLeader: leader !== null && s.result.score !== null ? leader - s.result.score : null,
  }));
}
