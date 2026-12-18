import { describe, expect, it } from '@jest/globals';
import { scorePoint, type CityReference, type CountEvidence, type ScoringInput } from '@where2open/scoring';
import { buildWarnings } from './warnings.js';

const REF: CityReference = { p10: 0, p50: 2, p75: 8, p90: 18, p98: 40, n: 400 };
const counts = (count: number | null, over: Partial<CountEvidence> = {}): CountEvidence => ({
  configured: true, count, citywideTotal: 1000, reference: REF, ...over,
});
const base: ScoringInput = {
  radius: 1000,
  typeTuned: true,
  population: 50000,
  target: counts(10),
  competition: counts(10),
  accessibility: { road: { distanceM: 40, classIndex: 2 }, roadLengthM: 3000, roadLengthReference: REF, busCount: 4, busReference: REF },
  facilities: counts(30),
};

describe('buildWarnings', () => {
  it('always states the population and OpenStreetMap limits', () => {
    const codes = buildWarnings(scorePoint(base)).map((w) => w.code);
    expect(codes).toEqual(expect.arrayContaining(['population_is_estimate', 'osm_coverage_uneven']));
  });

  it('explains each missing factor and says the weights were re-normalized', () => {
    const w = buildWarnings(scorePoint({ ...base, population: null, competition: counts(1, { citywideTotal: 5 }) }));
    const pop = w.find((x) => x.code === 'factor_missing_population')!;
    const comp = w.find((x) => x.code === 'factor_missing_competition')!;
    expect(pop.message).toMatch(/not loaded.*re-normalized/);
    expect(comp.message).toMatch(/only 5 places/);
  });

  it('flags an empty competitor map as ambiguous, not as good news', () => {
    const w = buildWarnings(scorePoint({ ...base, competition: counts(0) }));
    expect(w.find((x) => x.code === 'competition_none_mapped')?.message).toMatch(/untapped demand or no demand/);
  });

  it('warns about thin citywide coverage and generic models', () => {
    const thin = buildWarnings(scorePoint({ ...base, competition: counts(5, { citywideTotal: 59 }), typeTuned: false }));
    expect(thin.map((x) => x.code)).toEqual(expect.arrayContaining(['thin_competitor_coverage']));
    const custom = buildWarnings(scorePoint({ ...base, typeTuned: false }));
    expect(custom.map((x) => x.code)).toContain('generic_model');
  });
});

describe('buildWarnings radius notes', () => {
  const codes = (radius: number) => buildWarnings(scorePoint({ ...base, radius })).map((w) => w.code);

  it('adds the data-resolution warning at 100 m', () => {
    const w = buildWarnings(scorePoint({ ...base, radius: 100 })).find((x) => x.code === 'radius_below_resolution');
    expect(w?.message).toMatch(/Below the population data resolution.*very noisy/);
  });

  it.each([5000, 10000])('adds the wide-catchment warning at %i m', (radius) => {
    const w = buildWarnings(scorePoint({ ...base, radius })).find((x) => x.code === 'radius_wide_catchment');
    expect(w?.message).toBe('Larger than a typical walking or short-ride catchment; scores across the city become similar.');
  });

  it.each([300, 500, 1000, 2000, 3000])('adds no radius warning at %i m', (radius) => {
    expect(codes(radius).filter((c) => c.startsWith('radius_'))).toEqual([]);
  });
});
