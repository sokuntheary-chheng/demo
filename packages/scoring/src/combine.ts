import { clamp } from './reference.js';
import { FACTOR_KEYS, type CombineResult, type FactorKey, type Weights } from './types.js';

export function combine(values: Record<FactorKey, number | null>, weights: Weights): CombineResult {
  for (const key of FACTOR_KEYS) {
    const w = weights[key];
    if (!Number.isFinite(w) || w < 0) throw new RangeError(`weight for ${key} must be a non-negative number`);
  }
  const present = FACTOR_KEYS.filter((k) => values[k] !== null);
  const missing = FACTOR_KEYS.filter((k) => values[k] === null);
  const presentWeight = present.reduce((a, k) => a + weights[k], 0);
  const totalWeight = FACTOR_KEYS.reduce((a, k) => a + weights[k], 0);

  const effectiveWeights = {} as Record<FactorKey, number>;
  for (const key of FACTOR_KEYS) {
    effectiveWeights[key] = values[key] !== null && presentWeight > 0 ? weights[key] / presentWeight : 0;
  }
  const score =
    presentWeight > 0
      ? Math.round(clamp(FACTOR_KEYS.reduce((a, k) => a + effectiveWeights[k] * (values[k] ?? 0), 0), 0, 100))
      : null;

  return { score, coverage: totalWeight > 0 ? presentWeight / totalWeight : 0, effectiveWeights, missing };
}

/**
 * The weighted total before rounding, from 0 to 100. `combine` rounds to a whole number for display; ranking thousands
 * of cells needs the unrounded value so they do not tie. Null when no factor has a value.
 */
export function combineExact(values: Record<FactorKey, number | null>, weights: Weights): number | null {
  const result = combine(values, weights);
  if (result.score === null) return null;
  const total = FACTOR_KEYS.reduce((sum, key) => sum + result.effectiveWeights[key] * (values[key] ?? 0), 0);
  return Math.min(100, Math.max(0, total));
}
