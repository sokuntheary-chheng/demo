import { describe, expect, it } from '@jest/globals';
import { DEFAULT_WEIGHTS, FACTOR_KEYS, WISH_FACTOR, WISH_KEYS, validateWeights, weightsFromWishes, type Weights } from '../src/index.js';

const PRESET: Weights = { population: 25, target: 25, competition: 20, accessibility: 15, facilities: 15 };

describe('weightsFromWishes (D-70 P4: tick what matters)', () => {
  it('gives the preset back when nothing is ticked, or only unknown wishes', () => {
    expect(weightsFromWishes(PRESET, [])).toEqual(PRESET);
    expect(weightsFromWishes(PRESET, undefined)).toEqual(PRESET);
    expect(weightsFromWishes(PRESET, ['nonsense', '', 'POPULATION'])).toEqual(PRESET);
  });

  it('does not change the object it was given', () => {
    const copy = { ...PRESET };
    weightsFromWishes(PRESET, ['roads']);
    expect(PRESET).toEqual(copy);
    expect(weightsFromWishes(PRESET, [])).not.toBe(PRESET);
  });

  it('raises the ticked factor and lowers the others, always to whole numbers that sum to 100', () => {
    for (const wish of WISH_KEYS) {
      const out = weightsFromWishes(PRESET, [wish]);
      const factor = WISH_FACTOR[wish];
      expect(validateWeights(out)).toEqual([]);
      expect(out[factor]).toBeGreaterThan(PRESET[factor]);
      for (const key of FACTOR_KEYS) if (key !== factor) expect(out[key]).toBeLessThanOrEqual(PRESET[key]);
    }
  });

  it('is deterministic and ignores the order and repeats of the ticks', () => {
    const a = weightsFromWishes(PRESET, ['roads', 'busy', 'people']);
    expect(weightsFromWishes(PRESET, ['people', 'roads', 'busy', 'roads'])).toEqual(a);
  });

  it('does not stack two wishes that raise the same factor', () => {
    expect(weightsFromWishes(PRESET, ['people', 'dense'])).toEqual(weightsFromWishes(PRESET, ['people']));
  });

  it('keeps a factor the business type does not use at 0, even when ticked', () => {
    const noCompetition: Weights = { population: 30, target: 30, competition: 0, accessibility: 20, facilities: 20 };
    const out = weightsFromWishes(noCompetition, ['room']);
    expect(out).toEqual(noCompetition);
    expect(validateWeights(weightsFromWishes(noCompetition, ['room', 'roads']))).toEqual([]);
    expect(weightsFromWishes(noCompetition, ['room', 'roads']).competition).toBe(0);
  });

  it('ticking every factor still gives valid weights', () => {
    const out = weightsFromWishes(DEFAULT_WEIGHTS, [...WISH_KEYS]);
    expect(validateWeights(out)).toEqual([]);
    expect(out.target).toBeLessThan(DEFAULT_WEIGHTS.target);
  });

  it('works for any preset that sums to 100', () => {
    const odd: Weights = { population: 7, target: 33, competition: 11, accessibility: 38, facilities: 11 };
    for (const wish of WISH_KEYS) expect(validateWeights(weightsFromWishes(odd, [wish]))).toEqual([]);
  });
});
