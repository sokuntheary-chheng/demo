import { describe, expect, it } from '@jest/globals';
import {
  DEFAULT_WEIGHTS,
  MODEL_VERSION,
  cityReference,
  combine,
  normalizeRadius,
  relativeScore,
  scorePoint,
  validateWeights,
  type CityReference,
  type CountEvidence,
  type FactorKey,
  type ScoringInput,
} from '../src/index.js';

const REF: CityReference = { p10: 0, p50: 2, p75: 8, p90: 18, p98: 40, n: 400 };

const counts = (count: number | null, over: Partial<CountEvidence> = {}): CountEvidence => ({
  configured: true,
  count,
  citywideTotal: 1000,
  reference: REF,
  ...over,
});

function input(over: Partial<ScoringInput> = {}): ScoringInput {
  return {
    radius: 1000,
    typeTuned: true,
    population: 50000,
    target: counts(10),
    competition: counts(10),
    accessibility: {
      road: { distanceM: 40, classIndex: 2 },
      roadLengthM: 3000,
      roadLengthReference: { p10: 500, p50: 2000, p75: 3500, p90: 5000, p98: 8000, n: 400 },
      busCount: 4,
      busReference: REF,
    },
    facilities: counts(30),
    ...over,
  };
}

describe('model constants', () => {
  it('uses the renamed model id and the approved default weights', () => {
    expect(MODEL_VERSION).toBe('where2open-5f-v1');
    expect(DEFAULT_WEIGHTS).toEqual({ population: 25, target: 25, competition: 20, accessibility: 15, facilities: 15 });
  });
});

describe('validateWeights', () => {
  it('accepts the defaults', () => {
    expect(validateWeights(DEFAULT_WEIGHTS)).toEqual([]);
  });

  it('rejects a sum that is not 100', () => {
    expect(validateWeights({ ...DEFAULT_WEIGHTS, population: 30 })).toEqual(['weights must sum to 100 (got 105)']);
  });

  it.each([
    ['negative', -5],
    ['above 100', 101],
    ['fractional', 12.5],
    ['not a number', Number.NaN],
  ])('rejects a %s weight', (_label, bad) => {
    const errors = validateWeights({ ...DEFAULT_WEIGHTS, population: bad as number });
    expect(errors).toEqual(['population must be an integer from 0 to 100']);
  });

  it('reports a missing key', () => {
    const { facilities: _f, ...rest } = DEFAULT_WEIGHTS;
    expect(validateWeights(rest)).toEqual(['facilities must be an integer from 0 to 100']);
  });
});

