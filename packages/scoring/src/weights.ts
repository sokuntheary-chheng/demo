import { FACTOR_KEYS, type Weights } from './types.js';

export const MODEL_VERSION = 'where2open-5f-v1';

export const DEFAULT_WEIGHTS: Readonly<Weights> = Object.freeze({
  population: 25,
  target: 25,
  competition: 20,
  accessibility: 15,
  facilities: 15,
});

export function validateWeights(weights: Partial<Record<string, unknown>>): string[] {
  const errors: string[] = [];
  let sum = 0;
  for (const key of FACTOR_KEYS) {
    const w = weights[key];
    if (typeof w !== 'number' || !Number.isInteger(w) || w < 0 || w > 100) {
      errors.push(`${key} must be an integer from 0 to 100`);
    } else {
      sum += w;
    }
  }
  if (errors.length === 0 && sum !== 100) errors.push(`weights must sum to 100 (got ${sum})`);
  return errors;
}
