import { describe, expect, it } from '@jest/globals';
import { validateWeights } from '@where2open/scoring';
import type { ResolvedBusinessType } from '../catalog/business-types.service.js';
import { typeForRun } from './run-type.js';

const type = {
  id: 'specialty-cafe',
  weights: { population: 25, target: 25, competition: 20, accessibility: 15, facilities: 15 },
} as unknown as ResolvedBusinessType;

describe('typeForRun', () => {
  it('returns the very same type when the run has no ticks, so scores cannot change', () => {
    expect(typeForRun(type, undefined)).toBe(type);
    expect(typeForRun(type, {})).toBe(type);
    expect(typeForRun(type, { preferences: { radiusM: 1000 } })).toBe(type);
    expect(typeForRun(type, { preferences: { wishes: [] } })).toBe(type);
  });

  it('raises the ticked factor, keeps the weights valid and leaves the preset alone', () => {
    const out = typeForRun(type, { preferences: { wishes: ['roads'] } });
    expect(out.weights.accessibility).toBeGreaterThan(type.weights.accessibility);
    expect(validateWeights(out.weights)).toEqual([]);
    expect(type.weights.accessibility).toBe(15);
    expect(out.id).toBe(type.id);
  });
});
