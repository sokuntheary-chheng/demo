import { clamp, relativeScore } from './reference.js';
import type {
  AccessibilityEvidence,
  CityReference,
  CountEvidence,
  FactorFlag,
  FactorScore,
  MissingReason,
} from './types.js';

const POP_BOUNDS: Record<number, [number, number]> = {
  500: [2000, 30000],
  1000: [10000, 130000],
  2000: [60000, 400000],
};
const ROAD_CLASS_SCORE = [100, 100, 90, 75, 60];
const ROAD_MAX_M = 500;
const THIN_CITYWIDE = 20;
const COMPETITION_SIGMA = 1.15;

function missing(reason: MissingReason): FactorScore {
  return { status: 'missing', value: null, raw: null, missingReason: reason, flags: [] };
}

function real(value: number, raw: FactorScore['raw'], flags: FactorFlag[] = []): FactorScore {
  return { status: 'real', value: Math.round(value), raw, missingReason: null, flags };
}

/**
 * 500 m, 1 km and 2 km keep 0proto's fixed bounds so they match its scores. Every other radius is scaled
 * against the city's own 10th-98th percentile of residents at that radius (the method the other factors use).
 */
export function populationFactor(population: number | null, radius: number, reference?: CityReference | null): FactorScore {
  if (population === null) return missing({ code: 'no-data' });
  const fixed = POP_BOUNDS[radius];
  if (fixed) {
    const [lo, hi] = fixed;
    const v = (100 * (Math.log(1 + population) - Math.log(1 + lo))) / (Math.log(1 + hi) - Math.log(1 + lo));
    return real(clamp(v, 0, 100), population);
  }
  if (!reference) return missing({ code: 'no-reference' });
  const v = relativeScore(population, reference);
  if (v === null) return missing({ code: 'no-variation' });
  return real(v, population);
}

function thinOrMissing(e: CountEvidence): FactorScore | null {
  if (!e.configured) return missing({ code: 'no-types-configured' });
  if (e.citywideTotal !== null && e.citywideTotal < THIN_CITYWIDE) {
    return missing({ code: 'thin-coverage', citywideTotal: e.citywideTotal });
  }
  if (e.count === null) return missing({ code: 'no-data' });
  return null;
}

export function targetFactor(e: CountEvidence): FactorScore {
  const early = thinOrMissing(e);
  if (early) return early;
  const v = e.reference ? relativeScore(e.count as number, e.reference) : null;
  if (v === null) return missing({ code: 'no-variation' });
  return real(v, e.count);
}

export function competitionFactor(e: CountEvidence): FactorScore {
  const early = thinOrMissing(e);
  if (early) return early;
  if (!e.reference) return missing({ code: 'no-reference' });
  const n = e.count as number;
  const busyLevel = Math.max(3, e.reference.p90);
  const d = (Math.log(1 + n) - Math.log(1 + busyLevel)) / COMPETITION_SIGMA;
  const v = 100 * Math.exp(-0.5 * d * d);
  const flags: FactorFlag[] = n === 0 ? ['none-mapped'] : n > busyLevel * 2 ? ['crowded'] : [];
  return real(v, n, flags);
}

export function accessibilityFactor(e: AccessibilityEvidence): FactorScore {
  const parts: number[] = [];

  if (e.road) {
    if (e.road.distanceM === null) {
      parts.push(0);
    } else {
      const cls = ROAD_CLASS_SCORE[e.road.classIndex ?? -1] ?? 50;
      const dist = e.road.distanceM <= 60 ? 1 : 1 - 0.7 * ((e.road.distanceM - 60) / (ROAD_MAX_M - 60));
      parts.push(cls * dist);
    }
  }
  if (e.roadLengthM !== null && e.roadLengthReference) {
    const s = relativeScore(e.roadLengthM, e.roadLengthReference);
    if (s !== null) parts.push(s);
  }
  if (e.busCount !== null && e.busReference) {
    const s = relativeScore(e.busCount, e.busReference);
    if (s !== null) parts.push(s);
  }
  if (!parts.length) return missing({ code: 'no-data' });

  const v = parts.reduce((a, b) => a + b, 0) / parts.length;
  return real(v, {
    roadM: e.road ? e.road.distanceM : null,
    roadKm: e.roadLengthM === null ? null : e.roadLengthM / 1000,
    bus: e.busCount,
  });
}

export function facilitiesFactor(e: CountEvidence): FactorScore {
  if (!e.configured) return missing({ code: 'no-data' });
  if (e.count === null) return missing({ code: 'no-data' });
  const v = e.reference ? relativeScore(e.count, e.reference) : null;
  if (v === null) return missing({ code: 'no-variation' });
  return real(v, e.count);
}
