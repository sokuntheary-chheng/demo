import { describe, expect, it } from '@jest/globals';
import {
  DEFAULT_RADIUS_M,
  PARITY_RADII_M,
  SUPPORTED_RADII_M,
  isParityRadius,
  isSupportedRadius,
  normalizeRadius,
  radiusLabel,
  radiusNote,
  scorePoint,
  type CityReference,
  type CountEvidence,
  type ScoringInput,
} from '../src/index.js';

const REF: CityReference = { p10: 0, p50: 2, p75: 8, p90: 18, p98: 40, n: 400 };
const POP_REF: CityReference = { p10: 2500, p50: 35000, p75: 80000, p90: 110000, p98: 120000, n: 400 };
const counts = (count: number | null): CountEvidence => ({ configured: true, count, citywideTotal: 1000, reference: REF });

function input(radius: number, over: Partial<ScoringInput> = {}): ScoringInput {
  return {
    radius,
    typeTuned: true,
    population: 50000,
    populationReference: POP_REF,
    target: counts(10),
    competition: counts(10),
    accessibility: { road: { distanceM: 40, classIndex: 2 }, roadLengthM: 3000, roadLengthReference: REF, busCount: 4, busReference: REF },
    facilities: counts(30),
    ...over,
  };
}

describe('supported radii (D-29)', () => {
  it('are the ten agreed values, in order, with 1 km as the default', () => {
    expect([...SUPPORTED_RADII_M]).toEqual([50, 100, 300, 500, 1000, 1500, 2000, 3000, 5000, 10000]);
    expect(DEFAULT_RADIUS_M).toBe(1000);
  });

  it('recognise supported and unsupported values', () => {
    for (const r of SUPPORTED_RADII_M) expect(isSupportedRadius(r)).toBe(true);
    for (const r of [0, 25, 750, 2500, 15000, -1000, Number.NaN]) expect(isSupportedRadius(r)).toBe(false);
  });

  it('keep 0proto parity only for 500 m, 1 km and 2 km', () => {
    expect([...PARITY_RADII_M]).toEqual([500, 1000, 2000]);
    expect(SUPPORTED_RADII_M.filter(isParityRadius)).toEqual([500, 1000, 2000]);
  });

  it('format as metres or kilometres', () => {
    expect(SUPPORTED_RADII_M.map(radiusLabel)).toEqual([
      '50 m',
      '100 m',
      '300 m',
      '500 m',
      '1 km',
      '1.5 km',
      '2 km',
      '3 km',
      '5 km',
      '10 km',
    ]);
  });

  it('normalize an unsupported radius to 1 km', () => {
    expect(normalizeRadius(750)).toBe(1000);
    for (const r of SUPPORTED_RADII_M) expect(normalizeRadius(r)).toBe(r);
  });
});

describe('radius notes', () => {
  it('warn at 50 m and 100 m about data resolution', () => {
    for (const r of [50, 100]) {
      expect(radiusNote(r)).toMatchObject({ code: 'radius_below_resolution' });
      expect(radiusNote(r)?.message).toMatch(/Below the population data resolution/);
      expect(radiusNote(r)?.message).toMatch(/very noisy/);
    }
  });

  it('warn at 5 km and 10 km that the catchment is too wide', () => {
    for (const r of [5000, 10000]) {
      expect(radiusNote(r)).toMatchObject({
        code: 'radius_wide_catchment',
        message: 'Larger than a typical walking or short-ride catchment; scores across the city become similar.',
      });
    }
  });

  it('stay quiet inside the reliable range', () => {
    for (const r of [300, 500, 1000, 1500, 2000, 3000]) expect(radiusNote(r)).toBeNull();
  });
});

describe('population scaling by radius', () => {
  const popScore = (r: number, over: Partial<ScoringInput> = {}) => scorePoint(input(r, over)).factors.find((f) => f.key === 'population')!;

  it('keeps 0proto fixed bounds at 500 m, 1 km and 2 km whatever reference is passed', () => {
    for (const r of PARITY_RADII_M) {
      const withRef = popScore(r);
      const withoutRef = popScore(r, { populationReference: undefined });
      const odd = popScore(r, { populationReference: { ...POP_REF, p10: 1, p98: 2 } });
      expect(withRef.value).toBe(withoutRef.value);
      expect(odd.value).toBe(withoutRef.value);
    }
  });

  it('scales every other radius against its own city reference', () => {
    for (const r of SUPPORTED_RADII_M.filter((x) => !isParityRadius(x))) {
      const low = popScore(r, { population: POP_REF.p10 });
      const high = popScore(r, { population: POP_REF.p98 });
      expect(low).toMatchObject({ status: 'real', value: 0 });
      expect(high).toMatchObject({ status: 'real', value: 100 });
    }
  });

  it('does not reuse another radius reference: the same residents score differently under different references', () => {
    const small = { ...POP_REF, p10: 100, p98: 1000 };
    const large = { ...POP_REF, p10: 100000, p98: 1000000 };
    expect(popScore(300, { population: 500, populationReference: small }).value).not.toBe(popScore(3000, { population: 500, populationReference: large }).value);
  });

  it('leaves population out, never 0, when an extended radius has no reference', () => {
    const f = popScore(3000, { populationReference: null });
    expect(f).toMatchObject({ status: 'missing', value: null, missingReason: { code: 'no-reference' } });
    expect(scorePoint(input(3000, { populationReference: undefined })).missingFactors).toEqual(['population']);
  });

  it('leaves population out when the reference has no spread', () => {
    const flat = { ...POP_REF, p10: 5000, p98: 5000 };
    expect(popScore(100, { populationReference: flat })).toMatchObject({ status: 'missing', missingReason: { code: 'no-variation' } });
  });

  it('scores every supported radius to a total between 0 and 100', () => {
    for (const r of SUPPORTED_RADII_M) {
      const s = scorePoint(input(r));
      expect(s.radius).toBe(r);
      expect(s.score).toBeGreaterThanOrEqual(0);
      expect(s.score).toBeLessThanOrEqual(100);
    }
  });
});