describe('combine', () => {
  const all = (v: number | null): Record<FactorKey, number | null> => ({
    population: v, target: v, competition: v, accessibility: v, facilities: v,
  });

  it('is the weighted mean when every factor is present', () => {
    const r = combine({ population: 80, target: 60, competition: 40, accessibility: 100, facilities: 20 }, DEFAULT_WEIGHTS);
    expect(r.score).toBe(Math.round(0.25 * 80 + 0.25 * 60 + 0.2 * 40 + 0.15 * 100 + 0.15 * 20));
    expect(r.coverage).toBe(1);
  });

  it('drops a missing factor and re-normalizes, never counting it as 0', () => {
    const r = combine({ ...all(50), competition: null }, DEFAULT_WEIGHTS);
    expect(r.score).toBe(50);
    expect(r.missing).toEqual(['competition']);
    expect(r.effectiveWeights.competition).toBe(0);
    expect(Object.values(r.effectiveWeights).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
    expect(r.coverage).toBeCloseTo(0.8, 12);
  });

  it('returns null, not 0, when nothing is available', () => {
    expect(combine(all(null), DEFAULT_WEIGHTS).score).toBeNull();
  });

  it('returns null when only zero-weight factors are available', () => {
    const w = { population: 0, target: 50, competition: 50, accessibility: 0, facilities: 0 };
    const r = combine({ ...all(null), population: 70 }, w);
    expect(r.score).toBeNull();
  });

  it('scores a real zero as 0 (a zero is data, a null is not)', () => {
    expect(combine(all(0), DEFAULT_WEIGHTS).score).toBe(0);
  });

  it('accepts custom weights for what-if and rejects negative ones', () => {
    const r = combine({ population: 100, target: 0, competition: 0, accessibility: 0, facilities: 0 }, { population: 100, target: 0, competition: 0, accessibility: 0, facilities: 0 });
    expect(r.score).toBe(100);
    expect(() => combine(all(50), { ...DEFAULT_WEIGHTS, target: -1 })).toThrow(RangeError);
  });
});

describe('cityReference and relativeScore', () => {
  it('returns null for empty or all-null input', () => {
    expect(cityReference([])).toBeNull();
    expect(cityReference([null, null])).toBeNull();
  });

  it('computes percentiles over finite values only', () => {
    const ref = cityReference([null, ...Array.from({ length: 101 }, (_, i) => i)])!;
    expect(ref).toMatchObject({ p10: 10, p50: 50, p75: 75, p90: 90, p98: 98, n: 101 });
  });

  it('clamps to 0-100 and has no scale when the city has no spread', () => {
    expect(relativeScore(0, REF)).toBe(0);
    expect(relativeScore(10_000, REF)).toBe(100);
    expect(relativeScore(5, { ...REF, p10: 3, p98: 3 })).toBeNull();
  });
});

describe('scorePoint', () => {
  it('returns five real factors and a score for complete evidence', () => {
    const r = scorePoint(input());
    expect(r.factors.map((f) => f.key)).toEqual(['population', 'target', 'competition', 'accessibility', 'facilities']);
    expect(r.factors.every((f) => f.status === 'real' && f.value !== null && f.value >= 0 && f.value <= 100)).toBe(true);
    expect(r.missingFactors).toEqual([]);
    expect(r.confidence).toBe('high');
    expect(r.modelVersion).toBe('where2open-5f-v1');
  });

  it('falls back to 1000 m for an unsupported radius', () => {
    expect(normalizeRadius(777)).toBe(1000);
    expect(scorePoint(input({ radius: 777 })).radius).toBe(1000);
    expect(normalizeRadius(500)).toBe(500);
  });

  it('marks population missing when the grid is not loaded', () => {
    const r = scorePoint(input({ population: null }));
    const f = r.factors.find((x) => x.key === 'population')!;
    expect(f).toMatchObject({ status: 'missing', value: null, effectiveWeight: 0 });
    expect(f.missingReason).toEqual({ code: 'no-data' });
    expect(r.confidence).toBe('medium');
    expect(r.confidenceReason).toBe('one-factor-missing');
  });

  it('treats thinly mapped competition as missing with the citywide count', () => {
    const r = scorePoint(input({ competition: counts(1, { citywideTotal: 5 }) }));
    const f = r.factors.find((x) => x.key === 'competition')!;
    expect(f.status).toBe('missing');
    expect(f.missingReason).toEqual({ code: 'thin-coverage', citywideTotal: 5 });
    expect(r.missingFactors).toEqual(['competition']);
  });

  it('boundary: exactly 20 mapped places citywide is enough, 19 is not', () => {
    expect(scorePoint(input({ target: counts(5, { citywideTotal: 20 }) })).missingFactors).toEqual([]);
    expect(scorePoint(input({ target: counts(5, { citywideTotal: 19 }) })).missingFactors).toEqual(['target']);
  });

  it('boundary: confidence thins below 60 mapped places citywide', () => {
    const at60 = scorePoint(input({ competition: counts(5, { citywideTotal: 60 }) }));
    const at59 = scorePoint(input({ competition: counts(5, { citywideTotal: 59 }) }));
    expect(at60.confidence).toBe('high');
    expect(at59.confidence).toBe('medium');
    expect(at59.thinCoverage).toEqual(['competitors']);
  });

  it('drops target when no customer-magnet types are configured', () => {
    const r = scorePoint(input({ target: counts(null, { configured: false, citywideTotal: null, reference: null }) }));
    expect(r.factors.find((x) => x.key === 'target')!.missingReason).toEqual({ code: 'no-types-configured' });
  });

  it('flags a custom type as at most medium confidence', () => {
    const r = scorePoint(input({ typeTuned: false }));
    expect(r.confidence).toBe('medium');
    expect(r.confidenceReason).toBe('custom-generic-model');
  });

  it('reports low confidence when several factors are missing', () => {
    const r = scorePoint(input({ population: null, facilities: counts(null) }));
    expect(r.confidence).toBe('low');
    expect(r.confidenceReason).toBe('many-factors-missing');
  });

  it('competition is an inverted U: none and saturation both score below a busy-but-not-crowded level', () => {
    const at = (n: number) => scorePoint(input({ competition: counts(n) })).factors.find((f) => f.key === 'competition')!;
    expect(at(0).flags).toContain('none-mapped');
    expect(at(100).flags).toContain('crowded');
    expect(at(18).value as number).toBeGreaterThan(at(0).value as number);
    expect(at(18).value as number).toBeGreaterThan(at(100).value as number);
  });

  it('accessibility counts "no road within range" as 0 for that part, but missing data as absent', () => {
    const none = scorePoint(input({ accessibility: { road: { distanceM: null, classIndex: null }, roadLengthM: null, roadLengthReference: null, busCount: null, busReference: null } }));
    expect(none.factors.find((f) => f.key === 'accessibility')).toMatchObject({ status: 'real', value: 0 });
    const nothing = scorePoint(input({ accessibility: { road: null, roadLengthM: null, roadLengthReference: null, busCount: null, busReference: null } }));
    expect(nothing.factors.find((f) => f.key === 'accessibility')).toMatchObject({ status: 'missing', value: null });
  });

  it('changing weights changes the total but not the factor scores', () => {
    const a = scorePoint(input());
    const b = scorePoint(input(), { population: 100, target: 0, competition: 0, accessibility: 0, facilities: 0 });
    expect(b.score).toBe(a.factors[0].value);
    expect(b.factors.map((f) => f.value)).toEqual(a.factors.map((f) => f.value));
  });

  it('is deterministic and does not mutate its input', () => {
    const i = input();
    const copy = JSON.stringify(i);
    expect(scorePoint(i)).toEqual(scorePoint(i));
    expect(JSON.stringify(i)).toBe(copy);
  });
});
