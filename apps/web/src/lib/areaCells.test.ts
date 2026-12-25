import type { RunCellsView } from '@where2open/contracts';
import { describe, expect, it } from 'vitest';
import { byKhan, filterAreas, histogram, NO_FILTERS, rankAreas, toAreas } from './areaCells';

const row = (index: number, lat: number, score: number | null, residents: number | null, competitors: number | null, khan: string | null): RunCellsView['cells'][number] => [
  index, 104.9, lat, 50, 50, 50, 50, 50, score, residents, competitors, 1, residents === null ? null : 7, 2, 900, 40, khan, null,
];

const view = (cells: RunCellsView['cells']): RunCellsView => ({ radiusM: 1000, weights: {}, cells, hasCounts: true, sangkats: {}, sangkatSource: null });

const areas = toAreas(
  view([
    row(0, 11.5, 90, 100, 9, 'a'),
    row(1, 11.501, 89, 900, 1, 'a'),
    row(2, 11.52, 70, 500, 3, 'b'),
    row(3, 11.54, 35, null, null, null),
    row(4, 11.56, null, 800, 0, 'b'),
  ]),
);

describe('areas', () => {
  it('works out the score itself when an older API sends only the factors', () => {
    const old = [0, 104.9, 11.5, 80, 60, null, 40, 20] as unknown as RunCellsView['cells'][number];
    const weights = { population: 25, target: 25, competition: 20, accessibility: 15, facilities: 15 };
    const [area] = toAreas({ radiusM: 1000, weights, cells: [old] } as unknown as RunCellsView);
    expect(area?.score).toBeCloseTo(55, 2);
    expect(area).toMatchObject({ khanCode: null, sangkatPcode: null });
  });

  it('leaves out cells without a total score', () => {
    expect(areas.map((a) => a.index)).toEqual([0, 1, 2, 3]);
  });

  it('ranks by score and keeps picks 500 m apart', () => {
    expect(rankAreas(areas, 'score', 10, 500).map((a) => a.index)).toEqual([0, 2, 3]);
  });

  it('sorts by a stored figure and never treats a missing one as zero', () => {
    expect(rankAreas(areas, 'residents', 10, 500).map((a) => a.index)).toEqual([1, 2]);
    expect(rankAreas(areas, 'competitors', 10, 500).map((a) => a.index)).toEqual([1, 2]);
  });

  it('filters, and drops an area whose figure is unknown when that filter is set', () => {
    expect(filterAreas(areas, { ...NO_FILTERS, khan: 'b' }).map((a) => a.index)).toEqual([2]);
    expect(filterAreas(areas, { ...NO_FILTERS, minScore: 80 }).map((a) => a.index)).toEqual([0, 1]);
    expect(filterAreas(areas, { ...NO_FILTERS, minResidents: 500 }).map((a) => a.index)).toEqual([1, 2]);
    expect(filterAreas(areas, { ...NO_FILTERS, maxCompetitors: 3 }).map((a) => a.index)).toEqual([1, 2]);
  });

  it('leaves out places too close to the owner location', () => {
    expect(rankAreas(areas, 'score', 10, 500, { lng: 104.9, lat: 11.5 }).map((a) => a.index)).toEqual([2, 3]);
  });

  it('counts scores in tens, with 100 in the last band', () => {
    const bins = histogram([...areas, { ...areas[0]!, score: 100 }]);
    expect(bins).toHaveLength(10);
    expect(bins[9]).toBe(2);
    expect(bins[3]).toBe(1);
    expect(bins.reduce((a, b) => a + b, 0)).toBe(5);
  });

  it('groups by khan and tier, keeping unknown apart', () => {
    expect(byKhan(areas)).toEqual([
      { khan: 'a', total: 2, strong: 2, good: 0, fair: 0, weak: 0 },
      { khan: 'b', total: 1, strong: 0, good: 1, fair: 0, weak: 0 },
      { khan: null, total: 1, strong: 0, good: 0, fair: 0, weak: 1 },
    ]);
  });
});
