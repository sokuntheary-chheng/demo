import { describe, expect, it } from '@jest/globals';
import { DEFAULT_WEIGHTS, rankByWeights, type FactorKey, type RankInput } from '../src/index.js';

const f = (population: number | null, target: number | null, competition: number | null, accessibility: number | null, facilities: number | null): RankInput['factors'] =>
  ({ population, target, competition, accessibility, facilities });

const A: RankInput = { id: 'A', factors: f(90, 50, 50, 50, 50) };
const B: RankInput = { id: 'B', factors: f(40, 80, 80, 60, 60) };

describe('rankByWeights', () => {
  it('ranks by the weighted total, best first, with gaps to the leader', () => {
    const r = rankByWeights([A, B], DEFAULT_WEIGHTS);
    expect(r.map((x) => x.id)).toEqual(['B', 'A']);
    expect(r[0]).toMatchObject({ rank: 1, total: 64, gapToLeader: 0 });
    expect(r[1]).toMatchObject({ rank: 2, total: 60, gapToLeader: 4 });
  });

  it('re-ranks instantly when weights move, without changing factor scores', () => {
    const populationHeavy = { population: 100, target: 0, competition: 0, accessibility: 0, facilities: 0 };
    const r = rankByWeights([A, B], populationHeavy);
    expect(r.map((x) => x.id)).toEqual(['A', 'B']);
    expect(r[0].total).toBe(90);
    expect(A.factors.population).toBe(90);
  });

  it('puts items with no total last and never treats missing as 0', () => {
    const empty: RankInput = { id: 'E', factors: f(null, null, null, null, null) };
    const partial: RankInput = { id: 'P', factors: f(null, 60, null, null, null) };
    const r = rankByWeights([empty, B, partial], DEFAULT_WEIGHTS);
    expect(r.map((x) => x.id)).toEqual(['B', 'P', 'E']);
    expect(r[1]).toMatchObject({ total: 60, missing: ['population', 'competition', 'accessibility', 'facilities'] });
    expect(r[2]).toMatchObject({ total: null, gapToLeader: null, rank: 3 });
  });

  it('keeps input order for equal totals', () => {
    const r = rankByWeights([{ ...A, id: 'first' }, { ...A, id: 'second' }], DEFAULT_WEIGHTS);
    expect(r.map((x) => x.id)).toEqual(['first', 'second']);
    expect(r.map((x) => x.rank)).toEqual([1, 2]);
  });

  it('rejects factor scores outside 0-100', () => {
    const bad = { id: 'X', factors: f(120, 50, 50, 50, 50) };
    expect(() => rankByWeights([bad], DEFAULT_WEIGHTS)).toThrow(RangeError);
    expect(() => rankByWeights([{ id: 'Y', factors: { ...A.factors, target: Number.NaN as unknown as FactorKey extends never ? never : number } }], DEFAULT_WEIGHTS)).toThrow(RangeError);
  });

  it('returns an empty list for no items', () => {
    expect(rankByWeights([], DEFAULT_WEIGHTS)).toEqual([]);
  });
});
