import { describe, expect, it } from 'vitest';
import { classBreaks, classOf, combinedRank, filterRows, measureValue, sortRows, toRows, type AreaRow } from './areas';

const row = (over: Partial<AreaRow>): AreaRow => ({
  id: 'a',
  name: 'A',
  khanCode: 'k1',
  khanName: 'K One',
  coverage: 'High',
  population: 1000,
  densityPerKm2: 100,
  places: 10,
  placesPer10k: 10,
  roadKm: 5,
  gap: null,
  ...over,
});

describe('toRows', () => {
  it('reads a sangkat item, taking the gap from its signal', () => {
    const [r] = toRows([
      {
        pcode: '1',
        name: 'S',
        nameKm: null,
        khanCode: 'k',
        khanName: 'K',
        population: 5000,
        areaKm2: 2,
        densityPerKm2: 2500,
        places: 7,
        placesPer10k: 14,
        roadKm: 3,
        dataCoverage: 'Medium',
        signal: { level: 'under_represented', places: 7, per10k: 14, cityPer10k: 30, expectedPlaces: 15, gap: 8, ratio: 0.46, note: '' },
      },
    ]);
    expect(r).toMatchObject({ id: '1', name: 'S', coverage: 'Medium', gap: 8, roadKm: 3 });
  });

  it('reads a khan item and keeps its gap empty without a signal', () => {
    const [r] = toRows([
      { khanCode: 'k1', name: 'Khan', sangkatCount: 3, population: 9000, areaKm2: 4, densityPerKm2: 2250, places: 20, placesPer10k: 22, roadKm: 8, coverage: { High: 1, Medium: 1, Low: 1 }, dataCoverage: 'Medium' },
    ]);
    expect(r).toMatchObject({ id: 'k1', name: 'Khan', khanCode: 'k1', gap: null });
  });
});

describe('measureValue', () => {
  it('returns the number for a measure and null when it is missing', () => {
    expect(measureValue(row({}), 'population')).toBe(1000);
    expect(measureValue(row({}), 'gap')).toBeNull();
    expect(measureValue(row({ gap: -2 }), 'gap')).toBe(-2);
  });
});

describe('filterRows', () => {
  const rows = [row({ id: '1', khanCode: 'k1', coverage: 'High' }), row({ id: '2', khanCode: 'k2', coverage: 'Low' }), row({ id: '3', khanCode: 'k2', coverage: 'Medium' })];

  it('keeps everything when nothing is ticked', () => {
    expect(filterRows(rows, { khans: new Set(), coverage: new Set() })).toHaveLength(3);
  });

  it('keeps rows that match every ticked group, and any value inside a group', () => {
    expect(filterRows(rows, { khans: new Set(['k2']), coverage: new Set() }).map((r) => r.id)).toEqual(['2', '3']);
    expect(filterRows(rows, { khans: new Set(['k2']), coverage: new Set(['Low', 'High']) }).map((r) => r.id)).toEqual(['2']);
  });
});

describe('sortRows', () => {
  const rows = [row({ id: '1', name: 'B', population: 20, gap: null }), row({ id: '2', name: 'A', population: 50, gap: 4 }), row({ id: '3', name: 'C', population: 10, gap: -2 })];

  it('sorts by a measure and puts missing values last either way', () => {
    expect(sortRows(rows, 'population', 'desc').map((r) => r.id)).toEqual(['2', '1', '3']);
    expect(sortRows(rows, 'gap', 'desc').map((r) => r.id)).toEqual(['2', '3', '1']);
    expect(sortRows(rows, 'gap', 'asc').map((r) => r.id)).toEqual(['3', '2', '1']);
  });

  it('sorts by name and does not change the input', () => {
    const copy = [...rows];
    expect(sortRows(rows, 'name', 'asc').map((r) => r.name)).toEqual(['A', 'B', 'C']);
    expect(rows).toEqual(copy);
  });
});

describe('classBreaks and classOf', () => {
  it('splits values into equal-count classes', () => {
    const values = Array.from({ length: 100 }, (_, i) => i + 1);
    const breaks = classBreaks(values, 5);
    expect(breaks).toHaveLength(4);
    const counts = [0, 0, 0, 0, 0];
    for (const v of values) counts[classOf(v, breaks) as number] += 1;
    expect(counts).toEqual([20, 20, 20, 20, 20]);
  });

  it('ignores missing values and gives a missing value no class', () => {
    const breaks = classBreaks([1, 2, 3, 4, 5, null, null], 5);
    expect(classOf(null, breaks)).toBeNull();
    expect(classOf(5, breaks)).toBe(4);
    expect(classOf(1, breaks)).toBe(0);
  });

  it('copes with too few or identical values', () => {
    expect(classBreaks([], 5)).toEqual([]);
    expect(classOf(7, classBreaks([7, 7, 7], 5))).toBe(0);
  });
});

describe('combinedRank', () => {
  const rows = [
    row({ id: 'big', population: 100, places: 5, roadKm: 1 }),
    row({ id: 'mid', population: 50, places: 50, roadKm: 5 }),
    row({ id: 'small', population: 10, places: 100, roadKm: 9 }),
  ];

  it('ranks by one ticked measure, best first', () => {
    const r = combinedRank(rows, ['population']);
    expect(r.get('big')!.score).toBeCloseTo(1, 6);
    expect(r.get('small')!.score).toBeCloseTo(0, 6);
  });

  it('averages the percentile ranks of every ticked measure', () => {
    const r = combinedRank(rows, ['population', 'places']);
    expect(r.get('mid')!.score).toBeCloseTo(0.5, 6);
    expect(r.get('big')!.score).toBeCloseTo(0.5, 6);
    expect(r.get('big')!.used).toEqual(['population', 'places']);
  });

  it('uses only the measures an area has, and never counts a missing one as 0', () => {
    const withGap = [row({ id: 'a', population: 10, gap: 5 }), row({ id: 'b', population: 100, gap: null })];
    const r = combinedRank(withGap, ['population', 'gap']);
    expect(r.get('b')!.used).toEqual(['population']);
    expect(r.get('b')!.score).toBeCloseTo(1, 6);
    expect(r.get('a')!.used).toEqual(['population', 'gap']);
  });

  it('gives no score when nothing is ticked or no measure has a value', () => {
    expect(combinedRank(rows, []).get('big')!.score).toBeNull();
    expect(combinedRank([row({ id: 'x', gap: null })], ['gap']).get('x')!.score).toBeNull();
  });

  it('treats a single area as the middle', () => {
    expect(combinedRank([row({ id: 'only' })], ['population']).get('only')!.score).toBe(0.5);
  });
});
