import { describe, expect, it } from '@jest/globals';
import { DEFAULT_WEIGHTS, combine, combineExact, distanceM, selectSpaced } from '../src/index.js';

const at = (lng: number, lat: number, score: number) => ({ lng, lat, score });

describe('distanceM', () => {
  it('is about 111 km per degree of latitude and zero for the same point', () => {
    const d = distanceM(at(104.9, 11.5, 0), at(104.9, 12.5, 0));
    expect(d).toBeGreaterThan(110_900);
    expect(d).toBeLessThan(111_500);
    expect(distanceM(at(104.9, 11.5, 0), at(104.9, 11.5, 0))).toBe(0);
  });
});

describe('selectSpaced', () => {
  it('keeps the best of a cluster and skips its neighbours', () => {
    const items = [at(104.9, 11.5, 90), at(104.9005, 11.5, 85), at(104.95, 11.5, 70)];
    expect(selectSpaced(items, 3, 500).map((p) => p.score)).toEqual([90, 70]);
  });

  it('stops at the requested count, keeps tied items in input order and does not change the input', () => {
    const items = Array.from({ length: 20 }, (_, i) => at(104.8 + i * 0.01, 11.5, i % 2 === 0 ? 5 : i));
    const copy = [...items];
    const picked = selectSpaced(items, 10, 500);
    expect(picked).toHaveLength(10);
    expect(picked[0].score).toBe(19);
    expect(items).toEqual(copy);
    const tied = selectSpaced([at(104.8, 11.5, 7), at(104.9, 11.5, 7)], 2, 500);
    expect(tied.map((p) => p.lng)).toEqual([104.8, 104.9]);
  });

  it('returns fewer than asked when the spacing rule leaves too few', () => {
    const items = [at(104.9, 11.5, 3), at(104.9001, 11.5, 2), at(104.9002, 11.5, 1)];
    expect(selectSpaced(items, 10, 500)).toHaveLength(1);
  });
});

describe('combineExact', () => {
  const values = { population: 80, target: 60, competition: 45, accessibility: 70, facilities: null };

  it('is the unrounded total and rounds to the same score as combine', () => {
    const exact = combineExact(values, DEFAULT_WEIGHTS) as number;
    expect(Math.round(exact)).toBe(combine(values, DEFAULT_WEIGHTS).score);
    expect(Number.isInteger(exact)).toBe(false);
  });

  it('is null when no factor has a value and stays within 0 to 100', () => {
    const none = { population: null, target: null, competition: null, accessibility: null, facilities: null };
    expect(combineExact(none, DEFAULT_WEIGHTS)).toBeNull();
    const all100 = { population: 100, target: 100, competition: 100, accessibility: 100, facilities: 100 };
    expect(combineExact(all100, DEFAULT_WEIGHTS)).toBeLessThanOrEqual(100);
  });
});
