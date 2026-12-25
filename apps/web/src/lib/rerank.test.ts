import type { RunCellsView } from '@where2open/contracts';
import { describe, expect, it } from 'vitest';
import { rankCells, samePlace, sameWeights } from './rerank';

const weights = { population: 25, target: 25, competition: 20, accessibility: 15, facilities: 15 };

function data(
  rows: Array<[number, number, number, number | null, number | null, number | null, number | null, number | null]>,
): RunCellsView {
  const cells = rows.map((r): RunCellsView['cells'][number] => [...r, null, null, null, null, null, null, null, null, null, null]);
  return { radiusM: 1000, weights, cells, hasCounts: false, sangkats: {}, sangkatSource: null };
}

describe('rankCells', () => {
  const view = data([
    [0, 104.9, 11.5, 90, 50, 50, 50, 50],
    [1, 104.9003, 11.5, 88, 50, 50, 50, 50],
    [2, 104.95, 11.5, 30, 90, 90, 90, 90],
    [3, 105.0, 11.5, null, null, null, null, null],
  ]);

  it('ranks by the weighted total, skips cells with no data and keeps sites apart', () => {
    const top = rankCells(view, weights, 10, 500);
    expect(top.map((c) => c.index)).toEqual([2, 0]);
    expect(top[0].score).toBeGreaterThan(top[1].score);
  });

  it('puts a different site first when the weights change', () => {
    const popOnly = { population: 100, target: 0, competition: 0, accessibility: 0, facilities: 0 };
    expect(rankCells(view, popOnly, 10, 500).map((c) => c.index)).toEqual([0, 2]);
  });

  it('returns nothing when every weight is zero, and respects the count', () => {
    const zero = { population: 0, target: 0, competition: 0, accessibility: 0, facilities: 0 };
    expect(rankCells(view, zero, 10, 500)).toEqual([]);
    expect(rankCells(view, weights, 1, 500)).toHaveLength(1);
  });
});

describe('sameWeights and samePlace', () => {
  it('compares the five factor weights only', () => {
    expect(sameWeights(weights, { ...weights })).toBe(true);
    expect(sameWeights(weights, { ...weights, target: 30 })).toBe(false);
  });

  it('treats coordinates within a millionth of a degree as the same place', () => {
    expect(samePlace({ lng: 104.9, lat: 11.5 }, { lng: 104.9000004, lat: 11.5 })).toBe(true);
    expect(samePlace({ lng: 104.9, lat: 11.5 }, { lng: 104.901, lat: 11.5 })).toBe(false);
  });
});
